<?php

namespace App\Services\Authorization;

use App\Models\Activity;
use App\Models\CoChairDesignation;
use App\Models\Committee;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskEvidence;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class AuthorizationService
{
    private const COMMITTEE_CHAIR_ROLES = [
        RoleRegistry::ROLE_COMMITTEE_CHAIR,
        'Project Committee',
        'Project Staff',
    ];

    private const MEMBER_ROLES = [
        RoleRegistry::ROLE_MEMBER,
        'Committee Staff',
        'Project Member',
    ];

    /**
     * Request-scoped memo for role lookups that fall back to the database
     * (i.e. when the relevant relation was not eager-loaded on the model).
     * Shared statically across all AuthorizationService instances in the same HTTP request.
     *
     * @var array<string, bool>
     */
    private static array $roleMemo = [];

    private static ?string $roleMemoToken = null;

    /** Bumped whenever a role/designation row changes so memoized answers never go stale. */
    private static int $roleEpoch = 0;

    private static bool $listening = false;

    public function __construct()
    {
        if (! self::$listening) {
            self::$listening = true;
            $bump = static function (): void {
                self::$roleEpoch++;
            };
            foreach ([\App\Models\ProjectRoleAssignment::class, CoChairDesignation::class, Project::class] as $model) {
                $model::saved($bump);
                $model::deleted($bump);
            }
        }
    }

    /**
     * Memoize a boolean role lookup for the lifetime of the current HTTP request.
     */
    private function remember(string $key, \Closure $resolver): bool
    {
        $token = spl_object_id(request()) . ':' . self::$roleEpoch;
        if (self::$roleMemoToken !== $token) {
            self::$roleMemo = [];
            self::$roleMemoToken = $token;
        }

        if (! array_key_exists($key, self::$roleMemo)) {
            self::$roleMemo[$key] = (bool) $resolver();
        }

        return self::$roleMemo[$key];
    }

    /**
     * Check if a user has system administrator privileges.
     */
    public function isAdmin(?User $user): bool
    {
        return (bool) $user?->isAdmin();
    }

    /**
     * Check if a user is the Event Chairperson (overall chair) of a project.
     * System Administrators are always excluded from event/committee roles.
     */
    public function isProjectLeader(?User $user, Project $project): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        if ($project->relationLoaded('roleAssignments')) {
            $leaderAssignments = $project->roleAssignments
                ->filter(fn ($a) => RoleRegistry::normalizeRole($a->role) === RoleRegistry::ROLE_CHAIRPERSON);

            if ($leaderAssignments->isNotEmpty()) {
                return $leaderAssignments->where('user_id', $user->id)->isNotEmpty();
            }

            return (int) $project->created_by === (int) $user->id;
        }

        $hasExplicitLeader = $this->remember("p-has-leader:{$project->id}", fn () => $project->roleAssignments()
            ->whereIn('role', [RoleRegistry::ROLE_CHAIRPERSON, 'Project Leader'])
            ->exists());

        if ($hasExplicitLeader) {
            return $this->remember("p-leader:{$project->id}:{$user->id}", fn () => $project->roleAssignments()
                ->where('user_id', $user->id)
                ->whereIn('role', [RoleRegistry::ROLE_CHAIRPERSON, 'Project Leader'])
                ->exists());
        }

        return (int) $project->created_by === (int) $user->id;
    }

    /**
     * Check if a user is designated as the Committee Chair of the given committee.
     */
    public function isStaffInCommittee(?User $user, Committee $committee): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        if ($committee->relationLoaded('roleAssignments')) {
            return $committee->roleAssignments
                ->where('user_id', $user->id)
                ->whereIn('role', self::COMMITTEE_CHAIR_ROLES)
                ->isNotEmpty();
        }

        return $this->remember("c-chair:{$committee->id}:{$user->id}", fn () => $committee->roleAssignments()
            ->where('user_id', $user->id)
            ->whereIn('role', self::COMMITTEE_CHAIR_ROLES)
            ->exists());
    }

    /**
     * Check if a user is a Member of the given committee.
     */
    public function isMemberInCommittee(?User $user, Committee $committee): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        if ($committee->relationLoaded('roleAssignments')) {
            return $committee->roleAssignments
                ->where('user_id', $user->id)
                ->whereIn('role', self::MEMBER_ROLES)
                ->isNotEmpty();
        }

        return $this->remember("c-member:{$committee->id}:{$user->id}", fn () => $committee->roleAssignments()
            ->where('user_id', $user->id)
            ->whereIn('role', self::MEMBER_ROLES)
            ->exists());
    }

    /**
     * Check if a user is designated as an Event-level Co-Chair.
     */
    public function isEventCoChair(?User $user, Project $project): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        if ($project->relationLoaded('eventCoChairDesignations')) {
            return $project->eventCoChairDesignations
                ->where('user_id', $user->id)
                ->isNotEmpty();
        }

        if ($project->relationLoaded('coChairDesignations')) {
            return $project->coChairDesignations
                ->where('user_id', $user->id)
                ->whereNull('committee_id')
                ->isNotEmpty();
        }

        return $this->remember("p-cochair:{$project->id}:{$user->id}", fn () => $project->coChairDesignations()
            ->where('user_id', $user->id)
            ->whereNull('committee_id')
            ->exists());
    }

    /**
     * Check if a user is designated as a Committee-level Co-Chair.
     */
    public function isCommitteeCoChair(?User $user, Committee $committee): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        if ($committee->relationLoaded('coChairDesignations')) {
            return $committee->coChairDesignations
                ->where('user_id', $user->id)
                ->isNotEmpty();
        }

        return $this->remember("c-cochair:{$committee->id}:{$user->id}", fn () => $committee->coChairDesignations()
            ->where('user_id', $user->id)
            ->exists());
    }

    /**
     * Determine whether the user can designate or remove an Event-level Co-Chair.
     * Exclusive to the Event Chairperson.
     */
    public function canDesignateEventCoChair(?User $user, Project $project): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        return $this->isProjectLeader($user, $project);
    }

    /**
     * Determine whether the user can designate or remove a Committee-level Co-Chair.
     * Accessible by Committee Chair of the committee or Event Chairperson.
     */
    public function canDesignateCommitteeCoChair(?User $user, Committee $committee): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        return $this->isStaffInCommittee($user, $committee)
            || $this->isProjectLeader($user, $committee->project);
    }

    /**
     * Determine whether the user can create events/projects.
     * All verified non-admin users may create events.
     */
    public function canCreateProject(?User $user): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        return true;
    }

    /**
     * Determine whether the user can view the project shell (committees summary + event monitoring).
     */
    public function canViewProject(?User $user, Project $project): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        if ($this->isProjectLeader($user, $project) || $this->isEventCoChair($user, $project)) {
            return true;
        }

        if ($project->relationLoaded('roleAssignments')) {
            return $project->roleAssignments->where('user_id', $user->id)->isNotEmpty();
        }

        return $this->remember("p-any-role:{$project->id}:{$user->id}", fn () => $project->roleAssignments()
            ->where('user_id', $user->id)
            ->exists());
    }

    /**
     * Determine whether the user can update event governance details or personnel.
     * Exclusive to the Event Chairperson.
     */
    public function canUpdateProject(?User $user, Project $project): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        return $this->isProjectLeader($user, $project);
    }

    /**
     * Determine whether the user can initiate an Event Chairperson transfer.
     */
    public function canInitiateLeaderTransfer(?User $user, Project $project): bool
    {
        return $this->canUpdateProject($user, $project);
    }

    /**
     * Determine whether the user can archive the event (Event Chairperson or System Admin via admin route).
     */
    public function canArchiveProject(?User $user, Project $project): bool
    {
        return $this->canUpdateProject($user, $project);
    }

    /**
     * Determine whether the user can open a committee's internal workspace (deliverables/tasks/roster/docs).
     * Cross-committee users receive summary progress on the Event view only and are denied internal workspace access.
     */
    public function canViewCommittee(?User $user, Committee $committee): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        $project = $committee->project;

        if ($this->isProjectLeader($user, $project) || $this->isEventCoChair($user, $project)) {
            return true;
        }

        if ($this->isCommitteeCoChair($user, $committee)) {
            return true;
        }

        if ($committee->relationLoaded('roleAssignments')) {
            return $committee->roleAssignments->where('user_id', $user->id)->isNotEmpty();
        }

        return $this->remember("c-any-role:{$committee->id}:{$user->id}", fn () => $committee->roleAssignments()
            ->where('user_id', $user->id)
            ->exists());
    }

    /**
     * Determine whether the user can create a committee within the project.
     */
    public function canCreateCommittee(?User $user, Project $project): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        return $this->isProjectLeader($user, $project);
    }

    /**
     * Determine whether the user can edit/delete/designate members of a committee.
     * Exclusive to the Event Chairperson ("establish committees & designate personnel").
     */
    public function canManageCommittee(?User $user, Committee $committee): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        return $this->isProjectLeader($user, $committee->project);
    }

    /**
     * Determine whether the user can manage committee roster membership.
     * Allowed for the Event Chairperson or the owning Committee Chair.
     */
    public function canManageCommitteeMembers(?User $user, Committee $committee): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        return $this->canManageCommittee($user, $committee)
            || $this->isStaffInCommittee($user, $committee);
    }

    /**
     * Determine whether a user is an existing assignable Member within the given committee.
     * Task assignment must not indirectly enroll non-members or assign excluded platform admins.
     */
    public function isCommitteeMemberAssignable(int $userId, Committee $committee): bool
    {
        $user = User::find($userId);
        if (! $user || $this->isAdmin($user) || ! $user->hasVerifiedEmail()) {
            return false;
        }

        if ($this->isCommitteeCoChair($user, $committee)) {
            return true;
        }

        if ($committee->relationLoaded('roleAssignments')) {
            return $committee->roleAssignments
                ->where('user_id', $userId)
                ->whereIn('role', self::MEMBER_ROLES)
                ->isNotEmpty();
        }

        return $this->remember("c-member:{$committee->id}:{$userId}", fn () => $committee->roleAssignments()
            ->where('user_id', $userId)
            ->whereIn('role', self::MEMBER_ROLES)
            ->exists());
    }

    /**
     * Determine whether the user can view an activity (deliverable).
     * Strictly enforced per committee (only Event Chairperson, Event Co-Chair, or designated personnel of that committee).
     */
    public function canViewActivity(?User $user, Activity $activity): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        $committee = $activity->committee ?? ($activity->committee_id ? Committee::find($activity->committee_id) : null);
        $project = $activity->project ?? $committee?->project ?? ($activity->project_id ? Project::find($activity->project_id) : null);

        if ($project && ($this->isProjectLeader($user, $project) || $this->isEventCoChair($user, $project))) {
            return true;
        }

        if (! $committee) {
            return false;
        }

        return $this->canViewCommittee($user, $committee);
    }

    /**
     * Determine whether the user can create a deliverable within the committee.
     * Exclusive to the Committee Chair of that committee.
     */
    public function canCreateActivity(?User $user, Committee $committee): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        return $this->isStaffInCommittee($user, $committee);
    }

    /**
     * Determine whether the user can edit or delete a deliverable.
     * Exclusive to the Committee Chair of that committee.
     */
    public function canManageActivity(?User $user, Activity $activity): bool
    {
        if (! $user || $this->isAdmin($user) || ! $activity->committee) {
            return false;
        }

        return $this->isStaffInCommittee($user, $activity->committee);
    }

    /**
     * Determine whether a Member can submit an activity (deliverable) for Committee Chair review.
     */
    public function canSubmitActivity(?User $user, Activity $activity): bool
    {
        if (! $user || $this->isAdmin($user) || ! $activity->committee) {
            return false;
        }

        if (! $this->isMemberInCommittee($user, $activity->committee)) {
            return false;
        }

        return $activity->tasks()
            ->where(function ($q) use ($user) {
                $q->where('assigned_to', $user->id)
                    ->orWhereHas('assignees', fn ($aq) => $aq->where('users.id', $user->id));
            })
            ->exists();
    }

    /**
     * Determine whether the user can approve or return a deliverable.
     * Strictly exclusive to the owning Committee Chair.
     */
    public function canReviewActivity(?User $user, Activity $activity): bool
    {
        if (! $user || $this->isAdmin($user) || ! $activity->committee) {
            return false;
        }

        return $this->isStaffInCommittee($user, $activity->committee);
    }

    /**
     * Determine whether the user can send manual reminders for a committee deliverable.
     * Scoped strictly to owning Committee Chair or owning Committee Co-Chair.
     */
    public function canSendActivityReminder(?User $user, Activity $activity): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        if (! $activity->relationLoaded('committee')) {
            $activity->load('committee');
        }

        if (! $activity->committee) {
            return false;
        }

        return $this->isStaffInCommittee($user, $activity->committee)
            || $this->isCommitteeCoChair($user, $activity->committee);
    }

    /**
     * Determine whether the user can send a manual reminder for a specific incomplete task.
     * Scoped strictly to owning Committee Chair or Committee Co-Chair, and disabled for Completed tasks.
     */
    public function canSendTaskReminder(?User $user, Task $task): bool
    {
        if (! $user || $this->isAdmin($user) || $task->status === Task::STATUS_COMPLETED) {
            return false;
        }

        if (! $task->relationLoaded('activity')) {
            $task->load('activity.committee');
        } elseif ($task->activity && ! $task->activity->relationLoaded('committee')) {
            $task->activity->load('committee');
        }

        $committee = $task->activity?->committee;
        if (! $committee) {
            return false;
        }

        return $this->isStaffInCommittee($user, $committee)
            || $this->isCommitteeCoChair($user, $committee);
    }

    /**
     * Determine whether the user can view a task.
     * Oversight roles (Event Chair/Co-Chair, owning Committee Chair/Co-Chair) can view all committee tasks;
     * regular committee members can only view tasks assigned to them.
     */
    public function canViewTask(?User $user, Task $task): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        $activity = $task->activity;
        if (! $activity) {
            return false;
        }

        if (! $this->canViewActivity($user, $activity)) {
            return false;
        }

        $committee = $activity->committee ?? ($activity->committee_id ? Committee::find($activity->committee_id) : null);
        $project = $activity->project ?? $committee?->project ?? ($activity->project_id ? Project::find($activity->project_id) : null);

        if ($project && ($this->isProjectLeader($user, $project) || $this->isEventCoChair($user, $project))) {
            return true;
        }

        if ($committee && ($this->isStaffInCommittee($user, $committee) || $this->isCommitteeCoChair($user, $committee))) {
            return true;
        }

        return $this->isUserAssignedToTask($user, $task);
    }

    /**
     * Determine whether the user can create a task under an activity (deliverable).
     * Exclusive to the owning Committee Chair.
     */
    public function canCreateTask(?User $user, Activity $activity): bool
    {
        if (! $user || $this->isAdmin($user) || ! $activity->committee) {
            return false;
        }

        return $this->isStaffInCommittee($user, $activity->committee);
    }

    /**
     * Determine whether the user can create a task inside the project (optionally scoped to a target committee).
     * Exclusive to Committee Chairs (and only for their assigned committee).
     */
    public function canCreateProjectTask(?User $user, Project $project, ?Committee $committee = null): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        if ($committee !== null) {
            return (int) $committee->project_id === (int) $project->id
                && $this->isStaffInCommittee($user, $committee);
        }

        return $this->remember("p-any-chair:{$project->id}:{$user->id}", fn () => $project->roleAssignments()
            ->where('user_id', $user->id)
            ->whereNotNull('committee_id')
            ->whereIn('role', self::COMMITTEE_CHAIR_ROLES)
            ->exists());
    }

    /**
     * Determine whether the user is assigned to the task via primary assignee or pivot table.
     */
    public function isUserAssignedToTask(?User $user, Task $task): bool
    {
        if (! $user) {
            return false;
        }

        if ($task->assigned_to && (int) $task->assigned_to === (int) $user->id) {
            return true;
        }

        if ($task->relationLoaded('assignees')) {
            return $task->assignees->contains('id', $user->id);
        }

        return $task->assignees()->where('users.id', $user->id)->exists();
    }

    /**
     * Determine whether the user can edit full task configuration (title, description, deadlines, review flags).
     * Exclusive to the owning Committee Chair.
     */
    public function canManageTaskConfiguration(?User $user, Task $task): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        $committee = $task->activity?->committee;
        if (! $committee) {
            return false;
        }

        return $this->isStaffInCommittee($user, $committee);
    }

    /**
     * Determine whether the user can assign/reassign members to a task within its committee.
     * Allowed for owning Committee Chair or owning Committee Co-Chair.
     */
    public function canAssistTaskAssignment(?User $user, Task $task): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        $committee = $task->activity?->committee;
        if (! $committee) {
            return false;
        }

        return $this->isStaffInCommittee($user, $committee)
            || $this->isCommitteeCoChair($user, $committee);
    }

    /**
     * Determine whether the user can update the task (full config by Chair, assignment by Co-Chair, or status by assignee).
     */
    public function canUpdateTask(?User $user, Task $task): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        if ($this->canManageTaskConfiguration($user, $task) || $this->canAssistTaskAssignment($user, $task)) {
            return true;
        }

        return $this->isUserAssignedToTask($user, $task)
            && $this->isAssignedUserAuthorizedInCommittee($user, $task);
    }

    /**
     * Determine whether the user can update the execution status of a task.
     */
    public function canUpdateTaskStatus(?User $user, Task $task): bool
    {
        if (! $user || $this->isAdmin($user) || ! $this->isUserAssignedToTask($user, $task)) {
            return false;
        }

        return $this->isAssignedUserAuthorizedInCommittee($user, $task);
    }

    /**
     * Determine whether the user can delete the task.
     * Exclusive to owning Committee Chair on unstarted To Do tasks with no evidences.
     */
    public function canDeleteTask(?User $user, Task $task): bool
    {
        if (! $this->canManageTaskConfiguration($user, $task)) {
            return false;
        }

        if ($task->status !== Task::STATUS_TO_DO) {
            return false;
        }

        if ($task->relationLoaded('evidences')) {
            if ($task->evidences->isNotEmpty()) {
                return false;
            }
        } elseif ($task->evidences()->exists()) {
            return false;
        }

        return true;
    }

    /**
     * Determine whether the user can submit the task for Committee Chair review.
     */
    public function canSubmitTaskReview(?User $user, Task $task): bool
    {
        return $this->canUpdateTaskStatus($user, $task);
    }

    /**
     * Determine whether the user can review (approve or return) a task submission.
     * Strictly exclusive to the owning Committee Chair.
     */
    public function canReviewTask(?User $user, Task $task): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        $committee = $task->activity?->committee;
        if (! $committee) {
            return false;
        }

        return $this->isStaffInCommittee($user, $committee);
    }

    /**
     * Determine whether the user can resubmit a returned task.
     */
    public function canResubmitTask(?User $user, Task $task): bool
    {
        return $this->canSubmitTaskReview($user, $task);
    }

    /**
     * Determine whether an assigned user can cancel/withdraw a pending review submission
     * before the Committee Chair approves or returns it.
     */
    public function canWithdrawTaskReview(?User $user, Task $task): bool
    {
        return (bool) $task->requires_review
            && $task->status === Task::STATUS_UNDER_REVIEW
            && $this->canSubmitTaskReview($user, $task);
    }

    /**
     * Determine whether the user can upload evidence to the task.
     */
    public function canUploadEvidence(?User $user, Task $task): bool
    {
        if (! $this->canUpdateTaskStatus($user, $task)) {
            return false;
        }

        if (in_array($task->status, [
            Task::STATUS_TO_DO,
            Task::STATUS_IN_PROGRESS,
            Task::STATUS_RETURNED,
        ], true)) {
            return true;
        }

        return $task->status === Task::STATUS_COMPLETED && ! $task->requires_review;
    }

    /**
     * Determine whether the user can delete task evidence.
     */
    public function canDeleteEvidence(?User $user, Task $task, ?TaskEvidence $evidence = null): bool
    {
        if (! $this->canUpdateTaskStatus($user, $task)) {
            return false;
        }

        if ($evidence && (int) $evidence->uploaded_by !== (int) $user->id) {
            return false;
        }

        if (in_array($task->status, [
            Task::STATUS_TO_DO,
            Task::STATUS_IN_PROGRESS,
            Task::STATUS_RETURNED,
        ], true)) {
            return true;
        }

        return $task->status === Task::STATUS_COMPLETED && ! $task->requires_review;
    }

    /**
     * Build the canonical committee-scoped task capability map for UI & API payloads.
     *
     * @return array<string, bool>
     */
    public function getTaskCapabilities(?User $user, Task $task): array
    {
        if (! $user || $this->isAdmin($user)) {
            return [
                'update' => false,
                'updateStatus' => false,
                'manageConfig' => false,
                'editDetails' => false,
                'assign' => false,
                'assistAssignment' => false,
                'delete' => false,
                'manageChecklist' => false,
                'uploadEvidence' => false,
                'submit' => false,
                'submitReview' => false,
                'withdrawReview' => false,
                'review' => false,
                'resubmit' => false,
                'sendReminder' => false,
            ];
        }

        if (! $task->relationLoaded('activity')) {
            $task->load('activity.committee.project');
        } elseif ($task->activity && ! $task->activity->relationLoaded('committee')) {
            $task->activity->load('committee.project');
        }

        $canManageConfig = $this->canManageTaskConfiguration($user, $task);
        $canAssign = $this->canAssistTaskAssignment($user, $task);
        $canUpdate = $this->canUpdateTask($user, $task);
        $canUpdateStatus = $this->canUpdateTaskStatus($user, $task);
        $canDelete = $this->canDeleteTask($user, $task);
        $canManageChecklist = $this->canManageChecklist($user, $task);
        $canUploadEvidence = $this->canUploadEvidence($user, $task);
        $canSubmit = $this->canSubmitTaskReview($user, $task)
            && (bool) $task->requires_review
            && in_array($task->status, [Task::STATUS_TO_DO, Task::STATUS_IN_PROGRESS], true);
        $canWithdrawReview = $this->canWithdrawTaskReview($user, $task);
        $canReview = $this->canReviewTask($user, $task)
            && $task->status === Task::STATUS_UNDER_REVIEW;
        $canResubmit = $this->canResubmitTask($user, $task)
            && (bool) $task->requires_review
            && $task->status === Task::STATUS_RETURNED;

        return [
            'update' => $canUpdate,
            'updateStatus' => $canUpdateStatus,
            'manageConfig' => $canManageConfig,
            'editDetails' => $canManageConfig,
            'assign' => $canAssign,
            'assistAssignment' => $canAssign,
            'delete' => $canDelete,
            'manageChecklist' => $canManageChecklist,
            'uploadEvidence' => $canUploadEvidence,
            'submit' => $canSubmit,
            'submitReview' => $canSubmit,
            'withdrawReview' => $canWithdrawReview,
            'review' => $canReview,
            'resubmit' => $canResubmit,
            'sendReminder' => $this->canSendTaskReminder($user, $task),
        ];
    }

    /**
     * Determine whether the user can toggle event-wide sharing on a specific committee file (TaskEvidence).
     * Strictly exclusive to the owning Committee Chair.
     */
    public function canToggleEventWideFileSharing(?User $user, TaskEvidence $evidence): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        if (! $evidence->relationLoaded('task')) {
            $evidence->load('task.activity.committee');
        }

        $committee = $evidence->task?->activity?->committee;
        if (! $committee) {
            return false;
        }

        return $this->isStaffInCommittee($user, $committee);
    }

    /**
     * Determine whether a user can access an event-wide shared TaskEvidence file read-only.
     */
    public function canDownloadSharedEvidence(?User $user, Project $project, TaskEvidence $evidence): bool
    {
        if (! $user || $this->isAdmin($user) || ! $evidence->is_shared_event_wide) {
            return false;
        }

        if (! $evidence->relationLoaded('task')) {
            $evidence->load('task.activity');
        }

        $activity = $evidence->task?->activity;
        if (! $activity || (int) $activity->project_id !== (int) $project->id) {
            return false;
        }

        return $this->canViewProject($user, $project);
    }

    /**
     * Check if user is authorized to manage checklist items on a task.
     * Allowed for owning Committee Chair or task assignee(s) in that committee.
     */
    public function canManageChecklist(?User $user, Task $task): bool
    {
        if (! $user || $this->isAdmin($user)) {
            return false;
        }

        if (! $task->relationLoaded('activity')) {
            $task->load('activity.committee');
        }

        $committee = $task->activity?->committee;
        if (! $committee) {
            return false;
        }

        if ($this->isStaffInCommittee($user, $committee)) {
            return true;
        }

        return $this->isUserAssignedToTask($user, $task)
            && $this->isAssignedUserAuthorizedInCommittee($user, $task);
    }

    /**
     * Check if the assigned user still holds valid membership/chair authority within the task's committee.
     */
    public function isAssignedUserAuthorizedInCommittee(User $user, Task $task): bool
    {
        if ($this->isAdmin($user)) {
            return false;
        }

        $committee = $task->activity?->committee;
        if (! $committee) {
            return false;
        }

        if ($this->isCommitteeCoChair($user, $committee)) {
            return true;
        }

        if ($committee->relationLoaded('roleAssignments')) {
            return $committee->roleAssignments->where('user_id', $user->id)->isNotEmpty();
        }

        return $this->remember("c-any-role:{$committee->id}:{$user->id}", fn () => $committee->roleAssignments()
            ->where('user_id', $user->id)
            ->exists());
    }

    /**
     * Check whether a candidate holds verified committee Member or Co-Chair standing
     * within the target committee (required for task assignment validation).
     */
    public function isEligibleCommitteeTaskAssignee(User $user, Committee $committee): bool
    {
        if ($this->isAdmin($user) || ! $user->hasVerifiedEmail()) {
            return false;
        }

        if ($this->isCommitteeCoChair($user, $committee)) {
            return true;
        }

        $memberRoles = [
            RoleRegistry::ROLE_MEMBER,
            'Project Member',
            'Member',
            RoleRegistry::ROLE_CO_CHAIR,
            'Co-Chair',
        ];

        if ($committee->relationLoaded('roleAssignments')) {
            return $committee->roleAssignments
                ->where('user_id', $user->id)
                ->whereIn('role', $memberRoles)
                ->isNotEmpty();
        }

        return $committee->roleAssignments()
            ->where('user_id', $user->id)
            ->whereIn('role', $memberRoles)
            ->exists();
    }

    /**
     * Compute primary display/nav role for a user across events (canonical role strings).
     */
    public function getPrimaryRole(User $user): string
    {
        if ($this->isAdmin($user)) {
            return RoleRegistry::ROLE_SYSTEM_ADMIN;
        }

        $userId = $user->id;

        return once(function () use ($userId) {
            $isChairperson = Project::where('created_by', $userId)
                ->orWhereHas('roleAssignments', fn ($q) => $q->where('user_id', $userId)->whereIn('role', [RoleRegistry::ROLE_CHAIRPERSON, 'Project Leader']))
                ->exists();

            if ($isChairperson) {
                return RoleRegistry::ROLE_CHAIRPERSON;
            }

            $isCommitteeChair = DB::table('project_role_assignments')
                ->where('user_id', $userId)
                ->whereIn('role', self::COMMITTEE_CHAIR_ROLES)
                ->exists();

            if ($isCommitteeChair) {
                return RoleRegistry::ROLE_COMMITTEE_CHAIR;
            }

            if (CoChairDesignation::where('user_id', $userId)->exists()) {
                return RoleRegistry::ROLE_CO_CHAIR;
            }

            return RoleRegistry::ROLE_MEMBER;
        });
    }

    /**
     * Compute all distinct canonical roles held by a user across projects.
     */
    public function getUserRoles(User $user): array
    {
        if ($this->isAdmin($user)) {
            return [RoleRegistry::ROLE_SYSTEM_ADMIN];
        }

        $userId = $user->id;

        return once(function () use ($userId) {
            $roles = [];

            if (
                Project::where('created_by', $userId)
                    ->orWhereHas('roleAssignments', fn ($q) => $q->where('user_id', $userId)->whereIn('role', [RoleRegistry::ROLE_CHAIRPERSON, 'Project Leader']))
                    ->exists()
            ) {
                $roles[] = RoleRegistry::ROLE_CHAIRPERSON;
            }

            if (
                DB::table('project_role_assignments')
                    ->where('user_id', $userId)
                    ->whereIn('role', self::COMMITTEE_CHAIR_ROLES)
                    ->exists()
            ) {
                $roles[] = RoleRegistry::ROLE_COMMITTEE_CHAIR;
            }

            if (CoChairDesignation::where('user_id', $userId)->exists()) {
                $roles[] = RoleRegistry::ROLE_CO_CHAIR;
            }

            if (
                empty($roles)
                || DB::table('project_role_assignments')
                    ->where('user_id', $userId)
                    ->whereIn('role', self::MEMBER_ROLES)
                    ->exists()
            ) {
                $roles[] = RoleRegistry::ROLE_MEMBER;
            }

            return array_values(array_unique($roles));
        });
    }
}

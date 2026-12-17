<?php

namespace App\Services;

use App\Models\Activity;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Services\Cache\TabCache;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;

class ProjectTimelineService
{
    private const CACHE_TTL_SECONDS = TabCache::DEFAULT_TTL_SECONDS;

    public function __construct(
        protected ProjectProgressService $progressService
    ) {}

    /**
     * Build and cache the global Timeline tab payload (all accessible projects + timelines).
     *
     * @return array{projects: array<int, array<string, mixed>>, timelines: array<int, array<string, mixed>>}
     */
    public function getGlobalTimelinePayload(User $user): array
    {
        return TabCache::rememberUser(
            TabCache::TIMELINE,
            $user->id,
            self::CACHE_TTL_SECONDS,
            fn () => $this->buildGlobalTimelinePayload($user)
        );
    }

    /**
     * Build the authoritative timeline data structure for a given project and user.
     *
     * Enforces project-scoped RBAC and parent-child relationship integrity:
     * Project -> Committee -> Activity -> Task.
     *
     * @throws AuthorizationException
     */
    public function getTimelineData(Project $project, User $user): array
    {
        // 1. Project-level authorization check
        if (! Gate::forUser($user)->allows('view', $project)) {
            throw new AuthorizationException('You are not authorized to access timeline data for this project.');
        }

        return TabCache::rememberUser(
            TabCache::TIMELINE,
            $user->id,
            self::CACHE_TTL_SECONDS,
            fn () => $this->computeTimelineData($project, $user),
            "project:{$project->id}"
        );
    }

    /**
     * Build timeline data scoped strictly to a single committee (avoids loading the full project tree).
     *
     * @throws AuthorizationException
     */
    public function getCommitteeTimelineData(Project $project, Committee $committee, User $user): array
    {
        if (! Gate::forUser($user)->allows('view', $committee)) {
            throw new AuthorizationException('You are not authorized to access timeline data for this committee.');
        }

        return TabCache::rememberUser(
            TabCache::TIMELINE,
            $user->id,
            self::CACHE_TTL_SECONDS,
            fn () => $this->computeCommitteeTimelineData($project, $committee, $user),
            "project:{$project->id}:committee:{$committee->id}"
        );
    }

    protected function computeCommitteeTimelineData(Project $project, Committee $committee, User $user): array
    {
        $project->loadMissing(['roleAssignments', 'coChairDesignations']);
        $committee->setRelation('project', $project);
        $committee->loadMissing([
            'roleAssignments',
            'coChairDesignations',
            'staffAssignment',
            'activities.tasks.assignee:id,name,email',
            'activities.tasks.assignees:id,name,email',
            'activities.tasks.checklistItems',
            'activities.tasks.evidences.uploader:id,name',
        ]);

        foreach ($committee->activities as $act) {
            $act->setRelation('committee', $committee);
            $act->setRelation('project', $project);
            foreach ($act->tasks as $task) {
                $task->setRelation('activity', $act);
                foreach ($task->evidences as $ev) {
                    $ev->setRelation('task', $task);
                }
            }
        }

        $committeeData = $this->buildCommitteeTimeline($committee, $project, $user);

        return [
            'id' => (string) $project->id,
            'name' => $project->title,
            'title' => $project->title,
            'description' => $project->description ?? '',
            'status' => $project->status,
            'start_date' => $project->start_date?->format('M d, Y'),
            'start_date_raw' => $project->start_date?->format('Y-m-d'),
            'end_date' => $project->end_date?->format('M d, Y'),
            'end_date_raw' => $project->end_date?->format('Y-m-d'),
            'duration_days' => $this->calculateDuration($project->start_date, $project->end_date),
            'progress' => $committeeData['progress'] ?? 0,
            'total_committees' => 1,
            'total_activities' => $committeeData['total_activities'] ?? 0,
            'completed_activities' => $committeeData['completed_activities'] ?? 0,
            'total_tasks' => $committeeData['total_tasks'] ?? 0,
            'completed_tasks' => $committeeData['completed_tasks'] ?? 0,
            'committees' => [$committeeData],
            'parent_id' => null,
            'type' => 'project',
        ];
    }

    public static function forgetTimelineCache(int|string $projectId, int|string $userId): void
    {
        TabCache::forgetUser(TabCache::TIMELINE, $userId);
        TabCache::forgetUser(TabCache::TIMELINE, $userId, "project:{$projectId}");
    }

    public static function forgetForUser(int|string $userId): void
    {
        TabCache::forgetUser(TabCache::TIMELINE, $userId);
    }

    /**
     * @return array{projects: array<int, array<string, mixed>>, timelines: array<int, array<string, mixed>>}
     */
    protected function buildGlobalTimelinePayload(User $user): array
    {
        $userId = $user->id;

        $projects = Project::query()
            ->where(function ($query) use ($userId) {
                $query->where('created_by', $userId)
                    ->orWhereHas('roleAssignments', fn ($q) => $q->where('user_id', $userId))
                    ->orWhereHas('coChairDesignations', fn ($q) => $q->where('user_id', $userId));
            })
            ->with([
                'roleAssignments',
                'coChairDesignations',
                'committees.roleAssignments',
                'committees.coChairDesignations',
                'committees.staffAssignment',
                'committees.activities.tasks.assignee:id,name,email',
                'committees.activities.tasks.assignees:id,name,email',
                'committees.activities.tasks.checklistItems',
                'committees.activities.tasks.evidences.uploader:id,name',
            ])
            ->latest()
            ->get();

        $timelines = $projects->map(function (Project $project) use ($user) {
            try {
                return $this->getTimelineData($project, $user);
            } catch (\Throwable $e) {
                return null;
            }
        })->filter()->values();

        $projectsById = $projects->keyBy('id');
        $projectSummaries = $timelines->map(function (array $timeline) use ($projectsById, $userId) {
            $project = $projectsById->get((int) $timeline['id']);
            $userAssignment = $project?->roleAssignments->firstWhere('user_id', $userId);
            $role = $userAssignment
                ? \App\Services\Authorization\RoleRegistry::normalizeRole($userAssignment->role)
                : ($project && (int) $project->created_by === (int) $userId
                    ? \App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON
                    : \App\Services\Authorization\RoleRegistry::ROLE_MEMBER);

            return [
                'id'               => $timeline['id'],
                'title'            => $timeline['title'],
                'description'      => $timeline['description'],
                'status'           => $timeline['status'],
                'role'             => $role,
                'start_date'       => $timeline['start_date'],
                'end_date'         => $timeline['end_date'],
                'progress'         => $timeline['progress'],
                'total_tasks'      => $timeline['total_tasks'],
                'completed_tasks'  => $timeline['completed_tasks'],
                'committees_count' => $timeline['total_committees'],
                'timeline_url'     => route('projects.timeline', $timeline['id']),
                'project_url'      => route('projects.show', $timeline['id']),
            ];
        })->values();

        return [
            'projects'  => $projectSummaries->all(),
            'timelines' => $timelines->all(),
        ];
    }

    protected function computeTimelineData(Project $project, User $user): array
    {
        // 2. Load necessary relationships with proper scoping
        $project->loadMissing([
            'roleAssignments',
            'coChairDesignations',
            'committees.roleAssignments',
            'committees.coChairDesignations',
            'committees.staffAssignment',
            'committees.activities.tasks.assignee:id,name,email',
            'committees.activities.tasks.assignees:id,name,email',
            'committees.activities.tasks.checklistItems',
            'committees.activities.tasks.evidences.uploader:id,name',
        ]);

        // Tie parent/child back-references in memory to eliminate N+1 lazy loads in AuthorizationService
        $allActivities = collect();
        foreach ($project->committees as $comm) {
            $comm->setRelation('project', $project);
            foreach ($comm->activities as $act) {
                $act->setRelation('committee', $comm);
                $act->setRelation('project', $project);
                foreach ($act->tasks as $t) {
                    $t->setRelation('activity', $act);
                    foreach ($t->evidences as $ev) {
                        $ev->setRelation('task', $t);
                    }
                }
                $allActivities->push($act);
            }
        }
        $project->setRelation('activities', $allActivities);

        $userId = $user->id;
        $authService = app(\App\Services\Authorization\AuthorizationService::class);
        $hasEventWideVisibility = $authService->isProjectLeader($user, $project) || $authService->isEventCoChair($user, $project);

        $projectProgress = $this->progressService->calculateProjectProgress($project);
        $projectDurationDays = $this->calculateDuration($project->start_date, $project->end_date);

        // 4. Build authorized committee hierarchy
        $committeesData = [];

        foreach ($project->committees as $committee) {
            if ((int) $committee->project_id !== (int) $project->id) {
                continue;
            }

            if (! Gate::forUser($user)->allows('view', $committee)) {
                continue;
            }

            $committeeData = $this->buildCommitteeTimeline($committee, $project, $user);
            $committeesData[] = $committeeData;
        }

        $scopedActivities = collect($committeesData)->sum('total_activities');
        $scopedCompletedActivities = collect($committeesData)->sum('completed_activities');
        $scopedTasks = collect($committeesData)->sum('total_tasks');
        $scopedCompletedTasks = collect($committeesData)->sum('completed_tasks');

        return [
            'id' => (string) $project->id,
            'name' => $project->title,
            'title' => $project->title,
            'description' => $project->description ?? '',
            'status' => $project->status,
            'start_date' => $project->start_date?->format('M d, Y'),
            'start_date_raw' => $project->start_date?->format('Y-m-d'),
            'end_date' => $project->end_date?->format('M d, Y'),
            'end_date_raw' => $project->end_date?->format('Y-m-d'),
            'duration_days' => $projectDurationDays,
            'progress' => $hasEventWideVisibility ? $projectProgress['progress'] : ($scopedActivities > 0 ? (int) round(($scopedCompletedActivities / $scopedActivities) * 100) : 0),
            'total_committees' => count($committeesData),
            'total_activities' => $hasEventWideVisibility ? $projectProgress['total_activities'] : $scopedActivities,
            'completed_activities' => $hasEventWideVisibility ? $projectProgress['completed_activities'] : $scopedCompletedActivities,
            'total_tasks' => $hasEventWideVisibility ? $projectProgress['total_tasks'] : $scopedTasks,
            'completed_tasks' => $hasEventWideVisibility ? $projectProgress['completed_tasks'] : $scopedCompletedTasks,
            'committees' => $committeesData,
            'parent_id' => null,
            'type' => 'project',
        ];
    }

    /**
     * Build timeline node for a Committee and its child Activities.
     */
    protected function buildCommitteeTimeline(Committee $committee, Project $project, User $user): array
    {
        $authService = app(\App\Services\Authorization\AuthorizationService::class);
        $hasCommitteeWideVisibility = $authService->isProjectLeader($user, $project)
            || $authService->isEventCoChair($user, $project)
            || $authService->isStaffInCommittee($user, $committee)
            || $authService->isCommitteeCoChair($user, $committee);

        $activitiesData = [];
        $committeeDates = collect();

        foreach ($committee->activities as $activity) {
            // Relationship verification: ensure activity strictly belongs to this committee and project
            if ((int) $activity->committee_id !== (int) $committee->id || (int) $activity->project_id !== (int) $project->id) {
                continue;
            }

            // Activity authorization check
            if (! Gate::forUser($user)->allows('view', $activity)) {
                continue;
            }

            // Plain committee members only see deliverables with at least one task assigned to them
            if (! $hasCommitteeWideVisibility && ! $activity->tasks->contains(fn ($t) => Gate::forUser($user)->allows('view', $t))) {
                continue;
            }

            $activityData = $this->buildActivityTimeline($activity, $committee, $project, $user, $hasCommitteeWideVisibility);
            $activitiesData[] = $activityData;

            // Collect dates for committee date-range derivation
            if ($activity->start_date) {
                $committeeDates->push(Carbon::parse($activity->start_date)->startOfDay());
            }
            if ($activity->due_date) {
                $committeeDates->push(Carbon::parse($activity->due_date)->startOfDay());
            }

            foreach ($activity->tasks as $task) {
                if (! $hasCommitteeWideVisibility && ! Gate::forUser($user)->allows('view', $task)) {
                    continue;
                }
                if ($task->due_date) {
                    $committeeDates->push(Carbon::parse($task->due_date)->startOfDay());
                }
            }
        }

        // Derive committee date range from activities and tasks
        $derivedStartDate = $committeeDates->isNotEmpty() ? $committeeDates->min() : null;
        $derivedEndDate = $committeeDates->isNotEmpty() ? $committeeDates->max() : null;
        $committeeDurationDays = $this->calculateDuration($derivedStartDate, $derivedEndDate);

        $committeeProgress = $this->progressService->calculateCommitteeProgress($committee);
        $totalActivities = count($activitiesData);
        $completedActivities = $hasCommitteeWideVisibility
            ? $committeeProgress['completed_activities']
            : collect($activitiesData)->where('status', Activity::STATUS_COMPLETED)->count();
        $totalTasks = $hasCommitteeWideVisibility
            ? $committeeProgress['total_tasks']
            : collect($activitiesData)->sum('total_tasks');
        $completedTasks = $hasCommitteeWideVisibility
            ? $committeeProgress['completed_tasks']
            : collect($activitiesData)->sum('completed_tasks');
        $progress = $hasCommitteeWideVisibility
            ? $committeeProgress['progress']
            : ($totalActivities > 0 ? (int) round(($completedActivities / $totalActivities) * 100) : 0);

        return [
            'id' => (string) $committee->id,
            'project_id' => (string) $project->id,
            'name' => $committee->name,
            'description' => $committee->description ?? '',
            'start_date' => $derivedStartDate?->format('M d, Y'),
            'start_date_raw' => $derivedStartDate?->format('Y-m-d'),
            'end_date' => $derivedEndDate?->format('M d, Y'),
            'end_date_raw' => $derivedEndDate?->format('Y-m-d'),
            'duration_days' => $committeeDurationDays,
            'progress' => $progress,
            'total_activities' => $totalActivities,
            'completed_activities' => $completedActivities,
            'total_tasks' => $totalTasks,
            'completed_tasks' => $completedTasks,
            'activities' => $activitiesData,
            'parent_id' => (string) $project->id,
            'type' => 'committee',
        ];
    }

    /**
     * Build timeline node for an Activity and its child Tasks.
     */
    protected function buildActivityTimeline(Activity $activity, Committee $committee, Project $project, User $user, bool $hasCommitteeWideVisibility = true): array
    {
        $tasksData = [];

        foreach ($activity->tasks as $task) {
            // Relationship verification: ensure task strictly belongs to this activity
            if ((int) $task->activity_id !== (int) $activity->id) {
                continue;
            }

            // Task authorization check
            if (! Gate::forUser($user)->allows('view', $task)) {
                continue;
            }

            $tasksData[] = $this->buildTaskTimeline($task, $activity, $committee, $project, $user);
        }

        $activityDurationDays = $this->calculateDuration($activity->start_date, $activity->due_date);
        $activityProgress = $this->progressService->calculateActivityProgress($activity);
        $totalTasks = count($tasksData);
        $completedTasks = $hasCommitteeWideVisibility
            ? $activityProgress['completed_tasks']
            : collect($tasksData)->where('is_completed', true)->count();
        $progress = $hasCommitteeWideVisibility
            ? $activityProgress['progress']
            : ($totalTasks > 0 ? (int) round(($completedTasks / $totalTasks) * 100) : 0);

        return [
            'id' => (string) $activity->id,
            'project_id' => (string) $project->id,
            'committee_id' => (string) $committee->id,
            'title' => $activity->title,
            'name' => $activity->title,
            'description' => $activity->description ?? '',
            'status' => $activity->status,
            'start_date' => $activity->start_date?->format('M d, Y'),
            'start_date_raw' => $activity->start_date?->format('Y-m-d'),
            'due_date' => $activity->due_date?->format('M d, Y'),
            'due_date_raw' => $activity->due_date?->format('Y-m-d'),
            'end_date' => $activity->due_date?->format('M d, Y'),
            'end_date_raw' => $activity->due_date?->format('Y-m-d'),
            'duration_days' => $activityDurationDays,
            'progress' => $progress,
            'total_tasks' => $totalTasks,
            'completed_tasks' => $completedTasks,
            'tasks' => $tasksData,
            'parent_id' => (string) $committee->id,
            'type' => 'activity',
        ];
    }

    /**
     * Build timeline node for a Task.
     */
    protected function buildTaskTimeline(Task $task, Activity $activity, Committee $committee, Project $project, User $user): array
    {
        $taskProgress = $this->progressService->calculateTaskProgress($task);
        $authService = app(\App\Services\Authorization\AuthorizationService::class);

        $startedDate = $task->started_at;
        $endDate = $task->due_date ?? $startedDate;
        $durationDays = ($startedDate && $task->due_date)
            ? $this->calculateDuration($startedDate, $task->due_date)
            : ($endDate ? 1 : null);

        $assigneeNames = collect();
        if ($task->assignee) {
            $assigneeNames->push($task->assignee->name);
        }
        if ($task->relationLoaded('assignees')) {
            foreach ($task->assignees as $extra) {
                $assigneeNames->push($extra->name);
            }
        }
        $uniqueNames = $assigneeNames->filter()->unique()->values();
        $hasAssignee = $uniqueNames->isNotEmpty() || $task->assigned_to !== null;

        $checklistItems = $task->checklistItems->sortBy('order')->values();
        $evidences = $task->evidences->map(function ($ev) use ($user, $project, $committee, $activity, $task, $authService) {
            $bytes = (int) $ev->file_size;
            $sizeFormatted = $bytes >= 1048576
                ? number_format($bytes / 1048576, 1) . ' MB'
                : ($bytes >= 1024 ? number_format($bytes / 1024, 1) . ' KB' : $bytes . ' B');

            return [
                'id' => (string) $ev->id,
                'original_name' => $ev->original_name,
                'file_size' => $bytes,
                'file_size_formatted' => $sizeFormatted,
                'mime_type' => $ev->mime_type,
                'remarks' => $ev->remarks,
                'uploaded_at' => $ev->created_at?->format('M d, Y, g:i A'),
                'uploader' => $ev->uploader ? [
                    'id' => $ev->uploader->id,
                    'name' => $ev->uploader->name,
                ] : null,
                'download_url' => route('projects.committees.activities.tasks.evidence.download', [
                    'project' => $project->id,
                    'committee' => $committee->id,
                    'activity' => $activity->id,
                    'task' => $task->id,
                    'evidence' => $ev->id,
                ]),
                'can' => [
                    'delete' => $authService->canDeleteEvidence($user, $task, $ev),
                ],
            ];
        })->values()->all();

        return [
            'id' => (string) $task->id,
            'activity_id' => (string) $activity->id,
            'committee_id' => (string) $committee->id,
            'project_id' => (string) $project->id,
            'title' => $task->title,
            'name' => $task->title,
            'description' => $task->description ?? '',
            'status' => $task->status,
            'priority' => $task->priority ?? 'Medium',
            'due_date' => $task->due_date?->format('M d, Y'),
            'due_date_raw' => $task->due_date?->format('Y-m-d'),
            'end_date' => $task->due_date?->format('M d, Y'),
            'end_date_raw' => $task->due_date?->format('Y-m-d'),
            'started_at' => $startedDate?->format('M d, Y g:i A'),
            'started_at_date' => $startedDate?->format('M d, Y'),
            'start_date' => $startedDate?->format('M d, Y'),
            'start_date_raw' => $startedDate?->format('Y-m-d'),
            'duration_days' => $durationDays,
            'requires_review' => (bool) $task->requires_review,
            'progress' => $taskProgress['progress'],
            'is_completed' => $taskProgress['is_completed'],
            'is_assigned_to_me' => $authService->isUserAssignedToTask($user, $task),
            'assignee' => $task->assignee ? [
                'id' => $task->assignee->id,
                'name' => $task->assignee->name,
                'email' => $task->assignee->email,
            ] : null,
            'assignees' => $task->relationLoaded('assignees') && $task->assignees->isNotEmpty()
                ? $task->assignees->map(fn ($u) => ['id' => $u->id, 'name' => $u->name, 'email' => $u->email])->values()->all()
                : ($task->assignee ? [['id' => $task->assignee->id, 'name' => $task->assignee->name, 'email' => $task->assignee->email]] : []),
            'assigned_user' => $task->assignee ? [
                'id' => $task->assignee->id,
                'name' => $task->assignee->name,
                'email' => $task->assignee->email,
            ] : null,
            'assignee_name' => $uniqueNames->isNotEmpty() ? $uniqueNames->join(', ') : null,
            'checklist_items' => $checklistItems->map(fn ($ci) => [
                'id' => (string) $ci->id,
                'content' => $ci->content,
                'is_completed' => (bool) $ci->is_completed,
                'order' => (int) $ci->order,
            ])->all(),
            'evidences' => $evidences,
            'can_remind' => $hasAssignee && $authService->canSendTaskReminder($user, $task),
            'remind_url' => route('projects.committees.activities.tasks.remind', [
                'project' => $project->id,
                'committee' => $committee->id,
                'activity' => $activity->id,
                'task' => $task->id,
            ]),
            'can' => $authService->getTaskCapabilities($user, $task),
            'parent_id' => (string) $activity->id,
            'type' => 'task',
        ];
    }

    /**
     * Safely calculate calendar duration in days inclusive of start and end dates.
     *
     * Edge cases:
     * - Returns null if either start_date or end_date is null (missing date handling).
     * - Returns 0 if end_date is strictly before start_date (safe against negative durations).
     * - Returns 1 for same-day items.
     * - Returns (diffInDays + 1) for multi-day items.
     */
    public function calculateDuration(CarbonInterface|string|null $startDate, CarbonInterface|string|null $endDate): ?int
    {
        if ($startDate === null || $endDate === null) {
            return null;
        }

        $start = Carbon::parse($startDate)->startOfDay();
        $end = Carbon::parse($endDate)->startOfDay();

        if ($end->lt($start)) {
            return 0; // Prevent invalid negative duration
        }

        return (int) $start->diffInDays($end) + 1;
    }
}

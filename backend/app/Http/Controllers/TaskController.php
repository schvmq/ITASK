<?php

namespace App\Http\Controllers;

use App\Http\Requests\ResubmitTaskRequest;
use App\Http\Requests\ReviewTaskRequest;
use App\Http\Requests\StoreProjectTaskRequest;
use App\Http\Requests\StoreTaskRequest;
use App\Http\Requests\SubmitTaskRequest;
use App\Http\Requests\UpdateTaskRequest;
use App\Models\Activity;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Notifications\TaskAssignedNotification;
use App\Notifications\TaskReviewedNotification;
use App\Notifications\TaskSubmittedForReviewNotification;
use App\Services\AI\OllamaResumeScreeningService;
use App\Services\Authorization\AuthorizationService;
use App\Services\Authorization\RoleRegistry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class TaskController extends Controller
{
    /**
     * Store a newly created task directly from project view (auto-provisions activity/committee if needed).
     */
    public function storeProjectTask(StoreProjectTaskRequest $request, Project $project): RedirectResponse
    {
        $user = $request->user();

        $committeeId = $request->input('committee_id');
        $activityId = $request->input('activity_id');

        $committee = null;
        $activity = null;

        if ($committeeId) {
            $committee = $project->committees()->where('id', $committeeId)->first();
            if (! $committee) {
                abort(404, 'Selected committee not found in this project.');
            }
        }

        if ($activityId) {
            $query = Activity::where('project_id', $project->id)->where('id', $activityId);
            if ($committee) {
                $query->where('committee_id', $committee->id);
            }
            $activity = $query->first();
            if (! $activity) {
                abort(404, 'Selected activity not found in this project/committee.');
            }
            if (! $committee) {
                $committee = $activity->committee;
            }
        }

        if (! $committee) {
            $authService = app(AuthorizationService::class);
            $committee = $project->committees->first(fn ($c) => $authService->isStaffInCommittee($user, $c));
            if (! $committee) {
                abort(403, 'Only a Committee Chair may create tasks inside their committee.');
            }
        }

        if (! $activity) {
            $activity = $committee->activities()->first();
            if (! $activity) {
                Gate::authorize('create', [Activity::class, $committee]);
                $activity = $committee->activities()->create([
                    'project_id' => $project->id,
                    'created_by' => $user->id,
                    'title' => 'General Committee Tasks',
                    'description' => 'Default deliverable for committee tasks',
                    'status' => Activity::STATUS_TO_DO,
                    'start_date' => now()->toDateString(),
                    'due_date' => $request->validated('due_date') ?? now()->addDays(14)->toDateString(),
                ]);
            }
        }

        Gate::authorize('create', [Task::class, $activity]);

        try {
            app(\App\Services\DuplicateGuardService::class)->assertUniqueTaskInCommittee(
                $committee,
                (string) $request->validated('title')
            );
        } catch (\App\Exceptions\DuplicateEntityException $e) {
            return back()
                ->withInput()
                ->withErrors(['title' => $e->getMessage()])
                ->with('duplicate_conflict', $e->conflict);
        }

        $description = $request->validated('description');
        $deliverableGuidelines = $request->validated('deliverable_guidelines');
        if ($deliverableGuidelines) {
            $guidelineBlock = "\n\n**Expected Deliverables:**\n" . trim($deliverableGuidelines);
            $description = $description ? ($description . $guidelineBlock) : trim($deliverableGuidelines);
        }

        $task = DB::transaction(function () use ($activity, $request, $description, $project, $committee) {
            $task = $activity->tasks()->create([
                'title' => $request->validated('title'),
                'description' => $description,
                'due_date' => $request->validated('due_date'),
                'status' => Task::STATUS_TO_DO,
                'assigned_to' => $request->validated('assigned_to'),
                'requires_review' => $request->boolean('requires_review', false),
                'priority' => $request->input('priority', 'Medium'),
            ]);

            if ($task->assigned_to) {
                DB::table('task_assignees')->updateOrInsert(
                    ['task_id' => $task->id, 'user_id' => $task->assigned_to],
                    ['created_at' => now(), 'updated_at' => now()]
                );

                // Ensure the assigned user is formally enrolled in this committee
                ProjectRoleAssignment::firstOrCreate(
                    [
                        'project_id' => $project->id,
                        'committee_id' => $committee->id,
                        'user_id' => $task->assigned_to,
                    ],
                    [
                        'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
                    ]
                );
            }

            // Save checklist items
            $checklist = $request->input('checklist', []);
            if (is_array($checklist)) {
                foreach ($checklist as $index => $itemContent) {
                    $content = trim((string) $itemContent);
                    if ($content !== '') {
                        $task->checklistItems()->create([
                            'content' => $content,
                            'is_completed' => false,
                            'order' => $index,
                        ]);
                    }
                }
            }

            return $task;
        });

        // Notify assigned member if assigned upon creation
        if ($task->assigned_to && $task->assignee) {
            $task->assignee->notify(new TaskAssignedNotification($task, $activity, $committee, $project));
        }

        return redirect()->route('projects.show', [
            'project' => $project->id,
            'tab' => 'tasks',
        ])->with('status', 'Task created successfully with checklists and deliverables.');
    }

    /**
     * Store a newly created task under an activity.
     */
    public function store(StoreTaskRequest $request, Project $project, Committee $committee, Activity $activity): RedirectResponse
    {
        // 1. Strict hierarchy parentage checks
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        if ((int) $activity->committee_id !== (int) $committee->id || (int) $activity->project_id !== (int) $project->id) {
            abort(404, 'Activity not found in this committee.');
        }

        // 2. Authorize
        Gate::authorize('create', [Task::class, $activity]);

        try {
            app(\App\Services\DuplicateGuardService::class)->assertUniqueTaskInCommittee(
                $committee,
                (string) $request->validated('title')
            );
        } catch (\App\Exceptions\DuplicateEntityException $e) {
            return back()
                ->withInput()
                ->withErrors(['title' => $e->getMessage()])
                ->with('duplicate_conflict', $e->conflict);
        }

        $task = DB::transaction(function () use ($activity, $request, $project, $committee) {
            $task = $activity->tasks()->create([
                'title' => $request->validated('title'),
                'description' => $request->validated('description'),
                'due_date' => $request->validated('due_date'),
                'status' => Task::STATUS_TO_DO,
                'assigned_to' => $request->validated('assigned_to'),
                'requires_review' => $request->boolean('requires_review', false),
                'priority' => $request->input('priority', 'Medium'),
            ]);

            if ($task->assigned_to) {
                DB::table('task_assignees')->updateOrInsert(
                    ['task_id' => $task->id, 'user_id' => $task->assigned_to],
                    ['created_at' => now(), 'updated_at' => now()]
                );

                // Ensure the assigned user is formally enrolled in this committee
                ProjectRoleAssignment::firstOrCreate(
                    [
                        'project_id' => $project->id,
                        'committee_id' => $committee->id,
                        'user_id' => $task->assigned_to,
                    ],
                    [
                        'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
                    ]
                );
            }

            // Save checklist items if provided
            $checklist = $request->input('checklist', []);
            if (is_array($checklist)) {
                foreach ($checklist as $index => $itemContent) {
                    $content = trim((string) $itemContent);
                    if ($content !== '') {
                        $task->checklistItems()->create([
                            'content' => $content,
                            'is_completed' => false,
                            'order' => $index,
                        ]);
                    }
                }
            }

            return $task;
        });

        // Notify assigned member if assigned upon creation
        if ($task->assigned_to && $task->assignee) {
            $task->assignee->notify(new TaskAssignedNotification($task, $activity, $committee, $project));
        }

        return $this->redirectAfterTaskAction($request, $project, $committee, $activity, 'Task created successfully.');
    }

    /**
     * Update the specified task.
     */
    public function update(UpdateTaskRequest $request, Project $project, Committee $committee, Activity $activity, Task $task): RedirectResponse
    {
        // 1. Strict hierarchy parentage checks
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        if ((int) $activity->committee_id !== (int) $committee->id || (int) $activity->project_id !== (int) $project->id) {
            abort(404, 'Activity not found in this committee.');
        }

        if ((int) $task->activity_id !== (int) $activity->id) {
            abort(404, 'Task not found in this activity.');
        }

        // 2. Authorize
        Gate::authorize('update', $task);

        $authService = app(AuthorizationService::class);
        $canManageConfig = $authService->canManageTaskConfiguration($request->user(), $task);
        $canAssistAssign = $authService->canAssistTaskAssignment($request->user(), $task);

        $validated = $request->validated();
        if (! $canManageConfig) {
            $configKeys = array_intersect(
                array_keys($validated),
                ['title', 'description', 'due_date', 'priority', 'requires_review']
            );
            if (! empty($configKeys)) {
                abort(403, 'Only the Committee Chair may edit task requirements and schedule.');
            }
        }

        if (! $canAssistAssign && array_key_exists('assigned_to', $validated)) {
            abort(403, 'Members cannot assign tasks to others.');
        }

        if ($task->requires_review && isset($validated['status'])) {
            if ($validated['status'] === Task::STATUS_COMPLETED) {
                return back()->withErrors([
                    'status' => 'Tasks requiring review must be approved by the Committee Chair.',
                ]);
            }
            if ($validated['status'] === Task::STATUS_UNDER_REVIEW && $task->evidences()->count() === 0) {
                return back()->withErrors([
                    'status' => 'Please attach at least one Evidence / MOV file before submitting for review.',
                ]);
            }
        }

        $oldAssigneeId = $task->assigned_to;
        $task->update($validated);

        // Notify newly assigned member if assignment changed
        if ($request->has('assigned_to')) {
            $newAssigneeId = $task->assigned_to;
            if ($newAssigneeId) {
                ProjectRoleAssignment::firstOrCreate(
                    [
                        'project_id' => $project->id,
                        'committee_id' => $committee->id,
                        'user_id' => $newAssigneeId,
                    ],
                    [
                        'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
                    ]
                );
            }
            if ($newAssigneeId && (int) $newAssigneeId !== (int) $oldAssigneeId && $task->assignee) {
                $task->assignee->notify(new TaskAssignedNotification($task, $activity, $committee, $project));
            }
        }

        return $this->redirectAfterTaskAction($request, $project, $committee, $activity, 'Task updated successfully.');
    }

    /**
     * Remove the specified task from storage.
     */
    public function destroy(Project $project, Committee $committee, Activity $activity, Task $task): RedirectResponse
    {
        // 1. Strict hierarchy parentage checks
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        if ((int) $activity->committee_id !== (int) $committee->id || (int) $activity->project_id !== (int) $project->id) {
            abort(404, 'Activity not found in this committee.');
        }

        if ((int) $task->activity_id !== (int) $activity->id) {
            abort(404, 'Task not found in this activity.');
        }

        // 2. Authorize
        Gate::authorize('delete', $task);

        $task->delete();

        return $this->redirectAfterTaskAction(request(), $project, $committee, $activity, 'Task deleted successfully.');
    }

    /**
     * Submit the task for staff review.
     */
    public function submit(SubmitTaskRequest $request, Project $project, Committee $committee, Activity $activity, Task $task): RedirectResponse
    {
        // 1. Strict hierarchy parentage checks
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        if ((int) $activity->committee_id !== (int) $committee->id || (int) $activity->project_id !== (int) $project->id) {
            abort(404, 'Activity not found in this committee.');
        }

        if ((int) $task->activity_id !== (int) $activity->id) {
            abort(404, 'Task not found in this activity.');
        }

        // 2. Authorize
        Gate::authorize('submitReview', $task);

        if ($task->requires_review && $task->evidences()->count() === 0) {
            return back()->withErrors([
                'evidence' => 'Please attach at least one Evidence / MOV file before submitting this task for review.',
            ]);
        }

        DB::transaction(function () use ($task, $committee, $activity, $project, $request) {
            $task->update([
                'status' => Task::STATUS_UNDER_REVIEW,
            ]);

            // Notify Committee Chair reviewer(s)
            $staffUsers = $committee->roleAssignments()
                ->whereIn('role', [\App\Services\Authorization\RoleRegistry::ROLE_COMMITTEE_CHAIR, 'Project Committee', 'Project Staff'])
                ->with('user')
                ->get()
                ->pluck('user')
                ->filter();

            foreach ($staffUsers as $staff) {
                if ($staff->id !== $request->user()->id) {
                    $staff->notify(new TaskSubmittedForReviewNotification(
                        $task,
                        $activity,
                        $committee,
                        $project,
                        $request->user()
                    ));
                }
            }
        });

        return $this->redirectAfterTaskAction($request, $project, $committee, $activity, 'Task submitted for review successfully.');
    }

    /**
     * Approve the task (Mark Completed).
     */
    public function approve(ReviewTaskRequest $request, Project $project, Committee $committee, Activity $activity, Task $task): RedirectResponse
    {
        // 1. Strict hierarchy parentage checks
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        if ((int) $activity->committee_id !== (int) $committee->id || (int) $activity->project_id !== (int) $project->id) {
            abort(404, 'Activity not found in this committee.');
        }

        if ((int) $task->activity_id !== (int) $activity->id) {
            abort(404, 'Task not found in this activity.');
        }

        // 2. Authorize
        Gate::authorize('review', $task);

        DB::transaction(function () use ($task, $activity, $committee, $project, $request) {
            $task->update([
                'status' => Task::STATUS_COMPLETED,
            ]);

            // Notify assigned member
            if ($task->assigned_to && $task->assignee && $task->assignee->id !== $request->user()->id) {
                $task->assignee->notify(new TaskReviewedNotification(
                    $task,
                    $activity,
                    $committee,
                    $project,
                    $request->user(),
                    Task::STATUS_COMPLETED,
                    null
                ));
            }
        });

        return $this->redirectAfterTaskAction($request, $project, $committee, $activity, 'Task approved and marked as completed.');
    }

    /**
     * Return the task for revision.
     */
    public function returnForRevision(ReviewTaskRequest $request, Project $project, Committee $committee, Activity $activity, Task $task): RedirectResponse
    {
        // 1. Strict hierarchy parentage checks
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        if ((int) $activity->committee_id !== (int) $committee->id || (int) $activity->project_id !== (int) $project->id) {
            abort(404, 'Activity not found in this committee.');
        }

        if ((int) $task->activity_id !== (int) $activity->id) {
            abort(404, 'Task not found in this activity.');
        }

        // 2. Authorize
        Gate::authorize('review', $task);

        $feedback = $request->validated('review_feedback');

        DB::transaction(function () use ($task, $feedback, $activity, $committee, $project, $request) {
            $task->update([
                'status' => Task::STATUS_RETURNED,
            ]);

            // Notify assigned member with review feedback
            if ($task->assigned_to && $task->assignee && $task->assignee->id !== $request->user()->id) {
                $task->assignee->notify(new TaskReviewedNotification(
                    $task,
                    $activity,
                    $committee,
                    $project,
                    $request->user(),
                    Task::STATUS_RETURNED,
                    $feedback
                ));
            }
        });

        return $this->redirectAfterTaskAction($request, $project, $committee, $activity, 'Task returned for revision.');
    }

    /**
     * Resubmit a returned task back to In Progress.
     */
    public function resubmit(ResubmitTaskRequest $request, Project $project, Committee $committee, Activity $activity, Task $task): RedirectResponse
    {
        // 1. Strict hierarchy parentage checks
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        if ((int) $activity->committee_id !== (int) $committee->id || (int) $activity->project_id !== (int) $project->id) {
            abort(404, 'Activity not found in this committee.');
        }

        if ((int) $task->activity_id !== (int) $activity->id) {
            abort(404, 'Task not found in this activity.');
        }

        // 2. Authorize
        Gate::authorize('resubmit', $task);

        DB::transaction(function () use ($task) {
            $task->update([
                'status' => Task::STATUS_IN_PROGRESS,
            ]);
        });

        return $this->redirectAfterTaskAction($request, $project, $committee, $activity, 'Task resubmitted and moved to in progress.');
    }

    /**
     * Rank verified committee or project candidates for a specific task scope using strengths and CV credentials.
     */
    public function recommendAssignees(
        Request $request,
        Project $project,
        AuthorizationService $authService,
        OllamaResumeScreeningService $screeningService
    ): JsonResponse {
        $user = $request->user();

        if (! $user || $authService->isAdmin($user)) {
            abort(403, 'System Administrators cannot deliberate task assignees.');
        }

        $hasCommitteeLeadershipInProject = $project->committees->contains(function ($c) use ($user, $authService) {
            return $authService->isStaffInCommittee($user, $c) || $authService->isCommitteeCoChair($user, $c);
        });

        if (! $hasCommitteeLeadershipInProject) {
            abort(403, 'Unauthorized to deliberate task assignees.');
        }

        $validated = $request->validate([
            'task_title' => ['required', 'string', 'max:255'],
            'task_description' => ['nullable', 'string', 'max:5000'],
            'committee_id' => ['nullable', 'integer', 'exists:committees,id'],
            'activity_id' => ['nullable', 'integer', 'exists:activities,id'],
            'task_id' => ['nullable', 'integer', 'exists:tasks,id'],
            'use_ollama' => ['nullable', 'boolean'],
        ]);

        $committee = null;
        if (! empty($validated['committee_id'])) {
            $committee = $project->committees()->where('id', (int) $validated['committee_id'])->first();
            if (! $committee) {
                abort(404, 'Selected committee not found in this project.');
            }

            $authorized = $authService->isStaffInCommittee($user, $committee)
                || $authService->isCommitteeCoChair($user, $committee);

            if (! $authorized) {
                abort(403, 'Unauthorized to deliberate task assignees.');
            }
        } else {
            $committee = $project->committees->first(function ($c) use ($user, $authService) {
                return $authService->isStaffInCommittee($user, $c) || $authService->isCommitteeCoChair($user, $c);
            });

            if (! $committee) {
                abort(403, 'Unauthorized to deliberate task assignees.');
            }
        }

        $activityId = null;
        if (! empty($validated['activity_id'])) {
            $activityModel = $committee->activities()->where('id', (int) $validated['activity_id'])->first();
            if (! $activityModel) {
                abort(404, 'Selected deliverable not found in this committee.');
            }
            $activityId = (int) $activityModel->id;
        }

        $taskId = null;
        if (! empty($validated['task_id'])) {
            $taskModel = \App\Models\Task::query()
                ->where('id', (int) $validated['task_id'])
                ->whereHas('activity', fn ($q) => $q->where('committee_id', $committee->id))
                ->first();
            if (! $taskModel) {
                abort(404, 'Selected task not found in this committee.');
            }
            $taskId = (int) $taskModel->id;
            $activityId = $activityId ?? (int) $taskModel->activity_id;
        }

        $memberRoleIds = $committee->roleAssignments()
            ->whereIn('role', [RoleRegistry::ROLE_MEMBER, 'Committee Staff', 'Project Member', 'Member'])
            ->pluck('user_id');
        $coChairIds = $committee->coChairDesignations()->pluck('user_id');
        $committeeScopedIds = $memberRoleIds->merge($coChairIds)->unique()->values();

        // When a newly created or S.O.-imported committee has no members yet, expand safely to Committee Chair,
        // then Event Participants, then verified institutional faculty so Eligibility never appears empty.
        $candidateIds = $committeeScopedIds;
        if ($candidateIds->isEmpty()) {
            $candidateIds = $committee->roleAssignments()
                ->pluck('user_id')
                ->merge($coChairIds)
                ->unique()
                ->values();
        }

        $candidates = User::query()
            ->whereIn('id', $candidateIds)
            ->whereNotNull('email_verified_at')
            ->where('is_admin', false)
            ->where('id', '!=', $user->id)
            ->with(['resume', 'skillRatings.skill'])
            ->get();

        if ($candidates->isEmpty()) {
            $eventIds = ProjectRoleAssignment::where('project_id', $project->id)
                ->pluck('user_id')
                ->merge($project->coChairDesignations()->pluck('user_id'))
                ->push($project->created_by)
                ->filter(fn ($id) => (int) $id !== (int) $user->id)
                ->unique()
                ->values();

            if ($eventIds->isNotEmpty()) {
                $candidates = User::query()
                    ->whereIn('id', $eventIds)
                    ->whereNotNull('email_verified_at')
                    ->where('is_admin', false)
                    ->with(['resume', 'skillRatings.skill'])
                    ->get();
            }
        }

        if ($candidates->isEmpty()) {
            $candidates = User::query()
                ->whereNotNull('email_verified_at')
                ->where('is_admin', false)
                ->where('id', '!=', $user->id)
                ->with(['resume', 'skillRatings.skill'])
                ->orderBy('name')
                ->limit(15)
                ->get();
        }

        $committeeMemberLookup = $committeeScopedIds->map(fn ($id) => (int) $id)->all();

        $skillRequirements = $screeningService->resolveSkillRequirementsForScope(
            trim($validated['task_title'] . ' ' . ($validated['task_description'] ?? '')),
            $taskId,
            $activityId
        );

        $recommendations = $screeningService->rankCandidatesForTask(
            $validated['task_title'],
            $validated['task_description'] ?? null,
            $committee?->name,
            $candidates,
            (bool) ($validated['use_ollama'] ?? false),
            $skillRequirements
        );

        $eventParticipantUserIds = ProjectRoleAssignment::where('project_id', $project->id)
            ->pluck('user_id')
            ->all();
        $coChairUserIds = $project->coChairDesignations()->pluck('user_id')->all();
        $allEventUserIds = array_map('intval', array_unique(array_merge($eventParticipantUserIds, $coChairUserIds, [(int) $project->created_by])));

        $recommendations = $recommendations->map(function ($rec) use ($allEventUserIds, $committeeMemberLookup) {
            $uid = (int) ($rec['user_id'] ?? 0);
            $rec['is_event_participant'] = in_array($uid, $allEventUserIds, true);
            $rec['is_committee_member'] = in_array($uid, $committeeMemberLookup, true);
            return $rec;
        });

        return response()->json([
            'success' => true,
            'ollama_active' => $screeningService->isAvailable(),
            'recommendations' => $recommendations,
        ]);
    }

    /**
     * Helper to redirect either back to project tasks tab or to activity show depending on referer.
     */
    protected function redirectAfterTaskAction($request, Project $project, Committee $committee, Activity $activity, string $statusMessage): RedirectResponse
    {
        $referer = $request->header('referer');
        if ($referer && str_contains($referer, '/projects/' . $project->id) && ! str_contains($referer, '/activities/')) {
            return redirect()->route('projects.show', [
                'project' => $project->id,
                'tab' => 'tasks',
            ])->with('status', $statusMessage);
        }

        return redirect()->route('projects.committees.activities.show', [
            'project' => $project->id,
            'committee' => $committee->id,
            'activity' => $activity->id,
        ])->with('status', $statusMessage);
    }
}

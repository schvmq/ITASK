<?php

namespace App\Http\Controllers;

use App\Http\Requests\ReviewActivityRequest;
use App\Http\Requests\SendActivityReminderRequest;
use App\Http\Requests\StoreActivityRequest;
use App\Http\Requests\SubmitActivityRequest;
use App\Http\Requests\UpdateActivityRequest;
use App\Models\Activity;
use App\Models\ChecklistItem;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Notifications\ActivityAssignedNotification;
use App\Notifications\ActivityReminderNotification;
use App\Notifications\ActivityReviewedNotification;
use App\Notifications\ActivitySubmittedForReviewNotification;
use App\Services\Cache\TabCache;
use App\Services\ProjectProgressService;
use App\Support\SafeNotifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class ActivityController extends Controller
{
    public function __construct(
        protected ProjectProgressService $progressService
    ) {}
    /**
     * Store a newly created activity in storage.
     */
    public function store(StoreActivityRequest $request, Project $project, Committee $committee): RedirectResponse
    {
        // 1. Verify parent hierarchy relationship
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee does not belong to this project.');
        }

        // 2. Authorize
        Gate::authorize('create', [Activity::class, $committee]);

        $activity = $committee->activities()->create([
            'project_id'  => $project->id,
            'created_by'  => Auth::id(),
            'title'       => $request->validated('title'),
            'description' => $request->validated('description'),
            'start_date'  => $request->validated('start_date'),
            'due_date'    => $request->validated('due_date'),
            'status'      => $request->validated('status', Activity::STATUS_TO_DO),
        ]);

        if ($request->filled('required_skill_ids')) {
            app(\App\Services\Skills\SkillProfileService::class)->syncDeliverableRequirements(
                $activity,
                $request->validated('required_skill_ids') ?? []
            );
        }

        // Notify assigned committee staff and members of the new activity assignment
        $assignedUsers = $committee->roleAssignments()
            ->with('user')
            ->get()
            ->pluck('user')
            ->filter()
            ->reject(fn ($u) => (int) $u->id === (int) Auth::id())
            ->unique('id');

        foreach ($assignedUsers as $recipient) {
            SafeNotifier::send($recipient, new ActivityAssignedNotification(
                $activity,
                $committee,
                $project,
                Auth::user()
            ));
        }

        return redirect()->route('projects.committees.activities.show', [
            'project' => $project->id,
            'committee' => $committee->id,
            'activity' => $activity->id,
        ])->with('status', 'Activity created successfully.');
    }

    /**
     * Display the specified activity details with its task list.
     */
    public function show(Project $project, Committee $committee, Activity $activity): Response
    {
        // 1. Strict hierarchy parentage checks
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        if ((int) $activity->committee_id !== (int) $committee->id || (int) $activity->project_id !== (int) $project->id) {
            abort(404, 'Activity not found in this committee.');
        }

        // 2. Authorize view
        Gate::authorize('view', $activity);

        $activity->load([
            'creator',
            'reviewer',
            'skillRequirements',
            'committee.staffAssignment.user',
            'tasks.assignee',
            'tasks.assignees',
            'tasks.checklistItems',
            'tasks.evidences.uploader',
            'tasks.skillRequirements',
        ]);

        $user = Auth::user();
        $authService = app(\App\Services\Authorization\AuthorizationService::class);

        // Eligible assignees for tasks: strictly existing assignable Members (including Committee Co-Chairs)
        $coChairUserIds = $committee->coChairDesignations()->pluck('user_id')->map(fn ($id) => (int) $id)->all();
        $eligibleAssignees = $committee->memberAssignments()
            ->with('user')
            ->get()
            ->filter(fn ($assignment) => $assignment->user && $authService->isCommitteeMemberAssignable((int) $assignment->user->id, $committee))
            ->map(fn ($assignment) => [
                'id' => $assignment->user->id,
                'name' => $assignment->user->name,
                'email' => $assignment->user->email,
                'role' => in_array((int) $assignment->user->id, $coChairUserIds, true) ? 'Co-Chair' : 'Member',
            ])
            ->unique('id')
            ->values()
            ->all();

        $activityProgress = $this->progressService->calculateActivityProgress($activity);

        $activityData = [
            'id'              => (string) $activity->id,
            'title'           => $activity->title,
            'description'     => $activity->description,
            'status'          => $activity->status,
            'progress'        => $activityProgress['progress'],
            'tasks_count'     => $activityProgress['total_tasks'],
            'completed_tasks_count' => $activityProgress['completed_tasks'],
            'start_date'      => $activity->start_date?->format('M d, Y'),
            'start_date_raw'  => $activity->start_date?->format('Y-m-d'),
            'due_date'        => $activity->due_date?->format('M d, Y'),
            'due_date_raw'    => $activity->due_date?->format('Y-m-d'),
            'submission_notes' => $activity->submission_notes,
            'review_feedback' => $activity->review_feedback,
            'reviewed_at' => $activity->reviewed_at?->format('M d, Y, g:i A'),
            'reviewed_at_raw' => $activity->reviewed_at?->toISOString(),
            'created_at' => $activity->created_at?->format('M d, Y'),
            'required_skill_ids' => $activity->skillRequirements->pluck('skill_id')->map(fn ($id) => (int) $id)->values()->all(),
            'creator' => $activity->creator ? [
                'id' => $activity->creator->id,
                'name' => $activity->creator->name,
                'email' => $activity->creator->email,
            ] : null,
            'reviewer' => $activity->reviewer ? [
                'id' => $activity->reviewer->id,
                'name' => $activity->reviewer->name,
                'email' => $activity->reviewer->email,
            ] : null,
            'can' => [
                'update' => $user ? Gate::forUser($user)->allows('update', $activity) : false,
                'delete' => $user ? Gate::forUser($user)->allows('delete', $activity) : false,
                'createTask' => $user ? Gate::forUser($user)->allows('create', [Task::class, $activity]) : false,
                'submit' => $user ? Gate::forUser($user)->allows('submit', $activity) && in_array($activity->status, [Activity::STATUS_TO_DO, Activity::STATUS_IN_PROGRESS, Activity::STATUS_RETURNED], true) : false,
                'review' => $user ? Gate::forUser($user)->allows('review', $activity) && $activity->status === Activity::STATUS_UNDER_REVIEW : false,
                'sendReminder' => $user ? Gate::forUser($user)->allows('sendReminder', $activity) : false,
            ],
            'tasks' => $activity->tasks
                ->filter(fn ($task) => $user && $authService->canViewTask($user, $task))
                ->sortBy(fn ($task) => Task::statusSortRank($task->status))
                ->map(fn ($task) => [
                    'id'              => (string) $task->id,
                    'title'           => $task->title,
                    'description'     => $task->description,
                    'status'          => $task->status,
                    'priority'        => $task->priority ?? 'Medium',
                    'progress'        => $task->status === Task::STATUS_COMPLETED ? 100 : 0,
                    'is_completed'    => $task->status === Task::STATUS_COMPLETED,
                    'requires_review' => (bool) $task->requires_review,
                    'started_at'      => $task->started_at?->format('M d, Y g:i A'),
                    'started_at_date' => $task->started_at?->format('M d, Y'),
                    'due_date'        => $task->due_date?->format('M d, Y'),
                    'due_date_raw'    => $task->due_date?->format('Y-m-d'),
                    'is_assigned_to_me' => $user ? $authService->isUserAssignedToTask($user, $task) : false,
                    'assignee'        => $task->assignee ? [
                    'id'    => $task->assignee->id,
                    'name'  => $task->assignee->name,
                    'email' => $task->assignee->email,
                ] : null,
                'assignees' => ($task->assignees->isNotEmpty()
                    ? $task->assignees->map(fn ($u) => ['id' => $u->id, 'name' => $u->name, 'email' => $u->email])->values()->all()
                    : ($task->assignee ? [['id' => $task->assignee->id, 'name' => $task->assignee->name, 'email' => $task->assignee->email]] : [])),
                'required_skill_ids' => $task->skillRequirements->pluck('skill_id')->map(fn ($id) => (int) $id)->values()->all(),
                'checklist_items' => $task->checklistItems->map(fn ($item) => [
                    'id'           => (string) $item->id,
                    'content'      => $item->content,
                    'is_completed' => $item->is_completed,
                    'order'        => $item->order,
                ])->values()->all(),
                'evidences' => $task->evidences->map(fn ($ev) => [
                    'id'                  => (string) $ev->id,
                    'original_name'       => $ev->original_name,
                    'file_size'           => $ev->file_size,
                    'file_size_formatted' => $this->formatFileSize($ev->file_size),
                    'mime_type'           => $ev->mime_type,
                    'remarks'             => $ev->remarks,
                    'is_shared_event_wide'=> (bool) $ev->is_shared_event_wide,
                    'uploaded_at'         => $ev->created_at?->format('M d, Y, g:i A'),
                    'uploader'            => $ev->uploader ? [
                        'id'   => $ev->uploader->id,
                        'name' => $ev->uploader->name,
                    ] : null,
                    'download_url'        => route('projects.committees.activities.tasks.evidence.download', [
                        'project'   => $project->id,
                        'committee' => $committee->id,
                        'activity'  => $activity->id,
                        'task'      => $task->id,
                        'evidence'  => $ev->id,
                    ]),
                    'can' => [
                        'delete' => $user ? Gate::forUser($user)->allows('deleteEvidence', [$task, $ev]) : false,
                        'toggleShare' => $user ? Gate::forUser($user)->allows('toggleEventWideShare', [$task, $ev]) : false,
                    ],
                ])->values()->all(),
                'can' => app(\App\Services\Authorization\AuthorizationService::class)->getTaskCapabilities($user, $task),
            ])->values()->all(),
        ];

        return Inertia::render('Activities/Show', [
            'project' => [
                'id' => (string) $project->id,
                'title' => $project->title,
                'status' => $project->status,
            ],
            'committee' => [
                'id' => (string) $committee->id,
                'name' => $committee->name,
                'head' => $committee->staffAssignment?->user ? [
                    'id' => $committee->staffAssignment->user->id,
                    'name' => $committee->staffAssignment->user->name,
                    'email' => $committee->staffAssignment->user->email,
                ] : null,
            ],
            'activity' => $activityData,
            'eligibleAssignees' => $eligibleAssignees,
            'skillCatalog' => app(\App\Services\Skills\SkillProfileService::class)->getCatalogForPicker(),
        ]);
    }

    /**
     * Update the specified activity.
     */
    public function update(UpdateActivityRequest $request, Project $project, Committee $committee, Activity $activity): RedirectResponse
    {
        // 1. Strict hierarchy parentage checks
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        if ((int) $activity->committee_id !== (int) $committee->id || (int) $activity->project_id !== (int) $project->id) {
            abort(404, 'Activity not found in this committee.');
        }

        // 2. Authorize
        Gate::authorize('update', $activity);

        $activity->update($request->validated());

        if ($request->has('required_skill_ids')) {
            app(\App\Services\Skills\SkillProfileService::class)->syncDeliverableRequirements(
                $activity,
                $request->validated('required_skill_ids') ?? []
            );
        }

        return redirect()->route('projects.committees.activities.show', [
            'project' => $project->id,
            'committee' => $committee->id,
            'activity' => $activity->id,
        ])->with('status', 'Activity updated successfully.');
    }

    /**
     * Remove the specified activity from storage.
     */
    public function destroy(Project $project, Committee $committee, Activity $activity): RedirectResponse
    {
        // 1. Strict hierarchy parentage checks
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        if ((int) $activity->committee_id !== (int) $committee->id || (int) $activity->project_id !== (int) $project->id) {
            abort(404, 'Activity not found in this committee.');
        }

        // 2. Authorize
        Gate::authorize('delete', $activity);

        $activity->delete();

        return redirect()->route('projects.committees.show', [
            'project' => $project->id,
            'committee' => $committee->id,
        ])->with('status', 'Activity deleted successfully.');
    }

    /**
     * Submit the specified activity for staff review.
     */
    public function submit(SubmitActivityRequest $request, Project $project, Committee $committee, Activity $activity): RedirectResponse
    {
        // 1. Strict hierarchy parentage checks
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        if ((int) $activity->committee_id !== (int) $committee->id || (int) $activity->project_id !== (int) $project->id) {
            abort(404, 'Activity not found in this committee.');
        }

        // 2. Authorize
        Gate::authorize('submit', $activity);

        DB::transaction(function () use ($activity, $request, $committee, $project) {
            // 3. Update status & submission notes
            $activity->update([
                'status' => Activity::STATUS_UNDER_REVIEW,
                'submission_notes' => $request->validated('submission_notes'),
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
                    SafeNotifier::send($staff, new ActivitySubmittedForReviewNotification(
                        $activity,
                        $committee,
                        $project,
                        $request->user()
                    ));
                }
            }
        });

        return redirect()->route('projects.committees.activities.show', [
            'project' => $project->id,
            'committee' => $committee->id,
            'activity' => $activity->id,
        ])->with('status', 'Activity submitted for review successfully.');
    }

    /**
     * Review the specified activity (Mark Completed or Return for Revision).
     */
    public function review(ReviewActivityRequest $request, Project $project, Committee $committee, Activity $activity): RedirectResponse
    {
        // 1. Strict hierarchy parentage checks
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        if ((int) $activity->committee_id !== (int) $committee->id || (int) $activity->project_id !== (int) $project->id) {
            abort(404, 'Activity not found in this committee.');
        }

        // 2. Authorize
        Gate::authorize('review', $activity);

        $action = $request->validated('action');
        $message = '';

        DB::transaction(function () use ($action, $request, $activity, $committee, $project, &$message) {
            if (in_array($action, ['complete', 'mark_completed'], true)) {
                $status = Activity::STATUS_COMPLETED;
                $feedback = null;
                $activity->update([
                    'status' => $status,
                    'reviewed_by' => $request->user()->id,
                    'reviewed_at' => now(),
                    'review_feedback' => null,
                ]);
                $message = 'Activity marked as completed.';
            } else {
                $status = Activity::STATUS_RETURNED;
                $feedback = $request->validated('review_feedback');
                $activity->update([
                    'status' => $status,
                    'reviewed_by' => $request->user()->id,
                    'reviewed_at' => now(),
                    'review_feedback' => $feedback,
                ]);
                $message = 'Activity returned for revision.';
            }

            // Notify relevant owning/submitting members and creator
            $recipients = collect([$activity->creator])
                ->merge($activity->tasks()->with('assignee')->get()->pluck('assignee'))
                ->filter()
                ->unique('id')
                ->reject(fn ($u) => $u->id === $request->user()->id);

            foreach ($recipients as $recipient) {
                SafeNotifier::send($recipient, new ActivityReviewedNotification(
                    $activity,
                    $committee,
                    $project,
                    $request->user(),
                    $status,
                    $feedback
                ));
            }
        });

        return redirect()->route('projects.committees.activities.show', [
            'project' => $project->id,
            'committee' => $committee->id,
            'activity' => $activity->id,
        ])->with('status', $message);
    }

    /**
     * Mark the activity as completed (alias to review).
     */
    public function markCompleted(ReviewActivityRequest $request, Project $project, Committee $committee, Activity $activity): RedirectResponse
    {
        return $this->review($request, $project, $committee, $activity);
    }

    /**
     * Return the activity for revision (alias to review).
     */
    public function returnForRevision(ReviewActivityRequest $request, Project $project, Committee $committee, Activity $activity): RedirectResponse
    {
        return $this->review($request, $project, $committee, $activity);
    }

    /**
     * Send a manual reminder to personnel assigned to the activity.
     */
    public function sendReminder(SendActivityReminderRequest $request, Project $project, Committee $committee, Activity $activity): RedirectResponse|JsonResponse
    {
        // 1. Strict hierarchy parentage checks
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        if ((int) $activity->committee_id !== (int) $committee->id || (int) $activity->project_id !== (int) $project->id) {
            abort(404, 'Activity not found in this committee.');
        }

        // 2. Authorize
        Gate::authorize('sendReminder', $activity);

        // 3. Prevent duplicate submission from rapid accidental double clicks
        $lockKey = "activity_reminder_{$activity->id}_{$request->user()->id}";
        $lock = Cache::lock($lockKey, 5);

        if (! $lock->get()) {
            if ($request->wantsJson() && ! $request->header('X-Inertia')) {
                return response()->json([
                    'success' => false,
                    'message' => 'A reminder was already submitted recently.',
                ], 429);
            }

            return redirect()->route('projects.committees.activities.show', [
                'project' => $project->id,
                'committee' => $committee->id,
                'activity' => $activity->id,
            ])->with('status', 'A reminder was already submitted recently.');
        }

        $customMessage = $request->validated('message');

        // 4. Resolve recipients: ONLY users explicitly assigned to incomplete Tasks under this Activity
        //    (primary assignee or multi-assignee pivot). Committee membership alone is NOT sufficient.
        $recipients = $activity
            ->tasks()
            ->where('status', '!=', Task::STATUS_COMPLETED)
            ->with(['assignee', 'assignees'])
            ->get()
            ->flatMap(function (Task $task) {
                $users = collect();
                if ($task->assignee) {
                    $users->push($task->assignee);
                }
                foreach ($task->assignees as $extra) {
                    $users->push($extra);
                }

                return $users;
            })
            ->filter()
            ->reject(fn ($u) => (int) $u->id === (int) $request->user()->id)
            ->unique('id')
            ->values();

        foreach ($recipients as $recipient) {
            SafeNotifier::send($recipient, new ActivityReminderNotification(
                $activity,
                $committee,
                $project,
                $request->user(),
                $customMessage
            ));
            TabCache::forgetUser(TabCache::NOTIFICATIONS, $recipient->id);
        }

        $messageCount = $recipients->count();
        $statusMessage = $messageCount > 0
            ? "Reminder sent to {$messageCount} assigned personnel."
            : 'No other personnel assigned to this activity to notify.';

        if ($request->wantsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'success' => true,
                'message' => $statusMessage,
                'recipients_count' => $messageCount,
            ]);
        }

        return redirect()->route('projects.committees.activities.show', [
            'project' => $project->id,
            'committee' => $committee->id,
            'activity' => $activity->id,
        ])->with('status', $statusMessage);
    }

    /**
     * Format raw bytes into human-readable representation.
     */
    private function formatFileSize(int $bytes): string
    {
        if ($bytes >= 1048576) {
            return round($bytes / 1048576, 2) . ' MB';
        }
        if ($bytes >= 1024) {
            return round($bytes / 1024, 1) . ' KB';
        }
        return $bytes . ' B';
    }
}

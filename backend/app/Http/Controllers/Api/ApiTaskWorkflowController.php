<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\ResubmitTaskRequest;
use App\Http\Requests\StoreChecklistItemRequest;
use App\Http\Requests\StoreTaskEvidenceRequest;
use App\Http\Requests\StoreTaskRequest;
use App\Http\Requests\SubmitTaskRequest;
use App\Http\Requests\UpdateChecklistItemRequest;
use App\Http\Requests\UpdateTaskRequest;
use App\Models\Activity;
use App\Models\ChecklistItem;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\TaskEvidence;
use App\Notifications\TaskAssignedNotification;
use App\Notifications\TaskReviewedNotification;
use App\Notifications\TaskSubmittedForReviewNotification;
use App\Services\Authorization\AuthorizationService;
use App\Services\Authorization\RoleRegistry;
use App\Services\ProjectProgressService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ApiTaskWorkflowController extends Controller
{
    public function __construct(
        protected AuthorizationService $authService = new AuthorizationService()
    ) {}

    /**
     * Create a task under an activity.
     */
    public function storeTask(StoreTaskRequest $request, Project $project, Committee $committee, Activity $activity): JsonResponse
    {
        $this->verifyHierarchy($project, $committee, $activity);
        Gate::authorize('create', [Task::class, $activity]);

        try {
            app(\App\Services\DuplicateGuardService::class)->assertUniqueTaskInCommittee(
                $committee,
                (string) $request->validated('title')
            );
        } catch (\App\Exceptions\DuplicateEntityException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'errors' => ['title' => [$e->getMessage()]],
                'existing_task' => $e->conflict,
            ], 422);
        }

        $assigneeIds = $request->has('assignee_ids')
            ? collect($request->input('assignee_ids', []))->filter()->map(fn ($id) => (int) $id)->unique()->values()->all()
            : ($request->validated('assigned_to') ? [(int) $request->validated('assigned_to')] : []);

        $task = $activity->tasks()->create([
            'title' => $request->validated('title'),
            'description' => $request->validated('description'),
            'due_date' => $request->validated('due_date'),
            'status' => Task::STATUS_TO_DO,
            'assigned_to' => $assigneeIds[0] ?? null,
            'requires_review' => $request->boolean('requires_review', false),
        ]);

        if (! empty($assigneeIds)) {
            $task->assignees()->sync($assigneeIds);
        }

        if ($request->filled('required_skill_ids')) {
            app(\App\Services\Skills\SkillProfileService::class)->syncTaskRequirements(
                $task,
                $request->validated('required_skill_ids') ?? []
            );
        }

        $activity->reopenToInProgressIfIncomplete();

        if (! empty($assigneeIds)) {
            $assignedUsers = \App\Models\User::whereIn('id', $assigneeIds)->get();
            foreach ($assignedUsers as $assigneeUser) {
                try {
                    $assigneeUser->notify(new TaskAssignedNotification($task, $activity, $committee, $project));
                } catch (\Throwable $e) {
                    report($e);
                }
            }
        }

        ProjectProgressService::clearProjectProgressCache($project->id);

        return response()->json([
            'message' => 'Task created successfully.',
            'task' => [
                'id' => $task->id,
                'title' => $task->title,
                'status' => $task->status,
                'due_date' => $task->due_date?->format('Y-m-d'),
                'requires_review' => (bool) $task->requires_review,
            ],
        ], 201);
    }

    /**
     * Update task configuration or execution state.
     */
    public function updateTask(UpdateTaskRequest $request, Project $project, Committee $committee, Activity $activity, Task $task): JsonResponse
    {
        $this->verifyHierarchy($project, $committee, $activity, $task);
        Gate::authorize('update', $task);

        $canManageConfig = $this->authService->canManageTaskConfiguration($request->user(), $task);
        $canAssistAssign = $this->authService->canAssistTaskAssignment($request->user(), $task);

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

        if (! $canAssistAssign && (array_key_exists('assigned_to', $validated) || array_key_exists('assignee_ids', $validated))) {
            abort(403, 'Members cannot assign tasks to others.');
        }

        if ($task->requires_review && isset($validated['status'])) {
            if ($validated['status'] === Task::STATUS_COMPLETED) {
                return response()->json([
                    'message' => 'Tasks requiring review must be approved by the Committee Chair.',
                    'errors' => ['status' => ['Tasks requiring review must be approved by the Committee Chair.']],
                ], 422);
            }
            if ($validated['status'] === Task::STATUS_UNDER_REVIEW && $task->evidences()->doesntExist()) {
                return response()->json([
                    'message' => 'Please attach at least one Evidence / MOV file before submitting for review.',
                    'errors' => ['status' => ['Please attach at least one Evidence / MOV file before submitting for review.']],
                ], 422);
            }
        }

        $oldAssigneeIds = $task->assignees()->pluck('users.id')
            ->when($task->assigned_to, fn ($c) => $c->push($task->assigned_to))
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();

        $hasAssignmentChange = $request->has('assignee_ids') || array_key_exists('assigned_to', $validated);
        $newAssigneeIds = $hasAssignmentChange
            ? ($request->has('assignee_ids')
                ? collect($request->input('assignee_ids', []))->filter()->map(fn ($id) => (int) $id)->unique()->values()->all()
                : ($validated['assigned_to'] ? [(int) $validated['assigned_to']] : []))
            : $oldAssigneeIds;

        if ($hasAssignmentChange) {
            $validated['assigned_to'] = $newAssigneeIds[0] ?? null;
        }
        unset($validated['assignee_ids']);

        $task->update($validated);

        if ($task->status !== Task::STATUS_COMPLETED) {
            $activity->reopenToInProgressIfIncomplete();
        }

        if ($hasAssignmentChange) {
            $task->assignees()->sync($newAssigneeIds);
        }

        if ($request->has('required_skill_ids') && $this->authService->canManageTaskConfiguration($request->user(), $task)) {
            app(\App\Services\Skills\SkillProfileService::class)->syncTaskRequirements(
                $task,
                $request->validated('required_skill_ids') ?? []
            );
        }

        if ($hasAssignmentChange) {
            $newlyAdded = array_values(array_diff($newAssigneeIds, $oldAssigneeIds));
            if (! empty($newlyAdded)) {
                $assignedUsers = \App\Models\User::whereIn('id', $newlyAdded)->get();
                foreach ($assignedUsers as $assigneeUser) {
                    try {
                        $assigneeUser->notify(new TaskAssignedNotification($task, $activity, $committee, $project));
                    } catch (\Throwable $e) {
                        report($e);
                    }
                }
            }
        }

        ProjectProgressService::clearProjectProgressCache($project->id);

        return response()->json([
            'message' => 'Task updated successfully.',
            'task' => [
                'id' => $task->id,
                'title' => $task->title,
                'status' => $task->status,
            ],
        ]);
    }

    /**
     * Delete task in To Do state without evidence.
     */
    public function deleteTask(Project $project, Committee $committee, Activity $activity, Task $task): JsonResponse
    {
        $this->verifyHierarchy($project, $committee, $activity, $task);
        Gate::authorize('delete', $task);

        $task->delete();
        ProjectProgressService::clearProjectProgressCache($project->id);

        return response()->json([
            'message' => 'Task deleted successfully.',
        ]);
    }

    /**
     * Submit task for staff review.
     */
    public function submitTask(SubmitTaskRequest $request, Project $project, Committee $committee, Activity $activity, Task $task): JsonResponse
    {
        $this->verifyHierarchy($project, $committee, $activity, $task);
        Gate::authorize('submitReview', $task);

        if ($task->requires_review && $task->evidences()->doesntExist()) {
            return response()->json([
                'message' => 'Please attach at least one Evidence / MOV file before submitting this task for review.',
                'errors' => ['evidence' => ['Please attach at least one Evidence / MOV file before submitting this task for review.']],
            ], 422);
        }

        $task->update(['status' => Task::STATUS_UNDER_REVIEW]);

        $staffUsers = $committee->roleAssignments()
            ->whereIn('role', [RoleRegistry::ROLE_COMMITTEE_CHAIR, 'Project Committee', 'Project Staff'])
            ->with('user')
            ->get();

        foreach ($staffUsers as $assignment) {
            if (! $assignment->user || (int) $assignment->user->id === (int) $request->user()->id) {
                continue;
            }
            try {
                $assignment->user->notify(new TaskSubmittedForReviewNotification($task, $activity, $committee, $project, $request->user()));
            } catch (\Throwable $e) {
                report($e);
            }
        }

        \App\Services\Cache\TabCache::forgetForTask($task);
        ProjectProgressService::clearProjectProgressCache($project->id);

        return response()->json([
            'message' => 'Task submitted for review successfully.',
            'status' => Task::STATUS_UNDER_REVIEW,
        ]);
    }

    /**
     * Cancel/withdraw a pending review submission and return the task to In Progress.
     */
    public function withdrawReview(Request $request, Project $project, Committee $committee, Activity $activity, Task $task): JsonResponse
    {
        $this->verifyHierarchy($project, $committee, $activity, $task);
        Gate::authorize('withdrawReview', $task);

        if ($task->status !== Task::STATUS_UNDER_REVIEW) {
            return response()->json([
                'message' => 'Only tasks currently under review can have their review submission canceled.',
            ], 422);
        }

        $task->update(['status' => Task::STATUS_IN_PROGRESS]);
        $activity->reopenToInProgressIfIncomplete();

        \App\Services\Cache\TabCache::forgetForTask($task);
        ProjectProgressService::clearProjectProgressCache($project->id);

        return response()->json([
            'message' => 'Review submission canceled. Task moved back to In Progress.',
            'status' => Task::STATUS_IN_PROGRESS,
        ]);
    }

    /**
     * Approve submitted task.
     */
    public function approveTask(\App\Http\Requests\ReviewTaskRequest $request, Project $project, Committee $committee, Activity $activity, Task $task): JsonResponse
    {
        $this->verifyHierarchy($project, $committee, $activity, $task);
        Gate::authorize('review', $task);

        if ($task->status !== Task::STATUS_UNDER_REVIEW) {
            return response()->json(['message' => 'Only tasks under review can be approved.'], 422);
        }

        $task->update(['status' => Task::STATUS_COMPLETED]);

        if ($task->assignee && (int) $task->assignee->id !== (int) $request->user()->id) {
            try {
                $task->assignee->notify(new TaskReviewedNotification(
                    $task,
                    $activity,
                    $committee,
                    $project,
                    $request->user(),
                    Task::STATUS_COMPLETED,
                    $request->validated('review_feedback')
                ));
            } catch (\Throwable $e) {
                report($e);
            }
        }

        ProjectProgressService::clearProjectProgressCache($project->id);

        return response()->json([
            'message' => 'Task approved and marked completed.',
            'status' => Task::STATUS_COMPLETED,
        ]);
    }

    /**
     * Return submitted task for revision.
     */
    public function returnTask(\App\Http\Requests\ReviewTaskRequest $request, Project $project, Committee $committee, Activity $activity, Task $task): JsonResponse
    {
        $this->verifyHierarchy($project, $committee, $activity, $task);
        Gate::authorize('review', $task);

        if ($task->status !== Task::STATUS_UNDER_REVIEW) {
            return response()->json(['message' => 'Only tasks under review can be returned for revision.'], 422);
        }

        $feedback = $request->validated('review_feedback') ?? $request->input('reviewer_notes');

        $task->update([
            'status' => Task::STATUS_RETURNED,
        ]);
        $activity->reopenToInProgressIfIncomplete();

        if ($task->assignee && $task->assignee->id !== $request->user()->id) {
            try {
                $task->assignee->notify(new TaskReviewedNotification(
                    $task,
                    $activity,
                    $committee,
                    $project,
                    $request->user(),
                    Task::STATUS_RETURNED,
                    $feedback
                ));
            } catch (\Throwable $e) {
                report($e);
            }
        }

        ProjectProgressService::clearProjectProgressCache($project->id);

        return response()->json([
            'message' => 'Task returned for revision.',
            'status' => Task::STATUS_RETURNED,
            'review_feedback' => $feedback,
        ]);
    }

    /**
     * Resubmit returned task.
     */
    public function resubmitTask(ResubmitTaskRequest $request, Project $project, Committee $committee, Activity $activity, Task $task): JsonResponse
    {
        $this->verifyHierarchy($project, $committee, $activity, $task);
        Gate::authorize('resubmit', $task);

        $task->update(['status' => Task::STATUS_IN_PROGRESS]);
        ProjectProgressService::clearProjectProgressCache($project->id);

        return response()->json([
            'message' => 'Task resubmitted and moved to in progress.',
            'status' => Task::STATUS_IN_PROGRESS,
        ]);
    }

    /**
     * Create checklist item under task.
     */
    public function storeChecklist(StoreChecklistItemRequest $request, Project $project, Committee $committee, Activity $activity, Task $task): JsonResponse
    {
        $this->verifyHierarchy($project, $committee, $activity, $task);
        Gate::authorize('create', [ChecklistItem::class, $task]);

        $content = $request->validated('content') ?? $request->validated('title') ?? $request->input('content') ?? $request->input('title');

        $item = $task->checklistItems()->create([
            'content' => $content,
            'is_completed' => false,
        ]);

        $task->reopenToInProgressIfIncomplete();

        return response()->json([
            'message' => 'Checklist item added successfully.',
            'task_status' => $task->status,
            'item' => [
                'id' => $item->id,
                'content' => $item->content,
                'is_completed' => (bool) $item->is_completed,
            ],
        ], 201);
    }

    /**
     * Update checklist item under task.
     */
    public function updateChecklist(UpdateChecklistItemRequest $request, Project $project, Committee $committee, Activity $activity, Task $task, ChecklistItem $checklistItem): JsonResponse
    {
        $this->verifyHierarchy($project, $committee, $activity, $task);
        if ((int) $checklistItem->task_id !== (int) $task->id) {
            abort(404, 'Checklist item not found in this task.');
        }
        Gate::authorize('update', $checklistItem);

        $checklistItem->update($request->validated());

        if (! $checklistItem->is_completed) {
            $task->reopenToInProgressIfIncomplete();
        }

        return response()->json([
            'message' => 'Checklist item updated successfully.',
            'task_status' => $task->status,
            'item' => [
                'id' => $checklistItem->id,
                'content' => $checklistItem->content,
                'is_completed' => (bool) $checklistItem->is_completed,
            ],
        ]);
    }

    /**
     * Delete checklist item under task.
     */
    public function deleteChecklist(Project $project, Committee $committee, Activity $activity, Task $task, ChecklistItem $checklistItem): JsonResponse
    {
        $this->verifyHierarchy($project, $committee, $activity, $task);
        if ((int) $checklistItem->task_id !== (int) $task->id) {
            abort(404, 'Checklist item not found in this task.');
        }
        Gate::authorize('delete', $checklistItem);

        $checklistItem->delete();

        return response()->json([
            'message' => 'Checklist item removed successfully.',
        ]);
    }

    /**
     * Store evidence on task.
     */
    public function storeEvidence(StoreTaskEvidenceRequest $request, Project $project, Committee $committee, Activity $activity, Task $task): JsonResponse
    {
        $this->verifyHierarchy($project, $committee, $activity, $task);
        Gate::authorize('uploadEvidence', $task);

        $file = $request->file('file');
        $storedPath = Storage::disk('local')->putFile('task_evidences', $file);

        $evidence = $task->evidences()->create([
            'uploaded_by' => $request->user()->id,
            'original_name' => $file->getClientOriginalName(),
            'file_path' => $storedPath,
            'file_size' => $file->getSize(),
            'mime_type' => $file->getClientMimeType() ?: ($file->getMimeType() ?: 'application/octet-stream'),
            'remarks' => $request->validated('remarks') ?? $request->input('notes'),
        ]);

        return response()->json([
            'message' => 'Evidence uploaded successfully.',
            'evidence' => [
                'id' => $evidence->id,
                'original_name' => $evidence->original_name,
                'file_name' => $evidence->original_name,
                'file_size' => $evidence->file_size,
                'remarks' => $evidence->remarks,
            ],
        ], 201);
    }

    /**
     * Download task evidence.
     */
    public function downloadEvidence(Project $project, Committee $committee, Activity $activity, Task $task, TaskEvidence $evidence): StreamedResponse|JsonResponse
    {
        $this->verifyHierarchy($project, $committee, $activity, $task);
        if ((int) $evidence->task_id !== (int) $task->id) {
            abort(404, 'Evidence not found in this task.');
        }
        Gate::authorize('viewEvidence', $task);

        if (! Storage::disk('local')->exists($evidence->file_path)) {
            return response()->json(['message' => 'Evidence file not found.'], 404);
        }

        return Storage::disk('local')->download($evidence->file_path, $evidence->original_name);
    }

    /**
     * Delete task evidence.
     */
    public function deleteEvidence(Project $project, Committee $committee, Activity $activity, Task $task, TaskEvidence $evidence): JsonResponse
    {
        $this->verifyHierarchy($project, $committee, $activity, $task);
        if ((int) $evidence->task_id !== (int) $task->id) {
            abort(404, 'Evidence not found in this task.');
        }
        Gate::authorize('deleteEvidence', [$task, $evidence]);

        if (Storage::disk('local')->exists($evidence->file_path)) {
            Storage::disk('local')->delete($evidence->file_path);
        }

        $evidence->delete();

        return response()->json([
            'message' => 'Evidence removed successfully.',
        ]);
    }

    /**
     * Helper to verify entity hierarchy consistency.
     */
    protected function verifyHierarchy(Project $project, Committee $committee, Activity $activity, ?Task $task = null): void
    {
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        if ((int) $activity->committee_id !== (int) $committee->id || (int) $activity->project_id !== (int) $project->id) {
            abort(404, 'Activity not found in this committee.');
        }

        if ($task && (int) $task->activity_id !== (int) $activity->id) {
            abort(404, 'Task not found in this activity.');
        }
    }
}

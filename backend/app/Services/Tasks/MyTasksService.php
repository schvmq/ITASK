<?php

namespace App\Services\Tasks;

use App\Models\Task;
use App\Models\User;
use App\Services\Authorization\AuthorizationService;
use App\Services\Cache\TabCache;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;

class MyTasksService
{
    private const CACHE_TTL_SECONDS = TabCache::DEFAULT_TTL_SECONDS;

    public function __construct(
        protected AuthorizationService $authService
    ) {}

    /**
     * Retrieve cached role-scoped tasks, summary stats, and role context for the user.
     *
     * @return array{tasks: array<int, array<string, mixed>>, stats: array<string, int>, roleContext: string}
     */
    public function getDashboardData(User $user): array
    {
        return TabCache::rememberUser(
            TabCache::MY_TASKS,
            $user->id,
            self::CACHE_TTL_SECONDS,
            fn () => $this->buildDashboardData($user)
        );
    }

    /**
     * Invalidate the My Tasks cache for a specific user.
     */
    public static function forgetForUser(int|string $userId): void
    {
        TabCache::forgetUser(TabCache::MY_TASKS, $userId);
    }

    /**
     * Compute role-scoped tasks, summary stats, and role context for the user.
     *
     * @return array{tasks: array<int, array<string, mixed>>, stats: array<string, int>, roleContext: string}
     */
    protected function buildDashboardData(User $user): array
    {
        $userId = $user->id;
        $today = now()->startOfDay();

        // Reuse memoized role resolution instead of querying assignments & projects again
        $primaryRole = $this->authService->getPrimaryRole($user);
        $roleContext = match (\App\Services\Authorization\RoleRegistry::normalizeRole($primaryRole)) {
            \App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON => 'leader',
            \App\Services\Authorization\RoleRegistry::ROLE_COMMITTEE_CHAIR => 'staff',
            default => 'member',
        };

        $taskQuery = Task::query()
            ->whereHas('activity.project')
            ->where(function ($q) use ($userId) {
                $q->where('assigned_to', $userId)
                    ->orWhereHas('assignees', fn ($uq) => $uq->where('user_id', $userId));
            })
            ->with([
                'assignee:id,name',
                'assignees:id,name',
                'activity:id,project_id,committee_id,title,status,due_date',
                'activity.committee:id,project_id,name',
                'activity.committee.project:id,title,status,created_by',
                'activity.committee.roleAssignments' => fn ($q) => $q->where('user_id', $userId),
                'checklistItems:id,task_id,content,is_completed,order',
                'evidences:id,task_id,uploaded_by,original_name,file_size,remarks,created_at',
            ]);

        $tasks = $taskQuery->get()->map(function (Task $task) use ($userId, $user, $today) {
            $dueDate = $task->due_date ? Carbon::parse($task->due_date)->startOfDay() : null;
            $isOverdue = $dueDate && $dueDate->lt($today) && $task->status !== Task::STATUS_COMPLETED;
            $isApproaching = $dueDate && $dueDate->gte($today) && $dueDate->lte($today->copy()->addDays(2)) && $task->status !== Task::STATUS_COMPLETED;

            $checklistTotal = $task->checklistItems->count();
            $checklistCompleted = $task->checklistItems->where('is_completed', true)->count();
            $isMine = ($task->assigned_to === $userId) || $task->assignees->contains('id', $userId);

            $projectId = $task->activity->project_id;
            $committeeId = $task->activity->committee_id;
            $activityId = $task->activity->id;

            $assigneeList = collect();
            if ($task->assignee) {
                $assigneeList->push($task->assignee);
            }
            foreach ($task->assignees as $assignedUser) {
                if (! $assigneeList->contains('id', $assignedUser->id)) {
                    $assigneeList->push($assignedUser);
                }
            }
            $primaryAssignee = $assigneeList->first();

            return [
                'id' => (string) $task->id,
                'title' => $task->title,
                'description' => $task->description,
                'status' => $task->status,
                'priority' => $task->priority ?? 'Medium',
                'started_at' => $task->started_at?->toIso8601String(),
                'started_at_date' => $task->started_at?->format('M d, Y'),
                'due_date' => $task->due_date?->format('Y-m-d'),
                'due_date_raw' => $task->due_date?->format('Y-m-d'),
                'due_date_formatted' => $task->due_date ? $task->due_date->format('M d, Y') : null,
                'requires_review' => (bool) $task->requires_review,
                'review_feedback' => $task->review_feedback,
                'is_overdue' => (bool) $isOverdue,
                'is_approaching' => (bool) $isApproaching,
                'is_mine' => $isMine,
                'is_assigned_to_me' => $isMine,
                'assignee' => $primaryAssignee ? [
                    'id' => $primaryAssignee->id,
                    'name' => $primaryAssignee->name,
                ] : null,
                'assignees' => $assigneeList->map(fn ($u) => [
                    'id' => $u->id,
                    'name' => $u->name,
                ])->values(),
                'project' => [
                    'id' => (string) $projectId,
                    'title' => $task->activity->project->title,
                    'status' => $task->activity->project->status,
                ],
                'committee' => [
                    'id' => (string) $committeeId,
                    'name' => $task->activity->committee->name,
                ],
                'activity' => [
                    'id' => (string) $activityId,
                    'title' => $task->activity->title,
                    'status' => $task->activity->status,
                    'due_date_formatted' => $task->activity->due_date?->format('M d, Y'),
                ],
                'checklist_total' => $checklistTotal,
                'checklist_completed' => $checklistCompleted,
                'checklist_items' => $task->checklistItems->map(fn ($item) => [
                    'id' => (string) $item->id,
                    'content' => $item->content,
                    'is_completed' => (bool) $item->is_completed,
                    'order' => (int) $item->order,
                ])->values(),
                'evidences' => $task->evidences->map(fn ($ev) => [
                    'id' => (string) $ev->id,
                    'original_name' => $ev->original_name,
                    'file_size_formatted' => $ev->file_size >= 1048576
                        ? round($ev->file_size / 1048576, 1) . ' MB'
                        : ($ev->file_size >= 1024 ? round($ev->file_size / 1024, 1) . ' KB' : $ev->file_size . ' B'),
                    'remarks' => $ev->remarks,
                    'uploaded_at' => $ev->created_at?->format('M d, Y, g:i A'),
                    'download_url' => route('projects.committees.activities.tasks.evidence.download', [
                        'project' => $projectId,
                        'committee' => $committeeId,
                        'activity' => $activityId,
                        'task' => $task->id,
                        'evidence' => $ev->id,
                    ]),
                    'can' => [
                        'delete' => Gate::forUser($user)->allows('deleteEvidence', [$task, $ev]),
                    ],
                ])->values(),
                'can' => $this->authService->getTaskCapabilities($user, $task),
                'action_url' => route('projects.committees.activities.show', [
                    'project' => $projectId,
                    'committee' => $committeeId,
                    'activity' => $activityId,
                ]),
            ];
        })->sortBy(function ($t) {
            $priority = match ($t['status']) {
                Task::STATUS_RETURNED => 1,
                Task::STATUS_UNDER_REVIEW => 2,
                Task::STATUS_IN_PROGRESS => 3,
                Task::STATUS_TO_DO => 4,
                Task::STATUS_COMPLETED => 5,
                default => 6,
            };
            $urgency = ($t['is_overdue'] ? 0 : ($t['is_approaching'] ? 1 : 2));

            return "{$priority}_{$urgency}_" . ($t['due_date'] ?? '9999-99-99');
        })->values();

        $stats = [
            'total' => $tasks->count(),
            'todo' => $tasks->where('status', Task::STATUS_TO_DO)->count(),
            'in_progress' => $tasks->where('status', Task::STATUS_IN_PROGRESS)->count(),
            'under_review' => $tasks->where('status', Task::STATUS_UNDER_REVIEW)->count(),
            'completed' => $tasks->where('status', Task::STATUS_COMPLETED)->count(),
            'returned' => $tasks->where('status', Task::STATUS_RETURNED)->count(),
            'overdue' => $tasks->where('is_overdue', true)->count(),
        ];

        return [
            'tasks' => $tasks->values()->all(),
            'stats' => $stats,
            'roleContext' => $roleContext,
        ];
    }
}

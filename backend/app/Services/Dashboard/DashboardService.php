<?php

namespace App\Services\Dashboard;

use App\Models\Activity;
use App\Models\CoChairDesignation;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectLeaderTransfer;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Services\Cache\TabCache;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class DashboardService
{
    private const CACHE_TTL_SECONDS = TabCache::DEFAULT_TTL_SECONDS;

    /**
     * Return cached role-scoped Home dashboard payload for the given user.
     *
     * @return array<string, mixed>
     */
    public function getDashboardData(User $user): array
    {
        return TabCache::rememberUser(
            TabCache::HOME,
            $user->id,
            self::CACHE_TTL_SECONDS,
            fn () => $this->buildDashboardData($user)
        );
    }

    /**
     * Invalidate the Home dashboard cache for a specific user.
     */
    public static function forgetForUser(int|string $userId): void
    {
        TabCache::forgetUser(TabCache::HOME, $userId);
    }

    /**
     * Compute the role-scoped Home dashboard payload.
     *
     * @return array<string, mixed>
     */
    protected function buildDashboardData(User $user): array
    {
        $userId = $user->id;

        $userRoleAssignments = ProjectRoleAssignment::query()
            ->where('user_id', $userId)
            ->get();

        $staffCommitteeIds = $userRoleAssignments
            ->filter(fn ($a) => \App\Services\Authorization\RoleRegistry::normalizeRole($a->role) === \App\Services\Authorization\RoleRegistry::ROLE_COMMITTEE_CHAIR)
            ->pluck('committee_id')
            ->filter();

        $leaderProjectIds = Project::query()
            ->where('created_by', $userId)
            ->pluck('id')
            ->merge(
                $userRoleAssignments
                    ->filter(fn ($a) => \App\Services\Authorization\RoleRegistry::normalizeRole($a->role) === \App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON)
                    ->pluck('project_id')
            )
            ->unique();

        $primaryRole = app(\App\Services\Authorization\AuthorizationService::class)->getPrimaryRole($user);

        $projects = $this->loadProjects($userId);
        $committees = $this->loadCommittees($userId, $leaderProjectIds);
        $assignedTasks = $this->loadAssignedTasks($user);
        $pendingReviews = $this->loadPendingReviews($user, $staffCommitteeIds);
        $upcomingDeliverables = $this->loadUpcomingDeliverables($user, $leaderProjectIds, $staffCommitteeIds);

        $stats = [
            'activeProjectsCount' => $projects->where('status', '!=', Project::STATUS_ARCHIVED)->count(),
            'assignedTasksCount' => $assignedTasks->count(),
            'completedTasksCount' => $assignedTasks->where('status', Task::STATUS_COMPLETED)->count(),
            'pendingReviewsCount' => $pendingReviews->count(),
            'returnedTasksCount' => $assignedTasks->where('status', Task::STATUS_RETURNED)->count(),
            'overdueTasksCount' => $assignedTasks->where('is_overdue', true)->count(),
            'approachingTasksCount' => $assignedTasks->where('is_approaching', true)->count(),
        ];

        $pendingLeadershipInvitations = ProjectLeaderTransfer::with(['project:id,title', 'initiator:id,name'])
            ->where('recipient_id', $userId)
            ->where('status', ProjectLeaderTransfer::STATUS_PENDING)
            ->get()
            ->map(fn ($t) => [
                'id' => $t->id,
                'project_id' => $t->project_id,
                'project_title' => $t->project?->title,
                'initiator_name' => $t->initiator?->name,
                'reason' => $t->reason,
                'created_at' => $t->created_at?->diffForHumans(),
            ])
            ->values()
            ->all();

        return [
            'primaryRole' => $primaryRole,
            'stats' => $stats,
            'projects' => $projects->values()->all(),
            'committees' => $committees->values()->all(),
            'assignedTasks' => $assignedTasks->values()->all(),
            'pendingReviews' => $pendingReviews->values()->all(),
            'upcomingDeliverables' => $upcomingDeliverables->values()->all(),
            'pendingLeadershipInvitations' => $pendingLeadershipInvitations,
        ];
    }

    private function loadProjects(int|string $userId): Collection
    {
        $projectModels = Project::query()
            ->where(function ($query) use ($userId) {
                $query->where('created_by', $userId)
                    ->orWhereHas('roleAssignments', function ($q) use ($userId) {
                        $q->where('user_id', $userId);
                    })
                    ->orWhereHas('coChairDesignations', function ($q) use ($userId) {
                        $q->where('user_id', $userId);
                    });
            })
            ->with([
                'roleAssignments' => function ($q) use ($userId) {
                    $q->where('user_id', $userId);
                },
                'coChairDesignations' => function ($q) use ($userId) {
                    $q->where('user_id', $userId);
                },
            ])
            ->withCount([
                'committees',
                'activities',
                'activities as completed_activities_count' => fn ($q) => $q->where('status', Activity::STATUS_COMPLETED),
            ])
            ->latest()
            ->get();

        $projectIds = $projectModels->pluck('id');
        $projectTaskStats = $projectIds->isNotEmpty()
            ? DB::table('tasks')
                ->join('activities', 'tasks.activity_id', '=', 'activities.id')
                ->whereIn('activities.project_id', $projectIds)
                ->selectRaw(
                    'activities.project_id, COUNT(*) as total_tasks, SUM(CASE WHEN tasks.status = ? THEN 1 ELSE 0 END) as completed_tasks',
                    [Task::STATUS_COMPLETED]
                )
                ->groupBy('activities.project_id')
                ->get()
                ->keyBy('project_id')
            : collect();

        return $projectModels->map(function (Project $project) use ($userId, $projectTaskStats) {
            $userAssignment = $project->roleAssignments->firstWhere('user_id', $userId);
            $isEventCoChair = $project->coChairDesignations->whereNull('committee_id')->isNotEmpty();
            $role = $userAssignment
                ? \App\Services\Authorization\RoleRegistry::normalizeRole($userAssignment->role)
                : ($project->created_by === $userId
                    ? \App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON
                    : ($isEventCoChair ? \App\Services\Authorization\RoleRegistry::ROLE_CO_CHAIR : \App\Services\Authorization\RoleRegistry::ROLE_MEMBER));

            $taskStat = $projectTaskStats->get($project->id);
            $tasksCount = (int) ($taskStat->total_tasks ?? 0);
            $completedTasksCount = (int) ($taskStat->completed_tasks ?? 0);
            $totalActivities = (int) $project->activities_count;
            $completedActivities = (int) $project->completed_activities_count;
            $progressPercentage = $totalActivities > 0
                ? (int) round(($completedActivities / $totalActivities) * 100)
                : 0;

            return [
                'id' => (string) $project->id,
                'title' => $project->title,
                'description' => $project->description ?? '',
                'status' => $project->status,
                'role' => $role,
                'start_date' => $project->start_date ? $project->start_date->format('M d, Y') : null,
                'end_date' => $project->end_date ? $project->end_date->format('M d, Y') : 'No deadline',
                'committeesCount' => (int) $project->committees_count,
                'tasksCount' => $tasksCount,
                'completedTasksCount' => $completedTasksCount,
                'progressPercentage' => $progressPercentage,
            ];
        });
    }

    private function loadCommittees(int|string $userId, Collection $leaderProjectIds): Collection
    {
        $committeeModels = Committee::query()
            ->whereHas('project')
            ->where(function ($query) use ($userId) {
                $query->whereHas('roleAssignments', function ($q) use ($userId) {
                    $q->where('user_id', $userId);
                })
                ->orWhereHas('project', function ($q) use ($userId) {
                    $q->where('created_by', $userId)
                        ->orWhereHas('roleAssignments', function ($sub) use ($userId) {
                            $sub->where('user_id', $userId)
                                ->whereIn('role', [\App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON, 'Project Leader']);
                        });
                });
            })
            ->with([
                'project:id,title',
                'roleAssignments' => function ($q) use ($userId) {
                    $q->where('user_id', $userId);
                },
            ])
            ->withCount([
                'activities',
                'activities as completed_activities_count' => fn ($q) => $q->where('status', Activity::STATUS_COMPLETED),
            ])
            ->get();

        $committeeIds = $committeeModels->pluck('id');
        $committeeTaskStats = $committeeIds->isNotEmpty()
            ? DB::table('tasks')
                ->join('activities', 'tasks.activity_id', '=', 'activities.id')
                ->whereIn('activities.committee_id', $committeeIds)
                ->selectRaw(
                    'activities.committee_id, COUNT(*) as total_tasks, SUM(CASE WHEN tasks.status = ? THEN 1 ELSE 0 END) as completed_tasks',
                    [Task::STATUS_COMPLETED]
                )
                ->groupBy('activities.committee_id')
                ->get()
                ->keyBy('committee_id')
            : collect();

        return $committeeModels->map(function (Committee $committee) use ($userId, $leaderProjectIds, $committeeTaskStats) {
            $committeeRole = $committee->roleAssignments->firstWhere('user_id', $userId)?->role;
            if (! $committeeRole && $leaderProjectIds->contains($committee->project_id)) {
                $committeeRole = ProjectRoleAssignment::ROLE_PROJECT_LEADER;
            }

            $taskStat = $committeeTaskStats->get($committee->id);
            $tasksCount = (int) ($taskStat->total_tasks ?? 0);
            $completedTasksCount = (int) ($taskStat->completed_tasks ?? 0);
            $totalActivities = (int) $committee->activities_count;
            $completedActivities = (int) $committee->completed_activities_count;
            $progress = $totalActivities > 0
                ? (int) round(($completedActivities / $totalActivities) * 100)
                : 0;

            return [
                'id' => (string) $committee->id,
                'name' => $committee->name,
                'description' => $committee->description,
                'role' => $committeeRole ?? ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
                'project_id' => (string) $committee->project_id,
                'project_title' => $committee->project?->title ?? 'Archived Event',
                'activities_count' => $totalActivities,
                'tasks_count' => $tasksCount,
                'completed_tasks_count' => $completedTasksCount,
                'progress' => $progress,
                'progressPercentage' => $progress,
            ];
        });
    }

    private function loadAssignedTasks(User $user): Collection
    {
        $userId = $user->id;
        $today = now()->startOfDay();
        $authService = app(\App\Services\Authorization\AuthorizationService::class);

        return Task::query()
            ->where(function ($q) use ($userId) {
                $q->where('assigned_to', $userId)
                    ->orWhereHas('assignees', fn ($aq) => $aq->where('users.id', $userId));
            })
            ->whereHas('activity.project')
            ->whereHas('activity.committee')
            ->with([
                'assignee:id,name',
                'assignees:id,name',
                'activity:id,project_id,committee_id,title',
                'activity.committee:id,project_id,name',
                'activity.committee.roleAssignments' => fn ($q) => $q->where('user_id', $userId),
                'activity.committee.coChairDesignations' => fn ($q) => $q->where('user_id', $userId),
                'activity.project:id,title,created_by',
                'checklistItems:id,task_id,content,is_completed,order',
                'evidences:id,task_id,original_name,file_size,remarks',
            ])
            ->get()
            ->map(function (Task $task) use ($user, $today, $authService) {
                $dueDate = $task->due_date ? Carbon::parse($task->due_date)->startOfDay() : null;
                $isOverdue = $dueDate && $dueDate->lt($today) && $task->status !== Task::STATUS_COMPLETED;
                $isApproaching = $dueDate && $dueDate->gte($today) && $dueDate->lte($today->copy()->addDays(3)) && $task->status !== Task::STATUS_COMPLETED;
                $daysUntilDue = $dueDate ? (int) $today->diffInDays($dueDate, false) : null;

                return [
                    'id' => (string) $task->id,
                    'title' => $task->title,
                    'description' => $task->description,
                    'status' => $task->status,
                    'priority' => $task->priority ?? 'Medium',
                    'due_date' => $task->due_date?->format('Y-m-d'),
                    'due_date_formatted' => $task->due_date ? $task->due_date->format('M d, Y') : 'No deadline',
                    'days_until_due' => $daysUntilDue,
                    'requires_review' => (bool) $task->requires_review,
                    'is_overdue' => (bool) $isOverdue,
                    'is_approaching' => (bool) $isApproaching,
                    'assignee' => $task->assignee ? [
                        'id' => $task->assignee->id,
                        'name' => $task->assignee->name,
                    ] : null,
                    'checklist_items' => $task->checklistItems->map(fn ($c) => [
                        'id' => (string) $c->id,
                        'content' => $c->content,
                        'is_completed' => (bool) $c->is_completed,
                    ])->values()->all(),
                    'evidences' => $task->evidences->map(fn ($e) => [
                        'id' => (string) $e->id,
                        'original_name' => $e->original_name,
                        'file_size' => $e->file_size,
                        'remarks' => $e->remarks,
                    ])->values()->all(),
                    'project' => [
                        'id' => (string) $task->activity->project_id,
                        'title' => $task->activity->project?->title ?? 'Archived Event',
                    ],
                    'committee' => [
                        'id' => (string) $task->activity->committee_id,
                        'name' => $task->activity->committee?->name ?? 'Committee',
                    ],
                    'activity' => [
                        'id' => (string) $task->activity->id,
                        'title' => $task->activity->title,
                    ],
                    'can' => $authService->getTaskCapabilities($user, $task),
                    'action_url' => route('projects.committees.activities.show', [
                        'project' => $task->activity->project_id,
                        'committee' => $task->activity->committee_id,
                        'activity' => $task->activity->id,
                    ]),
                ];
            })
            ->sortBy(function ($t) {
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
            })
            ->values();
    }

    private function loadPendingReviews(User $user, Collection $staffCommitteeIds): Collection
    {
        if ($staffCommitteeIds->isEmpty()) {
            return collect();
        }

        $authService = app(\App\Services\Authorization\AuthorizationService::class);
        $userId = $user->id;

        $pendingTasks = Task::query()
            ->where('status', Task::STATUS_UNDER_REVIEW)
            ->whereHas('activity', function ($actQ) use ($staffCommitteeIds) {
                $actQ->whereIn('committee_id', $staffCommitteeIds)
                    ->whereHas('project')
                    ->whereHas('committee');
            })
            ->with([
                'assignee:id,name',
                'assignees:id,name',
                'activity.project:id,title',
                'activity.committee:id,project_id,name',
                'activity.committee.project:id,title',
                'activity.committee.roleAssignments' => fn ($q) => $q->where('user_id', $userId),
                'activity.committee.coChairDesignations' => fn ($q) => $q->where('user_id', $userId),
            ])
            ->get()
            ->map(function (Task $task) use ($user, $authService) {
                return [
                    'type' => 'task',
                    'id' => (string) $task->id,
                    'title' => $task->title,
                    'description' => $task->description,
                    'status' => $task->status,
                    'priority' => $task->priority ?? 'Medium',
                    'due_date' => $task->due_date?->format('Y-m-d'),
                    'due_date_formatted' => $task->due_date ? $task->due_date->format('M d, Y') : 'No deadline',
                    'requires_review' => (bool) $task->requires_review,
                    'submitted_by' => $task->assignee?->name ?? 'Assigned Member',
                    'assignee' => $task->assignee ? [
                        'id' => $task->assignee->id,
                        'name' => $task->assignee->name,
                    ] : null,
                    'project' => [
                        'id' => (string) $task->activity->project_id,
                        'title' => $task->activity->project?->title ?? 'Archived Event',
                    ],
                    'committee' => [
                        'id' => (string) $task->activity->committee_id,
                        'name' => $task->activity->committee?->name ?? 'Committee',
                    ],
                    'activity' => [
                        'id' => (string) $task->activity->id,
                        'title' => $task->activity->title,
                    ],
                    'can' => $authService->getTaskCapabilities($user, $task),
                    'action_url' => route('projects.committees.activities.show', [
                        'project' => $task->activity->project_id,
                        'committee' => $task->activity->committee_id,
                        'activity' => $task->activity->id,
                    ]),
                    'updated_at' => $task->updated_at?->diffForHumans(),
                ];
            });

        $pendingActivities = Activity::query()
            ->where('status', Activity::STATUS_UNDER_REVIEW)
            ->whereIn('committee_id', $staffCommitteeIds)
            ->whereHas('project')
            ->whereHas('committee')
            ->with(['creator', 'project:id,title', 'committee:id,project_id,name', 'committee.project:id,title'])
            ->get()
            ->map(function (Activity $activity) {
                return [
                    'type' => 'activity',
                    'id' => (string) $activity->id,
                    'title' => $activity->title,
                    'status' => $activity->status,
                    'submitted_by' => $activity->creator?->name ?? 'Activity Creator',
                    'project' => [
                        'id' => (string) $activity->project_id,
                        'title' => $activity->project?->title ?? 'Archived Event',
                    ],
                    'committee' => [
                        'id' => (string) $activity->committee_id,
                        'name' => $activity->committee?->name ?? 'Committee',
                    ],
                    'activity' => [
                        'id' => (string) $activity->id,
                        'title' => $activity->title,
                    ],
                    'action_url' => route('projects.committees.activities.show', [
                        'project' => $activity->project_id,
                        'committee' => $activity->committee_id,
                        'activity' => $activity->id,
                    ]),
                    'updated_at' => $activity->updated_at?->diffForHumans(),
                ];
            });

        return $pendingTasks->concat($pendingActivities)->values();
    }

    /**
     * Deliverables (activities) overdue or within 3 days before deadline for leadership/creators.
     */
    private function loadUpcomingDeliverables(User $user, Collection $leaderProjectIds, Collection $staffCommitteeIds): Collection
    {
        $userId = $user->id;
        $today = now()->startOfDay();
        $windowEnd = $today->copy()->addDays(3)->toDateString();

        $coChairDesignations = CoChairDesignation::query()
            ->where('user_id', $userId)
            ->get(['project_id', 'committee_id']);

        $eventLeaderIds = $leaderProjectIds
            ->merge($coChairDesignations->whereNull('committee_id')->pluck('project_id'))
            ->unique()
            ->values();

        $committeeLeadIds = $staffCommitteeIds
            ->merge($coChairDesignations->whereNotNull('committee_id')->pluck('committee_id'))
            ->unique()
            ->values();

        $authService = app(\App\Services\Authorization\AuthorizationService::class);

        return Activity::query()
            ->where('status', '!=', Activity::STATUS_COMPLETED)
            ->whereNotNull('due_date')
            ->whereDate('due_date', '<=', $windowEnd)
            ->whereHas('project', fn ($q) => $q->where('status', '!=', Project::STATUS_ARCHIVED))
            ->where(function ($q) use ($eventLeaderIds, $committeeLeadIds, $userId) {
                $q->where('created_by', $userId);
                if ($eventLeaderIds->isNotEmpty()) {
                    $q->orWhereIn('project_id', $eventLeaderIds);
                }
                if ($committeeLeadIds->isNotEmpty()) {
                    $q->orWhereIn('committee_id', $committeeLeadIds);
                }
            })
            ->with(['project', 'committee'])
            ->orderBy('due_date')
            ->get()
            ->filter(fn (Activity $activity) => $authService->canViewActivity($user, $activity))
            ->map(function (Activity $activity) use ($today) {
                $dueDate = Carbon::parse($activity->due_date)->startOfDay();
                $daysUntilDue = (int) $today->diffInDays($dueDate, false);
                $isOverdue = $daysUntilDue < 0;
                $isApproaching = $daysUntilDue >= 0 && $daysUntilDue <= 3;

                return [
                    'id' => (string) $activity->id,
                    'title' => $activity->title,
                    'status' => $activity->status,
                    'due_date' => $dueDate->format('Y-m-d'),
                    'due_date_formatted' => $dueDate->format('M d, Y'),
                    'days_until_due' => $daysUntilDue,
                    'is_overdue' => $isOverdue,
                    'is_approaching' => $isApproaching,
                    'project' => [
                        'id' => (string) $activity->project_id,
                        'title' => $activity->project->title ?? 'Event',
                    ],
                    'committee' => [
                        'id' => (string) $activity->committee_id,
                        'name' => $activity->committee->name ?? 'Committee',
                    ],
                    'action_url' => route('projects.committees.activities.show', [
                        'project' => $activity->project_id,
                        'committee' => $activity->committee_id,
                        'activity' => $activity->id,
                    ]),
                ];
            })
            ->values();
    }
}

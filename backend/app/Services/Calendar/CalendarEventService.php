<?php

namespace App\Services\Calendar;

use App\Models\Activity;
use App\Models\CoChairDesignation;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Services\Cache\TabCache;
use Illuminate\Support\Collection;

class CalendarEventService
{
    private const CACHE_TTL_SECONDS = TabCache::DEFAULT_TTL_SECONDS;

    /**
     * Build scoped deadline events (project deadlines, deliverable due dates, task due dates)
     * for the authenticated user's Calendar view (cached 60s across requests).
     */
    public function getDeadlineEventsForUser(User $user): Collection
    {
        return TabCache::rememberUser(
            TabCache::CALENDAR,
            $user->id,
            self::CACHE_TTL_SECONDS,
            fn () => $this->computeDeadlineEventsForUser($user)
        );
    }

    public static function forgetCalendarCache(int|string $userId): void
    {
        TabCache::forgetUser(TabCache::CALENDAR, $userId);
    }

    private function computeDeadlineEventsForUser(User $user): Collection
    {
        $userId = $user->id;

        $userRoleAssignments = ProjectRoleAssignment::query()
            ->where('user_id', $userId)
            ->get(['project_id', 'committee_id', 'role']);

        $coChairDesignations = CoChairDesignation::query()
            ->where('user_id', $userId)
            ->get(['project_id', 'committee_id']);

        $leaderProjectIds = Project::query()
            ->where('created_by', $userId)
            ->pluck('id')
            ->merge(
                $userRoleAssignments
                    ->filter(fn ($a) => \App\Services\Authorization\RoleRegistry::normalizeRole($a->role) === \App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON)
                    ->pluck('project_id')
            )
            ->merge(
                $coChairDesignations
                    ->whereNull('committee_id')
                    ->pluck('project_id')
            )
            ->unique()
            ->values();

        $allAccessibleProjectIds = $leaderProjectIds
            ->merge($userRoleAssignments->pluck('project_id')->filter())
            ->merge($coChairDesignations->pluck('project_id')->filter())
            ->unique()
            ->values();

        $allAccessibleCommitteeIds = $userRoleAssignments
            ->pluck('committee_id')
            ->merge($coChairDesignations->pluck('committee_id'))
            ->filter()
            ->unique()
            ->values();

        $managedCommitteeIds = $userRoleAssignments
            ->filter(fn ($a) => $a->committee_id && \App\Services\Authorization\RoleRegistry::normalizeRole($a->role) === \App\Services\Authorization\RoleRegistry::ROLE_COMMITTEE_CHAIR)
            ->pluck('committee_id')
            ->merge(
                $coChairDesignations
                    ->whereNotNull('committee_id')
                    ->pluck('committee_id')
            )
            ->filter()
            ->unique()
            ->values();

        $events = collect();

        // 1. Event (Project) deadlines only
        if ($allAccessibleProjectIds->isNotEmpty()) {
            $projects = Project::query()
                ->whereIn('id', $allAccessibleProjectIds)
                ->whereNotNull('end_date')
                ->get(['id', 'title', 'status', 'end_date']);

            foreach ($projects as $project) {
                $assigned = $userRoleAssignments->firstWhere('project_id', $project->id)?->role;
                $isEventCoChair = $coChairDesignations->where('project_id', $project->id)->whereNull('committee_id')->isNotEmpty();
                $userRole = $assigned
                    ? \App\Services\Authorization\RoleRegistry::normalizeRole($assigned)
                    : ($isEventCoChair
                        ? \App\Services\Authorization\RoleRegistry::ROLE_CO_CHAIR
                        : ($leaderProjectIds->contains($project->id)
                            ? \App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON
                            : \App\Services\Authorization\RoleRegistry::ROLE_MEMBER));

                $events->push([
                    'id'             => "project-end-{$project->id}",
                    'type'           => 'project_deadline',
                    'title'          => $project->title,
                    'label'          => 'Event Deadline',
                    'date'           => $project->end_date->format('Y-m-d'),
                    'date_formatted' => $project->end_date->format('M d, Y'),
                    'status'         => $project->status,
                    'role'           => $userRole,
                    'url'            => route('projects.show', $project->id),
                    'color_group'    => 'project_deadline',
                ]);
            }
        }

        // 2. Deliverable (Activity) due dates only
        if ($leaderProjectIds->isNotEmpty() || $allAccessibleCommitteeIds->isNotEmpty()) {
            $activities = Activity::query()
                ->with(['project:id,title', 'committee:id,name', 'tasks:id,activity_id,assigned_to', 'tasks.assignees:id'])
                ->whereHas('project')
                ->whereNotNull('due_date')
                ->where('status', '!=', Activity::STATUS_COMPLETED)
                ->where(function ($q) use ($leaderProjectIds, $allAccessibleCommitteeIds) {
                    if ($leaderProjectIds->isNotEmpty()) {
                        $q->whereIn('project_id', $leaderProjectIds);
                    }
                    if ($allAccessibleCommitteeIds->isNotEmpty()) {
                        $q->orWhereIn('committee_id', $allAccessibleCommitteeIds);
                    }
                })
                ->get(['id', 'project_id', 'committee_id', 'title', 'status', 'due_date']);

            foreach ($activities as $activity) {
                if (! $activity->project || ! $activity->committee) {
                    continue;
                }

                $hasActivityWideVisibility = $leaderProjectIds->contains($activity->project_id)
                    || $managedCommitteeIds->contains($activity->committee_id);

                if (! $hasActivityWideVisibility) {
                    $hasAssignedTask = $activity->tasks->contains(function ($task) use ($userId) {
                        return (int) $task->assigned_to === (int) $userId
                            || $task->assignees->contains('id', $userId);
                    });
                    if (! $hasAssignedTask) {
                        continue;
                    }
                }

                $events->push([
                    'id'             => "activity-due-{$activity->id}",
                    'type'           => 'activity_due',
                    'title'          => $activity->title,
                    'label'          => 'Deliverable Due',
                    'date'           => $activity->due_date->format('Y-m-d'),
                    'date_formatted' => $activity->due_date->format('M d, Y'),
                    'status'         => $activity->status,
                    'project'        => ['id' => (string) $activity->project_id, 'title' => $activity->project->title],
                    'committee'      => ['id' => (string) $activity->committee_id, 'name' => $activity->committee->name],
                    'url'            => route('projects.committees.activities.show', [
                        'project'   => $activity->project_id,
                        'committee' => $activity->committee_id,
                        'activity'  => $activity->id,
                    ]),
                    'color_group'    => 'activity_due',
                ]);
            }
        }

        // 3. Task due dates (scoped)
        $tasks = Task::query()
            ->with([
                'activity:id,project_id,committee_id,title',
                'activity.project:id,title,created_by',
                'activity.project.roleAssignments' => fn ($q) => $q->where('user_id', $userId),
                'activity.project.coChairDesignations' => fn ($q) => $q->where('user_id', $userId),
                'activity.committee:id,project_id,name',
                'activity.committee.staffAssignment',
                'activity.committee.roleAssignments' => fn ($q) => $q->where('user_id', $userId),
                'activity.committee.coChairDesignations' => fn ($q) => $q->where('user_id', $userId),
                'assignee:id,name',
                'assignees:id,name',
            ])
            ->whereHas('activity.project')
            ->whereNotNull('due_date')
            ->where('status', '!=', Task::STATUS_COMPLETED)
            ->where(function ($q) use ($leaderProjectIds, $allAccessibleCommitteeIds, $userId) {
                $q->where('assigned_to', $userId)
                    ->orWhereHas('assignees', fn ($uq) => $uq->where('user_id', $userId));

                if ($leaderProjectIds->isNotEmpty()) {
                    $q->orWhereHas('activity', fn ($aq) => $aq->whereIn('project_id', $leaderProjectIds));
                }
                if ($allAccessibleCommitteeIds->isNotEmpty()) {
                    $q->orWhereHas('activity', fn ($aq) => $aq->whereIn('committee_id', $allAccessibleCommitteeIds));
                }
            })
            ->get(['id', 'activity_id', 'assigned_to', 'title', 'status', 'priority', 'requires_review', 'due_date']);

        $authService = app(\App\Services\Authorization\AuthorizationService::class);

        foreach ($tasks as $task) {
            if (! $task->activity?->project
                || ! $task->activity?->committee
                || (! $authService->isUserAssignedToTask($user, $task) && ! $authService->canViewTask($user, $task))) {
                continue;
            }

            $events->push([
                'id'             => "task-due-{$task->id}",
                'type'           => 'task_due',
                'title'          => $task->title,
                'label'          => 'Task Due',
                'date'           => $task->due_date->format('Y-m-d'),
                'date_formatted' => $task->due_date->format('M d, Y'),
                'status'         => $task->status,
                'priority'       => $task->priority ?? 'Medium',
                'requires_review'=> (bool) $task->requires_review,
                'project'        => ['id' => (string) $task->activity->project_id, 'title' => $task->activity->project->title],
                'committee'      => ['id' => (string) $task->activity->committee_id, 'name' => $task->activity->committee->name],
                'activity'       => ['id' => (string) $activityId = $task->activity->id, 'title' => $task->activity->title],
                'assignee'       => $task->assignee ? ['id' => $task->assignee->id, 'name' => $task->assignee->name] : null,
                'is_mine'        => (int) $task->assigned_to === (int) $userId,
                'can'            => $authService->getTaskCapabilities($user, $task),
                'url'            => route('projects.committees.activities.show', [
                    'project'   => $task->activity->project_id,
                    'committee' => $task->activity->committee_id,
                    'activity'  => $activityId,
                ]),
                'color_group'    => 'task',
            ]);
        }

        return $events->sortBy('date')->values();
    }
}

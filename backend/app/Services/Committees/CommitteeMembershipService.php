<?php

namespace App\Services\Committees;

use App\Models\CoChairDesignation;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Services\Authorization\RoleRegistry;
use App\Services\Cache\TabCache;
use Illuminate\Support\Facades\DB;

class CommitteeMembershipService
{
    /**
     * Enroll validated users (either existing event participants or newly added verified users)
     * as Members of the target committee.
     *
     * @param  array<int>  $userIds
     */
    public function assignMembers(Project $project, Committee $committee, array $userIds): void
    {
        DB::transaction(function () use ($project, $committee, $userIds) {
            foreach ($userIds as $userId) {
                $nullAssignment = ProjectRoleAssignment::where('project_id', $project->id)
                    ->where('user_id', $userId)
                    ->whereNull('committee_id')
                    ->first();

                $isEventCoChair = CoChairDesignation::eventLevel()
                    ->where('project_id', $project->id)
                    ->where('user_id', $userId)
                    ->exists();

                $normalizedNullRole = $nullAssignment
                    ? RoleRegistry::normalizeRole($nullAssignment->role)
                    : null;

                $preserveNullLeadershipRow = $normalizedNullRole === RoleRegistry::ROLE_CHAIRPERSON
                    || $normalizedNullRole === RoleRegistry::ROLE_CO_CHAIR
                    || $normalizedNullRole === RoleRegistry::ROLE_COMMITTEE_CHAIR
                    || $isEventCoChair;

                if ($nullAssignment && ! $preserveNullLeadershipRow) {
                    $nullAssignment->update([
                        'committee_id' => $committee->id,
                        'role' => RoleRegistry::ROLE_MEMBER,
                    ]);
                } else {
                    ProjectRoleAssignment::firstOrCreate([
                        'project_id' => $project->id,
                        'committee_id' => $committee->id,
                        'user_id' => $userId,
                    ], [
                        'role' => RoleRegistry::ROLE_MEMBER,
                    ]);
                }
            }
        });

        foreach ($userIds as $userId) {
            TabCache::forgetUserTabs($userId, [
                TabCache::HOME,
                TabCache::HOME_API,
                TabCache::EVENTS,
                TabCache::PROJECT_DETAIL,
                TabCache::CALENDAR,
                TabCache::MESSAGES,
            ]);
        }
    }

    /**
     * Remove a Member from a committee without deleting historical tasks, submissions, or evidences.
     * Clears any committee Co-Chair designation and unassigns incomplete open tasks cleanly.
     *
     * @return array{unassigned_active_tasks: int, preserved_historical_tasks: int}
     */
    public function removeMember(Project $project, Committee $committee, User $user): array
    {
        return DB::transaction(function () use ($project, $committee, $user) {
            $assignment = ProjectRoleAssignment::where('project_id', $project->id)
                ->where('committee_id', $committee->id)
                ->where('user_id', $user->id)
                ->whereIn('role', [RoleRegistry::ROLE_MEMBER, 'Committee Staff', 'Project Member'])
                ->firstOrFail();

            CoChairDesignation::where('project_id', $project->id)
                ->where('committee_id', $committee->id)
                ->where('user_id', $user->id)
                ->delete();

            // Clear active unsubmitted task assignments in this committee while preserving all records and evidences
            $activeTaskStatuses = [
                Task::STATUS_TO_DO,
                Task::STATUS_IN_PROGRESS,
                Task::STATUS_RETURNED,
            ];

            $committeeActivityIds = $committee->activities()->pluck('id');
            $unassignedCount = 0;
            $preservedCount = 0;

            if ($committeeActivityIds->isNotEmpty()) {
                $activeTasks = Task::whereIn('activity_id', $committeeActivityIds)
                    ->whereIn('status', $activeTaskStatuses)
                    ->where(function ($q) use ($user) {
                        $q->where('assigned_to', $user->id)
                            ->orWhereHas('assignees', fn ($aq) => $aq->where('users.id', $user->id));
                    })
                    ->get();

                foreach ($activeTasks as $task) {
                    $task->assignees()->detach($user->id);

                    if ((int) $task->assigned_to === (int) $user->id) {
                        $nextAssigneeId = $task->assignees()->value('users.id');
                        $task->update(['assigned_to' => $nextAssigneeId ? (int) $nextAssigneeId : null]);
                    }

                    $unassignedCount++;
                }

                $preservedCount = Task::whereIn('activity_id', $committeeActivityIds)
                    ->whereIn('status', [Task::STATUS_UNDER_REVIEW, Task::STATUS_COMPLETED])
                    ->where(function ($q) use ($user) {
                        $q->where('assigned_to', $user->id)
                            ->orWhereHas('assignees', fn ($aq) => $aq->where('users.id', $user->id));
                    })
                    ->count();
            }

            $otherAssignments = ProjectRoleAssignment::where('project_id', $project->id)
                ->where('user_id', $user->id)
                ->where('id', '!=', $assignment->id)
                ->exists();

            if ($otherAssignments || (int) $project->created_by === (int) $user->id) {
                $assignment->delete();
            } else {
                $assignment->update(['committee_id' => null]);
            }

            return [
                'unassigned_active_tasks' => $unassignedCount,
                'preserved_historical_tasks' => $preservedCount,
            ];
        });
    }
}

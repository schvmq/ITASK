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
use App\Services\ProjectProgressService;
use App\Services\SharedPropsService;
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

            TabCache::forgetForProject($project, $userIds);
            foreach ($userIds as $uid) {
                TabCache::forgetUserTabs((int) $uid, [TabCache::HOME, TabCache::HOME_API, TabCache::EVENTS, TabCache::MY_TASKS, TabCache::CALENDAR]);
                SharedPropsService::forgetWorkCountsCache((int) $uid);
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
     * Remove a member from a committee cleanly without destroying review/submission history.
     *
     * Clears any Co-Chair designation in the target committee and unassigns only open
     * incomplete tasks (To Do, In Progress, Returned), including detaching active
     * task_assignees rows, while preserving historical Under Review / Completed tasks,
     * historical task_assignees rows, checklist items, and TaskEvidence files.
     *
     * @return array{unassigned_open_tasks: int, cleared_co_chair: bool}
     */
    public function removeMember(Project $project, Committee $committee, User $user): array
    {
        return DB::transaction(function () use ($project, $committee, $user) {
            $assignment = ProjectRoleAssignment::where('project_id', $project->id)
                ->where('committee_id', $committee->id)
                ->where('user_id', $user->id)
                ->whereIn('role', [RoleRegistry::ROLE_MEMBER, 'Project Member', 'Member'])
                ->firstOrFail();

            $clearedCoChair = CoChairDesignation::where('project_id', $project->id)
                ->where('committee_id', $committee->id)
                ->where('user_id', $user->id)
                ->delete() > 0;

            $otherAssignments = ProjectRoleAssignment::where('project_id', $project->id)
                ->where('user_id', $user->id)
                ->where('id', '!=', $assignment->id)
                ->exists();

            if ($otherAssignments || (int) $project->created_by === (int) $user->id) {
                $assignment->delete();
            } else {
                $assignment->update(['committee_id' => null]);
            }

            $openTasks = Task::query()
                ->whereHas('activity', function ($q) use ($project, $committee) {
                    $q->where('project_id', $project->id)
                        ->where('committee_id', $committee->id);
                })
                ->whereIn('status', [
                    Task::STATUS_TO_DO,
                    Task::STATUS_IN_PROGRESS,
                    Task::STATUS_RETURNED,
                ])
                ->where(function ($q) use ($user) {
                    $q->where('assigned_to', $user->id)
                        ->orWhereHas('assignees', fn ($aq) => $aq->where('users.id', $user->id));
                })
                ->with('assignees:id')
                ->get();

            $unassignedCount = 0;
            foreach ($openTasks as $openTask) {
                DB::table('task_assignees')
                    ->where('task_id', $openTask->id)
                    ->where('user_id', $user->id)
                    ->delete();

                if ((int) $openTask->assigned_to === (int) $user->id) {
                    $nextAssigneeId = $openTask->assignees
                        ->pluck('id')
                        ->first(fn ($id) => (int) $id !== (int) $user->id);
                    $openTask->update(['assigned_to' => $nextAssigneeId]);
                }
                $unassignedCount++;
            }

            ProjectProgressService::clearProjectProgressCache($project->id);
            TabCache::forgetForProject($project, [$user->id]);
            TabCache::forgetUserTabs($user->id, [TabCache::HOME, TabCache::HOME_API, TabCache::EVENTS, TabCache::MY_TASKS, TabCache::CALENDAR]);
            SharedPropsService::forgetWorkCountsCache($user->id);

            return [
                'unassigned_open_tasks' => $unassignedCount,
                'cleared_co_chair' => $clearedCoChair,
            ];
        });
    }
}

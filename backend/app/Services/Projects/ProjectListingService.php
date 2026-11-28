<?php

namespace App\Services\Projects;

use App\Models\Activity;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Services\SharedPropsService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class ProjectListingService
{
    public function __construct(
        protected SharedPropsService $sharedPropsService
    ) {}

    /**
     * Retrieve optimized project listing and available verified users for the Events tab.
     *
     * @return array{projects: Collection, availableUsers: array<int, array{id: int, name: string, email: string}>}
     */
    public function getListingData(?User $user): array
    {
        $userId = $user?->id;

        $projectModels = Project::query()
            ->with([
                'roleAssignments' => fn ($q) => $q->where('user_id', $userId),
            ])
            ->withCount([
                'committees',
                'activities',
                'activities as completed_activities_count' => fn ($q) => $q->where('status', Activity::STATUS_COMPLETED),
            ])
            ->where(function ($query) use ($userId) {
                $query->where('created_by', $userId)
                    ->orWhereHas('roleAssignments', fn ($q) => $q->where('user_id', $userId));
            })
            ->latest()
            ->get();

        $projectIds = $projectModels->pluck('id');
        $taskStatsByProject = $projectIds->isNotEmpty()
            ? DB::table('tasks')
                ->join('activities', 'tasks.activity_id', '=', 'activities.id')
                ->whereIn('activities.project_id', $projectIds)
                ->selectRaw('activities.project_id, COUNT(*) as total_tasks')
                ->groupBy('activities.project_id')
                ->get()
                ->keyBy('project_id')
            : collect();

        $projects = $projectModels->map(function (Project $project) use ($userId, $taskStatsByProject) {
            $userAssignment = $project->roleAssignments->firstWhere('user_id', $userId);
            $role = $userAssignment?->role
                ?? ($project->created_by === $userId ? ProjectRoleAssignment::ROLE_PROJECT_LEADER : 'Project Member');

            $totalActivities = (int) $project->activities_count;
            $completedActivities = (int) $project->completed_activities_count;
            $progress = $totalActivities > 0
                ? (int) round(($completedActivities / $totalActivities) * 100)
                : 0;

            return [
                'id' => (string) $project->id,
                'title' => $project->title,
                'description' => $project->description ?? '',
                'status' => $project->status,
                'join_code' => $project->join_code,
                'role' => $role,
                'progress' => $progress,
                'deadline' => $project->end_date ? $project->end_date->format('F d, Y') : 'No deadline',
                'startDate' => $project->start_date ? $project->start_date->format('F d, Y') : null,
                'committeesCount' => (int) $project->committees_count,
                'tasksCount' => (int) ($taskStatsByProject->get($project->id)->total_tasks ?? 0),
                'activitiesCount' => $totalActivities,
            ];
        });

        $availableUsers = $user ? $this->sharedPropsService->availableUsers($user) : [];

        return [
            'projects' => $projects,
            'availableUsers' => $availableUsers,
        ];
    }
}

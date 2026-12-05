<?php

namespace App\Services\Projects;

use App\Models\Activity;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Services\Cache\TabCache;
use App\Services\SharedPropsService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class ProjectListingService
{
    private const CACHE_TTL_SECONDS = TabCache::DEFAULT_TTL_SECONDS;

    public function __construct(
        protected SharedPropsService $sharedPropsService
    ) {}

    /**
     * Retrieve cached project listing and available verified users for the Events tab.
     *
     * @return array{projects: array<int, array<string, mixed>>, availableUsers: array<int, array{id: int, name: string, email: string}>}
     */
    public function getListingData(?User $user): array
    {
        if (! $user) {
            return [
                'projects' => [],
                'availableUsers' => [],
            ];
        }

        $projects = TabCache::rememberUser(
            TabCache::EVENTS,
            $user->id,
            self::CACHE_TTL_SECONDS,
            fn () => $this->buildProjectsForUser($user->id)
        );

        return [
            'projects' => $projects,
            'availableUsers' => $this->sharedPropsService->availableUsers($user),
        ];
    }

    /**
     * Invalidate the Events listing cache for a specific user.
     */
    public static function forgetForUser(int|string $userId): void
    {
        TabCache::forgetUser(TabCache::EVENTS, $userId);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    protected function buildProjectsForUser(int|string $userId): array
    {

        $projectModels = Project::query()
            ->with([
                'roleAssignments' => fn ($q) => $q->where('user_id', $userId),
                'coChairDesignations' => fn ($q) => $q->where('user_id', $userId),
            ])
            ->withCount([
                'committees',
                'activities',
                'activities as completed_activities_count' => fn ($q) => $q->where('status', Activity::STATUS_COMPLETED),
            ])
            ->where(function ($query) use ($userId) {
                $query->where('created_by', $userId)
                    ->orWhereHas('roleAssignments', fn ($q) => $q->where('user_id', $userId))
                    ->orWhereHas('coChairDesignations', fn ($q) => $q->where('user_id', $userId));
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
            $isEventCoChair = $project->coChairDesignations->whereNull('committee_id')->isNotEmpty();
            $role = $userAssignment
                ? \App\Services\Authorization\RoleRegistry::normalizeRole($userAssignment->role)
                : ($project->created_by === $userId
                    ? \App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON
                    : ($isEventCoChair
                        ? \App\Services\Authorization\RoleRegistry::ROLE_CO_CHAIR
                        : \App\Services\Authorization\RoleRegistry::ROLE_MEMBER));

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
                'can_delete' => (int) $project->created_by === (int) $userId,
                'role' => $role,
                'progress' => $progress,
                'deadline' => $project->end_date ? $project->end_date->format('F d, Y') : 'No deadline',
                'startDate' => $project->start_date ? $project->start_date->format('F d, Y') : null,
                'committeesCount' => (int) $project->committees_count,
                'tasksCount' => (int) ($taskStatsByProject->get($project->id)->total_tasks ?? 0),
                'activitiesCount' => $totalActivities,
            ];
        });

        return $projects->values()->all();
    }
}

<?php

namespace App\Http\Controllers;

use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Services\Authorization\AuthorizationService;
use App\Services\ProjectTimelineService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class TimelineIndexController extends Controller
{
    public function __construct(
        protected ProjectTimelineService $timelineService,
        protected AuthorizationService $authService
    ) {}

    /**
     * Show all projects accessible to the user with links to each project timeline.
     */
    public function index(Request $request): Response
    {
        $user = $request->user();
        $userId = $user->id;

        $projects = Project::query()
            ->where(function ($query) use ($userId) {
                $query->where('created_by', $userId)
                    ->orWhereHas('roleAssignments', fn ($q) => $q->where('user_id', $userId))
                    ->orWhereHas('coChairDesignations', fn ($q) => $q->where('user_id', $userId));
            })
            ->with([
                'roleAssignments',
                'coChairDesignations',
                'committees.roleAssignments',
                'committees.coChairDesignations',
                'committees.activities.tasks.assignee:id,name,email',
            ])
            ->latest()
            ->get();

        $timelines = $projects->map(function (Project $project) use ($user) {
            try {
                return $this->timelineService->getTimelineData($project, $user);
            } catch (\Throwable $e) {
                return null;
            }
        })->filter()->values();

        // Derive project summaries directly from computed timelines (zero duplicate queries)
        $projectsById = $projects->keyBy('id');
        $projectSummaries = $timelines->map(function (array $timeline) use ($projectsById, $userId) {
            $project = $projectsById->get((int) $timeline['id']);
            $userAssignment = $project?->roleAssignments->firstWhere('user_id', $userId);
            $role = $userAssignment?->role
                ?? ($project && (int) $project->created_by === (int) $userId
                    ? ProjectRoleAssignment::ROLE_PROJECT_LEADER
                    : ProjectRoleAssignment::ROLE_PROJECT_MEMBER);

            return [
                'id'               => $timeline['id'],
                'title'            => $timeline['title'],
                'description'      => $timeline['description'],
                'status'           => $timeline['status'],
                'role'             => $role,
                'start_date'       => $timeline['start_date'],
                'end_date'         => $timeline['end_date'],
                'progress'         => $timeline['progress'],
                'total_tasks'      => $timeline['total_tasks'],
                'completed_tasks'  => $timeline['completed_tasks'],
                'committees_count' => $timeline['total_committees'],
                'timeline_url'     => route('projects.timeline', $timeline['id']),
                'project_url'      => route('projects.show', $timeline['id']),
            ];
        })->values();

        return Inertia::render('Timeline/Index', [
            'projects'  => $projectSummaries,
            'timelines' => $timelines,
        ]);
    }
}

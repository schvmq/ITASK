<?php

namespace App\Http\Controllers;

use App\Models\CoChairDesignation;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Services\Authorization\RoleRegistry;
use App\Services\Chat\ChatAuthorizationService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class MemberProfileController extends Controller
{
    public function __construct(
        protected ChatAuthorizationService $chatAuthService
    ) {}

    /**
     * Display a member's profile and their events/tasks, strictly scoped
     * so task & deliverable details are only visible for shared events.
     */
    public function show(Request $request, User $user): Response
    {
        $viewer = $request->user();
        $isSelf = (int) $viewer->id === (int) $user->id;
        $authService = app(\App\Services\Authorization\AuthorizationService::class);

        // Gather candidate non-deleted events where the target user has a link
        $candidateProjects = Project::query()
            ->whereNull('deleted_at')
            ->where(function ($q) use ($user) {
                $q->where('created_by', $user->id)
                    ->orWhereHas('roleAssignments', fn ($rq) => $rq->where('user_id', $user->id))
                    ->orWhereHas('coChairDesignations', fn ($cq) => $cq->where('user_id', $user->id));
            })
            ->orderByDesc('updated_at')
            ->get();

        // Keep only events where target user currently holds an active designation
        $memberProjects = $candidateProjects->filter(
            fn (Project $project) => $this->chatAuthService->belongsToEvent($user, $project)
        )->values();

        $eventsPayload = $memberProjects->map(function (Project $project) use ($viewer, $user, $isSelf, $authService) {
            $isShared = ! $authService->isAdmin($viewer)
                && ($isSelf || $this->chatAuthService->belongsToEvent($viewer, $project));

            if (! $isShared) {
                return [
                    'id' => null,
                    'title' => $project->title,
                    'is_shared' => false,
                    'roles' => [],
                    'tasks' => [],
                ];
            }

            // Shared event: include role labels + strictly viewable assigned tasks
            $roles = $this->resolveUserEventRoles($user, $project);
            $hasEventWideVisibility = $isSelf
                || $authService->isProjectLeader($viewer, $project)
                || $authService->isEventCoChair($viewer, $project);

            $tasksQuery = Task::query()
                ->whereHas('activity', fn ($aq) => $aq->where('project_id', $project->id))
                ->where(function ($tq) use ($user) {
                    $tq->where('assigned_to', $user->id)
                        ->orWhereHas('assignees', fn ($aq) => $aq->where('users.id', $user->id));
                })
                ->with(['activity.committee.project', 'activity.committee.roleAssignments', 'activity.committee.coChairDesignations'])
                ->orderByRaw('due_date IS NULL, due_date ASC');

            $tasks = $tasksQuery->get()
                ->filter(fn (Task $task) => $hasEventWideVisibility || ($task->activity && $authService->canViewActivity($viewer, $task->activity)))
                ->map(fn (Task $task) => [
                    'id' => $task->id,
                    'title' => $task->title,
                    'status' => $task->status,
                    'priority' => $task->priority,
                    'due_date' => $task->due_date?->toDateString(),
                    'deliverable_title' => $task->activity?->title,
                    'deliverable_status' => $task->activity?->status,
                    'committee_name' => $task->activity?->committee?->name,
                    'action_url' => $task->activity ? route('projects.committees.activities.show', [
                        'project' => $project->id,
                        'committee' => $task->activity->committee_id,
                        'activity' => $task->activity->id,
                    ]) : null,
                ])
                ->values();

            return [
                'id' => $project->id,
                'title' => $project->title,
                'is_shared' => true,
                'roles' => $roles,
                'tasks' => $tasks,
            ];
        })->values();

        // Always display shared events with assigned tasks first, then other shared events, then private events.
        $eventsPayload = $eventsPayload
            ->map(function (array $ev, int $idx) {
                $tier = $ev['is_shared']
                    ? (count($ev['tasks']) > 0 ? 0 : 1)
                    : 2;

                return [
                    'sort_key' => ($tier * 100000) + $idx,
                    'payload' => $ev,
                ];
            })
            ->sortBy('sort_key')
            ->pluck('payload')
            ->values();

        return Inertia::render('Users/Show', [
            'member' => [
                'id' => $user->id,
                'name' => $user->name,
                'avatar_url' => $user->avatar_url,
                'position_title' => $user->position_title,
                'department' => $user->department,
                'phone' => $user->phone,
                'bio' => $user->bio,
                'created_at' => $user->created_at?->toIso8601String(),
                'is_self' => $isSelf,
            ],
            'events' => $eventsPayload,
        ]);
    }

    /**
     * Resolve human-readable role labels for a user within a specific event.
     */
    protected function resolveUserEventRoles(User $user, Project $project): array
    {
        $labels = [];

        if ($this->chatAuthService->isEffectiveOverallChair($user, $project)) {
            $labels[] = 'Chairperson';
        }

        $assignments = ProjectRoleAssignment::query()
            ->where('project_id', $project->id)
            ->where('user_id', $user->id)
            ->with('committee:id,name')
            ->get();

        foreach ($assignments as $assignment) {
            if (RoleRegistry::normalizeRole($assignment->role) === RoleRegistry::ROLE_CHAIRPERSON && $assignment->committee_id === null) {
                continue;
            }
            $commName = $assignment->committee?->name;
            $roleName = RoleRegistry::normalizeRole($assignment->role) ?? $assignment->role;
            $labels[] = $commName ? "{$roleName} · {$commName}" : $roleName;
        }

        $coChairs = CoChairDesignation::query()
            ->where('project_id', $project->id)
            ->where('user_id', $user->id)
            ->with('committee:id,name')
            ->get();

        foreach ($coChairs as $coChair) {
            $commName = $coChair->committee?->name;
            $labels[] = $commName ? "Co-Chair · {$commName}" : 'Co-Chair (Event)';
        }

        return array_values(array_unique($labels));
    }
}

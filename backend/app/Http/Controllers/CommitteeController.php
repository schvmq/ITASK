<?php

namespace App\Http\Controllers;

use App\Http\Requests\AssignCommitteeMemberRequest;
use App\Http\Requests\StoreCommitteeRequest;
use App\Http\Requests\UpdateCommitteeRequest;
use App\Models\Activity;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use App\Services\ProjectProgressService;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class CommitteeController extends Controller
{
    public function __construct(
        protected ProjectProgressService $progressService
    ) {}
    /**
     * Store a newly created committee in storage.
     */
    public function store(StoreCommitteeRequest $request, Project $project): RedirectResponse
    {
        Gate::authorize('create', [Committee::class, $project]);

        DB::transaction(function () use ($request, $project) {
            $committee = $project->committees()->create([
                'name' => $request->validated('name'),
                'description' => $request->validated('description'),
            ]);

            // Assign Chairperson (Project Staff) if provided
            if ($request->filled('user_id')) {
                $staffUserId = (int) $request->validated('user_id');
                $staffAssignment = ProjectRoleAssignment::where('project_id', $project->id)
                    ->where('user_id', $staffUserId)
                    ->first();

                if ($staffAssignment) {
                    $staffAssignment->update([
                        'role' => ProjectRoleAssignment::ROLE_PROJECT_STAFF,
                        'committee_id' => $committee->id,
                    ]);
                } else {
                    ProjectRoleAssignment::create([
                        'project_id' => $project->id,
                        'user_id' => $staffUserId,
                        'committee_id' => $committee->id,
                        'role' => ProjectRoleAssignment::ROLE_PROJECT_STAFF,
                    ]);
                }
            }

            // Assign Co-Chair if provided
            if ($request->filled('co_chair_id')) {
                $coChairUserId = (int) $request->validated('co_chair_id');
                $coChairAssignment = ProjectRoleAssignment::where('project_id', $project->id)
                    ->where('user_id', $coChairUserId)
                    ->first();

                if ($coChairAssignment) {
                    $coChairAssignment->update([
                        'committee_id' => $committee->id,
                    ]);
                } else {
                    ProjectRoleAssignment::create([
                        'project_id' => $project->id,
                        'user_id' => $coChairUserId,
                        'committee_id' => $committee->id,
                        'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
                    ]);
                }

                \App\Models\CoChairDesignation::create([
                    'project_id' => $project->id,
                    'committee_id' => $committee->id,
                    'user_id' => $coChairUserId,
                    'designated_by' => Auth::id(),
                ]);
            }

            return $committee;
        });

        return redirect()->route('projects.show', $project)->with('status', 'Committee created successfully.');
    }

    /**
     * Display the specified committee details.
     */
    public function show(Project $project, Committee $committee): Response
    {
        // 1. Verify committee belongs to this project
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        // 2. Authorize view
        Gate::authorize('view', $committee);

        $committee->load([
            'project',
            'staffAssignment.user',
            'memberAssignments.user',
            'coChairDesignations.user',
            'activities.tasks.assignee',
            'activities.tasks.assignees:id,name,email',
            'activities.tasks.checklistItems',
            'activities.tasks.evidences.uploader:id,name',
            'activities.tasks.evidences.sharedBy:id,name',
            'activities.tasks.skillRequirements',
            'activities.skillRequirements',
            'activities.creator',
        ]);

        $user = Auth::user();
        $authService = app(\App\Services\Authorization\AuthorizationService::class);
        $canManage = $user ? Gate::forUser($user)->allows('manageMembers', $committee) : false;

        $eventCoChairUserIds = \App\Models\CoChairDesignation::eventLevel()
            ->where('project_id', $project->id)
            ->pluck('user_id')
            ->all();

        // Retrieve eligible verified users not yet in this committee (event participants first, then outside-event users)
        $availableMembers = $canManage
            ? $this->buildAvailableMembersPayload($project, $committee, $user, $eventCoChairUserIds)
            : [];

        // Available participants in this project for changing Committee Chair
        $availableStaff = $canManage
            ? (function () use ($project, $eventCoChairUserIds) {
                $assignments = ProjectRoleAssignment::where('project_id', $project->id)
                    ->whereIn('role', [\App\Services\Authorization\RoleRegistry::ROLE_COMMITTEE_CHAIR, 'Project Committee', 'Project Staff'])
                    ->where('user_id', '!=', $project->created_by)
                    ->whereHas('user', function ($q) {
                        $q->whereNotNull('email_verified_at')->where('is_admin', false);
                    })
                    ->with(['user', 'committee'])
                    ->get()
                    ->unique('user_id');

                return $assignments->map(function ($assignment) use ($eventCoChairUserIds) {
                    $isEventCoChair = in_array($assignment->user_id, $eventCoChairUserIds, true);
                    return [
                        'id' => $assignment->user->id,
                        'name' => $assignment->user->name,
                        'email' => $assignment->user->email,
                        'committee_id' => $assignment->committee_id ? (string) $assignment->committee_id : null,
                        'committee_name' => $assignment->committee?->name,
                        'is_event_co_chair' => $isEventCoChair,
                    ];
                })->values()->all();
            })()
            : [];

        $committeeProgress = $this->progressService->calculateCommitteeProgress($committee);

        $allCommitteeTasks = $committee->activities->flatMap(fn ($act) => $act->tasks);

        $headData = null;
        if ($committee->staffAssignment?->user) {
            $headUser = $committee->staffAssignment->user;
            $headTasks = $allCommitteeTasks->filter(
                fn ($t) => (int) $t->assigned_to === (int) $headUser->id || $t->assignees->contains('id', $headUser->id)
            );
            $headTasksCount = $headTasks->count();
            $headCompletedCount = $headTasks->where('status', Task::STATUS_COMPLETED)->count();
            $headProgress = $headTasksCount > 0 ? (int) round(($headCompletedCount / $headTasksCount) * 100) : 0;

            $headData = [
                'id' => $headUser->id,
                'name' => $headUser->name,
                'email' => $headUser->email,
                'tasks_count' => $headTasksCount,
                'completed_tasks_count' => $headCompletedCount,
                'progress' => $headProgress,
            ];
        }

        $committeeCoChairs = $committee->coChairDesignations->map(fn ($d) => [
            'id' => $d->user->id,
            'name' => $d->user->name,
            'email' => $d->user->email,
            'designated_at' => $d->created_at?->format('M d, Y'),
        ]);
        $committeeCoChairUserIds = $committee->coChairDesignations->pluck('user_id')->all();

        $membersData = $committee->memberAssignments->map(function ($assignment) use ($allCommitteeTasks, $committeeCoChairUserIds) {
            $memberTasks = $allCommitteeTasks->filter(
                fn ($t) => (int) $t->assigned_to === (int) $assignment->user->id || $t->assignees->contains('id', $assignment->user->id)
            );
            $tasksCount = $memberTasks->count();
            $completedCount = $memberTasks->where('status', Task::STATUS_COMPLETED)->count();
            $progress = $tasksCount > 0 ? (int) round(($completedCount / $tasksCount) * 100) : 0;

            return [
                'id' => $assignment->user->id,
                'name' => $assignment->user->name,
                'email' => $assignment->user->email,
                'assigned_at' => $assignment->updated_at?->format('F d, Y'),
                'tasks_count' => $tasksCount,
                'completed_tasks_count' => $completedCount,
                'progress' => $progress,
                'is_co_chair' => in_array($assignment->user->id, $committeeCoChairUserIds, true),
            ];
        })->values()->all();

        $canDesignateCoChair = $user ? Gate::forUser($user)->allows('designateCoChair', $committee) : false;

        $hasCommitteeWideVisibility = $user && (
            $authService->isProjectLeader($user, $project)
            || $authService->isEventCoChair($user, $project)
            || $authService->isStaffInCommittee($user, $committee)
            || $authService->isCommitteeCoChair($user, $committee)
        );

        $scopedActivities = $hasCommitteeWideVisibility
            ? $committee->activities
            : $committee->activities
                ->filter(fn ($act) => $user && $act->tasks->contains(fn ($t) => $authService->canViewTask($user, $t)))
                ->values();

        $scopedCommitteeProgress = $hasCommitteeWideVisibility
            ? $committeeProgress['progress']
            : ($scopedActivities->isNotEmpty()
                ? (int) round(($scopedActivities->where('status', Activity::STATUS_COMPLETED)->count() / $scopedActivities->count()) * 100)
                : 0);

        $committeeData = [
            'id' => (string) $committee->id,
            'name' => $committee->name,
            'description' => $committee->description,
            'progress' => $scopedCommitteeProgress,
            'project' => [
                'id' => (string) $project->id,
                'title' => $project->title,
                'status' => $project->status,
            ],
            'head' => $headData,
            'members' => $membersData,
            'coChairs' => $committeeCoChairs->values()->all(),
            'is_committee_co_chair' => $user ? in_array($user->id, $committeeCoChairUserIds, true) : false,
            'eligibleCoChairs' => $canDesignateCoChair
                ? $committee->memberAssignments
                    ->filter(fn ($a) => ! in_array($a->user->id, $committeeCoChairUserIds, true))
                    ->map(fn ($a) => [
                        'id' => $a->user->id,
                        'name' => $a->user->name,
                        'email' => $a->user->email,
                    ])->values()->all()
                : [],
            'can' => [
                'update' => $user ? Gate::forUser($user)->allows('update', $committee) : false,
                'delete' => $user ? Gate::forUser($user)->allows('delete', $committee) : false,
                'manageMembers' => $canManage,
                'designateCoChair' => $canDesignateCoChair,
                'createActivity' => $user ? Gate::forUser($user)->allows('create', [Activity::class, $committee]) : false,
                'createTask' => $user && $committee->activities->contains(fn ($act) => Gate::forUser($user)->allows('create', [Task::class, $act])),
                'remindIncompleteTasks' => $user && ! $authService->isAdmin($user) && ($authService->isStaffInCommittee($user, $committee) || $authService->isCommitteeCoChair($user, $committee)),
            ],
            'activities' => $scopedActivities->map(function ($act) use ($user, $authService, $hasCommitteeWideVisibility) {
                $scopedTasks = $hasCommitteeWideVisibility
                    ? $act->tasks
                    : $act->tasks->filter(fn ($t) => $user && $authService->canViewTask($user, $t))->values();

                $assigneeNames = $scopedTasks
                    ->filter(fn ($t) => $user && $authService->canViewTask($user, $t))
                    ->flatMap(function ($t) {
                        if ($t->assignees->isNotEmpty()) {
                            return $t->assignees->pluck('name');
                        }
                        return $t->assignee ? [$t->assignee->name] : [];
                    })
                    ->filter()
                    ->unique()
                    ->values()
                    ->all();

                $tasksCount = $scopedTasks->count();
                $completedTasksCount = $scopedTasks->where('status', Task::STATUS_COMPLETED)->count();
                $actProgress = $hasCommitteeWideVisibility
                    ? $this->progressService->calculateActivityProgress($act)['progress']
                    : ($tasksCount > 0 ? (int) round(($completedTasksCount / $tasksCount) * 100) : 0);

                return [
                    'id' => (string) $act->id,
                    'title' => $act->title,
                    'description' => $act->description,
                    'status' => $act->status,
                    'progress' => $actProgress,
                    'start_date' => $act->start_date?->format('M d, Y'),
                    'start_date_raw' => $act->start_date?->format('Y-m-d'),
                    'due_date' => $act->due_date?->format('M d, Y'),
                    'due_date_raw' => $act->due_date?->format('Y-m-d'),
                    'tasks_count' => $tasksCount,
                    'completed_tasks_count' => $completedTasksCount,
                    'creator' => $act->creator ? [
                        'id' => $act->creator->id,
                        'name' => $act->creator->name,
                    ] : null,
                    'assignee_names' => $assigneeNames,
                    'required_skill_ids' => $act->skillRequirements->pluck('skill_id')->map(fn ($id) => (int) $id)->values()->all(),
                ];
            })->values()->all(),
        ];

        $committeeRole = \App\Services\Authorization\RoleRegistry::ROLE_MEMBER;
        if ($user) {
            if ($authService->isProjectLeader($user, $project)) {
                $committeeRole = \App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON;
            } elseif ($authService->isStaffInCommittee($user, $committee)) {
                $committeeRole = \App\Services\Authorization\RoleRegistry::ROLE_COMMITTEE_CHAIR;
            } elseif ($authService->isCommitteeCoChair($user, $committee) || $authService->isEventCoChair($user, $project)) {
                $committeeRole = \App\Services\Authorization\RoleRegistry::ROLE_CO_CHAIR;
            }
        }

        $formatEvidenceSize = function (int $bytes): string {
            if ($bytes >= 1048576) {
                return number_format($bytes / 1048576, 1) . ' MB';
            }
            if ($bytes >= 1024) {
                return (int) round($bytes / 1024) . ' KB';
            }
            return $bytes . ' B';
        };

        $committeeFiles = [];
        $committeeTasks = [];
        foreach ($committee->activities as $act) {
            foreach ($act->tasks as $task) {
                if (! $user || ! Gate::forUser($user)->allows('view', $task)) {
                    continue;
                }

                $taskEvidences = $task->evidences->map(function ($ev) use ($user, $project, $committee, $act, $task, $formatEvidenceSize, &$committeeFiles) {
                    $downloadUrl = route('projects.committees.activities.tasks.evidence.download', [$project, $committee, $act, $task, $ev]);
                    $shareUrl = route('projects.committees.activities.tasks.evidence.share', [$project, $committee, $act, $task, $ev]);
                    $canDeleteEv = Gate::forUser($user)->allows('deleteEvidence', [$task, $ev]);
                    $canToggleShare = Gate::forUser($user)->allows('toggleEventWideShare', [$task, $ev]);

                    $evPayload = [
                        'id' => (string) $ev->id,
                        'task_id' => (string) $task->id,
                        'task_title' => $task->title,
                        'activity_id' => (string) $act->id,
                        'activity_title' => $act->title,
                        'original_name' => $ev->original_name,
                        'file_size' => (int) $ev->file_size,
                        'file_size_formatted' => $formatEvidenceSize((int) $ev->file_size),
                        'mime_type' => $ev->mime_type,
                        'remarks' => $ev->remarks,
                        'uploaded_at' => $ev->created_at?->format('M d, Y g:i A'),
                        'uploaded_ts' => $ev->created_at?->timestamp ?? 0,
                        'uploader' => $ev->uploader ? [
                            'id' => $ev->uploader->id,
                            'name' => $ev->uploader->name,
                        ] : null,
                        'is_shared_event_wide' => (bool) $ev->is_shared_event_wide,
                        'shared_at' => $ev->shared_at?->format('M d, Y g:i A'),
                        'shared_by' => $ev->sharedBy ? $ev->sharedBy->name : null,
                        'download_url' => $downloadUrl,
                        'share_url' => $shareUrl,
                        'can' => [
                            'delete' => $canDeleteEv,
                            'toggleShare' => $canToggleShare,
                        ],
                    ];

                    $committeeFiles[] = $evPayload;

                    return $evPayload;
                })->values()->all();

                $assigneeList = $task->assignees->isNotEmpty()
                    ? $task->assignees->map(fn ($u) => ['id' => $u->id, 'name' => $u->name, 'email' => $u->email])->values()->all()
                    : ($task->assignee ? [['id' => $task->assignee->id, 'name' => $task->assignee->name, 'email' => $task->assignee->email]] : []);

                $checklistItems = $task->checklistItems->sortBy('order')->values();

                $committeeTasks[] = [
                    'id' => (string) $task->id,
                    'title' => $task->title,
                    'description' => $task->description,
                    'status' => $task->status,
                    'priority' => $task->priority ?? 'Medium',
                    'requires_review' => (bool) $task->requires_review,
                    'started_at' => $task->started_at?->format('M d, Y g:i A'),
                    'started_at_date' => $task->started_at?->format('M d, Y'),
                    'due_date' => $task->due_date?->format('M d, Y'),
                    'due_date_raw' => $task->due_date?->format('Y-m-d'),
                    'is_overdue' => $task->due_date && $task->status !== Task::STATUS_COMPLETED && $task->due_date->isPast(),
                    'is_assigned_to_me' => $authService->isUserAssignedToTask($user, $task),
                    'assignee' => $task->assignee ? [
                        'id' => $task->assignee->id,
                        'name' => $task->assignee->name,
                        'email' => $task->assignee->email,
                    ] : null,
                    'assignees' => $assigneeList,
                    'activity' => [
                        'id' => (string) $act->id,
                        'title' => $act->title,
                    ],
                    'checklist_items' => $checklistItems->map(fn ($ci) => [
                        'id' => (string) $ci->id,
                        'content' => $ci->content,
                        'is_completed' => (bool) $ci->is_completed,
                        'order' => (int) $ci->order,
                    ])->all(),
                    'checklist_total' => $checklistItems->count(),
                    'checklist_completed' => $checklistItems->where('is_completed', true)->count(),
                    'evidences' => $taskEvidences,
                    'can' => $authService->getTaskCapabilities($user, $task),
                ];
            }
        }

        usort($committeeFiles, fn ($a, $b) => ($b['uploaded_ts'] ?? 0) <=> ($a['uploaded_ts'] ?? 0));
        usort($committeeTasks, fn ($a, $b) => Task::statusSortRank($a['status'] ?? null) <=> Task::statusSortRank($b['status'] ?? null));

        $eligibleAssignees = collect($membersData)
            ->map(fn ($m) => [
                'id' => $m['id'],
                'name' => $m['name'],
                'email' => $m['email'],
                'is_co_chair' => (bool) ($m['is_co_chair'] ?? false),
            ])
            ->values()
            ->all();

        // Committee-scoped timeline data
        $committeeTimeline = null;
        if ($user) {
            try {
                $fullTimeline = app(\App\Services\ProjectTimelineService::class)->getTimelineData($project, $user);
                $matchedCommittees = collect($fullTimeline['committees'] ?? [])
                    ->filter(fn ($c) => (string) ($c['id'] ?? '') === (string) $committee->id)
                    ->values()
                    ->all();
                $committeeTimeline = array_merge($fullTimeline, [
                    'committees' => $matchedCommittees,
                    'total_committees' => count($matchedCommittees),
                ]);
            } catch (\Throwable $e) {
                $committeeTimeline = null;
            }
        }

        // Committee-scoped calendar events
        $committeeCalendarEvents = $user
            ? app(\App\Services\Calendar\CalendarEventService::class)
                ->getDeadlineEventsForUser($user)
                ->filter(fn ($ev) => (string) ($ev['committee']['id'] ?? '') === (string) $committee->id)
                ->values()
                ->all()
            : [];

        // Committee Chat summary (only exposed to committee chat participants)
        $chatAuth = app(\App\Services\Chat\ChatAuthorizationService::class);
        $canAccessCommitteeChat = $user && $chatAuth->canAccessCommitteeChat($user, $committee);
        $committeeChatPayload = [
            'can_access' => $canAccessCommitteeChat,
            'id' => null,
            'name' => "{$committee->name} Chat",
            'url' => null,
            'recent_messages' => [],
        ];
        if ($canAccessCommitteeChat) {
            $committeeChatModel = \App\Models\Chat::where('project_id', $project->id)
                ->where('committee_id', $committee->id)
                ->where('type', \App\Models\Chat::TYPE_COMMITTEE)
                ->first();
            if (! $committeeChatModel) {
                $committeeChatModel = app(\App\Services\Chat\ChatProvisioningService::class)
                    ->getOrCreateCommitteeChat($project, $committee);
            }
            $recentMessages = $committeeChatModel->messages()
                ->with('sender:id,name')
                ->latest('id')
                ->take(5)
                ->get()
                ->reverse()
                ->map(fn ($m) => [
                    'id' => (string) $m->id,
                    'body' => $m->body,
                    'type' => $m->type,
                    'sender_name' => $m->sender?->name ?? 'System',
                    'created_at_human' => $m->created_at?->diffForHumans(),
                ])
                ->values()
                ->all();

            $committeeChatPayload = [
                'can_access' => true,
                'id' => $committeeChatModel->id,
                'name' => $committeeChatModel->name ?: "{$committee->name} Chat",
                'url' => "/chat/{$project->id}?conversation={$committeeChatModel->id}",
                'recent_messages' => $recentMessages,
            ];
        }

        $requestedTab = request()->query('tab', 'tasks');
        $allowedTabs = ['tasks', 'deliverables', 'gantt', 'calendar', 'files', 'chat', 'members'];
        $initialTab = in_array($requestedTab, $allowedTabs, true) ? $requestedTab : 'tasks';

        $authService = app(\App\Services\Authorization\AuthorizationService::class);
        $userRole = ($user && $project)
            ? ($authService->isProjectLeader($user, $project)
                ? \App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON
                : \App\Services\Authorization\RoleRegistry::normalizeRole(
                    $project->roleAssignments()->where('user_id', $user->id)->value('role')
                ))
            : null;

        return Inertia::render('Committees/Show', [
            'project' => [
                'id' => (string) $project->id,
                'title' => $project->title,
                'status' => $project->status,
                'role' => $userRole,
            ],
            'committee' => $committeeData,
            'committeeRole' => $committeeRole,
            'tasks' => $committeeTasks,
            'eligibleAssignees' => $eligibleAssignees,
            'timeline' => $committeeTimeline,
            'calendarEvents' => $committeeCalendarEvents,
            'committeeFiles' => $committeeFiles,
            'committeeChat' => $committeeChatPayload,
            'initialTab' => $initialTab,
            'availableMembers' => $availableMembers,
            'availableStaff' => $availableStaff,
            'skillCatalog' => app(\App\Services\Skills\SkillProfileService::class)->getCatalogForPicker(),
        ]);
    }

    /**
     * Update the specified committee.
     */
    public function update(UpdateCommitteeRequest $request, Project $project, Committee $committee): RedirectResponse
    {
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        Gate::authorize('update', $committee);

        DB::transaction(function () use ($request, $project, $committee) {
            $dataToUpdate = $request->safe()->only(['name', 'description']);
            if (! empty($dataToUpdate)) {
                $committee->update($dataToUpdate);
            }

            if ($request->has('user_id')) {
                $newStaffUserId = $request->validated('user_id') ? (int) $request->validated('user_id') : null;

                // Clear previous staff's committee assignment if different or if unassigning
                ProjectRoleAssignment::where('project_id', $project->id)
                    ->where('committee_id', $committee->id)
                    ->where('role', ProjectRoleAssignment::ROLE_PROJECT_STAFF)
                    ->when($newStaffUserId, fn ($q) => $q->where('user_id', '!=', $newStaffUserId))
                    ->update(['committee_id' => null]);

                // Assign new staff if provided
                if ($newStaffUserId) {
                    $staffAssignment = ProjectRoleAssignment::where('project_id', $project->id)
                        ->where('user_id', $newStaffUserId)
                        ->first();

                    if ($staffAssignment) {
                        $staffAssignment->update([
                            'committee_id' => $committee->id,
                            'role' => ProjectRoleAssignment::ROLE_PROJECT_STAFF,
                        ]);
                    } else {
                        ProjectRoleAssignment::create([
                            'project_id' => $project->id,
                            'user_id' => $newStaffUserId,
                            'committee_id' => $committee->id,
                            'role' => ProjectRoleAssignment::ROLE_PROJECT_STAFF,
                        ]);
                    }
                }
            }
        });

        if (str_contains(url()->previous(), "/projects/{$project->id}") && ! str_contains(url()->previous(), "/committees/{$committee->id}")) {
            return redirect()->route('projects.show', $project)->with('status', 'Committee updated successfully.');
        }

        return redirect()->route('projects.committees.show', [
            'project' => $project->id,
            'committee' => $committee->id,
        ])->with('status', 'Committee updated successfully.');
    }

    /**
     * Assign or change the Project Staff head for this committee.
     */
    public function assignStaff(UpdateCommitteeRequest $request, Project $project, Committee $committee): RedirectResponse
    {
        return $this->update($request, $project, $committee);
    }

    /**
     * Remove the specified committee.
     */
    public function destroy(Project $project, Committee $committee): RedirectResponse
    {
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        Gate::authorize('delete', $committee);

        $committee->delete();

        return redirect()->route('projects.show', $project)->with('status', 'Committee removed successfully.');
    }

    /**
     * Assign a Project Member to this committee.
     */
    public function assignMember(
        AssignCommitteeMemberRequest $request,
        Project $project,
        Committee $committee,
        \App\Services\Committees\CommitteeMembershipService $membershipService
    ): RedirectResponse {
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        Gate::authorize('manageMembers', $committee);

        $userIds = $request->validatedUserIds();
        $membershipService->assignMembers($project, $committee, $userIds);

        $message = count($userIds) > 1
            ? 'Members assigned to committee successfully.'
            : 'Member assigned to committee successfully.';

        return redirect()->route('projects.committees.show', [
            'project' => $project->id,
            'committee' => $committee->id,
        ])->with('status', $message);
    }

    /**
     * Remove a Project Member from this committee without deleting historical task/evidence records.
     */
    public function removeMember(
        Project $project,
        Committee $committee,
        User $user,
        \App\Services\Committees\CommitteeMembershipService $membershipService
    ): RedirectResponse {
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        Gate::authorize('manageMembers', $committee);

        $membershipService->removeMember($project, $committee, $user);

        return redirect()->route('projects.committees.show', [
            'project' => $project->id,
            'committee' => $committee->id,
        ])->with('status', 'Member removed from committee.');
    }

    /**
     * AI-Powered Candidate Ranking and Recommendation using Ollama.
     */
    public function recommendMembers(
        \Illuminate\Http\Request $request,
        Project $project,
        Committee $committee,
        \App\Services\AI\OllamaResumeScreeningService $screeningService
    ): \Illuminate\Http\JsonResponse {
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        Gate::authorize('manageMembers', $committee);

        $validated = $request->validate([
            'skill_ids' => ['nullable', 'array'],
            'skill_ids.*' => ['integer', 'exists:skills,id'],
            'required_skill_ids' => ['nullable', 'array'],
            'required_skill_ids.*' => ['integer', 'exists:skills,id'],
            'use_ollama' => ['nullable', 'boolean'],
        ]);

        $explicitSkillIds = $validated['skill_ids'] ?? $validated['required_skill_ids'] ?? null;

        $candidateData = $this->eligibleCommitteeMemberCandidates($project, $committee);
        $candidates = $candidateData['users'];
        $allEventUserIds = $candidateData['eventParticipantIds'];

        $deliberation = $screeningService->deliberateCandidatesForCommittee(
            $committee,
            $candidates,
            (bool) ($validated['use_ollama'] ?? false),
            $explicitSkillIds
        );

        $mapParticipant = function ($rec) use ($allEventUserIds) {
            $rec['is_event_participant'] = in_array((int) ($rec['user_id'] ?? 0), $allEventUserIds, true);

            return $rec;
        };

        $sortedRecommendations = $deliberation['recommendations']
            ->map($mapParticipant)
            ->sort(function ($a, $b) {
                $scoreA = (float) ($a['suitability_score'] ?? -1);
                $scoreB = (float) ($b['suitability_score'] ?? -1);
                if ($scoreB !== $scoreA) {
                    return $scoreB <=> $scoreA;
                }

                $inEventA = ! empty($a['is_event_participant']) ? 1 : 0;
                $inEventB = ! empty($b['is_event_participant']) ? 1 : 0;
                if ($inEventB !== $inEventA) {
                    return $inEventB <=> $inEventA;
                }

                $hasResumeA = ! empty($a['has_resume']) ? 1 : 0;
                $hasResumeB = ! empty($b['has_resume']) ? 1 : 0;
                if ($hasResumeB !== $hasResumeA) {
                    return $hasResumeB <=> $hasResumeA;
                }

                return strcasecmp((string) ($a['name'] ?? ''), (string) ($b['name'] ?? ''));
            })
            ->values();

        return response()->json([
            'success' => true,
            'ollama_active' => $deliberation['llm_provenance']['server_reachable'],
            'needs_clarification' => $deliberation['needs_clarification'],
            'clarification_message' => $deliberation['clarification_message'],
            'required_skills' => $deliberation['required_skills'],
            'recommendations' => $sortedRecommendations,
            'excluded_candidates' => $deliberation['excluded_candidates']->map($mapParticipant)->values(),
            'available_members' => $this->buildAvailableMembersPayload($project, $committee, Auth::user(), null, $candidateData),
            'llm_provenance' => $deliberation['llm_provenance'],
        ]);
    }

    /**
     * Format all verified non-admin candidate users not yet in the target committee,
     * keeping event participants first and outside-event institutional users below.
     *
     * @param  array<int, int>|null  $eventCoChairUserIds
     * @param  array{users: \Illuminate\Support\Collection<int, User>, eventParticipantIds: array<int, int>, leaderUserIds: array<int, int>}|null  $candidateData
     * @return array<int, array<string, mixed>>
     */
    private function buildAvailableMembersPayload(
        Project $project,
        Committee $committee,
        ?User $user,
        ?array $eventCoChairUserIds = null,
        ?array $candidateData = null
    ): array {
        $eventCoChairUserIds ??= \App\Models\CoChairDesignation::eventLevel()
            ->where('project_id', $project->id)
            ->pluck('user_id')
            ->all();

        $candidateData ??= $this->eligibleCommitteeMemberCandidates($project, $committee);
        $candidates = $candidateData['users'];
        $eventParticipantIds = $candidateData['eventParticipantIds'];
        $leaderUserIds = $candidateData['leaderUserIds'];

        $candidateUserIds = $candidates->pluck('id')->unique()->values();
        $canSeeOtherCommitteeNames = $user && app(\App\Services\Authorization\AuthorizationService::class)->isProjectLeader($user, $project);

        $otherCommitteeAssignments = ProjectRoleAssignment::where('project_id', $project->id)
            ->whereIn('user_id', $candidateUserIds)
            ->whereNotNull('committee_id')
            ->where('committee_id', '!=', $committee->id)
            ->when($canSeeOtherCommitteeNames, fn ($q) => $q->with('committee:id,name'))
            ->get(['user_id', 'committee_id'])
            ->groupBy('user_id');

        return $candidates
            ->sort(function ($a, $b) use ($eventParticipantIds, $leaderUserIds) {
                $aKey = [
                    in_array((int) $a->id, $eventParticipantIds, true) ? 0 : 1,
                    in_array((int) $a->id, $leaderUserIds, true) ? 1 : 0,
                    strtolower((string) $a->name),
                ];
                $bKey = [
                    in_array((int) $b->id, $eventParticipantIds, true) ? 0 : 1,
                    in_array((int) $b->id, $leaderUserIds, true) ? 1 : 0,
                    strtolower((string) $b->name),
                ];

                return $aKey <=> $bKey;
            })
            ->values()
            ->map(function ($candidate) use ($otherCommitteeAssignments, $eventCoChairUserIds, $leaderUserIds, $eventParticipantIds, $canSeeOtherCommitteeNames) {
                $otherRows = $otherCommitteeAssignments->get($candidate->id) ?? collect();
                $otherCount = $otherRows->count();
                $isEventParticipant = in_array((int) $candidate->id, $eventParticipantIds, true);

                $context = null;
                if ($otherCount > 0) {
                    if ($canSeeOtherCommitteeNames && $otherCount === 1) {
                        $committeeName = $otherRows->first()?->committee?->name;
                        $context = $committeeName ? "Already assigned to {$committeeName}" : 'Assigned in 1 other committee';
                    } elseif ($canSeeOtherCommitteeNames) {
                        $context = "Currently assigned to {$otherCount} other committees";
                    } else {
                        $context = "Assigned in {$otherCount} other committee" . ($otherCount === 1 ? '' : 's');
                    }
                }

                $isEventChairperson = in_array((int) $candidate->id, $leaderUserIds, true);
                $isEventCoChair = in_array((int) $candidate->id, array_map('intval', $eventCoChairUserIds), true);
                if ($isEventChairperson) {
                    $context = $context ? "Event Chairperson • {$context}" : 'Event Chairperson';
                } elseif ($isEventCoChair) {
                    $context = $context ? "Event Co-Chair • {$context}" : 'Event Co-Chair';
                }

                return [
                    'id'                     => $candidate->id,
                    'name'                   => $candidate->name,
                    'email'                  => $candidate->email,
                    'context'                => $context,
                    'is_event_chairperson'   => $isEventChairperson,
                    'is_event_co_chair'      => $isEventCoChair,
                    'is_event_participant'   => $isEventParticipant,
                    'other_committees_count' => $otherCount,
                    'has_resume'             => (bool) $candidate->resume,
                    'resume'                 => $candidate->resume ? [
                        'original_name'      => $candidate->resume->original_name,
                        'skills'             => $candidate->resume->extracted_skills ?? [],
                        'certifications'     => $candidate->resume->certifications ?? [],
                        'eligibility_status' => $candidate->resume->eligibility_status,
                    ] : null,
                ];
            })
            ->values()
            ->all();
    }

    /**
     * Build the verified, non-admin candidate pool eligible to be added to a committee
     * (excluding current committee members and event Committee Chairs).
     *
     * @return array{users: \Illuminate\Support\Collection<int, User>, eventParticipantIds: array<int, int>, leaderUserIds: array<int, int>}
     */
    private function eligibleCommitteeMemberCandidates(Project $project, Committee $committee): array
    {
        $alreadyInCommitteeUserIds = ProjectRoleAssignment::where('project_id', $project->id)
            ->where('committee_id', $committee->id)
            ->pluck('user_id');

        $committeeChairUserIds = ProjectRoleAssignment::where('project_id', $project->id)
            ->whereIn('role', [\App\Services\Authorization\RoleRegistry::ROLE_COMMITTEE_CHAIR, 'Project Committee', 'Project Staff'])
            ->where(function ($q) use ($committee) {
                $q->whereNull('committee_id')
                    ->orWhere('committee_id', $committee->id);
            })
            ->pluck('user_id');

        $excludedUserIds = $alreadyInCommitteeUserIds
            ->merge($committeeChairUserIds)
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values();

        $leaderUserIds = ProjectRoleAssignment::where('project_id', $project->id)
            ->whereIn('role', [\App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON, 'Project Leader'])
            ->pluck('user_id')
            ->push($project->created_by)
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();

        $eventParticipantIds = ProjectRoleAssignment::where('project_id', $project->id)
            ->pluck('user_id')
            ->merge(\App\Models\CoChairDesignation::where('project_id', $project->id)->pluck('user_id'))
            ->push($project->created_by)
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();

        $users = User::query()
            ->whereNotNull('email_verified_at')
            ->where('is_admin', false)
            ->when($excludedUserIds->isNotEmpty(), fn ($q) => $q->whereNotIn('id', $excludedUserIds))
            ->with(['resume', 'skillRatings.skill'])
            ->get();

        return [
            'users' => $users,
            'eventParticipantIds' => $eventParticipantIds,
            'leaderUserIds' => $leaderUserIds,
        ];
    }
}

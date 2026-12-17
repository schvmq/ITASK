<?php

namespace App\Services\Projects;

use App\Models\Activity;
use App\Models\Project;
use App\Models\ProjectApprovalDocument;
use App\Models\Task;
use App\Models\User;
use App\Services\Authorization\AuthorizationService;
use App\Services\Authorization\RoleRegistry;
use App\Services\Cache\TabCache;
use App\Services\ProjectProgressService;
use App\Services\ProjectTimelineService;
use App\Services\Skills\SkillProfileService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;

class ProjectWorkspaceService
{
    public function __construct(
        protected ProjectProgressService $progressService,
        protected ProjectTimelineService $timelineService,
        protected AuthorizationService $authService,
        protected SkillProfileService $skillProfileService
    ) {}

    /**
     * Build the Inertia props payload for Projects/Show, skipping unrelated full-tree loading
     * during deferred partial reloads and tying inverse relations in memory.
     *
     * @return array<string, mixed>
     */
    public function buildShowProps(string $project, ?User $user, ?string $initialTab = null): array
    {
        $currentTab = $initialTab ?? request('tab');
        if ($currentTab === 'tasks' || $currentTab === 'deliverables') {
            $currentTab = 'committees';
        } elseif ($currentTab === 'timeline') {
            $currentTab = 'gantt';
        }

        $partialProps = $this->requestedPartialProps('Projects/Show');

        // Fast path: deferred timeline / calendar partial reloads do not need the full 20-committee payload
        if ($partialProps !== null && ! in_array('project', $partialProps, true) && is_numeric($project)) {
            $lightProject = Project::with([
                'roleAssignments',
                'eventCoChairDesignations',
            ])->findOrFail($project);

            Gate::authorize('view', $lightProject);

            return [
                'projectId' => $project,
                'project' => null,
                'timeline' => ($user && in_array('timeline', $partialProps, true))
                    ? $this->timelineService->getTimelineData($lightProject, $user)
                    : null,
                'calendarEvents' => ($user && in_array('calendarEvents', $partialProps, true))
                    ? TabCache::rememberUser(
                        TabCache::PROJECT_DETAIL,
                        $user->id,
                        TabCache::DEFAULT_TTL_SECONDS,
                        fn () => $this->buildProjectCalendarEvents($lightProject, $user),
                        "project:{$lightProject->id}:calendar"
                    )
                    : [],
                'initialTab' => $currentTab,
                'skillCatalog' => in_array('skillCatalog', $partialProps, true)
                    ? $this->cachedSkillCatalog()
                    : [],
            ];
        }

        if ($user && is_numeric($project)) {
            $lightAuthProject = Project::with([
                'roleAssignments',
                'eventCoChairDesignations',
            ])->findOrFail($project);

            Gate::authorize('view', $lightAuthProject);

            $projectData = TabCache::rememberUser(
                TabCache::PROJECT_DETAIL,
                $user->id,
                TabCache::DEFAULT_TTL_SECONDS,
                function () use ($project, $user) {
                    $projectModel = $this->loadFullProject($project);
                    $this->tieInverseRelations($projectModel);

                    return $this->buildProjectPayload($projectModel, $user);
                },
                "project:{$lightAuthProject->id}"
            );

            $timelineData = ($currentTab === 'gantt')
                ? $this->timelineService->getTimelineData($lightAuthProject, $user)
                : Inertia::defer(fn () => $this->timelineService->getTimelineData($lightAuthProject, $user));

            $loadCalendar = fn () => TabCache::rememberUser(
                TabCache::PROJECT_DETAIL,
                $user->id,
                TabCache::DEFAULT_TTL_SECONDS,
                fn () => $this->buildProjectCalendarEvents($lightAuthProject, $user),
                "project:{$lightAuthProject->id}:calendar"
            );

            $calendarEvents = ($currentTab === 'calendar')
                ? $loadCalendar()
                : Inertia::defer($loadCalendar);

            return [
                'projectId' => $project,
                'project' => $projectData,
                'timeline' => $timelineData,
                'calendarEvents' => $calendarEvents,
                'initialTab' => $currentTab,
                'skillCatalog' => $this->cachedSkillCatalog(),
            ];
        }

        $projectModel = is_numeric($project) ? $this->loadFullProject($project) : null;

        if ($projectModel) {
            Gate::authorize('view', $projectModel);
            $this->tieInverseRelations($projectModel);
        }

        return [
            'projectId' => $project,
            'project' => $projectModel ? $this->buildProjectPayload($projectModel, $user) : null,
            'timeline' => null,
            'calendarEvents' => [],
            'initialTab' => $currentTab,
            'skillCatalog' => $this->cachedSkillCatalog(),
        ];
    }

    /**
     * @return array<int, mixed>
     */
    private function cachedSkillCatalog(): array
    {
        return Cache::remember(
            'skill_catalog_picker_v1',
            3600,
            fn () => $this->skillProfileService->getCatalogForPicker()
        );
    }

    private function loadFullProject(string $project): Project
    {
        return Project::with([
            'creator',
            'leaderAssignment.user',
            'pendingLeaderTransfer.recipient',
            'pendingLeaderTransfer.initiator',
            'approvalDocuments.uploader',
            'committees.roleAssignments.user',
            'committees.coChairDesignations.user',
            'committees.staffAssignment.user',
            'committees.memberAssignments.user',
            'roleAssignments.user',
            'eventCoChairDesignations.user',
            'activities.creator',
            'activities.tasks.assignee',
            'activities.tasks.assignees',
            'activities.tasks.checklistItems',
            'activities.tasks.evidences.uploader',
        ])->findOrFail($project);
    }

    /**
     * @return array<int, string>|null
     */
    private function requestedPartialProps(string $component): ?array
    {
        $partialComponent = request()->header('X-Inertia-Partial-Component');
        $partialData = request()->header('X-Inertia-Partial-Data');

        if ($partialComponent !== $component || ! is_string($partialData) || trim($partialData) === '') {
            return null;
        }

        return array_values(array_filter(array_map('trim', explode(',', $partialData))));
    }

    private function tieInverseRelations(Project $projectModel): void
    {
        $committeesById = $projectModel->committees->keyBy('id');
        $activitiesByCommitteeId = $projectModel->activities->groupBy('committee_id');

        foreach ($projectModel->committees as $comm) {
            $comm->setRelation('project', $projectModel);
            $comm->setRelation('activities', ($activitiesByCommitteeId->get($comm->id) ?? collect())->values());
        }

        foreach ($projectModel->activities as $act) {
            $comm = $committeesById->get($act->committee_id);
            if ($comm) {
                $act->setRelation('committee', $comm);
            }
            $act->setRelation('project', $projectModel);

            foreach ($act->tasks as $task) {
                $task->setRelation('activity', $act);
                foreach ($task->evidences as $ev) {
                    $ev->setRelation('task', $task);
                }
            }
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function buildProjectPayload(Project $projectModel, ?User $user): array
    {
        $userAssignment = $user
            ? $projectModel->roleAssignments->where('user_id', $user->id)->first()
            : null;

        $eventCoChairUserIds = $projectModel->eventCoChairDesignations->pluck('user_id')->all();
        $isEventCoChair = $user && in_array($user->id, $eventCoChairUserIds, true);
        $isLeader = $user && $this->authService->isProjectLeader($user, $projectModel);
        $hasEventWideVisibility = $isLeader || $isEventCoChair;

        $userRole = $isLeader
            ? RoleRegistry::ROLE_CHAIRPERSON
            : ($isEventCoChair
                ? RoleRegistry::ROLE_CO_CHAIR
                : ($userAssignment
                    ? (RoleRegistry::normalizeRole($userAssignment->role) ?? $userAssignment->role)
                    : null));

        $userCommittee = ($userAssignment && $userAssignment->committee_id)
            ? [
                'id' => (string) $userAssignment->committee_id,
                'name' => $projectModel->committees->firstWhere('id', $userAssignment->committee_id)?->name ?? '',
            ]
            : null;

        $managedCommitteeIds = $user
            ? $projectModel->committees->filter(fn ($c) => $this->authService->isStaffInCommittee($user, $c) || $this->authService->isCommitteeCoChair($user, $c))
                ->pluck('id')->all()
            : [];

        $projectProgress = $this->progressService->calculateProjectProgress($projectModel);

        $eventCoChairs = $projectModel->eventCoChairDesignations->map(fn ($d) => [
            'id' => $d->user->id,
            'name' => $d->user->name,
            'email' => $d->user->email,
            'designated_at' => $d->created_at?->format('M d, Y'),
        ])->values()->all();

        $viewableCommitteeIds = $projectModel->committees
            ->filter(fn ($c) => $user && $this->authService->canViewCommittee($user, $c))
            ->pluck('id')
            ->all();

        $verifiedUsers = ($user && $isLeader)
            ? collect(Cache::remember('verified_users_summary', 900, fn () => User::query()
                ->whereNotNull('email_verified_at')
                ->where('is_admin', false)
                ->select(['id', 'name', 'email'])
                ->orderBy('name')
                ->get()
                ->map(fn ($u) => [
                    'id' => (int) $u->id,
                    'name' => (string) $u->name,
                    'email' => (string) $u->email,
                ])
                ->all()))
            : collect();

        $assignedUserIds = $projectModel->roleAssignments->pluck('user_id')->all();

        return [
            'id' => (string) $projectModel->id,
            'title' => $projectModel->title,
            'so_number' => $projectModel->so_number,
            'description' => $projectModel->description,
            'status' => $projectModel->status,
            'progress' => $projectProgress['progress'],
            'timeline' => null, // Served via top-level deferred 'timeline' prop
            'start_date' => $projectModel->start_date?->format('F d, Y'),
            'end_date' => $projectModel->end_date?->format('F d, Y'),
            'start_date_raw' => $projectModel->start_date?->format('Y-m-d'),
            'end_date_raw' => $projectModel->end_date?->format('Y-m-d'),
            'created_at' => $projectModel->created_at?->toISOString(),
            'join_code' => $projectModel->join_code,
            'role' => $userRole,
            'userCommittee' => $userCommittee,
            'eventCoChairs' => $eventCoChairs,
            'is_event_co_chair' => $isEventCoChair,
            'can' => [
                'update'           => $user ? $this->authService->canUpdateProject($user, $projectModel) : false,
                'archive'          => $user ? $this->authService->canArchiveProject($user, $projectModel) : false,
                'delete'           => $isLeader,
                'uploadDocument'   => $user ? $this->authService->canUpdateProject($user, $projectModel) : false,
                'createCommittee'  => $user ? $this->authService->canCreateCommittee($user, $projectModel) : false,
                'createTask'       => false,
                'createActivity'   => false,
                'designateCoChair' => $user ? $this->authService->canDesignateEventCoChair($user, $projectModel) : false,
                'viewMembers'      => $hasEventWideVisibility,
                'viewGantt'        => $hasEventWideVisibility || ! empty($managedCommitteeIds),
            ],
            'committeesForDeliverable' => $user
                ? $projectModel->committees
                    ->filter(fn ($c) => $this->authService->canCreateActivity($user, $c))
                    ->values()
                    ->map(fn ($c) => [
                        'id' => (string) $c->id,
                        'name' => $c->name,
                    ])->all()
                : [],
            'creator' => $projectModel->creator ? [
                'id' => $projectModel->creator->id,
                'name' => $projectModel->creator->name,
                'email' => $projectModel->creator->email,
            ] : null,
            'leader' => $projectModel->leaderAssignment?->user ? [
                'id' => $projectModel->leaderAssignment->user->id,
                'name' => $projectModel->leaderAssignment->user->name,
                'email' => $projectModel->leaderAssignment->user->email,
            ] : null,
            'committees' => $projectModel->committees->sortBy('id')->values()->map(function ($committee) use ($user, $hasEventWideVisibility) {
                $canView = $user ? $this->authService->canViewCommittee($user, $committee) : false;
                $canManage = $user ? $this->authService->canManageCommittee($user, $committee) : false;
                $hasCommitteeWideVisibility = $hasEventWideVisibility || ($user && (
                    $this->authService->isStaffInCommittee($user, $committee)
                    || $this->authService->isCommitteeCoChair($user, $committee)
                ));
                $visibleCommitteeActivities = ! $canView
                    ? collect()
                    : ($hasCommitteeWideVisibility
                        ? $committee->activities
                        : $committee->activities
                            ->filter(fn ($act) => $user && $act->tasks->contains(fn ($t) => $this->authService->canViewTask($user, $t)))
                            ->values());

                $cProgress = $hasCommitteeWideVisibility || ! $canView
                    ? $this->progressService->calculateCommitteeProgress($committee)['progress']
                    : ($visibleCommitteeActivities->isNotEmpty()
                        ? (int) round(($visibleCommitteeActivities->where('status', Activity::STATUS_COMPLETED)->count() / $visibleCommitteeActivities->count()) * 100)
                        : 0);
                $generalStatus = $cProgress >= 100
                    ? 'Completed'
                    : ($committee->activities->contains(fn ($a) => $a->status !== Activity::STATUS_TO_DO) || $cProgress > 0 ? 'In Progress' : 'To Do');

                $myRole = null;
                if ($user && $canView) {
                    if ($this->authService->isStaffInCommittee($user, $committee)) {
                        $myRole = RoleRegistry::ROLE_COMMITTEE_CHAIR;
                    } elseif ($this->authService->isCommitteeCoChair($user, $committee)) {
                        $myRole = RoleRegistry::ROLE_CO_CHAIR;
                    } elseif ($this->authService->isMemberInCommittee($user, $committee)) {
                        $myRole = RoleRegistry::ROLE_MEMBER;
                    }
                }

                return [
                    'id' => (string) $committee->id,
                    'name' => $committee->name,
                    'description' => $canView ? $committee->description : null,
                    'progress' => $cProgress,
                    'generalStatus' => $generalStatus,
                    'myRole' => $myRole,
                    'membersCount' => $canView ? $committee->memberAssignments->count() : 0,
                    'activitiesCount' => $canView ? $visibleCommitteeActivities->count() : 0,
                    'activities' => $canView
                        ? $visibleCommitteeActivities->map(fn ($act) => [
                            'id' => (string) $act->id,
                            'title' => $act->title,
                        ])->values()->all()
                        : [],
                    'leadName' => $canView ? ($committee->staffAssignment?->user?->name ?? 'Unassigned') : null,
                    'head' => ($canView && $committee->staffAssignment?->user) ? [
                        'id' => $committee->staffAssignment->user->id,
                        'name' => $committee->staffAssignment->user->name,
                        'email' => $committee->staffAssignment->user->email,
                    ] : null,
                    'members' => $canView ? $committee->memberAssignments->map(fn ($assignment) => [
                        'id' => $assignment->user->id,
                        'name' => $assignment->user->name,
                        'email' => $assignment->user->email,
                    ])->values()->all() : [],
                    'can' => [
                        'view' => $canView,
                        'update' => $canManage,
                        'delete' => $canManage,
                        'createActivity' => $user ? $this->authService->canCreateActivity($user, $committee) : false,
                    ],
                ];
            })->values()->all(),
            'activities' => $projectModel->activities
                ->filter(function ($act) use ($user, $projectModel, $hasEventWideVisibility) {
                    if (! $user || ! $this->authService->canViewActivity($user, $act)) {
                        return false;
                    }
                    if ($hasEventWideVisibility) {
                        return true;
                    }
                    $comm = $projectModel->committees->firstWhere('id', $act->committee_id) ?? $act->committee;
                    if ($comm && ($this->authService->isStaffInCommittee($user, $comm) || $this->authService->isCommitteeCoChair($user, $comm))) {
                        return true;
                    }

                    return $act->tasks->contains(fn ($t) => $this->authService->canViewTask($user, $t));
                })
                ->map(function ($act) use ($projectModel, $user, $hasEventWideVisibility) {
                    $comm = $projectModel->committees->firstWhere('id', $act->committee_id) ?? $act->committee;
                    $hasCommitteeWideVisibility = $hasEventWideVisibility || ($user && $comm && (
                        $this->authService->isStaffInCommittee($user, $comm)
                        || $this->authService->isCommitteeCoChair($user, $comm)
                    ));
                    $scopedTasks = $hasCommitteeWideVisibility
                        ? $act->tasks
                        : $act->tasks->filter(fn ($t) => $user && $this->authService->canViewTask($user, $t))->values();
                    $tasksCount = $scopedTasks->count();
                    $completedTasksCount = $scopedTasks->where('status', Task::STATUS_COMPLETED)->count();
                    $actProgress = $hasCommitteeWideVisibility
                        ? $this->progressService->calculateActivityProgress($act)['progress']
                        : ($tasksCount > 0 ? (int) round(($completedTasksCount / $tasksCount) * 100) : 0);
                    $staffUser = $comm?->staffAssignment?->user;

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
                        'committee' => [
                            'id' => (string) $act->committee_id,
                            'name' => $comm?->name ?? $act->committee?->name ?? 'Unknown Committee',
                            'chairperson' => $staffUser ? [
                                'id' => $staffUser->id,
                                'name' => $staffUser->name,
                                'email' => $staffUser->email,
                            ] : null,
                        ],
                        'url' => route('projects.committees.activities.show', [
                            'project' => $projectModel->id,
                            'committee' => $act->committee_id,
                            'activity' => $act->id,
                        ]),
                        'tasksCount' => $tasksCount,
                        'completedTasksCount' => $completedTasksCount,
                        'creator' => $act->creator ? [
                            'id' => $act->creator->id,
                            'name' => $act->creator->name,
                        ] : null,
                    ];
                })->values()->all(),
            'tasks' => $projectModel->activities
                ->filter(fn ($act) => $user && $this->authService->canViewActivity($user, $act))
                ->flatMap(function ($act) use ($user) {
                    return $act->tasks
                        ->filter(fn ($task) => $user && $this->authService->canViewTask($user, $task))
                        ->map(fn ($task) => $this->mapTaskPayload($act, $task, $user));
                })->values()->all(),
            'projectStaff' => $projectModel->roleAssignments
                ->filter(fn ($a) => RoleRegistry::normalizeRole($a->role) === RoleRegistry::ROLE_COMMITTEE_CHAIR)
                ->filter(fn ($a) => $hasEventWideVisibility || ! $a->committee_id || in_array($a->committee_id, $viewableCommitteeIds, true))
                ->map(fn ($assignment) => [
                    'id' => $assignment->user->id,
                    'name' => $assignment->user->name,
                    'email' => $assignment->user->email,
                    'committee_id' => $assignment->committee_id ? (string) $assignment->committee_id : null,
                    'is_co_chair' => in_array($assignment->user->id, $eventCoChairUserIds, true),
                ])->values()->all(),
            'projectMembers' => $projectModel->roleAssignments
                ->filter(fn ($a) => RoleRegistry::normalizeRole($a->role) === RoleRegistry::ROLE_MEMBER)
                ->filter(fn ($a) => $hasEventWideVisibility || ! $a->committee_id || in_array($a->committee_id, $viewableCommitteeIds, true))
                ->map(fn ($assignment) => [
                    'id' => $assignment->user->id,
                    'name' => $assignment->user->name,
                    'email' => $assignment->user->email,
                    'committee_id' => $assignment->committee_id ? (string) $assignment->committee_id : null,
                    'is_co_chair' => in_array($assignment->user->id, $eventCoChairUserIds, true),
                ])->values()->all(),
            'memberOverview' => ($user && $hasEventWideVisibility) ? $this->buildMemberOverview($projectModel) : [],
            'eligibleCoChairs' => $isLeader
                ? $projectModel->roleAssignments
                    ->filter(fn ($a) => RoleRegistry::normalizeRole($a->role) !== RoleRegistry::ROLE_CHAIRPERSON)
                    ->filter(fn ($a) => (int) $a->user_id !== (int) $projectModel->created_by && ! in_array($a->user_id, $eventCoChairUserIds, true))
                    ->unique('user_id')
                    ->map(fn ($a) => [
                        'id' => $a->user->id,
                        'name' => $a->user->name,
                        'email' => $a->user->email,
                        'role' => RoleRegistry::normalizeRole($a->role) ?? $a->role,
                    ])->values()->all()
                : [],
            'availablePersonnel' => $isLeader
                ? $verifiedUsers
                    ->reject(fn ($u) => in_array($u['id'], $assignedUserIds, true))
                    ->take(50)
                    ->values()->all()
                : [],
            'documents' => $projectModel->approvalDocuments->map(fn (ProjectApprovalDocument $doc) => [
                'id' => (string) $doc->id,
                'original_name' => $doc->original_name,
                'file_size' => $doc->file_size,
                'mime_type' => $doc->mime_type,
                'uploaded_at' => $doc->created_at?->format('F d, Y'),
                'uploader_name' => $doc->uploader?->name ?? 'Unknown',
                'download_url' => route('projects.documents.download', [
                    'project' => $projectModel->id,
                    'document' => $doc->id,
                ]),
            ])->values()->all(),
            'sharedFiles' => $projectModel->activities
                ->flatMap(function ($act) use ($projectModel) {
                    $commName = $act->committee?->name ?? 'Committee';

                    return $act->tasks->flatMap(function ($task) use ($projectModel, $commName) {
                        return $task->evidences
                            ->where('is_shared_event_wide', true)
                            ->map(fn ($ev) => [
                                'id' => (string) $ev->id,
                                'original_name' => $ev->original_name,
                                'file_size' => $ev->file_size,
                                'file_size_formatted' => $this->formatFileSize($ev->file_size),
                                'mime_type' => $ev->mime_type,
                                'remarks' => $ev->remarks,
                                'committee_name' => $commName,
                                'uploader_name' => $ev->uploader?->name ?? 'Faculty Member',
                                'shared_at' => $ev->shared_at?->format('M d, Y'),
                                'download_url' => route('projects.shared-files.download', [
                                    'project' => $projectModel->id,
                                    'evidence' => $ev->id,
                                ]),
                            ]);
                    });
                })
                ->values()->all(),
            'pendingTransfer' => $projectModel->pendingLeaderTransfer ? [
                'id' => $projectModel->pendingLeaderTransfer->id,
                'initiated_by' => $projectModel->pendingLeaderTransfer->initiated_by,
                'initiator_name' => $projectModel->pendingLeaderTransfer->initiator?->name,
                'recipient_id' => $projectModel->pendingLeaderTransfer->recipient_id,
                'recipient_name' => $projectModel->pendingLeaderTransfer->recipient?->name,
                'recipient_email' => $projectModel->pendingLeaderTransfer->recipient?->email,
                'reason' => $projectModel->pendingLeaderTransfer->reason,
                'created_at' => $projectModel->pendingLeaderTransfer->created_at?->diffForHumans(),
                'can_accept_or_decline' => (int) $user?->id === (int) $projectModel->pendingLeaderTransfer->recipient_id,
                'can_cancel' => (int) $user?->id === (int) $projectModel->pendingLeaderTransfer->initiated_by,
            ] : null,
            'canTransferLeadership' => (bool) $isLeader,
            'transferCandidates' => $isLeader
                ? $verifiedUsers
                    ->reject(fn ($u) => (int) $u['id'] === (int) $projectModel->created_by)
                    ->values()->all()
                : [],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function mapTaskPayload(Activity $act, Task $task, User $user): array
    {
        return [
            'id' => (string) $task->id,
            'title' => $task->title,
            'description' => $task->description,
            'status' => $task->status,
            'priority' => $task->priority ?? 'Medium',
            'requires_review' => (bool) $task->requires_review,
            'due_date' => $task->due_date?->format('M d, Y'),
            'due_date_raw' => $task->due_date?->format('Y-m-d'),
            'is_assigned_to_me' => $this->authService->isUserAssignedToTask($user, $task),
            'activity' => [
                'id' => (string) $act->id,
                'title' => $act->title,
            ],
            'committee' => [
                'id' => (string) $act->committee_id,
                'name' => $act->committee?->name ?? 'Unknown Committee',
            ],
            'assignee' => $task->assignee ? [
                'id' => $task->assignee->id,
                'name' => $task->assignee->name,
                'email' => $task->assignee->email,
            ] : null,
            'checklist_items' => $task->checklistItems->map(fn ($item) => [
                'id' => (string) $item->id,
                'content' => $item->content,
                'is_completed' => (bool) $item->is_completed,
                'order' => $item->order,
            ])->values()->all(),
            'checklist_total' => $task->checklistItems->count(),
            'checklist_completed' => $task->checklistItems->where('is_completed', true)->count(),
            'evidences' => $task->evidences->map(fn ($ev) => [
                'id' => (string) $ev->id,
                'original_name' => $ev->original_name,
                'file_size' => $ev->file_size,
                'file_size_formatted' => $this->formatFileSize($ev->file_size),
                'mime_type' => $ev->mime_type,
                'remarks' => $ev->remarks,
                'is_shared_event_wide' => (bool) $ev->is_shared_event_wide,
                'uploaded_at' => $ev->created_at?->format('M d, Y, g:i A'),
                'uploader' => $ev->uploader ? [
                    'id' => $ev->uploader->id,
                    'name' => $ev->uploader->name,
                ] : null,
                'download_url' => route('projects.committees.activities.tasks.evidence.download', [
                    'project' => $act->project_id,
                    'committee' => $act->committee_id,
                    'activity' => $act->id,
                    'task' => $task->id,
                    'evidence' => $ev->id,
                ]),
                'can' => [
                    'delete' => $this->authService->canDeleteEvidence($user, $task, $ev),
                    'toggleShare' => $this->authService->canToggleEventWideFileSharing($user, $ev),
                ],
            ])->values()->all(),
            'can' => $this->authService->getTaskCapabilities($user, $task),
        ];
    }

    /**
     * Build deadline calendar events strictly for this project when only calendarEvents was requested lazily.
     *
     * @return array<int, array<string, mixed>>
     */
    private function buildProjectCalendarEvents(Project $projectModel, User $user): array
    {
        $projectModel->loadMissing([
            'committees.roleAssignments',
            'committees.coChairDesignations',
            'committees.staffAssignment',
            'activities.tasks.assignee:id,name',
            'activities.tasks.assignees:id,name',
        ]);
        $this->tieInverseRelations($projectModel);

        return $this->buildProjectCalendarEventsFromLoaded($projectModel, $user);
    }

    /**
     * Derive event-scoped calendar items directly from already-loaded project relations (0 extra SQL queries).
     *
     * @return array<int, array<string, mixed>>
     */
    private function buildProjectCalendarEventsFromLoaded(Project $projectModel, User $user): array
    {
        $events = collect();
        $isLeader = $this->authService->isProjectLeader($user, $projectModel);
        $isEventCoChair = $this->authService->isEventCoChair($user, $projectModel);
        $userAssignment = $projectModel->roleAssignments->firstWhere('user_id', $user->id)?->role;

        if ($projectModel->end_date) {
            $userRole = $userAssignment
                ? RoleRegistry::normalizeRole($userAssignment)
                : ($isEventCoChair
                    ? RoleRegistry::ROLE_CO_CHAIR
                    : ($isLeader ? RoleRegistry::ROLE_CHAIRPERSON : RoleRegistry::ROLE_MEMBER));

            $events->push([
                'id'             => "project-end-{$projectModel->id}",
                'type'           => 'project_deadline',
                'title'          => $projectModel->title,
                'label'          => 'Event Deadline',
                'date'           => $projectModel->end_date->format('Y-m-d'),
                'date_formatted' => $projectModel->end_date->format('M d, Y'),
                'status'         => $projectModel->status,
                'role'           => $userRole,
                'url'            => route('projects.show', $projectModel->id),
                'color_group'    => 'project_deadline',
            ]);
        }

        foreach ($projectModel->activities as $act) {
            $comm = $act->committee;
            if (! $comm || ! $this->authService->canViewActivity($user, $act)) {
                continue;
            }

            $hasCommitteeWide = $isLeader
                || $isEventCoChair
                || $this->authService->isStaffInCommittee($user, $comm)
                || $this->authService->isCommitteeCoChair($user, $comm);

            $visibleTasks = $hasCommitteeWide
                ? $act->tasks
                : $act->tasks->filter(fn ($t) => $this->authService->isUserAssignedToTask($user, $t) || $this->authService->canViewTask($user, $t));

            if ($act->due_date && $act->status !== Activity::STATUS_COMPLETED && ($hasCommitteeWide || $visibleTasks->isNotEmpty())) {
                $events->push([
                    'id'             => "activity-due-{$act->id}",
                    'type'           => 'activity_due',
                    'title'          => $act->title,
                    'label'          => 'Deliverable Due',
                    'date'           => $act->due_date->format('Y-m-d'),
                    'date_formatted' => $act->due_date->format('M d, Y'),
                    'status'         => $act->status,
                    'project'        => ['id' => (string) $projectModel->id, 'title' => $projectModel->title],
                    'committee'      => ['id' => (string) $comm->id, 'name' => $comm->name],
                    'url'            => route('projects.committees.activities.show', [
                        'project' => $projectModel->id,
                        'committee' => $comm->id,
                        'activity' => $act->id,
                    ]),
                    'color_group'    => 'activity_due',
                ]);
            }

            foreach ($visibleTasks as $task) {
                if (! $task->due_date || $task->status === Task::STATUS_COMPLETED) {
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
                    'project'        => ['id' => (string) $projectModel->id, 'title' => $projectModel->title],
                    'committee'      => ['id' => (string) $comm->id, 'name' => $comm->name],
                    'activity'       => ['id' => (string) $act->id, 'title' => $act->title],
                    'assignee'       => $task->assignee ? ['id' => $task->assignee->id, 'name' => $task->assignee->name] : null,
                    'is_mine'        => (int) $task->assigned_to === (int) $user->id,
                    'can'            => $this->authService->getTaskCapabilities($user, $task),
                    'url'            => route('projects.committees.activities.show', [
                        'project' => $projectModel->id,
                        'committee' => $comm->id,
                        'activity' => $act->id,
                    ]),
                    'color_group'    => 'task',
                ]);
            }
        }

        return $events->sortBy('date')->values()->all();
    }

    /**
     * Build Chairperson-level member overview with all assigned tasks and completion metrics across the event.
     *
     * @return array<int, array<string, mixed>>
     */
    private function buildMemberOverview(Project $projectModel): array
    {
        $usersById = [];
        $rolesByUser = [];
        $committeesByUser = [];
        $tasksByUser = [];

        $registerUser = function (?User $memberUser) use (&$usersById, &$rolesByUser, &$committeesByUser, &$tasksByUser): void {
            if (! $memberUser) {
                return;
            }
            $uid = (int) $memberUser->id;
            if (! isset($usersById[$uid])) {
                $usersById[$uid] = $memberUser;
                $rolesByUser[$uid] = [];
                $committeesByUser[$uid] = [];
                $tasksByUser[$uid] = [];
            }
        };

        $addRole = function (int $uid, string $label) use (&$rolesByUser): void {
            if (! in_array($label, $rolesByUser[$uid], true)) {
                $rolesByUser[$uid][] = $label;
            }
        };

        $leaderUser = $projectModel->leaderAssignment?->user ?? $projectModel->creator;
        if ($leaderUser) {
            $registerUser($leaderUser);
            $addRole((int) $leaderUser->id, 'Chairperson');
        }

        foreach ($projectModel->eventCoChairDesignations as $designation) {
            if ($designation->user) {
                $registerUser($designation->user);
                $addRole((int) $designation->user->id, 'Event Co-Chair');
            }
        }

        foreach ($projectModel->roleAssignments as $assignment) {
            if (! $assignment->user) {
                continue;
            }
            $registerUser($assignment->user);
            $uid = (int) $assignment->user->id;
            $normRole = RoleRegistry::normalizeRole($assignment->role) ?? $assignment->role;
            if (! $assignment->committee_id && $normRole === RoleRegistry::ROLE_CHAIRPERSON) {
                $addRole($uid, 'Chairperson');
            } elseif (! $assignment->committee_id && $normRole === RoleRegistry::ROLE_CO_CHAIR) {
                $addRole($uid, 'Event Co-Chair');
            }
        }

        foreach ($projectModel->committees as $comm) {
            if ($comm->staffAssignment?->user) {
                $registerUser($comm->staffAssignment->user);
                $uid = (int) $comm->staffAssignment->user->id;
                $committeesByUser[$uid][$comm->id] = $comm->name;
                $addRole($uid, "Committee Chair · {$comm->name}");
            }

            foreach ($comm->coChairDesignations as $coChair) {
                if ($coChair->user) {
                    $registerUser($coChair->user);
                    $uid = (int) $coChair->user->id;
                    $committeesByUser[$uid][$comm->id] = $comm->name;
                    $addRole($uid, "Committee Co-Chair · {$comm->name}");
                }
            }

            foreach ($comm->memberAssignments as $memberAssignment) {
                if ($memberAssignment->user) {
                    $registerUser($memberAssignment->user);
                    $uid = (int) $memberAssignment->user->id;
                    $committeesByUser[$uid][$comm->id] = $comm->name;
                    $addRole($uid, "Member · {$comm->name}");
                }
            }
        }

        $committeesById = $projectModel->committees->keyBy('id');

        foreach ($projectModel->activities as $act) {
            $comm = $committeesById->get($act->committee_id) ?? $act->committee;
            $commName = $comm?->name ?? 'Committee';

            foreach ($act->tasks as $task) {
                $assigneeUsers = [];
                if ($task->assignee) {
                    $assigneeUsers[(int) $task->assignee->id] = $task->assignee;
                }
                foreach ($task->assignees as $extraAssignee) {
                    $assigneeUsers[(int) $extraAssignee->id] = $extraAssignee;
                }

                if ($assigneeUsers === []) {
                    continue;
                }

                $checklistTotal = $task->checklistItems->count();
                $checklistCompleted = $task->checklistItems->where('is_completed', true)->count();
                $taskProgress = $task->status === Task::STATUS_COMPLETED
                    ? 100
                    : ($checklistTotal > 0 ? (int) round(($checklistCompleted / $checklistTotal) * 100) : 0);

                $taskPayload = [
                    'id' => (string) $task->id,
                    'title' => $task->title,
                    'status' => $task->status,
                    'progress' => $taskProgress,
                    'priority' => $task->priority ?? 'Medium',
                    'due_date' => $task->due_date?->format('M d, Y'),
                    'due_date_raw' => $task->due_date?->format('Y-m-d'),
                    'checklist_total' => $checklistTotal,
                    'checklist_completed' => $checklistCompleted,
                    'committee_id' => (string) $act->committee_id,
                    'committee_name' => $commName,
                    'activity_id' => (string) $act->id,
                    'activity_title' => $act->title,
                    'url' => route('projects.committees.activities.show', [
                        'project' => $projectModel->id,
                        'committee' => $act->committee_id,
                        'activity' => $act->id,
                    ]),
                ];

                foreach ($assigneeUsers as $uid => $assignedUser) {
                    $registerUser($assignedUser);
                    $tasksByUser[$uid][] = $taskPayload;
                }
            }
        }

        return collect($usersById)
            ->map(function (User $memberUser, int $uid) use ($rolesByUser, $committeesByUser, $tasksByUser) {
                $assignedTasks = collect($tasksByUser[$uid] ?? [])
                    ->sortBy(fn ($t) => sprintf(
                        '%d|%s|%s',
                        Task::statusSortRank($t['status'] ?? null),
                        $t['due_date_raw'] ?? '9999-12-31',
                        $t['title'] ?? ''
                    ))
                    ->values()->all();

                $totalTasks = count($assignedTasks);
                $completedTasks = collect($assignedTasks)->where('status', Task::STATUS_COMPLETED)->count();

                return [
                    'id' => $uid,
                    'name' => $memberUser->name,
                    'email' => $memberUser->email,
                    'avatar_url' => $memberUser->avatar_url,
                    'position_title' => $memberUser->position_title,
                    'department' => $memberUser->department,
                    'roles' => $rolesByUser[$uid] ?? [],
                    'committees' => array_values($committeesByUser[$uid] ?? []),
                    'total_tasks' => $totalTasks,
                    'completed_tasks' => $completedTasks,
                    'progress' => $totalTasks > 0 ? (int) round(($completedTasks / $totalTasks) * 100) : 0,
                    'tasks' => $assignedTasks,
                ];
            })
            ->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)
            ->values()->all();
    }

    private function formatFileSize(?int $bytes): string
    {
        if ($bytes === null || $bytes <= 0) {
            return '0 B';
        }
        if ($bytes >= 1048576) {
            return number_format($bytes / 1048576, 2) . ' MB';
        }
        if ($bytes >= 1024) {
            return number_format($bytes / 1024, 2) . ' KB';
        }

        return $bytes . ' B';
    }
}

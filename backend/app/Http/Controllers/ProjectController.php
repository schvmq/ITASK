<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreProjectRequest;
use App\Http\Requests\UpdateProjectRequest;
use App\Events\MessageSent;
use App\Models\Activity;
use App\Models\Chat;
use App\Models\Message;
use App\Models\Project;
use App\Models\ProjectApprovalDocument;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;
use App\Services\Cache\TabCache;
use App\Services\ProjectProgressService;
use App\Services\ProjectTimelineService;
use App\Services\Projects\ProjectListingService;
use App\Services\SharedPropsService;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class ProjectController extends Controller
{
    public function __construct(
        protected ProjectProgressService $progressService,
        protected ProjectTimelineService $timelineService,
        protected \App\Services\Authorization\AuthorizationService $authService,
        protected ProjectListingService $listingService
    ) {}

    /**
     * Display a listing of projects.
     */
    public function index(Request $request): Response
    {
        return Inertia::render(
            'Projects/Index',
            $this->listingService->getListingData($request->user())
        );
    }

    /**
     * Join an event as a Project Member using its invitation code.
     */
    public function joinByCode(Request $request): RedirectResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401);
        }

        if ($user->isAdmin()) {
            abort(403, 'Administrators cannot join events as members.');
        }

        $validated = $request->validate([
            'join_code' => ['required', 'string', 'max:32'],
        ]);

        $normalizedCode = strtoupper(trim($validated['join_code']));

        $project = Project::query()
            ->whereRaw('UPPER(join_code) = ?', [$normalizedCode])
            ->first();

        if (! $project) {
            throw ValidationException::withMessages([
                'join_code' => 'No event found with that invitation code.',
            ]);
        }

        if ($project->status === Project::STATUS_ARCHIVED) {
            throw ValidationException::withMessages([
                'join_code' => 'This event is archived and no longer accepting new members.',
            ]);
        }

        $alreadyMember = (int) $project->created_by === (int) $user->id
            || ProjectRoleAssignment::where('project_id', $project->id)
                ->where('user_id', $user->id)
                ->exists()
            || $project->coChairDesignations()
                ->where('user_id', $user->id)
                ->exists();

        if ($alreadyMember) {
            return redirect()->route('projects.show', $project)
                ->with('status', "You are already a participant in {$project->title}.");
        }

        DB::transaction(function () use ($project, $user) {
            ProjectRoleAssignment::create([
                'project_id' => $project->id,
                'user_id' => $user->id,
                'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
                'committee_id' => null,
            ]);

            if ($project->chat) {
                $project->chat->messages()->create([
                    'sender_id' => null,
                    'type' => Message::TYPE_SYSTEM,
                    'body' => "{$user->name} joined the event via invitation code",
                ]);
            }
        });

        TabCache::forgetUserTabs($user->id, [TabCache::HOME, TabCache::EVENTS, TabCache::CALENDAR]);
        SharedPropsService::forgetWorkCountsCache($user->id);

        return redirect()->route('projects.show', $project)
            ->with('status', "Successfully joined {$project->title}!");
    }

    /**
     * Store a newly created project in storage with its required approval document.
     */
    public function store(StoreProjectRequest $request): RedirectResponse|JsonResponse
    {
        if ($request->user()->isAdmin()) {
            abort(403, 'Administrators cannot create projects. Administrator accounts are restricted to system administration.');
        }

        $file = $request->file('approval_document');
        $storedFilePath = null;
        $duplicateGuard = app(\App\Services\DuplicateGuardService::class);
        $titleInput = (string) $request->validated('title');
        $soNumberInput = $request->validated('so_number');

        try {
            $project = DB::transaction(function () use ($request, $file, &$storedFilePath, $duplicateGuard, $titleInput, $soNumberInput) {
                $duplicateGuard->assertUniqueEvent($titleInput, $soNumberInput);

                $project = Project::create([
                    'title' => $titleInput,
                    'so_number' => $soNumberInput,
                    'description' => $request->validated('description'),
                    'start_date' => $request->validated('start_date'),
                    'end_date' => $request->validated('end_date'),
                    'status' => Project::STATUS_PLANNING,
                    'created_by' => $request->user()->id,
                ]);

                ProjectRoleAssignment::create([
                    'project_id' => $project->id,
                    'user_id' => $request->user()->id,
                    'role' => \App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON,
                    'committee_id' => null,
                ]);

                // Create exactly one group chat in the same database transaction
                $chat = Chat::create([
                    'project_id' => $project->id,
                ]);

                // Post initial system message
                $chat->messages()->create([
                    'sender_id' => null,
                    'type' => Message::TYPE_SYSTEM,
                    'body' => 'Group chat created. Everyone in this event can message here.',
                ]);

                // Assign initial project members if provided
                $memberIds = $request->validated('member_ids') ?? [];
                $memberRoles = $request->validated('member_roles') ?? [];

                $uniqueMemberIds = array_values(array_unique(array_filter(
                    $memberIds,
                    fn ($id) => (int) $id !== (int) $request->user()->id
                )));

                if (! empty($uniqueMemberIds)) {
                    $selectedUsers = User::whereIn('id', $uniqueMemberIds)
                        ->where('is_admin', false)
                        ->get(['id', 'name', 'email']);

                    foreach ($selectedUsers as $memberUser) {
                        $rawRole = $memberRoles[$memberUser->id] ?? \App\Services\Authorization\RoleRegistry::ROLE_MEMBER;
                        $role = \App\Services\Authorization\RoleRegistry::normalizeRole($rawRole) ?? \App\Services\Authorization\RoleRegistry::ROLE_MEMBER;
                        if (! in_array($role, [\App\Services\Authorization\RoleRegistry::ROLE_MEMBER, \App\Services\Authorization\RoleRegistry::ROLE_COMMITTEE_CHAIR], true)) {
                            $role = \App\Services\Authorization\RoleRegistry::ROLE_MEMBER;
                        }

                        ProjectRoleAssignment::create([
                            'project_id' => $project->id,
                            'user_id' => $memberUser->id,
                            'role' => $role,
                            'committee_id' => null,
                        ]);

                        // Post join system message to chat
                        $chat->messages()->create([
                            'sender_id' => null,
                            'type' => Message::TYPE_SYSTEM,
                            'body' => "{$memberUser->name} joined the event",
                        ]);
                    }
                }

                // Store optional approval document on the PRIVATE 'local' disk under project_approvals/{project_id}
                if ($file) {
                    $directory = "project_approvals/{$project->id}";
                    $storedFilePath = $file->store($directory, 'local');

                    ProjectApprovalDocument::create([
                        'project_id' => $project->id,
                        'uploaded_by' => $request->user()->id,
                        'original_name' => $file->getClientOriginalName(),
                        'file_path' => $storedFilePath,
                        'file_size' => $file->getSize(),
                        'mime_type' => $file->getClientMimeType() ?: ($file->getMimeType() ?: 'application/octet-stream'),
                    ]);
                }

                return $project;
            });

            TabCache::forgetUserTabs($request->user()->id, [TabCache::HOME, TabCache::EVENTS, TabCache::CALENDAR]);
            SharedPropsService::forgetWorkCountsCache($request->user()->id);
        } catch (\App\Exceptions\DuplicateEntityException $e) {
            if ($storedFilePath && Storage::disk('local')->exists($storedFilePath)) {
                Storage::disk('local')->delete($storedFilePath);
            }

            if ($request->wantsJson()) {
                return response()->json([
                    'message' => $e->getMessage(),
                    'errors' => [$e->field => [$e->getMessage()]],
                    'existing_project' => $e->conflict,
                ], 422);
            }

            return back()
                ->withInput()
                ->withErrors([$e->field => $e->getMessage()])
                ->with('duplicate_conflict', $e->conflict);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($storedFilePath && Storage::disk('local')->exists($storedFilePath)) {
                Storage::disk('local')->delete($storedFilePath);
            }

            if ($dup = $duplicateGuard->convertUniqueViolation($e, $titleInput, $soNumberInput)) {
                if ($request->wantsJson()) {
                    return response()->json([
                        'message' => $dup->getMessage(),
                        'errors' => [$dup->field => [$dup->getMessage()]],
                        'existing_project' => $dup->conflict,
                    ], 422);
                }

                return back()
                    ->withInput()
                    ->withErrors([$dup->field => $dup->getMessage()])
                    ->with('duplicate_conflict', $dup->conflict);
            }

            throw $e;
        } catch (Throwable $e) {
            // Clean up stored file if database transaction fails after file storage
            if ($storedFilePath && Storage::disk('local')->exists($storedFilePath)) {
                Storage::disk('local')->delete($storedFilePath);
            }

            throw $e;
        }

        return redirect()->route('projects.show', $project)->with('status', 'Project created successfully.');
    }

    /**
     * Display the specified project.
     */
    public function show(string $project, ?string $initialTab = null): Response
    {
        $projectModel = is_numeric($project)
            ? Project::with([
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
            ])->findOrFail($project)
            : null;

        // Enforce project-scoped view authorization for database projects
        if ($projectModel) {
            Gate::authorize('view', $projectModel);

            // Tie parent-child relationships in memory to prevent N+1 backwards queries
            $committeesById = $projectModel->committees->keyBy('id');
            foreach ($projectModel->committees as $comm) {
                $comm->setRelation('project', $projectModel);
                $commActs = $projectModel->activities->where('committee_id', $comm->id)->values();
                $comm->setRelation('activities', $commActs);
            }

            foreach ($projectModel->activities as $act) {
                $comm = $committeesById->get($act->committee_id);
                if ($comm) {
                    $act->setRelation('committee', $comm);
                }
                $act->setRelation('project', $projectModel);

                foreach ($act->tasks as $task) {
                    $task->setRelation('activity', $act);
                }
            }
        }

        $user = Auth::user();
        $userAssignment = ($user && $projectModel)
            ? $projectModel->roleAssignments
                ->where('user_id', $user->id)
                ->first()
            : null;

        $eventCoChairUserIds = $projectModel ? $projectModel->eventCoChairDesignations->pluck('user_id')->all() : [];
        $isEventCoChair = ($user && in_array($user->id, $eventCoChairUserIds, true));
        $isLeader = ($user && $projectModel && $this->authService->isProjectLeader($user, $projectModel));
        $hasEventWideVisibility = $isLeader || $isEventCoChair;

        $userRole = $isLeader
            ? \App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON
            : ($isEventCoChair
                ? \App\Services\Authorization\RoleRegistry::ROLE_CO_CHAIR
                : ($userAssignment
                    ? (\App\Services\Authorization\RoleRegistry::normalizeRole($userAssignment->role) ?? $userAssignment->role)
                    : null));

        $userCommittee = ($userAssignment && $userAssignment->committee_id)
            ? [
                'id' => (string) $userAssignment->committee_id,
                'name' => $projectModel->committees->firstWhere('id', $userAssignment->committee_id)?->name ?? '',
            ]
            : null;

        // Committee IDs where user is Committee Chair or Committee Co-Chair
        $managedCommitteeIds = ($user && $projectModel)
            ? $projectModel->committees->filter(function ($c) use ($user) {
                return $this->authService->isStaffInCommittee($user, $c) || $this->authService->isCommitteeCoChair($user, $c);
            })->pluck('id')->all()
            : [];

        // Committee IDs where user is Member
        $memberCommitteeIds = ($user && $projectModel)
            ? $projectModel->committees->filter(function ($c) use ($user) {
                return $this->authService->isMemberInCommittee($user, $c);
            })->pluck('id')->all()
            : [];

        $projectProgress = $projectModel ? $this->progressService->calculateProjectProgress($projectModel) : null;

        $currentTab = $initialTab ?? request('tab');
        if ($currentTab === 'tasks' || $currentTab === 'deliverables') {
            $currentTab = 'committees';
        } elseif ($currentTab === 'timeline') {
            $currentTab = 'gantt';
        }

        // Defer expensive Gantt timeline data when user is not viewing the Gantt tab
        $timelineData = ($projectModel && $user)
            ? (($currentTab === 'gantt')
                ? $this->timelineService->getTimelineData($projectModel, $user)
                : Inertia::defer(fn () => $this->timelineService->getTimelineData($projectModel, $user)))
            : null;

        $calendarEvents = ($projectModel && $user)
            ? app(\App\Services\Calendar\CalendarEventService::class)
                ->getDeadlineEventsForUser($user)
                ->filter(function ($ev) use ($projectModel) {
                    if ($ev['id'] === "project-end-{$projectModel->id}") {
                        return true;
                    }
                    return (string) ($ev['project']['id'] ?? '') === (string) $projectModel->id;
                })
                ->values()
                ->all()
            : [];

        $eventCoChairs = $projectModel ? $projectModel->eventCoChairDesignations->map(fn ($d) => [
            'id' => $d->user->id,
            'name' => $d->user->name,
            'email' => $d->user->email,
            'designated_at' => $d->created_at?->format('M d, Y'),
        ])->values()->all() : [];

        $viewableCommitteeIds = $projectModel
            ? $projectModel->committees
                ->filter(fn ($c) => $user && $this->authService->canViewCommittee($user, $c))
                ->pluck('id')
                ->all()
            : [];

        $projectData = $projectModel ? [
            'id' => (string) $projectModel->id,
            'title' => $projectModel->title,
            'so_number' => $projectModel->so_number,
            'description' => $projectModel->description,
            'status' => $projectModel->status,
            'progress' => $projectProgress ? $projectProgress['progress'] : 0,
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
                'update'          => $user ? $this->authService->canUpdateProject($user, $projectModel) : false,
                'archive'         => $user ? $this->authService->canArchiveProject($user, $projectModel) : false,
                'delete'          => $user ? $this->authService->isProjectLeader($user, $projectModel) : false,
                'uploadDocument'  => $user ? $this->authService->canUpdateProject($user, $projectModel) : false,
                'createCommittee' => $user ? $this->authService->canCreateCommittee($user, $projectModel) : false,
                'createTask'      => false,
                'createActivity'  => false,
                'designateCoChair'=> $user ? $this->authService->canDesignateEventCoChair($user, $projectModel) : false,
                'viewMembers'     => $hasEventWideVisibility,
                'viewGantt'       => $hasEventWideVisibility || ! empty($managedCommitteeIds),
            ],
            'committeesForDeliverable' => ($user && $projectModel)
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
                        $myRole = \App\Services\Authorization\RoleRegistry::ROLE_COMMITTEE_CHAIR;
                    } elseif ($this->authService->isCommitteeCoChair($user, $committee)) {
                        $myRole = \App\Services\Authorization\RoleRegistry::ROLE_CO_CHAIR;
                    } elseif ($this->authService->isMemberInCommittee($user, $committee)) {
                        $myRole = \App\Services\Authorization\RoleRegistry::ROLE_MEMBER;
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
                    'leadName' => $canView
                        ? ($committee->staffAssignment?->user?->name ?? 'Unassigned')
                        : null,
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
                        ->map(function ($task) use ($act, $user) {
                            $isAssignedToMe = $user && $this->authService->isUserAssignedToTask($user, $task);

                            return [
                                'id' => (string) $task->id,
                                'title' => $task->title,
                                'description' => $task->description,
                                'status' => $task->status,
                                'priority' => $task->priority ?? 'Medium',
                                'requires_review' => (bool) $task->requires_review,
                                'due_date' => $task->due_date?->format('M d, Y'),
                                'due_date_raw' => $task->due_date?->format('Y-m-d'),
                                'is_assigned_to_me' => $isAssignedToMe,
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
                                'evidences' => $task->evidences->map(function ($ev) use ($user, $task) {
                                    return [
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
                                            'project' => $task->activity->project_id,
                                            'committee' => $task->activity->committee_id,
                                            'activity' => $task->activity->id,
                                            'task' => $task->id,
                                            'evidence' => $ev->id,
                                        ]),
                                        'can' => [
                                            'delete' => $user ? $this->authService->canDeleteEvidence($user, $task, $ev) : false,
                                            'toggleShare' => $user ? $this->authService->canToggleEventWideFileSharing($user, $ev) : false,
                                        ],
                                    ];
                                })->values()->all(),
                                'can' => $user ? $this->authService->getTaskCapabilities($user, $task) : [
                                    'update' => false,
                                    'updateStatus' => false,
                                    'manageConfig' => false,
                                    'editDetails' => false,
                                    'assign' => false,
                                    'assistAssignment' => false,
                                    'delete' => false,
                                    'manageChecklist' => false,
                                    'uploadEvidence' => false,
                                    'submit' => false,
                                    'submitReview' => false,
                                    'review' => false,
                                    'resubmit' => false,
                                ],
                            ];
                        });
                })->values()->all(),
            'projectStaff' => $projectModel->roleAssignments
                ->filter(fn ($a) => \App\Services\Authorization\RoleRegistry::normalizeRole($a->role) === \App\Services\Authorization\RoleRegistry::ROLE_COMMITTEE_CHAIR)
                ->filter(fn ($a) => $hasEventWideVisibility || ! $a->committee_id || in_array($a->committee_id, $viewableCommitteeIds, true))
                ->map(fn ($assignment) => [
                    'id' => $assignment->user->id,
                    'name' => $assignment->user->name,
                    'email' => $assignment->user->email,
                    'committee_id' => $assignment->committee_id ? (string) $assignment->committee_id : null,
                    'is_co_chair' => in_array($assignment->user->id, $eventCoChairUserIds, true),
                ])->values()->all(),
            'projectMembers' => $projectModel->roleAssignments
                ->filter(fn ($a) => \App\Services\Authorization\RoleRegistry::normalizeRole($a->role) === \App\Services\Authorization\RoleRegistry::ROLE_MEMBER)
                ->filter(fn ($a) => $hasEventWideVisibility || ! $a->committee_id || in_array($a->committee_id, $viewableCommitteeIds, true))
                ->map(fn ($assignment) => [
                    'id' => $assignment->user->id,
                    'name' => $assignment->user->name,
                    'email' => $assignment->user->email,
                    'committee_id' => $assignment->committee_id ? (string) $assignment->committee_id : null,
                    'is_co_chair' => in_array($assignment->user->id, $eventCoChairUserIds, true),
                ])->values()->all(),
            'memberOverview' => ($user && $hasEventWideVisibility)
                ? $this->buildMemberOverview($projectModel)
                : [],
            'eligibleCoChairs' => ($user && $isLeader)
                ? $projectModel->roleAssignments
                    ->filter(fn ($a) => \App\Services\Authorization\RoleRegistry::normalizeRole($a->role) !== \App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON)
                    ->filter(fn ($a) => (int) $a->user_id !== (int) $projectModel->created_by && ! in_array($a->user_id, $eventCoChairUserIds, true))
                    ->unique('user_id')
                    ->map(fn ($a) => [
                        'id' => $a->user->id,
                        'name' => $a->user->name,
                        'email' => $a->user->email,
                        'role' => \App\Services\Authorization\RoleRegistry::normalizeRole($a->role) ?? $a->role,
                    ])->values()->all()
                : [],
            'availablePersonnel' => ($user && $isLeader)
                ? User::whereNotNull('email_verified_at')
                    ->where('is_admin', false)
                    ->whereNotIn('id', $projectModel->roleAssignments->pluck('user_id'))
                    ->select(['id', 'name', 'email'])
                    ->limit(50)
                    ->get()
                    ->map(fn ($u) => [
                        'id' => $u->id,
                        'name' => $u->name,
                        'email' => $u->email,
                    ])->values()->all()
                : [],
            'documents' => $projectModel->approvalDocuments->map(function (ProjectApprovalDocument $doc) use ($projectModel) {
                return [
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
                ];
            })->values()->all(),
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
                ->values()
                ->all(),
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
            'transferCandidates' => ($user && $isLeader)
                ? User::whereNotNull('email_verified_at')
                    ->where('is_admin', false)
                    ->where('id', '!=', $projectModel->created_by)
                    ->select(['id', 'name', 'email'])
                    ->orderBy('name')
                    ->get()
                    ->map(fn ($u) => [
                        'id' => $u->id,
                        'name' => $u->name,
                        'email' => $u->email,
                    ])->values()->all()
                : [],
        ] : null;

        return Inertia::render('Projects/Show', [
            'projectId' => $project,
            'project' => $projectData,
            'timeline' => $timelineData,
            'calendarEvents' => $calendarEvents,
            'initialTab' => $currentTab,
            'skillCatalog' => app(\App\Services\Skills\SkillProfileService::class)->getCatalogForPicker(),
        ]);
    }

    /**
     * Update the specified project in storage.
     */
    public function update(UpdateProjectRequest $request, Project $project): RedirectResponse
    {
        Gate::authorize('update', $project);

        $oldTitle = $project->title;

        $project->update($request->safe()->only([
            'title',
            'description',
            'start_date',
            'end_date',
            'status',
        ]));

        if ($oldTitle !== $project->title && $project->chat) {
            $msg = $project->chat->messages()->create([
                'sender_id' => null,
                'type' => Message::TYPE_SYSTEM,
                'body' => "Project renamed to \"{$project->title}\".",
            ]);
            try {
                broadcast(new MessageSent($msg))->toOthers();
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return redirect()->route('projects.show', $project)->with('status', 'Project updated successfully.');
    }

    /**
     * Archive the specified project.
     */
    public function archive(Project $project): RedirectResponse
    {
        Gate::authorize('archive', $project);

        $project->update([
            'status' => Project::STATUS_ARCHIVED,
        ]);

        if ($project->chat) {
            $project->chat->update(['archived_at' => now()]);
            $msg = $project->chat->messages()->create([
                'sender_id' => null,
                'type' => Message::TYPE_SYSTEM,
                'body' => 'This project is archived. Messages are read-only.',
            ]);
            try {
                broadcast(new MessageSent($msg))->toOthers();
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return redirect()->route('projects.show', $project)->with('status', 'Project archived successfully.');
    }

    /**
     * Unarchive the specified project.
     */
    public function unarchive(Project $project): RedirectResponse
    {
        Gate::authorize('archive', $project);

        $project->update([
            'status' => Project::STATUS_ACTIVE,
        ]);

        if ($project->chat) {
            $project->chat->update(['archived_at' => null]);
            $msg = $project->chat->messages()->create([
                'sender_id' => null,
                'type' => Message::TYPE_SYSTEM,
                'body' => 'Project restored from archive.',
            ]);
            try {
                broadcast(new MessageSent($msg))->toOthers();
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return redirect()->route('projects.show', $project)->with('status', 'Project unarchived successfully.');
    }

    /**
     * Soft delete project with 30-day retention period.
     * Owner only. Requires typing the event code (or legacy confirmation_name) to confirm.
     */
    public function destroy(Request $request, Project $project): RedirectResponse
    {
        $user = $request->user();

        if ((int) $project->created_by !== (int) $user->id) {
            abort(403, 'Only the project owner can delete this project.');
        }

        $confirmationCode = trim((string) $request->input('confirmation_code', ''));
        $confirmationName = trim((string) $request->input('confirmation_name', ''));

        if ($confirmationCode !== '') {
            if (strtoupper($confirmationCode) !== strtoupper(trim((string) $project->join_code))) {
                return back()->withErrors([
                    'confirmation_code' => 'The event code does not match. Please type the exact event code to confirm deletion.',
                ]);
            }
        } elseif ($confirmationName !== '') {
            if ($confirmationName !== trim($project->title)) {
                return back()->withErrors([
                    'confirmation_name' => 'Please type the exact project title to confirm deletion.',
                ]);
            }
        } else {
            return back()->withErrors([
                'confirmation_code' => 'Please type the event code to confirm deletion.',
            ]);
        }

        DB::transaction(function () use ($project) {
            if ($project->chat) {
                $project->chat->delete();
            }

            $project->delete();
        });

        $this->invalidateProjectParticipantCaches($project, $user->id);

        return redirect()->route('projects.index')->with(
            'status',
            "Event \"{$project->title}\" deleted. It will be retained for 30 days and can be restored during that time."
        );
    }

    /**
     * Invalidate tab & shared caches for all participants of the given project.
     */
    private function invalidateProjectParticipantCaches(Project $project, int|string|null $actorId = null): void
    {
        $affectedUserIds = collect([$actorId, $project->created_by])
            ->merge($project->roleAssignments()->pluck('user_id'))
            ->merge($project->coChairDesignations()->pluck('user_id'))
            ->filter()
            ->unique()
            ->values();

        foreach ($affectedUserIds as $uid) {
            TabCache::forgetUserTabs($uid, [
                TabCache::HOME,
                TabCache::MY_TASKS,
                TabCache::EVENTS,
                TabCache::CALENDAR,
                TabCache::TIMELINE,
                TabCache::MESSAGES,
            ]);
            SharedPropsService::forgetAllForUser($uid);
        }
    }

    /**
     * Restore a soft-deleted project within retention period.
     */
    public function restore(Request $request, int $projectId): RedirectResponse
    {
        $user = $request->user();

        $project = Project::withTrashed()->find($projectId);

        if (! $project) {
            return back()->withErrors(['error' => 'This project was permanently deleted.']);
        }

        if (! $project->trashed()) {
            return redirect()->route('projects.show', $project);
        }

        if ((int) $project->created_by !== (int) $user->id) {
            abort(403, 'Only the project owner can restore this project.');
        }

        // Handle possible name collision on restore
        $collision = Project::where('created_by', $user->id)
            ->where('title', $project->title)
            ->exists();

        if ($collision) {
            $project->title = $project->title . ' (restored)';
        }

        DB::transaction(function () use ($project) {
            $project->restore();

            $chat = Chat::withTrashed()->where('project_id', $project->id)->first();
            if ($chat) {
                $chat->restore();
                $msg = $chat->messages()->create([
                    'sender_id' => null,
                    'type' => Message::TYPE_SYSTEM,
                    'body' => 'Project restored',
                ]);
                try {
                    broadcast(new MessageSent($msg))->toOthers();
                } catch (\Throwable $e) {
                    report($e);
                }
            }
        });

        $this->invalidateProjectParticipantCaches($project, $user->id);

        return redirect()->route('projects.show', $project)->with('status', 'Project restored successfully.');
    }

    /**
     * Upload an additional approval/supporting document to an existing project.
     * Only the Project Leader is authorized to do this.
     */
    public function uploadDocument(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('uploadDocument', $project);

        $request->validate([
            'approval_document' => [
                'required',
                'file',
                'mimes:pdf,doc,docx,jpg,jpeg,png',
                'max:10240', // 10 MB maximum
            ],
        ], [
            'approval_document.required' => 'Please select an approval document to upload.',
            'approval_document.file'     => 'The uploaded item must be a valid file.',
            'approval_document.mimes'    => 'The document must be a file of type: PDF, DOC, DOCX, JPG, JPEG, or PNG.',
            'approval_document.max'      => 'The document must not exceed 10 MB in size.',
        ]);

        $file = $request->file('approval_document');
        $storedFilePath = null;

        try {
            DB::transaction(function () use ($project, $request, $file, &$storedFilePath) {
                $directory = "project_approvals/{$project->id}";
                $storedFilePath = $file->store($directory, 'local');

                ProjectApprovalDocument::create([
                    'project_id'    => $project->id,
                    'uploaded_by'   => $request->user()->id,
                    'original_name' => $file->getClientOriginalName(),
                    'file_path'     => $storedFilePath,
                    'file_size'     => $file->getSize(),
                    'mime_type'     => $file->getClientMimeType() ?: ($file->getMimeType() ?: 'application/octet-stream'),
                ]);
            });
        } catch (Throwable $e) {
            if ($storedFilePath && Storage::disk('local')->exists($storedFilePath)) {
                Storage::disk('local')->delete($storedFilePath);
            }

            throw $e;
        }

        return redirect()->route('projects.show', $project)
            ->with('status', 'Document uploaded successfully.');
    }

    /**
     * Download or view the specified project approval document securely.
     */
    public function downloadApprovalDocument(Request $request, Project $project, ProjectApprovalDocument $document): \Symfony\Component\HttpFoundation\Response
    {
        // 1. Authorize user against the project (Leader, Staff, Member allowed; unassigned rejected with 403)
        Gate::authorize('downloadDocument', $project);

        // 2. Prevent cross-project document access: verify document belongs to requested project
        if ((int) $document->project_id !== (int) $project->id) {
            abort(404, 'Document not found for this project.');
        }

        // 3. Verify file exists on private local storage
        if (! Storage::disk('local')->exists($document->file_path)) {
            abort(404, 'File not found on storage.');
        }

        // 4. Return inline stream or download response
        if ($request->boolean('inline') || $request->query('disposition') === 'inline') {
            return Storage::disk('local')->response($document->file_path, $document->original_name, [
                'Content-Disposition' => 'inline; filename="' . addslashes($document->original_name) . '"',
            ]);
        }

        return Storage::disk('local')->download($document->file_path, $document->original_name);
    }

    /**
     * Format byte count into human-readable size string.
     */
    protected function formatFileSize(?int $bytes): string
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

    /**
     * Build Chairperson-level member overview with all assigned tasks and completion metrics across the event.
     */
    protected function buildMemberOverview(Project $projectModel): array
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
            $normRole = \App\Services\Authorization\RoleRegistry::normalizeRole($assignment->role) ?? $assignment->role;
            if (! $assignment->committee_id && $normRole === \App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON) {
                $addRole($uid, 'Chairperson');
            } elseif (! $assignment->committee_id && $normRole === \App\Services\Authorization\RoleRegistry::ROLE_CO_CHAIR) {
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
                $isDone = $task->status === Task::STATUS_COMPLETED;
                $taskProgress = $isDone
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
                    ->values()
                    ->all();

                $totalTasks = count($assignedTasks);
                $completedTasks = collect($assignedTasks)->where('status', Task::STATUS_COMPLETED)->count();
                $progress = $totalTasks > 0 ? (int) round(($completedTasks / $totalTasks) * 100) : 0;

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
                    'progress' => $progress,
                    'tasks' => $assignedTasks,
                ];
            })
            ->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)
            ->values()
            ->all();
    }
}

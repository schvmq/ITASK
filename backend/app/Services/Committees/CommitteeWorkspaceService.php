<?php

namespace App\Services\Committees;

use App\Models\Activity;
use App\Models\Chat;
use App\Models\CoChairDesignation;
use App\Models\Committee;
use App\Models\Message;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Services\Authorization\AuthorizationService;
use App\Services\Authorization\RoleRegistry;
use App\Services\Cache\TabCache;
use App\Services\Chat\ChatAuthorizationService;
use App\Services\Chat\ChatProvisioningService;
use App\Services\ProjectProgressService;
use App\Services\ProjectTimelineService;
use App\Services\Skills\SkillProfileService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;

class CommitteeWorkspaceService
{
    public function __construct(
        protected ProjectProgressService $progressService,
        protected ProjectTimelineService $timelineService,
        protected AuthorizationService $authService,
        protected ChatAuthorizationService $chatAuth,
        protected ChatProvisioningService $chatProvisioning,
        protected SkillProfileService $skillProfileService
    ) {}

    /**
     * Build the Inertia props payload for Committees/Show with single-committee timeline scoping,
     * tied inverse relations, and deferred secondary tab props.
     *
     * @return array<string, mixed>
     */
    public function buildShowProps(Project $project, Committee $committee, ?User $user, string $requestedTab = 'tasks'): array
    {
        $allowedTabs = ['tasks', 'deliverables', 'gantt', 'calendar', 'files', 'chat', 'members'];
        $initialTab = in_array($requestedTab, $allowedTabs, true) ? $requestedTab : 'tasks';

        $project->loadMissing(['roleAssignments', 'eventCoChairDesignations']);
        $committee->setRelation('project', $project);

        $partialProps = $this->requestedPartialProps('Committees/Show');

        $needsCore = $partialProps === null
            || count(array_intersect($partialProps, ['committee', 'committeeRole', 'tasks', 'eligibleAssignees', 'committeeFiles', 'committeeChat', 'project', 'calendarEvents'])) > 0;
        $needsTimeline = $partialProps === null ? ($initialTab === 'gantt') : in_array('timeline', $partialProps, true);
        $needsCalendar = $partialProps === null ? ($initialTab === 'calendar') : in_array('calendarEvents', $partialProps, true);
        $needsFiles = $partialProps === null ? ($initialTab === 'files') : in_array('committeeFiles', $partialProps, true);

        $committee->loadMissing(['roleAssignments', 'coChairDesignations']);

        $canManage = $user ? Gate::forUser($user)->allows('manageMembers', $committee) : false;
        $eventCoChairUserIds = $project->eventCoChairDesignations->pluck('user_id')->all();

        $needsAvailableMembers = $partialProps === null || in_array('availableMembers', $partialProps, true);
        $needsAvailableStaff = $partialProps === null || in_array('availableStaff', $partialProps, true);

        $isExplicitMembersRefresh = $partialProps !== null && in_array('availableMembers', $partialProps, true);
        $availableMembers = ($canManage && $needsAvailableMembers)
            ? ($isExplicitMembersRefresh || ! $user
                ? $this->buildAvailableMembersPayload($project, $committee, $user, $eventCoChairUserIds)
                : TabCache::rememberUser(
                    TabCache::COMMITTEE_DETAIL,
                    $user->id,
                    TabCache::DEFAULT_TTL_SECONDS,
                    fn () => $this->buildAvailableMembersPayload($project, $committee, $user, $eventCoChairUserIds),
                    "project:{$project->id}:committee:{$committee->id}:avail_members"
                ))
            : [];

        $isExplicitStaffRefresh = $partialProps !== null && in_array('availableStaff', $partialProps, true);
        $availableStaff = ($canManage && $needsAvailableStaff)
            ? ($isExplicitStaffRefresh || ! $user
                ? $this->buildAvailableStaffPayload($project, $eventCoChairUserIds)
                : TabCache::rememberUser(
                    TabCache::COMMITTEE_DETAIL,
                    $user->id,
                    TabCache::DEFAULT_TTL_SECONDS,
                    fn () => $this->buildAvailableStaffPayload($project, $eventCoChairUserIds),
                    "project:{$project->id}:committee:{$committee->id}:avail_staff"
                ))
            : [];

        $ensureCommitteeTreeLoaded = function () use ($project, $committee): void {
            $committee->loadMissing([
                'roleAssignments',
                'staffAssignment.user',
                'memberAssignments.user',
                'coChairDesignations.user',
                'activities.tasks.assignee',
                'activities.tasks.assignees:id,name,email',
                'activities.tasks.checklistItems',
                'activities.tasks.evidences.uploader:id,name',
                'activities.tasks.evidences.sharedBy:id,name',
                'activities.skillRequirements',
                'activities.creator',
            ]);
            $this->tieInverseRelations($project, $committee);
        };

        // Fast path for deferred-only partial reloads (e.g., timeline/calendarEvents/committeeFiles)
        if ($partialProps !== null && ! count(array_intersect($partialProps, ['committee', 'tasks', 'committeeRole', 'eligibleAssignees', 'committeeChat', 'project']))) {
            $calendarEventsResult = [];
            if ($user && $needsCalendar) {
                $calendarEventsResult = TabCache::rememberUser(
                    TabCache::COMMITTEE_DETAIL,
                    $user->id,
                    TabCache::DEFAULT_TTL_SECONDS,
                    function () use ($project, $committee, $user, $ensureCommitteeTreeLoaded) {
                        $ensureCommitteeTreeLoaded();

                        return $this->buildCommitteeCalendarEvents($project, $committee, $user);
                    },
                    "project:{$project->id}:committee:{$committee->id}:calendar"
                );
            }

            $filesResult = [];
            if ($needsFiles) {
                $filesResult = $user
                    ? TabCache::rememberUser(
                        TabCache::COMMITTEE_DETAIL,
                        $user->id,
                        TabCache::DEFAULT_TTL_SECONDS,
                        function () use ($project, $committee, $user, $ensureCommitteeTreeLoaded) {
                            $ensureCommitteeTreeLoaded();

                            return $this->buildCommitteeFiles($project, $committee, $user);
                        },
                        "project:{$project->id}:committee:{$committee->id}:files"
                    )
                    : (function () use ($project, $committee, $user, $ensureCommitteeTreeLoaded) {
                        $ensureCommitteeTreeLoaded();

                        return $this->buildCommitteeFiles($project, $committee, $user);
                    })();
            }

            return [
                'project' => ['id' => (string) $project->id, 'title' => $project->title, 'status' => $project->status, 'role' => null],
                'committee' => null,
                'committeeRole' => null,
                'tasks' => [],
                'eligibleAssignees' => [],
                'timeline' => ($user && $needsTimeline) ? $this->safeCommitteeTimeline($project, $committee, $user) : null,
                'calendarEvents' => $calendarEventsResult,
                'committeeFiles' => $filesResult,
                'committeeChat' => null,
                'initialTab' => $initialTab,
                'availableMembers' => $availableMembers,
                'availableStaff' => $availableStaff,
                'skillCatalog' => in_array('skillCatalog', $partialProps, true) ? $this->cachedSkillCatalog() : [],
            ];
        }

        $coreBundle = $user
            ? TabCache::rememberUser(
                TabCache::COMMITTEE_DETAIL,
                $user->id,
                TabCache::DEFAULT_TTL_SECONDS,
                function () use ($project, $committee, $user, $ensureCommitteeTreeLoaded) {
                    $ensureCommitteeTreeLoaded();

                    return $this->assembleCoreBundle($project, $committee, $user);
                },
                "project:{$project->id}:committee:{$committee->id}"
            )
            : (function () use ($project, $committee, $user, $ensureCommitteeTreeLoaded) {
                $ensureCommitteeTreeLoaded();

                return $this->assembleCoreBundle($project, $committee, $user);
            })();

        $timelineProp = $user
            ? ($initialTab === 'gantt'
                ? $this->safeCommitteeTimeline($project, $committee, $user)
                : Inertia::defer(fn () => $this->safeCommitteeTimeline($project, $committee, $user)))
            : null;

        $loadCommitteeCalendar = fn () => TabCache::rememberUser(
            TabCache::COMMITTEE_DETAIL,
            $user->id,
            TabCache::DEFAULT_TTL_SECONDS,
            function () use ($project, $committee, $user, $ensureCommitteeTreeLoaded) {
                $ensureCommitteeTreeLoaded();

                return $this->buildCommitteeCalendarEvents($project, $committee, $user);
            },
            "project:{$project->id}:committee:{$committee->id}:calendar"
        );

        $calendarProp = $user
            ? ($initialTab === 'calendar'
                ? $loadCommitteeCalendar()
                : Inertia::defer($loadCommitteeCalendar))
            : [];

        $filesProp = $coreBundle['files'];

        return [
            'project' => $coreBundle['project'],
            'committee' => $coreBundle['committee'],
            'committeeRole' => $coreBundle['committeeRole'],
            'tasks' => $coreBundle['tasks'],
            'eligibleAssignees' => $coreBundle['eligibleAssignees'],
            'timeline' => $timelineProp,
            'calendarEvents' => $calendarProp,
            'committeeFiles' => $filesProp,
            'committeeChat' => $coreBundle['committeeChat'],
            'initialTab' => $initialTab,
            'availableMembers' => $availableMembers,
            'availableStaff' => $availableStaff,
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

    /**
     * @return array<string, mixed>
     */
    private function assembleCoreBundle(Project $project, Committee $committee, ?User $user): array
    {
        $canManage = $user ? Gate::forUser($user)->allows('manageMembers', $committee) : false;

        $committeeProgress = $this->progressService->calculateCommitteeProgress($committee);
        $allCommitteeTasks = $committee->activities->flatMap(fn ($act) => $act->tasks);

        $headData = $this->buildHeadData($committee, $allCommitteeTasks);
        $committeeCoChairs = $committee->coChairDesignations->map(fn ($d) => [
            'id' => $d->user->id,
            'name' => $d->user->name,
            'email' => $d->user->email,
            'designated_at' => $d->created_at?->format('M d, Y'),
        ]);
        $committeeCoChairUserIds = $committee->coChairDesignations->pluck('user_id')->all();
        $membersData = $this->buildMembersData($committee, $allCommitteeTasks, $committeeCoChairUserIds);

        $canDesignateCoChair = $user ? Gate::forUser($user)->allows('designateCoChair', $committee) : false;

        $hasCommitteeWideVisibility = $user && (
            $this->authService->isProjectLeader($user, $project)
            || $this->authService->isEventCoChair($user, $project)
            || $this->authService->isStaffInCommittee($user, $committee)
            || $this->authService->isCommitteeCoChair($user, $committee)
        );

        $scopedActivities = $hasCommitteeWideVisibility
            ? $committee->activities
            : $committee->activities
                ->filter(fn ($act) => $user && $act->tasks->contains(fn ($t) => $this->authService->canViewTask($user, $t)))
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
                'remindIncompleteTasks' => $user && ! $this->authService->isAdmin($user) && ($this->authService->isStaffInCommittee($user, $committee) || $this->authService->isCommitteeCoChair($user, $committee)),
            ],
            'activities' => $scopedActivities->map(function ($act) use ($user, $hasCommitteeWideVisibility) {
                $scopedTasks = $hasCommitteeWideVisibility
                    ? $act->tasks
                    : $act->tasks->filter(fn ($t) => $user && $this->authService->canViewTask($user, $t))->values();

                $assigneeNames = $scopedTasks
                    ->filter(fn ($t) => $user && $this->authService->canViewTask($user, $t))
                    ->flatMap(function ($t) {
                        if ($t->assignees->isNotEmpty()) {
                            return $t->assignees->pluck('name');
                        }

                        return $t->assignee ? [$t->assignee->name] : [];
                    })
                    ->filter()->unique()->values()->all();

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
                    'can' => [
                        'sendReminder' => $user ? Gate::forUser($user)->allows('sendReminder', $act) : false,
                    ],
                ];
            })->values()->all(),
        ];

        $committeeRole = RoleRegistry::ROLE_MEMBER;
        if ($user) {
            if ($this->authService->isProjectLeader($user, $project)) {
                $committeeRole = RoleRegistry::ROLE_CHAIRPERSON;
            } elseif ($this->authService->isStaffInCommittee($user, $committee)) {
                $committeeRole = RoleRegistry::ROLE_COMMITTEE_CHAIR;
            } elseif ($this->authService->isCommitteeCoChair($user, $committee) || $this->authService->isEventCoChair($user, $project)) {
                $committeeRole = RoleRegistry::ROLE_CO_CHAIR;
            }
        }

        ['tasks' => $committeeTasks, 'files' => $committeeFilesList] = $this->buildTasksAndFiles($project, $committee, $user);

        $eligibleAssignees = collect($membersData)
            ->map(fn ($m) => [
                'id' => $m['id'],
                'name' => $m['name'],
                'email' => $m['email'],
                'is_co_chair' => (bool) ($m['is_co_chair'] ?? false),
            ])->values()->all();

        $userRole = $user
            ? ($this->authService->isProjectLeader($user, $project)
                ? RoleRegistry::ROLE_CHAIRPERSON
                : RoleRegistry::normalizeRole($project->roleAssignments->firstWhere('user_id', $user->id)?->role))
            : null;

        return [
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
            'files' => $committeeFilesList,
            'committeeChat' => $this->buildCommitteeChatPayload($project, $committee, $user),
        ];
    }

    /**
     * Format all verified non-admin candidate users not yet in the target committee,
     * keeping event participants first and outside-event institutional users below.
     *
     * @param  array<int, int>|null  $eventCoChairUserIds
     * @param  array{users: \Illuminate\Support\Collection<int, User>, eventParticipantIds: array<int, int>, leaderUserIds: array<int, int>}|null  $candidateData
     * @return array<int, array<string, mixed>>
     */
    public function buildAvailableMembersPayload(
        Project $project,
        Committee $committee,
        ?User $user,
        ?array $eventCoChairUserIds = null,
        ?array $candidateData = null,
        bool $withSkillRatings = false
    ): array {
        $eventCoChairUserIds ??= CoChairDesignation::eventLevel()
            ->where('project_id', $project->id)
            ->pluck('user_id')
            ->all();

        $candidateData ??= $this->eligibleCommitteeMemberCandidates($project, $committee, $withSkillRatings);
        $candidates = $candidateData['users'];
        $eventParticipantIds = $candidateData['eventParticipantIds'];
        $leaderUserIds = $candidateData['leaderUserIds'];

        $candidateUserIds = $candidates->pluck('id')->unique()->values();
        $canSeeOtherCommitteeNames = $user && $this->authService->isProjectLeader($user, $project);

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
            ->values()->all();
    }

    /**
     * Build the verified, non-admin candidate pool eligible to be added to a committee.
     *
     * @return array{users: \Illuminate\Support\Collection<int, User>, eventParticipantIds: array<int, int>, leaderUserIds: array<int, int>}
     */
    public function eligibleCommitteeMemberCandidates(Project $project, Committee $committee, bool $withSkillRatings = true): array
    {
        $alreadyInCommitteeUserIds = ProjectRoleAssignment::where('project_id', $project->id)
            ->where('committee_id', $committee->id)
            ->pluck('user_id');

        $committeeChairUserIds = ProjectRoleAssignment::where('project_id', $project->id)
            ->whereIn('role', [RoleRegistry::ROLE_COMMITTEE_CHAIR, 'Project Committee', 'Project Staff'])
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
            ->whereIn('role', [RoleRegistry::ROLE_CHAIRPERSON, 'Project Leader'])
            ->pluck('user_id')
            ->push($project->created_by)
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();

        $eventParticipantIds = ProjectRoleAssignment::where('project_id', $project->id)
            ->pluck('user_id')
            ->merge(CoChairDesignation::where('project_id', $project->id)->pluck('user_id'))
            ->push($project->created_by)
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();

        $relations = $withSkillRatings ? ['resume', 'skillRatings.skill'] : ['resume'];

        $users = User::query()
            ->whereNotNull('email_verified_at')
            ->where('is_admin', false)
            ->when($excludedUserIds->isNotEmpty(), fn ($q) => $q->whereNotIn('id', $excludedUserIds))
            ->with($relations)
            ->get();

        return [
            'users' => $users,
            'eventParticipantIds' => $eventParticipantIds,
            'leaderUserIds' => $leaderUserIds,
        ];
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

    private function tieInverseRelations(Project $project, Committee $committee): void
    {
        $committee->setRelation('project', $project);
        foreach ($committee->activities as $act) {
            $act->setRelation('committee', $committee);
            $act->setRelation('project', $project);
            foreach ($act->tasks as $task) {
                $task->setRelation('activity', $act);
                foreach ($task->evidences as $ev) {
                    $ev->setRelation('task', $task);
                }
            }
        }
    }

    private function buildAvailableStaffPayload(Project $project, array $eventCoChairUserIds): array
    {
        $assignments = ProjectRoleAssignment::where('project_id', $project->id)
            ->whereIn('role', [RoleRegistry::ROLE_COMMITTEE_CHAIR, 'Project Committee', 'Project Staff'])
            ->where('user_id', '!=', $project->created_by)
            ->whereHas('user', fn ($q) => $q->whereNotNull('email_verified_at')->where('is_admin', false))
            ->with(['user', 'committee'])
            ->get()
            ->unique('user_id');

        return $assignments->map(fn ($assignment) => [
            'id' => $assignment->user->id,
            'name' => $assignment->user->name,
            'email' => $assignment->user->email,
            'committee_id' => $assignment->committee_id ? (string) $assignment->committee_id : null,
            'committee_name' => $assignment->committee?->name,
            'is_event_co_chair' => in_array($assignment->user_id, $eventCoChairUserIds, true),
        ])->values()->all();
    }

    private function buildHeadData(Committee $committee, $allCommitteeTasks): ?array
    {
        if (! $committee->staffAssignment?->user) {
            return null;
        }

        $headUser = $committee->staffAssignment->user;
        $headTasks = $allCommitteeTasks->filter(
            fn ($t) => (int) $t->assigned_to === (int) $headUser->id || $t->assignees->contains('id', $headUser->id)
        );
        $headTasksCount = $headTasks->count();
        $headCompletedCount = $headTasks->where('status', Task::STATUS_COMPLETED)->count();

        return [
            'id' => $headUser->id,
            'name' => $headUser->name,
            'email' => $headUser->email,
            'tasks_count' => $headTasksCount,
            'completed_tasks_count' => $headCompletedCount,
            'progress' => $headTasksCount > 0 ? (int) round(($headCompletedCount / $headTasksCount) * 100) : 0,
        ];
    }

    private function buildMembersData(Committee $committee, $allCommitteeTasks, array $committeeCoChairUserIds): array
    {
        return $committee->memberAssignments->map(function ($assignment) use ($allCommitteeTasks, $committeeCoChairUserIds) {
            $memberTasks = $allCommitteeTasks->filter(
                fn ($t) => (int) $t->assigned_to === (int) $assignment->user->id || $t->assignees->contains('id', $assignment->user->id)
            );
            $tasksCount = $memberTasks->count();
            $completedCount = $memberTasks->where('status', Task::STATUS_COMPLETED)->count();

            return [
                'id' => $assignment->user->id,
                'name' => $assignment->user->name,
                'email' => $assignment->user->email,
                'assigned_at' => $assignment->updated_at?->format('F d, Y'),
                'tasks_count' => $tasksCount,
                'completed_tasks_count' => $completedCount,
                'progress' => $tasksCount > 0 ? (int) round(($completedCount / $tasksCount) * 100) : 0,
                'is_co_chair' => in_array($assignment->user->id, $committeeCoChairUserIds, true),
            ];
        })->values()->all();
    }

    /**
     * @return array{tasks: array<int, array<string, mixed>>, files: array<int, array<string, mixed>>}
     */
    private function buildTasksAndFiles(Project $project, Committee $committee, ?User $user): array
    {
        $committeeFiles = [];
        $committeeTasks = [];

        foreach ($committee->activities as $act) {
            foreach ($act->tasks as $task) {
                if (! $user || ! Gate::forUser($user)->allows('view', $task)) {
                    continue;
                }

                $taskEvidences = $task->evidences->map(function ($ev) use ($user, $project, $committee, $act, $task, &$committeeFiles) {
                    $evPayload = [
                        'id' => (string) $ev->id,
                        'task_id' => (string) $task->id,
                        'task_title' => $task->title,
                        'activity_id' => (string) $act->id,
                        'activity_title' => $act->title,
                        'original_name' => $ev->original_name,
                        'file_size' => (int) $ev->file_size,
                        'file_size_formatted' => $this->formatEvidenceSize((int) $ev->file_size),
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
                        'download_url' => route('projects.committees.activities.tasks.evidence.download', [$project, $committee, $act, $task, $ev]),
                        'share_url' => route('projects.committees.activities.tasks.evidence.share', [$project, $committee, $act, $task, $ev]),
                        'can' => [
                            'delete' => Gate::forUser($user)->allows('deleteEvidence', [$task, $ev]),
                            'toggleShare' => Gate::forUser($user)->allows('toggleEventWideShare', [$task, $ev]),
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
                    'is_assigned_to_me' => $this->authService->isUserAssignedToTask($user, $task),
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
                    'can' => $this->authService->getTaskCapabilities($user, $task),
                ];
            }
        }

        usort($committeeFiles, fn ($a, $b) => ($b['uploaded_ts'] ?? 0) <=> ($a['uploaded_ts'] ?? 0));
        usort($committeeTasks, fn ($a, $b) => Task::statusSortRank($a['status'] ?? null) <=> Task::statusSortRank($b['status'] ?? null));

        return ['tasks' => $committeeTasks, 'files' => $committeeFiles];
    }

    private function buildCommitteeFiles(Project $project, Committee $committee, ?User $user): array
    {
        return $this->buildTasksAndFiles($project, $committee, $user)['files'];
    }

    private function safeCommitteeTimeline(Project $project, Committee $committee, User $user): ?array
    {
        try {
            return $this->timelineService->getCommitteeTimelineData($project, $committee, $user);
        } catch (\Throwable $e) {
            return null;
        }
    }

    /**
     * Derive committee-scoped calendar deadline items directly from the committee's loaded deliverables & tasks (0 extra queries).
     *
     * @return array<int, array<string, mixed>>
     */
    private function buildCommitteeCalendarEvents(Project $project, Committee $committee, User $user): array
    {
        $events = collect();
        $hasCommitteeWide = $this->authService->isProjectLeader($user, $project)
            || $this->authService->isEventCoChair($user, $project)
            || $this->authService->isStaffInCommittee($user, $committee)
            || $this->authService->isCommitteeCoChair($user, $committee);

        foreach ($committee->activities as $act) {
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
                    'project'        => ['id' => (string) $project->id, 'title' => $project->title],
                    'committee'      => ['id' => (string) $committee->id, 'name' => $committee->name],
                    'url'            => route('projects.committees.activities.show', [
                        'project' => $project->id,
                        'committee' => $committee->id,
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
                    'project'        => ['id' => (string) $project->id, 'title' => $project->title],
                    'committee'      => ['id' => (string) $committee->id, 'name' => $committee->name],
                    'activity'       => ['id' => (string) $act->id, 'title' => $act->title],
                    'assignee'       => $task->assignee ? ['id' => $task->assignee->id, 'name' => $task->assignee->name] : null,
                    'is_mine'        => (int) $task->assigned_to === (int) $user->id,
                    'can'            => $this->authService->getTaskCapabilities($user, $task),
                    'url'            => route('projects.committees.activities.show', [
                        'project' => $project->id,
                        'committee' => $committee->id,
                        'activity' => $act->id,
                    ]),
                    'color_group'    => 'task',
                ]);
            }
        }

        return $events->sortBy('date')->values()->all();
    }

    private function buildCommitteeChatPayload(Project $project, Committee $committee, ?User $user): array
    {
        $canAccessCommitteeChat = $user && $this->chatAuth->canAccessCommitteeChat($user, $committee);
        if (! $canAccessCommitteeChat) {
            return [
                'can_access' => false,
                'id' => null,
                'name' => "{$committee->name} Chat",
                'url' => null,
                'total_messages' => 0,
                'members_count' => 0,
                'recent_messages' => [],
            ];
        }

        $committeeChatModel = Chat::where('project_id', $project->id)
            ->where('committee_id', $committee->id)
            ->where('type', Chat::TYPE_COMMITTEE)
            ->first()
            ?? $this->chatProvisioning->getOrCreateCommitteeChat($project, $committee);

        $recentQuery = $committeeChatModel->messages()
            ->where('type', '!=', Message::TYPE_SYSTEM)
            ->whereNotNull('sender_id');

        $totalMessages = (clone $recentQuery)->count();

        $recentMessages = $recentQuery
            ->with(['sender:id,name', 'task:id,title'])
            ->latest('id')
            ->take(3)
            ->get(['id', 'sender_id', 'type', 'task_id', 'body', 'attachment_name', 'created_at'])
            ->map(fn ($m) => [
                'id' => (string) $m->id,
                'body' => $m->body ?? '',
                'type' => $m->type,
                'sender_name' => $m->sender?->name ?? 'Team Member',
                'attachment_name' => $m->attachment_name,
                'task_title' => $m->task?->title,
                'created_at_human' => $m->created_at?->diffForHumans(),
            ])
            ->values()->all();

        $membersCount = $committee->roleAssignments
            ->pluck('user_id')
            ->merge($committee->coChairDesignations->pluck('user_id'))
            ->filter()
            ->unique()
            ->count();

        return [
            'can_access' => true,
            'id' => $committeeChatModel->id,
            'name' => $committeeChatModel->name ?: "{$committee->name} Chat",
            'url' => "/chat/{$project->id}?conversation={$committeeChatModel->id}",
            'total_messages' => $totalMessages,
            'members_count' => $membersCount,
            'recent_messages' => $recentMessages,
        ];
    }

    private function formatEvidenceSize(int $bytes): string
    {
        if ($bytes >= 1048576) {
            return number_format($bytes / 1048576, 1) . ' MB';
        }
        if ($bytes >= 1024) {
            return (int) round($bytes / 1024) . ' KB';
        }

        return $bytes . ' B';
    }
}

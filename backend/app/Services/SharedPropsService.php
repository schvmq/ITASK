<?php

namespace App\Services;

use App\Models\Chat;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Notifications\TaskDeadlineApproachingNotification;
use App\Services\Authorization\AuthorizationService;
use App\Services\Chat\ChatAuthorizationService;
use App\Support\SafeNotifier;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * SharedPropsService
 *
 * Responsible for computing the data surfaced as Inertia shared props on every
 * authenticated page load.  Extracted from HandleInertiaRequests to enforce
 * separation of concerns and to make each computation independently testable.
 *
 * Performance notes
 * -----------------
 * - Unread message count uses a single aggregated SQL query (not N+1).
 * - Role resolution is delegated to AuthorizationService which memoises its
 *   results for the duration of the request via PHP's `once()` helper.
 * - `available_users` is intentionally NOT computed here; it is served by a
 *   dedicated API endpoint (/api/users/available) that pages fetch lazily.
 */
class SharedPropsService
{
    public function __construct(
        private readonly AuthorizationService $authService,
    ) {}

    /**
     * Compute unread notification count for the given user (cached 30s across requests).
     */
    public function unreadNotificationCount(User $user): int
    {
        return $this->getNotificationSummary($user)['unread_count'];
    }

    /**
     * Return the five most recent notifications for the given user (cached 30s across requests).
     *
     * @return array<int, array<string, mixed>>
     */
    public function recentNotifications(User $user): array
    {
        return $this->getNotificationSummary($user)['recent'];
    }

    /**
     * @return array{unread_count: int, recent: array<int, array<string, mixed>>}
     */
    private function getNotificationSummary(User $user): array
    {
        return once(function () use ($user) {
            if (! app()->runningUnitTests() && Cache::add("deadline_sync_user_{$user->id}", true, 120)) {
                $this->ensureClosingDeadlineNotifications($user);
            }

            return Cache::remember(
                "shared_notifs_user_{$user->id}",
                900,
                fn () => [
                    'unread_count' => $user->unreadNotifications()->count(),
                    'recent' => $user->notifications()
                        ->latest()
                        ->take(5)
                        ->get()
                        ->map(fn ($notif) => [
                            'id'               => $notif->id,
                            'type'             => $notif->type,
                            'data'             => $notif->data,
                            'read_at'          => $notif->read_at?->toISOString(),
                            'created_at'       => $notif->created_at?->toISOString(),
                            'created_at_human' => $notif->created_at?->diffForHumans(),
                        ])
                        ->all(),
                ]
            );
        });
    }

    /**
     * Ensure tasks due within 0–3 days for the given user have an idempotent deadline notification.
     * Supports both localhost presentation servers (without cron) and production schedules.
     */
    public function ensureClosingDeadlineNotifications(User $user): int
    {
        if ($user->isAdmin()) {
            return 0;
        }

        $today = now()->startOfDay();
        $windowEnd = $today->copy()->addDays(3)->endOfDay();

        $closingTasks = Task::query()
            ->where('status', '!=', Task::STATUS_COMPLETED)
            ->whereNotNull('due_date')
            ->whereBetween('due_date', [$today->toDateString(), $windowEnd->toDateString()])
            ->where(function ($q) use ($user) {
                $q->where('assigned_to', $user->id)
                    ->orWhereHas('assignees', fn ($aq) => $aq->where('users.id', $user->id));
            })
            ->whereHas('activity.project')
            ->whereHas('activity.committee')
            ->with(['activity.project', 'activity.committee'])
            ->get();

        if ($closingTasks->isEmpty()) {
            return 0;
        }

        $existingNotifs = $user->notifications()
            ->where('type', TaskDeadlineApproachingNotification::class)
            ->get(['id', 'data']);

        $sentCount = 0;

        foreach ($closingTasks as $task) {
            $activity = $task->activity;
            if (! $activity || ! $activity->committee || ! $activity->project || ! $task->due_date) {
                continue;
            }

            $daysRemaining = (int) $today->diffInDays($task->due_date->copy()->startOfDay(), false);
            if ($daysRemaining < 0 || $daysRemaining > 3) {
                continue;
            }

            $alreadyNotified = $existingNotifs->contains(function ($notification) use ($task, $daysRemaining) {
                $data = $notification->data;
                $taskId = $data['task_id'] ?? null;
                $interval = $data['reminder_interval'] ?? ($data['days_remaining'] ?? null);

                return (int) $taskId === (int) $task->id && (int) $interval === $daysRemaining;
            });

            if ($alreadyNotified) {
                continue;
            }

            // Keep request-time Inertia hydration strictly in-app so slow SMTP servers
            // cannot stall page loads and exceed PHP's max_execution_time.
            SafeNotifier::send($user, new TaskDeadlineApproachingNotification(
                $task,
                $activity,
                $activity->committee,
                $activity->project,
                $daysRemaining,
                includeMail: false
            ));

            $sentCount++;
        }

        if ($sentCount > 0) {
            self::forgetNotificationCache($user->id);
        }

        return $sentCount;
    }

    /**
     * Compute the total number of unread chat messages for the given user.
     *
     * Uses a single aggregated SQL query instead of one COUNT per chat room,
     * eliminating the N+1 pattern that was present in the original middleware.
     *
     * Strategy
     * --------
     * 1. Resolve all chat IDs the user participates in (one query).
     * 2. For each chat, the user's last-read position is stored in
     *    `chat_read_states` as either `last_read_message_id` or `read_at`.
     * 3. We LEFT JOIN `chat_read_states` onto `messages` and count rows where
     *    the message ID exceeds the last-read ID, excluding the user's own
     *    messages and system messages (NULL sender_id is included as unread).
     *
     * Note: chats where the user has NEVER read anything (no read-state row)
     * count all non-own messages as unread, matching the original behaviour.
     */
    public function unreadMessageCount(User $user): int
    {
        return once(fn () => Cache::remember(
            "shared_unread_msgs_user_{$user->id}",
            900,
            fn () => $this->computeUnreadMessageCount($user)
        ));
    }

    private function computeUnreadMessageCount(User $user): int
    {
        if ($user->isAdmin()) {
            return 0;
        }

        // Batched lookup (constant query count regardless of number of projects):
        // 1. User's active role assignments across non-deleted projects
        $assignments = ProjectRoleAssignment::query()
            ->where('user_id', $user->id)
            ->whereHas('project', fn ($q) => $q->whereNull('deleted_at'))
            ->get(['project_id', 'committee_id', 'role']);

        $eventEligibleProjectIds = $assignments
            ->filter(fn ($a) => in_array(\App\Services\Authorization\RoleRegistry::normalizeRole($a->role), [
                \App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON,
                \App\Services\Authorization\RoleRegistry::ROLE_COMMITTEE_CHAIR,
            ], true))
            ->pluck('project_id')
            ->unique();

        $legacyCreatorProjectIds = Project::query()
            ->whereNull('deleted_at')
            ->where('created_by', $user->id)
            ->whereDoesntHave('roleAssignments')
            ->pluck('id');

        $coChairDesignations = \App\Models\CoChairDesignation::query()
            ->where('user_id', $user->id)
            ->whereHas('project', fn ($q) => $q->whereNull('deleted_at'))
            ->get(['project_id', 'committee_id']);

        $eventCoChairProjectIds = $coChairDesignations
            ->whereNull('committee_id')
            ->pluck('project_id');

        $eventEligibleProjectIds = $eventEligibleProjectIds
            ->merge($legacyCreatorProjectIds)
            ->merge($eventCoChairProjectIds)
            ->unique()
            ->values();

        $coChairCommitteeIds = $coChairDesignations
            ->whereNotNull('committee_id')
            ->pluck('committee_id');

        $eligibleCommitteeIds = $assignments
            ->pluck('committee_id')
            ->filter()
            ->merge($coChairCommitteeIds)
            ->unique()
            ->values();

        $chatIds = collect();

        if ($eventEligibleProjectIds->isNotEmpty() || $eligibleCommitteeIds->isNotEmpty()) {
            $groupChatIds = DB::table('chats as c')
                ->join('projects as p', 'p.id', '=', 'c.project_id')
                ->whereNull('c.deleted_at')
                ->whereNull('p.deleted_at')
                ->where(function ($q) use ($eventEligibleProjectIds, $eligibleCommitteeIds) {
                    if ($eventEligibleProjectIds->isNotEmpty()) {
                        $q->orWhere(function ($eq) use ($eventEligibleProjectIds) {
                            $eq->where('c.type', \App\Models\Chat::TYPE_EVENT)
                               ->whereIn('c.project_id', $eventEligibleProjectIds);
                        });
                    }
                    if ($eligibleCommitteeIds->isNotEmpty()) {
                        $q->orWhere(function ($cq) use ($eligibleCommitteeIds) {
                            $cq->where('c.type', \App\Models\Chat::TYPE_COMMITTEE)
                               ->whereIn('c.committee_id', $eligibleCommitteeIds);
                        });
                    }
                })
                ->pluck('c.id');

            $chatIds = $chatIds->merge($groupChatIds);
        }

        // Direct conversations (rare; only validate participants if rows exist)
        $directChats = \App\Models\Chat::query()
            ->where('type', \App\Models\Chat::TYPE_DIRECT)
            ->whereNull('deleted_at')
            ->whereHas('project', fn ($q) => $q->whereNull('deleted_at'))
            ->where(function ($q) use ($user) {
                $q->where('direct_user1_id', $user->id)
                  ->orWhere('direct_user2_id', $user->id);
            })
            ->get();

        if ($directChats->isNotEmpty()) {
            $chatAuth = app(ChatAuthorizationService::class);
            foreach ($directChats as $directChat) {
                if ($chatAuth->canAccessDirectChat($user, $directChat)) {
                    $chatIds->push($directChat->id);
                }
            }
        }

        $chatIds = $chatIds->unique()->values();

        if ($chatIds->isEmpty()) {
            return 0;
        }

        // 2. Single aggregated query: count messages that are "newer" than the
        //    user's last-read position in each chat, excluding own messages.
        $count = DB::table('messages as m')
            ->leftJoin('chat_read_states as crs', function ($join) use ($user) {
                $join->on('crs.chat_id', '=', 'm.chat_id')
                     ->where('crs.user_id', '=', $user->id);
            })
            ->whereIn('m.chat_id', $chatIds)
            ->where(function ($q) use ($user) {
                // Exclude own messages; keep NULL sender (system messages).
                $q->where('m.sender_id', '!=', $user->id)
                  ->orWhereNull('m.sender_id');
            })
            ->whereNull('m.deleted_at')
            ->where(function ($q) {
                // Message is unread when it is newer than the last-read position.
                // Case A: last_read_message_id is set → compare by ID.
                $q->where(function ($inner) {
                    $inner->whereNotNull('crs.last_read_message_id')
                          ->whereColumn('m.id', '>', 'crs.last_read_message_id');
                })
                // Case B: no last_read_message_id, but read_at timestamp is set → compare by created_at.
                ->orWhere(function ($inner) {
                    $inner->whereNull('crs.last_read_message_id')
                          ->whereNotNull('crs.read_at')
                          ->whereColumn('m.created_at', '>', 'crs.read_at');
                })
                // Case C: no read state row exists OR read state row has null values → all messages unread.
                ->orWhereNull('crs.chat_id')
                ->orWhere(function ($inner) {
                    $inner->whereNull('crs.last_read_message_id')
                          ->whereNull('crs.read_at');
                });
            })
            ->count();

        return max(0, (int) $count);
    }

    /**
     * Count incomplete tasks assigned to the given user (cached 30s across requests).
     */
    public function myTasksCount(User $user): int
    {
        return $this->getWorkCountsSummary($user)['my_tasks_count'];
    }

    /**
     * Return the user's primary system role (cached across requests and invalidated on role mutations).
     */
    public function primaryRole(User $user): string
    {
        return $this->getRoleSummary($user)['primary_role'];
    }

    /**
     * Return all roles held by the user (cached across requests and invalidated on role mutations).
     *
     * @return string[]
     */
    public function userRoles(User $user): array
    {
        return $this->getRoleSummary($user)['user_roles'];
    }

    /**
     * @return array{primary_role: string, user_roles: string[]}
     */
    private function getRoleSummary(User $user): array
    {
        if ($this->authService->isAdmin($user)) {
            return [
                'primary_role' => \App\Services\Authorization\RoleRegistry::ROLE_SYSTEM_ADMIN,
                'user_roles' => [\App\Services\Authorization\RoleRegistry::ROLE_SYSTEM_ADMIN],
            ];
        }

        return once(fn () => Cache::remember(
            "shared_roles_user_{$user->id}",
            900,
            function () use ($user) {
                $roles = $this->authService->getUserRoles($user);
                $primary = \App\Services\Authorization\RoleRegistry::ROLE_MEMBER;

                if (in_array(\App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON, $roles, true)) {
                    $primary = \App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON;
                } elseif (in_array(\App\Services\Authorization\RoleRegistry::ROLE_COMMITTEE_CHAIR, $roles, true)) {
                    $primary = \App\Services\Authorization\RoleRegistry::ROLE_COMMITTEE_CHAIR;
                } elseif (in_array(\App\Services\Authorization\RoleRegistry::ROLE_CO_CHAIR, $roles, true)) {
                    $primary = \App\Services\Authorization\RoleRegistry::ROLE_CO_CHAIR;
                }

                return [
                    'primary_role' => $primary,
                    'user_roles' => $roles,
                ];
            }
        ));
    }

    /**
     * Count active (non-completed) projects the user is involved in (cached 30s across requests).
     */
    public function activeProjectsCount(User $user): int
    {
        return $this->getWorkCountsSummary($user)['active_projects_count'];
    }

    /**
     * Count tasks under review in committees where the user is a Chairperson or
     * Overall Chair (cached 30s across requests).
     */
    public function pendingReviewsCount(User $user): int
    {
        return $this->getWorkCountsSummary($user)['pending_reviews_count'];
    }

    /**
     * @return array{my_tasks_count: int, active_projects_count: int, pending_reviews_count: int}
     */
    private function getWorkCountsSummary(User $user): array
    {
        if ($this->authService->isAdmin($user)) {
            return [
                'my_tasks_count' => 0,
                'active_projects_count' => 0,
                'pending_reviews_count' => 0,
            ];
        }

        return once(fn () => Cache::remember(
            "shared_work_counts_user_{$user->id}",
            900,
            fn () => [
                'my_tasks_count' => Task::query()
                    ->whereHas('activity.project')
                    ->where(function ($q) use ($user) {
                        $q->where('assigned_to', $user->id)
                          ->orWhereHas('assignees', fn ($uq) => $uq->where('user_id', $user->id));
                    })
                    ->where('status', '!=', Task::STATUS_COMPLETED)
                    ->count(),
                'active_projects_count' => Project::query()
                    ->where(function ($q) use ($user) {
                        $q->where('created_by', $user->id)
                          ->orWhereHas('roleAssignments', fn ($rq) => $rq->where('user_id', $user->id))
                          ->orWhereHas('coChairDesignations', fn ($cq) => $cq->where('user_id', $user->id)->whereNull('committee_id'));
                    })
                    ->where('status', '!=', Project::STATUS_COMPLETED)
                    ->where('status', '!=', Project::STATUS_ARCHIVED)
                    ->count(),
                'pending_reviews_count' => Task::query()
                    ->where('status', Task::STATUS_UNDER_REVIEW)
                    ->whereHas('activity.committee', function ($q) use ($user) {
                        $q->whereHas('roleAssignments', fn ($rq) =>
                            $rq->where('user_id', $user->id)
                               ->whereIn('role', [
                                   \App\Services\Authorization\RoleRegistry::ROLE_COMMITTEE_CHAIR,
                                   'Project Committee',
                                   'Project Staff',
                               ])
                        );
                    })
                    ->count(),
            ]
        ));
    }

    public static function forgetNotificationCache(int|string $userId): void
    {
        Cache::forget("shared_notifs_user_{$userId}");
    }

    public static function forgetMessageCountCache(int|string $userId): void
    {
        Cache::forget("shared_unread_msgs_user_{$userId}");
    }

    public static function forgetWorkCountsCache(int|string $userId): void
    {
        Cache::forget("shared_work_counts_user_{$userId}");
    }

    public static function forgetRolesCache(int|string $userId): void
    {
        Cache::forget("shared_roles_user_{$userId}");
    }

    public static function forgetAllForUser(int|string $userId): void
    {
        self::forgetNotificationCache($userId);
        self::forgetMessageCountCache($userId);
        self::forgetWorkCountsCache($userId);
        self::forgetRolesCache($userId);
    }

    /**
     * Return list of available verified users (excluding the current user).
     *
     * Cached for 60 seconds across requests, and memoized per-request via once().
     * This avoids scanning the full users table on every Inertia page navigation,
     * while preserving 100% data contract compatibility for CreateProjectModal,
     * CreateCommitteeModal, and Project Show pages.
     *
     * @return array<int, array{id: int, name: string, email: string}>
     */
    public function availableUsers(User $user): array
    {
        return once(function () use ($user) {
            $all = \Illuminate\Support\Facades\Cache::remember('verified_users_summary', 900, function () {
                return User::query()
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
                    ->all();
            });

            return array_values(array_filter($all, fn ($u) => $u['id'] !== (int) $user->id));
        });
    }
}

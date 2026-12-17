<?php

namespace App\Services\Cache;

use App\Models\Project;
use App\Models\Task;
use App\Services\SharedPropsService;
use Closure;
use Illuminate\Support\Facades\Cache;

/**
 * Centralized cache key registry and helper for tab-level payloads.
 * Keeps cache keys, TTLs, and invalidation consistent across all tabs.
 */
class TabCache
{
    public const DEFAULT_TTL_SECONDS = 900; // 15 minutes

    private static int $suspensionDepth = 0;

    public const HOME = 'home';
    public const HOME_API = 'home_api';
    public const MY_TASKS = 'my_tasks';
    public const EVENTS = 'events';
    public const PROJECT_DETAIL = 'project_detail';
    public const PROJECT_API = 'project_api';
    public const COMMITTEE_DETAIL = 'committee_detail';
    public const TIMELINE = 'timeline';
    public const CALENDAR = 'calendar';
    public const MESSAGES = 'messages';
    public const NOTIFICATIONS = 'notifications';

    public static function userKey(string $tab, int|string $userId, string $suffix = ''): string
    {
        $key = "tab:{$tab}:user:{$userId}";

        return $suffix !== '' ? "{$key}:{$suffix}" : $key;
    }

    public static function rememberUser(
        string $tab,
        int|string $userId,
        int $ttlSeconds,
        Closure $callback,
        string $suffix = ''
    ): mixed {
        return Cache::remember(
            self::userKey($tab, $userId, $suffix),
            $ttlSeconds,
            $callback
        );
    }

    public static function forgetUser(string $tab, int|string $userId, string $suffix = ''): void
    {
        Cache::forget(self::userKey($tab, $userId, $suffix));
    }

    /**
     * @param  array<int, string>  $tabs
     */
    public static function forgetUserTabs(int|string $userId, array $tabs): void
    {
        foreach ($tabs as $tab) {
            self::forgetUser($tab, $userId);
        }
    }

    /**
     * Suppress per-model cache invalidations during bulk multi-row transactions.
     *
     * @template T
     * @param  Closure(): T  $callback
     * @return T
     */
    public static function withoutInvalidation(Closure $callback): mixed
    {
        self::$suspensionDepth++;

        try {
            return $callback();
        } finally {
            self::$suspensionDepth = max(0, self::$suspensionDepth - 1);
        }
    }

    /**
     * Invalidate all work-related tab caches for every participant in a project.
     *
     * @param  array<int, int|string|null>  $extraUserIds
     */
    public static function forgetForProject(?Project $project, array $extraUserIds = []): void
    {
        if (self::$suspensionDepth > 0 || ! $project) {
            return;
        }

        $userIds = collect([$project->created_by])
            ->merge($project->roleAssignments()->pluck('user_id'))
            ->merge($project->coChairDesignations()->pluck('user_id'))
            ->merge($extraUserIds)
            ->filter()
            ->unique()
            ->values();

        $committeeIds = $project->relationLoaded('committees')
            ? $project->committees->pluck('id')->all()
            : $project->committees()->pluck('id')->all();

        foreach ($userIds as $uid) {
            self::forgetUserTabs($uid, [
                self::HOME,
                self::HOME_API,
                self::MY_TASKS,
                self::EVENTS,
                self::CALENDAR,
                self::TIMELINE,
                self::MESSAGES,
            ]);
            self::forgetUser(self::MESSAGES, $uid, 'legacy_sidebar');
            self::forgetUser(self::TIMELINE, $uid, "project:{$project->id}");
            foreach ($committeeIds as $cid) {
                self::forgetUser(self::TIMELINE, $uid, "project:{$project->id}:committee:{$cid}");
                self::forgetUser(self::COMMITTEE_DETAIL, $uid, "project:{$project->id}:committee:{$cid}");
                self::forgetUser(self::COMMITTEE_DETAIL, $uid, "project:{$project->id}:committee:{$cid}:calendar");
                self::forgetUser(self::COMMITTEE_DETAIL, $uid, "project:{$project->id}:committee:{$cid}:files");
                self::forgetUser(self::COMMITTEE_DETAIL, $uid, "project:{$project->id}:committee:{$cid}:avail_members");
                self::forgetUser(self::COMMITTEE_DETAIL, $uid, "project:{$project->id}:committee:{$cid}:avail_staff");
            }
            self::forgetUser(self::PROJECT_DETAIL, $uid, "project:{$project->id}");
            self::forgetUser(self::PROJECT_DETAIL, $uid, "project:{$project->id}:calendar");
            self::forgetUser(self::PROJECT_API, $uid, "project:{$project->id}");
            SharedPropsService::forgetWorkCountsCache($uid);
            SharedPropsService::forgetRolesCache($uid);
        }

        \App\Services\ProjectProgressService::clearProjectProgressCache($project->id);
    }

    /**
     * Invalidate work-related tab caches for all users affected by a task change.
     */
    public static function forgetForTask(?Task $task): void
    {
        if (self::$suspensionDepth > 0 || ! $task) {
            return;
        }

        $extraUserIds = [
            $task->assigned_to,
            $task->getOriginal('assigned_to'),
        ];

        $project = $task->activity?->project;
        if ($project) {
            self::forgetForProject($project, $extraUserIds);
            return;
        }

        foreach (array_unique(array_filter($extraUserIds)) as $uid) {
            self::forgetUserTabs($uid, [
                self::HOME,
                self::HOME_API,
                self::MY_TASKS,
                self::EVENTS,
                self::CALENDAR,
                self::TIMELINE,
            ]);
            SharedPropsService::forgetWorkCountsCache($uid);
        }
    }
}

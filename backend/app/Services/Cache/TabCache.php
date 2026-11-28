<?php

namespace App\Services\Cache;

use Closure;
use Illuminate\Support\Facades\Cache;

/**
 * Centralized cache key registry and helper for tab-level payloads.
 * Keeps cache keys, TTLs, and invalidation consistent across all tabs.
 */
class TabCache
{
    public const HOME = 'home';
    public const MY_TASKS = 'my_tasks';
    public const EVENTS = 'events';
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
}

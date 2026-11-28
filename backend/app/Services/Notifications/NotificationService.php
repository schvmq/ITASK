<?php

namespace App\Services\Notifications;

use App\Models\User;
use App\Notifications\ActivityAssignedNotification;
use App\Notifications\ActivityReminderNotification;
use App\Notifications\ActivityReviewedNotification;
use App\Notifications\ActivitySubmittedForReviewNotification;
use App\Notifications\NewChatMessageNotification;
use App\Notifications\TaskAssignedNotification;
use App\Notifications\TaskDeadlineApproachingNotification;
use App\Notifications\TaskReviewedNotification;
use App\Notifications\TaskSubmittedForReviewNotification;
use App\Services\Cache\TabCache;
use App\Services\SharedPropsService;
use Illuminate\Notifications\DatabaseNotification;

class NotificationService
{
    private const CACHE_TTL_SECONDS = TabCache::DEFAULT_TTL_SECONDS;

    public function __construct(
        protected SharedPropsService $sharedPropsService
    ) {}

    /**
     * Retrieve paginated notifications and unread count for the user.
     * Caches the default unfiltered page 1 view for 30s via TabCache.
     *
     * @return array{notifications: array<string, mixed>, unreadCount: int, filters: array{category: string, unread_only: bool}}
     */
    public function getNotificationsPayload(User $user, string $category = 'All', bool $unreadOnly = false, int $page = 1): array
    {
        $normalizedCategory = $category !== '' ? $category : 'All';
        $isDefaultView = ($normalizedCategory === 'All' && ! $unreadOnly && $page === 1);

        if ($isDefaultView) {
            return TabCache::rememberUser(
                TabCache::NOTIFICATIONS,
                $user->id,
                self::CACHE_TTL_SECONDS,
                fn () => $this->buildNotificationsPayload($user, $normalizedCategory, $unreadOnly)
            );
        }

        return $this->buildNotificationsPayload($user, $normalizedCategory, $unreadOnly);
    }

    /**
     * Invalidate both the Notifications tab cache and the shared header notification cache.
     */
    public static function forgetForUser(int|string $userId): void
    {
        TabCache::forgetUser(TabCache::NOTIFICATIONS, $userId);
        SharedPropsService::forgetNotificationCache($userId);
    }

    /**
     * @return array{notifications: array<string, mixed>, unreadCount: int, filters: array{category: string, unread_only: bool}}
     */
    protected function buildNotificationsPayload(User $user, string $category, bool $unreadOnly): array
    {
        $query = $user->notifications()->latest();

        if ($unreadOnly) {
            $query->whereNull('read_at');
        }

        if ($category !== 'All') {
            $this->applyCategoryFilter($query, $category);
        }

        $notifications = $query
            ->paginate(15)
            ->withQueryString()
            ->through(function (DatabaseNotification $notification) {
                return [
                    'id' => $notification->id,
                    'type' => $notification->type,
                    'data' => $notification->data,
                    'read_at' => $notification->read_at?->toISOString(),
                    'created_at' => $notification->created_at?->toISOString(),
                    'created_at_human' => $notification->created_at?->diffForHumans(),
                ];
            })
            ->toArray();

        return [
            'notifications' => $notifications,
            'unreadCount' => $this->sharedPropsService->unreadNotificationCount($user),
            'filters' => [
                'category' => $category,
                'unread_only' => $unreadOnly,
            ],
        ];
    }

    /**
     * Scope notifications query to a UI category using indexed type column + safe text checks.
     */
    private function applyCategoryFilter($query, string $category): void
    {
        match ($category) {
            'Assignment' => $query->whereIn('type', [
                TaskAssignedNotification::class,
                ActivityAssignedNotification::class,
            ]),
            'Deadline' => $query->whereIn('type', [
                TaskDeadlineApproachingNotification::class,
                ActivityReminderNotification::class,
            ]),
            'Submission' => $query->whereIn('type', [
                TaskSubmittedForReviewNotification::class,
                ActivitySubmittedForReviewNotification::class,
            ]),
            'Review' => $query->whereIn('type', [
                TaskReviewedNotification::class,
                ActivityReviewedNotification::class,
            ])->where('data', 'not like', '%"status":"Completed"%'),
            'Completion' => $query->whereIn('type', [
                TaskReviewedNotification::class,
                ActivityReviewedNotification::class,
            ])->where('data', 'like', '%"status":"Completed"%'),
            'Messages' => $query->where('type', NewChatMessageNotification::class),
            default => null,
        };
    }
}

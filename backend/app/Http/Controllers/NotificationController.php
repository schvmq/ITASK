<?php

namespace App\Http\Controllers;

use App\Notifications\ActivityAssignedNotification;
use App\Notifications\ActivityReminderNotification;
use App\Notifications\ActivityReviewedNotification;
use App\Notifications\ActivitySubmittedForReviewNotification;
use App\Notifications\NewChatMessageNotification;
use App\Notifications\TaskAssignedNotification;
use App\Notifications\TaskDeadlineApproachingNotification;
use App\Notifications\TaskReviewedNotification;
use App\Notifications\TaskSubmittedForReviewNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Notifications\DatabaseNotification;
use Inertia\Inertia;
use Inertia\Response;

class NotificationController extends Controller
{
    /**
     * Display a listing of the user's notifications.
     */
    public function index(Request $request): Response|JsonResponse
    {
        $user = $request->user();
        $category = $request->string('category')->toString();
        $unreadOnly = $request->boolean('unread_only');

        $query = $user->notifications()->latest();

        if ($unreadOnly) {
            $query->whereNull('read_at');
        }

        if ($category && $category !== 'All') {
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
            });

        $unreadCount = $user->unreadNotifications()->count();

        if ($request->wantsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'notifications' => $notifications,
                'unread_count' => $unreadCount,
            ]);
        }

        return Inertia::render('Notifications/Index', [
            'notifications' => $notifications,
            'unreadCount' => $unreadCount,
            'filters' => [
                'category' => $category ?: 'All',
                'unread_only' => $unreadOnly,
            ],
        ]);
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

    /**
     * Mark a specific notification as read.
     */
    public function markAsRead(Request $request, string $id): JsonResponse|RedirectResponse
    {
        $user = $request->user();

        /** @var DatabaseNotification|null $notification */
        $notification = $user->notifications()->where('id', $id)->first();

        if (! $notification) {
            abort(404, 'Notification not found.');
        }

        $notification->markAsRead();

        if ($request->wantsJson()) {
            return response()->json([
                'success' => true,
                'unread_count' => $user->unreadNotifications()->count(),
            ]);
        }

        return back()->with('status', 'Notification marked as read.');
    }

    /**
     * Mark all unread notifications as read.
     */
    public function markAllAsRead(Request $request): JsonResponse|RedirectResponse
    {
        $user = $request->user();

        $user->unreadNotifications()->update(['read_at' => now()]);

        if ($request->wantsJson()) {
            return response()->json([
                'success' => true,
                'unread_count' => 0,
            ]);
        }

        return back()->with('status', 'All notifications marked as read.');
    }
}

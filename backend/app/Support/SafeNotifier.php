<?php

namespace App\Support;

use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\Log;

class SafeNotifier
{
    /**
     * Dispatch a notification without letting external mail/broadcast failures break user actions.
     */
    public static function send(mixed $notifiable, Notification $notification): void
    {
        if (! $notifiable || ! method_exists($notifiable, 'notify')) {
            return;
        }

        try {
            $notifiable->notify($notification);
        } catch (\Throwable $e) {
            Log::warning('Notification delivery error handled gracefully: ' . $e->getMessage(), [
                'notification' => $notification::class,
                'notifiable_id' => $notifiable->id ?? null,
            ]);
        }
    }
}

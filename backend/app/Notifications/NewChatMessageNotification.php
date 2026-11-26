<?php

namespace App\Notifications;

use App\Models\Chat;
use App\Models\ChatUserPreference;
use App\Models\Message;
use App\Services\Chat\ChatAuthorizationService;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;

class NewChatMessageNotification extends Notification
{
    use Queueable;

    public function __construct(
        public Message $message,
        public Chat $chat
    ) {
        $this->message->loadMissing(['sender:id,name,email', 'chat.project']);
    }

    /**
     * Determine notification channels.
     * Revalidates recipient eligibility and respects conversation muting preferences.
     *
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        /** @var \App\Models\User $notifiable */
        $authService = app(ChatAuthorizationService::class);

        // Revalidate recipient eligibility at delivery time
        if (! $authService->canAccessChat($notifiable, $this->chat)) {
            return [];
        }

        // Respect conversation muting preferences
        $isMuted = ChatUserPreference::query()
            ->where('chat_id', $this->chat->id)
            ->where('user_id', $notifiable->id)
            ->where('is_muted', true)
            ->exists();

        if ($isMuted) {
            return [];
        }

        return ['database'];
    }

    /**
     * Get the array representation of the notification for database storage.
     *
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        $senderName = $this->message->sender?->name ?? 'System';
        $projectTitle = $this->chat->project?->title ?? 'Event';

        $title = match ($this->chat->type) {
            Chat::TYPE_EVENT => "{$projectTitle} • Event Coordination",
            Chat::TYPE_COMMITTEE => "{$projectTitle} • " . ($this->chat->committee?->name ?? 'Committee'),
            Chat::TYPE_DIRECT => "Direct Message from {$senderName}",
            default => $projectTitle,
        };

        $preview = $this->message->body;
        if (empty($preview) && $this->message->attachment_name) {
            $preview = "Shared a file: {$this->message->attachment_name}";
        }

        return [
            'type' => 'chat_message',
            'chat_id' => $this->chat->id,
            'chat_type' => $this->chat->type,
            'project_id' => $this->chat->project_id,
            'message_id' => $this->message->id,
            'sender_id' => $this->message->sender_id,
            'sender_name' => $senderName,
            'title' => $title,
            'body' => $preview,
            'url' => route('messages.index', [
                'projectId' => $this->chat->project_id,
                'conversation' => $this->chat->id,
            ]),
        ];
    }
}

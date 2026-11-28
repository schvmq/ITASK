<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class MessagesRead implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public int $chatId,
        public int $userId,
        public ?int $lastReadMessageId,
        public string $readAt,
        public string $userName
    ) {}

    public function broadcastOn(): array
    {
        $channels = [];

        try {
            $chat = \App\Models\Chat::find($this->chatId);
            if ($chat) {
                $service = app(\App\Services\Chat\ChatAuthorizationService::class);
                foreach ($service->getEligibleParticipants($chat) as $participant) {
                    $channels[] = new PrivateChannel('user.' . $participant->id);
                }
            }
        } catch (\Throwable $e) {
            report($e);
        }

        return $channels;
    }

    public function broadcastAs(): string
    {
        return 'MessagesRead';
    }

    public function broadcastWith(): array
    {
        return [
            'chat_id' => $this->chatId,
            'conversation_id' => $this->chatId,
            'user_id' => $this->userId,
            'user_name' => $this->userName,
            'last_read_message_id' => $this->lastReadMessageId,
            'read_at' => $this->readAt,
        ];
    }
}

<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class UserTyping implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public int $chatId,
        public int $userId,
        public string $userName,
        public bool $isTyping = true
    ) {}

    public function broadcastOn(): array
    {
        $channels = [];

        try {
            $chat = \App\Models\Chat::find($this->chatId);
            if ($chat) {
                $service = app(\App\Services\Chat\ChatAuthorizationService::class);
                foreach ($service->getEligibleParticipants($chat) as $participant) {
                    if ((int) $participant->id !== (int) $this->userId) {
                        $channels[] = new PrivateChannel('user.' . $participant->id);
                    }
                }
            }
        } catch (\Throwable $e) {
            report($e);
        }

        return $channels;
    }

    public function broadcastAs(): string
    {
        return 'UserTyping';
    }

    public function broadcastWith(): array
    {
        return [
            'chat_id' => $this->chatId,
            'conversation_id' => $this->chatId,
            'id' => $this->userId,
            'user_id' => $this->userId,
            'name' => $this->userName,
            'is_typing' => $this->isTyping,
        ];
    }
}

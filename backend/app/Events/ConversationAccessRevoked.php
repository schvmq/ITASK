<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ConversationAccessRevoked implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public int $chatId,
        public int $userId,
        public ?int $projectId = null,
        public string $reason = 'designation_revoked'
    ) {}

    public function broadcastOn(): array
    {
        return [
            new PrivateChannel('user.' . $this->userId),
        ];
    }

    public function broadcastAs(): string
    {
        return 'ConversationAccessRevoked';
    }

    public function broadcastWith(): array
    {
        return [
            'chat_id' => $this->chatId,
            'conversation_id' => $this->chatId,
            'user_id' => $this->userId,
            'project_id' => $this->projectId,
            'reason' => $this->reason,
            'timestamp' => now()->timestamp,
        ];
    }
}

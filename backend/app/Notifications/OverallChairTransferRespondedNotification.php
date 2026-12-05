<?php

namespace App\Notifications;

use App\Models\Project;
use App\Models\ProjectLeaderTransfer;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class OverallChairTransferRespondedNotification extends Notification
{
    use Queueable;

    public function __construct(
        public Project $project,
        public ProjectLeaderTransfer $transfer,
        public User $recipient,
        public string $action // 'accepted' or 'declined'
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $url = route('projects.show', $this->project->id);
        $verb = $this->action === 'accepted' ? 'accepted' : 'declined';

        return (new MailMessage)
            ->subject("[ITASK] Leadership Transfer {$this->action}: {$this->project->title}")
            ->greeting("Hello {$notifiable->name},")
            ->line("{$this->recipient->name} has {$verb} the invitation to become the Chairperson of \"{$this->project->title}\".")
            ->action('View Event', $url);
    }

    public function toArray(object $notifiable): array
    {
        $verb = $this->action === 'accepted' ? 'accepted' : 'declined';

        return [
            'type' => 'overall_chair_transfer_responded',
            'title' => 'Event Chairperson Transfer ' . ucfirst($verb),
            'message' => "{$this->recipient->name} has {$verb} the Chairperson transfer for \"{$this->project->title}\".",
            'project_id' => $this->project->id,
            'transfer_id' => $this->transfer->id,
            'action' => $this->action,
            'url' => route('projects.show', $this->project->id),
        ];
    }
}

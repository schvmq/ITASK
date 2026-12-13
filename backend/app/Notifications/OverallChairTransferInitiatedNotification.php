<?php

namespace App\Notifications;

use App\Models\Project;
use App\Models\ProjectLeaderTransfer;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class OverallChairTransferInitiatedNotification extends Notification
{
    use Queueable;

    public function __construct(
        public Project $project,
        public ProjectLeaderTransfer $transfer,
        public User $initiator
    ) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $url = route('projects.show', $this->project->id);

        return (new MailMessage)
            ->subject("[ITASK] Leadership Transfer Invitation: {$this->project->title}")
            ->greeting("Hello {$notifiable->name},")
            ->line("{$this->initiator->name} has invited you to take over as the Chairperson for the event \"{$this->project->title}\".")
            ->action('Review Invitation', $url)
            ->line('You may accept or decline this invitation in the event workspace.');
    }

    public function toArray(object $notifiable): array
    {
        return [
            'type' => 'overall_chair_transfer_initiated',
            'title' => 'Event Chairperson Transfer Invitation',
            'message' => "{$this->initiator->name} invited you to become the Chairperson of \"{$this->project->title}\".",
            'project_id' => $this->project->id,
            'transfer_id' => $this->transfer->id,
            'url' => route('projects.show', $this->project->id),
        ];
    }
}

<?php

namespace App\Notifications;

use App\Models\Activity;
use App\Models\Committee;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class TaskReminderNotification extends Notification
{
    use Queueable;

    public function __construct(
        public Task $task,
        public Activity $activity,
        public Committee $committee,
        public Project $project,
        public User $sender,
        public ?string $customMessage = null
    ) {}

    /**
     * Get the notification's delivery channels.
     *
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['database', 'mail'];
    }

    /**
     * Get the mail representation of the notification.
     */
    public function toMail(object $notifiable): MailMessage
    {
        $dueDateText = $this->task->due_date ? $this->task->due_date->format('M d, Y') : 'No deadline set';
        $url = route('projects.committees.activities.show', [
            'project' => $this->project->id,
            'committee' => $this->committee->id,
            'activity' => $this->activity->id,
        ]);

        $defaultMessage = 'You have an assigned task that needs your attention. Please start or update your progress.';
        $hasCustom = filled(trim((string) $this->customMessage));
        $effectiveMessage = $hasCustom ? trim((string) $this->customMessage) : $defaultMessage;

        $mail = (new MailMessage)
            ->subject("[ITASK] Task Reminder: {$this->task->title}")
            ->greeting("Hello {$notifiable->name},")
            ->line("You have received a task reminder from {$this->sender->name}.")
            ->line("**Event:** {$this->project->title}")
            ->line("**Committee:** {$this->committee->name}")
            ->line("**Deliverable:** {$this->activity->title}")
            ->line("**Task:** {$this->task->title}")
            ->line("**Due Date:** {$dueDateText}")
            ->line("**Status:** {$this->task->status}");

        if ($hasCustom) {
            $mail->line("**Message from {$this->sender->name}:** \"{$effectiveMessage}\"");
        } else {
            $mail->line($effectiveMessage);
        }

        return $mail->action('Open Deliverable in ITASK', $url)
            ->line('Please review and update your assigned task progress.');
    }

    /**
     * Get the array representation of the notification for database persistence.
     *
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        $defaultMessage = "Reminder from {$this->sender->name}: please check task '{$this->task->title}'.";
        $hasCustom = filled(trim((string) $this->customMessage));
        $displayMessage = $hasCustom ? trim((string) $this->customMessage) : $defaultMessage;

        return [
            'notification_type' => 'task_reminder',
            'title' => "Task Reminder: {$this->task->title}",
            'message' => $displayMessage,
            'custom_message' => $this->customMessage,
            'task_id' => $this->task->id,
            'activity_id' => $this->activity->id,
            'due_date' => $this->task->due_date?->format('Y-m-d'),
            'sender' => [
                'id' => $this->sender->id,
                'name' => $this->sender->name,
                'email' => $this->sender->email,
            ],
            'project' => [
                'id' => $this->project->id,
                'title' => $this->project->title,
            ],
            'committee' => [
                'id' => $this->committee->id,
                'name' => $this->committee->name,
            ],
            'activity' => [
                'id' => $this->activity->id,
                'title' => $this->activity->title,
            ],
            'task' => [
                'id' => $this->task->id,
                'title' => $this->task->title,
                'due_date' => $this->task->due_date?->format('M d, Y'),
                'status' => $this->task->status,
            ],
            'action_url' => route('projects.committees.activities.show', [
                'project' => $this->project->id,
                'committee' => $this->committee->id,
                'activity' => $this->activity->id,
            ]),
        ];
    }
}

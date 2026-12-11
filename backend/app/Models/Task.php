<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Task extends Model
{
    use HasFactory;

    public const STATUS_TO_DO = 'To Do';
    public const STATUS_TODO = self::STATUS_TO_DO;
    public const STATUS_IN_PROGRESS = 'In Progress';
    public const STATUS_UNDER_REVIEW = 'Under Review';
    public const STATUS_RETURNED = 'Returned';
    public const STATUS_COMPLETED = 'Completed';

    public const STATUSES = [
        self::STATUS_TO_DO,
        self::STATUS_IN_PROGRESS,
        self::STATUS_UNDER_REVIEW,
        self::STATUS_RETURNED,
        self::STATUS_COMPLETED,
    ];

    /**
     * Display sort priority for task statuses:
     * Completed > Under Review > In Progress > Returned > To Do.
     */
    public static function statusSortRank(?string $status): int
    {
        return match ($status) {
            self::STATUS_COMPLETED => 0,
            self::STATUS_UNDER_REVIEW => 1,
            self::STATUS_IN_PROGRESS => 2,
            self::STATUS_RETURNED => 3,
            self::STATUS_TO_DO => 4,
            default => 5,
        };
    }

    protected $fillable = [
        'activity_id',
        'assigned_to',
        'title',
        'normalized_title',
        'description',
        'status',
        'started_at',
        'priority',
        'due_date',
        'requires_review',
    ];

    public static function normalizeTitle(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $collapsed = preg_replace('/\s+/u', ' ', trim($value));
        $normalized = mb_strtolower($collapsed ?? '');

        return $normalized === '' ? null : $normalized;
    }

    protected function casts(): array
    {
        return [
            'due_date' => 'date',
            'started_at' => 'datetime',
            'requires_review' => 'boolean',
        ];
    }

    public function activity(): BelongsTo
    {
        return $this->belongsTo(Activity::class);
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function assignees(): \Illuminate\Database\Eloquent\Relations\BelongsToMany
    {
        return $this->belongsToMany(User::class, 'task_assignees')->withTimestamps();
    }

    public function messages(): HasMany
    {
        return $this->hasMany(Message::class);
    }

    public function checklistItems(): HasMany
    {
        return $this->hasMany(ChecklistItem::class)->orderBy('order')->orderBy('id');
    }

    public function evidences(): HasMany
    {
        return $this->hasMany(TaskEvidence::class);
    }

    public function skillRequirements(): HasMany
    {
        return $this->hasMany(TaskSkillRequirement::class, 'task_id');
    }

    /**
     * Check whether any checklist item (subtask) on this task is still incomplete.
     */
    public function hasIncompleteChecklistItems(): bool
    {
        return $this->checklistItems()->where('is_completed', false)->exists();
    }

    /**
     * Reopen a standard completed task back to In Progress when work remains incomplete,
     * and reopen its parent deliverable if it had been Marked Completed or Under Review.
     */
    public function reopenToInProgressIfIncomplete(): bool
    {
        if ($this->status !== self::STATUS_COMPLETED || $this->requires_review) {
            return false;
        }

        $updated = $this->update(['status' => self::STATUS_IN_PROGRESS]);
        if ($updated) {
            $this->activity?->reopenToInProgressIfIncomplete();
        }

        return $updated;
    }

    protected static function booted(): void
    {
        static::saving(function (Task $task) {
            $task->normalized_title = self::normalizeTitle($task->title);
            if ($task->started_at === null && $task->status !== self::STATUS_TO_DO) {
                $task->started_at = now();
            }
        });

        static::saved(function (Task $task) {
            $projectId = $task->activity?->project_id;
            if ($projectId) {
                \App\Services\ProjectProgressService::clearProjectProgressCache($projectId);
            }
        });

        static::deleted(function (Task $task) {
            $projectId = $task->activity?->project_id;
            if ($projectId) {
                \App\Services\ProjectProgressService::clearProjectProgressCache($projectId);
            }
        });
    }
}

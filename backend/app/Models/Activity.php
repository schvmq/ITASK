<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Activity extends Model
{
    use HasFactory;

    public const STATUS_TO_DO = 'To Do';
    public const STATUS_TODO = self::STATUS_TO_DO;
    public const STATUS_IN_PROGRESS = 'In Progress';
    public const STATUS_UNDER_REVIEW = 'Under Review';
    public const STATUS_RETURNED = 'Returned';
    /** Alias kept for backward compatibility. Use STATUS_RETURNED for all new code. */
    public const STATUS_RETURNED_FOR_REVISION = self::STATUS_RETURNED;
    public const STATUS_COMPLETED = 'Completed';

    public const STATUSES = [
        self::STATUS_TO_DO,
        self::STATUS_IN_PROGRESS,
        self::STATUS_UNDER_REVIEW,
        self::STATUS_RETURNED,
        self::STATUS_COMPLETED,
    ];

    protected $fillable = [
        'project_id',
        'committee_id',
        'created_by',
        'title',
        'description',
        'status',
        'start_date',
        'due_date',
        'submission_notes',
        'review_feedback',
        'reviewed_by',
        'reviewed_at',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'date',
            'due_date' => 'date',
            'reviewed_at' => 'datetime',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function committee(): BelongsTo
    {
        return $this->belongsTo(Committee::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function tasks(): HasMany
    {
        return $this->hasMany(Task::class);
    }

    public function skillRequirements(): HasMany
    {
        return $this->hasMany(DeliverableSkillRequirement::class, 'activity_id');
    }

    public function deliverableSkillRequirements(): HasMany
    {
        return $this->skillRequirements();
    }

    protected static function booted(): void
    {
        static::saved(function (Activity $activity) {
            if ($activity->project_id) {
                \App\Services\ProjectProgressService::clearProjectProgressCache($activity->project_id);
            }
        });

        static::deleted(function (Activity $activity) {
            if ($activity->project_id) {
                \App\Services\ProjectProgressService::clearProjectProgressCache($activity->project_id);
            }
        });
    }
}

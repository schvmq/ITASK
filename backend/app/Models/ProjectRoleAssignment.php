<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProjectRoleAssignment extends Model
{
    use HasFactory;

    public const ROLE_PROJECT_LEADER = 'Project Leader';
    public const ROLE_PROJECT_COMMITTEE = 'Project Committee';
    public const ROLE_COMMITTEE_STAFF = 'Committee Staff';

    public const ROLE_PROJECT_STAFF = 'Project Staff';
    public const ROLE_PROJECT_MEMBER = 'Project Member';

    public const ROLES = [
        self::ROLE_PROJECT_LEADER,
        self::ROLE_PROJECT_COMMITTEE,
        self::ROLE_COMMITTEE_STAFF,
        self::ROLE_PROJECT_STAFF,
        self::ROLE_PROJECT_MEMBER,
    ];

    protected $fillable = [
        'project_id',
        'user_id',
        'committee_id',
        'role',
    ];

    protected static function booted(): void
    {
        static::saved(function ($assignment) {
            if (class_exists(\Illuminate\Support\Once::class)) {
                \Illuminate\Support\Once::flush();
            }

            try {
                if ($assignment->user_id && $assignment->project_id) {
                    app(\App\Services\Chat\ChatAuthorizationService::class)->syncAndRevokeInaccessibleConversations(
                        $assignment->user_id,
                        $assignment->project_id
                    );
                }
            } catch (\Throwable $e) {
                report($e);
            }
        });

        static::deleted(function ($assignment) {
            if (class_exists(\Illuminate\Support\Once::class)) {
                \Illuminate\Support\Once::flush();
            }

            try {
                if ($assignment->user_id && $assignment->project_id) {
                    app(\App\Services\Chat\ChatAuthorizationService::class)->syncAndRevokeInaccessibleConversations(
                        $assignment->user_id,
                        $assignment->project_id
                    );
                }
            } catch (\Throwable $e) {
                report($e);
            }
        });
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function committee(): BelongsTo
    {
        return $this->belongsTo(Committee::class);
    }

    public function isLeader(): bool
    {
        return $this->role === self::ROLE_PROJECT_LEADER;
    }

    public function isStaff(): bool
    {
        return in_array($this->role, [self::ROLE_PROJECT_COMMITTEE, self::ROLE_PROJECT_STAFF], true);
    }

    public function isMember(): bool
    {
        return in_array($this->role, [self::ROLE_COMMITTEE_STAFF, self::ROLE_PROJECT_MEMBER], true);
    }
}

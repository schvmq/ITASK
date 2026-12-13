<?php

namespace App\Models;

use App\Services\Authorization\RoleRegistry;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProjectRoleAssignment extends Model
{
    use HasFactory;

    public const ROLE_CHAIRPERSON = RoleRegistry::ROLE_CHAIRPERSON;
    public const ROLE_COMMITTEE_CHAIR = RoleRegistry::ROLE_COMMITTEE_CHAIR;
    public const ROLE_MEMBER = RoleRegistry::ROLE_MEMBER;

    // Backward-compatible constant aliases mapped to canonical values
    public const ROLE_PROJECT_LEADER = RoleRegistry::ROLE_CHAIRPERSON;
    public const ROLE_PROJECT_COMMITTEE = RoleRegistry::ROLE_COMMITTEE_CHAIR;
    public const ROLE_COMMITTEE_STAFF = RoleRegistry::ROLE_MEMBER;
    public const ROLE_PROJECT_STAFF = RoleRegistry::ROLE_COMMITTEE_CHAIR;
    public const ROLE_PROJECT_MEMBER = RoleRegistry::ROLE_MEMBER;

    public const ROLES = RoleRegistry::PROJECT_ROLES;

    protected $fillable = [
        'project_id',
        'user_id',
        'committee_id',
        'role',
    ];

    protected static function booted(): void
    {
        static::saving(function (ProjectRoleAssignment $assignment) {
            if ($assignment->role !== null) {
                $assignment->role = RoleRegistry::normalizeRole($assignment->role) ?? $assignment->role;
            }
        });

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
        return RoleRegistry::normalizeRole($this->role) === RoleRegistry::ROLE_CHAIRPERSON;
    }

    public function isChairperson(): bool
    {
        return $this->isLeader();
    }

    public function isStaff(): bool
    {
        return RoleRegistry::normalizeRole($this->role) === RoleRegistry::ROLE_COMMITTEE_CHAIR;
    }

    public function isCommitteeChair(): bool
    {
        return $this->isStaff();
    }

    public function isMember(): bool
    {
        return RoleRegistry::normalizeRole($this->role) === RoleRegistry::ROLE_MEMBER;
    }
}

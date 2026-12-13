<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Project extends Model
{
    use HasFactory, SoftDeletes;

    public const STATUS_PLANNING = 'Planning';
    public const STATUS_ACTIVE = 'Active';
    public const STATUS_COMPLETED = 'Completed';
    public const STATUS_ARCHIVED = 'Archived';

    public const STATUSES = [
        self::STATUS_PLANNING,
        self::STATUS_ACTIVE,
        self::STATUS_COMPLETED,
        self::STATUS_ARCHIVED,
    ];

    protected $fillable = [
        'title',
        'normalized_title',
        'so_number',
        'normalized_so_number',
        'description',
        'status',
        'join_code',
        'created_by',
        'start_date',
        'end_date',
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

    public static function normalizeSoNumber(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $collapsed = preg_replace('/\s+/u', ' ', trim($value));
        $normalized = mb_strtolower($collapsed ?? '');

        return $normalized === '' ? null : $normalized;
    }

    protected static function booted(): void
    {
        static::creating(function (Project $project) {
            if (empty($project->join_code)) {
                $project->join_code = self::generateUniqueJoinCode();
            } else {
                $project->join_code = strtoupper(trim($project->join_code));
            }
        });

        static::saving(function (Project $project) {
            $project->normalized_title = self::normalizeTitle($project->title);
            $project->normalized_so_number = self::normalizeSoNumber($project->so_number);
        });
    }

    /**
     * Generate a readable, unique event invitation code (e.g. EVT-7K3M9P).
     */
    public static function generateUniqueJoinCode(): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        do {
            $suffix = '';
            for ($i = 0; $i < 6; $i++) {
                $suffix .= $alphabet[random_int(0, strlen($alphabet) - 1)];
            }
            $code = 'EVT-' . $suffix;
        } while (static::withTrashed()->where('join_code', $code)->exists());

        return $code;
    }

    protected function casts(): array
    {
        return [
            'start_date' => 'date',
            'end_date' => 'date',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function roleAssignments(): HasMany
    {
        return $this->hasMany(ProjectRoleAssignment::class);
    }

    public function committees(): HasMany
    {
        return $this->hasMany(Committee::class);
    }

    public function activities(): HasMany
    {
        return $this->hasMany(Activity::class);
    }

    public function approvalDocuments(): HasMany
    {
        return $this->hasMany(ProjectApprovalDocument::class);
    }

    public function leaderAssignment(): HasOne
    {
        return $this->hasOne(ProjectRoleAssignment::class)
            ->where('role', ProjectRoleAssignment::ROLE_PROJECT_LEADER);
    }

    public function chat(): HasOne
    {
        return $this->hasOne(Chat::class)->where('type', Chat::TYPE_EVENT);
    }

    public function chats(): HasMany
    {
        return $this->hasMany(Chat::class);
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'project_role_assignments', 'project_id', 'user_id')->distinct();
    }

    public function coChairDesignations(): HasMany
    {
        return $this->hasMany(CoChairDesignation::class);
    }

    public function eventCoChairDesignations(): HasMany
    {
        return $this->hasMany(CoChairDesignation::class)->whereNull('committee_id');
    }

    public function eventCoChairs(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'co_chair_designations', 'project_id', 'user_id')
            ->wherePivotNull('committee_id')
            ->withTimestamps();
    }

    public function leaderTransfers(): HasMany
    {
        return $this->hasMany(ProjectLeaderTransfer::class);
    }

    public function pendingLeaderTransfer(): HasOne
    {
        return $this->hasOne(ProjectLeaderTransfer::class)->where('status', ProjectLeaderTransfer::STATUS_PENDING);
    }
}

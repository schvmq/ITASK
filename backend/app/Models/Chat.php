<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Collection;

class Chat extends Model
{
    use HasFactory, SoftDeletes;

    public const TYPE_EVENT = 'event';
    public const TYPE_COMMITTEE = 'committee';
    public const TYPE_DIRECT = 'direct';

    public const TYPES = [
        self::TYPE_EVENT,
        self::TYPE_COMMITTEE,
        self::TYPE_DIRECT,
    ];

    /**
     * Requirement 1.3: New members see full history toggle.
     */
    public const NEW_MEMBERS_SEE_HISTORY = true;

    /**
     * Requirement 1.4: Project retention period in days.
     */
    public const PROJECT_RETENTION_DAYS = 30;

    protected $fillable = [
        'project_id',
        'type',
        'name',
        'avatar_path',
        'committee_id',
        'direct_user1_id',
        'direct_user2_id',
        'archived_at',
    ];

    protected function casts(): array
    {
        return [
            'archived_at' => 'datetime',
            'deleted_at' => 'datetime',
            'direct_user1_id' => 'integer',
            'direct_user2_id' => 'integer',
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

    public function directUser1(): BelongsTo
    {
        return $this->belongsTo(User::class, 'direct_user1_id');
    }

    public function directUser2(): BelongsTo
    {
        return $this->belongsTo(User::class, 'direct_user2_id');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(Message::class);
    }

    public function latestMessage(): HasOne
    {
        return $this->hasOne(Message::class)->latestOfMany();
    }

    public function readStates(): HasMany
    {
        return $this->hasMany(ChatReadState::class);
    }

    public function preferences(): HasMany
    {
        return $this->hasMany(ChatUserPreference::class);
    }

    public function isEvent(): bool
    {
        return $this->type === self::TYPE_EVENT;
    }

    public function isCommittee(): bool
    {
        return $this->type === self::TYPE_COMMITTEE;
    }

    public function isDirect(): bool
    {
        return $this->type === self::TYPE_DIRECT;
    }

    public function getAvatarUrlAttribute(): ?string
    {
        if (! $this->avatar_path) {
            return null;
        }

        $version = $this->updated_at?->timestamp ?? time();

        return route('chat.avatar', ['chat' => $this->id]) . '?v=' . $version;
    }

    /**
     * Scope to find the active Event Group Chat for a project.
     */
    public function scopeForEvent(Builder $query, int $projectId): Builder
    {
        return $query->where('project_id', $projectId)
            ->where('type', self::TYPE_EVENT);
    }

    /**
     * Scope to find the active Committee Group Chat for a committee.
     */
    public function scopeForCommittee(Builder $query, int $projectId, int $committeeId): Builder
    {
        return $query->where('project_id', $projectId)
            ->where('committee_id', $committeeId)
            ->where('type', self::TYPE_COMMITTEE);
    }

    /**
     * Scope to find a direct conversation between two users in a project.
     */
    public function scopeDirectBetween(Builder $query, int $projectId, int $userA, int $userB): Builder
    {
        $min = min($userA, $userB);
        $max = max($userA, $userB);

        return $query->where('project_id', $projectId)
            ->where('type', self::TYPE_DIRECT)
            ->where('direct_user1_id', $min)
            ->where('direct_user2_id', $max);
    }

    /**
     * Get the other user in a direct conversation.
     */
    public function getOtherDirectUser(int $currentUserId): ?User
    {
        if (! $this->isDirect()) {
            return null;
        }

        if ((int) $this->direct_user1_id === $currentUserId) {
            return $this->relationLoaded('directUser2') ? $this->directUser2 : $this->directUser2()->first();
        }

        if ((int) $this->direct_user2_id === $currentUserId) {
            return $this->relationLoaded('directUser1') ? $this->directUser1 : $this->directUser1()->first();
        }

        return null;
    }

    /**
     * Determine if the chat / project is currently archived.
     */
    public function isArchived(): bool
    {
        if ($this->archived_at !== null) {
            return true;
        }

        $project = $this->relationLoaded('project') ? $this->project : $this->project()->first();

        return $project && $project->status === Project::STATUS_ARCHIVED;
    }

    /**
     * Check if user is the effective Overall Chair of the conversation's project.
     */
    public function isLeader(int $userId): bool
    {
        $project = $this->relationLoaded('project') ? $this->project : $this->project()->first();

        if (! $project) {
            return false;
        }

        $user = User::find($userId);
        if (! $user) {
            return false;
        }

        return app(\App\Services\Chat\ChatAuthorizationService::class)->isEffectiveOverallChair($user, $project);
    }

    /**
     * Get all currently eligible participants for this specific conversation.
     * Delegates to centralized ChatAuthorizationService to maintain single source of truth.
     */
    public function getActiveMembers(): Collection
    {
        return app(\App\Services\Chat\ChatAuthorizationService::class)->getEligibleParticipants($this);
    }

    /**
     * Check whether a user is an authorized active participant of this conversation.
     * Delegates to centralized ChatAuthorizationService to maintain single source of truth.
     */
    public function hasActiveMember(int $userId): bool
    {
        $user = User::find($userId);
        if (! $user) {
            return false;
        }

        return app(\App\Services\Chat\ChatAuthorizationService::class)->canAccessChat($user, $this);
    }
}

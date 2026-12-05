<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Committee extends Model
{
    use HasFactory;

    protected $fillable = [
        'project_id',
        'name',
        'description',
    ];

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function roleAssignments(): HasMany
    {
        return $this->hasMany(ProjectRoleAssignment::class);
    }

    public function staffAssignment(): HasOne
    {
        return $this->hasOne(ProjectRoleAssignment::class)
            ->whereIn('role', [
                ProjectRoleAssignment::ROLE_PROJECT_COMMITTEE,
                ProjectRoleAssignment::ROLE_PROJECT_STAFF,
            ]);
    }

    public function memberAssignments(): HasMany
    {
        return $this->hasMany(ProjectRoleAssignment::class)
            ->whereIn('role', [
                ProjectRoleAssignment::ROLE_COMMITTEE_STAFF,
                ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
            ]);
    }

    public function activities(): HasMany
    {
        return $this->hasMany(Activity::class);
    }

    public function coChairDesignations(): HasMany
    {
        return $this->hasMany(CoChairDesignation::class);
    }

    public function coChairs(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'co_chair_designations', 'committee_id', 'user_id')
            ->withTimestamps();
    }

    public function chat(): HasOne
    {
        return $this->hasOne(Chat::class)->where('type', Chat::TYPE_COMMITTEE);
    }

    protected static function booted(): void
    {
        static::deleted(function (Committee $committee) {
            $chat = Chat::where('committee_id', $committee->id)->where('type', Chat::TYPE_COMMITTEE)->first();
            if ($chat) {
                $service = app(\App\Services\Chat\ChatAuthorizationService::class);
                $participants = $service->getEligibleParticipants($chat);
                $chat->delete();

                foreach ($participants as $participant) {
                    $event = new \App\Events\ConversationAccessRevoked(
                        $chat->id,
                        $participant->id,
                        $committee->project_id,
                        'committee_deleted'
                    );

                    $safeBroadcast = function () use ($event) {
                        try {
                            broadcast($event);
                        } catch (\Throwable $e) {
                            report($e);
                        }
                    };

                    if (\Illuminate\Support\Facades\DB::transactionLevel() > 0) {
                        \Illuminate\Support\Facades\DB::afterCommit($safeBroadcast);
                    } else {
                        $safeBroadcast();
                    }
                }
            }
        });
    }
}

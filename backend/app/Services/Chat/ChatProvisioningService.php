<?php

namespace App\Services\Chat;

use App\Models\Chat;
use App\Models\Committee;
use App\Models\Project;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class ChatProvisioningService
{
    public function __construct(
        protected ?ChatAuthorizationService $authService = null
    ) {
        $this->authService = $this->authService ?? app(ChatAuthorizationService::class);
    }

    /**
     * Get or create the unique active Event Group Chat for a project.
     * Concurrency-safe and idempotent.
     */
    public function getOrCreateEventChat(Project $project): Chat
    {
        // 1. Quick check for existing active event chat
        $existing = Chat::query()
            ->where('project_id', $project->id)
            ->where('type', Chat::TYPE_EVENT)
            ->whereNull('deleted_at')
            ->first();

        if ($existing) {
            return $existing;
        }

        // 2. Concurrency-safe atomic creation
        try {
            return DB::transaction(function () use ($project) {
                // Lock project row to serialize provisioning for this event
                Project::query()
                    ->where('id', $project->id)
                    ->lockForUpdate()
                    ->first();

                // Re-check inside transaction lock
                $chat = Chat::query()
                    ->where('project_id', $project->id)
                    ->where('type', Chat::TYPE_EVENT)
                    ->whereNull('deleted_at')
                    ->first();

                if ($chat) {
                    return $chat;
                }

                return Chat::create([
                    'project_id' => $project->id,
                    'type' => Chat::TYPE_EVENT,
                    'committee_id' => null,
                    'direct_user1_id' => null,
                    'direct_user2_id' => null,
                ]);
            });
        } catch (QueryException $e) {
            // PostgreSQL unique constraint conflict recovery (code 23505)
            if ($e->getCode() === '23505' || str_contains($e->getMessage(), 'chats_event_active_unique')) {
                return Chat::query()
                    ->where('project_id', $project->id)
                    ->where('type', Chat::TYPE_EVENT)
                    ->whereNull('deleted_at')
                    ->firstOrFail();
            }

            throw $e;
        }
    }

    /**
     * Get or create the unique active Committee Group Chat for a committee.
     * Concurrency-safe and idempotent.
     */
    public function getOrCreateCommitteeChat(Project $project, Committee $committee): Chat
    {
        // Validate committee ownership by project
        if ((int) $committee->project_id !== (int) $project->id) {
            throw new InvalidArgumentException(
                "Committee [{$committee->id}] does not belong to Project [{$project->id}]."
            );
        }

        // 1. Quick check for existing active committee chat
        $existing = Chat::query()
            ->where('project_id', $project->id)
            ->where('committee_id', $committee->id)
            ->where('type', Chat::TYPE_COMMITTEE)
            ->whereNull('deleted_at')
            ->first();

        if ($existing) {
            return $existing;
        }

        // 2. Concurrency-safe atomic creation
        try {
            return DB::transaction(function () use ($project, $committee) {
                // Lock committee row to serialize provisioning for this committee
                Committee::query()
                    ->where('id', $committee->id)
                    ->lockForUpdate()
                    ->first();

                // Re-check inside lock
                $chat = Chat::query()
                    ->where('project_id', $project->id)
                    ->where('committee_id', $committee->id)
                    ->where('type', Chat::TYPE_COMMITTEE)
                    ->whereNull('deleted_at')
                    ->first();

                if ($chat) {
                    return $chat;
                }

                return Chat::create([
                    'project_id' => $project->id,
                    'type' => Chat::TYPE_COMMITTEE,
                    'committee_id' => $committee->id,
                    'direct_user1_id' => null,
                    'direct_user2_id' => null,
                ]);
            });
        } catch (QueryException $e) {
            if ($e->getCode() === '23505' || str_contains($e->getMessage(), 'chats_committee_active_unique')) {
                return Chat::query()
                    ->where('project_id', $project->id)
                    ->where('committee_id', $committee->id)
                    ->where('type', Chat::TYPE_COMMITTEE)
                    ->whereNull('deleted_at')
                    ->firstOrFail();
            }

            throw $e;
        }
    }

    /**
     * Get or create the unique active Direct Conversation between two personnel in a project.
     * Concurrency-safe and idempotent.
     */
    public function getOrCreateDirectChat(Project $project, int|User $user1, int|User $user2): Chat
    {
        $id1 = $user1 instanceof User ? $user1->id : (int) $user1;
        $id2 = $user2 instanceof User ? $user2->id : (int) $user2;

        if ($id1 === $id2) {
            throw new InvalidArgumentException('Direct conversation requires two distinct users.');
        }

        $user1Model = $user1 instanceof User ? $user1 : User::find($id1);
        $user2Model = $user2 instanceof User ? $user2 : User::find($id2);

        if (! $user1Model || ! $user2Model) {
            throw new InvalidArgumentException('Both users must exist to create a direct conversation.');
        }

        // Enforce same-event eligibility at the service level
        if (! $this->authService->canInitiateDirectChat($user1Model, $user2Model, $project)) {
            throw new \Illuminate\Auth\Access\AuthorizationException(
                'Users are not eligible for private messaging within this event.'
            );
        }

        // Store participants in normalized ascending order
        $minId = min($id1, $id2);
        $maxId = max($id1, $id2);

        // 1. Quick check for existing active direct conversation
        $existing = Chat::query()
            ->where('project_id', $project->id)
            ->where('type', Chat::TYPE_DIRECT)
            ->where('direct_user1_id', $minId)
            ->where('direct_user2_id', $maxId)
            ->whereNull('deleted_at')
            ->first();

        if ($existing) {
            return $existing;
        }

        // 2. Concurrency-safe atomic creation
        try {
            return DB::transaction(function () use ($project, $minId, $maxId) {
                // Lock parent project row to serialize direct conversation provisioning for this event
                Project::query()
                    ->where('id', $project->id)
                    ->lockForUpdate()
                    ->first();

                // Re-check inside lock
                $chat = Chat::query()
                    ->where('project_id', $project->id)
                    ->where('type', Chat::TYPE_DIRECT)
                    ->where('direct_user1_id', $minId)
                    ->where('direct_user2_id', $maxId)
                    ->whereNull('deleted_at')
                    ->first();

                if ($chat) {
                    return $chat;
                }

                return Chat::create([
                    'project_id' => $project->id,
                    'type' => Chat::TYPE_DIRECT,
                    'committee_id' => null,
                    'direct_user1_id' => $minId,
                    'direct_user2_id' => $maxId,
                ]);
            });
        } catch (QueryException $e) {
            if ($e->getCode() === '23505' || str_contains($e->getMessage(), 'chats_direct_active_unique')) {
                return Chat::query()
                    ->where('project_id', $project->id)
                    ->where('type', Chat::TYPE_DIRECT)
                    ->where('direct_user1_id', $minId)
                    ->where('direct_user2_id', $maxId)
                    ->whereNull('deleted_at')
                    ->firstOrFail();
            }

            throw $e;
        }
    }
}

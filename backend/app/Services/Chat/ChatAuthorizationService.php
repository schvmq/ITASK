<?php

namespace App\Services\Chat;

use App\Models\Chat;
use App\Models\CoChairDesignation;
use App\Models\Committee;
use App\Models\Message;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\User;
use App\Services\Authorization\RoleRegistry;
use Illuminate\Support\Collection;

class ChatAuthorizationService
{
    /**
     * Determine whether a user holds any active designation in the project.
     * Evaluates effective Overall Chair, role assignments, and co-chair designations.
     * System administrators without a qualifying designation do not belong to the event.
     */
    public function belongsToEvent(?User $user, Project $project): bool
    {
        if (!$user || $user->isAdmin()) {
            return false;
        }

        if ($this->isEffectiveOverallChair($user, $project)) {
            return true;
        }

        // Check if user has any active role assignment in the event
        if ($project->relationLoaded('roleAssignments')) {
            if ($project->roleAssignments->where('user_id', $user->id)->isNotEmpty()) {
                return true;
            }
        } else {
            $hasRole = ProjectRoleAssignment::query()
                ->where('project_id', $project->id)
                ->where('user_id', $user->id)
                ->exists();

            if ($hasRole) {
                return true;
            }
        }

        // Check if user has an event-level or committee-level co-chair designation
        if ($project->relationLoaded('coChairDesignations')) {
            return $project->coChairDesignations->where('user_id', $user->id)->isNotEmpty();
        }

        return CoChairDesignation::query()
            ->where('project_id', $project->id)
            ->where('user_id', $user->id)
            ->exists();
    }

    /**
     * Resolve the current effective Event Chairperson of the project.
     */
    public function getEffectiveOverallChair(Project $project): ?User
    {
        if ($project->relationLoaded('roleAssignments')) {
            $leaderAssignment = $project->roleAssignments->first(
                fn ($a) => $a->committee_id === null
                    && in_array($a->role, [RoleRegistry::ROLE_CHAIRPERSON, 'Project Leader'], true)
            );

            if ($leaderAssignment) {
                return $leaderAssignment->relationLoaded('user')
                    ? $leaderAssignment->user
                    : User::find($leaderAssignment->user_id);
            }

            if ($project->roleAssignments->isEmpty() && $project->created_by) {
                return $project->relationLoaded('creator') ? $project->creator : User::find($project->created_by);
            }

            return null;
        }

        $leaderAssignment = ProjectRoleAssignment::query()
            ->with('user')
            ->where('project_id', $project->id)
            ->whereIn('role', [RoleRegistry::ROLE_CHAIRPERSON, 'Project Leader'])
            ->whereNull('committee_id')
            ->first();

        if ($leaderAssignment) {
            return $leaderAssignment->user;
        }

        // Check if any role assignments exist for this project.
        // If role assignments exist, leadership was configured or revoked — do NOT restore creator privileges.
        $hasAnyRoleAssignments = ProjectRoleAssignment::query()
            ->where('project_id', $project->id)
            ->exists();

        // Fallback to project.created_by is ONLY allowed for raw legacy events with zero role assignments.
        if (!$hasAnyRoleAssignments && $project->created_by) {
            return $project->relationLoaded('creator') ? $project->creator : User::find($project->created_by);
        }

        return null;
    }

    /**
     * Determine whether a user is the current effective Chairperson of the project.
     */
    public function isEffectiveOverallChair(?User $user, Project $project): bool
    {
        if (!$user || $user->isAdmin()) {
            return false;
        }

        $effectiveChair = $this->getEffectiveOverallChair($project);

        return $effectiveChair !== null && (int) $effectiveChair->id === (int) $user->id;
    }

    /**
     * Determine whether a user is designated as an Event-level Co-Chair for the project.
     */
    public function isEventCoChair(?User $user, Project $project): bool
    {
        if (!$user || $user->isAdmin()) {
            return false;
        }

        if ($project->relationLoaded('coChairDesignations')) {
            return $project->coChairDesignations
                ->where('user_id', $user->id)
                ->whereNull('committee_id')
                ->isNotEmpty();
        }

        return CoChairDesignation::query()
            ->where('project_id', $project->id)
            ->where('user_id', $user->id)
            ->whereNull('committee_id')
            ->exists();
    }

    /**
     * Check if a user is a designated Committee Chair within the project.
     */
    public function isCommitteeChairpersonInEvent(?User $user, Project $project): bool
    {
        if (!$user || $user->isAdmin()) {
            return false;
        }

        if ($project->relationLoaded('roleAssignments')) {
            return $project->roleAssignments
                ->where('user_id', $user->id)
                ->whereIn('role', [
                    RoleRegistry::ROLE_COMMITTEE_CHAIR,
                    'Project Committee',
                    'Project Staff',
                ])
                ->isNotEmpty();
        }

        return ProjectRoleAssignment::query()
            ->where('project_id', $project->id)
            ->where('user_id', $user->id)
            ->whereIn('role', [
                RoleRegistry::ROLE_COMMITTEE_CHAIR,
                'Project Committee',
                'Project Staff',
            ])
            ->exists();
    }

    /**
     * Check if a user is the designated Committee Chair of a specific committee.
     */
    public function isCommitteeChairperson(?User $user, Committee $committee): bool
    {
        if (!$user || $user->isAdmin()) {
            return false;
        }

        if ($committee->relationLoaded('roleAssignments')) {
            return $committee->roleAssignments
                ->where('user_id', $user->id)
                ->whereIn('role', [
                    RoleRegistry::ROLE_COMMITTEE_CHAIR,
                    'Project Committee',
                    'Project Staff',
                ])
                ->isNotEmpty();
        }

        return ProjectRoleAssignment::query()
            ->where('committee_id', $committee->id)
            ->where('user_id', $user->id)
            ->whereIn('role', [
                RoleRegistry::ROLE_COMMITTEE_CHAIR,
                'Project Committee',
                'Project Staff',
            ])
            ->exists();
    }

    /**
     * Check if a user is a designated Co-Chair of a specific committee.
     */
    public function isCommitteeCoChair(?User $user, Committee $committee): bool
    {
        if (!$user || $user->isAdmin()) {
            return false;
        }

        if ($committee->relationLoaded('coChairDesignations')) {
            return $committee->coChairDesignations
                ->where('user_id', $user->id)
                ->isNotEmpty();
        }

        return CoChairDesignation::query()
            ->where('committee_id', $committee->id)
            ->where('user_id', $user->id)
            ->exists();
    }

    /**
     * Check if a user is a designated Member of a specific committee.
     */
    public function isCommitteeMember(?User $user, Committee $committee): bool
    {
        if (!$user || $user->isAdmin()) {
            return false;
        }

        if ($committee->relationLoaded('roleAssignments')) {
            return $committee->roleAssignments
                ->where('user_id', $user->id)
                ->whereIn('role', [
                    RoleRegistry::ROLE_MEMBER,
                    'Committee Staff',
                    'Project Member',
                ])
                ->isNotEmpty();
        }

        return ProjectRoleAssignment::query()
            ->where('committee_id', $committee->id)
            ->where('user_id', $user->id)
            ->whereIn('role', [
                RoleRegistry::ROLE_MEMBER,
                'Committee Staff',
                'Project Member',
            ])
            ->exists();
    }

    /**
     * Check if a user holds any valid designation in a specific committee
     * (Chairperson, Co-Chair, or Member).
     */
    public function isDesignatedInCommittee(?User $user, Committee $committee): bool
    {
        if (!$user) {
            return false;
        }

        return $this->isCommitteeChairperson($user, $committee)
            || $this->isCommitteeCoChair($user, $committee)
            || $this->isCommitteeMember($user, $committee);
    }

    /**
     * Determine whether a user can access the Event Group Chat.
     * Authorized: Current effective Overall Chair, Event-level Co-Chairs, AND Committee Chairpersons within that event.
     * Excluded: Committee Members, Committee-level Co-Chairs (without Event Co-Chair or Chair designation), unrelated events, admins without designation.
     */
    public function canAccessEventChat(?User $user, Project $project): bool
    {
        if (!$user) {
            return false;
        }

        return $this->isEffectiveOverallChair($user, $project)
            || $this->isEventCoChair($user, $project)
            || $this->isCommitteeChairpersonInEvent($user, $project);
    }

    /**
     * Determine whether a user can access a Committee Group Chat.
     * Authorized: Chairperson, Co-Chairs, and Members of that specific committee.
     * Excluded: Overall Chair (unless holding a committee designation), other committees, unrelated events.
     */
    public function canAccessCommitteeChat(?User $user, Committee $committee): bool
    {
        if (!$user) {
            return false;
        }

        return $this->isDesignatedInCommittee($user, $committee);
    }

    /**
     * Determine whether a user can access an existing Private Conversation.
     * Authorized: Exactly the two designated participants, provided BOTH continue to hold
     * valid active designations in the parent event.
     * Global administrators cannot bypass participant restrictions.
     */
    public function canAccessDirectChat(?User $user, Chat $chat): bool
    {
        if (!$user || !$chat->isDirect()) {
            return false;
        }

        $userId = (int) $user->id;
        $p1 = (int) $chat->direct_user1_id;
        $p2 = (int) $chat->direct_user2_id;

        // User must be one of the two participants
        if ($userId !== $p1 && $userId !== $p2) {
            return false;
        }

        $project = $chat->relationLoaded('project') ? $chat->project : $chat->project()->first();
        if (!$project) {
            return false;
        }

        // Both participants must currently satisfy event membership requirements
        $user1 = $chat->relationLoaded('directUser1') ? $chat->directUser1 : User::find($p1);
        $user2 = $chat->relationLoaded('directUser2') ? $chat->directUser2 : User::find($p2);

        if (!$user1 || !$user2) {
            return false;
        }

        return $this->belongsToEvent($user1, $project) && $this->belongsToEvent($user2, $project);
    }

    /**
     * Determine whether two personnel can initiate a private conversation within an event.
     */
    public function canInitiateDirectChat(?User $userA, ?User $userB, Project $project): bool
    {
        if (!$userA || !$userB || (int) $userA->id === (int) $userB->id) {
            return false;
        }

        return $this->belongsToEvent($userA, $project) && $this->belongsToEvent($userB, $project);
    }

    /**
     * Universal entry point: Check whether a user can access a given conversation.
     */
    public function canAccessChat(?User $user, Chat $chat): bool
    {
        if (!$user) {
            return false;
        }

        $project = $chat->relationLoaded('project') ? $chat->project : $chat->project()->first();
        if (!$project || $project->trashed()) {
            return false;
        }

        return match ($chat->type) {
            Chat::TYPE_EVENT => $this->canAccessEventChat($user, $project),
            Chat::TYPE_COMMITTEE => $chat->committee_id
                ? $this->canAccessCommitteeChat(
                    $user,
                    $chat->relationLoaded('committee') ? $chat->committee : $chat->committee()->first()
                )
                : false,
            Chat::TYPE_DIRECT => $this->canAccessDirectChat($user, $chat),
            default => false,
        };
    }

    /**
     * Determine whether a user can send messages in a conversation.
     */
    public function canSendMessage(?User $user, Chat $chat): bool
    {
        if (!$user || $chat->isArchived()) {
            return false;
        }

        return $this->canAccessChat($user, $chat);
    }

    /**
     * Resolve eligible conversation participants dynamically based on current designations.
     */
    public function getEligibleParticipants(Chat $chat): Collection
    {
        $project = $chat->relationLoaded('project') ? $chat->project : $chat->project()->first();
        if (!$project) {
            return collect();
        }

        if ($chat->isEvent()) {
            $participants = collect();

            // Overall Chair
            $overallChair = $this->getEffectiveOverallChair($project);
            if ($overallChair) {
                $participants->push($overallChair);
            }

            // Event-level Co-Chairs
            $eventCoChairUserIds = CoChairDesignation::query()
                ->where('project_id', $project->id)
                ->whereNull('committee_id')
                ->pluck('user_id');

            // Committee Chairpersons in this event
            $chairUserIds = ProjectRoleAssignment::query()
                ->where('project_id', $project->id)
                ->whereIn('role', [
                    RoleRegistry::ROLE_COMMITTEE_CHAIR,
                    'Project Committee',
                    'Project Staff',
                ])
                ->pluck('user_id');

            $leadershipUserIds = $eventCoChairUserIds
                ->concat($chairUserIds)
                ->unique()
                ->filter()
                ->values();

            if ($leadershipUserIds->isNotEmpty()) {
                $leadershipUsers = User::whereIn('id', $leadershipUserIds)
                    ->get()
                    ->reject(fn (User $u) => $u->isAdmin());
                $participants = $participants->concat($leadershipUsers);
            }

            return $participants->unique('id')->values();
        }

        if ($chat->isCommittee()) {
            $committee = $chat->relationLoaded('committee') ? $chat->committee : $chat->committee()->first();
            if (!$committee) {
                return collect();
            }

            $participants = collect();

            // Committee Staff/Chairperson and Members
            $assignedUserIds = ProjectRoleAssignment::query()
                ->where('committee_id', $committee->id)
                ->pluck('user_id');

            // Committee Co-Chairs
            $coChairUserIds = CoChairDesignation::query()
                ->where('committee_id', $committee->id)
                ->pluck('user_id');

            $allIds = $assignedUserIds->concat($coChairUserIds)->unique();

            if ($allIds->isNotEmpty()) {
                $participants = User::whereIn('id', $allIds)->get();
            }

            return $participants->unique('id')->values();
        }

        if ($chat->isDirect()) {
            $user1 = $chat->relationLoaded('directUser1') ? $chat->directUser1 : User::find($chat->direct_user1_id);
            $user2 = $chat->relationLoaded('directUser2') ? $chat->directUser2 : User::find($chat->direct_user2_id);

            if ($user1 && $user2 && $this->belongsToEvent($user1, $project) && $this->belongsToEvent($user2, $project)) {
                return collect([$user1, $user2]);
            }

            return collect();
        }

        return collect();
    }

    /**
     * Resolves all conversations in a project that the user is currently authorized to access.
     * Groups them into: event_chat, committee_chats, and direct_chats.
     */
    public function getAccessibleConversationsForUser(User $user, Project $project): array
    {
        // 1. Event Group Chat
        $eventChat = null;
        if ($this->canAccessEventChat($user, $project)) {
            $eventChat = Chat::query()
                ->where('project_id', $project->id)
                ->where('type', Chat::TYPE_EVENT)
                ->whereNull('deleted_at')
                ->with(['latestMessage.sender'])
                ->first();
        }

        // 2. Committee Group Chats for committees where user has a qualifying designation
        $committeeChats = collect();
        // Committees where user is Chair or Member
        $assignedCommitteeIds = ProjectRoleAssignment::query()
            ->where('project_id', $project->id)
            ->where('user_id', $user->id)
            ->whereNotNull('committee_id')
            ->pluck('committee_id');

        // Committees where user is Co-Chair
        $coChairCommitteeIds = CoChairDesignation::query()
            ->where('project_id', $project->id)
            ->where('user_id', $user->id)
            ->whereNotNull('committee_id')
            ->pluck('committee_id');

        $eligibleCommitteeIds = $assignedCommitteeIds->concat($coChairCommitteeIds)->unique()->values();

        if ($eligibleCommitteeIds->isNotEmpty()) {
            $committeeChats = Chat::query()
                ->where('project_id', $project->id)
                ->where('type', Chat::TYPE_COMMITTEE)
                ->whereIn('committee_id', $eligibleCommitteeIds)
                ->whereNull('deleted_at')
                ->with(['committee', 'latestMessage.sender'])
                ->get();
        }

        // 3. Direct Conversations involving this user within this project
        $directChats = collect();
        if ($this->belongsToEvent($user, $project)) {
            $candidates = Chat::query()
                ->where('project_id', $project->id)
                ->where('type', Chat::TYPE_DIRECT)
                ->where(function ($q) use ($user) {
                    $q->where('direct_user1_id', $user->id)
                        ->orWhere('direct_user2_id', $user->id);
                })
                ->whereNull('deleted_at')
                ->with(['directUser1', 'directUser2', 'latestMessage.sender'])
                ->get();

            // Filter to ensure the counterparty also still belongs to the event
            $directChats = $candidates->filter(function (Chat $dc) use ($project) {
                return $this->canAccessDirectChat($dc->directUser1, $dc)
                    && $this->canAccessDirectChat($dc->directUser2, $dc);
            })->values();
        }

        return [
            'event_chat' => $eventChat,
            'committee_chats' => $committeeChats,
            'direct_chats' => $directChats,
        ];
    }

    /**
     * Determine whether a user can delete a message in a conversation.
     * Rules:
     * - User must have active access to the conversation.
     * - Message sender can always delete their own message.
     * - Event Group Chat: Effective Overall Chair may moderate/delete.
     * - Committee Group Chat: Designated Chairperson of that specific committee may moderate/delete.
     *   (Overall Chair CANNOT moderate committee chat unless they are the Chairperson of that committee).
     * - Private Messaging: ONLY the sender may delete their own message. Third-party moderation is strictly rejected.
     */
    public function canDeleteMessage(?User $user, Message $message, Chat $chat): bool
    {
        if (!$user) {
            return false;
        }

        // Must currently have access to the conversation
        if (!$this->canAccessChat($user, $chat)) {
            return false;
        }

        // Message must belong to this chat
        if ((int) $message->chat_id !== (int) $chat->id) {
            return false;
        }

        // Sender can always delete their own message
        if ((int) $message->sender_id === (int) $user->id) {
            return true;
        }

        // Event Chat moderation: Effective Overall Chair
        if ($chat->isEvent()) {
            $project = $chat->relationLoaded('project') ? $chat->project : $chat->project()->first();
            return $project ? $this->isEffectiveOverallChair($user, $project) : false;
        }

        // Committee Chat moderation: Committee Chairperson of that committee
        if ($chat->isCommittee()) {
            $committee = $chat->relationLoaded('committee') ? $chat->committee : $chat->committee()->first();
            return $committee ? $this->isCommitteeChairperson($user, $committee) : false;
        }

        // Private chats: Strictly sender-only deletion (no third-party moderation)
        return false;
    }

    /**
     * Determine whether a user can restore a soft-deleted message within the undo window.
     */
    public function canRestoreMessage(?User $user, Message $message, Chat $chat): bool
    {
        return $this->canDeleteMessage($user, $message, $chat);
    }

    /**
     * Get all eligible personnel in an event for private messaging with the current user.
     * Excludes the current user.
     */
    public function getEligibleDirectUsers(User $currentUser, Project $project): Collection
    {
        if (!$this->belongsToEvent($currentUser, $project)) {
            return collect();
        }

        // 1. Overall Chair
        $leader = $this->getEffectiveOverallChair($project);

        // 2. All personnel with active role assignments in the event
        $assignedUserIds = ProjectRoleAssignment::query()
            ->where('project_id', $project->id)
            ->where('user_id', '!=', $currentUser->id)
            ->pluck('user_id');

        // 3. All personnel with co-chair designations
        $coChairUserIds = CoChairDesignation::query()
            ->where('project_id', $project->id)
            ->where('user_id', '!=', $currentUser->id)
            ->pluck('user_id');

        $candidateIds = $assignedUserIds->concat($coChairUserIds);
        if ($leader && (int) $leader->id !== (int) $currentUser->id) {
            $candidateIds->push($leader->id);
        }

        $uniqueIds = $candidateIds->unique()->filter()->values();

        if ($uniqueIds->isEmpty()) {
            return collect();
        }

        return User::query()
            ->whereIn('id', $uniqueIds)
            ->orderBy('name')
            ->get(['id', 'name', 'email']);
    }

    /**
     * Inspect all project conversations and dispatch ConversationAccessRevoked for any
     * conversation where the specified user no longer holds a qualifying designation.
     * If the user still holds another valid designation granting access to a conversation,
     * revocation is NOT dispatched for that conversation.
     *
     * @return array<int> IDs of revoked conversations
     */
    public function syncAndRevokeInaccessibleConversations(User|int $user, Project|int $project, string $reason = 'designation_revoked'): array
    {
        $userModel = $user instanceof User ? $user : User::find($user);
        $projectModel = $project instanceof Project ? $project : Project::find($project);

        if (!$userModel || !$projectModel) {
            return [];
        }

        if (class_exists(\Illuminate\Support\Once::class)) {
            \Illuminate\Support\Once::flush();
        }

        $revokedChatIds = [];

        $dispatchRevocation = function (int $chatId, int $userId, int $projectId, string $reason) {
            $event = new \App\Events\ConversationAccessRevoked($chatId, $userId, $projectId, $reason);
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
        };

        // 1. Check Event Group Chat
        $eventChat = Chat::query()
            ->where('project_id', $projectModel->id)
            ->where('type', Chat::TYPE_EVENT)
            ->whereNull('deleted_at')
            ->first();

        if ($eventChat && !$this->canAccessEventChat($userModel, $projectModel)) {
            $revokedChatIds[] = $eventChat->id;
            $dispatchRevocation($eventChat->id, $userModel->id, $projectModel->id, $reason);
        }

        // 2. Check Committee Group Chats
        $committeeChats = Chat::query()
            ->where('project_id', $projectModel->id)
            ->where('type', Chat::TYPE_COMMITTEE)
            ->whereNull('deleted_at')
            ->with('committee')
            ->get();

        foreach ($committeeChats as $commChat) {
            if ($commChat->committee && !$this->canAccessCommitteeChat($userModel, $commChat->committee)) {
                $revokedChatIds[] = $commChat->id;
                $dispatchRevocation($commChat->id, $userModel->id, $projectModel->id, $reason);
            }
        }

        // 3. Check Direct Chats
        $directChats = Chat::query()
            ->where('project_id', $projectModel->id)
            ->where('type', Chat::TYPE_DIRECT)
            ->where(function ($q) use ($userModel) {
                $q->where('direct_user1_id', $userModel->id)
                    ->orWhere('direct_user2_id', $userModel->id);
            })
            ->whereNull('deleted_at')
            ->get();

        foreach ($directChats as $dirChat) {
            if (!$this->canAccessDirectChat($userModel, $dirChat)) {
                $revokedChatIds[] = $dirChat->id;
                $dispatchRevocation($dirChat->id, $userModel->id, $projectModel->id, $reason);

                // If user no longer belongs to the event at all, also notify the counterparty
                if (!$this->belongsToEvent($userModel, $projectModel)) {
                    $otherId = (int) $dirChat->direct_user1_id === (int) $userModel->id
                        ? (int) $dirChat->direct_user2_id
                        : (int) $dirChat->direct_user1_id;

                    if ($otherId) {
                        $dispatchRevocation($dirChat->id, $otherId, $projectModel->id, 'counterparty_left_event');
                    }
                }
            }
        }

        return $revokedChatIds;
    }
}

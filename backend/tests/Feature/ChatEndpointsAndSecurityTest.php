<?php

namespace Tests\Feature;

use App\Events\MessageSent;
use App\Models\Activity;
use App\Models\Chat;
use App\Models\ChatReadState;
use App\Models\ChatUserPreference;
use App\Models\CoChairDesignation;
use App\Models\Committee;
use App\Models\Message;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Notifications\NewChatMessageNotification;
use App\Services\Authorization\RoleRegistry;
use App\Services\Chat\ChatAuthorizationService;
use App\Services\Chat\ChatProvisioningService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ChatEndpointsAndSecurityTest extends TestCase
{
    use RefreshDatabase;

    private ChatAuthorizationService $authService;
    private ChatProvisioningService $provisioningService;

    protected function setUp(): void
    {
        parent::setUp();
        $this->authService = new ChatAuthorizationService();
        $this->provisioningService = new ChatProvisioningService();
        Storage::fake('local');
    }

    private function createUser(string $name = 'User', bool $isAdmin = false): User
    {
        $user = User::create([
            'name' => $name . '_' . uniqid(),
            'email' => strtolower($name) . '_' . uniqid() . '@carsu.edu.ph',
            'password' => bcrypt('Password123!'),
            'is_admin' => $isAdmin,
        ]);
        $user->forceFill(['email_verified_at' => now()])->save();

        return $user;
    }

    private function createProject(User $creator): Project
    {
        $project = Project::create([
            'title' => 'Event ' . uniqid(),
            'description' => 'Event description',
            'status' => Project::STATUS_PLANNING,
            'created_by' => $creator->id,
            'start_date' => now(),
            'end_date' => now()->addDays(30),
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $creator->id,
            'role' => RoleRegistry::ROLE_PROJECT_LEADER,
            'committee_id' => null,
        ]);

        return $project;
    }

    private function createCommittee(Project $project, string $name = 'Committee'): Committee
    {
        return Committee::create([
            'project_id' => $project->id,
            'name' => $name,
            'description' => $name . ' description',
        ]);
    }

    // ==========================================
    // 1. CONVERSATION ENDPOINTS TESTS
    // ==========================================

    public function test_authorized_event_conversation_provision_and_retrieval(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);

        $this->actingAs($leader);
        $res = $this->postJson("/chat/{$project->id}/event");
        $res->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('chat.type', Chat::TYPE_EVENT)
            ->assertJsonPath('chat.project_id', $project->id);
    }

    public function test_authorized_committee_conversation_provision_and_retrieval(): void
    {
        $leader = $this->createUser('Leader');
        $chair = $this->createUser('Chair');
        $project = $this->createProject($leader);
        $committee = $this->createCommittee($project, 'Logistics');

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $chair->id,
            'role' => RoleRegistry::ROLE_PROJECT_COMMITTEE,
            'committee_id' => $committee->id,
        ]);

        $this->actingAs($chair);
        $res = $this->postJson("/chat/{$project->id}/committees/{$committee->id}");
        $res->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('chat.type', Chat::TYPE_COMMITTEE)
            ->assertJsonPath('chat.committee_id', $committee->id);
    }

    public function test_authorized_private_conversation_provision_and_retrieval(): void
    {
        $leader = $this->createUser('Leader');
        $userA = $this->createUser('UserA');
        $userB = $this->createUser('UserB');
        $project = $this->createProject($leader);

        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $userA->id, 'role' => RoleRegistry::ROLE_PROJECT_MEMBER]);
        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $userB->id, 'role' => RoleRegistry::ROLE_PROJECT_MEMBER]);

        $this->actingAs($userA);
        $res = $this->postJson("/chat/{$project->id}/direct", [
            'target_user_id' => $userB->id,
        ]);

        $res->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('chat.type', Chat::TYPE_DIRECT)
            ->assertJsonPath('chat.direct_user1_id', min($userA->id, $userB->id))
            ->assertJsonPath('chat.direct_user2_id', max($userA->id, $userB->id));
    }

    public function test_conversation_listing_groups_by_type_and_filters_unauthorized(): void
    {
        $leader = $this->createUser('Leader');
        $member = $this->createUser('Member');
        $project = $this->createProject($leader);
        $committee = $this->createCommittee($project, 'Technical');

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $member->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $committee->id,
        ]);

        // Pre-provision event and committee chats
        $this->provisioningService->getOrCreateEventChat($project);
        $this->provisioningService->getOrCreateCommitteeChat($project, $committee);

        // Member requests conversations
        $this->actingAs($member);
        $res = $this->getJson("/chat/{$project->id}/conversations");
        $res->assertStatus(200);

        // Event chat is null for regular member under FR13
        $res->assertJsonPath('event_chat', null);

        // Committee chat is present for member
        $res->assertJsonCount(1, 'committee_chats');
        $res->assertJsonPath('committee_chats.0.committee_id', $committee->id);
    }

    public function test_eligible_direct_users_endpoint_returns_only_event_members(): void
    {
        $leader = $this->createUser('Leader');
        $memberA = $this->createUser('MemberA');
        $memberB = $this->createUser('MemberB');
        $outsider = $this->createUser('Outsider');
        $project = $this->createProject($leader);

        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $memberA->id, 'role' => RoleRegistry::ROLE_PROJECT_MEMBER]);
        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $memberB->id, 'role' => RoleRegistry::ROLE_PROJECT_MEMBER]);

        $this->actingAs($memberA);
        $res = $this->getJson("/chat/{$project->id}/eligible-direct-users");
        $res->assertStatus(200);

        $userIds = collect($res->json('users'))->pluck('id')->all();
        $this->assertContains($leader->id, $userIds);
        $this->assertContains($memberB->id, $userIds);
        $this->assertNotContains($memberA->id, $userIds); // Excludes self
        $this->assertNotContains($outsider->id, $userIds); // Excludes outsider
    }

    public function test_unauthorized_conversation_access_is_rejected(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $outsider = $this->createUser('Outsider');

        $this->actingAs($outsider);
        $this->getJson("/chat/{$project->id}/conversations")->assertStatus(403);
        $this->postJson("/chat/{$project->id}/event")->assertStatus(403);
    }

    // ==========================================
    // 2. MESSAGE AUTHORIZATION & MODERATION TESTS
    // ==========================================

    public function test_authorized_message_sending_and_retrieval(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $eventChat = $this->provisioningService->getOrCreateEventChat($project);

        $this->actingAs($leader);
        $res = $this->postJson("/chat/{$eventChat->id}/messages", [
            'body' => 'Coordination meeting at 2PM.',
        ]);

        $res->assertStatus(200)
            ->assertJsonPath('body', 'Coordination meeting at 2PM.')
            ->assertJsonPath('sender_id', $leader->id);

        $this->assertDatabaseHas('messages', [
            'chat_id' => $eventChat->id,
            'body' => 'Coordination meeting at 2PM.',
        ]);
    }

    public function test_unauthorized_message_sending_rejection(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $eventChat = $this->provisioningService->getOrCreateEventChat($project);
        $outsider = $this->createUser('Outsider');

        $this->actingAs($outsider);
        $this->postJson("/chat/{$eventChat->id}/messages", [
            'body' => 'Intrusion attempt.',
        ])->assertStatus(403);
    }

    public function test_archived_conversation_message_rejection(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $eventChat = $this->provisioningService->getOrCreateEventChat($project);
        $eventChat->update(['archived_at' => now()]);

        $this->actingAs($leader);
        $this->postJson("/chat/{$eventChat->id}/messages", [
            'body' => 'Should fail because archived.',
        ])->assertStatus(403);
    }

    public function test_paginated_message_retrieval(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $eventChat = $this->provisioningService->getOrCreateEventChat($project);

        for ($i = 1; $i <= 5; $i++) {
            $eventChat->messages()->create([
                'sender_id' => $leader->id,
                'type' => Message::TYPE_TEXT,
                'body' => "Message {$i}",
            ]);
        }

        $this->actingAs($leader);
        $res = $this->getJson("/chat/{$eventChat->id}/messages?per_page=3");
        $res->assertStatus(200)
            ->assertJsonPath('total', 5)
            ->assertJsonCount(3, 'data');
    }

    public function test_conversation_specific_moderation_rules(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $committee = $this->createCommittee($project, 'Program');
        $chair = $this->createUser('Chair');
        $member = $this->createUser('Member');

        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $chair->id, 'role' => RoleRegistry::ROLE_PROJECT_COMMITTEE, 'committee_id' => $committee->id]);
        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $member->id, 'role' => RoleRegistry::ROLE_PROJECT_MEMBER, 'committee_id' => $committee->id]);

        $commChat = $this->provisioningService->getOrCreateCommitteeChat($project, $committee);

        $msg = $commChat->messages()->create([
            'sender_id' => $member->id,
            'type' => Message::TYPE_TEXT,
            'body' => 'Member message in committee',
        ]);

        // 1. Overall Chair CANNOT delete committee message (unless they are Chairperson of that committee)
        $this->actingAs($leader);
        $this->postJson("/chat/{$commChat->id}/messages/{$msg->id}/delete")
            ->assertStatus(403);

        // 2. Committee Chairperson CAN delete committee message (moderator)
        $this->actingAs($chair);
        $this->postJson("/chat/{$commChat->id}/messages/{$msg->id}/delete")
            ->assertStatus(200);

        $this->assertTrue($msg->fresh()->trashed());

        // 3. In Private Messaging, ONLY the sender can delete
        $user1 = $this->createUser('Direct1');
        $user2 = $this->createUser('Direct2');
        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $user1->id, 'role' => RoleRegistry::ROLE_PROJECT_MEMBER]);
        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $user2->id, 'role' => RoleRegistry::ROLE_PROJECT_MEMBER]);

        $directChat = $this->provisioningService->getOrCreateDirectChat($project, $user1, $user2);
        $directMsg = $directChat->messages()->create([
            'sender_id' => $user1->id,
            'type' => Message::TYPE_TEXT,
            'body' => 'Private message from user1',
        ]);

        // Leader cannot delete private message
        $this->actingAs($leader);
        $this->postJson("/chat/{$directChat->id}/messages/{$directMsg->id}/delete")
            ->assertStatus(403);

        // Other participant cannot delete
        $this->actingAs($user2);
        $this->postJson("/chat/{$directChat->id}/messages/{$directMsg->id}/delete")
            ->assertStatus(403);

        // Sender CAN delete their own private message
        $this->actingAs($user1);
        $this->postJson("/chat/{$directChat->id}/messages/{$directMsg->id}/delete")
            ->assertStatus(200);
    }

    // ==========================================
    // 3. BROADCASTING & NOTIFICATIONS TESTS
    // ==========================================

    public function test_message_sent_event_broadcasts_and_dispatches_notifications(): void
    {
        Notification::fake();
        Event::fake([MessageSent::class]);

        $leader = $this->createUser('Leader');
        $chair = $this->createUser('Chair');
        $project = $this->createProject($leader);
        $committee = $this->createCommittee($project, 'Food');

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $chair->id,
            'role' => RoleRegistry::ROLE_PROJECT_COMMITTEE,
            'committee_id' => $committee->id,
        ]);

        $eventChat = $this->provisioningService->getOrCreateEventChat($project);

        $this->actingAs($leader);
        $this->postJson("/chat/{$eventChat->id}/messages", [
            'body' => 'Broadcasting test message without mention',
        ])->assertStatus(200);

        Event::assertDispatched(MessageSent::class);

        // Unmentioned Chair should not be notified in group chat
        Notification::assertNotSentTo($chair, NewChatMessageNotification::class);

        // Mentioning @Chair notifies Chair; Leader (sender) is not notified
        $this->postJson("/chat/{$eventChat->id}/messages", [
            'body' => "Hey @{$chair->name}, please check this",
        ])->assertStatus(200);

        Notification::assertSentTo($chair, NewChatMessageNotification::class);
        Notification::assertNotSentTo($leader, NewChatMessageNotification::class);
    }

    public function test_muted_conversation_suppresses_notification(): void
    {
        Notification::fake();

        $leader = $this->createUser('Leader');
        $chair = $this->createUser('Chair');
        $project = $this->createProject($leader);
        $committee = $this->createCommittee($project);

        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $chair->id, 'role' => RoleRegistry::ROLE_PROJECT_COMMITTEE, 'committee_id' => $committee->id]);

        $eventChat = $this->provisioningService->getOrCreateEventChat($project);

        // Chair mutes the event chat
        ChatUserPreference::create([
            'chat_id' => $eventChat->id,
            'user_id' => $chair->id,
            'is_muted' => true,
        ]);

        $this->actingAs($leader);
        $this->postJson("/chat/{$eventChat->id}/messages", [
            'body' => "@{$chair->name} Should be muted for Chair",
        ])->assertStatus(200);

        // Notification is suppressed by via() check
        Notification::assertNotSentTo($chair, NewChatMessageNotification::class);
    }

    // ==========================================
    // 4. ATTACHMENT SECURITY TESTS
    // ==========================================

    public function test_authorized_attachment_upload_and_download(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $eventChat = $this->provisioningService->getOrCreateEventChat($project);

        $file = UploadedFile::fake()->create('budget.pdf', 500, 'application/pdf');

        $this->actingAs($leader);
        $res = $this->postJson("/chat/{$eventChat->id}/messages", [
            'file' => $file,
        ]);

        $res->assertStatus(200);
        $messageId = $res->json('id');

        $message = Message::findOrFail($messageId);
        $this->assertNotNull($message->attachment_path);
        Storage::disk('local')->assertExists($message->attachment_path);

        // Download attachment authorized
        $downloadRes = $this->get("/chat/attachments/{$message->id}");
        $downloadRes->assertStatus(200);

        // Unauthorized user cannot download
        $outsider = $this->createUser('Outsider');
        $this->actingAs($outsider);
        $this->get("/chat/attachments/{$message->id}")->assertStatus(403);
    }

    public function test_invalid_file_type_rejected(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $eventChat = $this->provisioningService->getOrCreateEventChat($project);

        // Disallowed executable file
        $file = UploadedFile::fake()->create('script.exe', 100, 'application/x-msdownload');

        $this->actingAs($leader);
        $res = $this->postJson("/chat/{$eventChat->id}/messages", [
            'file' => $file,
        ]);

        $res->assertStatus(422)
            ->assertJsonValidationErrors(['file']);
    }

    // ==========================================
    // 5. QUERY PERFORMANCE BENCHMARK TESTS
    // ==========================================

    public function test_conversation_listing_query_count_is_bounded(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);

        // Create 5 committees and chats
        for ($i = 1; $i <= 5; $i++) {
            $comm = $this->createCommittee($project, "Committee {$i}");
            ProjectRoleAssignment::create([
                'project_id' => $project->id,
                'user_id' => $leader->id,
                'role' => RoleRegistry::ROLE_PROJECT_COMMITTEE,
                'committee_id' => $comm->id,
            ]);
            $this->provisioningService->getOrCreateCommitteeChat($project, $comm);
        }

        $this->actingAs($leader);
        $this->withoutMiddleware(\App\Http\Middleware\HandleInertiaRequests::class);

        // Assert query count is bounded and does not trigger N+1
        \Illuminate\Support\Facades\DB::enableQueryLog();

        $res = $this->getJson("/chat/{$project->id}/conversations");
        $res->assertStatus(200);

        $queryCount = count(\Illuminate\Support\Facades\DB::getQueryLog());
        \Illuminate\Support\Facades\DB::disableQueryLog();

        // Must complete within 30 queries total even with 5 committees and active chats, proving O(1) batch behavior
        $this->assertLessThanOrEqual(30, $queryCount, "Query count {$queryCount} exceeded threshold of 30.");
    }

    // ==========================================
    // 6. PHASE 5 COMPREHENSIVE SECURITY TESTS
    // ==========================================

    public function test_transaction_rollback_prevents_revocation_broadcast(): void
    {
        Event::fake([\App\Events\ConversationAccessRevoked::class]);

        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $comm = $this->createCommittee($project, 'Logistics');
        $member = $this->createUser('Member');

        $assignment = ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $member->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $comm->id,
        ]);
        $this->provisioningService->getOrCreateCommitteeChat($project, $comm);

        \Illuminate\Support\Facades\DB::beginTransaction();
        $assignment->delete();
        \Illuminate\Support\Facades\DB::rollBack();

        // Since transaction rolled back, revocation event must NOT have been dispatched
        Event::assertNotDispatched(\App\Events\ConversationAccessRevoked::class);

        // Member still retains access
        $this->assertTrue($this->authService->canAccessCommitteeChat($member, $comm));
    }

    public function test_multiple_qualifying_designations_preserves_appropriate_access(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $comm1 = $this->createCommittee($project, 'Program');
        $comm2 = $this->createCommittee($project, 'Finance');
        $user = $this->createUser('DualRoleUser');

        // Designation 1: Chairperson of Comm1 (Grants Event Chat + Comm1 Chat)
        $assign1 = ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $user->id,
            'role' => RoleRegistry::ROLE_PROJECT_COMMITTEE,
            'committee_id' => $comm1->id,
        ]);

        // Designation 2: Member of Comm2 (Grants Comm2 Chat)
        $assign2 = ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $user->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $comm2->id,
        ]);

        $eventChat = $this->provisioningService->getOrCreateEventChat($project);
        $comm1Chat = $this->provisioningService->getOrCreateCommitteeChat($project, $comm1);
        $comm2Chat = $this->provisioningService->getOrCreateCommitteeChat($project, $comm2);

        $this->assertTrue($this->authService->canAccessEventChat($user, $project));
        $this->assertTrue($this->authService->canAccessCommitteeChat($user, $comm1));
        $this->assertTrue($this->authService->canAccessCommitteeChat($user, $comm2));

        // Remove Designation 2 (Member of Comm2)
        $assign2->delete();

        // Comm2 Chat is revoked
        $this->assertFalse($this->authService->canAccessCommitteeChat($user, $comm2));

        // Event Chat and Comm1 Chat remain strictly accessible because user remains Chairperson of Comm1!
        $this->assertTrue($this->authService->canAccessEventChat($user, $project));
        $this->assertTrue($this->authService->canAccessCommitteeChat($user, $comm1));
    }

    public function test_private_conversation_eligibility_revocation_affects_both_participants_and_preserves_history(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $comm = $this->createCommittee($project, 'Ops');
        $userA = $this->createUser('UserA');
        $userB = $this->createUser('UserB');

        $assignA = ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $userA->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $comm->id,
        ]);
        $assignB = ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $userB->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $comm->id,
        ]);

        $directChat = $this->provisioningService->getOrCreateDirectChat($project, $userA->id, $userB->id);

        // Send a message
        $msg = $directChat->messages()->create([
            'sender_id' => $userA->id,
            'type' => Message::TYPE_TEXT,
            'body' => 'Secret 1-on-1 discussion',
        ]);

        // UserB is completely removed from the project
        $assignB->delete();

        // Verify neither user can now access or send messages in the direct chat
        $this->assertFalse($this->authService->canAccessDirectChat($userB, $directChat));
        $this->assertFalse($this->authService->canAccessDirectChat($userA, $directChat));
        $this->assertFalse($this->authService->canSendMessage($userA, $directChat));
        $this->assertFalse($this->authService->canSendMessage($userB, $directChat));

        // Verify chat and message history remain preserved in database
        $this->assertDatabaseHas('chats', ['id' => $directChat->id]);
        $this->assertDatabaseHas('messages', ['id' => $msg->id, 'body' => 'Secret 1-on-1 discussion']);
    }

    public function test_revoked_websocket_recipient_exclusion_on_broadcasting(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $comm = $this->createCommittee($project, 'Media');
        $member1 = $this->createUser('Member1');
        $member2 = $this->createUser('Member2');

        $assign1 = ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $member1->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $comm->id,
        ]);
        $assign2 = ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $member2->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $comm->id,
        ]);

        $chat = $this->provisioningService->getOrCreateCommitteeChat($project, $comm);

        // Member2 is removed
        $assign2->delete();

        $msg = $chat->messages()->create([
            'sender_id' => $member1->id,
            'type' => Message::TYPE_TEXT,
            'body' => 'Sensitive committee update',
        ]);

        $event = new MessageSent($msg);
        $channels = $event->broadcastOn();

        $channelNames = array_map(fn ($c) => $c->name, $channels);

        // Assert strictly user channels, NO shared chat channel
        foreach ($channelNames as $cname) {
            $this->assertStringStartsWith('private-user.', $cname);
            $this->assertStringNotContainsString("chat.{$chat->id}", $cname);
        }

        // Assert member1 receives it, but removed member2 is strictly excluded
        $this->assertContains("private-user.{$member1->id}", $channelNames);
        $this->assertNotContains("private-user.{$member2->id}", $channelNames);
    }

    public function test_oversized_attachment_rejected_and_leaves_no_orphan_files(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $eventChat = $this->provisioningService->getOrCreateEventChat($project);

        // 21MB file exceeds 20MB (20480 KB) limit
        $oversizedFile = UploadedFile::fake()->create('huge_presentation.pdf', 21500, 'application/pdf');

        $this->actingAs($leader);
        $res = $this->postJson("/chat/{$eventChat->id}/messages", [
            'file' => $oversizedFile,
        ]);

        $res->assertStatus(422)
            ->assertJsonValidationErrors(['file']);

        // Assert storage remains empty
        $this->assertEmpty(Storage::disk('local')->allFiles());
    }

    public function test_deleted_message_attachment_retrieval_rejected_until_restored(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $eventChat = $this->provisioningService->getOrCreateEventChat($project);

        $file = UploadedFile::fake()->create('budget_report.pdf', 500, 'application/pdf');

        $this->actingAs($leader);
        $res = $this->postJson("/chat/{$eventChat->id}/messages", [
            'file' => $file,
        ]);

        $res->assertStatus(200);
        $messageId = $res->json('id');
        $message = Message::findOrFail($messageId);

        // Initial authorized download
        $this->get("/chat/attachments/{$message->id}")->assertStatus(200);

        // Soft delete message
        $this->postJson("/chat/{$eventChat->id}/messages/{$message->id}/delete")->assertStatus(200);

        // Subsequent download must return 404
        $this->get("/chat/attachments/{$message->id}")->assertStatus(404);

        // Restore message
        $this->postJson("/chat/{$eventChat->id}/messages/{$message->id}/restore")->assertStatus(200);

        // Download succeeds again
        $this->get("/chat/attachments/{$message->id}")->assertStatus(200);
    }

    public function test_historical_read_states_and_preferences_preserved_upon_revocation(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $comm = $this->createCommittee($project, 'Sponsorship');
        $member = $this->createUser('Member');

        $assign = ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $member->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $comm->id,
        ]);

        $commChat = $this->provisioningService->getOrCreateCommitteeChat($project, $comm);

        $msg = $commChat->messages()->create([
            'sender_id' => $leader->id,
            'type' => Message::TYPE_TEXT,
            'body' => 'Sponsorship brief',
        ]);

        // User reads chat and pins it
        ChatReadState::create([
            'chat_id' => $commChat->id,
            'user_id' => $member->id,
            'last_read_message_id' => $msg->id,
            'read_at' => now(),
        ]);

        ChatUserPreference::create([
            'chat_id' => $commChat->id,
            'user_id' => $member->id,
            'is_pinned' => true,
            'is_muted' => false,
        ]);

        // Revoke designation
        $assign->delete();

        // Read states and preferences must remain preserved in database!
        $this->assertDatabaseHas('chat_read_states', [
            'chat_id' => $commChat->id,
            'user_id' => $member->id,
            'last_read_message_id' => $msg->id,
        ]);

        $this->assertDatabaseHas('chat_user_preferences', [
            'chat_id' => $commChat->id,
            'user_id' => $member->id,
            'is_pinned' => true,
        ]);

        // But active conversation listing for user excludes this chat
        $accessible = $this->authService->getAccessibleConversationsForUser($member, $project);
        $this->assertEmpty($accessible['committee_chats']);
    }

    public function test_api_and_web_route_authorization_parity(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $comm = $this->createCommittee($project, 'Stage');
        $member = $this->createUser('Member');
        $outsider = $this->createUser('Outsider');

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $member->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $comm->id,
        ]);

        $this->provisioningService->getOrCreateCommitteeChat($project, $comm);

        // Member: Both web and API return 200
        $this->actingAs($member);
        $this->getJson("/api/chat/{$project->id}/conversations")->assertStatus(200);
        $this->getJson("/chat/{$project->id}/conversations")->assertStatus(200);

        // Outsider: Both web and API reject with 403
        $this->actingAs($outsider);
        $this->getJson("/api/chat/{$project->id}/conversations")->assertStatus(403);
        $this->getJson("/chat/{$project->id}/conversations")->assertStatus(403);
    }

    public function test_authorized_group_participant_can_upload_and_remove_group_photo_while_outsider_is_forbidden(): void
    {
        Storage::fake('local');

        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $comm = $this->createCommittee($project, 'Media');
        $member = $this->createUser('Member');
        $outsider = $this->createUser('Outsider');

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $member->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $comm->id,
        ]);

        $commChat = $this->provisioningService->getOrCreateCommitteeChat($project, $comm);
        $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=');
        $photo = UploadedFile::fake()->createWithContent('group-photo.png', $pngBytes);

        // Authorized committee member can upload a group picture
        $this->actingAs($member)
            ->postJson("/chat/{$commChat->id}/avatar", ['avatar' => $photo])
            ->assertOk()
            ->assertJsonPath('success', true);

        $commChat->refresh();
        $this->assertNotNull($commChat->avatar_path);
        Storage::disk('local')->assertExists($commChat->avatar_path);

        // Authorized participant can stream the photo
        $this->actingAs($member)
            ->get("/chat/{$commChat->id}/avatar")
            ->assertOk();

        // Outsider cannot upload, view, or remove group picture
        $this->actingAs($outsider)
            ->postJson("/chat/{$commChat->id}/avatar", ['avatar' => UploadedFile::fake()->createWithContent('hack.png', $pngBytes)])
            ->assertForbidden();
        $this->actingAs($outsider)
            ->get("/chat/{$commChat->id}/avatar")
            ->assertForbidden();
        $this->actingAs($outsider)
            ->deleteJson("/chat/{$commChat->id}/avatar")
            ->assertForbidden();

        // Authorized participant can remove group picture
        $oldPath = $commChat->avatar_path;
        $this->actingAs($member)
            ->deleteJson("/chat/{$commChat->id}/avatar")
            ->assertOk();

        $this->assertNull($commChat->fresh()->avatar_path);
        Storage::disk('local')->assertMissing($oldPath);
    }
}


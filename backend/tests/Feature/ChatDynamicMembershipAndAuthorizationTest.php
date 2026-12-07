<?php

namespace Tests\Feature;

use App\Models\Chat;
use App\Models\CoChairDesignation;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\User;
use App\Services\Authorization\RoleRegistry;
use App\Services\Chat\ChatAuthorizationService;
use App\Services\Chat\ChatProvisioningService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ChatDynamicMembershipAndAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    private ChatAuthorizationService $authService;
    private ChatProvisioningService $provisioningService;

    protected function setUp(): void
    {
        parent::setUp();
        $this->authService = new ChatAuthorizationService();
        $this->provisioningService = new ChatProvisioningService();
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
    // 1. EVENT GROUP CHAT AUTHORIZATION TESTS
    // ==========================================

    public function test_overall_chair_can_access_event_conversation(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $eventChat = $this->provisioningService->getOrCreateEventChat($project);

        $this->assertTrue($this->authService->canAccessEventChat($leader, $project));
        $this->assertTrue($this->authService->canAccessChat($leader, $eventChat));
        $this->assertTrue($eventChat->hasActiveMember($leader->id));
    }

    public function test_committee_chairpersons_can_access_event_conversation(): void
    {
        $leader = $this->createUser('Leader');
        $chair = $this->createUser('Chairperson');
        $project = $this->createProject($leader);
        $committee = $this->createCommittee($project, 'Technical');

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $chair->id,
            'role' => RoleRegistry::ROLE_PROJECT_COMMITTEE,
            'committee_id' => $committee->id,
        ]);

        $eventChat = $this->provisioningService->getOrCreateEventChat($project);

        $this->assertTrue($this->authService->canAccessEventChat($chair, $project));
        $this->assertTrue($this->authService->canAccessChat($chair, $eventChat));
        $this->assertTrue($eventChat->hasActiveMember($chair->id));
    }

    public function test_members_without_qualifying_designations_are_denied_event_chat(): void
    {
        $leader = $this->createUser('Leader');
        $member = $this->createUser('Member');
        $project = $this->createProject($leader);
        $committee = $this->createCommittee($project, 'Logistics');

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $member->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $committee->id,
        ]);

        $eventChat = $this->provisioningService->getOrCreateEventChat($project);

        $this->assertFalse($this->authService->canAccessEventChat($member, $project));
        $this->assertFalse($this->authService->canAccessChat($member, $eventChat));
        $this->assertFalse($eventChat->hasActiveMember($member->id));
    }

    public function test_committee_co_chairs_without_qualifying_designations_are_denied_event_chat(): void
    {
        $leader = $this->createUser('Leader');
        $coChair = $this->createUser('CoChair');
        $project = $this->createProject($leader);
        $committee = $this->createCommittee($project, 'Documentation');

        CoChairDesignation::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $coChair->id,
            'designated_by' => $leader->id,
        ]);

        $eventChat = $this->provisioningService->getOrCreateEventChat($project);

        $this->assertFalse($this->authService->canAccessEventChat($coChair, $project));
        $this->assertFalse($this->authService->canAccessChat($coChair, $eventChat));
        $this->assertFalse($eventChat->hasActiveMember($coChair->id));
    }

    public function test_event_co_chairs_can_access_event_chat_and_revoke_dynamically(): void
    {
        $leader = $this->createUser('Leader');
        $eventCoChair = $this->createUser('EventCoChair');
        $project = $this->createProject($leader);
        $committee = $this->createCommittee($project, 'Logistics');

        // Underlying participation in committee plus Event-level Co-Chair designation
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $eventCoChair->id,
            'role' => RoleRegistry::ROLE_MEMBER,
            'committee_id' => $committee->id,
        ]);

        $designation = CoChairDesignation::create([
            'project_id' => $project->id,
            'committee_id' => null, // Event-level Co-Chair
            'user_id' => $eventCoChair->id,
            'designated_by' => $leader->id,
        ]);

        $eventChat = $this->provisioningService->getOrCreateEventChat($project);

        $this->assertTrue($this->authService->isEventCoChair($eventCoChair, $project));
        $this->assertTrue($this->authService->canAccessEventChat($eventCoChair, $project));
        $this->assertTrue($this->authService->canAccessChat($eventCoChair, $eventChat));
        $this->assertTrue($eventChat->hasActiveMember($eventCoChair->id));

        // Conversation listing includes event_chat for Event-level Co-Chair
        $this->actingAs($eventCoChair)
            ->getJson("/chat/{$project->id}/conversations")
            ->assertOk()
            ->assertJsonPath('event_chat.id', $eventChat->id);

        // Revoking Event-level Co-Chair designation immediately removes Event Leadership Chat access
        $designation->delete();

        $this->assertFalse($this->authService->isEventCoChair($eventCoChair, $project));
        $this->assertFalse($this->authService->canAccessEventChat($eventCoChair, $project));
        $this->assertFalse($this->authService->canAccessChat($eventCoChair, $eventChat));
        $this->assertFalse($eventChat->hasActiveMember($eventCoChair->id));

        $this->actingAs($eventCoChair)
            ->getJson("/chat/{$project->id}/conversations")
            ->assertOk()
            ->assertJsonPath('event_chat', null);
    }

    public function test_personnel_from_unrelated_events_are_denied_event_chat(): void
    {
        $leader1 = $this->createUser('Leader1');
        $project1 = $this->createProject($leader1);

        $leader2 = $this->createUser('Leader2');
        $project2 = $this->createProject($leader2);

        $eventChat1 = $this->provisioningService->getOrCreateEventChat($project1);

        $this->assertFalse($this->authService->canAccessEventChat($leader2, $project1));
        $this->assertFalse($this->authService->canAccessChat($leader2, $eventChat1));
        $this->assertFalse($eventChat1->hasActiveMember($leader2->id));
    }

    public function test_administrators_without_qualifying_designations_are_denied_event_chat(): void
    {
        $leader = $this->createUser('Leader');
        $admin = $this->createUser('GlobalAdmin', true); // is_admin = true
        $project = $this->createProject($leader);

        $eventChat = $this->provisioningService->getOrCreateEventChat($project);

        $this->assertFalse($this->authService->canAccessEventChat($admin, $project));
        $this->assertFalse($this->authService->canAccessChat($admin, $eventChat));
        $this->assertFalse($eventChat->hasActiveMember($admin->id));
    }

    // ==========================================
    // 2. COMMITTEE GROUP CHAT AUTHORIZATION TESTS
    // ==========================================

    public function test_committee_chairperson_can_access_their_committee_conversation(): void
    {
        $leader = $this->createUser('Leader');
        $chair = $this->createUser('Chair');
        $project = $this->createProject($leader);
        $committee = $this->createCommittee($project, 'Finance');

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $chair->id,
            'role' => RoleRegistry::ROLE_PROJECT_COMMITTEE,
            'committee_id' => $committee->id,
        ]);

        $commChat = $this->provisioningService->getOrCreateCommitteeChat($project, $committee);

        $this->assertTrue($this->authService->canAccessCommitteeChat($chair, $committee));
        $this->assertTrue($this->authService->canAccessChat($chair, $commChat));
        $this->assertTrue($commChat->hasActiveMember($chair->id));
    }

    public function test_committee_co_chairs_can_access_their_committee_conversation(): void
    {
        $leader = $this->createUser('Leader');
        $coChair = $this->createUser('CoChair');
        $project = $this->createProject($leader);
        $committee = $this->createCommittee($project, 'Food');

        CoChairDesignation::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $coChair->id,
            'designated_by' => $leader->id,
        ]);

        $commChat = $this->provisioningService->getOrCreateCommitteeChat($project, $committee);

        $this->assertTrue($this->authService->canAccessCommitteeChat($coChair, $committee));
        $this->assertTrue($this->authService->canAccessChat($coChair, $commChat));
        $this->assertTrue($commChat->hasActiveMember($coChair->id));
    }

    public function test_committee_members_can_access_their_committee_conversation(): void
    {
        $leader = $this->createUser('Leader');
        $member = $this->createUser('Member');
        $project = $this->createProject($leader);
        $committee = $this->createCommittee($project, 'Decorations');

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $member->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $committee->id,
        ]);

        $commChat = $this->provisioningService->getOrCreateCommitteeChat($project, $committee);

        $this->assertTrue($this->authService->canAccessCommitteeChat($member, $committee));
        $this->assertTrue($this->authService->canAccessChat($member, $commChat));
        $this->assertTrue($commChat->hasActiveMember($member->id));
    }

    public function test_personnel_from_unrelated_committees_are_denied_committee_chat(): void
    {
        $leader = $this->createUser('Leader');
        $chairCommA = $this->createUser('ChairA');
        $project = $this->createProject($leader);
        $committeeA = $this->createCommittee($project, 'Committee A');
        $committeeB = $this->createCommittee($project, 'Committee B');

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $chairCommA->id,
            'role' => RoleRegistry::ROLE_PROJECT_COMMITTEE,
            'committee_id' => $committeeA->id,
        ]);

        $chatB = $this->provisioningService->getOrCreateCommitteeChat($project, $committeeB);

        $this->assertFalse($this->authService->canAccessCommitteeChat($chairCommA, $committeeB));
        $this->assertFalse($this->authService->canAccessChat($chairCommA, $chatB));
        $this->assertFalse($chatB->hasActiveMember($chairCommA->id));
    }

    public function test_overall_chair_without_qualifying_committee_designation_is_denied_committee_chat(): void
    {
        $leader = $this->createUser('Leader');
        $project = $this->createProject($leader);
        $committee = $this->createCommittee($project, 'Independent Committee');

        $commChat = $this->provisioningService->getOrCreateCommitteeChat($project, $committee);

        // Overall Chair does NOT automatically participate in every committee conversation
        $this->assertFalse($this->authService->canAccessCommitteeChat($leader, $committee));
        $this->assertFalse($this->authService->canAccessChat($leader, $commChat));
        $this->assertFalse($commChat->hasActiveMember($leader->id));

        // When designated as Member or Co-Chair in this committee, access is granted
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $leader->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $committee->id,
        ]);

        $this->assertTrue($this->authService->canAccessCommitteeChat($leader, $committee));
        $this->assertTrue($this->authService->canAccessChat($leader, $commChat));
    }

    public function test_personnel_assigned_to_multiple_committees_can_access_their_authorized_conversations(): void
    {
        $leader = $this->createUser('Leader');
        $multiUser = $this->createUser('MultiUser');
        $project = $this->createProject($leader);
        $committee1 = $this->createCommittee($project, 'Committee 1');
        $committee2 = $this->createCommittee($project, 'Committee 2');
        $committee3 = $this->createCommittee($project, 'Committee 3');

        // MultiUser is Member in Committee 1
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $multiUser->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $committee1->id,
        ]);

        // MultiUser is Co-Chair in Committee 2
        CoChairDesignation::create([
            'project_id' => $project->id,
            'committee_id' => $committee2->id,
            'user_id' => $multiUser->id,
            'designated_by' => $leader->id,
        ]);

        $chat1 = $this->provisioningService->getOrCreateCommitteeChat($project, $committee1);
        $chat2 = $this->provisioningService->getOrCreateCommitteeChat($project, $committee2);
        $chat3 = $this->provisioningService->getOrCreateCommitteeChat($project, $committee3);

        $this->assertTrue($this->authService->canAccessChat($multiUser, $chat1));
        $this->assertTrue($this->authService->canAccessChat($multiUser, $chat2));
        $this->assertFalse($this->authService->canAccessChat($multiUser, $chat3));
    }

    // ==========================================
    // 3. PRIVATE MESSAGING AUTHORIZATION TESTS
    // ==========================================

    public function test_eligible_personnel_within_same_event_can_initiate_private_conversation(): void
    {
        $leader = $this->createUser('Leader');
        $memberA = $this->createUser('Alice');
        $memberB = $this->createUser('Bob');
        $project = $this->createProject($leader);
        $committee = $this->createCommittee($project);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $memberA->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $committee->id,
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $memberB->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $committee->id,
        ]);

        $this->assertTrue($this->authService->canInitiateDirectChat($memberA, $memberB, $project));

        $directChat = $this->provisioningService->getOrCreateDirectChat($project, $memberA, $memberB);
        $this->assertTrue($this->authService->canAccessChat($memberA, $directChat));
        $this->assertTrue($this->authService->canAccessChat($memberB, $directChat));
        $this->assertTrue($directChat->hasActiveMember($memberA->id));
        $this->assertTrue($directChat->hasActiveMember($memberB->id));
    }

    public function test_personnel_from_different_committees_within_same_event_can_communicate_privately(): void
    {
        $leader = $this->createUser('Leader');
        $userComm1 = $this->createUser('User1');
        $userComm2 = $this->createUser('User2');
        $project = $this->createProject($leader);
        $committee1 = $this->createCommittee($project, 'Committee 1');
        $committee2 = $this->createCommittee($project, 'Committee 2');

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $userComm1->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $committee1->id,
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $userComm2->id,
            'role' => RoleRegistry::ROLE_PROJECT_COMMITTEE,
            'committee_id' => $committee2->id,
        ]);

        $this->assertTrue($this->authService->canInitiateDirectChat($userComm1, $userComm2, $project));

        $directChat = $this->provisioningService->getOrCreateDirectChat($project, $userComm1, $userComm2);
        $this->assertTrue($this->authService->canAccessChat($userComm1, $directChat));
        $this->assertTrue($this->authService->canAccessChat($userComm2, $directChat));
    }

    public function test_cross_event_private_conversations_are_rejected(): void
    {
        $leader1 = $this->createUser('Leader1');
        $project1 = $this->createProject($leader1);
        $user1 = $this->createUser('UserInProject1');
        ProjectRoleAssignment::create([
            'project_id' => $project1->id,
            'user_id' => $user1->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
        ]);

        $leader2 = $this->createUser('Leader2');
        $project2 = $this->createProject($leader2);
        $user2 = $this->createUser('UserInProject2');
        ProjectRoleAssignment::create([
            'project_id' => $project2->id,
            'user_id' => $user2->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
        ]);

        $this->assertFalse($this->authService->canInitiateDirectChat($user1, $user2, $project1));
        $this->assertFalse($this->authService->canInitiateDirectChat($user1, $user2, $project2));
    }

    public function test_unauthorized_third_parties_cannot_access_private_conversations(): void
    {
        $leader = $this->createUser('Leader');
        $userA = $this->createUser('Alice');
        $userB = $this->createUser('Bob');
        $eavesdropper = $this->createUser('Eve');
        $project = $this->createProject($leader);

        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $userA->id, 'role' => RoleRegistry::ROLE_PROJECT_MEMBER]);
        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $userB->id, 'role' => RoleRegistry::ROLE_PROJECT_MEMBER]);
        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $eavesdropper->id, 'role' => RoleRegistry::ROLE_PROJECT_MEMBER]);

        $directChat = $this->provisioningService->getOrCreateDirectChat($project, $userA, $userB);

        $this->assertFalse($this->authService->canAccessChat($eavesdropper, $directChat));
        $this->assertFalse($directChat->hasActiveMember($eavesdropper->id));
    }

    public function test_administrators_cannot_bypass_private_participant_restrictions(): void
    {
        $leader = $this->createUser('Leader');
        $userA = $this->createUser('Alice');
        $userB = $this->createUser('Bob');
        $admin = $this->createUser('Admin', true); // Global Admin
        $project = $this->createProject($leader);

        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $userA->id, 'role' => RoleRegistry::ROLE_PROJECT_MEMBER]);
        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $userB->id, 'role' => RoleRegistry::ROLE_PROJECT_MEMBER]);

        $directChat = $this->provisioningService->getOrCreateDirectChat($project, $userA, $userB);

        // Global admin cannot spy on private conversations
        $this->assertFalse($this->authService->canAccessChat($admin, $directChat));
        $this->assertFalse($directChat->hasActiveMember($admin->id));
    }

    public function test_personnel_who_lose_event_eligibility_cannot_continue_accessing_private_conversations(): void
    {
        $leader = $this->createUser('Leader');
        $userA = $this->createUser('Alice');
        $userB = $this->createUser('Bob');
        $project = $this->createProject($leader);

        $assignA = ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $userA->id, 'role' => RoleRegistry::ROLE_PROJECT_MEMBER]);
        $assignB = ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $userB->id, 'role' => RoleRegistry::ROLE_PROJECT_MEMBER]);

        $directChat = $this->provisioningService->getOrCreateDirectChat($project, $userA, $userB);
        $this->assertTrue($this->authService->canAccessChat($userA, $directChat));

        // Alice is removed from the project
        $assignA->delete();

        // Neither Alice nor Bob can continue accessing/messaging on this direct chat while Alice is ineligible
        $this->assertFalse($this->authService->canAccessChat($userA, $directChat));
        $this->assertFalse($this->authService->canSendMessage($userA, $directChat));
        $this->assertFalse($this->authService->canAccessChat($userB, $directChat));
    }

    // ==========================================
    // 4. DYNAMIC DESIGNATION CHANGES TESTS
    // ==========================================

    public function test_dynamic_chairperson_designation_and_replacement(): void
    {
        $leader = $this->createUser('Leader');
        $chair1 = $this->createUser('Chair1');
        $chair2 = $this->createUser('Chair2');
        $project = $this->createProject($leader);
        $committee = $this->createCommittee($project, 'Program');

        $eventChat = $this->provisioningService->getOrCreateEventChat($project);
        $commChat = $this->provisioningService->getOrCreateCommitteeChat($project, $committee);

        // Step 1: Chair1 is appointed
        $assignment1 = ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $chair1->id,
            'role' => RoleRegistry::ROLE_PROJECT_COMMITTEE,
            'committee_id' => $committee->id,
        ]);

        $this->assertTrue($this->authService->canAccessEventChat($chair1, $project));
        $this->assertTrue($this->authService->canAccessCommitteeChat($chair1, $committee));
        $this->assertFalse($this->authService->canAccessEventChat($chair2, $project));

        // Step 2: Chair1 is replaced by Chair2
        $assignment1->delete();
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $chair2->id,
            'role' => RoleRegistry::ROLE_PROJECT_COMMITTEE,
            'committee_id' => $committee->id,
        ]);

        // Immediate dynamic reflection: Chair1 loses access, Chair2 gains access
        $this->assertFalse($this->authService->canAccessEventChat($chair1, $project));
        $this->assertFalse($this->authService->canAccessCommitteeChat($chair1, $committee));
        $this->assertTrue($this->authService->canAccessEventChat($chair2, $project));
        $this->assertTrue($this->authService->canAccessCommitteeChat($chair2, $committee));
    }

    public function test_previous_event_creator_cannot_retain_revoked_leader_permissions(): void
    {
        $creator = $this->createUser('Creator');
        $newLeader = $this->createUser('NewLeader');
        $project = $this->createProject($creator);

        $eventChat = $this->provisioningService->getOrCreateEventChat($project);
        $this->assertTrue($this->authService->canAccessEventChat($creator, $project));

        // Leadership is transferred: Creator assignment updated or removed, NewLeader assigned Project Leader
        ProjectRoleAssignment::where('project_id', $project->id)
            ->where('user_id', $creator->id)
            ->where('role', RoleRegistry::ROLE_PROJECT_LEADER)
            ->delete();

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $newLeader->id,
            'role' => RoleRegistry::ROLE_PROJECT_LEADER,
            'committee_id' => null,
        ]);

        // Effective leader is now NewLeader
        $this->assertEquals($newLeader->id, $this->authService->getEffectiveOverallChair($project)?->id);
        $this->assertTrue($this->authService->canAccessEventChat($newLeader, $project));

        // Creator cannot retain access solely because of project.created_by
        $this->assertFalse($this->authService->isEffectiveOverallChair($creator, $project));
        $this->assertFalse($this->authService->canAccessEventChat($creator, $project));
        $this->assertFalse($eventChat->hasActiveMember($creator->id));
    }

    public function test_removing_one_designation_does_not_invalidate_other_qualifying_designations(): void
    {
        $leader = $this->createUser('Leader');
        $user = $this->createUser('DualRoleUser');
        $project = $this->createProject($leader);
        $committee1 = $this->createCommittee($project, 'Committee 1');
        $committee2 = $this->createCommittee($project, 'Committee 2');

        // User is Chairperson of Committee 1 and Member of Committee 2
        $chairAssignment = ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $user->id,
            'role' => RoleRegistry::ROLE_PROJECT_COMMITTEE,
            'committee_id' => $committee1->id,
        ]);

        $memberAssignment = ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $user->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
            'committee_id' => $committee2->id,
        ]);

        $eventChat = $this->provisioningService->getOrCreateEventChat($project);
        $commChat1 = $this->provisioningService->getOrCreateCommitteeChat($project, $committee1);
        $commChat2 = $this->provisioningService->getOrCreateCommitteeChat($project, $committee2);

        $this->assertTrue($this->authService->canAccessChat($user, $eventChat));
        $this->assertTrue($this->authService->canAccessChat($user, $commChat1));
        $this->assertTrue($this->authService->canAccessChat($user, $commChat2));

        // User is removed from Committee 1 (losses Chairperson status)
        $chairAssignment->delete();

        // User loses Event Chat and Committee 1 Chat, but RETAINS Committee 2 Chat
        $this->assertFalse($this->authService->canAccessChat($user, $eventChat));
        $this->assertFalse($this->authService->canAccessChat($user, $commChat1));
        $this->assertTrue($this->authService->canAccessChat($user, $commChat2));
    }

    public function test_eligible_participants_list_contains_only_authorized_personnel(): void
    {
        $leader = $this->createUser('Leader');
        $eventCoChair = $this->createUser('EventCoChair');
        $chair1 = $this->createUser('Chair1');
        $chair2 = $this->createUser('Chair2');
        $committeeCoChair = $this->createUser('CommitteeCoChair');
        $member1 = $this->createUser('Member1');
        $project = $this->createProject($leader);
        $committee = $this->createCommittee($project, 'Testing');

        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $chair1->id, 'role' => RoleRegistry::ROLE_PROJECT_COMMITTEE, 'committee_id' => $committee->id]);
        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $chair2->id, 'role' => RoleRegistry::ROLE_PROJECT_STAFF, 'committee_id' => $committee->id]);
        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $committeeCoChair->id, 'role' => RoleRegistry::ROLE_MEMBER, 'committee_id' => $committee->id]);
        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $member1->id, 'role' => RoleRegistry::ROLE_PROJECT_MEMBER, 'committee_id' => $committee->id]);

        CoChairDesignation::create([
            'project_id' => $project->id,
            'committee_id' => null,
            'user_id' => $eventCoChair->id,
            'designated_by' => $leader->id,
        ]);
        CoChairDesignation::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $committeeCoChair->id,
            'designated_by' => $leader->id,
        ]);

        $eventChat = $this->provisioningService->getOrCreateEventChat($project);
        $participants = $this->authService->getEligibleParticipants($eventChat);

        $participantIds = $participants->pluck('id')->all();

        // Event Chat must include Overall Chair, Event-level Co-Chair, and Committee Chairpersons,
        // but NOT Committee-level Co-Chair or regular Member.
        $this->assertContains($leader->id, $participantIds);
        $this->assertContains($eventCoChair->id, $participantIds);
        $this->assertContains($chair1->id, $participantIds);
        $this->assertContains($chair2->id, $participantIds);
        $this->assertNotContains($committeeCoChair->id, $participantIds);
        $this->assertNotContains($member1->id, $participantIds);
    }
}

<?php

namespace Tests\Feature;

use App\Models\Chat;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\User;
use App\Services\Chat\ChatProvisioningService;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use InvalidArgumentException;
use Tests\TestCase;

class ChatProvisioningAndIntegrityTest extends TestCase
{
    use RefreshDatabase;

    private ChatProvisioningService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->service = new ChatProvisioningService();
    }

    private function createUser(string $emailPrefix = 'user'): User
    {
        $user = User::create([
            'name' => 'User ' . uniqid(),
            'email' => $emailPrefix . '_' . uniqid() . '@example.com',
            'password' => bcrypt('password123'),
        ]);
        $user->forceFill(['email_verified_at' => now()])->save();

        return $user;
    }

    private function createProject(User $creator): Project
    {
        $project = Project::create([
            'title' => 'Test Event ' . uniqid(),
            'description' => 'Event description',
            'status' => Project::STATUS_PLANNING,
            'created_by' => $creator->id,
            'start_date' => now(),
            'end_date' => now()->addDays(30),
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $creator->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_LEADER,
            'committee_id' => null,
        ]);

        return $project;
    }

    private function createCommittee(Project $project, string $name = 'Logistics'): Committee
    {
        return Committee::create([
            'project_id' => $project->id,
            'name' => $name,
            'description' => $name . ' committee description',
        ]);
    }

    /**
     * Requirement: Event conversation uniqueness is enforced by the database.
     */
    public function test_event_conversation_uniqueness_is_enforced(): void
    {
        $creator = $this->createUser();
        $project = $this->createProject($creator);

        $chat1 = $this->service->getOrCreateEventChat($project);
        $this->assertEquals(Chat::TYPE_EVENT, $chat1->type);
        $this->assertEquals($project->id, $chat1->project_id);
        $this->assertNull($chat1->committee_id);
        $this->assertNull($chat1->direct_user1_id);
        $this->assertNull($chat1->direct_user2_id);

        // Attempting to directly insert a second active event chat for the same project must fail
        $this->expectException(QueryException::class);
        Chat::create([
            'project_id' => $project->id,
            'type' => Chat::TYPE_EVENT,
            'committee_id' => null,
            'direct_user1_id' => null,
            'direct_user2_id' => null,
        ]);
    }

    /**
     * Requirement: Committee conversation uniqueness is enforced by the database.
     */
    public function test_committee_conversation_uniqueness_is_enforced(): void
    {
        $creator = $this->createUser();
        $project = $this->createProject($creator);
        $committee = $this->createCommittee($project, 'Program');

        $chat1 = $this->service->getOrCreateCommitteeChat($project, $committee);
        $this->assertEquals(Chat::TYPE_COMMITTEE, $chat1->type);
        $this->assertEquals($committee->id, $chat1->committee_id);

        // Attempting to directly insert a second active committee chat for the same committee must fail
        $this->expectException(QueryException::class);
        Chat::create([
            'project_id' => $project->id,
            'type' => Chat::TYPE_COMMITTEE,
            'committee_id' => $committee->id,
            'direct_user1_id' => null,
            'direct_user2_id' => null,
        ]);
    }

    /**
     * Requirement: Private conversation uniqueness is enforced, regardless of user argument order.
     */
    public function test_private_conversation_uniqueness_is_enforced(): void
    {
        $creator = $this->createUser();
        $project = $this->createProject($creator);
        $userA = $this->createUser('alpha');
        $userB = $this->createUser('beta');

        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $userA->id, 'role' => 'Project Member']);
        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $userB->id, 'role' => 'Project Member']);

        $chat1 = $this->service->getOrCreateDirectChat($project, $userA, $userB);
        $this->assertEquals(Chat::TYPE_DIRECT, $chat1->type);
        $this->assertEquals(min($userA->id, $userB->id), $chat1->direct_user1_id);
        $this->assertEquals(max($userA->id, $userB->id), $chat1->direct_user2_id);

        // Attempting to insert a duplicate active direct chat must fail
        $this->expectException(QueryException::class);
        Chat::create([
            'project_id' => $project->id,
            'type' => Chat::TYPE_DIRECT,
            'committee_id' => null,
            'direct_user1_id' => min($userA->id, $userB->id),
            'direct_user2_id' => max($userA->id, $userB->id),
        ]);
    }

    /**
     * Requirement: Self-messaging is rejected by service and database constraint.
     */
    public function test_self_messaging_is_rejected(): void
    {
        $creator = $this->createUser();
        $project = $this->createProject($creator);
        $user = $this->createUser('self');

        // Service throws InvalidArgumentException
        try {
            $this->service->getOrCreateDirectChat($project, $user, $user);
            $this->fail('Self-messaging was not rejected by the provisioning service.');
        } catch (InvalidArgumentException $e) {
            $this->assertStringContainsString('two distinct users', $e->getMessage());
        }

        // Database CHECK constraint rejects direct_user1_id == direct_user2_id
        $this->expectException(QueryException::class);
        Chat::create([
            'project_id' => $project->id,
            'type' => Chat::TYPE_DIRECT,
            'committee_id' => null,
            'direct_user1_id' => $user->id,
            'direct_user2_id' => $user->id,
        ]);
    }

    /**
     * Requirement: Incomplete private conversations are rejected by database CHECK constraint.
     */
    public function test_incomplete_private_conversations_are_rejected(): void
    {
        $creator = $this->createUser();
        $project = $this->createProject($creator);
        $user = $this->createUser();

        $this->expectException(QueryException::class);
        Chat::create([
            'project_id' => $project->id,
            'type' => Chat::TYPE_DIRECT,
            'committee_id' => null,
            'direct_user1_id' => $user->id,
            'direct_user2_id' => null, // Missing second user
        ]);
    }

    /**
     * Requirement: Invalid conversation types are rejected by database CHECK constraint.
     */
    public function test_invalid_conversation_types_are_rejected(): void
    {
        $creator = $this->createUser();
        $project = $this->createProject($creator);

        $this->expectException(QueryException::class);
        Chat::create([
            'project_id' => $project->id,
            'type' => 'unsupported_type',
            'committee_id' => null,
            'direct_user1_id' => null,
            'direct_user2_id' => null,
        ]);
    }

    /**
     * Requirement: Invalid scope combinations are rejected by database CHECK constraint.
     */
    public function test_invalid_scope_combinations_are_rejected(): void
    {
        $creator = $this->createUser();
        $project = $this->createProject($creator);
        $committee = $this->createCommittee($project);

        // Event chat with a committee_id must be rejected
        $this->expectException(QueryException::class);
        Chat::create([
            'project_id' => $project->id,
            'type' => Chat::TYPE_EVENT,
            'committee_id' => $committee->id, // Invalid for event
            'direct_user1_id' => null,
            'direct_user2_id' => null,
        ]);
    }

    /**
     * Requirement: Cross-event committee associations are rejected by composite foreign key.
     */
    public function test_cross_event_committee_associations_are_rejected(): void
    {
        $creator = $this->createUser();
        $project1 = $this->createProject($creator);
        $project2 = $this->createProject($creator);

        $committeeOfProject2 = $this->createCommittee($project2, 'Project 2 Committee');

        // Service validation rejects mismatched committee
        try {
            $this->service->getOrCreateCommitteeChat($project1, $committeeOfProject2);
            $this->fail('Service did not reject cross-event committee provisioning.');
        } catch (InvalidArgumentException $e) {
            $this->assertStringContainsString('does not belong to Project', $e->getMessage());
        }

        // Database composite foreign key rejects cross-event association
        $this->expectException(QueryException::class);
        Chat::create([
            'project_id' => $project1->id,
            'type' => Chat::TYPE_COMMITTEE,
            'committee_id' => $committeeOfProject2->id,
            'direct_user1_id' => null,
            'direct_user2_id' => null,
        ]);
    }

    /**
     * Requirement: Repeated provisioning returns the existing conversation (idempotence).
     */
    public function test_repeated_provisioning_returns_existing_conversation(): void
    {
        $creator = $this->createUser();
        $project = $this->createProject($creator);
        $committee = $this->createCommittee($project, 'Finance');
        $userA = $this->createUser('alice');
        $userB = $this->createUser('bob');

        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $userA->id, 'role' => 'Project Member']);
        ProjectRoleAssignment::create(['project_id' => $project->id, 'user_id' => $userB->id, 'role' => 'Project Member']);

        // Event chat repeated
        $eventChat1 = $this->service->getOrCreateEventChat($project);
        $eventChat2 = $this->service->getOrCreateEventChat($project);
        $this->assertSame($eventChat1->id, $eventChat2->id);

        // Committee chat repeated
        $commChat1 = $this->service->getOrCreateCommitteeChat($project, $committee);
        $commChat2 = $this->service->getOrCreateCommitteeChat($project, $committee);
        $this->assertSame($commChat1->id, $commChat2->id);

        // Direct chat repeated with flipped user arguments
        $direct1 = $this->service->getOrCreateDirectChat($project, $userA, $userB);
        $direct2 = $this->service->getOrCreateDirectChat($project, $userB, $userA);
        $this->assertSame($direct1->id, $direct2->id);
    }

    /**
     * Requirement: Simulated race condition conflict recovery test.
     */
    public function test_concurrent_provisioning_handles_simulated_race_conditions_gracefully(): void
    {
        $creator = $this->createUser();
        $project = $this->createProject($creator);
        $committee = $this->createCommittee($project, 'Security');

        // Pre-create the committee chat directly in DB to simulate another concurrent process having created it
        $preExisting = Chat::create([
            'project_id' => $project->id,
            'type' => Chat::TYPE_COMMITTEE,
            'committee_id' => $committee->id,
            'direct_user1_id' => null,
            'direct_user2_id' => null,
        ]);

        // Service called concurrently must safely return the existing chat without failing
        $chat = $this->service->getOrCreateCommitteeChat($project, $committee);
        $this->assertEquals($preExisting->id, $chat->id);
    }

    /**
     * Requirement: Actual multi-process simultaneous execution concurrency test.
     * Uses separate child processes connected to PostgreSQL to provision the same conversation simultaneously.
     */
    public function test_actual_multi_process_concurrent_provisioning_preserves_single_conversation_guarantee(): void
    {
        $creator = $this->createUser('concurrent_creator');
        $project = $this->createProject($creator);
        $committee = $this->createCommittee($project, 'ParallelCommittee');

        // Commit to PostgreSQL so separate child processes can query these records
        \Illuminate\Support\Facades\DB::commit();

        $phpBinary = PHP_BINARY;
        $artisan = base_path('artisan');

        $tinkerScript = "if (config('database.connections.pgsql.database') !== 'itask_testing') { throw new \\RuntimeException('Child process connection is not itask_testing: ' . config('database.connections.pgsql.database')); } app(\\App\\Services\\Chat\\ChatProvisioningService::class)->getOrCreateCommitteeChat(\\App\\Models\\Project::find({$project->id}), \\App\\Models\\Committee::find({$committee->id}));";

        $env = [
            'APP_ENV' => 'testing',
            'DB_DATABASE' => config('database.connections.pgsql.database', 'itask_testing'),
            'DB_PORT' => (string) config('database.connections.pgsql.port', '5432'),
            'SystemRoot' => getenv('SystemRoot') ?: 'C:\\Windows',
            'PATH' => getenv('PATH') ?: '',
        ];

        // Launch two separate child processes simultaneously with explicit testing environment
        $p1 = new \Symfony\Component\Process\Process([$phpBinary, $artisan, 'tinker', '--env=testing', '--execute=' . $tinkerScript], base_path(), $env);
        $p2 = new \Symfony\Component\Process\Process([$phpBinary, $artisan, 'tinker', '--env=testing', '--execute=' . $tinkerScript], base_path(), $env);

        $p1->start();
        $p2->start();

        $p1->wait();
        $p2->wait();

        $this->assertTrue($p1->isSuccessful(), 'Process 1 failed: ' . $p1->getErrorOutput());
        $this->assertTrue($p2->isSuccessful(), 'Process 2 failed: ' . $p2->getErrorOutput());

        // Verify strictly 1 committee chat was provisioned in PostgreSQL
        $count = Chat::where('project_id', $project->id)
            ->where('committee_id', $committee->id)
            ->where('type', Chat::TYPE_COMMITTEE)
            ->count();

        $this->assertSame(1, $count, "Multi-process concurrency resulted in {$count} records instead of exactly 1.");

        // Cleanup
        Chat::where('project_id', $project->id)->forceDelete();
        Committee::where('project_id', $project->id)->delete();
        $project->delete();
        $creator->delete();
    }
}

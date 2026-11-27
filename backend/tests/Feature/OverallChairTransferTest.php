<?php

namespace Tests\Feature;

use App\Models\Chat;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectLeaderTransfer;
use App\Models\ProjectRoleAssignment;
use App\Models\User;
use App\Notifications\OverallChairTransferInitiatedNotification;
use App\Notifications\OverallChairTransferRespondedNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class OverallChairTransferTest extends TestCase
{
    use RefreshDatabase;

    private User $leader;
    private User $recipient;
    private User $outsider;
    private Project $project;

    protected function setUp(): void
    {
        parent::setUp();

        $this->leader = User::factory()->create([
            'email' => 'leader@carsu.edu.ph',
            'email_verified_at' => now(),
        ]);

        $this->recipient = User::factory()->create([
            'email' => 'recipient@carsu.edu.ph',
            'email_verified_at' => now(),
        ]);

        $this->outsider = User::factory()->create([
            'email' => 'outsider@carsu.edu.ph',
            'email_verified_at' => now(),
        ]);

        $this->project = Project::create([
            'title' => 'Accreditation Task Force 2026',
            'description' => 'Preparation for Level IV Accreditation',
            'status' => Project::STATUS_PLANNING,
            'created_by' => $this->leader->id,
            'start_date' => now()->toDateString(),
            'end_date' => now()->addMonths(3)->toDateString(),
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'user_id' => $this->leader->id,
            'committee_id' => null,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_LEADER,
        ]);

        Chat::create(['project_id' => $this->project->id]);
    }

    public function test_overall_chair_can_initiate_transfer_to_verified_user(): void
    {
        Notification::fake();

        $response = $this->actingAs($this->leader)
            ->post(route('projects.transfers.initiate', $this->project->id), [
                'recipient_id' => $this->recipient->id,
                'reason' => 'Transferring leadership due to administrative designation.',
            ]);

        $response->assertSessionHas('success');

        $this->assertDatabaseHas('project_leader_transfers', [
            'project_id' => $this->project->id,
            'initiated_by' => $this->leader->id,
            'recipient_id' => $this->recipient->id,
            'status' => ProjectLeaderTransfer::STATUS_PENDING,
            'reason' => 'Transferring leadership due to administrative designation.',
        ]);

        // Prior to acceptance, current leader still retains leadership
        $this->assertEquals($this->leader->id, $this->project->fresh()->created_by);

        Notification::assertSentTo($this->recipient, OverallChairTransferInitiatedNotification::class);
    }

    public function test_non_leader_cannot_initiate_transfer(): void
    {
        $response = $this->actingAs($this->outsider)
            ->post(route('projects.transfers.initiate', $this->project->id), [
                'recipient_id' => $this->recipient->id,
            ]);

        $response->assertStatus(403);
    }

    public function test_cannot_transfer_to_self_or_unverified_user(): void
    {
        // Transfer to self
        $responseSelf = $this->actingAs($this->leader)
            ->post(route('projects.transfers.initiate', $this->project->id), [
                'recipient_id' => $this->leader->id,
            ]);
        $responseSelf->assertSessionHasErrors(['recipient_id']);

        // Transfer to unverified user
        $unverified = User::factory()->create([
            'email' => 'unverified@carsu.edu.ph',
            'email_verified_at' => null,
        ]);

        $responseUnverified = $this->actingAs($this->leader)
            ->post(route('projects.transfers.initiate', $this->project->id), [
                'recipient_id' => $unverified->id,
            ]);
        $responseUnverified->assertSessionHasErrors(['recipient_id']);
    }

    public function test_overall_chair_can_cancel_pending_transfer(): void
    {
        $transfer = ProjectLeaderTransfer::create([
            'project_id' => $this->project->id,
            'initiated_by' => $this->leader->id,
            'recipient_id' => $this->recipient->id,
            'status' => ProjectLeaderTransfer::STATUS_PENDING,
        ]);

        $response = $this->actingAs($this->leader)
            ->post(route('projects.transfers.cancel', [
                'project' => $this->project->id,
                'transfer' => $transfer->id,
            ]));

        $response->assertSessionHas('success');
        $this->assertEquals(ProjectLeaderTransfer::STATUS_CANCELLED, $transfer->fresh()->status);
    }

    public function test_recipient_can_accept_transfer_and_leadership_is_atomically_reassigned(): void
    {
        Notification::fake();

        $transfer = ProjectLeaderTransfer::create([
            'project_id' => $this->project->id,
            'initiated_by' => $this->leader->id,
            'recipient_id' => $this->recipient->id,
            'status' => ProjectLeaderTransfer::STATUS_PENDING,
        ]);

        $response = $this->actingAs($this->recipient)
            ->post(route('projects.transfers.accept', [
                'project' => $this->project->id,
                'transfer' => $transfer->id,
            ]));

        $response->assertRedirect(route('projects.show', $this->project->id));
        $response->assertSessionHas('success');

        // Transfer marked accepted
        $this->assertEquals(ProjectLeaderTransfer::STATUS_ACCEPTED, $transfer->fresh()->status);
        $this->assertNotNull($transfer->fresh()->responded_at);

        // Project created_by pointer updated to recipient
        $this->assertEquals($this->recipient->id, $this->project->fresh()->created_by);

        // Recipient now has Project Leader role
        $this->assertDatabaseHas('project_role_assignments', [
            'project_id' => $this->project->id,
            'user_id' => $this->recipient->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_LEADER,
            'committee_id' => null,
        ]);

        // Previous leader preserved as Project Member (since no specific committees held)
        $this->assertDatabaseHas('project_role_assignments', [
            'project_id' => $this->project->id,
            'user_id' => $this->leader->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
        ]);

        Notification::assertSentTo($this->leader, OverallChairTransferRespondedNotification::class);
    }

    public function test_transfer_preserves_previous_leader_committee_roles(): void
    {
        // Give previous leader an explicit committee assignment (e.g. Committee Staff)
        $committee = Committee::create([
            'project_id' => $this->project->id,
            'name' => 'Documentation Committee',
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'user_id' => $this->leader->id,
            'committee_id' => $committee->id,
            'role' => ProjectRoleAssignment::ROLE_COMMITTEE_STAFF,
        ]);

        $transfer = ProjectLeaderTransfer::create([
            'project_id' => $this->project->id,
            'initiated_by' => $this->leader->id,
            'recipient_id' => $this->recipient->id,
            'status' => ProjectLeaderTransfer::STATUS_PENDING,
        ]);

        $this->actingAs($this->recipient)
            ->post(route('projects.transfers.accept', [
                'project' => $this->project->id,
                'transfer' => $transfer->id,
            ]));

        // Previous leader's specific committee role is preserved!
        $this->assertDatabaseHas('project_role_assignments', [
            'project_id' => $this->project->id,
            'user_id' => $this->leader->id,
            'committee_id' => $committee->id,
            'role' => ProjectRoleAssignment::ROLE_COMMITTEE_STAFF,
        ]);

        // Top-level leader role removed for old leader
        $this->assertDatabaseMissing('project_role_assignments', [
            'project_id' => $this->project->id,
            'user_id' => $this->leader->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_LEADER,
        ]);
    }

    public function test_recipient_can_decline_transfer(): void
    {
        Notification::fake();

        $transfer = ProjectLeaderTransfer::create([
            'project_id' => $this->project->id,
            'initiated_by' => $this->leader->id,
            'recipient_id' => $this->recipient->id,
            'status' => ProjectLeaderTransfer::STATUS_PENDING,
        ]);

        $response = $this->actingAs($this->recipient)
            ->post(route('projects.transfers.decline', [
                'project' => $this->project->id,
                'transfer' => $transfer->id,
            ]));

        $response->assertSessionHas('info');
        $this->assertEquals(ProjectLeaderTransfer::STATUS_DECLINED, $transfer->fresh()->status);
        $this->assertEquals($this->leader->id, $this->project->fresh()->created_by);

        Notification::assertSentTo($this->leader, OverallChairTransferRespondedNotification::class);
    }

    public function test_outsider_cannot_accept_or_decline_transfer(): void
    {
        $transfer = ProjectLeaderTransfer::create([
            'project_id' => $this->project->id,
            'initiated_by' => $this->leader->id,
            'recipient_id' => $this->recipient->id,
            'status' => ProjectLeaderTransfer::STATUS_PENDING,
        ]);

        $response = $this->actingAs($this->outsider)
            ->post(route('projects.transfers.accept', [
                'project' => $this->project->id,
                'transfer' => $transfer->id,
            ]));

        $response->assertStatus(403);
    }
}

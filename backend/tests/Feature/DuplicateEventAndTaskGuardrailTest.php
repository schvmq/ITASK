<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Services\Authorization\RoleRegistry;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class DuplicateEventAndTaskGuardrailTest extends TestCase
{
    use RefreshDatabase;

    private User $chairperson;
    private User $chairA;
    private User $chairB;
    private User $memberA;
    private User $memberB;

    protected function setUp(): void
    {
        parent::setUp();

        $this->chairperson = User::factory()->create(['email_verified_at' => now()]);
        $this->chairA = User::factory()->create(['email_verified_at' => now()]);
        $this->chairB = User::factory()->create(['email_verified_at' => now()]);
        $this->memberA = User::factory()->create(['email_verified_at' => now()]);
        $this->memberB = User::factory()->create(['email_verified_at' => now()]);
    }

    public function test_duplicate_active_event_title_is_blocked_with_existing_event_link_and_archived_allows_recreation(): void
    {
        Storage::fake('local');

        // First event created via web
        $this->actingAs($this->chairperson)
            ->post(route('projects.store'), [
                'title' => 'College Week Celebration 2026',
                'so_number' => 'S.O. No. 901, s. 2026',
                'description' => 'Official college week event',
                'approval_document' => UploadedFile::fake()->create('so901.pdf', 100, 'application/pdf'),
            ])->assertRedirect();

        $existing = Project::where('title', 'College Week Celebration 2026')->firstOrFail();

        // Duplicate normalized title ("  college   week celebration 2026  ") rejected on JSON & Web with existing event link
        $this->actingAs($this->chairA)
            ->postJson(route('projects.store'), [
                'title' => '  college   week celebration 2026  ',
                'description' => 'Accidental duplicate',
                'approval_document' => UploadedFile::fake()->create('so901b.pdf', 100, 'application/pdf'),
            ])
            ->assertStatus(422)
            ->assertJsonPath('existing_project.id', (string) $existing->id)
            ->assertJsonPath('existing_project.url', route('projects.show', $existing->id));

        // Duplicate normalized S.O. number rejected even with different event title
        $this->actingAs($this->chairA)
            ->postJson('/api/projects', [
                'title' => 'Different Title Same Order',
                'so_number' => 's.o.   no. 901, s. 2026',
                'approval_document' => UploadedFile::fake()->create('so901c.pdf', 100, 'application/pdf'),
            ])
            ->assertStatus(422)
            ->assertJsonPath('existing_project.id', (string) $existing->id);

        // Database partial unique constraint blocks concurrent duplicate insert at DB level
        $this->expectException(QueryException::class);
        Project::create([
            'title' => 'COLLEGE WEEK   CELEBRATION 2026',
            'status' => Project::STATUS_PLANNING,
            'created_by' => $this->chairA->id,
        ]);
    }

    public function test_archived_event_does_not_block_creating_new_event_with_same_title(): void
    {
        Storage::fake('local');

        $archived = Project::create([
            'title' => 'Annual Accreditation Review',
            'so_number' => 'S.O. No. 111, s. 2025',
            'status' => Project::STATUS_ARCHIVED,
            'created_by' => $this->chairperson->id,
        ]);

        $this->actingAs($this->chairperson)
            ->post(route('projects.store'), [
                'title' => 'Annual Accreditation Review',
                'so_number' => 'S.O. No. 111, s. 2025',
                'approval_document' => UploadedFile::fake()->create('new.pdf', 100, 'application/pdf'),
            ])->assertRedirect();

        $this->assertSame(2, Project::where('title', 'Annual Accreditation Review')->count());
        $this->assertNotNull($archived->fresh());
    }

    public function test_smart_so_confirm_rejects_duplicate_event_without_creating_duplicate(): void
    {
        Project::create([
            'title' => 'Existing University Event',
            'so_number' => 'S.O. No. 888, s. 2026',
            'status' => Project::STATUS_ACTIVE,
            'created_by' => $this->chairperson->id,
        ]);

        $response = $this->actingAs($this->chairperson)
            ->postJson(route('projects.smart-import.confirm'), [
                'so_number' => 's.o. no. 888, s. 2026',
                'event_title' => 'Another Name Same SO',
                'overall_chair_user_id' => $this->chairperson->id,
                'committees' => [
                    ['name' => 'Program Committee'],
                ],
            ]);

        $response->assertStatus(422)
            ->assertJsonPath('existing_project.title', 'Existing University Event');

        $this->assertSame(1, Project::count());
    }

    public function test_duplicate_task_title_is_blocked_within_same_committee_but_allowed_across_different_committees(): void
    {
        $project = Project::create([
            'title' => 'ITASK Symposium 2026',
            'status' => Project::STATUS_ACTIVE,
            'created_by' => $this->chairperson->id,
        ]);

        $commA = Committee::create(['project_id' => $project->id, 'name' => 'Technical Committee']);
        $commB = Committee::create(['project_id' => $project->id, 'name' => 'Logistics Committee']);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $commA->id,
            'user_id' => $this->chairA->id,
            'role' => RoleRegistry::ROLE_COMMITTEE_CHAIR,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $commA->id,
            'user_id' => $this->memberA->id,
            'role' => RoleRegistry::ROLE_MEMBER,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $commB->id,
            'user_id' => $this->chairB->id,
            'role' => RoleRegistry::ROLE_COMMITTEE_CHAIR,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $commB->id,
            'user_id' => $this->memberB->id,
            'role' => RoleRegistry::ROLE_MEMBER,
        ]);

        $actA1 = Activity::create(['project_id' => $project->id, 'committee_id' => $commA->id, 'created_by' => $this->chairA->id, 'title' => 'Deliverable A1']);
        $actA2 = Activity::create(['project_id' => $project->id, 'committee_id' => $commA->id, 'created_by' => $this->chairA->id, 'title' => 'Deliverable A2']);
        $actB1 = Activity::create(['project_id' => $project->id, 'committee_id' => $commB->id, 'created_by' => $this->chairB->id, 'title' => 'Deliverable B1']);

        Task::create([
            'activity_id' => $actA1->id,
            'assigned_to' => $this->memberA->id,
            'title' => 'Prepare Attendance Sheet',
            'status' => Task::STATUS_TO_DO,
        ]);

        // Same committee (even different deliverable): blocked with session error & duplicate_conflict link
        $this->actingAs($this->chairA)
            ->post(route('projects.committees.activities.tasks.store', [$project, $commA, $actA2]), [
                'title' => '  prepare   attendance sheet ',
                'assigned_to' => $this->memberA->id,
            ])
            ->assertSessionHasErrors('title')
            ->assertSessionHas('duplicate_conflict');

        // Different committee: identical title succeeds cleanly!
        $this->actingAs($this->chairB)
            ->post(route('projects.committees.activities.tasks.store', [$project, $commB, $actB1]), [
                'title' => 'Prepare Attendance Sheet',
                'assigned_to' => $this->memberB->id,
            ])
            ->assertRedirect();

        $this->assertSame(2, Task::where('normalized_title', 'prepare attendance sheet')->count());
    }
}

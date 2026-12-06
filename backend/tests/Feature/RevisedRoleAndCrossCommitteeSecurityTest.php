<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\Chat;
use App\Models\ChecklistItem;
use App\Models\CoChairDesignation;
use App\Models\Committee;
use App\Models\Message;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\TaskEvidence;
use App\Models\User;
use App\Services\Authorization\RoleRegistry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class RevisedRoleAndCrossCommitteeSecurityTest extends TestCase
{
    use RefreshDatabase;

    private User $chairperson;
    private User $eventCoChair;
    private User $committeeChairA;
    private User $committeeCoChairA;
    private User $memberA;
    private User $committeeChairB;
    private User $memberB;
    private User $admin;

    private Project $project;
    private Committee $committeeA;
    private Committee $committeeB;
    private Activity $activityA;
    private Activity $activityB;
    private Task $taskA;
    private Task $taskB;

    protected function setUp(): void
    {
        parent::setUp();

        $this->chairperson = User::factory()->create(['name' => 'Dr. Jaymer Jayoma', 'email' => 'jaymer@carsu.edu.ph', 'email_verified_at' => now()]);
        $this->eventCoChair = User::factory()->create(['name' => 'Dr. Alexander Demetillo', 'email' => 'alex@carsu.edu.ph', 'email_verified_at' => now()]);
        $this->committeeChairA = User::factory()->create(['name' => 'Prof. Roland Abao', 'email' => 'roland@carsu.edu.ph', 'email_verified_at' => now()]);
        $this->committeeCoChairA = User::factory()->create(['name' => 'Prof. Rhea Subere', 'email' => 'rhea@carsu.edu.ph', 'email_verified_at' => now()]);
        $this->memberA = User::factory()->create(['name' => 'Instr. Juan Dela Cruz', 'email' => 'juan@carsu.edu.ph', 'email_verified_at' => now()]);
        $this->committeeChairB = User::factory()->create(['name' => 'Prof. Maria Santos', 'email' => 'maria@carsu.edu.ph', 'email_verified_at' => now()]);
        $this->memberB = User::factory()->create(['name' => 'Instr. Carlos Yulo', 'email' => 'carlos@carsu.edu.ph', 'email_verified_at' => now()]);
        $this->admin = User::factory()->create(['name' => 'System Admin', 'email' => 'sysadmin@carsu.edu.ph', 'email_verified_at' => now(), 'is_admin' => true]);

        $this->project = Project::create([
            'title' => 'CarSU Accreditation Review 2026',
            'status' => Project::STATUS_ACTIVE,
            'created_by' => $this->chairperson->id,
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'user_id' => $this->chairperson->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_LEADER,
            'committee_id' => null,
        ]);

        CoChairDesignation::create([
            'project_id' => $this->project->id,
            'committee_id' => null,
            'user_id' => $this->eventCoChair->id,
            'designated_by' => $this->chairperson->id,
        ]);

        $this->committeeA = Committee::create([
            'project_id' => $this->project->id,
            'name' => 'Curriculum Committee',
        ]);
        $this->committeeB = Committee::create([
            'project_id' => $this->project->id,
            'name' => 'Research Committee',
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'user_id' => $this->committeeChairA->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_COMMITTEE,
            'committee_id' => $this->committeeA->id,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'user_id' => $this->committeeCoChairA->id,
            'role' => ProjectRoleAssignment::ROLE_COMMITTEE_STAFF,
            'committee_id' => $this->committeeA->id,
        ]);
        CoChairDesignation::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committeeA->id,
            'user_id' => $this->committeeCoChairA->id,
            'designated_by' => $this->chairperson->id,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'user_id' => $this->memberA->id,
            'role' => ProjectRoleAssignment::ROLE_COMMITTEE_STAFF,
            'committee_id' => $this->committeeA->id,
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'user_id' => $this->committeeChairB->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_COMMITTEE,
            'committee_id' => $this->committeeB->id,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'user_id' => $this->memberB->id,
            'role' => ProjectRoleAssignment::ROLE_COMMITTEE_STAFF,
            'committee_id' => $this->committeeB->id,
        ]);

        $this->activityA = Activity::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committeeA->id,
            'created_by' => $this->committeeChairA->id,
            'title' => 'Syllabus Alignment Binder',
            'status' => Activity::STATUS_UNDER_REVIEW,
        ]);
        $this->activityB = Activity::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committeeB->id,
            'created_by' => $this->committeeChairB->id,
            'title' => 'Faculty Publication Audit',
            'status' => Activity::STATUS_IN_PROGRESS,
        ]);

        $this->taskA = Task::create([
            'activity_id' => $this->activityA->id,
            'assigned_to' => $this->memberA->id,
            'title' => 'Compile OBE Syllabi',
            'status' => Task::STATUS_UNDER_REVIEW,
            'requires_review' => true,
        ]);
        $this->taskB = Task::create([
            'activity_id' => $this->activityB->id,
            'assigned_to' => $this->memberB->id,
            'title' => 'Verify Scopus Indexing',
            'status' => Task::STATUS_UNDER_REVIEW,
            'requires_review' => true,
        ]);
    }

    public function test_canonical_roles_and_security_schema_columns_exist(): void
    {
        $this->assertSame('Chairperson', RoleRegistry::ROLE_CHAIRPERSON);
        $this->assertSame('Committee Chair', RoleRegistry::ROLE_COMMITTEE_CHAIR);
        $this->assertSame('Co-Chair', RoleRegistry::ROLE_CO_CHAIR);
        $this->assertSame('Member', RoleRegistry::ROLE_MEMBER);
        $this->assertSame('System Administrator', RoleRegistry::ROLE_SYSTEM_ADMIN);

        $this->assertTrue(Schema::hasColumns('projects', ['normalized_title', 'so_number', 'normalized_so_number']));
        $this->assertTrue(Schema::hasColumn('tasks', 'normalized_title'));
        $this->assertTrue(Schema::hasColumns('task_evidences', ['is_shared_event_wide', 'shared_by', 'shared_at']));
    }

    public function test_event_chairperson_cannot_manage_or_review_committee_deliverables_or_tasks(): void
    {
        // Allowed: event-wide monitoring view
        $this->actingAs($this->chairperson)
            ->get(route('projects.committees.activities.show', [$this->project, $this->committeeA, $this->activityA]))
            ->assertOk();

        // Denied: create deliverable, update deliverable, create/update/assign/delete task, review task/deliverable
        $this->actingAs($this->chairperson)
            ->post(route('projects.committees.activities.store', [$this->project, $this->committeeA]), [
                'title' => 'Unauthorized Deliverable',
            ])->assertForbidden();

        $this->actingAs($this->chairperson)
            ->post(route('projects.committees.activities.tasks.store', [$this->project, $this->committeeA, $this->activityA]), [
                'title' => 'Unauthorized Task',
                'assigned_to' => $this->memberA->id,
            ])->assertForbidden();

        $this->actingAs($this->chairperson)
            ->post(route('projects.tasks.store', $this->project), [
                'committee_id' => $this->committeeA->id,
                'activity_id' => $this->activityA->id,
                'title' => 'Unauthorized Project Task',
                'assigned_to' => $this->memberA->id,
            ])->assertForbidden();

        $this->actingAs($this->chairperson)
            ->patch(route('projects.committees.activities.tasks.update', [$this->project, $this->committeeA, $this->activityA, $this->taskA]), [
                'title' => 'Edited By Chairperson',
            ])->assertForbidden();

        $this->actingAs($this->chairperson)
            ->delete(route('projects.committees.activities.tasks.destroy', [$this->project, $this->committeeA, $this->activityA, $this->taskA]))
            ->assertForbidden();

        $this->actingAs($this->chairperson)
            ->post(route('projects.committees.activities.tasks.approve', [$this->project, $this->committeeA, $this->activityA, $this->taskA]))
            ->assertForbidden();

        $this->actingAs($this->chairperson)
            ->post(route('projects.committees.activities.complete', [$this->project, $this->committeeA, $this->activityA]))
            ->assertForbidden();

        // Chairperson dashboard must NOT count committee tasks as Chairperson pending reviews
        $this->actingAs($this->chairperson)
            ->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('pending_reviews_count', 0)
            );
    }

    public function test_event_co_chair_is_read_only_across_event_monitoring(): void
    {
        $this->actingAs($this->eventCoChair)
            ->get(route('projects.show', $this->project))
            ->assertOk();

        $this->actingAs($this->eventCoChair)
            ->get(route('projects.committees.activities.show', [$this->project, $this->committeeA, $this->activityA]))
            ->assertOk();

        $this->actingAs($this->eventCoChair)
            ->post(route('projects.committees.activities.store', [$this->project, $this->committeeA]), [
                'title' => 'Event CoChair Deliverable',
            ])->assertForbidden();

        $this->actingAs($this->eventCoChair)
            ->post(route('projects.committees.activities.tasks.store', [$this->project, $this->committeeA, $this->activityA]), [
                'title' => 'Event CoChair Task',
                'assigned_to' => $this->memberA->id,
            ])->assertForbidden();

        $this->actingAs($this->eventCoChair)
            ->patch(route('projects.committees.activities.tasks.update', [$this->project, $this->committeeA, $this->activityA, $this->taskA]), [
                'title' => 'Reassigned By Event CoChair',
            ])->assertForbidden();

        Storage::fake('local');
        $this->actingAs($this->eventCoChair)
            ->post(route('projects.documents.store', $this->project), [
                'approval_document' => UploadedFile::fake()->create('memo.pdf', 50, 'application/pdf'),
            ])->assertForbidden();
    }

    public function test_committee_chair_has_exclusive_review_and_committee_co_chair_cannot_review_or_create_tasks(): void
    {
        // Committee Co-Chair cannot review/approve/return tasks via web or API
        $this->actingAs($this->committeeCoChairA)
            ->post(route('projects.committees.activities.tasks.approve', [$this->project, $this->committeeA, $this->activityA, $this->taskA]))
            ->assertForbidden();

        $this->actingAs($this->committeeCoChairA)
            ->post(route('projects.committees.activities.tasks.return', [$this->project, $this->committeeA, $this->activityA, $this->taskA]), [
                'review_feedback' => 'Unauthorized return',
            ])->assertForbidden();

        $this->actingAs($this->committeeCoChairA)
            ->postJson("/api/projects/{$this->project->id}/committees/{$this->committeeA->id}/activities/{$this->activityA->id}/tasks/{$this->taskA->id}/approve")
            ->assertForbidden();

        // Committee Co-Chair cannot create/delete tasks or edit task title/deadline/review flags
        $this->actingAs($this->committeeCoChairA)
            ->post(route('projects.committees.activities.tasks.store', [$this->project, $this->committeeA, $this->activityA]), [
                'title' => 'CoChair Created Task',
                'assigned_to' => $this->memberA->id,
            ])->assertForbidden();

        $this->actingAs($this->committeeCoChairA)
            ->patch(route('projects.committees.activities.tasks.update', [$this->project, $this->committeeA, $this->activityA, $this->taskA]), [
                'title' => 'Changed Title',
            ])->assertForbidden();

        $this->actingAs($this->committeeCoChairA)
            ->post(route('projects.committees.activities.tasks.checklist.store', [$this->project, $this->committeeA, $this->activityA, $this->taskA]), [
                'content' => 'Checklist by CoChair',
            ])->assertForbidden();

        // Committee Co-Chair CAN assist reassigning existing task in own committee
        $this->actingAs($this->committeeCoChairA)
            ->patch(route('projects.committees.activities.tasks.update', [$this->project, $this->committeeA, $this->activityA, $this->taskA]), [
                'assigned_to' => $this->committeeCoChairA->id,
            ])->assertRedirect();

        // Owning Committee Chair exclusively approves the task
        $this->actingAs($this->committeeChairA)
            ->post(route('projects.committees.activities.tasks.approve', [$this->project, $this->committeeA, $this->activityA, $this->taskA]), [
                'review_feedback' => 'Verified and complete.',
            ])->assertRedirect();
        $this->assertSame(Task::STATUS_COMPLETED, $this->taskA->fresh()->status);

        // Notification constructor type mismatch bug on ApiTaskWorkflowController::approveTask is fixed for Committee Chair
        $this->actingAs($this->committeeChairB)
            ->postJson("/api/projects/{$this->project->id}/committees/{$this->committeeB->id}/activities/{$this->activityB->id}/tasks/{$this->taskB->id}/approve")
            ->assertOk();
    }

    public function test_cross_committee_isolation_blocks_urls_payloads_project_task_store_profiles_and_chat(): void
    {
        // Member A & Chair A cannot open Committee B deliverable URL
        $this->actingAs($this->memberA)
            ->get(route('projects.committees.activities.show', [$this->project, $this->committeeB, $this->activityB]))
            ->assertForbidden();
        $this->actingAs($this->committeeChairA)
            ->get(route('projects.committees.activities.show', [$this->project, $this->committeeB, $this->activityB]))
            ->assertForbidden();

        // Committee Chair A cannot create task inside Committee B via projects.tasks.store
        $this->actingAs($this->committeeChairA)
            ->post(route('projects.tasks.store', $this->project), [
                'committee_id' => $this->committeeB->id,
                'activity_id' => $this->activityB->id,
                'title' => 'Cross Committee Injection',
                'assigned_to' => $this->memberB->id,
            ])->assertForbidden();

        // Projects Show Inertia props for Member A strip Committee B internals (summary only)
        $this->actingAs($this->memberA)
            ->get(route('projects.show', $this->project))
            ->assertOk()
            ->assertInertia(function (Assert $page) {
                $projectProps = $page->toArray()['props']['project'];
                $commB = collect($projectProps['committees'])->firstWhere('id', (string) $this->committeeB->id);
                $this->assertNotNull($commB);
                $this->assertFalse($commB['can']['view']);
                $this->assertEmpty($commB['activities']);
                $this->assertEmpty($commB['members']);
                $this->assertNull($commB['head']);
                $this->assertNull($commB['leadName']);

                $leakedTaskIds = collect($projectProps['tasks'] ?? [])->pluck('id')->all();
                $this->assertNotContains((string) $this->taskB->id, $leakedTaskIds);

                $leakedActivityIds = collect($projectProps['activities'] ?? [])->pluck('id')->all();
                $this->assertNotContains((string) $this->activityB->id, $leakedActivityIds);

                $leakedStaffIds = collect($projectProps['projectStaff'] ?? [])->pluck('id')->all();
                $this->assertNotContains($this->committeeChairB->id, $leakedStaffIds);

                $leakedMemberIds = collect($projectProps['projectMembers'] ?? [])->pluck('id')->all();
                $this->assertNotContains($this->memberB->id, $leakedMemberIds);
            });

        // MemberProfile Show for Member A viewing Member B must not expose Committee B task
        $this->actingAs($this->memberA)
            ->get(route('users.show', $this->memberB) . '?project_id=' . $this->project->id)
            ->assertOk()
            ->assertInertia(function (Assert $page) {
                $tasks = collect($page->toArray()['props']['assignedTasks'] ?? []);
                $this->assertFalse($tasks->contains('id', $this->taskB->id));
            });

        // Member A cannot rename Committee A chat settings
        $commChat = Chat::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committeeA->id,
            'type' => Chat::TYPE_COMMITTEE,
            'name' => 'Curriculum Chat',
        ]);
        $this->actingAs($this->memberA)
            ->patch(route('chat.settings.update', $commChat), ['name' => 'Hijacked Name'])
            ->assertForbidden();
    }

    public function test_system_administrator_is_excluded_from_event_committee_so_and_review_operations(): void
    {
        $this->actingAs($this->admin)
            ->get(route('projects.smart-import.create'))
            ->assertForbidden();

        $this->actingAs($this->admin)
            ->post(route('projects.smart-import.parse'), ['sample' => true])
            ->assertForbidden();

        $this->actingAs($this->admin)
            ->get(route('projects.committees.show', [$this->project, $this->committeeA]))
            ->assertForbidden();

        $this->actingAs($this->admin)
            ->get(route('projects.committees.activities.show', [$this->project, $this->committeeA, $this->activityA]))
            ->assertForbidden();

        $this->actingAs($this->admin)
            ->post(route('projects.committees.activities.tasks.approve', [$this->project, $this->committeeA, $this->activityA, $this->taskA]))
            ->assertForbidden();
    }

    public function test_owning_committee_chair_can_manage_own_members_but_not_other_committees_or_event_leadership(): void
    {
        $unassignedParticipant = User::factory()->create(['email' => 'unassigned.part@carsu.edu.ph', 'email_verified_at' => now()]);
        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'user_id' => $unassignedParticipant->id,
            'role' => RoleRegistry::ROLE_MEMBER,
            'committee_id' => null,
        ]);

        // Owning Committee Chair A CAN add a Member to Committee A
        $this->actingAs($this->committeeChairA)
            ->post(route('projects.committees.members.store', [$this->project, $this->committeeA]), [
                'user_id' => $unassignedParticipant->id,
            ])->assertRedirect();

        $this->assertDatabaseHas('project_role_assignments', [
            'project_id' => $this->project->id,
            'committee_id' => $this->committeeA->id,
            'user_id' => $unassignedParticipant->id,
        ]);

        // Owning Committee Chair A CANNOT manage Committee B members or edit committee metadata / event leadership
        $this->actingAs($this->committeeChairA)
            ->post(route('projects.committees.members.store', [$this->project, $this->committeeB]), [
                'user_id' => $unassignedParticipant->id,
            ])->assertForbidden();

        $this->actingAs($this->committeeChairA)
            ->delete(route('projects.committees.members.destroy', [$this->project, $this->committeeB, $this->memberB]))
            ->assertForbidden();

        $this->actingAs($this->committeeChairA)
            ->patch(route('projects.committees.update', [$this->project, $this->committeeA]), [
                'name' => 'Renamed By Chair A',
            ])->assertForbidden();

        $this->actingAs($this->committeeChairA)
            ->post(route('projects.co-chairs.store', $this->project), [
                'user_id' => $unassignedParticipant->id,
            ])->assertForbidden();

        // Committee Co-Chair A CANNOT manage committee membership
        $this->actingAs($this->committeeCoChairA)
            ->post(route('projects.committees.members.store', [$this->project, $this->committeeA]), [
                'user_id' => $unassignedParticipant->id,
            ])->assertForbidden();

        $this->actingAs($this->committeeCoChairA)
            ->delete(route('projects.committees.members.destroy', [$this->project, $this->committeeA, $unassignedParticipant]))
            ->assertForbidden();

        // Owning Committee Chair A CAN remove a Member from Committee A via web and API
        $this->actingAs($this->committeeChairA)
            ->delete(route('projects.committees.members.destroy', [$this->project, $this->committeeA, $unassignedParticipant]))
            ->assertRedirect();

        $this->assertDatabaseMissing('project_role_assignments', [
            'project_id' => $this->project->id,
            'committee_id' => $this->committeeA->id,
            'user_id' => $unassignedParticipant->id,
        ]);
    }

    public function test_task_assignment_rejects_non_committee_members_and_never_auto_enrolls(): void
    {
        $eventOnlyMember = User::factory()->create(['email' => 'event.only@carsu.edu.ph', 'email_verified_at' => now()]);
        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'user_id' => $eventOnlyMember->id,
            'role' => RoleRegistry::ROLE_MEMBER,
            'committee_id' => null,
        ]);

        // Assigning an event participant who is NOT a member of Committee A must fail validation (even with from_deliberation=true)
        $this->actingAs($this->committeeChairA)
            ->post(route('projects.committees.activities.tasks.store', [$this->project, $this->committeeA, $this->activityA]), [
                'title' => 'Disallowed Unenrolled Assignee Task',
                'assigned_to' => $eventOnlyMember->id,
                'from_deliberation' => true,
            ])->assertSessionHasErrors('assigned_to');

        $this->actingAs($this->committeeChairA)
            ->post(route('projects.tasks.store', $this->project), [
                'committee_id' => $this->committeeA->id,
                'activity_id' => $this->activityA->id,
                'title' => 'Disallowed Project Task Assignee',
                'assigned_to' => $this->memberB->id,
            ])->assertSessionHasErrors('assigned_to');

        // Reassigning an existing task to a member of Committee B (not Committee A) must fail validation
        $this->actingAs($this->committeeCoChairA)
            ->patch(route('projects.committees.activities.tasks.update', [$this->project, $this->committeeA, $this->activityA, $this->taskA]), [
                'assigned_to' => $this->memberB->id,
            ])->assertSessionHasErrors('assigned_to');

        // API task creation must also reject non-committee members
        $this->actingAs($this->committeeChairA)
            ->postJson("/api/projects/{$this->project->id}/committees/{$this->committeeA->id}/activities/{$this->activityA->id}/tasks", [
                'title' => 'API Disallowed Assignee Task',
                'assigned_to' => $this->memberB->id,
            ])->assertStatus(422)
            ->assertJsonValidationErrors('assigned_to');

        // Ensure neither eventOnlyMember nor memberB was silently enrolled into Committee A
        $this->assertDatabaseMissing('project_role_assignments', [
            'project_id' => $this->project->id,
            'committee_id' => $this->committeeA->id,
            'user_id' => $eventOnlyMember->id,
        ]);
        $this->assertDatabaseMissing('project_role_assignments', [
            'project_id' => $this->project->id,
            'committee_id' => $this->committeeA->id,
            'user_id' => $this->memberB->id,
        ]);
    }

    public function test_removing_member_preserves_historical_tasks_submissions_and_evidence_while_handling_active_assignments(): void
    {
        Storage::fake('local');

        $activeTask = Task::create([
            'activity_id' => $this->activityA->id,
            'assigned_to' => $this->memberA->id,
            'title' => 'Active In Progress Task',
            'status' => Task::STATUS_IN_PROGRESS,
        ]);
        DB::table('task_assignees')->insert([
            ['task_id' => $activeTask->id, 'user_id' => $this->memberA->id, 'created_at' => now(), 'updated_at' => now()],
            ['task_id' => $this->taskA->id, 'user_id' => $this->memberA->id, 'created_at' => now(), 'updated_at' => now()],
        ]);

        $evidence = TaskEvidence::create([
            'task_id' => $this->taskA->id,
            'uploaded_by' => $this->memberA->id,
            'original_name' => 'submitted_mov.pdf',
            'file_path' => 'task_evidences/submitted_mov.pdf',
            'file_size' => 2048,
            'mime_type' => 'application/pdf',
        ]);

        $this->actingAs($this->committeeChairA)
            ->delete(route('projects.committees.members.destroy', [$this->project, $this->committeeA, $this->memberA]))
            ->assertRedirect();

        // Active incomplete task is cleanly unassigned (record kept intact)
        $this->assertDatabaseHas('tasks', [
            'id' => $activeTask->id,
            'status' => Task::STATUS_IN_PROGRESS,
            'assigned_to' => null,
        ]);
        $this->assertDatabaseMissing('task_assignees', [
            'task_id' => $activeTask->id,
            'user_id' => $this->memberA->id,
        ]);

        // Historical Under Review task, assignee attribution, and supporting evidence remain intact
        $this->assertDatabaseHas('tasks', [
            'id' => $this->taskA->id,
            'status' => Task::STATUS_UNDER_REVIEW,
            'assigned_to' => $this->memberA->id,
        ]);
        $this->assertDatabaseHas('task_evidences', [
            'id' => $evidence->id,
            'task_id' => $this->taskA->id,
            'uploaded_by' => $this->memberA->id,
        ]);
    }
}

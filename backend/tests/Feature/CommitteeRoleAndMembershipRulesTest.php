<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\ChecklistItem;
use App\Models\CoChairDesignation;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\TaskEvidence;
use App\Models\User;
use App\Services\Authorization\RoleRegistry;
use App\Services\Committees\CommitteeMembershipService;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class CommitteeRoleAndMembershipRulesTest extends TestCase
{
    protected function makeVerifiedUser(string $name, string $email): User
    {
        return User::factory()->create([
            'name' => $name,
            'email' => $email,
            'email_verified_at' => now(),
            'is_admin' => false,
        ]);
    }

    public function test_a1_and_a2_chairperson_and_owning_committee_chair_can_manage_only_their_committee_members(): void
    {
        $chairperson = $this->makeVerifiedUser('Chairperson', 'chairperson@carsu.edu.ph');
        $chairA = $this->makeVerifiedUser('Chair A', 'chaira@carsu.edu.ph');
        $chairB = $this->makeVerifiedUser('Chair B', 'chairb@carsu.edu.ph');
        $candidate = $this->makeVerifiedUser('Candidate Member', 'cand@carsu.edu.ph');

        $project = Project::create([
            'title' => 'ITASK Audit Event',
            'status' => 'Active',
            'created_by' => $chairperson->id,
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $chairperson->id,
            'role' => RoleRegistry::ROLE_CHAIRPERSON,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $candidate->id,
            'role' => RoleRegistry::ROLE_MEMBER,
        ]);

        $commA = Committee::create(['project_id' => $project->id, 'name' => 'Committee Alpha']);
        $commB = Committee::create(['project_id' => $project->id, 'name' => 'Committee Beta']);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $commA->id,
            'user_id' => $chairA->id,
            'role' => RoleRegistry::ROLE_COMMITTEE_CHAIR,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $commB->id,
            'user_id' => $chairB->id,
            'role' => RoleRegistry::ROLE_COMMITTEE_CHAIR,
        ]);

        // A1: Owning Committee Chair can add Member to own committee
        $this->actingAs($chairA)
            ->post("/projects/{$project->id}/committees/{$commA->id}/members", [
                'user_id' => $candidate->id,
            ])
            ->assertRedirect();

        $this->assertTrue(
            ProjectRoleAssignment::where('project_id', $project->id)
                ->where('committee_id', $commA->id)
                ->where('user_id', $candidate->id)
                ->where('role', RoleRegistry::ROLE_MEMBER)
                ->exists()
        );

        // A2: Chair A cannot add member to sibling Committee Beta
        $this->actingAs($chairA)
            ->post("/projects/{$project->id}/committees/{$commB->id}/members", [
                'user_id' => $candidate->id,
            ])
            ->assertForbidden();

        // A1: Owning Committee Chair can remove Member from own committee
        $this->actingAs($chairA)
            ->delete("/projects/{$project->id}/committees/{$commA->id}/members/{$candidate->id}")
            ->assertRedirect();

        $this->assertFalse(
            ProjectRoleAssignment::where('project_id', $project->id)
                ->where('committee_id', $commA->id)
                ->where('user_id', $candidate->id)
                ->exists()
        );

        // A1: Event Chairperson can add and remove Member in Committee Beta
        $this->actingAs($chairperson)
            ->post("/projects/{$project->id}/committees/{$commB->id}/members", [
                'user_id' => $candidate->id,
            ])
            ->assertRedirect();

        $this->assertTrue(
            ProjectRoleAssignment::where('project_id', $project->id)
                ->where('committee_id', $commB->id)
                ->where('user_id', $candidate->id)
                ->exists()
        );
    }

    public function test_a3_committee_co_chair_is_blocked_from_management_deliverables_config_review_and_sharing(): void
    {
        $chairperson = $this->makeVerifiedUser('Chairperson', 'chair@carsu.edu.ph');
        $commChair = $this->makeVerifiedUser('Committee Chair', 'commchair@carsu.edu.ph');
        $coChair = $this->makeVerifiedUser('Co-Chair', 'cochair@carsu.edu.ph');
        $member = $this->makeVerifiedUser('Member', 'member@carsu.edu.ph');
        $outsider = $this->makeVerifiedUser('Outsider', 'outsider@carsu.edu.ph');

        $project = Project::create([
            'title' => 'Co-Chair Boundary Event',
            'status' => 'Active',
            'created_by' => $chairperson->id,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $chairperson->id,
            'role' => RoleRegistry::ROLE_CHAIRPERSON,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $outsider->id,
            'role' => RoleRegistry::ROLE_MEMBER,
        ]);

        $committee = Committee::create(['project_id' => $project->id, 'name' => 'Secretariat']);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $commChair->id,
            'role' => RoleRegistry::ROLE_COMMITTEE_CHAIR,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $coChair->id,
            'role' => RoleRegistry::ROLE_MEMBER,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $member->id,
            'role' => RoleRegistry::ROLE_MEMBER,
        ]);
        CoChairDesignation::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $coChair->id,
            'designated_by' => $commChair->id,
        ]);

        $activity = Activity::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'created_by' => $commChair->id,
            'title' => 'Draft Deliverable',
            'status' => Activity::STATUS_UNDER_REVIEW,
        ]);

        $task = Task::create([
            'activity_id' => $activity->id,
            'title' => 'Review Task',
            'status' => Task::STATUS_UNDER_REVIEW,
            'assigned_to' => $member->id,
            'requires_review' => true,
        ]);

        $evidence = TaskEvidence::create([
            'task_id' => $task->id,
            'uploaded_by' => $member->id,
            'original_name' => 'mov.pdf',
            'file_path' => 'evidences/mov.pdf',
            'mime_type' => 'application/pdf',
            'file_size' => 1024,
            'is_shared_event_wide' => false,
        ]);

        // Co-Chair cannot manage membership, create deliverables/tasks, manage checklists, approve/return, or toggle sharing
        $this->actingAs($coChair)
            ->post("/projects/{$project->id}/committees/{$committee->id}/members", ['user_id' => $outsider->id])
            ->assertForbidden();

        $this->actingAs($coChair)
            ->post("/projects/{$project->id}/committees/{$committee->id}/activities", ['title' => 'New Deliverable'])
            ->assertForbidden();

        $this->actingAs($coChair)
            ->post("/projects/{$project->id}/committees/{$committee->id}/activities/{$activity->id}/tasks", ['title' => 'New Task'])
            ->assertForbidden();

        $this->actingAs($coChair)
            ->post("/projects/{$project->id}/committees/{$committee->id}/activities/{$activity->id}/tasks/{$task->id}/checklist", ['content' => 'Item'])
            ->assertForbidden();

        $this->actingAs($coChair)
            ->post("/projects/{$project->id}/committees/{$committee->id}/activities/{$activity->id}/tasks/{$task->id}/approve")
            ->assertForbidden();

        $this->actingAs($coChair)
            ->post("/projects/{$project->id}/committees/{$committee->id}/activities/{$activity->id}/complete")
            ->assertForbidden();

        $this->actingAs($coChair)
            ->patch("/projects/{$project->id}/committees/{$committee->id}/activities/{$activity->id}/tasks/{$task->id}/evidence/{$evidence->id}/share")
            ->assertForbidden();

        // Co-Chair CAN reassign an existing task to an existing committee Member
        $this->actingAs($coChair)
            ->patch("/projects/{$project->id}/committees/{$committee->id}/activities/{$activity->id}/tasks/{$task->id}", [
                'assigned_to' => $member->id,
            ])
            ->assertRedirect();
    }

    public function test_a4_and_a5_task_assignment_blocks_outsiders_without_auto_enrollment(): void
    {
        $chairperson = $this->makeVerifiedUser('Chairperson', 'chair@carsu.edu.ph');
        $commChair = $this->makeVerifiedUser('Committee Chair', 'cc@carsu.edu.ph');
        $member = $this->makeVerifiedUser('Committee Member', 'm@carsu.edu.ph');
        $nonCommitteeUser = $this->makeVerifiedUser('Outside Event User', 'out@carsu.edu.ph');

        $project = Project::create([
            'title' => 'No Auto Enroll Event',
            'status' => 'Active',
            'created_by' => $chairperson->id,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $nonCommitteeUser->id,
            'role' => RoleRegistry::ROLE_MEMBER,
        ]);

        $committee = Committee::create(['project_id' => $project->id, 'name' => 'Programs']);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $commChair->id,
            'role' => RoleRegistry::ROLE_COMMITTEE_CHAIR,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $member->id,
            'role' => RoleRegistry::ROLE_MEMBER,
        ]);

        $activity = Activity::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'created_by' => $commChair->id,
            'title' => 'Program Prep',
            'status' => Activity::STATUS_TO_DO,
        ]);

        // Assigning non-committee user fails validation and does NOT auto-enroll
        $this->actingAs($commChair)
            ->postJson("/projects/{$project->id}/committees/{$committee->id}/activities/{$activity->id}/tasks", [
                'title' => 'Assign Outsider Test',
                'assigned_to' => $nonCommitteeUser->id,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['assigned_to']);

        $this->assertFalse(
            ProjectRoleAssignment::where('project_id', $project->id)
                ->where('committee_id', $committee->id)
                ->where('user_id', $nonCommitteeUser->id)
                ->exists()
        );

        // Assigning existing committee member succeeds
        $this->actingAs($commChair)
            ->post("/projects/{$project->id}/committees/{$committee->id}/activities/{$activity->id}/tasks", [
                'title' => 'Assign Committee Member Test',
                'assigned_to' => $member->id,
            ])
            ->assertRedirect();

        $this->assertTrue(Task::where('activity_id', $activity->id)->where('assigned_to', $member->id)->exists());
    }

    public function test_a6_member_removal_preserves_submitted_completed_history_and_evidence(): void
    {
        $chairperson = $this->makeVerifiedUser('Chairperson', 'chair@carsu.edu.ph');
        $commChair = $this->makeVerifiedUser('Comm Chair', 'cc@carsu.edu.ph');
        $member = $this->makeVerifiedUser('Departing Member', 'dep@carsu.edu.ph');

        $project = Project::create([
            'title' => 'History Preservation Event',
            'status' => 'Active',
            'created_by' => $chairperson->id,
        ]);
        $committee = Committee::create(['project_id' => $project->id, 'name' => 'Documentation']);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $commChair->id,
            'role' => RoleRegistry::ROLE_COMMITTEE_CHAIR,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $member->id,
            'role' => RoleRegistry::ROLE_MEMBER,
        ]);
        CoChairDesignation::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $member->id,
            'designated_by' => $commChair->id,
        ]);

        $activity = Activity::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'created_by' => $commChair->id,
            'title' => 'Deliverable One',
            'status' => Activity::STATUS_IN_PROGRESS,
        ]);

        $openTask = Task::create([
            'activity_id' => $activity->id,
            'title' => 'Open Task',
            'status' => Task::STATUS_IN_PROGRESS,
            'assigned_to' => $member->id,
        ]);
        $returnedTask = Task::create([
            'activity_id' => $activity->id,
            'title' => 'Returned Task',
            'status' => Task::STATUS_RETURNED,
            'assigned_to' => $member->id,
        ]);
        $completedTask = Task::create([
            'activity_id' => $activity->id,
            'title' => 'Completed Task',
            'status' => Task::STATUS_COMPLETED,
            'assigned_to' => $member->id,
        ]);
        $underReviewTask = Task::create([
            'activity_id' => $activity->id,
            'title' => 'Under Review Task',
            'status' => Task::STATUS_UNDER_REVIEW,
            'assigned_to' => $member->id,
        ]);

        foreach ([$openTask, $completedTask, $underReviewTask] as $t) {
            DB::table('task_assignees')->insert([
                'task_id' => $t->id,
                'user_id' => $member->id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        ChecklistItem::create(['task_id' => $completedTask->id, 'content' => 'Done item', 'is_completed' => true, 'order' => 0]);
        $evidence = TaskEvidence::create([
            'task_id' => $completedTask->id,
            'uploaded_by' => $member->id,
            'original_name' => 'final-mov.pdf',
            'file_path' => 'evidences/final-mov.pdf',
            'mime_type' => 'application/pdf',
            'file_size' => 2048,
        ]);

        app(CommitteeMembershipService::class)->removeMember($project, $committee, $member);

        // Co-Chair designation and committee role assignment cleared
        $this->assertFalse(CoChairDesignation::where('committee_id', $committee->id)->where('user_id', $member->id)->exists());
        $this->assertFalse(ProjectRoleAssignment::where('committee_id', $committee->id)->where('user_id', $member->id)->exists());

        // Open tasks unassigned; Under Review & Completed preserved
        $this->assertNull($openTask->fresh()->assigned_to);
        $this->assertNull($returnedTask->fresh()->assigned_to);
        $this->assertSame($member->id, $completedTask->fresh()->assigned_to);
        $this->assertSame($member->id, $underReviewTask->fresh()->assigned_to);

        // Historical task_assignees, checklist items, and evidence preserved
        $this->assertTrue(DB::table('task_assignees')->where('task_id', $openTask->id)->where('user_id', $member->id)->exists());
        $this->assertTrue(DB::table('task_assignees')->where('task_id', $completedTask->id)->where('user_id', $member->id)->exists());
        $this->assertTrue(ChecklistItem::where('task_id', $completedTask->id)->exists());
        $this->assertTrue(TaskEvidence::where('id', $evidence->id)->exists());
    }
}

<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\ChecklistItem;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TaskChecklistReopenAndChairViewOnlyTest extends TestCase
{
    use RefreshDatabase;

    private function createVerifiedUser(string $name): User
    {
        $user = User::create([
            'name' => $name,
            'email' => strtolower(str_replace(' ', '_', $name)) . '_' . uniqid() . '@carsu.edu.ph',
            'password' => 'SecurePass123!',
        ]);
        $user->forceFill(['email_verified_at' => now()])->save();

        return $user;
    }

    /**
     * @return array{project: Project, committee: Committee, activity: Activity, chair: User, member: User}
     */
    private function seedCommitteeContext(): array
    {
        $chair = $this->createVerifiedUser('Chair User');
        $member = $this->createVerifiedUser('Member User');

        $project = Project::create([
            'title' => 'Checklist Reopen Event',
            'status' => Project::STATUS_PLANNING,
            'created_by' => $chair->id,
        ]);

        $committee = Committee::create([
            'project_id' => $project->id,
            'name' => 'Program Committee',
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $chair->id,
            'role' => ProjectRoleAssignment::ROLE_COMMITTEE_CHAIR,
            'committee_id' => $committee->id,
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $member->id,
            'role' => ProjectRoleAssignment::ROLE_MEMBER,
            'committee_id' => $committee->id,
        ]);

        $activity = Activity::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'created_by' => $chair->id,
            'title' => 'Event Logistics Deliverable',
            'status' => Activity::STATUS_IN_PROGRESS,
        ]);

        return compact('project', 'committee', 'activity', 'chair', 'member');
    }

    public function test_adding_subtask_to_completed_standard_task_via_web_reverts_status_to_in_progress(): void
    {
        ['project' => $project, 'committee' => $committee, 'activity' => $activity, 'member' => $member] = $this->seedCommitteeContext();

        $task = Task::create([
            'activity_id' => $activity->id,
            'assigned_to' => $member->id,
            'title' => 'Inspect Venue',
            'status' => Task::STATUS_COMPLETED,
            'requires_review' => false,
        ]);

        ChecklistItem::create([
            'task_id' => $task->id,
            'content' => 'Check microphones',
            'is_completed' => true,
            'order' => 0,
        ]);

        $response = $this->actingAs($member)->postJson(
            route('projects.committees.activities.tasks.checklist.store', [$project, $committee, $activity, $task]),
            ['content' => 'Prepare backup cables', 'is_completed' => false, 'order' => 1]
        );

        $response->assertCreated()
            ->assertJsonPath('item.content', 'Prepare backup cables')
            ->assertJsonPath('task_status', Task::STATUS_IN_PROGRESS);

        $this->assertSame(Task::STATUS_IN_PROGRESS, $task->fresh()->status);
    }

    public function test_adding_subtask_to_completed_standard_task_via_api_reverts_status_to_in_progress(): void
    {
        ['project' => $project, 'committee' => $committee, 'activity' => $activity, 'member' => $member] = $this->seedCommitteeContext();

        $task = Task::create([
            'activity_id' => $activity->id,
            'assigned_to' => $member->id,
            'title' => 'Stage Setup',
            'status' => Task::STATUS_COMPLETED,
            'requires_review' => false,
        ]);

        $response = $this->actingAs($member)->postJson(
            "/api/projects/{$project->id}/committees/{$committee->id}/activities/{$activity->id}/tasks/{$task->id}/checklist",
            ['content' => 'Test lighting rig']
        );

        $response->assertCreated()
            ->assertJsonPath('task_status', Task::STATUS_IN_PROGRESS);

        $this->assertSame(Task::STATUS_IN_PROGRESS, $task->fresh()->status);
    }

    public function test_unchecking_checklist_item_on_completed_standard_task_reverts_status_to_in_progress(): void
    {
        ['project' => $project, 'committee' => $committee, 'activity' => $activity, 'member' => $member] = $this->seedCommitteeContext();

        $task = Task::create([
            'activity_id' => $activity->id,
            'assigned_to' => $member->id,
            'title' => 'Print Name Tags',
            'status' => Task::STATUS_COMPLETED,
            'requires_review' => false,
        ]);

        $item = ChecklistItem::create([
            'task_id' => $task->id,
            'content' => 'Sort by committee',
            'is_completed' => true,
            'order' => 0,
        ]);

        $response = $this->actingAs($member)->patchJson(
            route('projects.committees.activities.tasks.checklist.update', [$project, $committee, $activity, $task, $item]),
            ['is_completed' => false]
        );

        $response->assertOk()
            ->assertJsonPath('task_status', Task::STATUS_IN_PROGRESS);

        $this->assertSame(Task::STATUS_IN_PROGRESS, $task->fresh()->status);
    }

    public function test_member_can_manually_reopen_completed_standard_task_to_in_progress(): void
    {
        ['project' => $project, 'committee' => $committee, 'activity' => $activity, 'member' => $member] = $this->seedCommitteeContext();

        $task = Task::create([
            'activity_id' => $activity->id,
            'assigned_to' => $member->id,
            'title' => 'Mistakenly Completed Task',
            'status' => Task::STATUS_COMPLETED,
            'requires_review' => false,
        ]);

        $response = $this->actingAs($member)->patch(
            route('projects.committees.activities.tasks.update', [$project, $committee, $activity, $task]),
            ['status' => Task::STATUS_IN_PROGRESS]
        );

        $response->assertRedirect();
        $this->assertSame(Task::STATUS_IN_PROGRESS, $task->fresh()->status);
    }

    public function test_review_required_completed_task_cannot_be_reopened_directly_by_member(): void
    {
        ['project' => $project, 'committee' => $committee, 'activity' => $activity, 'member' => $member] = $this->seedCommitteeContext();

        $task = Task::create([
            'activity_id' => $activity->id,
            'assigned_to' => $member->id,
            'title' => 'Chair Approved Task',
            'status' => Task::STATUS_COMPLETED,
            'requires_review' => true,
        ]);

        $patchResponse = $this->actingAs($member)->patch(
            route('projects.committees.activities.tasks.update', [$project, $committee, $activity, $task]),
            ['status' => Task::STATUS_IN_PROGRESS]
        );

        $patchResponse->assertSessionHasErrors('status');
        $this->assertSame(Task::STATUS_COMPLETED, $task->fresh()->status);

        $checklistResponse = $this->actingAs($member)->postJson(
            route('projects.committees.activities.tasks.checklist.store', [$project, $committee, $activity, $task]),
            ['content' => 'Post-approval note']
        );

        $checklistResponse->assertCreated()
            ->assertJsonPath('task_status', Task::STATUS_COMPLETED);
        $this->assertSame(Task::STATUS_COMPLETED, $task->fresh()->status);
    }

    public function test_assigned_member_can_upload_evidence_on_standard_completed_task_but_not_review_locked_tasks(): void
    {
        ['project' => $project, 'committee' => $committee, 'activity' => $activity, 'member' => $member] = $this->seedCommitteeContext();

        $standardCompleted = Task::create([
            'activity_id' => $activity->id,
            'assigned_to' => $member->id,
            'title' => 'Standard Completed Task',
            'status' => Task::STATUS_COMPLETED,
            'requires_review' => false,
        ]);

        $reviewCompleted = Task::create([
            'activity_id' => $activity->id,
            'assigned_to' => $member->id,
            'title' => 'Approved Review Task',
            'status' => Task::STATUS_COMPLETED,
            'requires_review' => true,
        ]);

        \Illuminate\Support\Facades\Storage::fake('local');

        $standardFile = \Illuminate\Http\UploadedFile::fake()->create('standard_mov.pdf', 100, 'application/pdf');
        $this->actingAs($member)->post(
            route('projects.committees.activities.tasks.evidence.store', [$project, $committee, $activity, $standardCompleted]),
            ['file' => $standardFile, 'remarks' => 'Post-completion MOV']
        )->assertRedirect();

        $this->assertDatabaseHas('task_evidences', [
            'task_id' => $standardCompleted->id,
            'original_name' => 'standard_mov.pdf',
        ]);

        $reviewFile = \Illuminate\Http\UploadedFile::fake()->create('blocked_mov.pdf', 100, 'application/pdf');
        $this->actingAs($member)->post(
            route('projects.committees.activities.tasks.evidence.store', [$project, $committee, $activity, $reviewCompleted]),
            ['file' => $reviewFile]
        )->assertForbidden();

        $this->assertDatabaseMissing('task_evidences', [
            'task_id' => $reviewCompleted->id,
            'original_name' => 'blocked_mov.pdf',
        ]);
    }

    public function test_committee_show_and_timeline_api_serialize_full_task_modal_payload(): void
    {
        ['project' => $project, 'committee' => $committee, 'activity' => $activity, 'member' => $member] = $this->seedCommitteeContext();

        $task = Task::create([
            'activity_id' => $activity->id,
            'assigned_to' => $member->id,
            'title' => 'Inspect Venue Lighting',
            'status' => Task::STATUS_IN_PROGRESS,
            'requires_review' => false,
        ]);

        ChecklistItem::create([
            'task_id' => $task->id,
            'content' => 'Test spotlights',
            'is_completed' => true,
            'order' => 0,
        ]);

        \App\Models\TaskEvidence::create([
            'task_id' => $task->id,
            'uploaded_by' => $member->id,
            'original_name' => 'lighting_check.pdf',
            'file_path' => 'task_evidences/lighting_check.pdf',
            'file_size' => 1024,
            'mime_type' => 'application/pdf',
        ]);

        $committeePage = $this->actingAs($member)
            ->get(route('projects.committees.show', [$project, $committee]))
            ->assertOk();

        $committeeTasks = $committeePage->original->getData()['page']['props']['tasks'];
        $taskPayload = collect($committeeTasks)->firstWhere('id', (string) $task->id);

        $this->assertNotNull($taskPayload['started_at_date']);
        $this->assertCount(1, $taskPayload['checklist_items']);
        $this->assertCount(1, $taskPayload['evidences']);

        $timelineResp = $this->actingAs($member)
            ->getJson("/api/projects/{$project->id}/timeline")
            ->assertOk();

        $timelineTask = collect($timelineResp->json('data.committees.0.activities.0.tasks'))
            ->firstWhere('id', (string) $task->id);

        $this->assertTrue($timelineTask['is_assigned_to_me']);
        $this->assertCount(1, $timelineTask['checklist_items']);
        $this->assertSame('Test spotlights', $timelineTask['checklist_items'][0]['content']);
        $this->assertCount(1, $timelineTask['evidences']);
        $this->assertSame('lighting_check.pdf', $timelineTask['evidences'][0]['original_name']);
    }
}

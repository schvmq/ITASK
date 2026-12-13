<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Notifications\TaskAssignedNotification;
use App\Notifications\TaskReminderNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class CommitteeBulkReminderAndMultiAssigneeTest extends TestCase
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
     * @return array{project: Project, committee: Committee, activity: Activity, chair: User, member1: User, member2: User, member3: User}
     */
    private function seedCommittee(): array
    {
        $chair = $this->createVerifiedUser('Committee Chair');
        $member1 = $this->createVerifiedUser('Member One');
        $member2 = $this->createVerifiedUser('Member Two');
        $member3 = $this->createVerifiedUser('Member Three');

        $project = Project::create([
            'title' => 'Multi Assignee Event',
            'status' => Project::STATUS_PLANNING,
            'created_by' => $chair->id,
        ]);

        $committee = Committee::create([
            'project_id' => $project->id,
            'name' => 'Logistics Committee',
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $chair->id,
            'role' => ProjectRoleAssignment::ROLE_COMMITTEE_CHAIR,
            'committee_id' => $committee->id,
        ]);

        foreach ([$member1, $member2, $member3] as $m) {
            ProjectRoleAssignment::create([
                'project_id' => $project->id,
                'user_id' => $m->id,
                'role' => ProjectRoleAssignment::ROLE_MEMBER,
                'committee_id' => $committee->id,
            ]);
        }

        $activity = Activity::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'created_by' => $chair->id,
            'title' => 'Setup Deliverable',
            'status' => Activity::STATUS_IN_PROGRESS,
        ]);

        return compact('project', 'committee', 'activity', 'chair', 'member1', 'member2', 'member3');
    }

    public function test_committee_chair_can_send_reminders_only_for_to_do_and_in_progress_tasks(): void
    {
        Notification::fake();

        ['project' => $project, 'committee' => $committee, 'activity' => $activity, 'chair' => $chair, 'member1' => $member1, 'member2' => $member2, 'member3' => $member3] = $this->seedCommittee();

        $todoTask = Task::create([
            'activity_id' => $activity->id,
            'assigned_to' => $member1->id,
            'title' => 'To Do Multi Task',
            'status' => Task::STATUS_TO_DO,
        ]);
        $todoTask->assignees()->sync([$member1->id, $member2->id]);

        $inProgressTask = Task::create([
            'activity_id' => $activity->id,
            'assigned_to' => $member2->id,
            'title' => 'In Progress Task',
            'status' => Task::STATUS_IN_PROGRESS,
        ]);
        $inProgressTask->assignees()->sync([$member2->id]);

        $completedTask = Task::create([
            'activity_id' => $activity->id,
            'assigned_to' => $member3->id,
            'title' => 'Already Completed Task',
            'status' => Task::STATUS_COMPLETED,
        ]);
        $completedTask->assignees()->sync([$member3->id]);

        $underReviewTask = Task::create([
            'activity_id' => $activity->id,
            'assigned_to' => $member3->id,
            'title' => 'Under Review Task',
            'status' => Task::STATUS_UNDER_REVIEW,
        ]);
        $underReviewTask->assignees()->sync([$member3->id]);

        // Member is forbidden
        $this->actingAs($member1)
            ->postJson(route('projects.committees.tasks.remind-incomplete', [$project, $committee]))
            ->assertForbidden();

        // Committee Chair succeeds
        $response = $this->actingAs($chair)
            ->postJson(route('projects.committees.tasks.remind-incomplete', [$project, $committee]));

        $response->assertOk()
            ->assertJsonPath('tasks_reminded', 2)
            ->assertJsonPath('recipients_notified', 2);

        Notification::assertSentTo($member1, TaskReminderNotification::class, function (TaskReminderNotification $n) use ($todoTask) {
            return (int) $n->task->id === (int) $todoTask->id;
        });
        Notification::assertSentTo($member2, TaskReminderNotification::class, function (TaskReminderNotification $n) use ($inProgressTask) {
            return (int) $n->task->id === (int) $inProgressTask->id;
        });
        Notification::assertNotSentTo($member3, TaskReminderNotification::class);
    }

    public function test_committee_chair_can_scope_reminders_by_deliverable_or_specific_task(): void
    {
        Notification::fake();

        ['project' => $project, 'committee' => $committee, 'activity' => $deliverableOne, 'chair' => $chair, 'member1' => $member1, 'member2' => $member2, 'member3' => $member3] = $this->seedCommittee();

        $deliverableTwo = Activity::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'created_by' => $chair->id,
            'title' => 'Secondary Deliverable',
            'status' => Activity::STATUS_IN_PROGRESS,
        ]);

        $d1Task1 = Task::create([
            'activity_id' => $deliverableOne->id,
            'assigned_to' => $member1->id,
            'title' => 'D1 Pending Task',
            'status' => Task::STATUS_TO_DO,
        ]);
        $d1Task1->assignees()->sync([$member1->id]);

        $d1Task2 = Task::create([
            'activity_id' => $deliverableOne->id,
            'assigned_to' => $member2->id,
            'title' => 'D1 Second Pending Task',
            'status' => Task::STATUS_IN_PROGRESS,
        ]);
        $d1Task2->assignees()->sync([$member2->id]);

        $d2Task1 = Task::create([
            'activity_id' => $deliverableTwo->id,
            'assigned_to' => $member3->id,
            'title' => 'D2 Pending Task',
            'status' => Task::STATUS_TO_DO,
        ]);
        $d2Task1->assignees()->sync([$member3->id]);

        // 1. Scope by deliverable (only deliverableOne -> member1 & member2 reminded, not member3)
        $delivRes = $this->actingAs($chair)
            ->postJson(route('projects.committees.tasks.remind-incomplete', [$project, $committee]), [
                'activity_ids' => [$deliverableOne->id],
            ]);

        $delivRes->assertOk()
            ->assertJsonPath('tasks_reminded', 2)
            ->assertJsonPath('recipients_notified', 2);

        Notification::assertSentTo($member1, TaskReminderNotification::class);
        Notification::assertSentTo($member2, TaskReminderNotification::class);
        Notification::assertNotSentTo($member3, TaskReminderNotification::class);

        // 2. Scope by specific task (only d2Task1 -> only member3 reminded)
        Notification::fake();
        $taskRes = $this->actingAs($chair)
            ->postJson(route('projects.committees.tasks.remind-incomplete', [$project, $committee]), [
                'task_ids' => [$d2Task1->id],
            ]);

        $taskRes->assertOk()
            ->assertJsonPath('tasks_reminded', 1)
            ->assertJsonPath('recipients_notified', 1);

        Notification::assertSentTo($member3, TaskReminderNotification::class);
        Notification::assertNotSentTo($member1, TaskReminderNotification::class);
        Notification::assertNotSentTo($member2, TaskReminderNotification::class);

        // 3. Explicit empty selection returns 422
        $emptyRes = $this->actingAs($chair)
            ->postJson(route('projects.committees.tasks.remind-incomplete', [$project, $committee]), [
                'task_ids' => [],
            ]);

        $emptyRes->assertStatus(422);
    }

    public function test_committee_chair_can_create_and_update_task_with_multiple_assignees(): void
    {
        Notification::fake();

        ['project' => $project, 'committee' => $committee, 'activity' => $activity, 'chair' => $chair, 'member1' => $member1, 'member2' => $member2, 'member3' => $member3] = $this->seedCommittee();

        // 1. Create task with multiple assignees via assignee_ids
        $createRes = $this->actingAs($chair)->post(
            route('projects.committees.activities.tasks.store', [$project, $committee, $activity]),
            [
                'title' => 'Coordinate Sound & Lights',
                'status' => Task::STATUS_TO_DO,
                'assignee_ids' => [$member1->id, $member2->id],
            ]
        );

        $createRes->assertRedirect();

        $task = Task::where('title', 'Coordinate Sound & Lights')->firstOrFail();
        $this->assertSame($member1->id, (int) $task->assigned_to);
        $this->assertEqualsCanonicalizing([$member1->id, $member2->id], $task->assignees()->pluck('users.id')->all());

        Notification::assertSentTo($member1, TaskAssignedNotification::class);
        Notification::assertSentTo($member2, TaskAssignedNotification::class);

        // 2. Update assignees to member2 + member3
        Notification::fake();
        $updateRes = $this->actingAs($chair)->patch(
            route('projects.committees.activities.tasks.update', [$project, $committee, $activity, $task]),
            [
                'assignee_ids' => [$member2->id, $member3->id],
            ]
        );

        $updateRes->assertRedirect();
        $task->refresh();
        $this->assertSame($member2->id, (int) $task->assigned_to);
        $this->assertEqualsCanonicalizing([$member2->id, $member3->id], $task->assignees()->pluck('users.id')->all());

        // Only newly added member3 gets assignment notification; member2 was already assigned
        Notification::assertSentTo($member3, TaskAssignedNotification::class);
        Notification::assertNotSentTo($member2, TaskAssignedNotification::class);

        // 3. Both member2 and member3 see the task and have updateStatus capability on Activity Show
        foreach ([$member2, $member3] as $assigneeUser) {
            $actResp = $this->actingAs($assigneeUser)
                ->get(route('projects.committees.activities.show', [$project, $committee, $activity]))
                ->assertOk();

            $taskPayload = collect($actResp->original->getData()['page']['props']['activity']['tasks'])
                ->firstWhere('id', (string) $task->id);

            $this->assertNotNull($taskPayload);
            $this->assertTrue($taskPayload['is_assigned_to_me']);
            $this->assertTrue($taskPayload['can']['updateStatus']);
            $this->assertCount(2, $taskPayload['assignees']);
        }
    }
}

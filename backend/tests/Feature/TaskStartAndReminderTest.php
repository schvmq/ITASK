<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Notifications\TaskReminderNotification;
use App\Services\Authorization\RoleRegistry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class TaskStartAndReminderTest extends TestCase
{
    use RefreshDatabase;

    public function test_task_started_at_recorded_and_committee_chair_can_remind_incomplete_tasks_only(): void
    {
        Notification::fake();

        $chairperson = User::factory()->create(['email_verified_at' => now()]);
        $committeeChair = User::factory()->create(['email_verified_at' => now()]);
        $member = User::factory()->create(['name' => 'Member Jane', 'email_verified_at' => now()]);

        $project = Project::create([
            'title' => 'ITASK Conference 2026',
            'created_by' => $chairperson->id,
            'status' => Project::STATUS_ACTIVE,
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => null,
            'user_id' => $chairperson->id,
            'role' => RoleRegistry::ROLE_CHAIRPERSON,
        ]);

        $committee = Committee::create([
            'project_id' => $project->id,
            'name' => 'Logistics',
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $committeeChair->id,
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
            'created_by' => $committeeChair->id,
            'title' => 'Stage Setup',
            'status' => Activity::STATUS_IN_PROGRESS,
        ]);

        $todoTask = Task::create([
            'activity_id' => $activity->id,
            'assigned_to' => $member->id,
            'title' => 'Setup Lighting',
            'status' => Task::STATUS_TO_DO,
            'due_date' => '2026-12-20',
        ]);
        $this->assertNull($todoTask->started_at);

        // Member starts working on the task -> started_at stamped automatically
        $this->actingAs($member)
            ->patch(route('projects.committees.activities.tasks.update', [$project, $committee, $activity, $todoTask]), [
                'status' => Task::STATUS_IN_PROGRESS,
            ])
            ->assertRedirect();

        $todoTask->refresh();
        $this->assertSame(Task::STATUS_IN_PROGRESS, $todoTask->status);
        $this->assertNotNull($todoTask->started_at);

        $completedTask = Task::create([
            'activity_id' => $activity->id,
            'assigned_to' => $member->id,
            'title' => 'Book Venue',
            'status' => Task::STATUS_COMPLETED,
            'due_date' => '2026-12-18',
        ]);
        $this->assertNotNull($completedTask->started_at);

        // Timeline exposes started_at_date & can_remind ONLY on incomplete tasks for Committee Chair
        $timelineJson = $this->actingAs($committeeChair)
            ->getJson("/api/projects/{$project->id}/timeline")
            ->assertOk()
            ->json('data');

        $tasksInGantt = collect($timelineJson['committees'][0]['activities'][0]['tasks']);
        $ganttIncomplete = $tasksInGantt->firstWhere('id', (string) $todoTask->id);
        $ganttCompleted = $tasksInGantt->firstWhere('id', (string) $completedTask->id);

        $this->assertNotNull($ganttIncomplete['start_date_raw']);
        $this->assertNotNull($ganttIncomplete['started_at_date']);
        $this->assertTrue($ganttIncomplete['can_remind']);
        $this->assertFalse($ganttCompleted['can_remind']);

        // Committee Chair can send task reminder for incomplete task
        $this->actingAs($committeeChair)
            ->postJson(route('projects.committees.activities.tasks.remind', [$project, $committee, $activity, $todoTask]))
            ->assertOk()
            ->assertJson(['success' => true]);

        Notification::assertSentTo($member, TaskReminderNotification::class);

        // Completed task reminder is rejected (422)
        $this->actingAs($committeeChair)
            ->postJson(route('projects.committees.activities.tasks.remind', [$project, $committee, $activity, $completedTask]))
            ->assertStatus(422);

        // Event Chairperson & Member cannot send Committee Chair task reminders (403)
        $this->actingAs($chairperson)
            ->postJson(route('projects.committees.activities.tasks.remind', [$project, $committee, $activity, $todoTask]))
            ->assertForbidden();

        $this->actingAs($member)
            ->postJson(route('projects.committees.activities.tasks.remind', [$project, $committee, $activity, $todoTask]))
            ->assertForbidden();

        // Designated Committee Co-Chair gets can.sendReminder ONLY on incomplete tasks and can send reminder
        $coChair = User::factory()->create(['email_verified_at' => now()]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $coChair->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
            'committee_id' => $committee->id,
        ]);
        \App\Models\CoChairDesignation::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $coChair->id,
            'designated_by' => $committeeChair->id,
        ]);

        $authService = app(\App\Services\Authorization\AuthorizationService::class);
        $this->assertTrue($authService->getTaskCapabilities($committeeChair, $todoTask)['sendReminder']);
        $this->assertTrue($authService->getTaskCapabilities($coChair, $todoTask)['sendReminder']);
        $this->assertFalse($authService->getTaskCapabilities($coChair, $completedTask)['sendReminder']);
        $this->assertFalse($authService->getTaskCapabilities($chairperson, $todoTask)['sendReminder']);
        $this->assertFalse($authService->getTaskCapabilities($member, $todoTask)['sendReminder']);

        \Illuminate\Support\Facades\Cache::flush();
        Notification::fake();
        $this->actingAs($coChair)
            ->postJson(route('projects.committees.activities.tasks.remind', [$project, $committee, $activity, $todoTask]))
            ->assertOk()
            ->assertJson(['success' => true]);

        Notification::assertSentTo($member, TaskReminderNotification::class);
    }
}

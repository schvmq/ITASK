<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Services\Authorization\RoleRegistry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class MemberTaskScopingAndOrderingTest extends TestCase
{
    use RefreshDatabase;

    public function test_committee_member_only_sees_assigned_tasks_while_chair_sees_all_in_priority_order(): void
    {
        $chairperson = User::factory()->create(['email_verified_at' => now()]);
        $committeeChair = User::factory()->create(['email_verified_at' => now()]);
        $memberOne = User::factory()->create(['email_verified_at' => now()]);
        $memberTwo = User::factory()->create(['email_verified_at' => now()]);

        $project = Project::create([
            'title' => 'Accreditation Event 2026',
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
            'name' => 'Program Flow',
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
            'user_id' => $memberOne->id,
            'role' => RoleRegistry::ROLE_MEMBER,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $memberTwo->id,
            'role' => RoleRegistry::ROLE_MEMBER,
        ]);

        $deliverableOne = Activity::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'created_by' => $committeeChair->id,
            'title' => 'Deliverable One',
            'status' => Activity::STATUS_IN_PROGRESS,
        ]);
        $deliverableTwo = Activity::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'created_by' => $committeeChair->id,
            'title' => 'Deliverable Two',
            'status' => Activity::STATUS_TO_DO,
        ]);

        // Create tasks in intentionally unsorted order (To Do first, Completed last)
        Task::create([
            'activity_id' => $deliverableOne->id,
            'assigned_to' => $memberOne->id,
            'title' => 'T5 To Do',
            'status' => Task::STATUS_TO_DO,
        ]);
        Task::create([
            'activity_id' => $deliverableOne->id,
            'assigned_to' => $memberTwo->id,
            'title' => 'T4 Returned Other Member',
            'status' => Task::STATUS_RETURNED,
        ]);
        Task::create([
            'activity_id' => $deliverableOne->id,
            'assigned_to' => $memberOne->id,
            'title' => 'T3 In Progress',
            'status' => Task::STATUS_IN_PROGRESS,
        ]);
        Task::create([
            'activity_id' => $deliverableOne->id,
            'assigned_to' => $memberTwo->id,
            'title' => 'T2 Under Review Other Member',
            'status' => Task::STATUS_UNDER_REVIEW,
        ]);
        Task::create([
            'activity_id' => $deliverableOne->id,
            'assigned_to' => $memberOne->id,
            'title' => 'T1 Completed',
            'status' => Task::STATUS_COMPLETED,
        ]);

        // 1. Committee Chair sees ALL 5 tasks in Completed > Under Review > In Progress > Returned > To Do order
        $chairCommitteeResp = $this->actingAs($committeeChair)
            ->get(route('projects.committees.show', [$project, $committee]))
            ->assertOk();

        $chairCommitteeResp->assertInertia(fn (Assert $page) => $page
            ->where('tasks', function ($tasks) {
                $statuses = collect($tasks)->pluck('status')->all();
                return $statuses === [
                    Task::STATUS_COMPLETED,
                    Task::STATUS_UNDER_REVIEW,
                    Task::STATUS_IN_PROGRESS,
                    Task::STATUS_RETURNED,
                    Task::STATUS_TO_DO,
                ];
            })
        );

        // Also check ActivityController order for Committee Chair
        $chairActivityResp = $this->actingAs($committeeChair)
            ->get(route('projects.committees.activities.show', [$project, $committee, $deliverableOne]))
            ->assertOk();

        $chairActivityResp->assertInertia(fn (Assert $page) => $page
            ->where('activity.tasks', function ($tasks) {
                $statuses = collect($tasks)->pluck('status')->all();
                return $statuses === [
                    Task::STATUS_COMPLETED,
                    Task::STATUS_UNDER_REVIEW,
                    Task::STATUS_IN_PROGRESS,
                    Task::STATUS_RETURNED,
                    Task::STATUS_TO_DO,
                ];
            })
        );

        // 2. Member One sees ONLY deliverables with their assigned tasks and ONLY their own 3 tasks in priority order
        $memberCommitteeResp = $this->actingAs($memberOne)
            ->get(route('projects.committees.show', [$project, $committee]))
            ->assertOk();

        $memberCommitteeResp->assertInertia(fn (Assert $page) => $page
            ->has('committee.activities', 1)
            ->where('committee.activities.0.id', (string) $deliverableOne->id)
            ->where('committee.activities.0.tasks_count', 3)
            ->where('committee.activities.0.completed_tasks_count', 1)
            ->where('tasks', function ($tasks) {
                $titles = collect($tasks)->pluck('title')->all();
                return $titles === [
                    'T1 Completed',
                    'T3 In Progress',
                    'T5 To Do',
                ];
            })
        );

        // Member One also only receives Deliverable One in Project Show props and Gantt timeline
        $memberProjectResp = $this->actingAs($memberOne)
            ->get(route('projects.show', $project))
            ->assertOk();

        $memberProjectResp->assertInertia(fn (Assert $page) => $page
            ->has('project.activities', 1)
            ->where('project.activities.0.id', (string) $deliverableOne->id)
            ->where('project.committees.0.activitiesCount', 1)
            ->where('project.committees.0.myRole', RoleRegistry::ROLE_MEMBER)
            ->where('project.can.viewGantt', false)
        );

        $this->actingAs($committeeChair)
            ->get(route('projects.show', $project))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('project.can.viewGantt', true)
                ->where('project.committees.0.myRole', RoleRegistry::ROLE_COMMITTEE_CHAIR)
            );

        $memberTimelineResp = $this->actingAs($memberOne)
            ->getJson("/projects/{$project->id}/timeline")
            ->assertOk();

        $memberTimelineResp->assertJsonCount(1, 'data.committees.0.activities');
        $memberTimelineResp->assertJsonPath('data.committees.0.activities.0.id', (string) $deliverableOne->id);

        $memberActivityResp = $this->actingAs($memberOne)
            ->get(route('projects.committees.activities.show', [$project, $committee, $deliverableOne]))
            ->assertOk();

        $memberActivityResp->assertInertia(fn (Assert $page) => $page
            ->where('activity.tasks', function ($tasks) {
                $titles = collect($tasks)->pluck('title')->all();
                return $titles === [
                    'T1 Completed',
                    'T3 In Progress',
                    'T5 To Do',
                ];
            })
        );
    }
}

<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\ChecklistItem;
use App\Models\CoChairDesignation;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Services\Authorization\RoleRegistry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ChairpersonMemberOverviewTest extends TestCase
{
    use RefreshDatabase;

    public function test_event_chairperson_and_co_chair_receive_member_overview_with_tasks_and_progress(): void
    {
        $chair = User::factory()->create(['name' => 'Alpha Chairperson', 'email_verified_at' => now()]);
        $coChair = User::factory()->create(['name' => 'Beta CoChair', 'email_verified_at' => now()]);
        $member = User::factory()->create(['name' => 'Gamma Member', 'email_verified_at' => now()]);
        $regularUser = User::factory()->create(['name' => 'Delta Regular', 'email_verified_at' => now()]);

        $project = Project::create([
            'title' => 'Accreditation Assessment 2026',
            'created_by' => $chair->id,
            'status' => 'active',
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => null,
            'user_id' => $chair->id,
            'role' => RoleRegistry::ROLE_CHAIRPERSON,
        ]);

        CoChairDesignation::create([
            'project_id' => $project->id,
            'committee_id' => null,
            'user_id' => $coChair->id,
            'designated_by' => $chair->id,
        ]);

        $committeeA = Committee::create([
            'project_id' => $project->id,
            'name' => 'Facilities',
        ]);
        $committeeB = Committee::create([
            'project_id' => $project->id,
            'name' => 'Documentation',
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $committeeA->id,
            'user_id' => $member->id,
            'role' => RoleRegistry::ROLE_MEMBER,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $committeeB->id,
            'user_id' => $regularUser->id,
            'role' => RoleRegistry::ROLE_MEMBER,
        ]);

        $actA = Activity::create([
            'project_id' => $project->id,
            'committee_id' => $committeeA->id,
            'created_by' => $chair->id,
            'title' => 'Prepare Facilities Report',
            'status' => Activity::STATUS_IN_PROGRESS,
        ]);
        $actB = Activity::create([
            'project_id' => $project->id,
            'committee_id' => $committeeB->id,
            'created_by' => $chair->id,
            'title' => 'Compile Documents',
            'status' => Activity::STATUS_IN_PROGRESS,
        ]);

        // Give $member 4 tasks across both committees (1 completed = 25% overall)
        // Task 1: Completed (via assigned_to)
        Task::create([
            'activity_id' => $actA->id,
            'assigned_to' => $member->id,
            'title' => 'Inspect Lab Rooms',
            'status' => Task::STATUS_COMPLETED,
        ]);

        // Task 2: In Progress with 2/4 checklist items = 50% task progress (via task_assignees pivot)
        $checklistTask = Task::create([
            'activity_id' => $actB->id,
            'assigned_to' => $regularUser->id,
            'title' => 'Scan Annex Evidences',
            'status' => Task::STATUS_IN_PROGRESS,
        ]);
        $checklistTask->assignees()->sync([$regularUser->id, $member->id]);

        ChecklistItem::create(['task_id' => $checklistTask->id, 'content' => 'Item 1', 'is_completed' => true, 'order' => 1]);
        ChecklistItem::create(['task_id' => $checklistTask->id, 'content' => 'Item 2', 'is_completed' => true, 'order' => 2]);
        ChecklistItem::create(['task_id' => $checklistTask->id, 'content' => 'Item 3', 'is_completed' => false, 'order' => 3]);
        ChecklistItem::create(['task_id' => $checklistTask->id, 'content' => 'Item 4', 'is_completed' => false, 'order' => 4]);

        // Task 3 & 4: To Do (via assigned_to)
        Task::create([
            'activity_id' => $actA->id,
            'assigned_to' => $member->id,
            'title' => 'Verify Safety Signage',
            'status' => Task::STATUS_TO_DO,
        ]);
        Task::create([
            'activity_id' => $actA->id,
            'assigned_to' => $member->id,
            'title' => 'Upload Room Photos',
            'status' => Task::STATUS_TO_DO,
        ]);

        // 1. Event Chairperson receives full memberOverview
        $chairResponse = $this->actingAs($chair)->get(route('projects.show', $project));
        $chairResponse->assertOk();
        $chairResponse->assertInertia(fn (Assert $page) => $page
            ->component('Projects/Show')
            ->where('project.can.viewMembers', true)
            ->where('project.memberOverview', function ($overview) use ($member) {
                $memberEntry = collect($overview)->firstWhere('id', $member->id);
                if (! $memberEntry) {
                    return false;
                }

                $scanTask = collect($memberEntry['tasks'])->firstWhere('title', 'Scan Annex Evidences');

                return $memberEntry['total_tasks'] === 4
                    && $memberEntry['completed_tasks'] === 1
                    && $memberEntry['progress'] === 25
                    && $scanTask !== null
                    && $scanTask['progress'] === 50
                    && $scanTask['checklist_completed'] === 2
                    && $scanTask['checklist_total'] === 4
                    && $scanTask['committee_name'] === 'Documentation';
            })
        );

        // 2. Event Co-Chair also receives chairperson-level memberOverview
        $coChairResponse = $this->actingAs($coChair)->get(route('projects.show', $project));
        $coChairResponse->assertOk();
        $coChairResponse->assertInertia(fn (Assert $page) => $page
            ->where('project.can.viewMembers', true)
            ->has('project.memberOverview', 4)
        );

        // 3. Regular Committee Member does NOT receive event-wide memberOverview
        $regularResponse = $this->actingAs($regularUser)->get(route('projects.show', $project));
        $regularResponse->assertOk();
        $regularResponse->assertInertia(fn (Assert $page) => $page
            ->where('project.can.viewMembers', false)
            ->where('project.memberOverview', [])
        );
    }
}

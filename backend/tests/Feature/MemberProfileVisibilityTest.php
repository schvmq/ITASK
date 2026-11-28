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

class MemberProfileVisibilityTest extends TestCase
{
    use RefreshDatabase;

    public function test_viewer_in_same_event_sees_tasks_and_deliverables_while_outsider_sees_only_event_name(): void
    {
        $owner = User::factory()->create(['email_verified_at' => now()]);
        $targetMember = User::factory()->create([
            'name' => 'Target Member',
            'position_title' => 'Faculty Member',
            'email_verified_at' => now(),
        ]);
        $sharedTeammate = User::factory()->create(['email_verified_at' => now()]);
        $nonSharedUser = User::factory()->create(['email_verified_at' => now()]);

        // Event 1: shared between targetMember and sharedTeammate
        $sharedEvent = Project::create([
            'title' => 'Shared Accreditation Event',
            'created_by' => $owner->id,
            'status' => 'active',
        ]);
        $sharedCommittee = Committee::create([
            'project_id' => $sharedEvent->id,
            'name' => 'Documentation Committee',
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $sharedEvent->id,
            'committee_id' => $sharedCommittee->id,
            'user_id' => $targetMember->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $sharedEvent->id,
            'committee_id' => $sharedCommittee->id,
            'user_id' => $sharedTeammate->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
        ]);
        $sharedDeliverable = Activity::create([
            'committee_id' => $sharedCommittee->id,
            'project_id' => $sharedEvent->id,
            'created_by' => $owner->id,
            'title' => 'Shared Narrative Deliverable',
            'status' => Activity::STATUS_IN_PROGRESS,
        ]);
        Task::create([
            'activity_id' => $sharedDeliverable->id,
            'assigned_to' => $targetMember->id,
            'title' => 'Draft Section 4 Report',
            'status' => Task::STATUS_IN_PROGRESS,
        ]);

        // Event 2: targetMember only (sharedTeammate and nonSharedUser are NOT members)
        $privateEvent = Project::create([
            'title' => 'Separate Confidential Event',
            'created_by' => $owner->id,
            'status' => 'active',
        ]);
        $privateCommittee = Committee::create([
            'project_id' => $privateEvent->id,
            'name' => 'Secretariat Committee',
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $privateEvent->id,
            'committee_id' => $privateCommittee->id,
            'user_id' => $targetMember->id,
            'role' => RoleRegistry::ROLE_PROJECT_MEMBER,
        ]);
        $privateDeliverable = Activity::create([
            'committee_id' => $privateCommittee->id,
            'project_id' => $privateEvent->id,
            'created_by' => $owner->id,
            'title' => 'Confidential Deliverable',
            'status' => Activity::STATUS_TO_DO,
        ]);
        Task::create([
            'activity_id' => $privateDeliverable->id,
            'assigned_to' => $targetMember->id,
            'title' => 'Confidential Task Title',
            'status' => Task::STATUS_TO_DO,
        ]);

        // 1. sharedTeammate sees Event 1's tasks/deliverables, and ONLY Event 2's title
        $teammateResponse = $this->actingAs($sharedTeammate)
            ->get(route('users.show', $targetMember));

        $teammateResponse->assertOk();
        $teammateResponse->assertInertia(fn (Assert $page) => $page
            ->component('Users/Show')
            ->where('member.name', 'Target Member')
            ->has('events', 2)
            ->where('events', function ($events) {
                $byTitle = collect($events)->keyBy('title');
                $shared = $byTitle->get('Shared Accreditation Event');
                $private = $byTitle->get('Separate Confidential Event');

                return $shared !== null
                    && $shared['is_shared'] === true
                    && count($shared['tasks']) === 1
                    && $shared['tasks'][0]['title'] === 'Draft Section 4 Report'
                    && $shared['tasks'][0]['deliverable_title'] === 'Shared Narrative Deliverable'
                    && $private !== null
                    && $private['is_shared'] === false
                    && $private['id'] === null
                    && $private['tasks'] === []
                    && $private['roles'] === [];
            })
        );

        // 2. nonSharedUser sees ONLY event titles for BOTH events, zero tasks/deliverables
        $outsiderResponse = $this->actingAs($nonSharedUser)
            ->get(route('users.show', $targetMember));

        $outsiderResponse->assertOk();
        $outsiderResponse->assertInertia(fn (Assert $page) => $page
            ->component('Users/Show')
            ->has('events', 2)
            ->where('events', function ($events) {
                return collect($events)->every(fn ($ev) =>
                    $ev['is_shared'] === false
                    && $ev['id'] === null
                    && $ev['tasks'] === []
                    && $ev['roles'] === []
                );
            })
        );
    }
}

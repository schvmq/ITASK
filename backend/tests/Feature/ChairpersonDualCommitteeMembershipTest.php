<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\CoChairDesignation;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Skill;
use App\Models\Task;
use App\Models\User;
use App\Models\UserSkillRating;
use App\Services\Authorization\AuthorizationService;
use App\Services\Authorization\RoleRegistry;
use Database\Seeders\StandardizedSkillsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ChairpersonDualCommitteeMembershipTest extends TestCase
{
    use RefreshDatabase;

    protected function createVerifiedUser(array $attributes = []): User
    {
        $user = User::create(array_merge([
            'name' => 'Verified User ' . uniqid(),
            'email' => 'user_' . uniqid() . '@carsu.edu.ph',
            'password' => 'SecurePass123!',
        ], $attributes));

        $user->forceFill(['email_verified_at' => now()])->save();

        return $user;
    }

    protected function createEventWithChairperson(User $chair): Project
    {
        $project = Project::create([
            'title' => 'Accreditation Event ' . uniqid(),
            'description' => 'Event description',
            'status' => Project::STATUS_ACTIVE,
            'created_by' => $chair->id,
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $chair->id,
            'role' => RoleRegistry::ROLE_CHAIRPERSON,
            'committee_id' => null,
        ]);

        return $project;
    }

    public function test_assigning_event_chairperson_and_co_chair_as_committee_members_preserves_event_leadership_roles(): void
    {
        $chair = $this->createVerifiedUser(['name' => 'Overall Chair']);
        $eventCoChair = $this->createVerifiedUser(['name' => 'Event Co-Chair']);
        $committeeChair = $this->createVerifiedUser(['name' => 'Committee Chair']);
        $project = $this->createEventWithChairperson($chair);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $eventCoChair->id,
            'role' => RoleRegistry::ROLE_MEMBER,
            'committee_id' => null,
        ]);
        CoChairDesignation::create([
            'project_id' => $project->id,
            'committee_id' => null,
            'user_id' => $eventCoChair->id,
            'designated_by' => $chair->id,
        ]);

        $committee = Committee::create([
            'project_id' => $project->id,
            'name' => 'Criterion 1 Committee',
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $committeeChair->id,
            'role' => RoleRegistry::ROLE_COMMITTEE_CHAIR,
        ]);

        // Committee Chair sees Event Chairperson & Event Co-Chair in Manage Members and enrolls both
        $this->actingAs($committeeChair)
            ->get(route('projects.committees.show', [$project, $committee]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('availableMembers', function ($members) use ($chair, $eventCoChair) {
                    $ids = collect($members)->pluck('id')->all();
                    $chairRow = collect($members)->firstWhere('id', $chair->id);
                    return in_array($chair->id, $ids, true)
                        && in_array($eventCoChair->id, $ids, true)
                        && ($chairRow['context'] ?? null) === 'Event Chairperson';
                })
            );

        $this->actingAs($committeeChair)->post(route('projects.committees.members.store', [$project, $committee]), [
            'user_ids' => [$chair->id, $eventCoChair->id],
        ])->assertSessionHasNoErrors()->assertRedirect();

        // Both event-level rows (committee_id = NULL) remain intact
        $this->assertDatabaseHas('project_role_assignments', [
            'project_id' => $project->id,
            'user_id' => $chair->id,
            'role' => RoleRegistry::ROLE_CHAIRPERSON,
            'committee_id' => null,
        ]);
        $this->assertDatabaseHas('project_role_assignments', [
            'project_id' => $project->id,
            'user_id' => $eventCoChair->id,
            'role' => RoleRegistry::ROLE_MEMBER,
            'committee_id' => null,
        ]);

        // Both now ALSO hold committee-scoped Member rows
        $this->assertDatabaseHas('project_role_assignments', [
            'project_id' => $project->id,
            'user_id' => $chair->id,
            'role' => RoleRegistry::ROLE_MEMBER,
            'committee_id' => $committee->id,
        ]);
        $this->assertDatabaseHas('project_role_assignments', [
            'project_id' => $project->id,
            'user_id' => $eventCoChair->id,
            'role' => RoleRegistry::ROLE_MEMBER,
            'committee_id' => $committee->id,
        ]);

        $auth = app(AuthorizationService::class);
        $this->assertTrue($auth->isProjectLeader($chair->fresh(), $project->fresh()));
        $this->assertTrue($auth->isEventCoChair($eventCoChair->fresh(), $project->fresh()));
        $this->assertTrue($auth->isMemberInCommittee($chair->fresh(), $committee->fresh()));
    }

    public function test_dual_chairperson_member_task_assignment_execution_recommendations_and_review_boundaries(): void
    {
        Storage::fake('local');
        $this->seed(StandardizedSkillsSeeder::class);

        $chair = $this->createVerifiedUser(['name' => 'Dr. Dual Chair']);
        $committeeChair = $this->createVerifiedUser(['name' => 'Engr. Committee Head']);
        $project = $this->createEventWithChairperson($chair);

        $enrolledCommittee = Committee::create([
            'project_id' => $project->id,
            'name' => 'Secretariat Committee',
        ]);
        $otherCommittee = Committee::create([
            'project_id' => $project->id,
            'name' => 'Logistics Committee',
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $enrolledCommittee->id,
            'user_id' => $committeeChair->id,
            'role' => RoleRegistry::ROLE_COMMITTEE_CHAIR,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $enrolledCommittee->id,
            'user_id' => $chair->id,
            'role' => RoleRegistry::ROLE_MEMBER,
        ]);

        $auth = app(AuthorizationService::class);
        $this->assertTrue($auth->isCommitteeMemberAssignable($chair->id, $enrolledCommittee));
        $this->assertFalse($auth->isCommitteeMemberAssignable($chair->id, $otherCommittee));

        $activity = Activity::create([
            'project_id' => $project->id,
            'committee_id' => $enrolledCommittee->id,
            'created_by' => $committeeChair->id,
            'title' => 'Draft S.O. Compliance Report',
            'status' => Activity::STATUS_TO_DO,
        ]);
        $otherActivity = Activity::create([
            'project_id' => $project->id,
            'committee_id' => $otherCommittee->id,
            'created_by' => $committeeChair->id,
            'title' => 'Venue Staging Plan',
            'status' => Activity::STATUS_TO_DO,
        ]);

        // Assigning to Event Chairperson fails in committee where NOT enrolled as Member
        $otherTask = Task::create([
            'activity_id' => $otherActivity->id,
            'title' => 'Book Main Hall',
            'status' => Task::STATUS_TO_DO,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $otherCommittee->id,
            'user_id' => $committeeChair->id,
            'role' => RoleRegistry::ROLE_COMMITTEE_CHAIR,
        ]);
        $this->actingAs($committeeChair)->post(
            route('projects.committees.activities.tasks.store', [$project, $otherCommittee, $otherActivity]),
            [
                'title' => 'Arrange Sound System',
                'assigned_to' => $chair->id,
            ]
        )->assertSessionHasErrors(['assigned_to']);

        // Assigning to Event Chairperson succeeds in enrolled committee
        $this->actingAs($committeeChair)->post(
            route('projects.committees.activities.tasks.store', [$project, $enrolledCommittee, $activity]),
            [
                'title' => 'Prepare Official Executive Summary',
                'requires_review' => true,
                'assigned_to' => $chair->id,
            ]
        )->assertSessionHasNoErrors()->assertRedirect();

        $task = Task::where('title', 'Prepare Official Executive Summary')->firstOrFail();
        $this->assertSame($chair->id, (int) $task->assigned_to);

        // Eligible Assignees on Committee & Deliverable pages include Event Chairperson
        $this->actingAs($committeeChair)
            ->get(route('projects.committees.show', [$project, $enrolledCommittee]))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('eligibleAssignees', fn ($list) => collect($list)->pluck('id')->contains($chair->id))
            );

        // Recommend Assignees includes enrolled Event Chairperson when rated
        $skill = Skill::firstOrFail();
        UserSkillRating::create([
            'user_id' => $chair->id,
            'skill_id' => $skill->id,
            'rating' => 4,
        ]);

        $this->actingAs($committeeChair)
            ->postJson(route('projects.tasks.recommend-assignees', [$project]), [
                'task_title' => 'Executive Summary Drafting',
                'committee_id' => $enrolledCommittee->id,
                'required_skill_ids' => [$skill->id],
                'use_ollama' => false,
            ])
            ->assertOk()
            ->assertJsonFragment(['user_id' => $chair->id]);

        // Recommend Members in otherCommittee includes Event Chairperson too
        $this->actingAs($committeeChair)
            ->postJson(route('projects.committees.members.recommend', [$project, $otherCommittee]), [
                'required_skill_ids' => [$skill->id],
                'use_ollama' => false,
            ])
            ->assertOk()
            ->assertJsonFragment(['user_id' => $chair->id]);

        // My Tasks includes the task assigned to the Event Chairperson
        $this->actingAs($chair)
            ->get(route('my-tasks.index'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('tasks', fn ($list) => collect($list)->pluck('id')->contains((string) $task->id))
            );

        // Event Chairperson can update their task status, upload MOV evidence, and submit for review
        $this->actingAs($chair)->patch(
            route('projects.committees.activities.tasks.update', [$project, $enrolledCommittee, $activity, $task]),
            ['status' => Task::STATUS_IN_PROGRESS]
        )->assertSessionHasNoErrors();

        $this->actingAs($chair)->post(
            route('projects.committees.activities.tasks.evidence.store', [$project, $enrolledCommittee, $activity, $task]),
            ['file' => UploadedFile::fake()->create('exec_summary.pdf', 120, 'application/pdf')]
        )->assertSessionHasNoErrors();

        $this->actingAs($chair)->post(
            route('projects.committees.activities.tasks.submit', [$project, $enrolledCommittee, $activity, $task])
        )->assertSessionHasNoErrors();

        $task->refresh();
        $this->assertSame(Task::STATUS_UNDER_REVIEW, $task->status);

        // Review exclusivity preserved: Event Chairperson CANNOT approve their own or any task unless they hold Committee Chair
        $this->assertFalse($auth->canReviewTask($chair, $task));
        $this->actingAs($chair)->post(
            route('projects.committees.activities.tasks.approve', [$project, $enrolledCommittee, $activity, $task])
        )->assertForbidden();

        // Committee Chair approves cleanly
        $this->actingAs($committeeChair)->post(
            route('projects.committees.activities.tasks.approve', [$project, $enrolledCommittee, $activity, $task])
        )->assertSessionHasNoErrors();
        $this->assertSame(Task::STATUS_COMPLETED, $task->fresh()->status);

        // Unused variable assertion cleanup check
        $this->assertNotNull($otherTask);
    }

    public function test_special_order_import_preserves_chairperson_and_committee_member_and_removal_keeps_chairperson_authority(): void
    {
        $chair = $this->createVerifiedUser(['name' => 'Dr. Rolyn Daguil']);
        $committeeChair = $this->createVerifiedUser(['name' => 'Dr. Committee Chair']);

        $this->actingAs($chair)->post('/projects/smart-import/confirm', [
            'so_number' => 'S.O. No. 821, s. 2026',
            'event_title' => 'Re-constitution Task Force 2026',
            'submission_deadline' => now()->addMonth()->toDateString(),
            'overall_chair_user_id' => $chair->id,
            'event_co_chair_user_ids' => [],
            'committees' => [
                [
                    'name' => 'Documentation Committee',
                    'description' => 'Handles records',
                    'chairperson_user_id' => $committeeChair->id,
                    'co_chair_user_ids' => [],
                    'member_user_ids' => [$chair->id],
                    'deliverables' => [
                        ['title' => 'Compile Artifacts', 'selected' => true],
                    ],
                ],
            ],
        ])->assertRedirect();

        $project = Project::where('so_number', 'S.O. No. 821, s. 2026')->firstOrFail();
        $committee = $project->committees()->firstOrFail();

        // Both Overall Chairperson row (committee_id = null) AND Committee Member row exist
        $this->assertDatabaseHas('project_role_assignments', [
            'project_id' => $project->id,
            'user_id' => $chair->id,
            'role' => RoleRegistry::ROLE_CHAIRPERSON,
            'committee_id' => null,
        ]);
        $this->assertDatabaseHas('project_role_assignments', [
            'project_id' => $project->id,
            'user_id' => $chair->id,
            'role' => RoleRegistry::ROLE_MEMBER,
            'committee_id' => $committee->id,
        ]);

        // Removing the Chairperson from the committee deletes only the committee Member row
        $this->actingAs($committeeChair)->delete(
            route('projects.committees.members.destroy', [$project, $committee, $chair])
        )->assertRedirect();

        $this->assertDatabaseMissing('project_role_assignments', [
            'project_id' => $project->id,
            'user_id' => $chair->id,
            'committee_id' => $committee->id,
        ]);

        // Event Chairperson role & authority stay intact
        $this->assertDatabaseHas('project_role_assignments', [
            'project_id' => $project->id,
            'user_id' => $chair->id,
            'role' => RoleRegistry::ROLE_CHAIRPERSON,
            'committee_id' => null,
        ]);
        $auth = app(AuthorizationService::class);
        $this->assertTrue($auth->isProjectLeader($chair->fresh(), $project->fresh()));
        $this->assertFalse($auth->isCommitteeMemberAssignable($chair->id, $committee->fresh()));
    }
}

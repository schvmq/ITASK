<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\Committee;
use App\Models\DeliverableSkillRequirement;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Skill;
use App\Models\Task;
use App\Models\TaskSkillRequirement;
use App\Models\User;
use App\Models\UserSkillRating;
use Database\Seeders\StandardizedSkillsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SkillIntegratedRecommendationTest extends TestCase
{
    use RefreshDatabase;

    public function test_task_recommendations_rank_candidates_by_explicit_18_skill_requirements(): void
    {
        $this->seed(StandardizedSkillsSeeder::class);

        $chair = User::factory()->create(['email' => 'chair@carsu.edu.ph', 'email_verified_at' => now()]);
        $committeeChair = User::factory()->create(['email' => 'cchair@carsu.edu.ph', 'email_verified_at' => now()]);
        $strongMember = User::factory()->create(['name' => 'Dr. Elena Media', 'email' => 'elena@carsu.edu.ph', 'email_verified_at' => now()]);
        $weakMember = User::factory()->create(['name' => 'Prof. Marco Ops', 'email' => 'marco@carsu.edu.ph', 'email_verified_at' => now()]);

        $project = Project::create([
            'title' => 'CCIS COE Application 2026',
            'status' => Project::STATUS_ACTIVE,
            'created_by' => $chair->id,
        ]);

        $committee = Committee::create([
            'project_id' => $project->id,
            'name' => 'Documentation & Media Committee',
            'description' => 'Handles AVP editing and brochure layout.',
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $committeeChair->id,
            'role' => ProjectRoleAssignment::ROLE_COMMITTEE_CHAIR,
        ]);

        foreach ([$strongMember, $weakMember] as $m) {
            ProjectRoleAssignment::create([
                'project_id' => $project->id,
                'committee_id' => $committee->id,
                'user_id' => $m->id,
                'role' => ProjectRoleAssignment::ROLE_MEMBER,
            ]);
        }

        $videoEditSkill = Skill::where('code', 'video_editing')->firstOrFail();
        $graphicSkill = Skill::where('code', 'graphic_design_and_layout')->firstOrFail();

        UserSkillRating::create(['user_id' => $strongMember->id, 'skill_id' => $videoEditSkill->id, 'rating' => 4]);
        UserSkillRating::create(['user_id' => $strongMember->id, 'skill_id' => $graphicSkill->id, 'rating' => 4]);
        UserSkillRating::create(['user_id' => $weakMember->id, 'skill_id' => $videoEditSkill->id, 'rating' => 1]);
        UserSkillRating::create(['user_id' => $weakMember->id, 'skill_id' => $graphicSkill->id, 'rating' => 0]);

        $activity = Activity::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'created_by' => $committeeChair->id,
            'title' => 'AVP Production Portfolio',
            'status' => 'In Progress',
        ]);

        DeliverableSkillRequirement::create([
            'activity_id' => $activity->id,
            'skill_id' => $videoEditSkill->id,
            'minimum_rating' => 3,
        ]);

        $task = Task::create([
            'activity_id' => $activity->id,
            'title' => 'Produce Final Accreditation Highlight Reel',
            'status' => Task::STATUS_TO_DO,
        ]);

        TaskSkillRequirement::create([
            'task_id' => $task->id,
            'skill_id' => $graphicSkill->id,
            'minimum_rating' => 3,
        ]);

        $response = $this->actingAs($committeeChair)->postJson(
            "/projects/{$project->id}/tasks/recommend-assignees",
            [
                'committee_id' => $committee->id,
                'activity_id' => $activity->id,
                'task_id' => $task->id,
                'task_title' => $task->title,
                'task_description' => 'Produce visual title cards and edit highlight footage.',
            ]
        );

        $response->assertOk()->assertJson(['success' => true]);

        $recs = collect($response->json('recommendations'));
        $excluded = collect($response->json('excluded_candidates'));
        $strongRec = $recs->firstWhere('user_id', $strongMember->id);
        $weakExcluded = $excluded->firstWhere('user_id', $weakMember->id);

        $this->assertNotNull($strongRec);
        $this->assertNotNull($weakExcluded);

        // Candidate meeting explicit 3/4 thresholds ranks #1; 0/4 on a required competency is Not Qualified (excluded)
        $this->assertEquals($strongMember->id, $recs->first()['user_id']);
        $this->assertTrue((bool) $strongRec['has_skill_profile']);
        $this->assertEquals('Not Qualified', $weakExcluded['eligibility_status']);
        $this->assertGreaterThan($weakExcluded['suitability_score'], $strongRec['suitability_score']);

        $matchedNames = collect($strongRec['matched_skill_details'])->pluck('name')->all();
        $this->assertContains('Video Editing', $matchedNames);
        $this->assertContains('Graphic Design and Layout', $matchedNames);
        $this->assertTrue(collect($strongRec['matched_skill_details'])->every(fn ($d) => $d['met'] === true));
    }

    public function test_faculty_seeder_populates_complete_18_skill_profiles_and_pilot_event(): void
    {
        $this->seed(\Database\Seeders\DatabaseSeeder::class);
        $this->seed(\Database\Seeders\DevTestDataSeeder::class);

        $this->assertEquals(18, Skill::count());

        $drJayoma = User::where('email', 'jaymer.jayoma@carsu.edu.ph')->firstOrFail();
        $this->assertEquals(18, $drJayoma->skillRatings()->count());

        $pilotProject = Project::where('title', 'CCIS Center of Excellence Accreditation Task Force')->firstOrFail();
        $this->assertEquals('S.O. No. 755, s. 2025', $pilotProject->so_number);
        $this->assertGreaterThanOrEqual(2, $pilotProject->committees()->count());
        $this->assertDatabaseHas('co_chair_designations', ['project_id' => $pilotProject->id]);
        $this->assertDatabaseHas('task_evidences', ['is_shared_event_wide' => true]);
    }

    public function test_foreign_activity_id_cannot_be_queried_via_recommend_assignees(): void
    {
        $this->seed(StandardizedSkillsSeeder::class);

        $chair = User::factory()->create(['email_verified_at' => now()]);
        $committeeChair = User::factory()->create(['email_verified_at' => now()]);

        $project = Project::create(['title' => 'Event Alpha', 'status' => Project::STATUS_ACTIVE, 'created_by' => $chair->id]);
        $comm1 = Committee::create(['project_id' => $project->id, 'name' => 'Committee One']);
        $comm2 = Committee::create(['project_id' => $project->id, 'name' => 'Committee Two']);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $comm1->id,
            'user_id' => $committeeChair->id,
            'role' => ProjectRoleAssignment::ROLE_COMMITTEE_CHAIR,
        ]);

        $foreignActivity = Activity::create([
            'project_id' => $project->id,
            'committee_id' => $comm2->id,
            'created_by' => $chair->id,
            'title' => 'Confidential Committee Two Deliverable',
            'status' => 'Pending',
        ]);

        $this->actingAs($committeeChair)->postJson(
            "/projects/{$project->id}/tasks/recommend-assignees",
            [
                'committee_id' => $comm1->id,
                'activity_id' => $foreignActivity->id,
                'task_title' => 'Cross committee probe',
            ]
        )->assertNotFound();
    }

    public function test_backfill_command_applies_all_18_eligibility_skills_to_unrated_users_and_differentiates_tasks(): void
    {
        $this->seed(StandardizedSkillsSeeder::class);

        $admin = User::factory()->create(['is_admin' => true, 'email_verified_at' => now()]);
        $chair = User::factory()->create(['position_title' => 'Committee Chair', 'email_verified_at' => now()]);
        $docUser = User::factory()->create(['name' => 'Elena Docs', 'position_title' => 'Secretariat & Documentation', 'email_verified_at' => now()]);
        $logisticsUser = User::factory()->create(['name' => 'Marco Ops', 'position_title' => 'Event Logistics Coordinator', 'email_verified_at' => now()]);
        $existingUser = User::factory()->create(['name' => 'Custom Rated User', 'email_verified_at' => now()]);

        $reportSkill = Skill::where('code', 'report_writing')->firstOrFail();
        UserSkillRating::create(['user_id' => $existingUser->id, 'skill_id' => $reportSkill->id, 'rating' => 1]);

        $this->artisan('skills:backfill-existing')->assertSuccessful();

        $this->assertEquals(0, $admin->skillRatings()->count());
        $this->assertEquals(18, $docUser->skillRatings()->count());
        $this->assertEquals(18, $logisticsUser->skillRatings()->count());
        $this->assertEquals(18, $existingUser->skillRatings()->count());

        // Existing partial rating must be preserved cleanly
        $this->assertEquals(
            1,
            UserSkillRating::where('user_id', $existingUser->id)->where('skill_id', $reportSkill->id)->value('rating')
        );
        $this->assertNotNull($docUser->fresh()->skill_assessment_completed_at);

        // Verify different task types select the most suitable backfilled user
        $project = Project::create(['title' => 'University Summit', 'status' => Project::STATUS_ACTIVE, 'created_by' => $chair->id]);
        $committee = Committee::create(['project_id' => $project->id, 'name' => 'Operations Committee']);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $chair->id,
            'role' => ProjectRoleAssignment::ROLE_COMMITTEE_CHAIR,
        ]);
        foreach ([$docUser, $logisticsUser] as $member) {
            ProjectRoleAssignment::create([
                'project_id' => $project->id,
                'committee_id' => $committee->id,
                'user_id' => $member->id,
                'role' => ProjectRoleAssignment::ROLE_MEMBER,
            ]);
        }

        $docResp = $this->actingAs($chair)->postJson(
            "/projects/{$project->id}/tasks/recommend-assignees",
            [
                'committee_id' => $committee->id,
                'task_title' => 'Draft Official Accomplishment Report & Meeting Minutes',
            ]
        )->assertOk();
        $this->assertEquals($docUser->id, $docResp->json('recommendations.0.user_id'));

        $opsResp = $this->actingAs($chair)->postJson(
            "/projects/{$project->id}/tasks/recommend-assignees",
            [
                'committee_id' => $committee->id,
                'task_title' => 'Arrange Campus Venue Logistics & Sound Equipment',
            ]
        )->assertOk();
        $this->assertEquals($logisticsUser->id, $opsResp->json('recommendations.0.user_id'));
    }
}

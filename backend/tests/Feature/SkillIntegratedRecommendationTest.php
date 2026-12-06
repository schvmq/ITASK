<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\Committee;
use App\Models\DeliverableSkillRequirement;
use App\Models\MemberResume;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Skill;
use App\Models\Task;
use App\Models\TaskSkillRequirement;
use App\Models\User;
use App\Models\UserSkillRating;
use App\Services\AI\OllamaResumeScreeningService;
use Database\Seeders\StandardizedSkillsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SkillIntegratedRecommendationTest extends TestCase
{
    use RefreshDatabase;

    public function test_deterministic_formula_60_percent_threshold_zero_disqualifier_and_null_insufficient_info(): void
    {
        $this->seed(StandardizedSkillsSeeder::class);

        $chair = User::factory()->create(['email' => 'chair@carsu.edu.ph', 'email_verified_at' => now()]);
        $committeeChair = User::factory()->create(['email' => 'cchair@carsu.edu.ph', 'email_verified_at' => now()]);

        $qualHigh = User::factory()->create(['name' => 'Qualified High', 'email' => 'high@carsu.edu.ph', 'email_verified_at' => now()]);
        $qualBorder = User::factory()->create(['name' => 'Qualified Borderline', 'email' => 'border@carsu.edu.ph', 'email_verified_at' => now()]);
        $belowCutoff = User::factory()->create(['name' => 'Below Cutoff', 'email' => 'below@carsu.edu.ph', 'email_verified_at' => now()]);
        $zeroDisqualified = User::factory()->create(['name' => 'Zero Disqualified', 'email' => 'zero@carsu.edu.ph', 'email_verified_at' => now()]);
        $missingNull = User::factory()->create(['name' => 'Missing Skill Rating', 'email' => 'missing@carsu.edu.ph', 'email_verified_at' => now()]);

        $project = Project::create([
            'title' => 'CCIS COE Application 2026',
            'status' => Project::STATUS_ACTIVE,
            'created_by' => $chair->id,
        ]);

        $committee = Committee::create([
            'project_id' => $project->id,
            'name' => 'Documentation & Media Committee',
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $committeeChair->id,
            'role' => ProjectRoleAssignment::ROLE_COMMITTEE_CHAIR,
        ]);

        foreach ([$qualHigh, $qualBorder, $belowCutoff, $zeroDisqualified, $missingNull] as $m) {
            ProjectRoleAssignment::create([
                'project_id' => $project->id,
                'committee_id' => $committee->id,
                'user_id' => $m->id,
                'role' => ProjectRoleAssignment::ROLE_MEMBER,
            ]);
        }

        $videoEdit = Skill::where('code', 'video_editing')->firstOrFail();
        $graphic = Skill::where('code', 'graphic_design_and_layout')->firstOrFail();
        $photo = Skill::where('code', 'event_photography')->firstOrFail();

        // Required skills count = 3 -> max sum = 12
        // qualHigh: 4 + 4 + 3 = 11 / 12 = 92% (qualifies; CV must NOT change score)
        UserSkillRating::create(['user_id' => $qualHigh->id, 'skill_id' => $videoEdit->id, 'rating' => 4]);
        UserSkillRating::create(['user_id' => $qualHigh->id, 'skill_id' => $graphic->id, 'rating' => 4]);
        UserSkillRating::create(['user_id' => $qualHigh->id, 'skill_id' => $photo->id, 'rating' => 3]);

        // qualBorder: 3 + 3 + 2 = 8 / 12 = 67% (>= 60%, qualifies; also has CV proving score isn't boosted)
        UserSkillRating::create(['user_id' => $qualBorder->id, 'skill_id' => $videoEdit->id, 'rating' => 3]);
        UserSkillRating::create(['user_id' => $qualBorder->id, 'skill_id' => $graphic->id, 'rating' => 3]);
        UserSkillRating::create(['user_id' => $qualBorder->id, 'skill_id' => $photo->id, 'rating' => 2]);
        MemberResume::create([
            'user_id' => $qualBorder->id,
            'original_name' => 'cv.pdf',
            'file_path' => 'resumes/cv.pdf',
            'file_size' => 1000,
            'mime_type' => 'application/pdf',
            'extracted_skills' => ['Video Editing', 'Graphic Design'],
            'certifications' => ['Adobe Certified'],
            'experience_summary' => 'Senior media lead.',
        ]);

        // belowCutoff: 2 + 2 + 2 = 6 / 12 = 50% (< 60%, excluded)
        UserSkillRating::create(['user_id' => $belowCutoff->id, 'skill_id' => $videoEdit->id, 'rating' => 2]);
        UserSkillRating::create(['user_id' => $belowCutoff->id, 'skill_id' => $graphic->id, 'rating' => 2]);
        UserSkillRating::create(['user_id' => $belowCutoff->id, 'skill_id' => $photo->id, 'rating' => 2]);

        // zeroDisqualified: 4 + 4 + 0 = 8 / 12 = 67%, YET explicit 0 disqualifies from recommendations!
        UserSkillRating::create(['user_id' => $zeroDisqualified->id, 'skill_id' => $videoEdit->id, 'rating' => 4]);
        UserSkillRating::create(['user_id' => $zeroDisqualified->id, 'skill_id' => $graphic->id, 'rating' => 4]);
        UserSkillRating::create(['user_id' => $zeroDisqualified->id, 'skill_id' => $photo->id, 'rating' => 0]);

        // missingNull: 4 + 4 + null -> Insufficient Information (excluded, score must be null)
        UserSkillRating::create(['user_id' => $missingNull->id, 'skill_id' => $videoEdit->id, 'rating' => 4]);
        UserSkillRating::create(['user_id' => $missingNull->id, 'skill_id' => $graphic->id, 'rating' => 4]);

        $activity = Activity::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'created_by' => $committeeChair->id,
            'title' => 'AVP Production Portfolio',
            'status' => Activity::STATUS_IN_PROGRESS,
        ]);

        // Store deliverable with optional explicit skills via HTTP endpoint
        $this->actingAs($committeeChair)->post(route('projects.committees.activities.store', [$project, $committee]), [
            'title' => 'Media Package Deliverable',
            'required_skill_ids' => [$videoEdit->id, $graphic->id, $photo->id],
        ])->assertRedirect();
        $createdActivity = Activity::where('title', 'Media Package Deliverable')->firstOrFail();
        $this->assertCount(3, $createdActivity->skillRequirements);

        // Creating a task with optional explicit skills via HTTP endpoint (and another task with ZERO skills)
        $this->actingAs($committeeChair)->post(route('projects.committees.activities.tasks.store', [$project, $committee, $createdActivity]), [
            'title' => 'Produce Final Accreditation Package',
            'required_skill_ids' => [$videoEdit->id, $graphic->id, $photo->id],
            // Manual assignment STILL works even for someone who doesn't meet recommendation threshold!
            'assigned_to' => $belowCutoff->id,
        ])->assertRedirect();

        $task = Task::where('title', 'Produce Final Accreditation Package')->firstOrFail();
        $this->assertSame($belowCutoff->id, $task->assigned_to);
        $this->assertCount(3, $task->skillRequirements);

        // Ordinary task without explicit skills still succeeds cleanly
        $this->actingAs($committeeChair)->post(route('projects.committees.activities.tasks.store', [$project, $committee, $createdActivity]), [
            'title' => 'Ordinary Task Without Selected Skills',
            'assigned_to' => $missingNull->id,
        ])->assertRedirect();

        $response = $this->actingAs($committeeChair)->postJson(
            "/projects/{$project->id}/tasks/recommend-assignees",
            [
                'committee_id' => $committee->id,
                'activity_id' => $createdActivity->id,
                'task_id' => $task->id,
                'task_title' => $task->title,
                'use_ollama' => false,
            ]
        );

        $response->assertOk()->assertJson([
            'success' => true,
            'needs_clarification' => false,
        ]);

        $recs = collect($response->json('recommendations'));
        $excluded = collect($response->json('excluded_candidates'));

        // Only qualHigh (92%) and qualBorder (67%) qualify (>= 60%, all rated, zero 0s)
        $this->assertCount(2, $recs);
        $this->assertSame([$qualHigh->id, $qualBorder->id], $recs->pluck('user_id')->all());
        $this->assertSame(92, $recs[0]['suitability_score']);
        $this->assertSame(67, $recs[1]['suitability_score']); // CV did NOT inflate 67%

        // Verify exclusion reasons & null-vs-0 distinction
        $excludedById = $excluded->keyBy('user_id');
        $this->assertSame('below_threshold', $excludedById[$belowCutoff->id]['exclusion_reason']);
        $this->assertSame(50, $excludedById[$belowCutoff->id]['suitability_score']);

        $this->assertSame('zero_rating_disqualifier', $excludedById[$zeroDisqualified->id]['exclusion_reason']);
        $this->assertSame('Not Qualified', $excludedById[$zeroDisqualified->id]['eligibility_status']);
        $this->assertSame(67, $excludedById[$zeroDisqualified->id]['suitability_score']);

        $this->assertSame('missing_ratings', $excludedById[$missingNull->id]['exclusion_reason']);
        $this->assertSame('Insufficient Information', $excludedById[$missingNull->id]['eligibility_status']);
        $this->assertNull($excludedById[$missingNull->id]['suitability_score']);

        // Provenance must clearly report deterministic mode
        $this->assertFalse($response->json('llm_provenance.used'));
        $this->assertSame('deterministic_only', $response->json('llm_provenance.mode'));
    }

    public function test_controlled_related_competency_discrimination_and_clarification_fallback(): void
    {
        $this->seed(StandardizedSkillsSeeder::class);

        $service = new OllamaResumeScreeningService();

        // 1. Video Recording vs Video Editing must NOT cross-match on generic "video"
        $recordingReqs = $service->inferCatalogSkillRequirements('Record raw ceremony footage and filming coverage on camcorder');
        $editingReqs = $service->inferCatalogSkillRequirements('Edit ceremony footage, post-production color grading and montage reel');
        $this->assertContains('video_recording', collect($recordingReqs)->pluck('code')->all());
        $this->assertNotContains('video_editing', collect($recordingReqs)->pluck('code')->all());
        $this->assertContains('video_editing', collect($editingReqs)->pluck('code')->all());
        $this->assertNotContains('video_recording', collect($editingReqs)->pluck('code')->all());

        // 2. Creating publication materials vs Disseminating announcements
        $designReqs = $service->inferCatalogSkillRequirements('Create publication materials, poster layout, and event banner pubmat in Canva');
        $dissemReqs = $service->inferCatalogSkillRequirements('Disseminate official event announcements and social media advisories');
        $this->assertContains('graphic_design_and_layout', collect($designReqs)->pluck('code')->all());
        $this->assertNotContains('publicity_and_information_dissemination', collect($designReqs)->pluck('code')->all());
        $this->assertContains('publicity_and_information_dissemination', collect($dissemReqs)->pluck('code')->all());
        $this->assertNotContains('graphic_design_and_layout', collect($dissemReqs)->pluck('code')->all());

        // 3. Collecting evidence vs Evaluating accreditation evidence
        $collectReqs = $service->inferCatalogSkillRequirements('Compile supporting documents, organize binders, and archive portfolio folders');
        $evalReqs = $service->inferCatalogSkillRequirements('Evaluate accreditation evidence against CHED compliance rubrics');
        $this->assertContains('supporting_document_compilation_and_organization', collect($collectReqs)->pluck('code')->all());
        $this->assertNotContains('criteria_and_evidence_review', collect($collectReqs)->pluck('code')->all());
        $this->assertContains('criteria_and_evidence_review', collect($evalReqs)->pluck('code')->all());

        // 4. Official correspondence vs Accomplishment report writing
        $letterReqs = $service->inferCatalogSkillRequirements('Draft formal invitation letter and endorsement memorandum to external offices');
        $reportReqs = $service->inferCatalogSkillRequirements('Prepare post-activity accomplishment report and narrative summary');
        $this->assertContains('official_correspondence', collect($letterReqs)->pluck('code')->all());
        $this->assertNotContains('report_writing', collect($letterReqs)->pluck('code')->all());
        $this->assertContains('report_writing', collect($reportReqs)->pluck('code')->all());
        $this->assertNotContains('official_correspondence', collect($reportReqs)->pluck('code')->all());

        // 5. Vague unidentifiable scope requests clarification rather than producing arbitrary recommendations
        $chair = User::factory()->create(['email_verified_at' => now()]);
        $committeeChair = User::factory()->create(['email_verified_at' => now()]);
        $member = User::factory()->create(['email_verified_at' => now()]);
        $project = Project::create(['title' => 'Clarify Test Event', 'status' => Project::STATUS_ACTIVE, 'created_by' => $chair->id]);
        $committee = Committee::create(['project_id' => $project->id, 'name' => 'General Committee']);
        ProjectRoleAssignment::create(['project_id' => $project->id, 'committee_id' => $committee->id, 'user_id' => $committeeChair->id, 'role' => ProjectRoleAssignment::ROLE_COMMITTEE_CHAIR]);
        ProjectRoleAssignment::create(['project_id' => $project->id, 'committee_id' => $committee->id, 'user_id' => $member->id, 'role' => ProjectRoleAssignment::ROLE_MEMBER]);

        $clarifyResponse = $this->actingAs($committeeChair)->postJson(
            "/projects/{$project->id}/tasks/recommend-assignees",
            [
                'committee_id' => $committee->id,
                'task_title' => 'General miscellaneous task item',
                'use_ollama' => false,
            ]
        );
        $clarifyResponse->assertOk()
            ->assertJson([
                'success' => true,
                'needs_clarification' => true,
            ])
            ->assertJsonCount(0, 'recommendations');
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
}

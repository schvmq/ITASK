<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Skill;
use App\Models\User;
use App\Models\UserSkillRating;
use App\Services\AI\OllamaResumeScreeningService;
use App\Services\Authorization\RoleRegistry;
use Database\Seeders\StandardizedSkillsSeeder;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class DeterministicSkillRecommendationTest extends TestCase
{
    protected function seedSkills(): void
    {
        $this->seed(StandardizedSkillsSeeder::class);
    }

    public function test_c4_eligibility_profile_route_renders_skills_workspace(): void
    {
        $this->seedSkills();
        $user = User::factory()->create(['email_verified_at' => now(), 'is_admin' => false]);

        $this->actingAs($user)
            ->get('/eligibility-profile')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('Profile/Skills'));
    }

    public function test_c5_and_c6_deterministic_formula_thresholds_and_exclusion_rules(): void
    {
        $this->seedSkills();

        $chair = User::factory()->create(['email_verified_at' => now(), 'is_admin' => false]);
        $highUser = User::factory()->create(['name' => 'Alpha High', 'email_verified_at' => now(), 'is_admin' => false]);
        $midUser = User::factory()->create(['name' => 'Bravo Mid', 'email_verified_at' => now(), 'is_admin' => false]);
        $lowUser = User::factory()->create(['name' => 'Charlie Low', 'email_verified_at' => now(), 'is_admin' => false]);
        $zeroUser = User::factory()->create(['name' => 'Delta Zero', 'email_verified_at' => now(), 'is_admin' => false]);
        $missingUser = User::factory()->create(['name' => 'Echo Null', 'email_verified_at' => now(), 'is_admin' => false]);

        $s1 = Skill::where('code', 'video_editing')->firstOrFail();
        $s2 = Skill::where('code', 'graphic_design_and_layout')->firstOrFail();

        // Alpha: 4 + 3 = 7/8 = 88% (Highly Recommended)
        UserSkillRating::create(['user_id' => $highUser->id, 'skill_id' => $s1->id, 'rating' => 4]);
        UserSkillRating::create(['user_id' => $highUser->id, 'skill_id' => $s2->id, 'rating' => 3]);

        // Bravo: 3 + 2 = 5/8 = 63% (Recommended)
        UserSkillRating::create(['user_id' => $midUser->id, 'skill_id' => $s1->id, 'rating' => 3]);
        UserSkillRating::create(['user_id' => $midUser->id, 'skill_id' => $s2->id, 'rating' => 2]);

        // Charlie: 2 + 2 = 4/8 = 50% (<60% Excluded)
        UserSkillRating::create(['user_id' => $lowUser->id, 'skill_id' => $s1->id, 'rating' => 2]);
        UserSkillRating::create(['user_id' => $lowUser->id, 'skill_id' => $s2->id, 'rating' => 2]);

        // Delta: 4 + 0 = 4/8 = 50% AND has 0/4 on s2 -> Not Qualified
        UserSkillRating::create(['user_id' => $zeroUser->id, 'skill_id' => $s1->id, 'rating' => 4]);
        UserSkillRating::create(['user_id' => $zeroUser->id, 'skill_id' => $s2->id, 'rating' => 0]);

        // Echo: only s1 rated, s2 missing -> Insufficient Information, suitability_score = null
        UserSkillRating::create(['user_id' => $missingUser->id, 'skill_id' => $s1->id, 'rating' => 4]);

        $project = Project::create(['title' => 'Deterministic Event', 'status' => 'Active', 'created_by' => $chair->id]);
        $committee = Committee::create(['project_id' => $project->id, 'name' => 'Media Committee']);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $chair->id,
            'role' => RoleRegistry::ROLE_COMMITTEE_CHAIR,
        ]);
        foreach ([$highUser, $midUser, $lowUser, $zeroUser, $missingUser] as $member) {
            ProjectRoleAssignment::create([
                'project_id' => $project->id,
                'committee_id' => $committee->id,
                'user_id' => $member->id,
                'role' => RoleRegistry::ROLE_MEMBER,
            ]);
        }

        $res = $this->actingAs($chair)
            ->postJson("/projects/{$project->id}/tasks/recommend-assignees", [
                'task_title' => 'AVP Production',
                'committee_id' => $committee->id,
                'required_skill_ids' => [$s1->id, $s2->id],
                'use_ollama' => false,
            ])
            ->assertOk()
            ->assertJsonPath('llm_provenance', 'Deterministic Match')
            ->assertJsonPath('needs_clarification', false);

        $recs = collect($res->json('recommendations'))->keyBy('user_id');
        $this->assertCount(2, $recs);
        $this->assertSame(88, $recs[$highUser->id]['suitability_score']);
        $this->assertSame('Highly Recommended', $recs[$highUser->id]['eligibility_status']);
        $this->assertSame(63, $recs[$midUser->id]['suitability_score']);
        $this->assertSame('Recommended', $recs[$midUser->id]['eligibility_status']);

        $excluded = collect($res->json('excluded_candidates'))->keyBy('user_id');
        $this->assertCount(3, $excluded);
        $this->assertSame('Not Qualified', $excluded[$zeroUser->id]['eligibility_status']);
        $this->assertNull($excluded[$missingUser->id]['suitability_score']);
        $this->assertSame('Insufficient Information', $excluded[$missingUser->id]['eligibility_status']);
        $this->assertSame('Below Threshold', $excluded[$lowUser->id]['eligibility_status']);

        // Manual assignment STILL allows assigning Delta Zero (0/4)
        $activity = Activity::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'created_by' => $chair->id,
            'title' => 'Media Prep',
            'status' => Activity::STATUS_TO_DO,
        ]);
        $this->actingAs($chair)
            ->post("/projects/{$project->id}/committees/{$committee->id}/activities/{$activity->id}/tasks", [
                'title' => 'Manual Override Assignment',
                'assigned_to' => $zeroUser->id,
                'required_skill_ids' => [$s1->id, $s2->id],
            ])
            ->assertRedirect();
    }

    public function test_c7_and_c8_keyword_discrimination_needs_clarification_and_no_synthetic_cv_placeholders(): void
    {
        $this->seedSkills();
        $service = app(OllamaResumeScreeningService::class);

        $this->assertSame(['video_recording'], array_column($service->inferCatalogSkillRequirements('recording video for seminar'), 'code'));
        $this->assertSame(['video_editing'], array_column($service->inferCatalogSkillRequirements('editing video montage'), 'code'));
        $this->assertSame(['graphic_design_and_layout'], array_column($service->inferCatalogSkillRequirements('pubmat design'), 'code'));
        $this->assertSame(['publicity_and_information_dissemination'], array_column($service->inferCatalogSkillRequirements('disseminating announcements'), 'code'));
        $this->assertSame(['supporting_document_compilation_and_organization'], array_column($service->inferCatalogSkillRequirements('compiling evidence for binder'), 'code'));
        $this->assertSame(['criteria_and_evidence_review'], array_column($service->inferCatalogSkillRequirements('reviewing evidence against criteria'), 'code'));
        $this->assertSame(['official_correspondence'], array_column($service->inferCatalogSkillRequirements('prepare formal letters'), 'code'));
        $this->assertSame(['report_writing'], array_column($service->inferCatalogSkillRequirements('accomplishment reports'), 'code'));

        // Unmatched prompt produces empty requirements -> needs_clarification = true
        $screen = $service->screenCandidatesWithMetadata('Plumbing Valve Inspection', null, 'task', collect());
        $this->assertTrue($screen['needs_clarification']);
        $this->assertEmpty($screen['resolved_skills']);

        // C8: heuristicExtractResumeData injects zero synthetic placeholders
        $ref = new \ReflectionMethod(OllamaResumeScreeningService::class, 'heuristicExtractResumeData');
        $ref->setAccessible(true);
        $extracted = $ref->invoke($service, 'Unrelated blank bio.', 'blank-cv.txt');
        $this->assertSame([], $extracted['extracted_skills']);
        $this->assertSame([], $extracted['certifications']);
    }

    public function test_c10_ollama_option_a_provenance_and_never_alters_numeric_score(): void
    {
        $this->seedSkills();

        $chair = User::factory()->create(['email_verified_at' => now(), 'is_admin' => false]);
        $member = User::factory()->create(['name' => 'Faculty Tester', 'email_verified_at' => now(), 'is_admin' => false]);
        $skill = Skill::where('code', 'report_writing')->firstOrFail();
        UserSkillRating::create(['user_id' => $member->id, 'skill_id' => $skill->id, 'rating' => 3]); // 75%

        $project = Project::create(['title' => 'Option A Event', 'status' => 'Active', 'created_by' => $chair->id]);
        $committee = Committee::create(['project_id' => $project->id, 'name' => 'Docs']);
        ProjectRoleAssignment::create(['project_id' => $project->id, 'committee_id' => $committee->id, 'user_id' => $chair->id, 'role' => RoleRegistry::ROLE_COMMITTEE_CHAIR]);
        ProjectRoleAssignment::create(['project_id' => $project->id, 'committee_id' => $committee->id, 'user_id' => $member->id, 'role' => RoleRegistry::ROLE_MEMBER]);

        // Fake Ollama available & returning tags + narrative without changing 75% score
        Http::fake([
            '127.0.0.1:11434/api/tags' => Http::response(['models' => [['name' => 'llama3.2']]], 200),
            '127.0.0.1:11434/api/chat' => Http::response([
                'message' => [
                    'content' => json_encode([
                        'recommendation_reason' => 'Ollama confirmed report writing suitability.',
                    ]),
                ],
            ], 200),
        ]);

        $resOnline = $this->actingAs($chair)
            ->postJson("/projects/{$project->id}/tasks/recommend-assignees", [
                'task_title' => 'Accomplishment Reports',
                'committee_id' => $committee->id,
                'required_skill_ids' => [$skill->id],
                'use_ollama' => true,
            ])
            ->assertOk();

        $this->assertStringStartsWith('Ollama Assisted (', $resOnline->json('llm_provenance'));
        $this->assertSame(75, $resOnline->json('recommendations.0.suitability_score'));

        // Reset HTTP fake cleanly with new request via offline mock
        Http::swap(new \Illuminate\Http\Client\Factory());
        Http::fake([
            '127.0.0.1:11434/*' => Http::response([], 503),
        ]);

        $resOffline = $this->actingAs($chair)
            ->postJson("/projects/{$project->id}/tasks/recommend-assignees", [
                'task_title' => 'Accomplishment Reports',
                'committee_id' => $committee->id,
                'required_skill_ids' => [$skill->id],
                'use_ollama' => true,
            ])
            ->assertOk();

        $this->assertSame('Ollama Unavailable — Deterministic Fallback', $resOffline->json('llm_provenance'));
        $this->assertSame(75, $resOffline->json('recommendations.0.suitability_score'));
    }
}

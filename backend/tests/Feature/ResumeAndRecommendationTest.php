<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\CoChairDesignation;
use App\Models\Committee;
use App\Models\MemberResume;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Skill;
use App\Models\Task;
use App\Models\User;
use App\Models\UserSkillRating;
use App\Services\AI\OllamaResumeScreeningService;
use Database\Seeders\StandardizedSkillsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ResumeAndRecommendationTest extends TestCase
{
    use RefreshDatabase;

    protected User $leader;
    protected User $techMember;
    protected User $docsMember;
    protected Project $project;
    protected Committee $committee;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(StandardizedSkillsSeeder::class);

        $this->leader = User::factory()->create(['email_verified_at' => now()]);
        $this->techMember = User::factory()->create(['name' => 'Tech Specialist', 'email_verified_at' => now()]);
        $this->docsMember = User::factory()->create(['name' => 'Docs Coordinator', 'email_verified_at' => now()]);

        $this->project = Project::create([
            'created_by' => $this->leader->id,
            'title' => 'COE Accreditation Event',
            'status' => Project::STATUS_ACTIVE,
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'user_id' => $this->leader->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_LEADER,
        ]);

        $this->committee = Committee::create([
            'project_id' => $this->project->id,
            'name' => 'Technical & Video Systems Committee',
            'description' => 'Handles web portal setup, React dashboards, and technical video editing.',
        ]);

        foreach ([$this->techMember, $this->docsMember] as $u) {
            ProjectRoleAssignment::create([
                'project_id' => $this->project->id,
                'committee_id' => $this->committee->id,
                'user_id' => $u->id,
                'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
            ]);
        }
    }

    public function test_rank_candidates_for_committee_uses_deterministic_18_skill_scores_and_ignores_cv_for_numeric_scoring(): void
    {
        $bareMember = User::factory()->create(['name' => 'Bare Member', 'email_verified_at' => now()]);
        $cvOnlyMember = User::factory()->create(['name' => 'CV Only Member', 'email_verified_at' => now()]);

        MemberResume::create([
            'user_id' => $cvOnlyMember->id,
            'original_name' => 'video_tech_cv.pdf',
            'file_path' => 'resumes/video_tech_cv.pdf',
            'file_size' => 1500,
            'mime_type' => 'application/pdf',
            'extracted_skills' => ['Web Development', 'Audio Visual'],
            'certifications' => ['Broadcast Tech'],
            'experience_summary' => 'Handled video editing and web portal setup.',
            'eligibility_status' => 'Eligible',
        ]);

        $techSkill = Skill::where('code', 'event_technical_support')->firstOrFail();
        $videoSkill = Skill::where('code', 'video_editing')->firstOrFail();
        UserSkillRating::create(['user_id' => $this->techMember->id, 'skill_id' => $techSkill->id, 'rating' => 4]);
        UserSkillRating::create(['user_id' => $this->techMember->id, 'skill_id' => $videoSkill->id, 'rating' => 4]);

        $service = new OllamaResumeScreeningService();
        $result = $service->deliberateCandidatesForCommittee(
            $this->committee,
            collect([
                $bareMember->fresh(['resume', 'skillRatings.skill']),
                $cvOnlyMember->fresh(['resume', 'skillRatings.skill']),
                $this->techMember->fresh(['resume', 'skillRatings.skill']),
            ]),
            false
        );

        $qualifying = $result['recommendations'];
        $excluded = $result['excluded_candidates']->keyBy('user_id');

        // Only techMember has required 18-skill ratings (100%)
        $this->assertCount(1, $qualifying);
        $this->assertSame($this->techMember->id, $qualifying->first()['user_id']);
        $this->assertSame(100, $qualifying->first()['suitability_score']);

        // CV-only and bare members lack required 18-skill ratings -> Insufficient Information (null score)
        $this->assertSame('missing_ratings', $excluded[$cvOnlyMember->id]['exclusion_reason']);
        $this->assertNull($excluded[$cvOnlyMember->id]['suitability_score']);
        $this->assertTrue($excluded[$cvOnlyMember->id]['has_resume']);
        $this->assertSame('missing_ratings', $excluded[$bareMember->id]['exclusion_reason']);
        $this->assertNull($excluded[$bareMember->id]['suitability_score']);
    }

    public function test_rank_candidates_for_task_handles_empty_collection_and_unreachable_ollama_gracefully(): void
    {
        Http::fake(['*' => Http::response([], 503)]);

        $service = new OllamaResumeScreeningService();
        $this->assertTrue($service->rankCandidatesForTask('Empty Scope', null, null, collect())->isEmpty());

        $techSkill = Skill::where('code', 'event_technical_support')->firstOrFail();
        UserSkillRating::create(['user_id' => $this->techMember->id, 'skill_id' => $techSkill->id, 'rating' => 4]);

        $result = $service->deliberateCandidatesForTask(
            'Provide event technical support and AV setup',
            'Manage auditorium microphones and live stream system',
            null,
            collect([$this->techMember->fresh(['resume', 'skillRatings.skill'])]),
            true
        );

        $this->assertCount(1, $result['recommendations']);
        $this->assertEquals($this->techMember->id, $result['recommendations']->first()['user_id']);
        $this->assertSame(100, $result['recommendations']->first()['suitability_score']);
        $this->assertFalse($result['llm_provenance']['server_reachable']);
        $this->assertFalse($result['llm_provenance']['used']);
        $this->assertSame('ollama_fallback', $result['llm_provenance']['mode']);
    }

    public function test_cv_presence_never_inflates_unrated_candidate_or_overrides_deterministic_threshold(): void
    {
        $docsCommittee = Committee::create([
            'project_id' => $this->project->id,
            'name' => 'Documentation & Secretariat Committee',
            'description' => 'Responsible for narrative accomplishment reports, meeting minutes, and compliance review.',
        ]);

        $cvCandidate = User::factory()->create(['name' => 'CV Only Candidate', 'email_verified_at' => now()]);
        MemberResume::create([
            'user_id' => $cvCandidate->id,
            'original_name' => 'candidate_cv.pdf',
            'file_path' => 'resumes/candidate_cv.pdf',
            'file_size' => 1024,
            'mime_type' => 'application/pdf',
            'extracted_skills' => ['Documentation', 'Secretariat', 'Report Writing'],
            'certifications' => ['Accreditation Officer Training'],
            'experience_summary' => '3 years committee documentation lead at CarSU.',
        ]);

        $service = new OllamaResumeScreeningService();
        $result = $service->deliberateCandidatesForScope(
            $docsCommittee->name,
            $docsCommittee->description,
            'committee',
            collect([$cvCandidate->fresh(['resume', 'skillRatings.skill'])]),
            false
        );

        $this->assertCount(0, $result['recommendations']);
        $this->assertSame('Insufficient Information', $result['excluded_candidates']->first()['eligibility_status']);
        $this->assertNull($result['excluded_candidates']->first()['suitability_score']);
    }

    public function test_ollama_option_a_assists_interpretation_and_explanation_without_overwriting_deterministic_score(): void
    {
        $previousHost = getenv('OLLAMA_HOST');
        putenv('OLLAMA_HOST=http://127.0.0.1:11434');

        try {
            $techSkill = Skill::where('code', 'event_technical_support')->firstOrFail();
            UserSkillRating::create(['user_id' => $this->techMember->id, 'skill_id' => $techSkill->id, 'rating' => 3]); // Deterministic 75%

            Http::fake([
                '127.0.0.1:11434/api/tags' => Http::response(['models' => [['name' => 'llama3.2']]], 200),
                '127.0.0.1:11434/api/chat' => Http::sequence()
                    // Call 1: Valid explanation JSON (even if it attempts to pass another score, deterministic 75% wins!)
                    ->push([
                        'message' => [
                            'content' => json_encode([
                                'suitability_score' => 99,
                                'recommendation_reason' => 'Grounded AI summary: Candidate has rated proficiency (3/4) in Event Technical Support.',
                            ]),
                        ],
                    ], 200)
                    // Call 2: Malformed JSON -> cleanly falls back to deterministic explanation and honest provenance
                    ->push([
                        'message' => [
                            'content' => '{invalid json',
                        ],
                    ], 200),
            ]);

            $service = new OllamaResumeScreeningService();

            $assisted = $service->deliberateCandidatesForTask(
                'Provide Event Technical Support',
                'Handle projector and zoom setup',
                null,
                collect([$this->techMember->fresh(['resume', 'skillRatings.skill'])]),
                true
            );
            $this->assertSame(75, $assisted['recommendations']->first()['suitability_score']);
            $this->assertSame('Grounded AI summary: Candidate has rated proficiency (3/4) in Event Technical Support.', $assisted['recommendations']->first()['recommendation_reason']);
            $this->assertTrue($assisted['llm_provenance']['used']);
            $this->assertSame('ollama_assisted', $assisted['llm_provenance']['mode']);

            $fallback = $service->deliberateCandidatesForTask(
                'Provide Event Technical Support',
                'Handle projector and zoom setup',
                null,
                collect([$this->techMember->fresh(['resume', 'skillRatings.skill'])]),
                true
            );
            $this->assertSame(75, $fallback['recommendations']->first()['suitability_score']);
            $this->assertFalse($fallback['llm_provenance']['used']);
            $this->assertTrue($fallback['llm_provenance']['server_reachable']);
            $this->assertSame('ollama_fallback', $fallback['llm_provenance']['mode']);
        } finally {
            if ($previousHost === false) {
                putenv('OLLAMA_HOST');
            } else {
                putenv("OLLAMA_HOST={$previousHost}");
            }
        }
    }

    public function test_verified_user_can_view_cv_profile_and_upload_cv_via_http(): void
    {
        Storage::fake('local');
        Http::fake(['127.0.0.1:11434/*' => Http::response([], 503)]);

        $this->get('/eligibility-profile')->assertRedirect('/login');

        $this->actingAs($this->techMember)
            ->get(route('eligibility-profile.index'))
            ->assertStatus(200)
            ->assertInertia(fn (Assert $page) => $page
                ->component('Profile/Skills')
                ->has('profile')
                ->where('profile.has_resume', false)
                ->where('ollamaActive', false)
            );

        $cvFile = UploadedFile::fake()->createWithContent(
            'laravel_react_cv.txt',
            'Senior developer experienced in Laravel, React, PostgreSQL, and Project Management.'
        );

        $this->actingAs($this->techMember)
            ->postJson(route('users.resume.upload', ['user' => $this->techMember->id]), [
                'resume' => $cvFile,
            ])
            ->assertStatus(200)
            ->assertJson([
                'success' => true,
                'resume' => [
                    'original_name' => 'laravel_react_cv.txt',
                    'has_resume' => true,
                ],
            ]);

        $resume = MemberResume::where('user_id', $this->techMember->id)->firstOrFail();
        $this->assertEquals('laravel_react_cv.txt', $resume->original_name);
        $this->assertContains('Laravel', $resume->extracted_skills);

        $this->actingAs($this->techMember)
            ->getJson(route('users.resume.show', ['user' => $this->techMember->id]))
            ->assertStatus(200)
            ->assertJson([
                'has_resume' => true,
                'original_name' => 'laravel_react_cv.txt',
            ]);

        // DOCX extraction uses ZipArchive word/document.xml without injecting fake certificates
        if (class_exists(\ZipArchive::class)) {
            $tmpDocx = tempnam(sys_get_temp_dir(), 'cv_') . '.docx';
            $zip = new \ZipArchive();
            $zip->open($tmpDocx, \ZipArchive::CREATE);
            $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
            $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
            $zip->addFromString('word/document.xml', '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Experienced in Graphic Design and Photography for institutional events.</w:t></w:r></w:p></w:body></w:document>');
            $zip->close();

            $docxUpload = new UploadedFile($tmpDocx, 'faculty_cv.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', null, true);
            $this->actingAs($this->techMember)
                ->postJson(route('users.resume.upload', ['user' => $this->techMember->id]), ['resume' => $docxUpload])
                ->assertStatus(200);

            $updatedResume = MemberResume::where('user_id', $this->techMember->id)->firstOrFail();
            $this->assertContains('Graphic Design', $updatedResume->extracted_skills);
            $this->assertContains('Photography', $updatedResume->extracted_skills);
            $this->assertSame([], $updatedResume->certifications);
            @unlink($tmpDocx);
        }
    }

    public function test_recommend_assignees_authorizes_roles_and_scopes_candidates_accurately(): void
    {
        Http::fake(['127.0.0.1:11434/*' => Http::response([], 503)]);

        $techSkill = Skill::where('code', 'event_technical_support')->firstOrFail();
        $reportSkill = Skill::where('code', 'report_writing')->firstOrFail();
        UserSkillRating::create(['user_id' => $this->techMember->id, 'skill_id' => $techSkill->id, 'rating' => 4]);
        UserSkillRating::create(['user_id' => $this->docsMember->id, 'skill_id' => $techSkill->id, 'rating' => 3]);
        UserSkillRating::create(['user_id' => $this->docsMember->id, 'skill_id' => $reportSkill->id, 'rating' => 4]);

        $committeeChair = User::factory()->create(['name' => 'Tech Chair', 'email_verified_at' => now()]);
        $committeeCoChair = User::factory()->create(['name' => 'Tech CoChair', 'email_verified_at' => now()]);
        $eventCoChair = User::factory()->create(['name' => 'Event CoChair', 'email_verified_at' => now()]);
        $otherCommitteeChair = User::factory()->create(['name' => 'Other Chair', 'email_verified_at' => now()]);
        $otherCommitteeMember = User::factory()->create(['name' => 'Other Member', 'email_verified_at' => now()]);
        $unverifiedMember = User::factory()->create(['name' => 'Unverified Member', 'email_verified_at' => null]);
        $outsider = User::factory()->create(['name' => 'External Outsider', 'email_verified_at' => now()]);

        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committee->id,
            'user_id' => $committeeChair->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_STAFF,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committee->id,
            'user_id' => $committeeCoChair->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
        ]);
        CoChairDesignation::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committee->id,
            'user_id' => $committeeCoChair->id,
            'designated_by' => $this->leader->id,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'committee_id' => null,
            'user_id' => $eventCoChair->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
        ]);
        CoChairDesignation::create([
            'project_id' => $this->project->id,
            'committee_id' => null,
            'user_id' => $eventCoChair->id,
            'designated_by' => $this->leader->id,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committee->id,
            'user_id' => $unverifiedMember->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
        ]);

        $otherCommittee = Committee::create([
            'project_id' => $this->project->id,
            'name' => 'Hospitality & Logistics Committee',
            'description' => 'Venue and food coordination.',
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'committee_id' => $otherCommittee->id,
            'user_id' => $otherCommitteeChair->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_STAFF,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'committee_id' => $otherCommittee->id,
            'user_id' => $otherCommitteeMember->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
        ]);

        $foreignProject = Project::create([
            'created_by' => $outsider->id,
            'title' => 'Foreign Project',
            'status' => Project::STATUS_ACTIVE,
        ]);
        $foreignCommittee = Committee::create([
            'project_id' => $foreignProject->id,
            'name' => 'Foreign Committee',
        ]);

        $endpoint = route('projects.tasks.recommend-assignees', ['project' => $this->project->id]);

        $this->actingAs($this->leader)->postJson($endpoint, [
            'task_title' => 'Event technical support and AV setup',
            'committee_id' => $this->committee->id,
        ])->assertStatus(403);

        $this->actingAs($eventCoChair)->postJson($endpoint, [
            'task_title' => 'Event technical support and AV setup',
            'committee_id' => $this->committee->id,
        ])->assertStatus(403);

        $chairResponse = $this->actingAs($committeeChair)
            ->postJson($endpoint, [
                'task_title' => 'Event technical support and AV setup',
                'task_description' => 'Manage auditorium sound system and live stream.',
                'committee_id' => $this->committee->id,
            ])
            ->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'ollama_active',
                'needs_clarification',
                'llm_provenance' => ['requested', 'server_reachable', 'used', 'mode'],
                'recommendations' => [
                    '*' => [
                        'user_id',
                        'name',
                        'suitability_score',
                        'eligibility_status',
                        'recommendation_reason',
                        'has_resume',
                        'has_skill_profile',
                        'matched_skill_details',
                    ],
                ],
            ]);

        $committeeCandidateIds = collect($chairResponse->json('recommendations'))->pluck('user_id')->all();
        $this->assertEquals($this->techMember->id, $committeeCandidateIds[0]);
        $this->assertContains($this->docsMember->id, $committeeCandidateIds);
        $this->assertNotContains($otherCommitteeMember->id, $committeeCandidateIds);
        $this->assertNotContains($unverifiedMember->id, $committeeCandidateIds);
        $this->assertNotContains($outsider->id, $committeeCandidateIds);

        $this->actingAs($committeeCoChair)->postJson($endpoint, [
            'task_title' => 'Event technical support and AV setup',
            'committee_id' => $this->committee->id,
        ])->assertStatus(200);

        $this->actingAs($otherCommitteeChair)->postJson($endpoint, [
            'task_title' => 'Event technical support and AV setup',
            'committee_id' => $this->committee->id,
        ])->assertStatus(403);

        $this->actingAs($this->techMember)->postJson($endpoint, [
            'task_title' => 'Event technical support and AV setup',
            'committee_id' => $this->committee->id,
        ])->assertStatus(403);

        $this->actingAs($outsider)->postJson($endpoint, [
            'task_title' => 'Event technical support and AV setup',
            'committee_id' => $this->committee->id,
        ])->assertStatus(403);

        $this->actingAs($committeeChair)->postJson($endpoint, [
            'task_title' => 'Event technical support and AV setup',
            'committee_id' => $foreignCommittee->id,
        ])->assertStatus(404);

        $this->actingAs($committeeChair)->postJson($endpoint, [
            'committee_id' => $this->committee->id,
        ])->assertStatus(422)->assertJsonValidationErrors(['task_title']);
    }

    public function test_resume_show_enforces_ownership_admin_denial_and_shared_project_leadership(): void
    {
        MemberResume::create([
            'user_id' => $this->techMember->id,
            'original_name' => 'tech_cv.pdf',
            'file_path' => 'resumes/tech_cv.pdf',
            'file_size' => 1024,
            'mime_type' => 'application/pdf',
            'extracted_skills' => ['Laravel', 'React'],
            'certifications' => ['Laravel Certified'],
            'experience_summary' => 'Senior React & Laravel developer.',
            'eligibility_status' => 'Highly Recommended',
        ]);

        $admin = User::factory()->create(['is_admin' => true, 'email_verified_at' => now()]);
        $outsider = User::factory()->create(['email_verified_at' => now()]);
        $committeeStaff = User::factory()->create(['email_verified_at' => now()]);

        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committee->id,
            'user_id' => $committeeStaff->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_STAFF,
        ]);

        $showUrl = route('users.resume.show', ['user' => $this->techMember->id]);

        $this->actingAs($this->techMember)->getJson($showUrl)->assertStatus(200)->assertJsonPath('has_resume', true);
        $this->actingAs($admin)->getJson($showUrl)->assertStatus(403);
        $this->actingAs($this->leader)->getJson($showUrl)->assertStatus(200)->assertJsonPath('has_resume', true);
        $this->actingAs($committeeStaff)->getJson($showUrl)->assertStatus(200)->assertJsonPath('has_resume', true);
        $this->actingAs($this->docsMember)->getJson($showUrl)->assertStatus(403);
        $this->actingAs($outsider)->getJson($showUrl)->assertStatus(403);
    }

    public function test_normalize_string_list_skips_nested_arrays_and_is_available_is_memoized(): void
    {
        Http::fake([
            '127.0.0.1:11434/api/tags' => Http::response(['models' => []], 200),
        ]);

        $service = new OllamaResumeScreeningService();

        $this->assertSame(
            ['Laravel', '42', 'React'],
            $service->normalizeStringList([' Laravel ', ['nested'], 42, '', null, 'React', 'Laravel'])
        );

        $this->assertTrue($service->isAvailable());
        $this->assertTrue($service->isAvailable());

        Http::assertSentCount(1);
    }

    public function test_committee_competency_inference_ignores_child_task_titles(): void
    {
        $logisticsCommittee = Committee::create([
            'project_id' => $this->project->id,
            'name' => 'Logistics & Venue Setup',
            'description' => 'Manages venue setup and seating arrangement.',
        ]);

        $deliverable = Activity::create([
            'project_id' => $this->project->id,
            'committee_id' => $logisticsCommittee->id,
            'created_by' => $this->leader->id,
            'title' => 'Hall Seating & Stage Logistics',
            'description' => 'Arrange chairs and equipment arrangement for the auditorium.',
            'status' => Activity::STATUS_TO_DO,
        ]);

        Task::create([
            'activity_id' => $deliverable->id,
            'title' => 'Event photography, video recording, and emcee program hosting coordination',
            'status' => Task::STATUS_TO_DO,
        ]);

        $logisticsSkill = Skill::where('code', 'logistics_arrangement')->firstOrFail();
        $photoSkill = Skill::where('code', 'event_photography')->firstOrFail();

        $logisticsMember = User::factory()->create(['name' => 'Logistics Expert', 'email_verified_at' => now()]);
        $photoMember = User::factory()->create(['name' => 'Photo Expert', 'email_verified_at' => now()]);

        UserSkillRating::create(['user_id' => $logisticsMember->id, 'skill_id' => $logisticsSkill->id, 'rating' => 4]);
        UserSkillRating::create(['user_id' => $photoMember->id, 'skill_id' => $photoSkill->id, 'rating' => 4]);

        $service = new OllamaResumeScreeningService();
        $result = $service->deliberateCandidatesForCommittee(
            $logisticsCommittee,
            collect([
                $logisticsMember->fresh(['resume', 'skillRatings.skill']),
                $photoMember->fresh(['resume', 'skillRatings.skill']),
            ]),
            false
        );

        $requiredCodes = collect($result['required_skills'])->pluck('code')->all();

        $this->assertContains('logistics_arrangement', $requiredCodes);
        $this->assertNotContains('event_photography', $requiredCodes);
        $this->assertNotContains('video_recording', $requiredCodes);
        $this->assertNotContains('program_hosting', $requiredCodes);
        $this->assertSame([$logisticsMember->id], collect($result['recommendations'])->pluck('user_id')->all());
    }

    public function test_recommend_members_endpoint_evaluates_strictly_against_explicit_skill_ids(): void
    {
        $committee = Committee::create([
            'project_id' => $this->project->id,
            'name' => 'Logistics Committee',
            'description' => 'Handles venue setup and equipment arrangement.',
        ]);

        $logisticsSkill = Skill::where('code', 'logistics_arrangement')->firstOrFail();
        $photoSkill = Skill::where('code', 'event_photography')->firstOrFail();

        $photoCandidate = User::factory()->create(['name' => 'Photo Candidate', 'email_verified_at' => now()]);
        $logisticsCandidate = User::factory()->create(['name' => 'Logistics Candidate', 'email_verified_at' => now()]);

        UserSkillRating::create(['user_id' => $photoCandidate->id, 'skill_id' => $photoSkill->id, 'rating' => 4]);
        UserSkillRating::create(['user_id' => $logisticsCandidate->id, 'skill_id' => $logisticsSkill->id, 'rating' => 4]);

        $response = $this->actingAs($this->leader)->postJson(
            "/projects/{$this->project->id}/committees/{$committee->id}/recommend-members",
            [
                'skill_ids' => [$photoSkill->id],
                'use_ollama' => false,
            ]
        );

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('needs_clarification', false)
            ->assertJsonPath('llm_provenance.skill_inference_source', 'explicit_request')
            ->assertJsonCount(1, 'required_skills')
            ->assertJsonPath('required_skills.0.code', 'event_photography');

        $recommendedIds = collect($response->json('recommendations'))->pluck('user_id')->all();
        $this->assertContains($photoCandidate->id, $recommendedIds);
        $this->assertNotContains($logisticsCandidate->id, $recommendedIds);
    }

    public function test_unrelated_committee_with_no_matching_keywords_returns_needs_clarification(): void
    {
        $outsideUser = User::factory()->create(['name' => 'Outside Event Unmatched User', 'email_verified_at' => now()]);

        $committee = Committee::create([
            'project_id' => $this->project->id,
            'name' => 'Special Alpha Taskforce',
            'description' => null,
        ]);

        $response = $this->actingAs($this->leader)->postJson(
            "/projects/{$this->project->id}/committees/{$committee->id}/recommend-members",
            ['use_ollama' => false]
        );

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('needs_clarification', true)
            ->assertJsonCount(0, 'required_skills')
            ->assertJsonCount(0, 'recommendations');

        $availableIds = collect($response->json('available_members'))->pluck('id')->all();
        $this->assertContains($outsideUser->id, $availableIds);
    }

    public function test_committee_chair_sees_all_system_users_and_can_assign_below_threshold_member(): void
    {
        $chair = User::factory()->create(['name' => 'Committee Chair User', 'email_verified_at' => now()]);
        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committee->id,
            'user_id' => $chair->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_STAFF,
        ]);

        $videoSkill = Skill::where('code', 'video_editing')->firstOrFail();
        $techSkill = Skill::where('code', 'event_technical_support')->firstOrFail();

        $belowThresholdUser = User::factory()->create(['name' => 'Below Threshold System User', 'email_verified_at' => now()]);
        UserSkillRating::create(['user_id' => $belowThresholdUser->id, 'skill_id' => $videoSkill->id, 'rating' => 1]);
        UserSkillRating::create(['user_id' => $belowThresholdUser->id, 'skill_id' => $techSkill->id, 'rating' => 1]);

        $unratedUser = User::factory()->create(['name' => 'Unrated System User', 'email_verified_at' => now()]);

        $showResponse = $this->actingAs($chair)->get("/projects/{$this->project->id}/committees/{$this->committee->id}");
        $showResponse->assertStatus(200);
        $showResponse->assertInertia(function (Assert $page) use ($belowThresholdUser, $unratedUser) {
            $avail = collect($page->toArray()['props']['availableMembers'] ?? []);
            $availIds = $avail->pluck('id')->all();
            $this->assertContains($belowThresholdUser->id, $availIds);
            $this->assertContains($unratedUser->id, $availIds);

            $outsideBelow = $avail->firstWhere('id', $belowThresholdUser->id);
            $outsideUnrated = $avail->firstWhere('id', $unratedUser->id);
            $this->assertFalse((bool) ($outsideBelow['is_event_participant'] ?? true));
            $this->assertFalse((bool) ($outsideUnrated['is_event_participant'] ?? true));
            $this->assertSame('Below Threshold System User', $outsideBelow['name'] ?? null);
        });

        $recResponse = $this->actingAs($chair)->postJson(
            "/projects/{$this->project->id}/committees/{$this->committee->id}/recommend-members",
            ['use_ollama' => false]
        );
        $recResponse->assertStatus(200);
        $excludedIds = collect($recResponse->json('excluded_candidates'))->pluck('user_id')->all();
        $this->assertContains($belowThresholdUser->id, $excludedIds);

        $assignResponse = $this->actingAs($chair)->post(
            "/projects/{$this->project->id}/committees/{$this->committee->id}/members",
            ['user_ids' => [$belowThresholdUser->id]]
        );
        $assignResponse->assertRedirect();

        $this->assertDatabaseHas('project_role_assignments', [
            'project_id' => $this->project->id,
            'committee_id' => $this->committee->id,
            'user_id' => $belowThresholdUser->id,
        ]);
    }
}

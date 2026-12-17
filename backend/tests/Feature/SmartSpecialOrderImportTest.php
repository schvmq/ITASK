<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\CoChairDesignation;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\User;
use App\Services\SpecialOrder\SpecialOrderParserService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Component\Process\Process;
use Tests\TestCase;

class SmartSpecialOrderImportTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;
    protected User $overallChair;
    protected User $coChair1;
    protected User $member1;

    protected function setUp(): void
    {
        parent::setUp();

        $this->user = User::factory()->create([
            'name' => 'Dean ITASK User',
            'email' => 'dean@carsu.edu.ph',
            'email_verified_at' => now(),
        ]);

        $this->overallChair = User::factory()->create([
            'name' => 'Dr. Jaymer M. Jayoma',
            'email' => 'jaymer.jayoma@carsu.edu.ph',
            'email_verified_at' => now(),
        ]);

        $this->coChair1 = User::factory()->create([
            'name' => 'Dr. Roland P. Abao',
            'email' => 'roland.abao@carsu.edu.ph',
            'email_verified_at' => now(),
        ]);

        $this->member1 = User::factory()->create([
            'name' => 'Juan Dela Cruz',
            'email' => 'juan.delacruz@carsu.edu.ph',
            'email_verified_at' => now(),
        ]);
    }

    public function test_user_can_access_smart_so_import_page(): void
    {
        $response = $this->actingAs($this->user)->get(route('projects.smart-import.create'));
        $response->assertStatus(200);
    }

    public function test_can_parse_sample_so_755_and_match_personnel(): void
    {
        $service = new SpecialOrderParserService();
        $data = $service->getSampleSO755Data();

        $this->assertEquals('S.O. No. 755, s. 2025', $data['so_number']);
        $this->assertEquals('Center of Excellence for ITE Education Application Task Force', $data['event_title']);
        $this->assertCount(8, $data['committees']);
        $this->assertCount(6, $data['event_co_chairs']);
        $this->assertCount(4, $data['suggested_deliverables']);

        // Overall Chair match check
        $this->assertTrue($data['overall_chair']['matched']);
        $this->assertEquals($this->overallChair->id, $data['overall_chair']['user_id']);

        // Check Criterion 1 chairperson match
        $c1 = $data['committees'][0];
        $this->assertEquals('Criterion 1: Innovation Culture', $c1['name']);
        $this->assertTrue($c1['chairperson']['matched']);
        $this->assertEquals($this->coChair1->id, $c1['chairperson']['user_id']);

        // Check member match
        $m1 = $c1['members'][0];
        $this->assertTrue($m1['matched']);
        $this->assertEquals($this->member1->id, $m1['user_id']);
    }

    public function test_can_parse_via_http_endpoint(): void
    {
        $response = $this->actingAs($this->user)->postJson(route('projects.smart-import.parse'), [
            'sample' => true,
        ]);

        $response->assertStatus(200);
        $response->assertJson([
            'success' => true,
        ]);
        $response->assertJsonPath('data.so_number', 'S.O. No. 755, s. 2025');
        $response->assertJsonCount(8, 'data.committees');
    }

    public function test_can_confirm_and_create_full_event_structure(): void
    {
        $payload = [
            'so_number' => 'S.O. No. 755, s. 2025',
            'event_title' => 'Center of Excellence for ITE Education Application Task Force',
            'submission_deadline' => '2025-10-31',
            'overall_chair_user_id' => $this->overallChair->id,
            'event_co_chair_user_ids' => [$this->coChair1->id],
            'committees' => [
                [
                    'name' => 'Criterion 1: Innovation Culture',
                    'description' => 'CHED COE Criterion 1',
                    'chairperson_user_id' => $this->coChair1->id,
                    'co_chair_user_ids' => [],
                    'member_user_ids' => [$this->member1->id],
                    'deliverables' => [
                        [
                            'title' => 'Completion of assigned review tasks',
                            'description' => 'Review milestone tasks',
                            'selected' => true,
                        ],
                        [
                            'title' => 'Review of supporting documents and evidence',
                            'description' => 'Evidence gathering',
                            'selected' => false,
                        ],
                    ],
                ],
                [
                    'name' => 'Criterion 2: Staff Development Tradition',
                    'description' => 'CHED COE Criterion 2',
                    'chairperson_user_id' => null,
                    'co_chair_user_ids' => [],
                    'member_user_ids' => [],
                    'deliverables' => [],
                ],
            ],
        ];

        $response = $this->actingAs($this->user)->post(route('projects.smart-import.confirm'), $payload);

        // Should redirect to projects.show
        $project = Project::where('title', 'Center of Excellence for ITE Education Application Task Force')->first();
        $this->assertNotNull($project);
        $response->assertRedirect(route('projects.show', $project));

        // 1. Check Overall Chair role assignment
        $overallChairAssignment = ProjectRoleAssignment::where('project_id', $project->id)
            ->where('user_id', $this->overallChair->id)
            ->where('role', ProjectRoleAssignment::ROLE_PROJECT_LEADER)
            ->first();
        $this->assertNotNull($overallChairAssignment);

        // 2. Check Event Co-Chair designation
        $eventCoChair = CoChairDesignation::where('project_id', $project->id)
            ->where('user_id', $this->coChair1->id)
            ->whereNull('committee_id')
            ->first();
        $this->assertNotNull($eventCoChair);

        // 3. Check Committees created
        $this->assertCount(2, $project->committees);
        $c1 = Committee::where('project_id', $project->id)->where('name', 'Criterion 1: Innovation Culture')->first();
        $this->assertNotNull($c1);

        // 4. Check Dual Role preservation: Dr. Roland Abao is BOTH Event Co-Chair AND Committee Chair!
        $committeeChairAssignment = ProjectRoleAssignment::where('project_id', $project->id)
            ->where('committee_id', $c1->id)
            ->where('user_id', $this->coChair1->id)
            ->where('role', ProjectRoleAssignment::ROLE_PROJECT_STAFF)
            ->first();
        $this->assertNotNull($committeeChairAssignment);

        // 5. Check Committee Member assignment
        $memberAssignment = ProjectRoleAssignment::where('project_id', $project->id)
            ->where('committee_id', $c1->id)
            ->where('user_id', $this->member1->id)
            ->where('role', ProjectRoleAssignment::ROLE_PROJECT_MEMBER)
            ->first();
        $this->assertNotNull($memberAssignment);

        // 6. Check Deliverable instantiated as Activity
        $activity = Activity::where('project_id', $project->id)
            ->where('committee_id', $c1->id)
            ->where('title', 'Completion of assigned review tasks')
            ->first();
        $this->assertNotNull($activity);
        $this->assertEquals(Activity::STATUS_TODO, $activity->status);

        // The unselected deliverable should NOT have an Activity record
        $unselectedActivity = Activity::where('project_id', $project->id)
            ->where('committee_id', $c1->id)
            ->where('title', 'Review of supporting documents and evidence')
            ->first();
        $this->assertNull($unselectedActivity);
    }

    public function test_can_parse_varied_so_formats_and_attach_source_traces(): void
    {
        $service = new SpecialOrderParserService();

        // Format without literal "Overall Chair:", using Memorandum Order, Head/Lead/inline roles, comma-flipped names, and tabular rows
        $rawText = <<<TXT
Republic of the Philippines
CARAGA STATE UNIVERSITY
MEMORANDUM ORDER NO. 142, Series of 2026
SUBJECT: Constitution of the 2026 Accreditation Assessment Team
Target Date: December 12, 2026

1. Program and Documentation Committee
Head: Dr. Roland P. Abao
Assistant Chair: Engr. Jason M. Bato
Members: DELA CRUZ, Juan; Maria Santos, Ph.D.

2. Technical & Logistics Working Group
Dr. Jaymer M. Jayoma (Chairperson)
Prof. Rhea S. Subere (Co-Chair)
Mark Anthony Reyes

Evaluation Committee | Dr. Michelle V. Japitana | Angelica Flores, Paolo Torres

DUTIES AND RESPONSIBILITIES
1. Compile institutional self-survey documentation
2. Submit readiness report prior to visit
TXT;

        $parsed = $service->parseText($rawText, 'Memo_142.txt');
        $matched = $service->matchPersonnelToAccounts($parsed);

        $this->assertSame('S.O. No. 142, s. 2026', $matched['so_number']);
        $this->assertStringContainsString('Accreditation Assessment Team', $matched['event_title']);
        $this->assertSame('2026-12-12', $matched['submission_deadline']);

        // Field provenance traces exist
        $this->assertNotNull($matched['field_traces']['so_number']);
        $this->assertNotNull($matched['field_traces']['event_title']);
        $this->assertNotNull($matched['field_traces']['submission_deadline']);
        $this->assertSame(1, $matched['field_traces']['so_number']['page']);

        // Committees parsed cleanly even without Overall Chair anchor
        $this->assertCount(3, $matched['committees']);

        $c1 = $matched['committees'][0];
        $this->assertSame('Program and Documentation Committee', $c1['name']);
        $this->assertTrue($c1['chairperson']['matched']);
        $this->assertSame($this->coChair1->id, $c1['chairperson']['user_id']);
        $this->assertNotEmpty($c1['chairperson']['source_trace']['snippet']);
        $this->assertCount(1, $c1['co_chairs']);
        $this->assertCount(2, $c1['members']);
        // Verify comma-flipped name "DELA CRUZ, Juan" matches Juan Dela Cruz
        $this->assertTrue($c1['members'][0]['matched']);
        $this->assertSame($this->member1->id, $c1['members'][0]['user_id']);

        $c2 = $matched['committees'][1];
        $this->assertSame('Technical & Logistics Working Group', $c2['name']);
        $this->assertTrue($c2['chairperson']['matched']);
        $this->assertSame($this->overallChair->id, $c2['chairperson']['user_id']);
        $this->assertCount(1, $c2['co_chairs']);
        $this->assertCount(1, $c2['members']);

        $c3 = $matched['committees'][2];
        $this->assertSame('Evaluation Committee', $c3['name']);
        $this->assertSame('Dr. Michelle V. Japitana', $c3['chairperson']['name']);
        $this->assertCount(2, $c3['members']);

        // Deliverables extracted with trace
        $this->assertCount(2, $matched['suggested_deliverables']);
        $this->assertNotNull($matched['suggested_deliverables'][0]['source_trace']);
        $this->assertSame('Compile institutional self-survey documentation', $matched['suggested_deliverables'][0]['title']);

        // Overall Chair promoted automatically with warning so human review works seamlessly
        $this->assertSame($this->coChair1->id, $matched['overall_chair']['user_id']);
        $this->assertNotEmpty($matched['extraction_meta']['warnings']);
        $this->assertSame(1, $matched['extraction_meta']['page_count']);
    }

    public function test_can_upload_flatedecode_pdf_and_trace_extracted_content(): void
    {
        $pdfTextCommands = implode("\n", [
            'BT',
            '/F1 12 Tf',
            '72 720 Td',
            '(Special Order No. 310, s. 2026) Tj',
            '0 -20 Td',
            '(Subject: Quality Assurance Monitoring Task Force) Tj',
            '0 -20 Td',
            '(Deadline: November 20, 2026) Tj',
            '0 -20 Td',
            '(Overall Chair: Dr. Jaymer M. Jayoma) Tj',
            '0 -20 Td',
            '(1. Readiness Audit Committee) Tj',
            '0 -20 Td',
            '(Coordinator: Dr. Roland P. Abao) Tj',
            '0 -20 Td',
            '(Members: Juan Dela Cruz; Angelica Flores) Tj',
            'ET',
        ]);

        $compressed = gzcompress($pdfTextCommands);
        $len = strlen($compressed);
        $pdfContent = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"
            . "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"
            . "3 0 obj\n<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>\nendobj\n"
            . "4 0 obj\n<< /Length {$len} /Filter /FlateDecode >>\nstream\n{$compressed}\nendstream\nendobj\n"
            . "trailer\n<< /Root 1 0 R >>\n%%EOF";

        $file = UploadedFile::fake()->createWithContent('so_310_compressed.pdf', $pdfContent);

        $response = $this->actingAs($this->user)->post(route('projects.smart-import.parse'), [
            'file' => $file,
        ], ['Accept' => 'application/json']);

        $response->assertStatus(200);
        $response->assertJsonPath('success', true);
        $response->assertJsonPath('data.so_number', 'S.O. No. 310, s. 2026');
        $response->assertJsonPath('data.submission_deadline', '2026-11-20');
        $response->assertJsonPath('data.overall_chair.user_id', $this->overallChair->id);
        $response->assertJsonPath('data.committees.0.name', 'Readiness Audit Committee');
        $response->assertJsonPath('data.committees.0.chairperson.user_id', $this->coChair1->id);
        $response->assertJsonPath('data.committees.0.members.0.user_id', $this->member1->id);
        $response->assertJsonStructure([
            'data' => [
                'field_traces' => ['so_number', 'event_title', 'submission_deadline'],
                'extraction_meta' => ['method', 'method_label', 'page_count', 'pages'],
            ],
        ]);
    }

    public function test_can_upload_plain_text_so_and_reject_invalid_extension(): void
    {
        $txt = "Office Order No. 099, s. 2026\nSubject: Research Symposium Steering Committee\nGeneral Chair: Dr. Jaymer M. Jayoma\nProgram Committee:\nLead: Dr. Roland P. Abao\nMembers: Juan Dela Cruz\n";
        $txtFile = UploadedFile::fake()->createWithContent('office_order_099.txt', $txt);

        $okResp = $this->actingAs($this->user)->post(route('projects.smart-import.parse'), [
            'file' => $txtFile,
        ], ['Accept' => 'application/json']);

        $okResp->assertStatus(200);
        $okResp->assertJsonPath('data.so_number', 'S.O. No. 099, s. 2026');
        $okResp->assertJsonPath('data.extraction_meta.method', 'plain_text');

        $badFile = UploadedFile::fake()->create('malware.exe', 10);
        $badResp = $this->actingAs($this->user)->post(route('projects.smart-import.parse'), [
            'file' => $badFile,
        ], ['Accept' => 'application/json']);

        $badResp->assertStatus(422);
    }

    public function test_can_ocr_scanned_image_special_order_on_windows(): void
    {
        if (PHP_OS_FAMILY !== 'Windows') {
            $this->markTestSkipped('Windows WinRT OCR verification only runs on Windows.');
        }

        $tmpPng = storage_path('app/temp_test_scanned_so_' . uniqid() . '.png');
        $ps = <<<'PS1'
param([string]$OutPath)
Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap 1200, 900
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::White)
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAlias
$font = New-Object System.Drawing.Font('Arial', 20, [System.Drawing.FontStyle]::Regular)
$brush = [System.Drawing.Brushes]::Black
$lines = @(
    'SPECIAL ORDER NO. 505, s. 2026',
    'SUBJECT: Scanned Quality Assurance Committee',
    'Deadline: October 15, 2026',
    'Overall Chair: Dr. Jaymer M. Jayoma',
    '1. Documentation Committee',
    'Chairperson: Dr. Roland P. Abao',
    'Members: Juan Dela Cruz'
)
$y = 50
foreach ($line in $lines) {
    $g.DrawString($line, $font, $brush, 60, $y)
    $y += 70
}
$g.Dispose()
$bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
PS1;
        $psFile = $tmpPng . '.ps1';
        file_put_contents($psFile, $ps);

        try {
            $proc = new Process(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $psFile, '-OutPath', $tmpPng]);
            $proc->setTimeout(25);
            $proc->run();
            $this->assertTrue($proc->isSuccessful(), 'Failed to synthesize scanned PNG fixture: ' . $proc->getErrorOutput());

            $upload = new UploadedFile($tmpPng, 'scanned_so_505.png', 'image/png', null, true);
            $response = $this->actingAs($this->user)->post(route('projects.smart-import.parse'), [
                'file' => $upload,
            ], ['Accept' => 'application/json']);

            $response->assertStatus(200);
            $response->assertJsonPath('success', true);
            $response->assertJsonPath('data.extraction_meta.method', 'windows_image_ocr');
            $response->assertJsonPath('data.overall_chair.user_id', $this->overallChair->id);
            $response->assertJsonPath('data.committees.0.chairperson.user_id', $this->coChair1->id);
            $response->assertJsonPath('data.committees.0.members.0.user_id', $this->member1->id);
            $this->assertNotEmpty($response->json('data.committees.0.chairperson.source_trace.snippet'));
        } finally {
            @unlink($tmpPng);
            @unlink($psFile);
        }
    }

    public function test_handles_unicode_bullets_and_em_dashes_without_utf8_json_corruption(): void
    {
        $service = new SpecialOrderParserService();

        $rawText = <<<TXT
CARAGA STATE UNIVERSITY
Special Order No. 821, s. 2025
SUBJECT: Re-constitution of PICAB Taskforce
Overall Chair: Dr. Jaymer M. Jayoma
Committee | Chairperson(s) | Members
PEO and Student | Dr. Roland P. Abao | • Juan Dela Cruz
Outcomes | • Maria Santos
Students | Prof. Rhea S. Subere • Dr. Alexander T. Demetillo
TXT;

        $parsed = $service->parseText($rawText, 'so_821_utf8.pdf');
        $matched = $service->matchPersonnelToAccounts($parsed);

        $encoded = json_encode($matched);
        $this->assertNotFalse($encoded, 'Parsed payload must serialize cleanly without malformed UTF-8.');

        $this->assertSame('S.O. No. 821, s. 2025', $matched['so_number']);
        $this->assertCount(2, $matched['committees']);
        $this->assertSame('PEO and Student Outcomes', $matched['committees'][0]['name']);
        $this->assertSame('Juan Dela Cruz', $matched['committees'][0]['members'][0]['name']);
        $this->assertTrue($matched['committees'][0]['members'][0]['matched']);
        $this->assertSame('Students', $matched['committees'][1]['name']);
        $this->assertSame('Prof. Rhea S. Subere', $matched['committees'][1]['chairperson']['name']);
        $this->assertSame('Dr. Alexander T. Demetillo', $matched['committees'][1]['co_chairs'][0]['name']);
    }

    public function test_translates_diverse_special_order_role_titles_and_varied_formats_into_itask_system_roles(): void
    {
        $service = new SpecialOrderParserService();

        $rawText = <<<TXT
CARAGA STATE UNIVERSITY
Office Order No. 114, s. 2026
SUBJECT: Annual College Research Colloquium Working Force
Target Date: December 18, 2026
Project Director: Dr. Jaymer M. Jayoma

Working Group on Technical Infrastructure:
TWG Head: Dr. Roland P. Abao
Assistant Head: Juan Dela Cruz (Co-Lead)
Secretariat: Maria Clara Santos

Program and Logistics Cluster
Juan Dela Cruz (Focal Person)
Pedro Penduko - Documentor
TXT;

        $parsed = $service->parseText($rawText, 'oo_114_variants.txt');
        $matched = $service->matchPersonnelToAccounts($parsed);

        $this->assertSame('S.O. No. 114, s. 2026', $matched['so_number']);
        $this->assertSame('Annual College Research Colloquium Working Force', $matched['event_title']);
        $this->assertSame('2026-12-18', $matched['submission_deadline']);

        $this->assertSame('Project Director', $matched['overall_chair']['source_role_label']);
        $this->assertSame('Event Chairperson', $matched['overall_chair']['system_role']);
        $this->assertSame($this->overallChair->id, $matched['overall_chair']['user_id']);
        $this->assertNotNull($matched['overall_chair']['source_trace']);

        $this->assertGreaterThanOrEqual(2, count($matched['committees']));

        $c0 = $matched['committees'][0];
        $this->assertSame('TWG Head', $c0['chairperson']['source_role_label']);
        $this->assertSame('Committee Chairperson', $c0['chairperson']['system_role']);
        $this->assertSame('Assistant Head', $c0['co_chairs'][0]['source_role_label']);
        $this->assertSame('Committee Co-Chair', $c0['co_chairs'][0]['system_role']);
        $this->assertSame('Secretariat', $c0['members'][0]['source_role_label']);
        $this->assertSame('Committee Member', $c0['members'][0]['system_role']);

        $c1 = $matched['committees'][1];
        $this->assertSame('Focal Person', $c1['chairperson']['source_role_label']);
        $this->assertSame('Committee Chairperson', $c1['chairperson']['system_role']);
        $this->assertSame('Documentor', $c1['members'][0]['source_role_label']);
        $this->assertSame('Committee Member', $c1['members'][0]['system_role']);
        $this->assertGreaterThan(0, $matched['extraction_meta']['role_translations_count']);
    }

    public function test_parses_bordered_multi_section_report_area_tables_with_ocr_clips(): void
    {
        $service = new SpecialOrderParserService();
        $path = base_path('tests/Fixtures/so/so_anonymized_bordered_areas.txt');
        $parsed = $service->parseFile($path, basename($path), false);

        $this->assertSame('S.O. No. 842, s. 2025', $parsed['so_number']);
        $this->assertStringContainsString('BSIT', $parsed['event_title']);
        $this->assertSame('2025-10-18', $parsed['submission_deadline']);
        $this->assertCount(8, $parsed['committees']);

        $this->assertSame('Compliance Report - 1. Vision, Mission, Goals, Objectives', $parsed['committees'][0]['name']);
        $this->assertSame('Prof. Elena M. Navarro', $parsed['committees'][0]['chairperson']['name']);
        $this->assertSame('Dr. Gabriel R. Bautista', $parsed['committees'][0]['members'][0]['name']);

        $this->assertSame('Compliance Report - 6. Extension & Community Involvement', $parsed['committees'][3]['name']);
        $this->assertSame('Mr. Eduardo V. Pascual', $parsed['committees'][3]['chairperson']['name']);
        $this->assertSame('Ms. Clarissa J. Halili', $parsed['committees'][3]['members'][0]['name']);

        // Generic office placeholder retained for manual linking/review
        $this->assertSame('Compliance Report - 7. Library', $parsed['committees'][4]['name']);
        $this->assertSame('Librarian', $parsed['committees'][4]['members'][0]['name']);

        // Narrative section distinct from Compliance Report
        $this->assertSame('Narrative Report - 1. Research', $parsed['committees'][5]['name']);
        $this->assertSame('Mr. Victor T. Manalo', $parsed['committees'][5]['chairperson']['name']);
        $this->assertCount(2, $parsed['committees'][5]['members']);

        // Global deliverables union = 7 Compliance + 2 Narrative + 3 Task Force Member/s = 12
        $this->assertCount(12, $parsed['suggested_deliverables']);

        // Compliance committees get 7 Compliance + 3 shared Member deliverables = 10 complete items with targets
        $this->assertCount(10, $parsed['committees'][0]['suggested_deliverables']);
        $this->assertSame(
            '100% Percentage of survey instrument sections reviewed for clarity and alignment.',
            $parsed['committees'][0]['suggested_deliverables'][0]['title']
        );
        $this->assertSame(
            '3 Number of strengths and areas requiring improvement',
            $parsed['committees'][0]['suggested_deliverables'][6]['title']
        );

        // Narrative committees get 2 Narrative + 3 shared Member deliverables = 5 complete items with targets
        $this->assertCount(5, $parsed['committees'][5]['suggested_deliverables']);
        $this->assertSame(
            '100% Completion status of all mandatory sections within Narrative Report.',
            $parsed['committees'][5]['suggested_deliverables'][0]['title']
        );
    }

    public function test_parses_dual_column_committee_cards_and_two_column_member_lists(): void
    {
        $service = new SpecialOrderParserService();
        $path = base_path('tests/Fixtures/so/so_anonymized_dual_column_summit.txt');
        $parsed = $service->parseFile($path, basename($path), false);

        $this->assertSame('S.O. No. 612, s. 2026', $parsed['so_number']);
        $this->assertStringContainsString('Research and Innovation Summit 2026 of Caraga State University', $parsed['event_title']);
        $this->assertSame('2026-09-17', $parsed['submission_deadline']);
        $this->assertSame('Dr. Elena M. Navarro', $parsed['overall_chair']['name']);

        $this->assertCount(7, $parsed['committees']);
        $names = array_column($parsed['committees'], 'name');
        $this->assertSame([
            'Steering Committee',
            'Organizing Committee',
            'Program Secretariat Committee',
            'Registration and Certificate Committee',
            'Reception, Ushers, and Usherettes Committee',
            'Stage Decoration & Tarpaulin Committee',
            '1st Computing & Information Sciences Conference (CISCon) 2026',
        ], $names);

        // Wrapped surname initial continuation merged cleanly in Left card
        $secretariatMembers = array_column($parsed['committees'][2]['members'], 'name');
        $this->assertContains('Engr. Mateo C. Navarro', $secretariatMembers);

        // Generic group placeholder ("College Deans") retained in Organizing Committee
        $orgMembers = array_column($parsed['committees'][1]['members'], 'name');
        $this->assertContains('College Deans', $orgMembers);

        // Dual-column Stage Decoration card keeps all 3 members & clean co-chair
        $this->assertSame('Dr. Hector L. Quintero', $parsed['committees'][5]['chairperson']['name']);
        $this->assertCount(1, $parsed['committees'][5]['co_chairs']);
        $this->assertCount(3, $parsed['committees'][5]['members']);

        // 2-column member list under single conference keeps all 4 people as Members (not Co-Chairs)
        $this->assertCount(1, $parsed['committees'][6]['co_chairs']);
        $this->assertCount(4, $parsed['committees'][6]['members']);
        $this->assertCount(3, $parsed['suggested_deliverables']);
    }

    public function test_parses_single_column_with_continuation_header_spillover_and_bare_co_chair(): void
    {
        $service = new SpecialOrderParserService();
        $path = base_path('tests/Fixtures/so/so_anonymized_single_col_continuation.txt');
        $parsed = $service->parseFile($path, basename($path), false);

        $this->assertSame('S.O. No. Draft, s. 2025', $parsed['so_number']);
        $this->assertSame('2025-10-31', $parsed['submission_deadline']);
        $this->assertSame('Prof. Samuel P. Alvarez', $parsed['overall_chair']['name']);
        $this->assertCount(1, $parsed['event_co_chairs']);
        $this->assertSame('Prof. Melinda R. Vergara', $parsed['event_co_chairs'][0]['name']);

        $this->assertCount(2, $parsed['committees']);
        $this->assertSame('Secretariat and Documentation', $parsed['committees'][1]['name']);
        // Spillover members after CONTINUATION header stay attached to Secretariat and Documentation
        $this->assertCount(4, $parsed['committees'][1]['members']);
        $this->assertSame('Ms. Clarissa J. Halili', $parsed['committees'][1]['members'][3]['name']);
        $this->assertCount(2, $parsed['suggested_deliverables']);
    }

    public function test_parses_multi_program_area_tables_with_trailing_so_number_and_effectivity_date(): void
    {
        $service = new SpecialOrderParserService();
        $path = base_path('tests/Fixtures/so/so_anonymized_multi_program_offering.txt');
        $parsed = $service->parseFile($path, basename($path), false);

        $this->assertSame('S.O. No. 942, s. 2026', $parsed['so_number']);
        $this->assertSame('2026-12-31', $parsed['submission_deadline']);
        $this->assertSame('multi_program_areas', $parsed['extraction_meta']['detected_format']);
        $this->assertSame('Dr. Elena M. Navarro', $parsed['overall_chair']['name']);
        $this->assertCount(1, $parsed['event_co_chairs']);
        $this->assertSame('Assoc. Prof. Gabriel R. Bautista', $parsed['event_co_chairs'][0]['name']);

        $this->assertCount(5, $parsed['committees']);
        $this->assertSame([
            'BSDA Administration',
            'BSDA Faculty',
            'BSDA Laboratory Equipment',
            'BSGD Administration',
            'BSGD FS - Financial',
        ], array_column($parsed['committees'], 'name'));

        // BSDA Administration inherits Program Chair + Co-Chair without Event Overall Co-Chair
        $bsdaAdmin = $parsed['committees'][0];
        $this->assertSame('Ms. Camille S. Mercado', $bsdaAdmin['chairperson']['name']);
        $this->assertSame('Program Chairperson', $bsdaAdmin['chairperson']['source_role_label']);
        $this->assertSame('Committee Chairperson', $bsdaAdmin['chairperson']['system_role']);
        $this->assertSame('Dr. Samuel P. Alvarez', $bsdaAdmin['co_chairs'][0]['name']);
        $this->assertSame('Committee Co-Chair', $bsdaAdmin['co_chairs'][0]['system_role']);
        $this->assertCount(2, $bsdaAdmin['members']);
        $this->assertSame('Committee Member (Administration)', $bsdaAdmin['members'][0]['source_role_label']);

        // Overlap: Dr. Samuel P. Alvarez (Co-Chair) listed in Faculty -> kept in co_chairs, tagged "(also Area Member)"
        $bsdaFaculty = $parsed['committees'][1];
        $this->assertSame('Dr. Samuel P. Alvarez', $bsdaFaculty['co_chairs'][0]['name']);
        $this->assertSame('Co-Chair (also Area Member)', $bsdaFaculty['co_chairs'][0]['source_role_label']);
        $this->assertSame('Committee Co-Chair', $bsdaFaculty['co_chairs'][0]['system_role']);
        $this->assertSame(['Prof. Lorenzo D. Pangilinan', 'Dr. Rafael K. Ocampo'], array_column($bsdaFaculty['members'], 'name'));

        // Overlap: Ms. Camille S. Mercado (Program Chairperson) listed in Laboratory Equipment -> kept in chairperson, tagged
        $bsdaLab = $parsed['committees'][2];
        $this->assertSame('Ms. Camille S. Mercado', $bsdaLab['chairperson']['name']);
        $this->assertSame('Program Chairperson (also Area Member)', $bsdaLab['chairperson']['source_role_label']);
        $this->assertSame('Committee Chairperson', $bsdaLab['chairperson']['system_role']);
        $this->assertSame(['Mr. Eduardo V. Pascual', 'Engr. Dennis G. Salgado'], array_column($bsdaLab['members'], 'name'));

        // BSEMC / BSGD areas inherit BSGD's own Program Chair & Co-Chair (never BSDA's or Event Overall Co-Chair)
        $bsgdFin = $parsed['committees'][4];
        $this->assertSame('Mr. Paolo S. Alcantara', $bsgdFin['chairperson']['name']);
        $this->assertSame('Mr. Victor T. Manalo', $bsgdFin['co_chairs'][0]['name']);
        $this->assertSame(['Ms. Regina B. Castro', 'Ms. Clarissa J. Halili'], array_column($bsgdFin['members'], 'name'));

        $this->assertCount(4, $parsed['suggested_deliverables']);
        $this->assertSame('2 Number of preparatory documents submitted', $bsdaAdmin['suggested_deliverables'][0]['title']);
        $this->assertSame('2 Progress reports or updates submitted to the Dean', $bsdaAdmin['suggested_deliverables'][1]['title']);
        $this->assertSame('80% Percentage of scheduled meetings conducted/attended', $bsdaAdmin['suggested_deliverables'][2]['title']);
        $this->assertSame('100% Percentage of assigned tasks completed on or before deadline', $bsdaAdmin['suggested_deliverables'][3]['title']);
    }

    public function test_retains_empty_multi_program_area_with_review_warning(): void
    {
        $service = new SpecialOrderParserService();
        $rawText = <<<TXT
Special Order No. 351, s. 2026
SUBJECT: OFFERING OF BS DATA SCIENCE (BSDS)
Overall Chairperson | Dr. Elena M. Navarro
Overall Co-chairperson | Assoc. Prof. Gabriel R. Bautista
Team Members: Bachelor of Science in Data Science (BSDS)
Functions | Name
Program Chairperson | Ms. Camille S. Mercado
Co-Chair | Dr. Samuel P. Alvarez
Area and Committee Members
Area | Committee Members:
Library |
Curriculum | Prof. Lorenzo D. Pangilinan
TXT;

        $parsed = $service->parseText($rawText, 'so_351_empty_area.txt', ['disable_sample_preset' => true]);

        $this->assertSame('multi_program_areas', $parsed['extraction_meta']['detected_format']);
        $this->assertSame('Dr. Elena M. Navarro', $parsed['overall_chair']['name']);
        $this->assertCount(1, $parsed['event_co_chairs']);
        $this->assertCount(2, $parsed['committees']);
        $this->assertSame('BSDS Library', $parsed['committees'][0]['name']);
        $this->assertSame('Ms. Camille S. Mercado', $parsed['committees'][0]['chairperson']['name']);
        $this->assertSame('Dr. Samuel P. Alvarez', $parsed['committees'][0]['co_chairs'][0]['name']);
        $this->assertCount(0, $parsed['committees'][0]['members']);
        $this->assertNotEmpty(array_filter(
            $parsed['extraction_meta']['warnings'] ?? [],
            fn (string $w) => str_contains($w, 'BSDS Library')
        ));
    }

    public function test_ignores_ocr_letterhead_noise_and_sentence_fragments_across_multipage_so(): void
    {
        $service = new SpecialOrderParserService();

        $syntheticOcr = implode("\n", [
            "•---SSxß'Republic of the Philippines",
            "CARAGA STATE UNIVERSITY",
            "Ampayon, Butuan City 8600, Philippines",
            "Competence Service Uptightness",
            "SOCOTEC",
            "BAGONG PIUP'NAS",
            "OFFICE OF THE L'NVÆR.SITY PRESIDENT",
            "Special Order",
            "No. 4 3 5 s. 2025",
            "SUBJECT: ACCREDITATION TASK FORCE REVIEW",
            "",
            "1. Committee on Evaluation:",
            "Chair: Dr. Elena M. Navarro",
            "Members:",
            "areas.",
            "attached.",
            "accreditation standards.",
            "benchmark statements.",
            "Mr. Eduardo V. Pascual",
            "----SE—Ä'RepubIic of the Philippines",
            "•tsa",
            "",
            "The CCIS Accreditation Narrative Report Task Force Chairperson:",
            "1. Oversee the preparation of the Narrative Report.",
            "DESIGNATION DELIVERABLES",
            "INDICATORS TARGET",
            "1. Completion status of all mandatory sections. 100%",
        ]);

        $parsed = $service->parseText($syntheticOcr, 'scan_noise.pdf', ['disable_sample_preset' => true]);

        $this->assertSame('S.O. No. 435, s. 2025', $parsed['so_number']);
        $this->assertCount(1, $parsed['committees']);
        $this->assertSame('Committee on Evaluation', $parsed['committees'][0]['name']);
        $this->assertSame('Dr. Elena M. Navarro', $parsed['committees'][0]['chairperson']['name']);
        $this->assertSame(['Mr. Eduardo V. Pascual'], array_column($parsed['committees'][0]['members'], 'name'));
        $this->assertSame('100% Completion status of all mandatory sections.', $parsed['suggested_deliverables'][0]['title']);
    }

    public function test_parse_endpoint_does_not_fall_back_to_sample_preset_when_file_missing(): void
    {
        $response = $this->actingAs($this->user)
            ->postJson(route('projects.smart-import.parse'), []);

        $response->assertStatus(422)
            ->assertJsonPath('success', false);
    }

    public function test_ollama_few_shot_expansion_grounds_composite_program_areas_and_tags_overlaps(): void
    {
        config()->set('services.ollama.allow_in_tests', true);

        \Illuminate\Support\Facades\Http::fake([
            'http://127.0.0.1:11434/api/tags' => \Illuminate\Support\Facades\Http::response([
                'models' => [['name' => 'llama3.2:latest']],
            ], 200),
            'http://127.0.0.1:11434/api/chat' => \Illuminate\Support\Facades\Http::response([
                'message' => [
                    'content' => json_encode([
                        'so_number' => 'S.O. No. 350, s. 2025',
                        'event_title' => 'Reconstitution of Committee for BSDS and BSEMC',
                        'submission_deadline' => '',
                        'overall_chair' => ['name' => 'Dr. Jaymer M. Jayoma', 'source_role_label' => 'Overall Chairperson'],
                        'event_co_chairs' => [['name' => 'Assoc. Prof. Jesterlyn Q. Timosan', 'source_role_label' => 'Overall Co-chairperson']],
                        'committees' => [
                            [
                                'name' => 'BSDS Administration',
                                'chairperson' => ['name' => 'Ms. Angel Lorraine Morales', 'source_role_label' => 'Program Chairperson'],
                                'co_chairs' => [
                                    ['name' => 'Dr. Roland P. Abao', 'source_role_label' => 'Co-Chair'],
                                    ['name' => 'Ms. Angel Lorraine Morales', 'source_role_label' => 'Co-Chair'],
                                    ['name' => 'Assoc. Prof. Jesterlyn Q. Timosan', 'source_role_label' => 'Overall Co-chairperson'],
                                ],
                                'members' => [
                                    ['name' => 'Ms. Joanna Victoria S. Pitao', 'source_role_label' => 'Committee Member (Administration)'],
                                    ['name' => 'Ms. Angel Lorraine Morales', 'source_role_label' => 'Committee Member (Administration)'],
                                    ['name' => 'Dr. Carol Demo', 'source_role_label' => 'Committee Member (Administration)'],
                                ],
                            ],
                            [
                                'name' => 'BSDS Faculty',
                                'chairperson' => ['name' => 'Dr. Jaymer M. Jayoma', 'source_role_label' => 'Overall Chairperson'],
                                'co_chairs' => [['name' => 'Dr. Roland P. Abao', 'source_role_label' => 'Co-Chair']],
                                'members' => [],
                            ],
                            [
                                'name' => 'BSDS Laboratory Equipment',
                                'chairperson' => ['name' => 'Ms. Angel Lorraine Morales', 'source_role_label' => 'Program Chairperson'],
                                'co_chairs' => [['name' => 'Dr. Roland P. Abao', 'source_role_label' => 'Co-Chair']],
                                'members' => [],
                            ],
                            [
                                'name' => 'BSDS Invented Hallucination',
                                'chairperson' => ['name' => 'Ms. Angel Lorraine Morales', 'source_role_label' => 'Program Chairperson'],
                                'co_chairs' => [],
                                'members' => [],
                            ],
                            [
                                'name' => 'XYZ Laboratory Equipment',
                                'chairperson' => ['name' => 'Ms. Angel Lorraine Morales', 'source_role_label' => 'Program Chairperson'],
                                'co_chairs' => [],
                                'members' => [],
                            ],
                            [
                                'name' => 'IT Administration',
                                'chairperson' => ['name' => 'Ms. Angel Lorraine Morales', 'source_role_label' => 'Program Chairperson'],
                                'co_chairs' => [],
                                'members' => [],
                            ],
                        ],
                    ]),
                ],
            ], 200),
        ]);

        // Garbled headers prevent heuristic parseMultiProgramCommittees() from matching, triggering Ollama fallback
        $garbledText = implode("\n", [
            'Special Order No. 350, s. 2025',
            'Overall Chairperson Dr. Jaymer M. Jayoma',
            'Overall Co-chairperson Assoc. Prof. Jesterlyn Q. Timosan',
            'Bachelor of Science in Data Science (BSDS)',
            'Program Chairperson Ms. Angel Lorraine Morales',
            'Co-Chair Dr. Roland P. Abao',
            'Administration Ms. Joanna Victoria S. Pitao',
            'Faculty',
            'Laboratory Equipment',
            'Ms. Angel Lorraine Morales',
        ]);

        try {
            $service = new SpecialOrderParserService();
            $parsed = $service->parseText($garbledText, '350_garbled.docx', ['disable_sample_preset' => true]);
        } finally {
            config()->set('services.ollama.allow_in_tests', false);
        }

        $this->assertSame('hybrid_ollama', $parsed['extraction_meta']['parser_mode']);
        $this->assertCount(1, $parsed['event_co_chairs']);
        $this->assertSame('Assoc. Prof. Jesterlyn Q. Timosan', $parsed['event_co_chairs'][0]['name']);

        // Grounded "BSDS Administration", "BSDS Faculty", "BSDS Laboratory Equipment" kept;
        // hallucinated "BSDS Invented Hallucination", "XYZ Laboratory Equipment", and "IT Administration" rejected
        $this->assertCount(3, $parsed['committees']);
        $bsdaAdmin = $parsed['committees'][0];
        $this->assertSame('BSDS Administration', $bsdaAdmin['name']);
        $this->assertSame('Program Chairperson (also Area Member)', $bsdaAdmin['chairperson']['source_role_label']);
        $this->assertSame('Committee Chairperson', $bsdaAdmin['chairperson']['system_role']);
        $this->assertCount(1, $bsdaAdmin['co_chairs']);
        $this->assertSame('Dr. Roland P. Abao', $bsdaAdmin['co_chairs'][0]['name']);
        $this->assertSame(['Ms. Joanna Victoria S. Pitao'], array_column($bsdaAdmin['members'], 'name'));
        $this->assertNotNull($bsdaAdmin['source_trace']);

        // Overall Chairperson leak stripped from area committee chair; empty-area warning emitted
        $bsdsFaculty = $parsed['committees'][1];
        $this->assertSame('BSDS Faculty', $bsdsFaculty['name']);
        $this->assertSame('', $bsdsFaculty['chairperson']['name']);
        $this->assertSame(['Dr. Roland P. Abao'], array_column($bsdsFaculty['co_chairs'], 'name'));
        $this->assertCount(0, $bsdsFaculty['members']);
        $this->assertNotEmpty(array_filter(
            $parsed['extraction_meta']['warnings'] ?? [],
            fn (string $w) => str_contains($w, 'BSDS Faculty')
        ));

        // Multi-word composite area "BSDS Laboratory Equipment" passes prefix grounding and emits empty-area warning
        $bsdsLab = $parsed['committees'][2];
        $this->assertSame('BSDS Laboratory Equipment', $bsdsLab['name']);
        $this->assertCount(0, $bsdsLab['members']);
        $this->assertNotEmpty(array_filter(
            $parsed['extraction_meta']['warnings'] ?? [],
            fn (string $w) => str_contains($w, 'BSDS Laboratory Equipment')
        ));
    }

    public function test_multi_program_wrapped_title_unpiped_fs_area_and_zero_area_fallback(): void
    {
        $service = new SpecialOrderParserService();
        $rawText = implode("\n", [
            'Special Order No. 388, s. 2026',
            'SUBJECT: OFFERING OF COMPUTING PROGRAMS',
            'Team Members: Bachelor of Science in',
            'Entertainment and Multimedia Computing (BSEMC)',
            'Program Chairperson: Ms. Camille S. Mercado',
            'Area | Committee Members:',
            'FS - Financial Management',
            'Dr. Samuel P. Alvarez',
            'Team Members: Bachelor of Science in Information Systems',
            'Program Chairperson: Mr. Paolo S. Alcantara',
            'Co-Chair: Mr. Victor T. Manalo',
            'Team Members: Bachelor of Science in Computer Science',
            'Program Chairperson: Prof. Lorenzo D. Pangilinan',
            'Area | Committee Members:',
            'Administration | Ms. Regina B. Castro',
        ]);

        $parsed = $service->parseText($rawText, 'so_388_edge_cases.txt', ['disable_sample_preset' => true]);

        $this->assertSame('multi_program_areas', $parsed['extraction_meta']['detected_format']);
        $this->assertSame([
            'BSEMC FS - Financial Management',
            'Bachelor of Science in Information Systems',
            'Bachelor of Science in Computer Science Administration',
        ], array_column($parsed['committees'], 'name'));
        $this->assertSame(['Dr. Samuel P. Alvarez'], array_column($parsed['committees'][0]['members'], 'name'));
        $this->assertSame('Mr. Paolo S. Alcantara', $parsed['committees'][1]['chairperson']['name']);
        $this->assertSame('Mr. Victor T. Manalo', $parsed['committees'][1]['co_chairs'][0]['name']);
        $this->assertSame(['Ms. Regina B. Castro'], array_column($parsed['committees'][2]['members'], 'name'));
    }

    public function test_ollama_grounding_rejects_cross_program_and_noise_matches_and_keeps_non_exec_project_leader(): void
    {
        config()->set('services.ollama.allow_in_tests', true);

        \Illuminate\Support\Facades\Http::fake([
            'http://127.0.0.1:11434/api/tags' => \Illuminate\Support\Facades\Http::response([
                'models' => [['name' => 'llama3.2:latest']],
            ], 200),
            'http://127.0.0.1:11434/api/chat' => \Illuminate\Support\Facades\Http::response([
                'message' => [
                    'content' => json_encode([
                        'so_number' => 'S.O. No. 390, s. 2026',
                        'event_title' => 'Program Review Committees',
                        'submission_deadline' => '',
                        'overall_chair' => null,
                        'event_co_chairs' => [],
                        'committees' => [
                            [
                                'name' => 'BSDA Faculty',
                                'chairperson' => ['name' => 'Mr. Eduardo V. Pascual', 'source_role_label' => 'Project Leader'],
                                'co_chairs' => [],
                                'members' => [],
                            ],
                            [
                                // Cross-program collision: "Faculty" only appears under BSDA, not BSGD
                                'name' => 'BSGD Faculty',
                                'chairperson' => ['name' => 'Ms. Regina B. Castro', 'source_role_label' => 'Program Chairperson'],
                                'co_chairs' => [],
                                'members' => [],
                            ],
                            [
                                // Noise-only letterhead line must not ground a committee
                                'name' => 'CARAGA STATE UNIVERSITY',
                                'chairperson' => ['name' => 'Mr. Eduardo V. Pascual', 'source_role_label' => 'Chair'],
                                'co_chairs' => [],
                                'members' => [],
                            ],
                        ],
                    ]),
                ],
            ], 200),
        ]);

        // No "Area | Committee Members:" header so heuristic falls into General Committee and triggers Ollama refinement
        $text = implode("\n", [
            'Republic of the Philippines',
            'CARAGA STATE UNIVERSITY',
            'Special Order No. 390, s. 2026',
            'Team Members: Bachelor of Science in Data Analytics (BSDA)',
            'Faculty Mr. Eduardo V. Pascual',
            'Team Members: Bachelor of Science in Game Development (BSGD)',
            'Administration Ms. Regina B. Castro',
        ]);

        try {
            $service = new SpecialOrderParserService();
            $parsed = $service->parseText($text, '390_cross_program.txt', ['disable_sample_preset' => true]);
        } finally {
            config()->set('services.ollama.allow_in_tests', false);
        }

        $this->assertSame('hybrid_ollama', $parsed['extraction_meta']['parser_mode']);
        $this->assertCount(1, $parsed['committees']);
        $this->assertSame('BSDA Faculty', $parsed['committees'][0]['name']);
        // Non-executive "Project Leader" must NOT be stripped when no executive header exists
        $this->assertSame('Mr. Eduardo V. Pascual', $parsed['committees'][0]['chairperson']['name']);
        $this->assertSame('Project Leader', $parsed['committees'][0]['chairperson']['source_role_label']);
    }

    public function test_ollama_multichunk_preserves_midchunk_leadership_carryover_and_merges_split_committees(): void
    {
        config()->set('services.ollama.allow_in_tests', true);

        $chatPayloads = [];
        \Illuminate\Support\Facades\Http::fake(function (\Illuminate\Http\Client\Request $request) use (&$chatPayloads) {
            if (str_ends_with($request->url(), '/api/tags')) {
                return \Illuminate\Support\Facades\Http::response([
                    'models' => [['name' => 'llama3.2:latest']],
                ], 200);
            }

            if (str_ends_with($request->url(), '/api/chat')) {
                $body = $request->data();
                $userPrompt = (string) ($body['messages'][1]['content'] ?? '');
                $chunkIndex = count($chatPayloads);
                $chatPayloads[] = $userPrompt;

                if ($chunkIndex === 0) {
                    return \Illuminate\Support\Facades\Http::response([
                        'message' => [
                            'content' => json_encode([
                                'so_number' => 'S.O. No. 412, s. 2026',
                                'event_title' => 'Multi-Chunk Program Accreditation',
                                'submission_deadline' => '',
                                'overall_chair' => null,
                                'event_co_chairs' => [],
                                'committees' => [
                                    [
                                        'name' => 'BSDA Administration',
                                        'chairperson' => ['name' => 'Ms. Camille S. Mercado', 'source_role_label' => 'Program Chairperson'],
                                        'co_chairs' => [['name' => 'Dr. Samuel P. Alvarez', 'source_role_label' => 'Co-Chair']],
                                        'members' => [['name' => 'Prof. Lorenzo D. Pangilinan', 'source_role_label' => 'Committee Member (Administration)']],
                                    ],
                                ],
                            ]),
                        ],
                    ], 200);
                }

                return \Illuminate\Support\Facades\Http::response([
                    'message' => [
                        'content' => json_encode([
                            'so_number' => 'S.O. No. 412, s. 2026',
                            'event_title' => 'Multi-Chunk Program Accreditation',
                            'submission_deadline' => '',
                            'overall_chair' => null,
                            'event_co_chairs' => [],
                            'committees' => [
                                [
                                    'name' => 'BSDA Administration',
                                    'chairperson' => ['name' => 'Ms. Camille S. Mercado', 'source_role_label' => 'Program Chairperson'],
                                    'co_chairs' => [],
                                    'members' => [
                                        ['name' => 'Ms. Camille S. Mercado', 'source_role_label' => 'Committee Member (Administration)'],
                                        ['name' => 'Dr. Rafael K. Ocampo', 'source_role_label' => 'Committee Member (Administration)'],
                                    ],
                                ],
                                [
                                    'name' => 'BSDA Laboratory Equipment',
                                    'chairperson' => ['name' => 'Ms. Camille S. Mercado', 'source_role_label' => 'Program Chairperson'],
                                    'co_chairs' => [['name' => 'Dr. Samuel P. Alvarez', 'source_role_label' => 'Co-Chair']],
                                    'members' => [['name' => 'Mr. Eduardo V. Pascual', 'source_role_label' => 'Committee Member (Laboratory Equipment)']],
                                ],
                                [
                                    'name' => 'BSGD Administration',
                                    'chairperson' => ['name' => 'Mr. Paolo S. Alcantara', 'source_role_label' => 'Program Chairperson'],
                                    'co_chairs' => [],
                                    'members' => [['name' => 'Ms. Regina B. Castro', 'source_role_label' => 'Committee Member (Administration)']],
                                ],
                            ],
                        ]),
                    ],
                ], 200);
            }

            return \Illuminate\Support\Facades\Http::response([], 404);
        });

        // Build >2000-char garbled multi-program text so Chunk 1 starts inside BSDA before BSGD's Team Members header
        $paddingLines = array_fill(
            0,
            24,
            'Accreditation compliance documentation and supporting records preparation for BSDA review cycle.'
        );
        $longText = implode("\n", array_merge([
            'Special Order No. 412, s. 2026',
            'Team Members: Bachelor of Science in Data Analytics (BSDA)',
            'Program Chairperson Ms. Camille S. Mercado',
            'Co-Chair Dr. Samuel P. Alvarez',
            'Administration',
            'Prof. Lorenzo D. Pangilinan',
            'Dr. Rafael K. Ocampo',
        ], $paddingLines, [
            'Laboratory Equipment',
            'Mr. Eduardo V. Pascual',
            'Team Members: Bachelor of Science in Game Development (BSGD)',
            'Program Chairperson Mr. Paolo S. Alcantara',
            'Administration',
            'Ms. Regina B. Castro',
        ]));

        $this->assertGreaterThan(2000, strlen($longText));

        try {
            $service = new SpecialOrderParserService();
            $parsed = $service->parseText($longText, '412_multichunk.txt', ['disable_sample_preset' => true]);
        } finally {
            config()->set('services.ollama.allow_in_tests', false);
        }

        $this->assertSame('hybrid_ollama', $parsed['extraction_meta']['parser_mode']);
        $this->assertCount(2, $chatPayloads);
        $this->assertStringContainsString('[Continued Program Leadership Context]', $chatPayloads[1]);
        $this->assertStringContainsString('Team Members: Bachelor of Science in Data Analytics (BSDA)', $chatPayloads[1]);
        $this->assertStringContainsString('Program Chairperson Ms. Camille S. Mercado', $chatPayloads[1]);
        $this->assertStringContainsString('Team Members: Bachelor of Science in Game Development (BSGD)', $chatPayloads[1]);

        // Duplicate BSDA Administration entries across chunks are merged cleanly
        $this->assertCount(3, $parsed['committees']);
        $this->assertSame([
            'BSDA Administration',
            'BSDA Laboratory Equipment',
            'BSGD Administration',
        ], array_column($parsed['committees'], 'name'));

        $bsdaAdmin = $parsed['committees'][0];
        $this->assertSame('Program Chairperson (also Area Member)', $bsdaAdmin['chairperson']['source_role_label']);
        $this->assertSame('Committee Chairperson', $bsdaAdmin['chairperson']['system_role']);
        $this->assertSame(['Dr. Samuel P. Alvarez'], array_column($bsdaAdmin['co_chairs'], 'name'));
        $this->assertSame(['Prof. Lorenzo D. Pangilinan', 'Dr. Rafael K. Ocampo'], array_column($bsdaAdmin['members'], 'name'));
    }

    /**
     * @return array<string, array{fixture: string, expect: array<string, mixed>}>
     */
    public static function calibratedSpecialOrderFormatProvider(): array
    {
        return [
            'so_755_real_text_no_preset' => [
                'fixture' => 'so_755_ground_truth.txt',
                'expect' => [
                    'so_number' => 'S.O. No. 755, s. 2025',
                    'detected_format' => 'structured_sections',
                    'overall_chair' => 'Dr. Jaymer M. Jayoma',
                    'event_co_chairs_count' => 6,
                    'committees_count' => 8,
                    'committee_names' => [
                        'Criterion 1: Innovation Culture',
                        'Criterion 2: Staff Development Tradition',
                        'Criterion 3: Learner and Graduate Quality',
                        'Criterion 4: Culture of Research and Creativity',
                        'Criterion 5: International Outlook',
                        'Criterion 6: Service Orientation',
                        'Committee on Video Preparation',
                        'Committee on Overall Document Preparation',
                    ],
                    'member_counts' => [3, 3, 3, 3, 3, 3, 3, 3],
                    'global_deliverables' => [
                        'Completion of assigned review tasks',
                        'Review of supporting documents and evidence',
                        'Evidence alignment checks against COE standards',
                        'Completion of comprehensive review cycles',
                    ],
                ],
            ],
            'so_821_picab_two_col_deliverables' => [
                'fixture' => 'so_anonymized_821_picab.txt',
                'expect' => [
                    'so_number' => 'S.O. No. 821, s. 2025',
                    'detected_format' => 'tabular_columns',
                    'overall_chair' => 'Dr. Elena M. Navarro',
                    'event_co_chairs_count' => 0,
                    'committees_count' => 8,
                    'committee_names' => [
                        'PEO and Student Outcomes',
                        'Curriculum & Additional Curriculum Requirements',
                        'Students',
                        'Facilities',
                        'Institutional Support',
                        'Industry-Academe Linkage',
                        'Program Improvement',
                        'Over-all Preparation',
                    ],
                    'member_counts' => [6, 4, 4, 2, 4, 2, 3, 7],
                    'global_deliverables' => [
                        '100% Percentage of PICAB-related meetings and activities attended',
                        '100% Percentage of collected, collated and validated documents and evidences',
                        '1 No. of draft Self-Survey Report crafted per Program',
                        '1 No. of draft Self-Survey Report polished, finalized and submitted per Program',
                        '1 No. of PICAB Evaluation Visit attended',
                        '1 No. of Accomplishment/Progress Report Submitted per Quarter',
                        '1 No. of Reports submitted to QuAMS for recording and information',
                    ],
                ],
            ],
            'so_350_multi_program_area_expansion' => [
                'fixture' => 'so_anonymized_multi_program_offering.txt',
                'expect' => [
                    'so_number' => 'S.O. No. 942, s. 2026',
                    'detected_format' => 'multi_program_areas',
                    'overall_chair' => 'Dr. Elena M. Navarro',
                    'event_co_chairs_count' => 1,
                    'committees_count' => 5,
                    'committee_names' => [
                        'BSDA Administration',
                        'BSDA Faculty',
                        'BSDA Laboratory Equipment',
                        'BSGD Administration',
                        'BSGD FS - Financial',
                    ],
                    'member_counts' => [2, 2, 2, 2, 2],
                    'global_deliverables' => [
                        '2 Number of preparatory documents submitted',
                        '2 Progress reports or updates submitted to the Dean',
                        '80% Percentage of scheduled meetings conducted/attended',
                        '100% Percentage of assigned tasks completed on or before deadline',
                    ],
                ],
            ],
            'so_527_single_col_continuation' => [
                'fixture' => 'so_anonymized_single_col_continuation.txt',
                'expect' => [
                    'so_number' => 'S.O. No. Draft, s. 2025',
                    'detected_format' => 'tabular_columns',
                    'overall_chair' => 'Prof. Samuel P. Alvarez',
                    'event_co_chairs_count' => 1,
                    'committees_count' => 2,
                    'committee_names' => [
                        'Technical & Scientific Review',
                        'Secretariat and Documentation',
                    ],
                    'member_counts' => [2, 4],
                    'global_deliverables' => [
                        '100% Percentage of major milestones completed on schedule',
                        '100% Percentage of committee issues resolved effectively',
                    ],
                ],
            ],
            'so_435_bordered_report_areas' => [
                'fixture' => 'so_anonymized_bordered_areas.txt',
                'expect' => [
                    'so_number' => 'S.O. No. 842, s. 2025',
                    'detected_format' => 'tabular_columns',
                    'overall_chair' => 'Prof. Elena M. Navarro',
                    'event_co_chairs_count' => 0,
                    'committees_count' => 8,
                    'committee_names' => [
                        'Compliance Report - 1. Vision, Mission, Goals, Objectives',
                        'Compliance Report - 2. Faculty',
                        'Compliance Report - 3. Curriculum & Instruction',
                        'Compliance Report - 6. Extension & Community Involvement',
                        'Compliance Report - 7. Library',
                        'Narrative Report - 1. Research',
                        'Narrative Report - 2. Performance of Graduates',
                        'Narrative Report - 3. Content Quality Assurance',
                    ],
                    'member_counts' => [1, 2, 1, 1, 1, 2, 1, 3],
                    'global_deliverables_count' => 12,
                ],
            ],
            'so_521_dual_column_summit' => [
                'fixture' => 'so_anonymized_dual_column_summit.txt',
                'expect' => [
                    'so_number' => 'S.O. No. 612, s. 2026',
                    'detected_format' => 'tabular_columns',
                    'overall_chair' => 'Dr. Elena M. Navarro',
                    'event_co_chairs_count' => 1,
                    'committees_count' => 7,
                    'committee_names' => [
                        'Steering Committee',
                        'Organizing Committee',
                        'Program Secretariat Committee',
                        'Registration and Certificate Committee',
                        'Reception, Ushers, and Usherettes Committee',
                        'Stage Decoration & Tarpaulin Committee',
                        '1st Computing & Information Sciences Conference (CISCon) 2026',
                    ],
                    'member_counts' => [2, 2, 4, 2, 2, 3, 4],
                    'global_deliverables' => [
                        '100% Percentage of meetings attended',
                        '100% Percentage of plans drafted and executed',
                        '1 Number of BOR Resolutions approved',
                    ],
                ],
            ],
            'so_755_scanned_ocr_tabular' => [
                'fixture' => 'so_anonymized_755_scanned_ocr.txt',
                'expect' => [
                    'so_number' => 'S.O. No. 815, s. 2025',
                    'detected_format' => 'tabular_columns',
                    'overall_chair' => 'Dr. Elena M. Navarro',
                    'event_co_chairs_count' => 6,
                    'committees_count' => 8,
                    'committee_names' => [
                        '1. Innovation Culture',
                        '2. Staff Development Tradition',
                        '3. Learner and Graduate Quality',
                        '4. Culture of Research and Creativity',
                        '5. International Outlook',
                        '6. Service Orientation',
                        'Video Preparation',
                        'Overall Document Preparation',
                    ],
                    'co_chair_counts' => [2, 2, 2, 2, 2, 2, 2, 1],
                    'member_counts' => [6, 6, 5, 5, 4, 9, 3, 6],
                    'global_deliverables_count' => 10,
                ],
            ],
            'so_project_manager_leader_single_team' => [
                'fixture' => 'so_anonymized_project_manager_team.txt',
                'expect' => [
                    'so_number' => 'S.O. No. 964, s. 2026',
                    'detected_format' => 'project_team_constitution',
                    'overall_chair' => 'Dr. Elena M. Navarro',
                    'event_co_chairs_count' => 1,
                    'committees_count' => 1,
                    'committee_names' => [
                        'Project Team',
                    ],
                    'co_chair_counts' => [3],
                    'member_counts' => [0],
                    'global_deliverables' => [
                        '1 No. of publication in Scopus-indexed Journal',
                        '1 No. of extension-related seminar/workshop to be conducted',
                        '1 No. of paper/study to be presented in Conferences (poster/oral)',
                    ],
                ],
            ],
            'so_project_team_multitable_deliverables' => [
                'fixture' => 'so_anonymized_project_team_multitable_deliverables.txt',
                'expect' => [
                    'so_number' => 'S.O. No. 973, s. 2026',
                    'detected_format' => 'project_team_constitution',
                    'overall_chair' => 'Dr. Marco L. Navarro',
                    'event_co_chairs_count' => 0,
                    'committees_count' => 1,
                    'committee_names' => [
                        'Project Team',
                    ],
                    'co_chair_counts' => [2],
                    'member_counts' => [1],
                    'global_deliverables' => [
                        '1 No. of active partnerships, collaborations, and engagements in research, faculty development, etc.',
                        '3 Number of Plantilla faculty involved.',
                        '90% Utilization rate of allocated funds.',
                        '1 Number of Scopus-indexed journal article from an affiliated faculty member.',
                        '2 Number of student to be involved in the project.',
                        '1 Number of research outputs completed within the year.',
                        '40% Percentage of Research outputs published in internationally refereed or CHED-recognized journals within the year.',
                        '1 Number of system modules/components tested and validated.',
                        '1 Number of technical documentation/manuals prepared.',
                        '1 Number of project progress/accomplishment reports prepared and submitted.',
                        '1 Number of system demonstrations, presentations, or deployment activities conducted.',
                    ],
                ],
            ],
        ];
    }

    #[DataProvider('calibratedSpecialOrderFormatProvider')]
    public function test_regression_matrix_across_all_calibrated_so_formats(string $fixture, array $expect): void
    {
        $service = new SpecialOrderParserService();
        $path = base_path('tests/Fixtures/so/' . $fixture);
        $this->assertFileExists($path);

        $parsed = $service->parseFile($path, $fixture);

        $this->assertNotSame('canonical_so755', $parsed['extraction_meta']['parser_mode'] ?? null);
        $this->assertSame($expect['so_number'], $parsed['so_number']);
        $this->assertSame($expect['detected_format'], $parsed['extraction_meta']['detected_format'] ?? null);
        $this->assertSame($expect['overall_chair'], $parsed['overall_chair']['name'] ?? null);
        $this->assertCount($expect['event_co_chairs_count'], $parsed['event_co_chairs']);
        $this->assertCount($expect['committees_count'], $parsed['committees']);
        $this->assertSame($expect['committee_names'], array_column($parsed['committees'], 'name'));

        if (isset($expect['co_chair_counts'])) {
            $actualCoChairCounts = array_map(fn (array $c) => count($c['co_chairs'] ?? []), $parsed['committees']);
            $this->assertSame($expect['co_chair_counts'], $actualCoChairCounts);
        }

        $actualMemberCounts = array_map(fn (array $c) => count($c['members'] ?? []), $parsed['committees']);
        $this->assertSame($expect['member_counts'], $actualMemberCounts);

        if (isset($expect['global_deliverables'])) {
            $this->assertSame(
                $expect['global_deliverables'],
                array_column($parsed['suggested_deliverables'], 'title')
            );
        } elseif (isset($expect['global_deliverables_count'])) {
            $this->assertCount($expect['global_deliverables_count'], $parsed['suggested_deliverables']);
        }
    }

    public function test_scanned_so_755_ocr_layout_and_out_of_order_so_number_rescue(): void
    {
        $service = new SpecialOrderParserService();
        $path = base_path('tests/Fixtures/so/so_anonymized_755_scanned_ocr.txt');
        $parsed = $service->parseFile($path, 'so_anonymized_755_scanned_ocr.txt');

        $this->assertSame('heuristic', $parsed['extraction_meta']['parser_mode'] ?? null);
        $this->assertSame('Constitution of Center of Excellence for ITE Education Application Task Force', $parsed['event_title']);
        $this->assertSame('2025-10-31', $parsed['submission_deadline']);
        $this->assertCount(6, $parsed['event_co_chairs']);
        $this->assertCount(8, $parsed['committees']);

        foreach ($parsed['committees'] as $committee) {
            $this->assertNotEmpty($committee['chairperson']['name'] ?? null, 'Missing chair in ' . ($committee['name'] ?? 'unknown'));
        }

        $deliverableTitles = array_column($parsed['suggested_deliverables'], 'title');
        $this->assertCount(10, $deliverableTitles);
        foreach ($deliverableTitles as $title) {
            $this->assertMatchesRegularExpression('/^(?:100%|3)\s+/', $title);
            $this->assertStringNotContainsString('PIU', $title);
            $this->assertStringNotContainsString('OFFICE OF THE', $title);
        }

        // Generic out-of-order Acrobat bottom-of-page SO block (non-755 number)
        $outOfOrderRaw = implode("\n", [
            'Republic of the Philippines',
            'Subject: ANNUAL CURRICULUM SUMMIT TASK FORCE',
            'Committee on Logistics',
            'Chairperson: Dr. Elena M. Navarro',
            'Members: Mr. Victor T. Manalo',
            'Special Order',
            'No.',
            '_,',
            's.',
            '2026',
            '942',
        ]);
        $outOfOrderParsed = $service->parseText($outOfOrderRaw, 'generic_out_of_order_so.txt');
        $this->assertSame('S.O. No. 942, s. 2026', $outOfOrderParsed['so_number']);

        // Generic mixed alphanumeric OCR digit ambiguity rescued via clean embedded PDF text hint (non-755 number)
        $ocrAmbiguousRaw = implode("\n", [
            'Special Order',
            'No.9S, s. 2026',
            'Subject: RESEARCH SYMPOSIUM PLANNING COMMITTEE',
            'Steering Committee',
            'Chairperson: Dr. Elena M. Navarro',
        ]);
        $hintParsed = $service->parseText($ocrAmbiguousRaw, 'generic_ocr_hint.txt', [
            'embedded_text_hint' => "Special Order\nNo.\n_,\ns.\n2026\n955",
        ]);
        $this->assertSame('S.O. No. 955, s. 2026', $hintParsed['so_number']);
    }

    public function test_generalizable_fixes_handle_ocr_comma_typo_unpiped_areas_left_duty_numbers_and_no_755_bypass(): void
    {
        $regien = User::factory()->create([
            'name' => 'Regien B. Nakazato',
            'email' => 'regien.nakazato@carsu.edu.ph',
            'email_verified_at' => now(),
        ]);
        $henson = User::factory()->create([
            'name' => 'Henson Dejarme',
            'email' => 'henson.dejarme@carsu.edu.ph',
            'email_verified_at' => now(),
        ]);

        $service = new SpecialOrderParserService();

        // 1. S.O. 755 text uploaded via parseFile/parseText does NOT hit canonical_so755 preset shortcut
        $path755 = base_path('tests/Fixtures/so/so_755_ground_truth.txt');
        $real755 = $service->parseFile($path755, 'so_755_ground_truth.txt');
        $this->assertSame('heuristic', $real755['extraction_meta']['parser_mode']);

        // 2. OCR comma-after-initial ("Prof. Regien B, Nakazato"), missing honorific period ("Prof Henson Dejarme"),
        //    dynamic uppercase acronym ("BSED"), and bare left-column duty number ("6. | event") must parse cleanly
        $raw = implode("\n", [
            'Special Order No. 701, s. 2026',
            'SUBJECT: OFFERING OF BSED SCIENCE AND TECHNICAL REVIEW',
            'Conference Committee:',
            'Chair | Prof. Regien B, Nakazato',
            'Members | Prof Henson Dejarme',
            'As CONFERENCE COMMITTEE, they shall discharge | COMMITTEE DELIVERABLES',
            '1. Coordinate logistics | INDICATORS | TARGET',
            '5. Assist in on-site logistics and | 1. Percentage of equipment tested | 100%',
            '6. | event',
        ]);
        $parsed = $service->matchPersonnelToAccounts($service->parseText($raw, 'so_701_edge.txt'));
        $this->assertStringContainsString('BSED', $parsed['event_title']);
        $this->assertSame($regien->id, $parsed['committees'][0]['chairperson']['user_id']);
        $this->assertSame($henson->id, $parsed['committees'][0]['members'][0]['user_id']);
        $this->assertCount(1, $parsed['suggested_deliverables']);
        $this->assertSame('100% Percentage of equipment tested event', $parsed['suggested_deliverables'][0]['title']);

        // 3. Multi-program unpiped area outside hardcoded BSDS/BSEMC list ("Research" / "Extension") opens dedicated area
        $multiRaw = implode("\n", [
            'Special Order No. 702, s. 2026',
            'Team Members: Bachelor of Secondary Education (BSED)',
            'Program Chairperson: Dr. Elena M. Navarro',
            'Area | Committee Members:',
            'Research',
            'Dr. Samuel P. Alvarez',
            'Extension',
            'Ms. Camille S. Mercado',
        ]);
        $multiParsed = $service->parseText($multiRaw, 'so_702_areas.txt');
        $this->assertSame(['BSED Research', 'BSED Extension'], array_column($multiParsed['committees'], 'name'));
    }

    public function test_oic_prose_designation_does_not_leak_hardcoded_deliverables_or_leave_subject(): void
    {
        $service = new SpecialOrderParserService();

        $oicWithLeave = implode("\n", [
            'Republic of the Philippines',
            'CARAGA STATE UNIVERSITY',
            'OFFICE OF THE UNIVERSITY PRESIDENT',
            'Special Order',
            'No. 611, s. 2026',
            'Subject: | DESIGNATION OF OFFICER-IN-CHARGE (OIC) FOR THE ULTRA-LOW POWER LDO PROJECT',
            'In view of the upcoming maternity leave of Engr. Re-Ann Cristine O. Calimpusan, Project Leader of the DOST-funded project titled "Ultra-Low Power LDO Applications", from September 16, 2026, to December 29, 2026, Engr. Alfred Dennis',
            'Balamad, Project Staff, is hereby designated as the Officer-in-Charge of the project to ensure unhampered operations.',
            'As OIC, he shall assume and discharge overall project management, deliverable reviews, reporting, and financial oversight functions.',
            'This order takes effect on September 16, 2026, and shall remain in force until the return of Engr. Calimpusan on December 30, 2026.',
        ]);

        $parsed = $service->matchPersonnelToAccounts($service->parseText($oicWithLeave, 'so_611_oic.pdf'));

        $this->assertSame('S.O. No. 611, s. 2026', $parsed['so_number']);
        $this->assertSame('Engr. Alfred Dennis Balamad', $parsed['overall_chair']['name']);
        $this->assertEmpty($parsed['suggested_deliverables'], 'Documents without a deliverables/indicators table must never inject hardcoded S.O. 755 COE deliverables.');
        $this->assertCount(1, $parsed['committees']);
        $this->assertSame('Engr. Alfred Dennis Balamad', $parsed['committees'][0]['chairperson']['name']);
        $this->assertEmpty($parsed['committees'][0]['suggested_tasks']);

        $oicPresident = implode("\n", [
            'Republic of the Philippines',
            'CARAGA STATE UNIVERSITY',
            'July 27, 2026',
            'Special Order',
            'No. 608, s. 2026',
            'Subject | DESIGNATION OF VICE PRESIDENT FOR ACADEMIC AFFAIRS AS OFFICER-IN-CHARGE TO THE OFFICE OF THE UNIVERSITY PRESIDENT',
            'In view of the official travel of the undersigned on July 28-29, 2026 at Ozamiz City, DR. VICENTE A. PITOGO is hereby designated as Officer-In-Charge of the Office of the University President effective July 28, 2026.',
            'In the absence of Dr. Pitogo, DR. MICHELLE V. JAPITANA shall be the Alternate OIC and shall carry out the same duties.',
        ]);

        $parsedPres = $service->parseText($oicPresident, 'so_608_oic.pdf');
        $this->assertSame('S.O. No. 608, s. 2026', $parsedPres['so_number']);
        $this->assertStringContainsString('Vice President for Academic Affairs as Officer-in-charge', $parsedPres['event_title']);
        $this->assertSame('DR. VICENTE A. PITOGO', $parsedPres['overall_chair']['name']);
        $this->assertCount(1, $parsedPres['committees']);
        $this->assertSame('DR. VICENTE A. PITOGO', $parsedPres['committees'][0]['chairperson']['name']);
        $this->assertCount(1, $parsedPres['committees'][0]['co_chairs']);
        $this->assertSame('DR. MICHELLE V. JAPITANA', $parsedPres['committees'][0]['co_chairs'][0]['name']);
        $this->assertEmpty($parsedPres['committees'][0]['members']);
        $this->assertEmpty($parsedPres['suggested_deliverables']);
    }

    public function test_parses_research_project_team_constitution_with_staff_levels_and_support_staff(): void
    {
        $service = new SpecialOrderParserService();

        $raw = implode("\n", [
            'Republic of the Philippines',
            'CARAGA STATE UNIVERSITY',
            'Special Order',
            'No 635 .______, s. 2026',
            'Subject: Constitution of the team for the Project Titled "Student Tracking, Advising, and Reporting System (STARS)"',
            'Pursuant to the commencement of the newly approved research project titled "STARS", of Caraga State University for CY 2026, is hereby constituted as follows:',
            'Project Leader | Dr. Riah E. Encarnacion',
            'Project Staff L3 | Dr. Gleen A. Dalaorao',
            '| Mr. Edsel Matt O. Morales',
            'Project Members | Cristopher C. Abalorio, DIT',
            '| Mary Pilar J. Barber',
            'Project Support Staff | Dr. Jeffrey T. Dellosa',
            'As Project Leader, he shall discharge the following | COMMITTEE DELIVERABLES',
            'functions: | INDICATORS | TARGET',
            '1. Provide strategic direction | 1. No. of active partnerships | 1',
            '2. Lead technical reports | 2. Utilization rate of allocated funds | 90%',
            'This order shall take effect immediately from January 1, 2026 until December 31, 2026.',
        ]);

        $parsed = $service->matchPersonnelToAccounts($service->parseText($raw, 'so_635_research.pdf'));

        $this->assertSame('S.O. No. 635, s. 2026', $parsed['so_number']);
        $this->assertSame('2026-12-31', $parsed['submission_deadline']);
        $this->assertSame('Dr. Riah E. Encarnacion', $parsed['overall_chair']['name']);
        $this->assertCount(1, $parsed['committees']);

        $team = $parsed['committees'][0];
        $this->assertSame('Project Team', $team['name']);
        $this->assertSame('Dr. Riah E. Encarnacion', $team['chairperson']['name']);
        $this->assertSame(['Dr. Gleen A. Dalaorao', 'Mr. Edsel Matt O. Morales'], array_column($team['co_chairs'], 'name'));
        $this->assertSame('Project Staff L3', $team['co_chairs'][0]['source_role_label']);
        $this->assertSame([
            'Cristopher C. Abalorio, DIT',
            'Mary Pilar J. Barber',
            'Dr. Jeffrey T. Dellosa',
        ], array_column($team['members'], 'name'));
        $this->assertSame('Project Support Staff', $team['members'][2]['source_role_label']);
        $this->assertCount(2, $parsed['suggested_deliverables']);
        $this->assertNotEmpty($team['suggested_tasks']);
    }

    public function test_parses_individual_designation_with_bulleted_subject_and_ocr_deliverable_table(): void
    {
        $service = new SpecialOrderParserService();

        $raw = implode("\n", [
            'Republic of the Philippines',
            'CARAGA STATE UNIVERSITY',
            'Special Order',
            'No ._______, s. 2026 716',
            '•subject: DESIGNATION OF PROF. MARIA BESA JOY M. ORTUYO AS DEPARTMENT HEAD OF BACHELOR OF SCIENCE IN INFORMATION SYSTEM',
            'Subject to the confirmation of the Board of Regents, Prof. Maria Besa Joy M. Ortuyo, Associate Professor V, is hereby designated as Department Chairperson of Bachelor of Science in Information System, Caraga State University Main Campus in addition to her regular duties.',
            'As Department Chair, she shall discharge the | DESIGNATION DELIVERABLES',
            'following functions: | INDICATORS | TARGET',
            '1. Assist the Dean and Associate Dean | 1. No. of conducted Review of Existing Academic Programs | 1',
            '2. Prepare schedule of courses | 2. Percentage of OBE-aligned syllabi submitted | 100%',
            'This order shall take effect from August 16, 2026, until December 31, 2026.',
        ]);

        $parsed = $service->parseText($raw, 'so_716_individual.pdf');

        $this->assertSame('S.O. No. 716, s. 2026', $parsed['so_number']);
        $this->assertStringStartsWith('Designation of Prof. Maria Besa Joy M. Ortuyo', $parsed['event_title']);
        $this->assertStringNotContainsString('Subject to the confirmation', $parsed['event_title']);
        $this->assertSame('Prof. Maria Besa Joy M. Ortuyo', $parsed['overall_chair']['name']);
        $this->assertCount(1, $parsed['committees']);
        $this->assertSame('Prof. Maria Besa Joy M. Ortuyo', $parsed['committees'][0]['chairperson']['name']);
        $this->assertEmpty($parsed['committees'][0]['members']);
        $this->assertCount(2, $parsed['suggested_deliverables']);
    }

    public function test_parses_unit_college_and_lab_designation_tables_without_person_name_false_positives(): void
    {
        $service = new SpecialOrderParserService();

        // Format 4a: Lab Name | In-Charge Name (including 2-word lab names like "Computer Laboratories", "MSIT Laboratory")
        $labsRaw = implode("\n", [
            'Special Order',
            'No. 159, s. 2025',
            'Subject: | DESIGNATION OF LABORATORY IN-CHARGE OF THE COLLEGE OF COMPUTING AND INFORMATION SCIENCES',
            'Subject to the confirmation of the Board of Regents, the following faculty members are designated as Laboratory In-Charge:',
            'Artificial Intelligence and Robotics Laboratory | ENGR. RUDOLPH JOSHUA U. CANDARE',
            'Computer Laboratories | ENGR. RONNEL CACHO',
            'Data and Server Unit | MR. GIOVANNI ESMA',
            'MSIT Laboratory | ENGR. JAMES EARL CUBILLAS',
            'As In-Charge of the Artificial Intelligence Laboratory, he/she shall discharge the following functions: | DESIGNATION DELIVERABLES',
            '1. Enforce laboratory policies | 1. Percentage of quarterly reports submitted | 100%',
        ]);

        $labsParsed = $service->parseText($labsRaw, 'so_159_labs.pdf');
        $this->assertSame('S.O. No. 159, s. 2025', $labsParsed['so_number']);
        $this->assertSame('Designation of Laboratory In-charge of the College of Computing and Information Sciences', $labsParsed['event_title']);
        $this->assertSame([
            'Artificial Intelligence and Robotics Laboratory',
            'Computer Laboratories',
            'Data and Server Unit',
            'MSIT Laboratory',
        ], array_column($labsParsed['committees'], 'name'));
        $this->assertSame('ENGR. RONNEL CACHO', $labsParsed['committees'][1]['chairperson']['name']);
        $this->assertSame('ENGR. JAMES EARL CUBILLAS', $labsParsed['committees'][3]['chairperson']['name']);

        // Format 4b: Person | College Name (and OCR dot-separated S.O. number "5.1.9-")
        $extRaw = implode("\n", [
            'Special Order',
            'No. 5.1.9-, s. 2026',
            'Subject: | RECONSTITUTION OF COLLEGE EXTENSION COORDINATOR DESIGNATIONS',
            'Subject to the confirmation of the Board of Regents, the following faculty members are designated as College Extension Coordinators:',
            'Mr. Zynur Cris P. Toraja | College of Agriculture and Agri-Industries',
            'Dr. Rolly N. Apdo | College of Education',
            'Engr. Jun Love Gesta | College of Engineering and Geo-Sciences',
            'As Extension Coordinator, they shall discharge the following functions: | COMMITTEE DELIVERABLES',
            '1. Empower faculty | 1. No. of active partnerships | 1',
        ]);

        $extParsed = $service->parseText($extRaw, 'so_519_coordinators.pdf');
        $this->assertSame('S.O. No. 519, s. 2026', $extParsed['so_number']);
        $this->assertSame([
            'College of Agriculture and Agri-Industries',
            'College of Education',
            'College of Engineering and Geo-Sciences',
        ], array_column($extParsed['committees'], 'name'));
        $this->assertSame('Mr. Zynur Cris P. Toraja', $extParsed['committees'][0]['chairperson']['name']);
        $this->assertSame('Dr. Rolly N. Apdo', $extParsed['committees'][1]['chairperson']['name']);
        $this->assertSame('Engr. Jun Love Gesta', $extParsed['committees'][2]['chairperson']['name']);

        // Format 4c: 3-column College | Department | Head table across campuses
        $deptRaw = implode("\n", [
            'Special Order',
            'No. 62, s. 2026',
            'SUBJECT: | DESIGNATION OF DEPARTMENT HEADS IN THE DIFFERENT COLLEGES',
            'By virtue of the approved Administrative Designation of Caraga State University for CY 2026, the following faculty members are designated as Department Heads:',
            'CSU Main Campus',
            'College of Computing and | Computer Science | Dr. Roland P. Abao',
            'Information Systems | Information Technology | Ms. Jenelyn R. Asis',
            'College of Education | Elementary Education | Dr. Trixie E. Cubillas',
            'Physical Education | Dr. Charito C. Rodriguez',
            'As Department Chair, they shall discharge the following functions: | DESIGNATION DELIVERABLES',
            '1. Assist the Dean | 1. No. of conducted Review | 1',
        ]);

        $deptParsed = $service->parseText($deptRaw, 'so_62_depts.pdf');
        $this->assertSame('S.O. No. 62, s. 2026', $deptParsed['so_number']);
        $this->assertNotSame('CSU Main Campus', $deptParsed['overall_chair']['name']);
        $this->assertSame([
            'Computer Science',
            'Information Technology',
            'Elementary Education',
            'Physical Education',
        ], array_column($deptParsed['committees'], 'name'));
        $this->assertSame('Dr. Roland P. Abao', $deptParsed['committees'][0]['chairperson']['name']);
        $this->assertSame('Ms. Jenelyn R. Asis', $deptParsed['committees'][1]['chairperson']['name']);
        $this->assertSame('Dr. Charito C. Rodriguez', $deptParsed['committees'][3]['chairperson']['name']);
    }

    public function test_ollama_uses_services_config_and_extracts_general_so_deliverables_and_description(): void
    {
        config()->set('services.ollama.allow_in_tests', true);
        config()->set('services.ollama.host', 'http://127.0.0.1:11434');
        config()->set('services.ollama.model', 'llama3.2:latest');

        \Illuminate\Support\Facades\Http::fake([
            'http://127.0.0.1:11434/api/tags' => \Illuminate\Support\Facades\Http::response([
                'models' => [['name' => 'llama3.2:latest']],
            ], 200),
            'http://127.0.0.1:11434/api/chat' => \Illuminate\Support\Facades\Http::response([
                'message' => [
                    'content' => json_encode([
                        'so_number' => 'S.O. No. 640, s. 2026',
                        'event_title' => 'AI Infrastructure Task Force',
                        'event_description' => 'Establishes the cross-college AI infrastructure working group.',
                        'submission_deadline' => '2026-12-15',
                        'overall_chair' => ['name' => 'Dr. Jaymer M. Jayoma', 'source_role_label' => 'Project Director'],
                        'event_co_chairs' => [],
                        'committees' => [
                            [
                                'name' => 'Infrastructure Steering',
                                'chairperson' => ['name' => 'Dr. Roland P. Abao', 'source_role_label' => 'Cluster Head'],
                                'co_chairs' => [],
                                'members' => [['name' => 'Juan Dela Cruz', 'source_role_label' => 'Technical Staff']],
                            ],
                        ],
                        'deliverables' => [
                            ['title' => 'Deploy cluster monitoring dashboard', 'description' => 'Operational telemetry deliverable'],
                        ],
                    ]),
                ],
            ], 200),
        ]);

        // Unconventional delimiter layout so heuristics yield no structured committee and trigger Ollama
        $raw = implode("\n", [
            'Special Order No. 640, s. 2026',
            'Subject: AI Infrastructure Task Force',
            'Dr. Jaymer M. Jayoma serves as Project Director overseeing Infrastructure Steering led by Dr. Roland P. Abao with Juan Dela Cruz as Technical Staff to deploy cluster monitoring dashboard by December 15, 2026.',
        ]);

        try {
            $service = new SpecialOrderParserService();
            $parsed = $service->parseText($raw, 'so_640_custom.txt');
        } finally {
            config()->set('services.ollama.allow_in_tests', false);
        }

        $this->assertSame('hybrid_ollama', $parsed['extraction_meta']['parser_mode']);
        $this->assertSame('Establishes the cross-college AI infrastructure working group.', $parsed['event_description']);
        $this->assertSame('2026-12-15', $parsed['submission_deadline']);
        $this->assertSame('Infrastructure Steering', $parsed['committees'][0]['name']);
        $this->assertSame('Deploy cluster monitoring dashboard', $parsed['suggested_deliverables'][0]['title']);
    }

    public function test_single_team_project_constitution_role_mapping_designation_deliverables_and_functional_guard(): void
    {
        $service = new SpecialOrderParserService();

        // 1. Project Manager + Project Leader + Staff L2/L3 + Project Support Staff + DESIGNATION DELIVERABLES
        $rawMgr = $service->parseFile(
            base_path('tests/Fixtures/so/so_anonymized_project_manager_team.txt'),
            'so_anonymized_project_manager_team.txt'
        );
        $matchedMgr = $service->matchPersonnelToAccounts($rawMgr);

        $this->assertSame('Dr. Elena M. Navarro', $matchedMgr['overall_chair']['name']);
        $this->assertSame('Event Chairperson', $matchedMgr['overall_chair']['system_role']);
        $this->assertCount(1, $matchedMgr['event_co_chairs']);
        $this->assertSame('Samuel P. Alvarez, MSc.', $matchedMgr['event_co_chairs'][0]['name']);
        $this->assertSame('Event Co-Chair', $matchedMgr['event_co_chairs'][0]['system_role']);

        $projectTeam = $matchedMgr['committees'][0];
        $this->assertSame('Project Team', $projectTeam['name']);
        $this->assertSame('Samuel P. Alvarez, MSc.', $projectTeam['chairperson']['name']);
        $this->assertSame('Committee Chairperson', $projectTeam['chairperson']['system_role']);
        $this->assertSame(
            ['Eduardo V. Pascual', 'Regina B. Castro', 'Paolo D. Villanueva'],
            array_column($projectTeam['co_chairs'], 'name')
        );
        $this->assertSame(['Committee Co-Chair', 'Committee Co-Chair', 'Committee Co-Chair'], array_column($projectTeam['co_chairs'], 'system_role'));
        $this->assertNotContains('Samuel P. Alvarez, MSc.', array_column($projectTeam['co_chairs'], 'name'));
        $this->assertSame(
            array_column($matchedMgr['suggested_deliverables'], 'title'),
            array_column($projectTeam['suggested_deliverables'], 'title')
        );

        // 2. Multi-table DELIVERABLES (COMMITTEE + Project Staffs DELIVERABLES) must ALL attach to Project Team
        $multiDeliv = $service->parseFile(
            base_path('tests/Fixtures/so/so_anonymized_project_team_multitable_deliverables.txt'),
            'so_anonymized_project_team_multitable_deliverables.txt'
        );
        $this->assertCount(11, $multiDeliv['committees'][0]['suggested_deliverables']);
        $this->assertSame('Ms. Irene Y. Alcantara', $multiDeliv['committees'][0]['members'][0]['name']);

        // 3. Single-team Project Leader + Project Staff L3 + Project Support Staff + DESIGNATION DELIVERABLES
        $raw612Style = implode("\n", [
            'Special Order No. 912, s. 2026',
            'Subject: CONSTITUTION OF THE PROJECT MEMBERS FOR CHEMICAL MANAGEMENT SYSTEM',
            'Project Leader : Dr. Elena M. Navarro',
            'Project Staff L3 : Prof. Samuel P. Alvarez',
            '| Mr. Eduardo V. Pascual',
            'Project Members : Ms. Regina B. Castro',
            'Project Support Staff : Mr. Paolo D. Villanueva',
            'As Project Leader, she shall discharge | DESIGNATION DELIVERABLES',
            'following functions: | INDICATORS | TARGET',
            '1. Strategic Leadership | 1. No. of publication in Scopus-indexed Journal | 1',
            '2. Project Planning | 2. No. of research outputs utilized | 1',
            'This order shall take effect immediately from April 16, 2026 until April 16, 2027.',
        ]);
        $parsed612 = $service->matchPersonnelToAccounts($service->parseText($raw612Style, 'so_912_project.pdf'));
        $this->assertSame('Dr. Elena M. Navarro', $parsed612['overall_chair']['name']);
        $this->assertEmpty($parsed612['event_co_chairs']);
        $this->assertSame('Project Team', $parsed612['committees'][0]['name']);
        $this->assertSame('Dr. Elena M. Navarro', $parsed612['committees'][0]['chairperson']['name']);
        $this->assertSame(['Prof. Samuel P. Alvarez', 'Mr. Eduardo V. Pascual'], array_column($parsed612['committees'][0]['co_chairs'], 'name'));
        $this->assertSame(['Ms. Regina B. Castro', 'Mr. Paolo D. Villanueva'], array_column($parsed612['committees'][0]['members'], 'name'));
        $this->assertSame('2027-04-16', $parsed612['submission_deadline']);
        $this->assertCount(2, $parsed612['committees'][0]['suggested_deliverables']);

        // 4. Functional committees guard: Project Leader + multiple distinct functional committees must NOT collapse to Project Team
        $mixedFunctionalRaw = implode("\n", [
            'Special Order No. 995, s. 2026',
            'SUBJECT: UNIVERSITY SUMMIT WORKING COMMITTEES',
            'Project Leader: Dr. Elena M. Navarro',
            'Steering Committee',
            'Chair: Prof. Samuel P. Alvarez',
            'Members: Ms. Regina B. Castro',
            'Finance Committee',
            'Chair: Mr. Eduardo V. Pascual',
            'Members: Mr. Paolo D. Villanueva',
        ]);
        $mixedParsed = $service->parseText($mixedFunctionalRaw, 'so_995_functional.txt');
        $this->assertCount(2, $mixedParsed['committees']);
        $this->assertSame(['Steering Committee', 'Finance Committee'], array_column($mixedParsed['committees'], 'name'));
    }
}


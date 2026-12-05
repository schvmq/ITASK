<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Services\SpecialOrder\SpecialOrderParserService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TechnicalTestingAndBenchmarkTest extends TestCase
{
    use RefreshDatabase;

    protected User $leader;
    protected User $member;
    protected Project $project;
    protected Committee $committee;
    protected Activity $activity;
    protected Task $task;

    protected function setUp(): void
    {
        parent::setUp();

        $this->leader = User::factory()->create([
            'name' => 'Dr. Jaymer M. Jayoma',
            'email' => 'jaymer.jayoma@carsu.edu.ph',
            'email_verified_at' => now(),
        ]);

        $this->member = User::factory()->create([
            'name' => 'Engr. Jeffrey T. Dellosa',
            'email' => 'jeffrey.dellosa@carsu.edu.ph',
            'email_verified_at' => now(),
        ]);

        $this->project = Project::create([
            'title' => 'Center of Excellence Application Task Force',
            'description' => 'Preparation for CHED COE Evaluation 2026',
            'status' => 'Active',
            'created_by' => $this->leader->id,
            'start_date' => now()->toDateString(),
            'end_date' => now()->addMonths(6)->toDateString(),
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'user_id' => $this->leader->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_LEADER,
            'committee_id' => null,
        ]);

        $this->committee = Committee::create([
            'project_id' => $this->project->id,
            'name' => 'Instructional Quality Committee',
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'user_id' => $this->member->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
            'committee_id' => $this->committee->id,
        ]);

        $this->activity = Activity::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committee->id,
            'title' => 'Curriculum Audit and Syllabus Compilation',
            'description' => 'Compile syllabus alignment matrices',
            'status' => 'In Progress',
            'created_by' => $this->leader->id,
            'start_date' => now()->toDateString(),
            'end_date' => now()->addWeeks(3)->toDateString(),
        ]);

        $this->task = Task::create([
            'activity_id' => $this->activity->id,
            'title' => 'Submit OBED syllabus templates',
            'description' => 'Collect and verify CS and IT syllabi',
            'status' => 'In Progress',
            'assigned_to' => $this->member->id,
            'requires_review' => true,
            'due_date' => now()->addWeeks(1)->toDateString(),
        ]);
    }

    /**
     * Section 3.7.3: Special Order Field-Level Extraction Accuracy Testing.
     * Evaluates extraction accuracy against the reference S.O. ground-truth.
     */
    /**
     * Section 3.7.3 Table 5: Multi-Format Special Order Extraction Accuracy Evaluation.
     * Evaluates genuine parser extraction (with sample preset shortcut bypassed) across TXT, DOCX,
     * Digital PDF, PNG (WinRT OCR), and Scanned Image-only PDF (WinRT OCR) against S.O. 755 ground truth.
     */
    public function test_special_order_field_level_extraction_accuracy(): void
    {
        $parser = new SpecialOrderParserService();

        $groundTruth = [
            'event_title' => 'Center of Excellence for ITE Education Application Task Force',
            'so_number' => 'S.O. No. 755, s. 2025',
            'committees' => 8,
            'overall_chair' => 1,
            'event_co_chairs' => 6,
            'committee_chairs' => 8,
            'stated_deliverables' => 4,
        ];

        $fixtureBase = base_path('tests/Fixtures/so');
        $formats = [
            'TXT (Plain Text)' => $fixtureBase . DIRECTORY_SEPARATOR . 'so_755_ground_truth.txt',
            'DOCX (OpenXML)' => $fixtureBase . DIRECTORY_SEPARATOR . 'so_755_ground_truth.docx',
            'Digital PDF (Stream)' => $fixtureBase . DIRECTORY_SEPARATOR . 'so_755_ground_truth_digital.pdf',
            'PNG Image (WinRT OCR)' => $fixtureBase . DIRECTORY_SEPARATOR . 'so_755_ground_truth.png',
            'Scanned PDF (WinRT OCR)' => $fixtureBase . DIRECTORY_SEPARATOR . 'so_755_ground_truth_scanned.pdf',
        ];

        $aggregateCategories = [
            'Event Title' => ['expected' => 0, 'correct' => 0, 'incorrect' => 0, 'missed' => 0, 'extra' => 0],
            'Special Order Number' => ['expected' => 0, 'correct' => 0, 'incorrect' => 0, 'missed' => 0, 'extra' => 0],
            'Committees' => ['expected' => 0, 'correct' => 0, 'incorrect' => 0, 'missed' => 0, 'extra' => 0],
            'Overall Chair Designation' => ['expected' => 0, 'correct' => 0, 'incorrect' => 0, 'missed' => 0, 'extra' => 0],
            'Event Co-Chairs' => ['expected' => 0, 'correct' => 0, 'incorrect' => 0, 'missed' => 0, 'extra' => 0],
            'Committee Chairs' => ['expected' => 0, 'correct' => 0, 'incorrect' => 0, 'missed' => 0, 'extra' => 0],
            'Stated Deliverables' => ['expected' => 0, 'correct' => 0, 'incorrect' => 0, 'missed' => 0, 'extra' => 0],
        ];

        echo "\n\n=== MULTI-FORMAT SPECIAL ORDER EXTRACTION ACCURACY (REAL PARSER, PRESET DISABLED) ===\n";
        printf("%-24s | %-20s | %9s | %8s | %7s | %8s\n", "Format", "Extraction Method", "Time (ms)", "Expected", "Correct", "Accuracy");
        echo str_repeat("-", 92) . "\n";

        foreach ($formats as $formatLabel => $path) {
            $this->assertFileExists($path, "Missing S.O. validation fixture: {$path}");

            $t0 = microtime(true);
            $extracted = $parser->parseFile($path, basename($path), false);
            $elapsedMs = (microtime(true) - $t0) * 1000;

            $this->assertNotEquals(
                'canonical_so755',
                $extracted['extraction_meta']['parser_mode'] ?? null,
                "Format {$formatLabel} unexpectedly hit sample shortcut."
            );

            $chairCount = collect($extracted['committees'] ?? [])
                ->filter(fn ($c) => ! empty($c['chairperson']['raw_name']) || ! empty($c['chairperson']['name']))
                ->count();

            $perFormat = [
                'Event Title' => [
                    'expected' => 1,
                    'correct' => strcasecmp((string) ($extracted['event_title'] ?? ''), $groundTruth['event_title']) === 0 ? 1 : 0,
                    'incorrect' => (! empty($extracted['event_title']) && strcasecmp((string) $extracted['event_title'], $groundTruth['event_title']) !== 0) ? 1 : 0,
                    'missed' => empty($extracted['event_title']) ? 1 : 0,
                    'extra' => 0,
                ],
                'Special Order Number' => [
                    'expected' => 1,
                    'correct' => (($extracted['so_number'] ?? '') === $groundTruth['so_number']) ? 1 : 0,
                    'incorrect' => (! empty($extracted['so_number']) && $extracted['so_number'] !== $groundTruth['so_number']) ? 1 : 0,
                    'missed' => empty($extracted['so_number']) ? 1 : 0,
                    'extra' => 0,
                ],
                'Committees' => [
                    'expected' => $groundTruth['committees'],
                    'correct' => min($groundTruth['committees'], count($extracted['committees'] ?? [])),
                    'incorrect' => 0,
                    'missed' => max(0, $groundTruth['committees'] - count($extracted['committees'] ?? [])),
                    'extra' => max(0, count($extracted['committees'] ?? []) - $groundTruth['committees']),
                ],
                'Overall Chair Designation' => [
                    'expected' => 1,
                    'correct' => ! empty($extracted['overall_chair']['name']) ? 1 : 0,
                    'incorrect' => 0,
                    'missed' => empty($extracted['overall_chair']['name']) ? 1 : 0,
                    'extra' => 0,
                ],
                'Event Co-Chairs' => [
                    'expected' => $groundTruth['event_co_chairs'],
                    'correct' => min($groundTruth['event_co_chairs'], count($extracted['event_co_chairs'] ?? [])),
                    'incorrect' => 0,
                    'missed' => max(0, $groundTruth['event_co_chairs'] - count($extracted['event_co_chairs'] ?? [])),
                    'extra' => max(0, count($extracted['event_co_chairs'] ?? []) - $groundTruth['event_co_chairs']),
                ],
                'Committee Chairs' => [
                    'expected' => $groundTruth['committee_chairs'],
                    'correct' => min($groundTruth['committee_chairs'], $chairCount),
                    'incorrect' => 0,
                    'missed' => max(0, $groundTruth['committee_chairs'] - $chairCount),
                    'extra' => max(0, $chairCount - $groundTruth['committee_chairs']),
                ],
                'Stated Deliverables' => [
                    'expected' => $groundTruth['stated_deliverables'],
                    'correct' => min($groundTruth['stated_deliverables'], count($extracted['suggested_deliverables'] ?? [])),
                    'incorrect' => 0,
                    'missed' => max(0, $groundTruth['stated_deliverables'] - count($extracted['suggested_deliverables'] ?? [])),
                    'extra' => max(0, count($extracted['suggested_deliverables'] ?? []) - $groundTruth['stated_deliverables']),
                ],
            ];

            $fmtExpected = 0;
            $fmtCorrect = 0;
            foreach ($perFormat as $cat => $row) {
                $fmtExpected += $row['expected'];
                $fmtCorrect += $row['correct'];
                foreach (['expected', 'correct', 'incorrect', 'missed', 'extra'] as $metric) {
                    $aggregateCategories[$cat][$metric] += $row[$metric];
                }
            }

            $fmtAccuracy = ($fmtCorrect / max(1, $fmtExpected)) * 100;
            printf(
                "%-24s | %-20s | %8.1f ms | %8d | %7d | %7.1f%%\n",
                $formatLabel,
                substr((string) ($extracted['extraction_meta']['method'] ?? 'unknown'), 0, 20),
                $elapsedMs,
                $fmtExpected,
                $fmtCorrect,
                $fmtAccuracy
            );

            $this->assertEquals(29, $fmtExpected);
            $this->assertEquals(29, $fmtCorrect, "Extraction mismatch in {$formatLabel}");
        }

        $totalExpected = 0;
        $totalCorrect = 0;
        $totalIncorrect = 0;
        $totalMissed = 0;
        $totalExtra = 0;

        echo "\n=== AGGREGATE FIELD-LEVEL ACCURACY ACROSS ALL " . count($formats) . " FORMATS ===\n";
        printf("%-28s | %8s | %7s | %9s | %6s | %5s | %8s\n", "Field Category", "Expected", "Correct", "Incorrect", "Missed", "Extra", "Accuracy");
        echo str_repeat("-", 82) . "\n";
        foreach ($aggregateCategories as $category => $row) {
            $totalExpected += $row['expected'];
            $totalCorrect += $row['correct'];
            $totalIncorrect += $row['incorrect'];
            $totalMissed += $row['missed'];
            $totalExtra += $row['extra'];
            $acc = ($row['correct'] / max(1, $row['expected'])) * 100;
            printf("%-28s | %8d | %7d | %9d | %6d | %5d | %7.1f%%\n", $category, $row['expected'], $row['correct'], $row['incorrect'], $row['missed'], $row['extra'], $acc);
        }
        $overallAccuracy = ($totalCorrect / max(1, $totalExpected)) * 100;
        echo str_repeat("-", 82) . "\n";
        printf("%-28s | %8d | %7d | %9d | %6d | %5d | %7.1f%%\n\n", "TOTAL / OVERALL", $totalExpected, $totalCorrect, $totalIncorrect, $totalMissed, $totalExtra, $overallAccuracy);

        $this->assertEquals(145, $totalExpected);
        $this->assertEquals(145, $totalCorrect);
        $this->assertEquals(0, $totalIncorrect);
        $this->assertEquals(0, $totalMissed);
        $this->assertEquals(100.0, $overallAccuracy);
    }

    /**
     * Section 3.7.3 Table 6: Technical Performance Testing.
     * Measures response time for representative operations.
     */
    public function test_technical_performance_measurements(): void
    {
        $iterations = 5;
        $timings = [
            'Dashboard Load' => [],
            'My Tasks Hub Load' => [],
            'Gantt Timeline View Load' => [],
            'Task Status Update' => [],
            'Deliverable Submit' => [],
            'Smart SO Processing' => [],
        ];

        for ($i = 0; $i < $iterations; $i++) {
            // 1. Dashboard Load
            $start = microtime(true);
            $this->actingAs($this->leader)->get('/dashboard');
            $timings['Dashboard Load'][] = (microtime(true) - $start) * 1000;

            // 2. My Tasks Hub Load
            $start = microtime(true);
            $this->actingAs($this->member)->get('/my-tasks');
            $timings['My Tasks Hub Load'][] = (microtime(true) - $start) * 1000;

            // 3. Gantt Timeline View Load
            $start = microtime(true);
            $this->actingAs($this->leader)->get(route('projects.timeline', $this->project->id));
            $timings['Gantt Timeline View Load'][] = (microtime(true) - $start) * 1000;

            // 4. Task Status Update
            $start = microtime(true);
            $this->actingAs($this->member)->put(route('projects.committees.activities.tasks.update', [
                'project' => $this->project->id,
                'committee' => $this->committee->id,
                'activity' => $this->activity->id,
                'task' => $this->task->id,
            ]), [
                'status' => 'In Progress',
                'description' => 'Updated during performance benchmark iteration ' . $i,
            ]);
            $timings['Task Status Update'][] = (microtime(true) - $start) * 1000;

            // 5. Deliverable Submit
            $start = microtime(true);
            $this->actingAs($this->member)->post(route('projects.committees.activities.submit', [
                'project' => $this->project->id,
                'committee' => $this->committee->id,
                'activity' => $this->activity->id,
            ]));
            $timings['Deliverable Submit'][] = (microtime(true) - $start) * 1000;

            // 6. Smart SO Document Processing (real digital PDF parsing with preset disabled)
            $parser = new SpecialOrderParserService();
            $start = microtime(true);
            $parser->parseFile(base_path('tests/Fixtures/so/so_755_ground_truth_digital.pdf'), 'so_755_ground_truth_digital.pdf', false);
            $timings['Smart SO Processing'][] = (microtime(true) - $start) * 1000;
        }

        echo "\n=== TECHNICAL PERFORMANCE MEASUREMENTS (TABLE 6) ===\n";
        printf("%-30s | %9s | %9s | %9s | %9s\n", "Representative Operation", "Mean (ms)", "Median(ms)", "Min (ms)", "Max (ms)");
        echo str_repeat("-", 72) . "\n";

        foreach ($timings as $operation => $samples) {
            sort($samples);
            $count = count($samples);
            $mean = array_sum($samples) / $count;
            $median = ($count % 2 === 0) ? ($samples[$count/2 - 1] + $samples[$count/2]) / 2 : $samples[floor($count/2)];
            $min = min($samples);
            $max = max($samples);

            printf("%-30s | %8.2f ms | %8.2f ms | %8.2f ms | %8.2f ms\n", $operation, $mean, $median, $min, $max);

            // Assert responsive performance threshold (< 2000 ms for all local operations)
            $this->assertLessThan(2000, $mean, "Operation {$operation} should respond within 2000ms");
        }
        echo str_repeat("-", 72) . "\n\n";
    }

    /**
     * Section 3.7.3 (Table 6): Simulated Virtual-User Burst Load & Memory Utilization.
     * Simulates 20 multi-role requests (Overall Chair, Staff, Member) and records peak PHP memory.
     */
    public function test_concurrent_load_and_memory_utilization(): void
    {
        $virtualUsers = 20;
        $samples = [];
        $suiteStart = microtime(true);

        for ($u = 0; $u < $virtualUsers; $u++) {
            $actor = ($u % 2 === 0) ? $this->leader : $this->member;

            $route = match ($u % 4) {
                0 => '/dashboard',
                1 => '/my-tasks',
                2 => route('projects.show', $this->project->id),
                default => route('projects.timeline', $this->project->id),
            };

            $reqStart = microtime(true);
            $response = $this->actingAs($actor)->get($route);
            $elapsedMs = (microtime(true) - $reqStart) * 1000;

            $response->assertStatus(200);
            $samples[] = $elapsedMs;
        }

        $totalDurationSec = max(0.001, microtime(true) - $suiteStart);
        sort($samples);
        $count = count($samples);
        $mean = array_sum($samples) / $count;
        $median = ($samples[(int)($count / 2) - 1] + $samples[(int)($count / 2)]) / 2;
        $p95Index = min($count - 1, (int)ceil($count * 0.95) - 1);
        $p95 = $samples[$p95Index];
        $max = max($samples);
        $throughput = $count / $totalDurationSec;
        $peakMemMb = memory_get_peak_usage(true) / 1024 / 1024;

        echo "\n=== VIRTUAL-USER BURST LOAD & RESOURCE UTILIZATION (20 REQUESTS) ===\n";
        printf("Mean: %.2f ms | Median: %.2f ms | P95: %.2f ms | Max: %.2f ms\n", $mean, $median, $p95, $max);
        printf("Throughput: %.2f req/s | Peak PHP Memory: %.2f MB\n", $throughput, $peakMemMb);
        echo "------------------------------------------------------------------------\n\n";

        $this->assertLessThan(2000, $p95, '95th percentile under 20-request burst should remain under 2000ms.');
    }
}

<?php

namespace Database\Seeders;

use App\Models\Activity;
use App\Models\Chat;
use App\Models\ChecklistItem;
use App\Models\CoChairDesignation;
use App\Models\Committee;
use App\Models\DeliverableSkillRequirement;
use App\Models\Message;
use App\Models\Project;
use App\Models\ProjectApprovalDocument;
use App\Models\ProjectRoleAssignment;
use App\Models\Skill;
use App\Models\Task;
use App\Models\TaskEvidence;
use App\Models\TaskSkillRequirement;
use App\Models\User;
use App\Models\UserSkillRating;
use App\Services\Authorization\RoleRegistry;
use App\Services\Cache\TabCache;
use App\Services\Chat\ChatProvisioningService;
use App\Services\SharedPropsService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class DemoShowcaseEventSeeder extends Seeder
{
    public const EVENT_TITLE = 'LIKHA Summit 2026 & CCIS International Conference';

    public const SO_NUMBER = 'S.O. No. 821, s. 2026';

    public const JOIN_CODE = 'EVT-LIKHA6';

    /**
     * Run the database seeds safely and idempotently without modifying or deleting existing events/users.
     */
    public function run(): void
    {
        if (Skill::count() < 18) {
            $this->call(StandardizedSkillsSeeder::class);
        }

        $users = $this->loadVerifiedCohortUsers();
        $chairperson = $users['jaymer.jayoma@carsu.edu.ph'];
        $coChair1 = $users['roland.abao@carsu.edu.ph'];
        $coChair2 = $users['michelle.japitana@carsu.edu.ph'];
        $dualChair = $users['mariaelena.cuestas@carsu.edu.ph'];

        $today = now()->startOfDay();

        // ---------------------------------------------------------------------
        // 1. Seed 18-skill ratings for participating users (keep 2 unrated)
        // ---------------------------------------------------------------------
        $this->seedShowcaseSkillRatings($users);

        // ---------------------------------------------------------------------
        // 2. Create or update Showcase Event + Special Order Document
        // ---------------------------------------------------------------------
        $project = Project::updateOrCreate(
            ['title' => self::EVENT_TITLE],
            [
                'so_number' => self::SO_NUMBER,
                'join_code' => self::JOIN_CODE,
                'description' => 'College of Computing and Information Sciences flagship regional & international innovation summit, research colloquium, industry showcase, and student hackathon.',
                'status' => Project::STATUS_ACTIVE,
                'start_date' => $today->copy()->subDays(20)->toDateString(),
                'end_date' => $today->copy()->addDays(45)->toDateString(),
                'created_by' => $chairperson->id,
            ]
        );

        $soPdfContent = $this->generateValidSamplePdf('Special Order No. 821 s. 2026 - LIKHA Summit 2026');
        $soRelativePath = 'so_documents/likha_summit_2026_special_order.pdf';
        if (! Storage::disk('local')->exists($soRelativePath)) {
            Storage::disk('local')->put($soRelativePath, $soPdfContent);
        }

        ProjectApprovalDocument::updateOrCreate(
            ['project_id' => $project->id, 'original_name' => 'SO_821_s2026_LIKHA_Summit_CCIS.pdf'],
            [
                'uploaded_by' => $chairperson->id,
                'file_path' => $soRelativePath,
                'file_size' => strlen($soPdfContent),
                'mime_type' => 'application/pdf',
            ]
        );

        // Event-level Chairperson + 2 Event Co-Chairs (committee_id = NULL)
        ProjectRoleAssignment::updateOrCreate(
            ['project_id' => $project->id, 'user_id' => $chairperson->id, 'committee_id' => null],
            ['role' => RoleRegistry::ROLE_CHAIRPERSON]
        );

        foreach ([$coChair1, $coChair2] as $eventCoChair) {
            ProjectRoleAssignment::updateOrCreate(
                ['project_id' => $project->id, 'user_id' => $eventCoChair->id, 'committee_id' => null],
                ['role' => RoleRegistry::ROLE_MEMBER]
            );
            CoChairDesignation::updateOrCreate(
                ['project_id' => $project->id, 'committee_id' => null, 'user_id' => $eventCoChair->id],
                ['designated_by' => $chairperson->id]
            );
        }

        // ---------------------------------------------------------------------
        // 3. Seed 20 Realistic Committees, Roles, Deliverables, Tasks, MOVs
        // ---------------------------------------------------------------------
        $committeeBlueprints = $this->buildCommitteeBlueprints($users);
        $skillsByCode = Skill::all()->keyBy('code');

        /** @var array<string, Committee> $committeesByName */
        $committeesByName = [];
        /** @var array<string, array{committee: Committee, activity: Activity, task: Task}> $landmarkTasks */
        $landmarkTasks = [];
        $stats = [
            'committees' => 0,
            'deliverables' => 0,
            'completed_deliverables' => 0,
            'tasks' => 0,
            'multi_assignee_tasks' => 0,
            'subtasks' => 0,
            'evidences' => 0,
            'shared_evidences' => 0,
        ];

        foreach ($committeeBlueprints as $blueprint) {
            $committee = Committee::updateOrCreate(
                ['project_id' => $project->id, 'name' => $blueprint['name']],
                ['description' => $blueprint['description']]
            );
            $committeesByName[$blueprint['name']] = $committee;
            $stats['committees']++;

            // Committee Chair
            $chairUser = $blueprint['chair'];
            ProjectRoleAssignment::updateOrCreate(
                ['project_id' => $project->id, 'user_id' => $chairUser->id, 'committee_id' => $committee->id],
                ['role' => RoleRegistry::ROLE_COMMITTEE_CHAIR]
            );

            // Committee Members + optional Committee Co-Chair
            foreach ($blueprint['members'] as $memberUser) {
                if ($memberUser->id === $chairUser->id) {
                    continue;
                }
                ProjectRoleAssignment::updateOrCreate(
                    ['project_id' => $project->id, 'user_id' => $memberUser->id, 'committee_id' => $committee->id],
                    ['role' => RoleRegistry::ROLE_MEMBER]
                );
            }

            if ($blueprint['co_chair']) {
                $coChairUser = $blueprint['co_chair'];
                ProjectRoleAssignment::updateOrCreate(
                    ['project_id' => $project->id, 'user_id' => $coChairUser->id, 'committee_id' => $committee->id],
                    ['role' => RoleRegistry::ROLE_MEMBER]
                );
                CoChairDesignation::updateOrCreate(
                    ['project_id' => $project->id, 'committee_id' => $committee->id, 'user_id' => $coChairUser->id],
                    ['designated_by' => $chairperson->id]
                );
            }

            // Seed Deliverables + Tasks
            foreach ($blueprint['deliverables'] as $delivSpec) {
                $startDate = $today->copy()->addDays($delivSpec['start_offset'])->toDateString();
                $dueDate = $today->copy()->addDays($delivSpec['due_offset'])->toDateString();

                $delivTasks = $delivSpec['tasks'] ?? [];
                $allTasksDone = ! empty($delivTasks)
                    && collect($delivTasks)->every(fn ($ts) => ($ts['status'] ?? Task::STATUS_TO_DO) === Task::STATUS_COMPLETED);
                $effectiveStatus = ($delivSpec['status'] === Activity::STATUS_COMPLETED && ! $allTasksDone)
                    ? Activity::STATUS_IN_PROGRESS
                    : $delivSpec['status'];

                $activity = Activity::updateOrCreate(
                    ['committee_id' => $committee->id, 'title' => $delivSpec['title']],
                    [
                        'project_id' => $project->id,
                        'created_by' => $chairUser->id,
                        'description' => $delivSpec['description'],
                        'status' => $effectiveStatus,
                        'start_date' => $startDate,
                        'due_date' => $dueDate,
                        'review_feedback' => $delivSpec['review_feedback'] ?? null,
                        'reviewed_by' => ($effectiveStatus === Activity::STATUS_COMPLETED || $effectiveStatus === Activity::STATUS_RETURNED)
                            ? $chairUser->id
                            : null,
                        'reviewed_at' => ($effectiveStatus === Activity::STATUS_COMPLETED || $effectiveStatus === Activity::STATUS_RETURNED)
                            ? now()->subDay()
                            : null,
                    ]
                );
                $stats['deliverables']++;
                if ($effectiveStatus === Activity::STATUS_COMPLETED) {
                    $stats['completed_deliverables']++;
                }

                // Deliverable Skill Requirements
                foreach ($delivSpec['skills'] ?? [] as $skillCode => $minRating) {
                    if ($skill = $skillsByCode->get($skillCode)) {
                        DeliverableSkillRequirement::updateOrCreate(
                            ['activity_id' => $activity->id, 'skill_id' => $skill->id],
                            ['minimum_rating' => $minRating]
                        );
                    }
                }

                // Tasks under this deliverable
                foreach ($delivSpec['tasks'] as $taskSpec) {
                    /** @var array<int, User> $assignedUsers */
                    $assignedUsers = $taskSpec['assignees'];
                    $primaryAssignee = $assignedUsers[0];
                    $taskStatus = $taskSpec['status'];
                    $taskDueDate = $today->copy()->addDays($taskSpec['due_offset'])->toDateString();
                    $startedAt = $taskStatus === Task::STATUS_TO_DO
                        ? null
                        : $today->copy()->addDays($taskSpec['due_offset'] - 5);

                    $task = Task::updateOrCreate(
                        ['activity_id' => $activity->id, 'title' => $taskSpec['title']],
                        [
                            'assigned_to' => $primaryAssignee->id,
                            'description' => $taskSpec['description'],
                            'status' => $taskStatus,
                            'priority' => $taskSpec['priority'] ?? 'Medium',
                            'requires_review' => (bool) ($taskSpec['requires_review'] ?? true),
                            'started_at' => $startedAt,
                            'due_date' => $taskDueDate,
                        ]
                    );

                    $assigneeIds = collect($assignedUsers)->pluck('id')->unique()->values()->all();
                    $task->assignees()->sync($assigneeIds);
                    $stats['tasks']++;
                    if (count($assigneeIds) > 1) {
                        $stats['multi_assignee_tasks']++;
                    }

                    foreach ($taskSpec['skills'] ?? [] as $skillCode => $minRating) {
                        if ($skill = $skillsByCode->get($skillCode)) {
                            TaskSkillRequirement::updateOrCreate(
                                ['task_id' => $task->id, 'skill_id' => $skill->id],
                                ['minimum_rating' => $minRating]
                            );
                        }
                    }

                    if (! empty($taskSpec['landmark'])) {
                        $landmarkTasks[$taskSpec['landmark']] = [
                            'committee' => $committee,
                            'activity' => $activity,
                            'task' => $task,
                        ];
                    }

                    // Checklist items (subtasks)
                    foreach ($taskSpec['subtasks'] ?? [] as $order => $sub) {
                        ChecklistItem::updateOrCreate(
                            ['task_id' => $task->id, 'content' => $sub['content']],
                            [
                                'is_completed' => $taskStatus === Task::STATUS_COMPLETED ? true : (bool) $sub['done'],
                                'order' => $order,
                            ]
                        );
                        $stats['subtasks']++;
                    }

                    // Evidence / MOV for Under Review, Returned, and Completed review-required tasks
                    $needsEvidence = in_array($taskStatus, [Task::STATUS_UNDER_REVIEW, Task::STATUS_RETURNED], true)
                        || ($taskStatus === Task::STATUS_COMPLETED && ! empty($taskSpec['attach_mov']));

                    if ($needsEvidence) {
                        $slug = Str::slug($taskSpec['title'], '_');
                        $fileName = substr("MOV_{$task->id}_{$slug}", 0, 60) . '.pdf';
                        $filePath = "task_evidences/likha_{$task->id}_{$slug}.pdf";
                        $pdfBytes = $this->generateValidSamplePdf("LIKHA 2026 MOV - {$task->title}");

                        if (! Storage::disk('local')->exists($filePath)) {
                            Storage::disk('local')->put($filePath, $pdfBytes);
                        }

                        $isShared = ! empty($taskSpec['shared_event_wide']) && $taskStatus === Task::STATUS_COMPLETED;
                        $remarks = $taskSpec['evidence_remarks'] ?? match ($taskStatus) {
                            Task::STATUS_RETURNED => $taskSpec['feedback'] ?? 'Returned by Committee Chair for formatting and signature verification.',
                            Task::STATUS_UNDER_REVIEW => 'Submitted for Committee Chair MOV inspection.',
                            default => 'Verified deliverable evidence attached for LIKHA Summit 2026.',
                        };

                        TaskEvidence::updateOrCreate(
                            ['task_id' => $task->id, 'original_name' => $fileName],
                            [
                                'uploaded_by' => $primaryAssignee->id,
                                'file_path' => $filePath,
                                'file_size' => strlen($pdfBytes),
                                'mime_type' => 'application/pdf',
                                'remarks' => $remarks,
                                'is_shared_event_wide' => $isShared,
                                'shared_by' => $isShared ? $chairUser->id : null,
                                'shared_at' => $isShared ? now()->subHours(18) : null,
                            ]
                        );
                        $stats['evidences']++;
                        if ($isShared) {
                            $stats['shared_evidences']++;
                        }
                    }
                }
            }
        }

        // ---------------------------------------------------------------------
        // 4. Provision Event Chat, Committee Chats, Direct Messages & Seed Msgs
        // ---------------------------------------------------------------------
        $chatStats = $this->seedShowcaseChats($project, $committeesByName, $users, $chairperson, $coChair1, $coChair2, $dualChair);

        // ---------------------------------------------------------------------
        // 5. Seed Persistent Notifications Across All 6 UI Filter Categories
        // ---------------------------------------------------------------------
        $notifCount = $this->seedShowcaseNotifications($project, $landmarkTasks, $users, $chatStats);

        // Clear cached tabs so dashboard, My Tasks, events, timeline, notifications & chat render immediately
        TabCache::forgetForProject($project);
        foreach ($users as $u) {
            TabCache::forgetUser(TabCache::NOTIFICATIONS, $u->id);
            TabCache::forgetUser(TabCache::MESSAGES, $u->id);
            SharedPropsService::forgetNotificationCache($u->id);
        }

        // ---------------------------------------------------------------------
        // 6. Print Verification & Demo Account Login Summary
        // ---------------------------------------------------------------------
        $this->printSummary($project, $stats, $chatStats, $notifCount, $users);
    }

    /**
     * Load all existing verified @carsu.edu.ph non-test accounts keyed by email.
     *
     * @return array<string, User>
     */
    private function loadVerifiedCohortUsers(): array
    {
        $emails = [
            'jaymer.jayoma@carsu.edu.ph',
            'roland.abao@carsu.edu.ph',
            'michelle.japitana@carsu.edu.ph',
            'mariaelena.cuestas@carsu.edu.ph',
            'jeffrey.dellosa@carsu.edu.ph',
            'carlos.yulo@carsu.edu.ph',
            'juan.delacruz@carsu.edu.ph',
            'maria.santos@carsu.edu.ph',
            'mark.reyes@carsu.edu.ph',
            'angelica.flores@carsu.edu.ph',
            'christian.bautista@carsu.edu.ph',
            'john.garcia@carsu.edu.ph',
            'claire.mendoza@carsu.edu.ph',
            'paolo.torres@carsu.edu.ph',
            'dianne.ramos@carsu.edu.ph',
            'kenneth.navarro@carsu.edu.ph',
            'alyssa.valdez@carsu.edu.ph',
            'gabriel.castillo@carsu.edu.ph',
            'patricia.aquino@carsu.edu.ph',
            'miguel.villanueva@carsu.edu.ph',
            'joshua.tan@carsu.edu.ph',
            'sarah.geronimo@carsu.edu.ph',
            'bea.alonzo@carsu.edu.ph',
            'bryanjay.oja@carsu.edu.ph',
        ];

        $loaded = User::query()
            ->whereIn('email', $emails)
            ->whereNotNull('email_verified_at')
            ->where('is_admin', false)
            ->get()
            ->keyBy('email');

        foreach ($emails as $email) {
            if (! $loaded->has($email)) {
                throw new \RuntimeException("Required existing verified user [{$email}] not found in iTasks database.");
            }
        }

        return $loaded->all();
    }

    /**
     * Seed varied 18-skill ratings for currently unrated users while intentionally keeping
     * bea.alonzo and bryanjay.oja unrated for "Insufficient Information" coverage.
     *
     * @param  array<string, User>  $users
     */
    private function seedShowcaseSkillRatings(array $users): void
    {
        $skills = Skill::all()->keyBy('code');
        $allCodes = $skills->keys()->all();

        $archetypes = [
            'docs_expert' => [
                'criteria_and_evidence_review' => 4,
                'supporting_document_compilation_and_organization' => 4,
                'report_writing' => 4,
                'document_editing_and_formatting' => 4,
                'official_correspondence' => 4,
                'meeting_minutes' => 4,
                'data_tabulation_and_summary' => 4,
                'external_and_office_coordination' => 3,
            ],
            'events_ops' => [
                'event_and_activity_planning' => 4,
                'logistics_arrangement' => 4,
                'external_and_office_coordination' => 4,
                'program_hosting' => 4,
                'presenting_and_responding_to_queries' => 3,
                'publicity_and_information_dissemination' => 3,
                'event_technical_support' => 3,
            ],
            'media_creative' => [
                'graphic_design_and_layout' => 4,
                'event_photography' => 4,
                'video_recording' => 4,
                'video_editing' => 4,
                'publicity_and_information_dissemination' => 4,
                'event_technical_support' => 3,
                'document_editing_and_formatting' => 3,
            ],
            'balanced_mid' => array_fill_keys($allCodes, 3),
            'beginner_low' => array_fill_keys($allCodes, 1),
        ];

        $userArchetypeMap = [
            'claire.mendoza@carsu.edu.ph' => 'docs_expert',
            'paolo.torres@carsu.edu.ph' => 'events_ops',
            'dianne.ramos@carsu.edu.ph' => 'media_creative',
            'kenneth.navarro@carsu.edu.ph' => 'events_ops',
            'alyssa.valdez@carsu.edu.ph' => 'docs_expert',
            'gabriel.castillo@carsu.edu.ph' => 'balanced_mid',
            'patricia.aquino@carsu.edu.ph' => 'balanced_mid',
            'miguel.villanueva@carsu.edu.ph' => 'beginner_low',
            'joshua.tan@carsu.edu.ph' => 'beginner_low',
            'sarah.geronimo@carsu.edu.ph' => 'beginner_low',
        ];

        foreach ($userArchetypeMap as $email => $archetypeName) {
            $user = $users[$email];
            $weights = $archetypes[$archetypeName];

            foreach ($skills as $code => $skillModel) {
                UserSkillRating::updateOrCreate(
                    ['user_id' => $user->id, 'skill_id' => $skillModel->id],
                    ['rating' => $weights[$code] ?? 2]
                );
            }

            $user->forceFill([
                'skill_onboarding_acknowledged_at' => $user->skill_onboarding_acknowledged_at ?? now(),
                'skill_assessment_completed_at' => $user->skill_assessment_completed_at ?? now(),
            ])->save();
        }
    }

    /**
     * Build the 20 LIKHA Summit 2026 committee blueprints with staggered deliverables,
     * multi-assignee tasks, dual-role leadership coverage, and varied statuses/progress.
     *
     * @param  array<string, User>  $u
     * @return array<int, array<string, mixed>>
     */
    private function buildCommitteeBlueprints(array $u): array
    {
        $jayoma = $u['jaymer.jayoma@carsu.edu.ph'];
        $abao = $u['roland.abao@carsu.edu.ph'];
        $japitana = $u['michelle.japitana@carsu.edu.ph'];
        $cuestas = $u['mariaelena.cuestas@carsu.edu.ph'];
        $dellosa = $u['jeffrey.dellosa@carsu.edu.ph'];
        $carlos = $u['carlos.yulo@carsu.edu.ph'];
        $juan = $u['juan.delacruz@carsu.edu.ph'];
        $maria = $u['maria.santos@carsu.edu.ph'];
        $mark = $u['mark.reyes@carsu.edu.ph'];
        $angelica = $u['angelica.flores@carsu.edu.ph'];
        $christian = $u['christian.bautista@carsu.edu.ph'];
        $john = $u['john.garcia@carsu.edu.ph'];
        $claire = $u['claire.mendoza@carsu.edu.ph'];
        $paolo = $u['paolo.torres@carsu.edu.ph'];
        $dianne = $u['dianne.ramos@carsu.edu.ph'];
        $kenneth = $u['kenneth.navarro@carsu.edu.ph'];
        $alyssa = $u['alyssa.valdez@carsu.edu.ph'];
        $gabriel = $u['gabriel.castillo@carsu.edu.ph'];
        $patricia = $u['patricia.aquino@carsu.edu.ph'];
        $miguel = $u['miguel.villanueva@carsu.edu.ph'];
        $joshua = $u['joshua.tan@carsu.edu.ph'];
        $sarah = $u['sarah.geronimo@carsu.edu.ph'];
        $bea = $u['bea.alonzo@carsu.edu.ph'];         // Intentionally unrated (Insufficient Information)
        $bryan = $u['bryanjay.oja@carsu.edu.ph'];     // Intentionally unrated (Insufficient Information)

        $blueprints = [
            // 1. Steering (Completed deliverable + Overall Chair dual-role Member task)
            [
                'name' => 'Steering',
                'description' => 'Executive direction, institutional approvals, keynote alignment, and overall summit oversight.',
                'chair' => $abao,
                'co_chair' => $japitana,
                'members' => [$jayoma, $cuestas, $dellosa, $juan, $claire],
                'deliverables' => [
                    [
                        'title' => 'Summit Charter, Theme & Executive Policy Matrix',
                        'description' => 'Approved summit charter and official schedule endorsed by the college council.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -18,
                        'due_offset' => -5,
                        'skills' => ['event_and_activity_planning' => 4, 'official_correspondence' => 3],
                        'tasks' => [
                            [
                                'title' => 'Approve LIKHA Summit 2026 Concept Note & Theme',
                                'description' => 'Council resolution approving the summit theme and plenary tracks.',
                                'status' => Task::STATUS_COMPLETED,
                                'priority' => 'High',
                                'due_offset' => -7,
                                'requires_review' => true,
                                'attach_mov' => true,
                                'shared_event_wide' => true,
                                'evidence_remarks' => 'Approved Summit Charter shared event-wide for all 20 committees.',
                                'assignees' => [$abao, $claire],
                                'subtasks' => [
                                    ['content' => 'Draft conference rationale and tracks', 'done' => true],
                                    ['content' => 'Consolidate dean & cluster inputs', 'done' => true],
                                    ['content' => 'Issue signed Charter PDF', 'done' => true],
                                ],
                                'landmark' => 'steering_charter_completed',
                            ],
                            [
                                'title' => 'Deliver Keynote & Dean Welcome Address Brief',
                                'description' => 'Prepare opening institutional remarks and VIP welcome protocol.',
                                'status' => Task::STATUS_IN_PROGRESS,
                                'priority' => 'High',
                                'due_offset' => 2,
                                'requires_review' => true,
                                'assignees' => [$jayoma],
                                'skills' => ['presenting_and_responding_to_queries' => 4, 'official_correspondence' => 4],
                                'subtasks' => [
                                    ['content' => 'Outline conference welcome talking points', 'done' => true],
                                    ['content' => 'Confirm VIP dignitary acknowledgement list', 'done' => false],
                                ],
                                'landmark' => 'chairperson_dual_role_task',
                            ],
                        ],
                    ],
                    [
                        'title' => 'Weekly Committee Heads Coordination Briefings',
                        'description' => 'Synchronize inter-committee blockers and readiness milestones.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -5,
                        'due_offset' => 12,
                        'skills' => ['meeting_minutes' => 3, 'external_and_office_coordination' => 4],
                        'tasks' => [
                            [
                                'title' => 'Run Mid-Cycle Readiness & Inter-Committee Checkpoint',
                                'description' => 'Review pending deliverables from all 20 committee chairs.',
                                'status' => Task::STATUS_UNDER_REVIEW,
                                'priority' => 'Medium',
                                'due_offset' => 1,
                                'requires_review' => true,
                                'assignees' => [$juan, $claire],
                                'subtasks' => [
                                    ['content' => 'Collect committee readiness dashboards', 'done' => true],
                                    ['content' => 'Upload signed attendance & action log', 'done' => true],
                                ],
                            ],
                        ],
                    ],
                ],
            ],

            // 2. Organizing
            [
                'name' => 'Organizing',
                'description' => 'Central master timeline, run-of-show choreography, and plenary track scheduling.',
                'chair' => $dellosa,
                'co_chair' => $paolo,
                'members' => [$maria, $angelica, $kenneth, $gabriel],
                'deliverables' => [
                    [
                        'title' => 'Master Run-of-Show & Plenary Schedule Matrix',
                        'description' => 'Minute-by-minute schedule across plenary sessions and parallel workshops.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -10,
                        'due_offset' => 3,
                        'skills' => ['event_and_activity_planning' => 4, 'data_tabulation_and_summary' => 3],
                        'tasks' => [
                            [
                                'title' => 'Lock Day 1 & Day 2 Master Program Sequence',
                                'description' => 'Align speaker slots, breakouts, and cultural interludes.',
                                'status' => Task::STATUS_IN_PROGRESS,
                                'priority' => 'Urgent',
                                'due_offset' => 2,
                                'requires_review' => true,
                                'assignees' => [$paolo, $maria],
                                'subtasks' => [
                                    ['content' => 'Finalize plenary keynote timings', 'done' => true],
                                    ['content' => 'Allocate parallel room chairs', 'done' => false],
                                    ['content' => 'Verify transition buffers', 'done' => false],
                                ],
                            ],
                            [
                                'title' => 'Publish Internal Floor Marshals Cue Sheet',
                                'description' => 'Quick-reference timing cue sheet for stage and hall leads.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Medium',
                                'due_offset' => 18,
                                'requires_review' => false,
                                'assignees' => [$kenneth],
                                'subtasks' => [
                                    ['content' => 'Assign floor lead per hall', 'done' => false],
                                    ['content' => 'Print cue cards', 'done' => false],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'Contingency & Inclement Weather Operations Plan',
                        'description' => 'Backup indoor routing and hybrid livestream failover plan.',
                        'status' => Activity::STATUS_TO_DO,
                        'start_offset' => 5,
                        'due_offset' => 26,
                        'skills' => ['logistics_arrangement' => 3],
                        'tasks' => [
                            [
                                'title' => 'Draft Contingency Hall Reassignment Protocol',
                                'description' => 'Emergency power, internet, and room fallback guidelines.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Low',
                                'due_offset' => 24,
                                'requires_review' => false,
                                'assignees' => [$gabriel],
                                'subtasks' => [],
                            ],
                        ],
                    ],
                ],
            ],

            // 3. Secretariat & Invitation (Dual-role Chair self-task + unrated Bea + Returned task)
            [
                'name' => 'Secretariat & Invitation',
                'description' => 'Official correspondence, Special Orders, formal speaker invitations, and meeting minutes.',
                'chair' => $cuestas,
                'co_chair' => $juan,
                'members' => [$alyssa, $bea, $bryan, $angelica],
                'deliverables' => [
                    [
                        'title' => 'Official Invitations, Special Orders & Speaker Confirmations',
                        'description' => 'Dispatch CHED, LGU, and international keynote invitation packets.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -14,
                        'due_offset' => 1,
                        'skills' => ['official_correspondence' => 4, 'document_editing_and_formatting' => 3],
                        'tasks' => [
                            [
                                'title' => 'Finalize Official Special Order & Conference Roster',
                                'description' => 'Chair self-assigned task verifying signatory names across all 20 committees.',
                                'status' => Task::STATUS_IN_PROGRESS,
                                'priority' => 'High',
                                'due_offset' => 1,
                                'requires_review' => false,
                                'assignees' => [$cuestas],
                                'skills' => ['official_correspondence' => 4, 'report_writing' => 3],
                                'subtasks' => [
                                    ['content' => 'Verify faculty titles & middle initials', 'done' => true],
                                    ['content' => 'Route S.O. No. 821 for VPAA endorsement', 'done' => false],
                                ],
                                'landmark' => 'cuestas_own_committee_task',
                            ],
                            [
                                'title' => 'Transmit Formal Invitation Letters to International Panelists',
                                'description' => 'Dispatch signed invitations with visa & travel advisory briefs.',
                                'status' => Task::STATUS_RETURNED,
                                'priority' => 'Urgent',
                                'due_offset' => -1,
                                'requires_review' => true,
                                'feedback' => 'Please update the event dates on Page 2 letterhead and re-attach signed endorsement.',
                                'assignees' => [$juan, $alyssa],
                                'subtasks' => [
                                    ['content' => 'Generate personalized invitation letters', 'done' => true],
                                    ['content' => 'Revise Page 2 letterhead dates', 'done' => false],
                                ],
                                'landmark' => 'secretariat_returned_task',
                            ],
                            [
                                'title' => 'Archive Signed Speaker Acceptance Slips & Bios',
                                'description' => 'Compile confirmed keynote speaker profiles for program booklet.',
                                'status' => Task::STATUS_COMPLETED,
                                'priority' => 'Medium',
                                'due_offset' => -2,
                                'requires_review' => true,
                                'attach_mov' => true,
                                'shared_event_wide' => true,
                                'evidence_remarks' => 'Official Speaker Bios & Acceptance Compendium shared event-wide.',
                                'assignees' => [$alyssa],
                                'subtasks' => [
                                    ['content' => 'Collect high-res speaker headshots', 'done' => true],
                                    ['content' => 'Verify 150-word bio blurbs', 'done' => true],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'Executive Minutes & Pre-Summit Proceedings Binder',
                        'description' => 'Structured meeting minutes and post-summit documentation compilation.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -3,
                        'due_offset' => 28,
                        'skills' => ['meeting_minutes' => 4, 'report_writing' => 3],
                        'tasks' => [
                            [
                                'title' => 'Transcribe Committee Chairs Consultative Meeting #2 Minutes',
                                'description' => 'Document resolutions, budget ceilings, and task deadlines.',
                                'status' => Task::STATUS_UNDER_REVIEW,
                                'priority' => 'Medium',
                                'due_offset' => 3,
                                'requires_review' => true,
                                'assignees' => [$juan],
                                'subtasks' => [
                                    ['content' => 'Format action-items table', 'done' => true],
                                    ['content' => 'Attach attendance sheet scan', 'done' => true],
                                ],
                                'landmark' => 'secretariat_under_review_task',
                            ],
                        ],
                    ],
                ],
            ],

            // 4. Registration & Certificates
            [
                'name' => 'Registration & Certificates',
                'description' => 'Delegate check-in portal, QR badges, attendance logs, and digital e-certificates.',
                'chair' => $claire,
                'co_chair' => $alyssa,
                'members' => [$carlos, $patricia, $miguel, $bea],
                'deliverables' => [
                    [
                        'title' => 'QR Delegate Registration & On-Site Check-In Desk',
                        'description' => 'Online registration pipeline and physical badge scanning desks.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -12,
                        'due_offset' => 2,
                        'skills' => ['data_tabulation_and_summary' => 4, 'event_technical_support' => 3],
                        'tasks' => [
                            [
                                'title' => 'Export Verified Participant Directory & Seat Matrix',
                                'description' => 'Clean CSV roster of student, faculty, and external delegates.',
                                'status' => Task::STATUS_COMPLETED,
                                'priority' => 'High',
                                'due_offset' => -1,
                                'requires_review' => true,
                                'attach_mov' => true,
                                'shared_event_wide' => true,
                                'evidence_remarks' => 'Official Delegate Headcount & Roster Summary shared event-wide.',
                                'assignees' => [$alyssa, $patricia],
                                'subtasks' => [
                                    ['content' => 'Deduplicate registration emails', 'done' => true],
                                    ['content' => 'Tag VIP & speaker badges', 'done' => true],
                                ],
                            ],
                            [
                                'title' => 'Stress-Test QR Scanner Tablets for Main Lobby Desks',
                                'description' => 'Dry run check-in throughput for 500 morning attendees.',
                                'status' => Task::STATUS_IN_PROGRESS,
                                'priority' => 'High',
                                'due_offset' => 5,
                                'requires_review' => false,
                                'assignees' => [$carlos, $miguel],
                                'subtasks' => [
                                    ['content' => 'Load offline QR backup table', 'done' => true],
                                    ['content' => 'Print lanyard bar-code stickers', 'done' => false],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'E-Certificate Automation & Signatory Verification',
                        'description' => 'Automated participant, presenter, and committee certificates.',
                        'status' => Activity::STATUS_TO_DO,
                        'start_offset' => 4,
                        'due_offset' => 34,
                        'skills' => ['graphic_design_and_layout' => 3, 'data_tabulation_and_summary' => 4],
                        'tasks' => [
                            [
                                'title' => 'Configure E-Certificate Mail Merge Template',
                                'description' => 'Verify digital signature placement and verification QR codes.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Medium',
                                'due_offset' => 30,
                                'requires_review' => true,
                                'assignees' => [$miguel],
                                'subtasks' => [],
                            ],
                        ],
                    ],
                ],
            ],

            // 5. Program, Graphic Design & Website (Cuestas Dual-Role Member + Recommend Assignee showcase!)
            [
                'name' => 'Program, Graphic Design & Website',
                'description' => 'Summit visual identity, conference microsite, digital souvenir program, and branding templates.',
                'chair' => $dianne,
                'co_chair' => $carlos,
                'members' => [$cuestas, $mark, $bea, $bryan, $joshua],
                'deliverables' => [
                    [
                        'title' => 'Official Branding Kit, Microsite & Conference Booklet',
                        'description' => 'Publish unified visual templates, summit portal, and downloadable program guide.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -15,
                        'due_offset' => 3,
                        'skills' => ['graphic_design_and_layout' => 4, 'document_editing_and_formatting' => 3],
                        'tasks' => [
                            [
                                'title' => 'Deploy LIKHA Summit 2026 Official Microsite & Schedule Page',
                                'description' => 'Publish responsive program schedule, venue map, and abstract portal.',
                                'status' => Task::STATUS_UNDER_REVIEW,
                                'priority' => 'High',
                                'due_offset' => 0,
                                'requires_review' => true,
                                'assignees' => [$carlos, $mark],
                                'skills' => ['event_technical_support' => 4, 'graphic_design_and_layout' => 4],
                                'subtasks' => [
                                    ['content' => 'Build responsive speaker showcase cards', 'done' => true],
                                    ['content' => 'Connect downloadable conference primer PDF', 'done' => true],
                                    ['content' => 'Verify SSL & DNS endpoints', 'done' => true],
                                ],
                                'landmark' => 'carlos_under_review_task',
                            ],
                            [
                                'title' => 'Review Summit Booklet & Program Flow Copy',
                                'description' => 'Dual-role Member task proofreading committee directory & program copy.',
                                'status' => Task::STATUS_IN_PROGRESS,
                                'priority' => 'Medium',
                                'due_offset' => 4,
                                'requires_review' => true,
                                'assignees' => [$cuestas],
                                'skills' => ['document_editing_and_formatting' => 4, 'report_writing' => 3],
                                'subtasks' => [
                                    ['content' => 'Verify CarSU & CCIS leadership titles', 'done' => true],
                                    ['content' => 'Check parallel session abstracts pagination', 'done' => false],
                                ],
                                'landmark' => 'cuestas_dual_role_member_task',
                            ],
                            [
                                'title' => 'Release Official Canva/Figma Slide & Poster Brand Kit',
                                'description' => 'Standardized presentation and social frame templates for all tracks.',
                                'status' => Task::STATUS_COMPLETED,
                                'priority' => 'Medium',
                                'due_offset' => -3,
                                'requires_review' => true,
                                'attach_mov' => true,
                                'shared_event_wide' => true,
                                'evidence_remarks' => 'Official LIKHA 2026 Slide & Branding Kit PDF shared event-wide.',
                                'assignees' => [$mark],
                                'subtasks' => [
                                    ['content' => 'Export 16:9 plenary slide master', 'done' => true],
                                    ['content' => 'Bundle CCIS + LIKHA vector logos', 'done' => true],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'ID Lanyards, Wayfinding Signage & Stage LED Loop Artwork',
                        'description' => 'Print-ready artwork for badges, directional standees, and widescreen backdrop.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => 1,
                        'due_offset' => 19,
                        'skills' => ['graphic_design_and_layout' => 4],
                        'tasks' => [
                            [
                                'title' => 'Export High-Res LED Backdrop & Speaker Intro Bumpers',
                                'description' => '4K looping visual identity frames for main auditorium LED wall.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'High',
                                'due_offset' => 16,
                                'requires_review' => true,
                                'assignees' => [$joshua, $mark],
                                'skills' => ['graphic_design_and_layout' => 4, 'video_editing' => 3],
                                'subtasks' => [
                                    ['content' => 'Render 4K ambient idle loop', 'done' => false],
                                    ['content' => 'Prepare 12 speaker title cards', 'done' => false],
                                ],
                            ],
                        ],
                    ],
                ],
            ],

            // 6. Technical & Multimedia
            [
                'name' => 'Technical & Multimedia',
                'description' => 'Auditorium audio-visual rigging, livestream broadcast, microphones, and presentation switching.',
                'chair' => $john,
                'co_chair' => $carlos,
                'members' => [$mark, $kenneth, $miguel, $joshua],
                'deliverables' => [
                    [
                        'title' => 'Auditorium AV, Livestream Broadcast & Failover Setup',
                        'description' => 'Multi-camera OBS switchboard, lapel mics, and dedicated fiber uplink.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -6,
                        'due_offset' => 6,
                        'skills' => ['event_technical_support' => 4, 'video_recording' => 4],
                        'tasks' => [
                            [
                                'title' => 'Audit Main Hall Sound Mixer, Wireless Mics & LED Splitter',
                                'description' => 'Full technical inspection of audio channels and backup HDMI matrices.',
                                'status' => Task::STATUS_COMPLETED,
                                'priority' => 'High',
                                'due_offset' => -1,
                                'requires_review' => true,
                                'attach_mov' => true,
                                'shared_event_wide' => true,
                                'evidence_remarks' => 'AV Stage Plot & Microphone Channel Assignment shared event-wide.',
                                'assignees' => [$john, $kenneth],
                                'subtasks' => [
                                    ['content' => 'Test 6 UHF wireless lapel mics', 'done' => true],
                                    ['content' => 'Document LED wall resolution profile', 'done' => true],
                                ],
                            ],
                            [
                                'title' => 'Configure Dual-Stream Zoom + YouTube Webinar Bridge',
                                'description' => 'Integrate remote international keynote Q&A into auditorium screens.',
                                'status' => Task::STATUS_IN_PROGRESS,
                                'priority' => 'Urgent',
                                'due_offset' => 3,
                                'requires_review' => true,
                                'assignees' => [$carlos, $john],
                                'subtasks' => [
                                    ['content' => 'Verify echo cancellation return bus', 'done' => true],
                                    ['content' => 'Conduct remote presenter bandwidth check', 'done' => false],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'Post-Event Institutional Highlight Reel Production',
                        'description' => 'Edited 4-minute summit recap documentary for stakeholders.',
                        'status' => Activity::STATUS_TO_DO,
                        'start_offset' => 20,
                        'due_offset' => 42,
                        'skills' => ['video_editing' => 4, 'video_recording' => 4],
                        'tasks' => [
                            [
                                'title' => 'Assemble Day 1–2 B-Roll & Testimonial Cut',
                                'description' => 'Color-graded recap video for closing and official channels.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Medium',
                                'due_offset' => 40,
                                'requires_review' => true,
                                'assignees' => [$mark],
                                'subtasks' => [],
                            ],
                        ],
                    ],
                ],
            ],

            // 7. Social Media & Documentation
            [
                'name' => 'Social Media & Documentation',
                'description' => 'Countdown publicity campaigns, live event photojournalism, and post-event media kit.',
                'chair' => $mark,
                'co_chair' => $dianne,
                'members' => [$sarah, $angelica, $patricia],
                'deliverables' => [
                    [
                        'title' => '30-Day Countdown & Speaker Spotlight Campaign',
                        'description' => 'Scheduled social cards announcing speakers, tracks, and hackathon mechanics.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -12,
                        'due_offset' => 2,
                        'skills' => ['publicity_and_information_dissemination' => 4, 'graphic_design_and_layout' => 4],
                        'tasks' => [
                            [
                                'title' => 'Publish International Speaker Carousel Series',
                                'description' => 'Six social spotlight posts with registration CTA links.',
                                'status' => Task::STATUS_IN_PROGRESS,
                                'priority' => 'High',
                                'due_offset' => 1,
                                'requires_review' => false,
                                'assignees' => [$dianne, $sarah],
                                'subtasks' => [
                                    ['content' => 'Design speaker quote cards', 'done' => true],
                                    ['content' => 'Schedule Meta & CCIS page queue', 'done' => false],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'Live Photojournalism & Rapid Same-Day Edit Team',
                        'description' => 'Real-time gallery uploads and closing same-day highlight reels.',
                        'status' => Activity::STATUS_TO_DO,
                        'start_offset' => 12,
                        'due_offset' => 36,
                        'skills' => ['event_photography' => 4, 'video_editing' => 3],
                        'tasks' => [
                            [
                                'title' => 'Assign Hall Photographers & Shot-List Roster',
                                'description' => 'Ensure VIP, awardees, and sponsor booths are covered.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Medium',
                                'due_offset' => 22,
                                'requires_review' => false,
                                'assignees' => [$patricia],
                                'subtasks' => [],
                            ],
                        ],
                    ],
                ],
            ],

            // 8. Venue & Hall Preparation (Overdue deadline deliverable for red Needs Attention contrast)
            [
                'name' => 'Venue & Hall Preparation',
                'description' => 'Auditorium reservation, breakout classrooms, power strips, and exhibition booth floorplan.',
                'chair' => $paolo,
                'co_chair' => $kenneth,
                'members' => [$christian, $gabriel, $joshua],
                'deliverables' => [
                    [
                        'title' => 'Main Auditorium & Breakout Room Reservations',
                        'description' => 'Facility clearance forms, seating layout, and exhibitor booth grid.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -16,
                        'due_offset' => -2,
                        'skills' => ['logistics_arrangement' => 4, 'external_and_office_coordination' => 4],
                        'tasks' => [
                            [
                                'title' => 'Secure Signed Campus Auditorium Usage Permit',
                                'description' => 'Confirm facilities management clearance and air-conditioning schedule.',
                                'status' => Task::STATUS_RETURNED,
                                'priority' => 'Urgent',
                                'due_offset' => -2,
                                'requires_review' => true,
                                'feedback' => 'Attach General Services Office electrical load endorsement before approval.',
                                'assignees' => [$paolo, $christian],
                                'subtasks' => [
                                    ['content' => 'Submit hall reservation request', 'done' => true],
                                    ['content' => 'Attach GSO electrical clearance', 'done' => false],
                                ],
                            ],
                            [
                                'title' => 'Map Exhibitor Booth & Poster Board Floorplan',
                                'description' => 'Allocate 18 startup/research booths with power access.',
                                'status' => Task::STATUS_IN_PROGRESS,
                                'priority' => 'Medium',
                                'due_offset' => 7,
                                'requires_review' => false,
                                'assignees' => [$gabriel],
                                'subtasks' => [
                                    ['content' => 'Measure lobby booth grid', 'done' => true],
                                    ['content' => 'Assign power extension drops', 'done' => false],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'Ingress & Post-Event Restoration Walkthrough',
                        'description' => 'Day-before ingress checklist and post-event inventory turnover.',
                        'status' => Activity::STATUS_TO_DO,
                        'start_offset' => 15,
                        'due_offset' => 38,
                        'skills' => ['logistics_arrangement' => 3],
                        'tasks' => [
                            [
                                'title' => 'Coordinate Janitorial & Maintenance Standby Team',
                                'description' => 'Schedule continuous hall upkeep during summit days.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Low',
                                'due_offset' => 32,
                                'requires_review' => false,
                                'assignees' => [$joshua],
                                'subtasks' => [],
                            ],
                        ],
                    ],
                ],
            ],

            // 9. Stage Decoration & Tarpaulin
            [
                'name' => 'Stage Decoration & Tarpaulin',
                'description' => 'Stage floral/scenic styling, podium dressing, entrance arches, and outdoor directional banners.',
                'chair' => $angelica,
                'co_chair' => null,
                'members' => [$dianne, $sarah, $miguel],
                'deliverables' => [
                    [
                        'title' => 'Stage Styling Concept & Outdoor Banner Specifications',
                        'description' => 'Visual stage mockups, podium skirting, and tarpaulin dimensions.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -7,
                        'due_offset' => 9,
                        'skills' => ['graphic_design_and_layout' => 3, 'logistics_arrangement' => 3],
                        'tasks' => [
                            [
                                'title' => 'Finalize Stage Floral & Acoustic Panel Layout',
                                'description' => 'Ensure centerpiece design frames LED screen cleanly without obstructing captions.',
                                'status' => Task::STATUS_IN_PROGRESS,
                                'priority' => 'Medium',
                                'due_offset' => 6,
                                'requires_review' => true,
                                'assignees' => [$angelica, $dianne],
                                'subtasks' => [
                                    ['content' => 'Measure stage elevation & podium clearance', 'done' => true],
                                    ['content' => 'Approve color palette with Design Chair', 'done' => false],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'Tarpaulin Printing & Campus Gate Installation',
                        'description' => 'Mount welcome banners along campus gates and hall lobbies.',
                        'status' => Activity::STATUS_TO_DO,
                        'start_offset' => 14,
                        'due_offset' => 33,
                        'skills' => ['logistics_arrangement' => 3],
                        'tasks' => [
                            [
                                'title' => 'Inspect Large-Format Proofs Before Press Print',
                                'description' => 'Check bleed margins and sponsor logo placement.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Low',
                                'due_offset' => 27,
                                'requires_review' => false,
                                'assignees' => [$miguel],
                                'subtasks' => [],
                            ],
                        ],
                    ],
                ],
            ],

            // 10. Finance (Completed deliverable + Roland dual-role Member task)
            [
                'name' => 'Finance',
                'description' => 'Master budget matrix, disbursement tracking, registration fee reconciliation, and liquidation.',
                'chair' => $christian,
                'co_chair' => $claire,
                'members' => [$abao, $alyssa, $patricia],
                'deliverables' => [
                    [
                        'title' => 'Approved Summit Line-Item Budget & Cashflow Plan',
                        'description' => 'Consolidated committee budget ceilings and funding sources.',
                        'status' => Activity::STATUS_COMPLETED,
                        'start_offset' => -19,
                        'due_offset' => -4,
                        'skills' => ['data_tabulation_and_summary' => 4, 'report_writing' => 3],
                        'tasks' => [
                            [
                                'title' => 'Publish Approved Line-Item Budget Matrix (v1.0)',
                                'description' => 'Signed allocation workbook distributed to all committee chairs.',
                                'status' => Task::STATUS_COMPLETED,
                                'priority' => 'High',
                                'due_offset' => -6,
                                'requires_review' => true,
                                'attach_mov' => true,
                                'shared_event_wide' => true,
                                'evidence_remarks' => 'Approved Budget & Disbursement Guidelines shared event-wide.',
                                'assignees' => [$christian, $abao],
                                'subtasks' => [
                                    ['content' => 'Collect 20 committee budget estimates', 'done' => true],
                                    ['content' => 'Sign off contingency reserve ratio', 'done' => true],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'Official Receipt & Honorarium Liquidation Ledger',
                        'description' => 'Real-time expense tracking and post-summit COA-ready liquidation binder.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -2,
                        'due_offset' => 41,
                        'skills' => ['supporting_document_compilation_and_organization' => 4],
                        'tasks' => [
                            [
                                'title' => 'Prepare Speaker Honorarium Tax & Voucher Checklist',
                                'description' => 'Standardize TIN, bank details, and signed acknowledgment receipts.',
                                'status' => Task::STATUS_UNDER_REVIEW,
                                'priority' => 'Medium',
                                'due_offset' => 11,
                                'requires_review' => true,
                                'assignees' => [$alyssa],
                                'subtasks' => [
                                    ['content' => 'Prepare voucher template', 'done' => true],
                                    ['content' => 'Attach accounting compliance checklist', 'done' => true],
                                ],
                            ],
                        ],
                    ],
                ],
            ],

            // 11. Procurement & Acquisition (Completed deliverable)
            [
                'name' => 'Procurement & Acquisition',
                'description' => 'Purchase requests, supplier canvassing, RA 9184 compliance, and supply delivery tracking.',
                'chair' => $kenneth,
                'co_chair' => $christian,
                'members' => [$juan, $gabriel, $bea],
                'deliverables' => [
                    [
                        'title' => 'Summit Kits, Lanyards & Supplies Canvass Portfolio',
                        'description' => 'Completed supplier quotations and approved Purchase Order batch 1.',
                        'status' => Activity::STATUS_COMPLETED,
                        'start_offset' => -17,
                        'due_offset' => -3,
                        'skills' => ['supporting_document_compilation_and_organization' => 4, 'external_and_office_coordination' => 4],
                        'tasks' => [
                            [
                                'title' => 'Consolidate Three Supplier Quotations & Award Batch 1 PO',
                                'description' => 'Complete abstract of canvass for summit tote bags, notebooks, and badges.',
                                'status' => Task::STATUS_COMPLETED,
                                'priority' => 'High',
                                'due_offset' => -4,
                                'requires_review' => true,
                                'attach_mov' => true,
                                'assignees' => [$kenneth, $juan],
                                'subtasks' => [
                                    ['content' => 'Secure 3 sealed price quotes', 'done' => true],
                                    ['content' => 'Route PR/PO through Supply Office', 'done' => true],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'Hardware, Cables & Emergency Supply Delivery Inspection',
                        'description' => 'Verify physical item counts and inspection acceptance reports.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => 2,
                        'due_offset' => 21,
                        'skills' => ['logistics_arrangement' => 3],
                        'tasks' => [
                            [
                                'title' => 'Inspect & Tag Incoming Delegate Kit Delivery',
                                'description' => 'Count 500 tote kits upon warehouse arrival.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Medium',
                                'due_offset' => 17,
                                'requires_review' => false,
                                'assignees' => [$gabriel],
                                'subtasks' => [],
                            ],
                        ],
                    ],
                ],
            ],

            // 12. Accommodation & Transportation
            [
                'name' => 'Accommodation & Transportation',
                'description' => 'Airport transfers, hotel bookings for keynote speakers, and official shuttle dispatch.',
                'chair' => $gabriel,
                'co_chair' => $paolo,
                'members' => [$christian, $joshua, $bryan],
                'deliverables' => [
                    [
                        'title' => 'Speaker Flight Itinerary & Hotel Rooming Roster',
                        'description' => 'Confirm airport pickups, hotel check-in vouchers, and shuttle drivers.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -4,
                        'due_offset' => 8,
                        'skills' => ['external_and_office_coordination' => 4, 'logistics_arrangement' => 4],
                        'tasks' => [
                            [
                                'title' => 'Confirm Bancasi Airport Shuttle Drivers & Flight Tracker',
                                'description' => 'Assign driver contact info to each arriving international speaker.',
                                'status' => Task::STATUS_IN_PROGRESS,
                                'priority' => 'High',
                                'due_offset' => 3,
                                'requires_review' => true,
                                'assignees' => [$gabriel, $christian],
                                'subtasks' => [
                                    ['content' => 'Reserve 2 university vans', 'done' => true],
                                    ['content' => 'Share arrival manifest with Reception', 'done' => false],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'Local Partner Hotel Rate Agreements',
                        'description' => 'Negotiated institutional block rates for visiting academic delegates.',
                        'status' => Activity::STATUS_TO_DO,
                        'start_offset' => 7,
                        'due_offset' => 29,
                        'skills' => ['external_and_office_coordination' => 3],
                        'tasks' => [
                            [
                                'title' => 'Publish Recommended Delegate Hotel Guide Sheet',
                                'description' => 'Distance, promo code, and shuttle pickup map.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Low',
                                'due_offset' => 23,
                                'requires_review' => false,
                                'assignees' => [$joshua],
                                'subtasks' => [],
                            ],
                        ],
                    ],
                ],
            ],

            // 13. Food & Catering
            [
                'name' => 'Food & Catering',
                'description' => 'VIP banquet, AM/PM conference snacks, dietary accommodations, and meal coupon distribution.',
                'chair' => $patricia,
                'co_chair' => $angelica,
                'members' => [$maria, $sarah, $miguel],
                'deliverables' => [
                    [
                        'title' => 'Final Menu Selection, Halal/Dietary Audit & Tasting',
                        'description' => 'Approve two-day catering menus and dietary preference tallies.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -6,
                        'due_offset' => 5,
                        'skills' => ['logistics_arrangement' => 4, 'data_tabulation_and_summary' => 3],
                        'tasks' => [
                            [
                                'title' => 'Tally Halal, Vegetarian & Allergy Meal Counts from Roster',
                                'description' => 'Cross-check registration dietary responses for caterer dispatch.',
                                'status' => Task::STATUS_IN_PROGRESS,
                                'priority' => 'High',
                                'due_offset' => 3,
                                'requires_review' => true,
                                'assignees' => [$patricia, $maria],
                                'subtasks' => [
                                    ['content' => 'Extract dietary columns from registration sheet', 'done' => true],
                                    ['content' => 'Confirm VIP executive table menu', 'done' => false],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'Meal Stub Printing & Hydration Station Logistics',
                        'description' => 'Color-coded Day 1/2 meal stubs and water dispensers across halls.',
                        'status' => Activity::STATUS_TO_DO,
                        'start_offset' => 10,
                        'due_offset' => 31,
                        'skills' => ['logistics_arrangement' => 3],
                        'tasks' => [
                            [
                                'title' => 'Prepare Catering Distribution Schedule per Hall',
                                'description' => 'Prevent bottlenecks during noon lunch window.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Medium',
                                'due_offset' => 28,
                                'requires_review' => false,
                                'assignees' => [$sarah],
                                'subtasks' => [],
                            ],
                        ],
                    ],
                ],
            ],

            // 14. Evaluation & Feedback
            [
                'name' => 'Evaluation & Feedback',
                'description' => 'QR session evaluation instruments, ISO satisfaction metrics, and post-summit impact analytics.',
                'chair' => $maria,
                'co_chair' => $cuestas,
                'members' => [$angelica, $claire, $carlos],
                'deliverables' => [
                    [
                        'title' => 'ISO-Aligned QR Evaluation Survey & Gatekeeper Setup',
                        'description' => 'Configure digital feedback forms tied cleanly to e-certificate release.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -8,
                        'due_offset' => 4,
                        'skills' => ['data_tabulation_and_summary' => 4, 'criteria_and_evidence_review' => 4],
                        'tasks' => [
                            [
                                'title' => 'Validate Likert Evaluation Items Against CHED & ISO Standards',
                                'description' => 'Align speaker, venue, and technical session rating rubrics.',
                                'status' => Task::STATUS_UNDER_REVIEW,
                                'priority' => 'Medium',
                                'due_offset' => 2,
                                'requires_review' => true,
                                'assignees' => [$angelica, $claire],
                                'subtasks' => [
                                    ['content' => 'Draft 12-item Likert questionnaire', 'done' => true],
                                    ['content' => 'Pilot test QR redirect on mobile', 'done' => true],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'Post-Summit Impact Report & Sentiment Summary',
                        'description' => 'Automated summary charts compiled within 5 days after closing.',
                        'status' => Activity::STATUS_TO_DO,
                        'start_offset' => 25,
                        'due_offset' => 44,
                        'skills' => ['report_writing' => 4, 'data_tabulation_and_summary' => 4],
                        'tasks' => [
                            [
                                'title' => 'Build Automated Analytics Dashboard Workbook',
                                'description' => 'Pre-built pivot formulas for rapid closing-day reporting.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Low',
                                'due_offset' => 38,
                                'requires_review' => false,
                                'assignees' => [$carlos],
                                'subtasks' => [],
                            ],
                        ],
                    ],
                ],
            ],

            // 15. Peace & Order
            [
                'name' => 'Peace & Order',
                'description' => 'Campus security coordination, VIP vehicle escorts, crowd flow control, and medical standby.',
                'chair' => $joshua,
                'co_chair' => $paolo,
                'members' => [$kenneth, $miguel, $bryan],
                'deliverables' => [
                    [
                        'title' => 'Campus Security, First-Aid & Traffic Routing Clearance',
                        'description' => 'Deploy marshals, campus clinic standby, and VIP parking passes.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -5,
                        'due_offset' => 13,
                        'skills' => ['external_and_office_coordination' => 4, 'logistics_arrangement' => 3],
                        'tasks' => [
                            [
                                'title' => 'Submit Official Security & Medical Standby Request Memo',
                                'description' => 'Coordinate CarSU Safety Office and Red Cross youth volunteers.',
                                'status' => Task::STATUS_IN_PROGRESS,
                                'priority' => 'High',
                                'due_offset' => 7,
                                'requires_review' => true,
                                'assignees' => [$joshua, $bryan],
                                'subtasks' => [
                                    ['content' => 'Map VIP parking slots', 'done' => true],
                                    ['content' => 'Confirm ambulance/clinic shift hours', 'done' => false],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'Emergency Evacuation Briefing Cards',
                        'description' => 'Pre-session safety slide and marshal whistle protocol.',
                        'status' => Activity::STATUS_TO_DO,
                        'start_offset' => 12,
                        'due_offset' => 30,
                        'skills' => ['publicity_and_information_dissemination' => 3],
                        'tasks' => [
                            [
                                'title' => 'Prepare Auditorium Safety Orientation Slide',
                                'description' => '30-second exit route reminder for opening ceremony.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Low',
                                'due_offset' => 25,
                                'requires_review' => false,
                                'assignees' => [$miguel],
                                'subtasks' => [],
                            ],
                        ],
                    ],
                ],
            ],

            // 16. Reception & Ushers
            [
                'name' => 'Reception & Ushers',
                'description' => 'VIP welcoming party, stage floral lei pinning, hall ushering, and guestbook hosting.',
                'chair' => $sarah,
                'co_chair' => $angelica,
                'members' => [$patricia, $alyssa, $bea],
                'deliverables' => [
                    [
                        'title' => 'VIP Hospitality Protocol & Student Usher Training',
                        'description' => 'Assign VIP liaisons and brief 20 student ushers on seating etiquette.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -4,
                        'due_offset' => 14,
                        'skills' => ['program_hosting' => 4, 'presenting_and_responding_to_queries' => 4],
                        'tasks' => [
                            [
                                'title' => 'Assign VIP Liaison Ushers for International Keynote Guests',
                                'description' => 'Match bilingual student liaisons to visiting international delegates.',
                                'status' => Task::STATUS_IN_PROGRESS,
                                'priority' => 'Medium',
                                'due_offset' => 10,
                                'requires_review' => false,
                                'assignees' => [$sarah, $alyssa],
                                'subtasks' => [
                                    ['content' => 'Hold usher orientation workshop', 'done' => true],
                                    ['content' => 'Distribute VIP holding-room badges', 'done' => false],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'VIP Holding Lounge Preparation',
                        'description' => 'Stock holding room refreshments, guestbook, and name tent cards.',
                        'status' => Activity::STATUS_TO_DO,
                        'start_offset' => 15,
                        'due_offset' => 35,
                        'skills' => ['logistics_arrangement' => 3],
                        'tasks' => [
                            [
                                'title' => 'Prepare Calligraphic VIP Table Tent Cards',
                                'description' => 'Print verified dignitary names for front-row reserved seats.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Low',
                                'due_offset' => 33,
                                'requires_review' => false,
                                'assignees' => [$bea],
                                'subtasks' => [],
                            ],
                        ],
                    ],
                ],
            ],

            // 17. Awards, Tokens & Plaques (0% starter committee coverage)
            [
                'name' => 'Awards, Tokens & Plaques',
                'description' => 'Glass plaques for keynote speakers, hackathon medals, native Caraga tokens, and ribbon cutting.',
                'chair' => $alyssa,
                'co_chair' => null,
                'members' => [$kenneth, $patricia, $sarah],
                'deliverables' => [
                    [
                        'title' => 'Engraved Speaker Plaques & Native Token Packaging',
                        'description' => 'Order laser-etched glass plaques and local artisan gift boxes.',
                        'status' => Activity::STATUS_TO_DO,
                        'start_offset' => 2,
                        'due_offset' => 22,
                        'skills' => ['graphic_design_and_layout' => 3, 'logistics_arrangement' => 3],
                        'tasks' => [
                            [
                                'title' => 'Verify Laser Engraving Citations on 14 Speaker Plaques',
                                'description' => 'Zero typos check with Secretariat before fabrication.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'High',
                                'due_offset' => 15,
                                'requires_review' => true,
                                'assignees' => [$alyssa, $patricia],
                                'subtasks' => [
                                    ['content' => 'Confirm exact plaque citation wording', 'done' => false],
                                    ['content' => 'Approve artisan gift wrap sample', 'done' => false],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'Hackathon & Best Paper Award Stage Queue',
                        'description' => 'Organize trophy trays and stage handoff sequence.',
                        'status' => Activity::STATUS_TO_DO,
                        'start_offset' => 18,
                        'due_offset' => 39,
                        'skills' => ['event_and_activity_planning' => 3],
                        'tasks' => [
                            [
                                'title' => 'Sequence Best Paper & Hackathon Awardee Trays',
                                'description' => 'Align emcee script order with plaque numbers.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Low',
                                'due_offset' => 37,
                                'requires_review' => false,
                                'assignees' => [$kenneth],
                                'subtasks' => [],
                            ],
                        ],
                    ],
                ],
            ],

            // 18. Sponsorship & Resource Generation (Completed deliverable)
            [
                'name' => 'Sponsorship & Resource Generation',
                'description' => 'Industry partner outreach, sponsorship tiers, MOA endorsements, and exhibitor packages.',
                'chair' => $carlos,
                'co_chair' => $abao,
                'members' => [$dellosa, $dianne, $christian],
                'deliverables' => [
                    [
                        'title' => 'Industry Partner Prospectus & Tiered MOA Packages',
                        'description' => 'Platinum/Gold/Silver sponsorship kit and initial partner sign-ups.',
                        'status' => Activity::STATUS_COMPLETED,
                        'start_offset' => -19,
                        'due_offset' => -1,
                        'skills' => ['official_correspondence' => 4, 'external_and_office_coordination' => 4],
                        'tasks' => [
                            [
                                'title' => 'Secure Signed Platinum & Gold Tech Partner Commitments',
                                'description' => 'Lock 4 regional IT industry sponsors and startup booth packages.',
                                'status' => Task::STATUS_COMPLETED,
                                'priority' => 'High',
                                'due_offset' => -2,
                                'requires_review' => true,
                                'attach_mov' => true,
                                'assignees' => [$carlos, $dianne],
                                'subtasks' => [
                                    ['content' => 'Deliver sponsor deck to 12 partner firms', 'done' => true],
                                    ['content' => 'Collect high-res sponsor vector logos', 'done' => true],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'Sponsor Booth Deliverables & Stage Acknowledgement Audit',
                        'description' => 'Verify every sponsor benefit is delivered across media and stage.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => 1,
                        'due_offset' => 27,
                        'skills' => ['criteria_and_evidence_review' => 3],
                        'tasks' => [
                            [
                                'title' => 'Reconcile Sponsor Logo Tiers with Design Committee',
                                'description' => 'Double-check Platinum vs Gold sizing on tarpaulins and LED.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Medium',
                                'due_offset' => 14,
                                'requires_review' => false,
                                'assignees' => [$dianne],
                                'subtasks' => [],
                            ],
                        ],
                    ],
                ],
            ],

            // 19. Cultural & Performances (0% starter committee coverage)
            [
                'name' => 'Cultural & Performances',
                'description' => 'Opening cultural numbers, university choral/dance coordination, and closing fellowship showcase.',
                'chair' => $miguel,
                'co_chair' => null,
                'members' => [$sarah, $mark, $joshua],
                'deliverables' => [
                    [
                        'title' => 'Opening Ceremony Cultural Showcase Lineup',
                        'description' => 'Select Caraga cultural dance, national anthem choir, and music cues.',
                        'status' => Activity::STATUS_TO_DO,
                        'start_offset' => 3,
                        'due_offset' => 24,
                        'skills' => ['event_and_activity_planning' => 3, 'program_hosting' => 3],
                        'tasks' => [
                            [
                                'title' => 'Audition & Schedule CCIS Student Cultural Troupe Numbers',
                                'description' => 'Confirm rehearsal dates and audio track submission to Technical.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Medium',
                                'due_offset' => 20,
                                'requires_review' => true,
                                'assignees' => [$miguel, $sarah],
                                'subtasks' => [
                                    ['content' => 'Book auditorium rehearsal slot', 'done' => false],
                                    ['content' => 'Collect lossless MP3 backing tracks', 'done' => false],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'Stage Dress Rehearsal & Cue Synchronization',
                        'description' => 'Full technical run-through with Emcees and AV switchers.',
                        'status' => Activity::STATUS_TO_DO,
                        'start_offset' => 25,
                        'due_offset' => 41,
                        'skills' => ['event_technical_support' => 3],
                        'tasks' => [
                            [
                                'title' => 'Submit Performance Stage Lighting & Entrance Cues',
                                'description' => 'Coordinate entrances with Technical & Organizing Chairs.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Low',
                                'due_offset' => 39,
                                'requires_review' => false,
                                'assignees' => [$joshua],
                                'subtasks' => [],
                            ],
                        ],
                    ],
                ],
            ],

            // 20. International Engagement (Co-Chaired at Event level + Dual-role Chair Japitana)
            [
                'name' => 'International Engagement',
                'description' => 'ASEAN/international university partner liaison, virtual keynote coordination, and cross-border MOU.',
                'chair' => $japitana,
                'co_chair' => $dellosa,
                'members' => [$juan, $claire, $cuestas, $john],
                'deliverables' => [
                    [
                        'title' => 'International Partner University Delegation & MOU Signing',
                        'description' => 'Coordinate visiting partner universities from Malaysia, Japan, and Singapore.',
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'start_offset' => -11,
                        'due_offset' => 3,
                        'skills' => ['external_and_office_coordination' => 4, 'official_correspondence' => 4],
                        'tasks' => [
                            [
                                'title' => 'Confirm Virtual Tech Check with ASEAN Partner Keynotes',
                                'description' => 'Verify timezone conversions, slide deck backups, and bio pronunciations.',
                                'status' => Task::STATUS_UNDER_REVIEW,
                                'priority' => 'Urgent',
                                'due_offset' => 1,
                                'requires_review' => true,
                                'assignees' => [$japitana, $john],
                                'subtasks' => [
                                    ['content' => 'Run timezone-verified calendar invites', 'done' => true],
                                    ['content' => 'Archive backup speaker slide decks', 'done' => true],
                                ],
                                'landmark' => 'intl_approaching_deadline_task',
                            ],
                            [
                                'title' => 'Finalize Draft Ceremonial Academic MOU Documents',
                                'description' => 'Legal office clearance for ceremonial MOU exchange during Plenary 2.',
                                'status' => Task::STATUS_IN_PROGRESS,
                                'priority' => 'High',
                                'due_offset' => 6,
                                'requires_review' => true,
                                'assignees' => [$juan, $claire],
                                'subtasks' => [
                                    ['content' => 'Review partner institution signatory blocks', 'done' => true],
                                    ['content' => 'Bind ceremonial leatherette folders', 'done' => false],
                                ],
                            ],
                        ],
                    ],
                    [
                        'title' => 'International Research Track Paper Indexing Brief',
                        'description' => 'Coordinate peer-review assignments and proceedings metadata.',
                        'status' => Activity::STATUS_TO_DO,
                        'start_offset' => 12,
                        'due_offset' => 37,
                        'skills' => ['criteria_and_evidence_review' => 4, 'report_writing' => 4],
                        'tasks' => [
                            [
                                'title' => 'Compile International Track Reviewer Roster & Abstracts',
                                'description' => 'Assign 2 blind reviewers per accepted international paper.',
                                'status' => Task::STATUS_TO_DO,
                                'priority' => 'Medium',
                                'due_offset' => 30,
                                'requires_review' => false,
                                'assignees' => [$dellosa],
                                'subtasks' => [],
                            ],
                        ],
                    ],
                ],
            ],
        ];

        return $this->enrichDeliverableVariety($blueprints, $u);
    }

    /**
     * Expand showcase committees with 4, 8, and 10 deliverables and multi-task breakdowns
     * so committee & deliverable progress bars span 0%, 25%, 50%, 75%, and 100%.
     *
     * @param  array<int, array<string, mixed>>  $blueprints
     * @param  array<string, User>  $u
     * @return array<int, array<string, mixed>>
     */
    private function enrichDeliverableVariety(array $blueprints, array $u): array
    {
        $catalog = [
            'Steering' => [
                ['title' => 'Executive Opening Plenary Program Alignment', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -14, 'due' => -3],
                ['title' => 'Cluster Head TOR & Escalation Charter', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -12, 'due' => -2],
            ],
            'Organizing' => [
                ['title' => 'VIP Holding & Green Room Flow Chart', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -15, 'due' => -3],
                ['title' => 'Parallel Track Session Chairs Orientation', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -12, 'due' => -2],
                ['title' => 'Breakout Room Bell & Timer Protocol', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -10, 'due' => -1],
                ['title' => 'Exhibition & Startup Pitch Stage Queue', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 75, 'start' => -6, 'due' => 2],
                ['title' => 'Inter-Hall Transit & Student Guide Map', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 50, 'start' => -4, 'due' => 5],
                ['title' => 'Hackathon 24-Hour Judging Rubrics Pack', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 25, 'start' => -2, 'due' => 9],
                ['title' => 'Plenary Q&A Slido & Moderator Roster', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 25, 'start' => 1, 'due' => 15],
                ['title' => 'Closing Ceremony Awards Transition Script', 'status' => Activity::STATUS_TO_DO, 'pct' => 0, 'start' => 10, 'due' => 31],
            ],
            'Secretariat & Invitation' => [
                ['title' => 'CHED Regional Director Endorsement Follow-Up', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -16, 'due' => -4],
                ['title' => 'University President Invitation & Protocol Packet', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 75, 'start' => -8, 'due' => 2],
                ['title' => 'Academic Partner Schools RSVP Confirmation Log', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 50, 'start' => -6, 'due' => 4],
                ['title' => 'Industry Panelists NDA & Slide Clearance Slips', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 25, 'start' => -3, 'due' => 8],
                ['title' => 'Official Master Attendance Signatory Sheets', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 75, 'start' => -2, 'due' => 11],
                ['title' => 'Post-Event Appreciation Letters Batch Preparation', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 25, 'start' => 4, 'due' => 24],
                ['title' => 'Proceedings Abstract Copyright Release Binder', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 50, 'start' => 6, 'due' => 29],
                ['title' => 'Terminal S.O. Compliance Accomplishment Matrix', 'status' => Activity::STATUS_TO_DO, 'pct' => 0, 'start' => 14, 'due' => 40],
            ],
            'Registration & Certificates' => [
                ['title' => 'Early-Bird Institutional Registration Audit', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -15, 'due' => -2],
                ['title' => 'Walk-In Registration & Kit Redemption Lane', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 75, 'start' => -4, 'due' => 14],
            ],
            'Program, Graphic Design & Website' => [
                ['title' => 'Keynote Speaker Social Announcement Cards Pack', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -18, 'due' => -6],
                ['title' => 'Summit Official Vector Identity & Color Spec Guide', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -17, 'due' => -5],
                ['title' => 'Sponsor Exhibition Booth Pull-Up Banner Templates', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -14, 'due' => -3],
                ['title' => 'Hackathon Mechanic Posters & Digital Flyers', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -12, 'due' => -2],
                ['title' => 'Certificate & Plaque Typography Proofs', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -10, 'due' => -1],
                ['title' => 'Printable Souvenir Program Magazine Layout', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 75, 'start' => -5, 'due' => 5],
                ['title' => 'Mobile Schedule PWA Offline Agenda View', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 50, 'start' => -2, 'due' => 12],
                ['title' => 'Post-Event Digital Proceedings Cover Design', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 25, 'start' => 6, 'due' => 30],
            ],
            'Technical & Multimedia' => [
                ['title' => 'Audio Rack & Backup UPS Load Certification', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -16, 'due' => -4],
                ['title' => 'Multi-Camera HDMI Fiber Cabling Diagram', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -14, 'due' => -3],
                ['title' => 'Opening Teaser Countdown Motion Graphic Video', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -13, 'due' => -2],
                ['title' => 'Breakout Rooms Projector & Dongle Inventory', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -11, 'due' => -1],
                ['title' => 'Dedicated Summit Wi-Fi VLAN Provisioning', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -9, 'due' => 0],
                ['title' => 'Speaker Clicker & Countdown Clock Synchronization', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -8, 'due' => 1],
            ],
            'Social Media & Documentation' => [
                ['title' => 'Official Save-the-Date Teaser Campaign', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -19, 'due' => -8],
                ['title' => 'Call for Papers & Abstracts Promo Blast', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -16, 'due' => -5],
                ['title' => 'Hackathon Registration Reels Series', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -13, 'due' => -3],
                ['title' => 'University Radio & Press Advisory Release', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -11, 'due' => -2],
                ['title' => 'Industry Partner Spotlight Threads', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -9, 'due' => -1],
                ['title' => 'Student Org Repost & Ambassador Kit', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -7, 'due' => 0],
            ],
            'Venue & Hall Preparation' => [
                ['title' => 'Main Hall HVAC & Acoustic Inspection Log', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -15, 'due' => -4],
                ['title' => 'Breakout Classrooms Projector Screen Check', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -13, 'due' => -2],
                ['title' => 'Registration Lobby Stanchion & Queue Barriers', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 75, 'start' => -5, 'due' => 4],
                ['title' => 'Press & Speaker Holding Room Furnishing', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 50, 'start' => -3, 'due' => 9],
                ['title' => 'Hackathon Overnight Power Strip Grid', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 50, 'start' => -1, 'due' => 14],
                ['title' => 'VIP Banquet Hall Table Setting Blueprint', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 25, 'start' => 2, 'due' => 19],
                ['title' => 'Storage Room & Kit Staging Lockers Setup', 'status' => Activity::STATUS_TO_DO, 'pct' => 0, 'start' => 8, 'due' => 27],
                ['title' => 'Accessibility Ramp & Directional Cones Placement', 'status' => Activity::STATUS_TO_DO, 'pct' => 0, 'start' => 12, 'due' => 33],
            ],
            'Stage Decoration & Tarpaulin' => [
                ['title' => 'Campus Main Gate Welcome Arch Tarpaulin', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -14, 'due' => -2],
                ['title' => 'Photo-Wall & Media Step-and-Repeat Backdrop', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 75, 'start' => -2, 'due' => 15],
            ],
            'Finance' => [
                ['title' => 'Institutional Trust Fund Transfer Authorization', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -16, 'due' => -3],
                ['title' => 'Delegate Registration Fee Payment Gateway Reconciliation', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 25, 'start' => 1, 'due' => 22],
            ],
            'Procurement & Acquisition' => [
                ['title' => 'Plaques, Medals & Certificates Paper Procurement', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -15, 'due' => -3],
                ['title' => 'AV Cables, Adapters & Battery Emergency Batch', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -12, 'due' => -2],
                ['title' => 'VIP Token Gift Boxes & Packaging PO', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -9, 'due' => -1],
            ],
            'Accommodation & Transportation' => [
                ['title' => 'Confirmed Hotel Reservation Vouchers Batch 1', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -14, 'due' => -3],
                ['title' => 'VIP Campus Shuttle Standby Driver Matrix', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -10, 'due' => -1],
            ],
            'Food & Catering' => [
                ['title' => 'Accredited Caterer Canvass & Food Safety Permits', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -15, 'due' => -4],
                ['title' => 'Breakout Coffee & Pastry Refreshments Service Plan', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 75, 'start' => -1, 'due' => 16],
            ],
            'Evaluation & Feedback' => [
                ['title' => 'Baseline Pre-Summit Delegate Expectations Survey', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -14, 'due' => -3],
                ['title' => 'Automated QR Feedback Gatekeeper Link Verification', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 25, 'start' => 2, 'due' => 18],
            ],
            'Peace & Order' => [
                ['title' => 'Gate Vehicle Entry Sticker Quota Roster', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 25, 'start' => 1, 'due' => 18],
                ['title' => 'Hall Crowd Capacity & Fire Exit Clearance', 'status' => Activity::STATUS_TO_DO, 'pct' => 0, 'start' => 8, 'due' => 26],
            ],
            'Reception & Ushers' => [
                ['title' => 'Official Student Ushers Uniform & Schedule Roster', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -12, 'due' => -2],
                ['title' => 'Opening Ceremony Lei Pinning & Emcee Cue Alignment', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 75, 'start' => 2, 'due' => 21],
            ],
            'Awards, Tokens & Plaques' => [
                ['title' => 'Hackathon Gold/Silver/Bronze Medallion Proofing', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 25, 'start' => -2, 'due' => 14],
                ['title' => 'VIP Token Wrapping & Label Tagging Batch', 'status' => Activity::STATUS_TO_DO, 'pct' => 0, 'start' => 12, 'due' => 34],
            ],
            'Sponsorship & Resource Generation' => [
                ['title' => 'Exhibitor Booth Slot Allocation & Billing Statements', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -15, 'due' => -3],
                ['title' => 'Partner Logo Usage Approvals & Kit Inserts', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -10, 'due' => -1],
                ['title' => 'Co-Presentor Stage Branding Sign-Offs', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -8, 'due' => 0],
            ],
            'Cultural & Performances' => [
                ['title' => 'National Anthem Choral Arrangement & Pitch Test', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 50, 'start' => -2, 'due' => 16],
                ['title' => 'Closing Fellowship Acoustic Band Booking', 'status' => Activity::STATUS_TO_DO, 'pct' => 0, 'start' => 10, 'due' => 32],
            ],
            'International Engagement' => [
                ['title' => 'ASEAN University Invitation Endorsement Letters', 'status' => Activity::STATUS_COMPLETED, 'pct' => 100, 'start' => -16, 'due' => -4],
                ['title' => 'International Keynote Timezone & Moderator Pairing', 'status' => Activity::STATUS_IN_PROGRESS, 'pct' => 75, 'start' => -1, 'due' => 14],
            ],
        ];

        $pctTaskPlans = [
            0 => [Task::STATUS_TO_DO, Task::STATUS_TO_DO, Task::STATUS_TO_DO, Task::STATUS_TO_DO],
            25 => [Task::STATUS_COMPLETED, Task::STATUS_IN_PROGRESS, Task::STATUS_TO_DO, Task::STATUS_TO_DO],
            50 => [Task::STATUS_COMPLETED, Task::STATUS_COMPLETED, Task::STATUS_IN_PROGRESS, Task::STATUS_UNDER_REVIEW],
            75 => [Task::STATUS_COMPLETED, Task::STATUS_COMPLETED, Task::STATUS_COMPLETED, Task::STATUS_IN_PROGRESS],
            100 => [Task::STATUS_COMPLETED, Task::STATUS_COMPLETED, Task::STATUS_COMPLETED, Task::STATUS_COMPLETED],
        ];

        $stepVerbs = [
            'Draft initial specification and requirements checklist',
            'Coordinate stakeholder inputs and peer validation',
            'Compile supporting verification documents & MOVs',
            'Finalize sign-off and publish committee output',
        ];

        foreach ($blueprints as &$bp) {
            // Upgrade Procurement & Acquisition starter second deliverable to Completed so 2 full committees reach 100%
            if ($bp['name'] === 'Procurement & Acquisition') {
                $bp['deliverables'][1]['status'] = Activity::STATUS_COMPLETED;
                $bp['deliverables'][1]['due_offset'] = -1;
                $bp['deliverables'][1]['tasks'][0]['status'] = Task::STATUS_COMPLETED;
                $bp['deliverables'][1]['tasks'][0]['due_offset'] = -1;
                $bp['deliverables'][1]['tasks'][0]['attach_mov'] = true;
            }
            if ($bp['name'] === 'Sponsorship & Resource Generation') {
                $bp['deliverables'][1]['status'] = Activity::STATUS_COMPLETED;
                $bp['deliverables'][1]['due_offset'] = 0;
                $bp['deliverables'][1]['tasks'][0]['status'] = Task::STATUS_COMPLETED;
                $bp['deliverables'][1]['tasks'][0]['due_offset'] = 0;
                $bp['deliverables'][1]['tasks'][0]['attach_mov'] = true;
            }

            // Ensure existing single-task deliverables with In Progress get 4 tasks for 25%/50%/75% variety
            foreach ($bp['deliverables'] as &$existingDeliv) {
                if (count($existingDeliv['tasks']) === 1 && $existingDeliv['status'] === Activity::STATUS_IN_PROGRESS) {
                    $baseDue = $existingDeliv['tasks'][0]['due_offset'];
                    $memberPool = array_values($bp['members']);
                    $assigneeAlt = $memberPool[0] ?? $bp['chair'];
                    $assigneeAlt2 = $memberPool[1] ?? $assigneeAlt;
                    $existingDeliv['tasks'][] = [
                        'title' => "Verify Preliminary Inputs: {$existingDeliv['title']}",
                        'description' => 'Completed baseline verification item contributing partial progress.',
                        'status' => Task::STATUS_COMPLETED,
                        'priority' => 'Medium',
                        'due_offset' => $baseDue - 3,
                        'requires_review' => false,
                        'assignees' => [$assigneeAlt],
                        'subtasks' => [
                            ['content' => 'Prepare baseline sheet', 'done' => true],
                            ['content' => 'Confirm accuracy with Chair', 'done' => true],
                        ],
                    ];
                    $existingDeliv['tasks'][] = [
                        'title' => "Peer Validation Check: {$existingDeliv['title']}",
                        'description' => 'Cross-check deliverables against summit standards.',
                        'status' => Task::STATUS_TO_DO,
                        'priority' => 'Low',
                        'due_offset' => $baseDue + 2,
                        'requires_review' => false,
                        'assignees' => [$assigneeAlt2],
                        'subtasks' => [],
                    ];
                    $existingDeliv['tasks'][] = [
                        'title' => "Final Consolidation Sign-Off: {$existingDeliv['title']}",
                        'description' => 'Assemble final MOV proof for completion.',
                        'status' => Task::STATUS_IN_PROGRESS,
                        'priority' => 'Medium',
                        'due_offset' => $baseDue + 4,
                        'requires_review' => true,
                        'assignees' => [$assigneeAlt, $assigneeAlt2],
                        'subtasks' => [],
                    ];
                }
            }
            unset($existingDeliv);

            $extras = $catalog[$bp['name']] ?? [];
            $pool = array_values($bp['members']);
            $poolCount = max(1, count($pool));

            foreach ($extras as $extraIdx => $spec) {
                $statuses = $pctTaskPlans[$spec['pct']];
                $tasks = [];
                foreach ($statuses as $tIdx => $tStatus) {
                    $assigneeA = $pool[($extraIdx + $tIdx) % $poolCount];
                    $assigneeB = $pool[($extraIdx + $tIdx + 1) % $poolCount];
                    $taskAssignees = ($tIdx % 2 === 0 && $assigneeA->id !== $assigneeB->id)
                        ? [$assigneeA, $assigneeB]
                        : [$assigneeA];

                    $tasks[] = [
                        'title' => "{$spec['title']} — Phase " . ($tIdx + 1),
                        'description' => $stepVerbs[$tIdx] . " for {$spec['title']}.",
                        'status' => $tStatus,
                        'priority' => $tIdx === 0 ? 'High' : ($tIdx === 3 ? 'Low' : 'Medium'),
                        'due_offset' => $spec['due'] - (3 - $tIdx),
                        'requires_review' => $tIdx === 3 || $tStatus === Task::STATUS_UNDER_REVIEW,
                        'attach_mov' => $tStatus === Task::STATUS_COMPLETED && $tIdx === 3,
                        'assignees' => $taskAssignees,
                        'subtasks' => $tIdx === 0 ? [
                            ['content' => 'Complete initial draft checklist', 'done' => $tStatus === Task::STATUS_COMPLETED],
                            ['content' => 'Confirm committee chair review', 'done' => $tStatus === Task::STATUS_COMPLETED],
                        ] : [],
                    ];
                }

                $bp['deliverables'][] = [
                    'title' => $spec['title'],
                    'description' => "Milestone deliverable package for {$bp['name']}: {$spec['title']}.",
                    'status' => $spec['status'],
                    'start_offset' => $spec['start'],
                    'due_offset' => $spec['due'],
                    'skills' => [],
                    'tasks' => $tasks,
                ];
            }
        }
        unset($bp);

        return $blueprints;
    }

    /**
     * Provision Event Chat, all 20 Committee Chats, and showcase Direct Messages idempotently.
     *
     * @param  array<string, Committee>  $committeesByName
     * @param  array<string, User>  $users
     * @return array{event_chat: Chat, committee_chat: Chat, dm_chat: Chat, total_chats: int, total_messages: int}
     */
    private function seedShowcaseChats(
        Project $project,
        array $committeesByName,
        array $users,
        User $chairperson,
        User $coChair1,
        User $coChair2,
        User $dualChair
    ): array {
        $chatService = app(ChatProvisioningService::class);
        $totalChats = 0;
        $totalMessages = 0;

        // 1. Event Leadership Chat
        $eventChat = $chatService->getOrCreateEventChat($project);
        $totalChats++;

        $eventMessages = [
            [$chairperson, 'Welcome to the LIKHA Summit 2026 Leadership Channel. Please pin S.O. No. 821 and check your committee deadlines on the Gantt tab.'],
            [$coChair1, 'Steering charter is finalized and shared event-wide under Files / Shared MOVs for all 20 committees to reference.'],
            [$coChair2, 'International Engagement has confirmed ASEAN partner keynote timeslots; tech check is lined up this week.'],
            [$dualChair, 'Secretariat roster is synced and the S.O. PDF is ready. Reminder to check any returned deliverables for revision notes.'],
        ];
        foreach ($eventMessages as [$sender, $body]) {
            Message::firstOrCreate(
                ['chat_id' => $eventChat->id, 'sender_id' => $sender->id, 'body' => $body],
                ['type' => Message::TYPE_TEXT]
            );
            $totalMessages++;
        }

        // 2. Provision all 20 Committee Chats & seed active committee conversations
        $committeeConversations = [
            'Steering' => [
                [$coChair1, 'Finance and Charter baselines are now green. Dr. Jayoma, your welcome address brief is ready in Deliverables.'],
                [$chairperson, 'Noted, Roland! I will upload my welcome remarks outline before Friday.'],
            ],
            'Secretariat & Invitation' => [
                [$dualChair, 'Juan and Alyssa, please check the returned International Panelist invitation task—Page 2 letterhead dates need updating.'],
                [$users['juan.delacruz@carsu.edu.ph'], 'On it, Ma’am Lena! Revising Page 2 today and uploading the updated endorsement scan.'],
                [$users['alyssa.valdez@carsu.edu.ph'], 'Speaker acceptance slips and headshots are uploaded and shared event-wide!'],
            ],
            'Program, Graphic Design & Website' => [
                [$users['dianne.ramos@carsu.edu.ph'], 'Brand kit is live in Shared Files. Carlos, the microsite looks super crisp!'],
                [$users['carlos.yulo@carsu.edu.ph'], 'Submitted the microsite task for review! Let me know if we need extra breakout schedule tabs.'],
                [$dualChair, 'Currently proofreading the booklet copy against the official special order names.'],
            ],
            'Technical & Multimedia' => [
                [$users['john.garcia@carsu.edu.ph'], 'Main auditorium mixer and wireless lapel channels passed audit; diagram uploaded as event-wide MOV.'],
                [$users['carlos.yulo@carsu.edu.ph'], 'Running Zoom-to-LED bridge stress test tomorrow afternoon.'],
            ],
            'Finance' => [
                [$users['christian.bautista@carsu.edu.ph'], 'Line-item budget v1.0 approved and shared across all committees.'],
                [$users['alyssa.valdez@carsu.edu.ph'], 'Speaker honorarium checklist submitted for Finance Chair approval.'],
            ],
            'International Engagement' => [
                [$coChair2, 'Dr. Jayoma and Engr. Dellosa, ASEAN partner slide backups are uploaded for your review.'],
                [$users['jeffrey.dellosa@carsu.edu.ph'], 'Looks solid. Ready for Ceremonial MOU verification next.'],
            ],
        ];

        $sampleCommitteeChat = null;
        foreach ($committeesByName as $cName => $committee) {
            $cChat = $chatService->getOrCreateCommitteeChat($project, $committee);
            $totalChats++;
            if ($cName === 'Secretariat & Invitation') {
                $sampleCommitteeChat = $cChat;
            }
            if (isset($committeeConversations[$cName])) {
                foreach ($committeeConversations[$cName] as [$sender, $body]) {
                    Message::firstOrCreate(
                        ['chat_id' => $cChat->id, 'sender_id' => $sender->id, 'body' => $body],
                        ['type' => Message::TYPE_TEXT]
                    );
                    $totalMessages++;
                }
            }
        }

        // 3. Direct Messages
        $dm1 = $chatService->getOrCreateDirectChat($project, $chairperson, $dualChair);
        $dm2 = $chatService->getOrCreateDirectChat($project, $chairperson, $coChair1);
        $dm3 = $chatService->getOrCreateDirectChat($project, $dualChair, $users['juan.delacruz@carsu.edu.ph']);
        $totalChats += 3;

        $dmThreads = [
            [$dm1, $chairperson, 'Hi Lena, thanks for handling both Secretariat and Program copy review—let me know if Steering needs anything.'],
            [$dm1, $dualChair, 'Always happy to help, Dean! Once the Page 2 letterhead update is resubmitted, all Secretariat invites will be 100% locked.'],
            [$dm2, $coChair1, 'Dean Jayoma, Finance & Steering baselines are ready whenever you want to inspect the dashboard overview.'],
            [$dm3, $users['juan.delacruz@carsu.edu.ph'], 'Ma’am Lena, updated invitation PDF will be ready in 30 minutes!'],
        ];
        foreach ($dmThreads as [$chat, $sender, $body]) {
            Message::firstOrCreate(
                ['chat_id' => $chat->id, 'sender_id' => $sender->id, 'body' => $body],
                ['type' => Message::TYPE_TEXT]
            );
            $totalMessages++;
        }

        return [
            'event_chat' => $eventChat,
            'committee_chat' => $sampleCommitteeChat ?? $eventChat,
            'dm_chat' => $dm1,
            'total_chats' => $totalChats,
            'total_messages' => $totalMessages,
        ];
    }

    /**
     * Seed persistent database notifications covering all 6 Inbox/Notification filter categories:
     * Assignment, Deadline, Submission, Review, Completion, and Messages.
     *
     * @param  array<string, array{committee: Committee, activity: Activity, task: Task}>  $landmarks
     * @param  array<string, User>  $users
     * @param  array{event_chat: Chat, committee_chat: Chat, dm_chat: Chat}  $chatStats
     */
    private function seedShowcaseNotifications(
        Project $project,
        array $landmarks,
        array $users,
        array $chatStats
    ): int {
        $chairperson = $users['jaymer.jayoma@carsu.edu.ph'];
        $coChair1 = $users['roland.abao@carsu.edu.ph'];
        $dualChair = $users['mariaelena.cuestas@carsu.edu.ph'];
        $juan = $users['juan.delacruz@carsu.edu.ph'];
        $carlos = $users['carlos.yulo@carsu.edu.ph'];

        $steerCharter = $landmarks['steering_charter_completed'];
        $chairTask = $landmarks['chairperson_dual_role_task'];
        $cuestasOwn = $landmarks['cuestas_own_committee_task'];
        $cuestasMember = $landmarks['cuestas_dual_role_member_task'];
        $returnedItem = $landmarks['secretariat_returned_task'];
        $underReviewItem = $landmarks['secretariat_under_review_task'];
        $carlosReviewItem = $landmarks['carlos_under_review_task'];
        $intlItem = $landmarks['intl_approaching_deadline_task'];

        $actUrl = fn (array $item) => route('projects.committees.activities.show', [
            'project' => $project->id,
            'committee' => $item['committee']->id,
            'activity' => $item['activity']->id,
        ]);

        // Seed all 6 filter categories cleanly for primary demo users
        $entries = [
            // Chairperson (Jaymer Jayoma) - sees Assignment, Deadline, Submission, Review, Completion, Messages
            [
                'user' => $chairperson,
                'key' => 'likha_chair_assign',
                'type' => \App\Notifications\TaskAssignedNotification::class,
                'read' => false,
                'hours_ago' => 2,
                'data' => [
                    'notification_type' => 'task_assigned',
                    'title' => 'Task Assigned',
                    'message' => "You have been assigned to task '{$chairTask['task']->title}' in Steering.",
                    'task_id' => $chairTask['task']->id,
                    'project' => ['id' => $project->id, 'title' => $project->title],
                    'committee' => ['id' => $chairTask['committee']->id, 'name' => $chairTask['committee']->name],
                    'activity' => ['id' => $chairTask['activity']->id, 'title' => $chairTask['activity']->title],
                    'action_url' => $actUrl($chairTask),
                ],
            ],
            [
                'user' => $chairperson,
                'key' => 'likha_chair_deadline',
                'type' => \App\Notifications\TaskDeadlineApproachingNotification::class,
                'read' => false,
                'hours_ago' => 4,
                'data' => [
                    'notification_type' => 'task_deadline_approaching',
                    'title' => 'Deadline Approaching',
                    'message' => "Task '{$chairTask['task']->title}' is due in 2 days.",
                    'task_id' => $chairTask['task']->id,
                    'days_remaining' => 2,
                    'project' => ['id' => $project->id, 'title' => $project->title],
                    'committee' => ['id' => $chairTask['committee']->id, 'name' => $chairTask['committee']->name],
                    'activity' => ['id' => $chairTask['activity']->id, 'title' => $chairTask['activity']->title],
                    'action_url' => $actUrl($chairTask),
                ],
            ],
            [
                'user' => $chairperson,
                'key' => 'likha_chair_submission',
                'type' => \App\Notifications\TaskSubmittedForReviewNotification::class,
                'read' => false,
                'hours_ago' => 5,
                'data' => [
                    'notification_type' => 'task_submitted_for_review',
                    'title' => 'Task Submitted for Review',
                    'message' => "{$coChair1->name} cluster submitted '{$intlItem['task']->title}' for review.",
                    'task_id' => $intlItem['task']->id,
                    'project' => ['id' => $project->id, 'title' => $project->title],
                    'committee' => ['id' => $intlItem['committee']->id, 'name' => $intlItem['committee']->name],
                    'activity' => ['id' => $intlItem['activity']->id, 'title' => $intlItem['activity']->title],
                    'action_url' => $actUrl($intlItem),
                ],
            ],
            [
                'user' => $chairperson,
                'key' => 'likha_chair_review',
                'type' => \App\Notifications\TaskReviewedNotification::class,
                'read' => true,
                'hours_ago' => 14,
                'data' => [
                    'notification_type' => 'task_reviewed',
                    'title' => 'Task Returned for Revision',
                    'message' => "Secretariat task '{$returnedItem['task']->title}' was returned for revision.",
                    'status' => Task::STATUS_RETURNED,
                    'feedback' => 'Update Page 2 letterhead dates.',
                    'task_id' => $returnedItem['task']->id,
                    'project' => ['id' => $project->id, 'title' => $project->title],
                    'action_url' => $actUrl($returnedItem),
                ],
            ],
            [
                'user' => $chairperson,
                'key' => 'likha_chair_completion',
                'type' => \App\Notifications\TaskReviewedNotification::class,
                'read' => true,
                'hours_ago' => 26,
                'data' => [
                    'notification_type' => 'task_reviewed',
                    'title' => 'Task Approved',
                    'message' => "'{$steerCharter['task']->title}' was completed and shared event-wide.",
                    'status' => Task::STATUS_COMPLETED,
                    'task_id' => $steerCharter['task']->id,
                    'project' => ['id' => $project->id, 'title' => $project->title],
                    'action_url' => $actUrl($steerCharter),
                ],
            ],
            [
                'user' => $chairperson,
                'key' => 'likha_chair_msg',
                'type' => \App\Notifications\NewChatMessageNotification::class,
                'read' => false,
                'hours_ago' => 1,
                'data' => [
                    'type' => 'chat_message',
                    'chat_id' => $chatStats['dm_chat']->id,
                    'chat_type' => Chat::TYPE_DIRECT,
                    'project_id' => $project->id,
                    'sender_id' => $dualChair->id,
                    'sender_name' => $dualChair->name,
                    'title' => "Direct Message from {$dualChair->name}",
                    'body' => 'Once Page 2 letterhead is resubmitted, all Secretariat invites will be 100% locked.',
                    'url' => route('messages.index', [
                        'projectId' => $project->id,
                        'conversation' => $chatStats['dm_chat']->id,
                    ]),
                ],
            ],

            // Dual-role Committee Chair (Engr. Maria Elena Cuestas) - all 6 categories
            [
                'user' => $dualChair,
                'key' => 'likha_cuestas_assign',
                'type' => \App\Notifications\TaskAssignedNotification::class,
                'read' => false,
                'hours_ago' => 3,
                'data' => [
                    'notification_type' => 'task_assigned',
                    'title' => 'Task Assigned',
                    'message' => "You were assigned '{$cuestasMember['task']->title}' in Program, Graphic Design & Website.",
                    'task_id' => $cuestasMember['task']->id,
                    'project' => ['id' => $project->id, 'title' => $project->title],
                    'committee' => ['id' => $cuestasMember['committee']->id, 'name' => $cuestasMember['committee']->name],
                    'activity' => ['id' => $cuestasMember['activity']->id, 'title' => $cuestasMember['activity']->title],
                    'action_url' => $actUrl($cuestasMember),
                ],
            ],
            [
                'user' => $dualChair,
                'key' => 'likha_cuestas_deadline',
                'type' => \App\Notifications\TaskDeadlineApproachingNotification::class,
                'read' => false,
                'hours_ago' => 5,
                'data' => [
                    'notification_type' => 'task_deadline_approaching',
                    'title' => 'Deadline Approaching',
                    'message' => "Your Secretariat task '{$cuestasOwn['task']->title}' is due tomorrow.",
                    'task_id' => $cuestasOwn['task']->id,
                    'days_remaining' => 1,
                    'project' => ['id' => $project->id, 'title' => $project->title],
                    'action_url' => $actUrl($cuestasOwn),
                ],
            ],
            [
                'user' => $dualChair,
                'key' => 'likha_cuestas_submission',
                'type' => \App\Notifications\TaskSubmittedForReviewNotification::class,
                'read' => false,
                'hours_ago' => 2,
                'data' => [
                    'notification_type' => 'task_submitted_for_review',
                    'title' => 'Task Submitted for Review',
                    'message' => "{$juan->name} submitted '{$underReviewItem['task']->title}' for review.",
                    'task_id' => $underReviewItem['task']->id,
                    'project' => ['id' => $project->id, 'title' => $project->title],
                    'committee' => ['id' => $underReviewItem['committee']->id, 'name' => $underReviewItem['committee']->name],
                    'activity' => ['id' => $underReviewItem['activity']->id, 'title' => $underReviewItem['activity']->title],
                    'action_url' => $actUrl($underReviewItem),
                ],
            ],
            [
                'user' => $dualChair,
                'key' => 'likha_cuestas_review',
                'type' => \App\Notifications\TaskReviewedNotification::class,
                'read' => true,
                'hours_ago' => 12,
                'data' => [
                    'notification_type' => 'task_reviewed',
                    'title' => 'Task Returned for Revision',
                    'message' => "Returned '{$returnedItem['task']->title}' to Juan Dela Cruz for Page 2 update.",
                    'status' => Task::STATUS_RETURNED,
                    'task_id' => $returnedItem['task']->id,
                    'project' => ['id' => $project->id, 'title' => $project->title],
                    'action_url' => $actUrl($returnedItem),
                ],
            ],
            [
                'user' => $dualChair,
                'key' => 'likha_cuestas_completion',
                'type' => \App\Notifications\TaskReviewedNotification::class,
                'read' => true,
                'hours_ago' => 20,
                'data' => [
                    'notification_type' => 'task_reviewed',
                    'title' => 'Task Approved',
                    'message' => "Approved speaker bios binder in Secretariat & Invitation.",
                    'status' => Task::STATUS_COMPLETED,
                    'project' => ['id' => $project->id, 'title' => $project->title],
                    'action_url' => $actUrl($returnedItem),
                ],
            ],
            [
                'user' => $dualChair,
                'key' => 'likha_cuestas_msg',
                'type' => \App\Notifications\NewChatMessageNotification::class,
                'read' => false,
                'hours_ago' => 1,
                'data' => [
                    'type' => 'chat_message',
                    'chat_id' => $chatStats['committee_chat']->id,
                    'chat_type' => Chat::TYPE_COMMITTEE,
                    'project_id' => $project->id,
                    'sender_id' => $juan->id,
                    'sender_name' => $juan->name,
                    'title' => "{$project->title} • Secretariat & Invitation",
                    'body' => 'On it, Ma’am Lena! Revising Page 2 today and uploading the updated endorsement scan.',
                    'url' => route('messages.index', [
                        'projectId' => $project->id,
                        'conversation' => $chatStats['committee_chat']->id,
                    ]),
                ],
            ],

            // Member (Juan Dela Cruz) & Carlos Yulo showcase alerts
            [
                'user' => $juan,
                'key' => 'likha_juan_returned',
                'type' => \App\Notifications\TaskReviewedNotification::class,
                'read' => false,
                'hours_ago' => 6,
                'data' => [
                    'notification_type' => 'task_reviewed',
                    'title' => 'Task Returned for Revision',
                    'message' => "Your task '{$returnedItem['task']->title}' was returned by {$dualChair->name}.",
                    'status' => Task::STATUS_RETURNED,
                    'feedback' => 'Please update the event dates on Page 2 letterhead and re-attach signed endorsement.',
                    'task_id' => $returnedItem['task']->id,
                    'project' => ['id' => $project->id, 'title' => $project->title],
                    'action_url' => $actUrl($returnedItem),
                ],
            ],
            [
                'user' => $carlos,
                'key' => 'likha_carlos_deadline',
                'type' => \App\Notifications\TaskDeadlineApproachingNotification::class,
                'read' => false,
                'hours_ago' => 2,
                'data' => [
                    'notification_type' => 'task_deadline_approaching',
                    'title' => 'Deadline Approaching',
                    'message' => "Task '{$carlosReviewItem['task']->title}' is due today.",
                    'task_id' => $carlosReviewItem['task']->id,
                    'days_remaining' => 0,
                    'project' => ['id' => $project->id, 'title' => $project->title],
                    'action_url' => $actUrl($carlosReviewItem),
                ],
            ],
        ];

        $inserted = 0;
        foreach ($entries as $entry) {
            /** @var User $recipient */
            $recipient = $entry['user'];
            $payload = array_merge($entry['data'], ['seed_key' => $entry['key']]);

            $hash = md5("likha_demo:{$entry['key']}:{$recipient->id}");
            $deterministicUuid = sprintf(
                '%s-%s-4%s-8%s-%s',
                substr($hash, 0, 8),
                substr($hash, 8, 4),
                substr($hash, 13, 3),
                substr($hash, 17, 3),
                substr($hash, 20, 12)
            );

            $exists = DB::table('notifications')->where('id', $deterministicUuid)->exists();

            if (! $exists) {
                $ts = Carbon::now()->subHours($entry['hours_ago']);
                DB::table('notifications')->insert([
                    'id' => $deterministicUuid,
                    'type' => $entry['type'],
                    'notifiable_type' => User::class,
                    'notifiable_id' => $recipient->id,
                    'data' => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                    'read_at' => $entry['read'] ? $ts->copy()->addMinutes(20) : null,
                    'created_at' => $ts,
                    'updated_at' => $ts,
                ]);
                $inserted++;
            }
        }

        return $inserted;
    }

    /**
     * Generate a compact, valid PDF 1.4 document stream so file downloads open cleanly.
     */
    private function generateValidSamplePdf(string $title): string
    {
        $safeTitle = preg_replace('/[^\w\s\-\.\,\:\#\&]/', '', $title) ?: 'ITASK Sample Document';
        $streamContent = "BT /F1 14 Tf 50 720 Td (ITASK - {$safeTitle}) Tj ET\n"
            . "BT /F1 10 Tf 50 692 Td (LIKHA Summit 2026 & CCIS International Conference) Tj ET\n"
            . "BT /F1 10 Tf 50 672 Td (Caraga State University - College of Computing and Information Sciences) Tj ET";
        $streamLength = strlen($streamContent);

        return "%PDF-1.4\n"
            . "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n"
            . "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n"
            . "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n"
            . "4 0 obj << /Length {$streamLength} >> stream\n"
            . $streamContent . "\n"
            . "endstream endobj\n"
            . "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n"
            . "xref\n"
            . "0 6\n"
            . "0000000000 65535 f \n"
            . "0000000009 00000 n \n"
            . "0000000058 00000 n \n"
            . "0000000115 00000 n \n"
            . "0000000244 00000 n \n"
            . "0000000380 00000 n \n"
            . "trailer << /Size 6 /Root 1 0 R >>\n"
            . "startxref\n"
            . "459\n"
            . "%%EOF\n";
    }

    /**
     * Print demo verification stats and login credentials to the Artisan console.
     *
     * @param  array<string, int>  $stats
     * @param  array<string, mixed>  $chatStats
     * @param  array<string, User>  $users
     */
    private function printSummary(Project $project, array $stats, array $chatStats, int $notifCount, array $users): void
    {
        if (! $this->command) {
            return;
        }

        $this->command->info("Seeded Event: {$project->title} (ID: {$project->id}, Join Code: {$project->join_code}, S.O.: {$project->so_number})");
        $this->command->line(
            "Committees: {$stats['committees']} | Deliverables: {$stats['deliverables']} ({$stats['completed_deliverables']} Completed) | "
            . "Tasks: {$stats['tasks']} ({$stats['multi_assignee_tasks']} multi-assignee) | Subtasks: {$stats['subtasks']} | "
            . "MOVs: {$stats['evidences']} ({$stats['shared_evidences']} shared event-wide)"
        );
        $this->command->line(
            "Chats provisioned: {$chatStats['total_chats']} | Messages seeded: {$chatStats['total_messages']} | "
            . "New notifications inserted: {$notifCount}"
        );

        $this->command->table(
            ['Demo Role Coverage', 'Name', 'Email', 'Password'],
            [
                ['Event Chairperson + Steering Member (Dual-role)', $users['jaymer.jayoma@carsu.edu.ph']->name, 'jaymer.jayoma@carsu.edu.ph', 'password'],
                ['Event Co-Chair + Steering Chair + Finance Member', $users['roland.abao@carsu.edu.ph']->name, 'roland.abao@carsu.edu.ph', 'password'],
                ['Event Co-Chair + Intl Engagement Chair', $users['michelle.japitana@carsu.edu.ph']->name, 'michelle.japitana@carsu.edu.ph', 'password'],
                ['Dual-role Committee Chair (Own Task + Member Task)', $users['mariaelena.cuestas@carsu.edu.ph']->name, 'mariaelena.cuestas@carsu.edu.ph', 'password'],
                ['Committee Co-Chair + Secretariat Member', $users['juan.delacruz@carsu.edu.ph']->name, 'juan.delacruz@carsu.edu.ph', 'password'],
                ['Committee Chair + Tech/Design Member', $users['carlos.yulo@carsu.edu.ph']->name, 'carlos.yulo@carsu.edu.ph', 'password'],
                ['Unrated Member (Insufficient Info tier)', $users['bea.alonzo@carsu.edu.ph']->name, 'bea.alonzo@carsu.edu.ph', 'password'],
            ]
        );
    }
}

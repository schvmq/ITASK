<?php

namespace Database\Seeders;

use App\Models\Activity;
use App\Models\ChecklistItem;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\TaskEvidence;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

class DevTestDataSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // ---------------------------------------------------------------------
        // 1. TEST ACCOUNTS (Admin, Leader, Staff, Members)
        // ---------------------------------------------------------------------
        $admin = User::updateOrCreate(
            ['email' => 'admin.itask@carsu.edu.ph'],
            [
                'name' => 'ITASK Administrator',
                'password' => Hash::make('password'),
                'is_admin' => true,
            ]
        );
        $admin->forceFill(['email_verified_at' => now(), 'is_admin' => true])->save();

        // Isolated test accounts are strictly namespaced under *.itask@carsu.edu.ph
        // Real user accounts (e.g., faculty/staff personal emails) are never modified by test seeders.

        $leader = User::updateOrCreate(
            ['email' => 'leader.itask@carsu.edu.ph'],
            [
                'name' => 'ITASK Test Leader',
                'password' => Hash::make('password'),
                'email_verified_at' => now(),
            ]
        );

        $staff = User::updateOrCreate(
            ['email' => 'staff.itask@carsu.edu.ph'],
            [
                'name' => 'ITASK Test Staff',
                'password' => Hash::make('password'),
                'email_verified_at' => now(),
            ]
        );

        $member1 = User::updateOrCreate(
            ['email' => 'member01.itask@carsu.edu.ph'],
            [
                'name' => 'ITASK Test Member 01',
                'password' => Hash::make('password'),
                'email_verified_at' => now(),
            ]
        );

        $member2 = User::updateOrCreate(
            ['email' => 'member02.itask@carsu.edu.ph'],
            [
                'name' => 'ITASK Test Member 02',
                'password' => Hash::make('password'),
                'email_verified_at' => now(),
            ]
        );

        $member3 = User::updateOrCreate(
            ['email' => 'member03.itask@carsu.edu.ph'],
            [
                'name' => 'ITASK Test Member 03',
                'password' => Hash::make('password'),
                'email_verified_at' => now(),
            ]
        );

        // Seed Sample Member Resumes / CVs with diverse skills & eligibility profiles
        $dummyProfiles = [
            // 1. ITASK Test Member 01 - Documentation & Secretariat Specialist
            [
                'user' => $member1,
                'resume' => [
                    'original_name' => 'Member01_Documentation_CV.pdf',
                    'file_path' => 'resumes/samples/member01_cv.pdf',
                    'file_size' => 145020,
                    'mime_type' => 'application/pdf',
                    'extracted_skills' => ['Technical Writing', 'Minutes Preparation', 'Accreditation Narrative', 'Archiving', 'Secretariat'],
                    'certifications' => ['PACUCOA Accreditation Secretariat Training', 'Technical Communication Specialist'],
                    'experience_summary' => '3 years serving as College Student Council head secretariat and lead documentation specialist.',
                    'eligibility_status' => 'Highly Recommended',
                    'strengths_assessment' => [
                        'documentation_secretariat' => 5,
                        'quality_assurance' => 4,
                        'technical_engineering' => 2,
                        'logistics_operations' => 2,
                        'leadership_facilitation' => 3,
                        'media_creative' => 1,
                    ],
                    'preferred_task_categories' => ['Documentation & Minutes', 'Quality & Evidence Audit'],
                    'leadership_readiness' => 'Lead or Independent',
                    'availability_hours' => '10+ hrs/week',
                    'deliberation_notes' => 'Highly organized documentation specialist with proven track record in university accreditation.',
                    'assessment_completed_at' => now(),
                ],
            ],
            // 2. ITASK Test Member 02 - Event Logistics & Operations Coordinator
            [
                'user' => $member2,
                'resume' => [
                    'original_name' => 'Member02_Logistics_CV.pdf',
                    'file_path' => 'resumes/samples/member02_cv.pdf',
                    'file_size' => 162100,
                    'mime_type' => 'application/pdf',
                    'extracted_skills' => ['Event Logistics', 'Venue Preparation', 'Audio Visual', 'Equipment Inventory', 'Procurement'],
                    'certifications' => ['Campus Event Safety & Logistics Protocol', 'AV Equipment Handling Certification'],
                    'experience_summary' => 'Experienced in campus event operations, stage sound management, and logistics inventory.',
                    'eligibility_status' => 'Highly Recommended',
                    'strengths_assessment' => [
                        'logistics_operations' => 5,
                        'leadership_facilitation' => 4,
                        'technical_engineering' => 3,
                        'documentation_secretariat' => 2,
                        'quality_assurance' => 2,
                        'media_creative' => 2,
                    ],
                    'preferred_task_categories' => ['Event Logistics', 'Committee Coordination'],
                    'leadership_readiness' => 'Co-Lead / Active Contributor',
                    'availability_hours' => '6-10 hrs/week',
                    'deliberation_notes' => 'Reliable field logistics lead capable of coordinating multi-stage equipment setup.',
                    'assessment_completed_at' => now(),
                ],
            ],
            // 3. ITASK Test Member 03 - Media, Design & Creative Public Relations
            [
                'user' => $member3,
                'resume' => [
                    'original_name' => 'Member03_Creative_CV.pdf',
                    'file_path' => 'resumes/samples/member03_cv.pdf',
                    'file_size' => 189400,
                    'mime_type' => 'application/pdf',
                    'extracted_skills' => ['Graphic Design', 'Public Relations', 'Canva', 'Social Media Management', 'Video Editing'],
                    'certifications' => ['Adobe Certified Professional - Visual Design', 'Social Media Strategy Workshop'],
                    'experience_summary' => 'Lead public information officer for departmental organization; handles branding, poster design, and announcements.',
                    'eligibility_status' => 'Eligible',
                    'strengths_assessment' => [
                        'media_creative' => 5,
                        'documentation_secretariat' => 3,
                        'leadership_facilitation' => 3,
                        'logistics_operations' => 2,
                        'technical_engineering' => 2,
                        'quality_assurance' => 1,
                    ],
                    'preferred_task_categories' => ['Media & Visual Production'],
                    'leadership_readiness' => 'Co-Lead / Active Contributor',
                    'availability_hours' => '6-10 hrs/week',
                    'deliberation_notes' => 'Creative visual designer proficient in event promotional materials and branding kits.',
                    'assessment_completed_at' => now(),
                ],
            ],
            // 4. ITASK Test Staff - Quality Assurance & Compliance Auditor
            [
                'user' => $staff,
                'resume' => [
                    'original_name' => 'TestStaff_QA_Audit_CV.pdf',
                    'file_path' => 'resumes/samples/staff_qa_cv.pdf',
                    'file_size' => 174200,
                    'mime_type' => 'application/pdf',
                    'extracted_skills' => ['Quality Assurance', 'Accreditation Audit', 'Compliance Checklist', 'ISO 9001 Standards', 'Evidence Verification'],
                    'certifications' => ['ISO 9001:2015 Internal Auditor Certified', 'CHED Quality Assurance Assessor'],
                    'experience_summary' => 'Over 4 years overseeing academic program compliance and accreditation evidence portfolios.',
                    'eligibility_status' => 'Highly Recommended',
                    'strengths_assessment' => [
                        'quality_assurance' => 5,
                        'documentation_secretariat' => 4,
                        'technical_engineering' => 3,
                        'leadership_facilitation' => 4,
                        'logistics_operations' => 2,
                        'media_creative' => 1,
                    ],
                    'preferred_task_categories' => ['Quality & Evidence Audit', 'Documentation & Minutes'],
                    'leadership_readiness' => 'Lead or Independent',
                    'availability_hours' => '10+ hrs/week',
                    'deliberation_notes' => 'Experienced institutional compliance auditor with meticulous attention to benchmark verification.',
                    'assessment_completed_at' => now(),
                ],
            ],
        ];

        // Also enrich general dummy accounts from DatabaseSeeder with distinct specializations
        $generalAccountProfiles = [
            'carlos.yulo@carsu.edu.ph' => [
                'original_name' => 'Carlos_Yulo_Software_CV.pdf',
                'file_path' => 'resumes/samples/carlos_yulo_cv.pdf',
                'file_size' => 158300,
                'mime_type' => 'application/pdf',
                'extracted_skills' => ['React', 'Laravel', 'PHP', 'API Development', 'Database Management', 'Software Testing'],
                'certifications' => ['AWS Certified Cloud Practitioner', 'Full Stack Web Development Professional'],
                'experience_summary' => 'Full-stack software developer experienced in educational portals and database design.',
                'eligibility_status' => 'Highly Recommended',
                'strengths_assessment' => [
                    'technical_engineering' => 5,
                    'quality_assurance' => 4,
                    'leadership_facilitation' => 3,
                    'documentation_secretariat' => 2,
                    'logistics_operations' => 1,
                    'media_creative' => 2,
                ],
                'preferred_task_categories' => ['Web & System Setup', 'Quality & Evidence Audit'],
                'leadership_readiness' => 'Lead or Independent',
                'availability_hours' => '10+ hrs/week',
                'deliberation_notes' => 'Expert web engineering candidate suited for technical systems and database integrations.',
                'assessment_completed_at' => now(),
            ],
            'angelica.flores@carsu.edu.ph' => [
                'original_name' => 'Angelica_Flores_Evaluation_CV.pdf',
                'file_path' => 'resumes/samples/angelica_flores_cv.pdf',
                'file_size' => 139100,
                'mime_type' => 'application/pdf',
                'extracted_skills' => ['Student Relations', 'Evaluation Survey Analysis', 'Data Tabulation', 'Interview Coordination', 'Minutes Drafting'],
                'certifications' => ['Student Assessment & Survey Methodologies'],
                'experience_summary' => 'Departmental student coordinator focusing on feedback instruments and outcome analytics.',
                'eligibility_status' => 'Eligible',
                'strengths_assessment' => [
                    'documentation_secretariat' => 4,
                    'quality_assurance' => 3,
                    'leadership_facilitation' => 3,
                    'logistics_operations' => 3,
                    'technical_engineering' => 2,
                    'media_creative' => 2,
                ],
                'preferred_task_categories' => ['Documentation & Minutes', 'Committee Coordination'],
                'leadership_readiness' => 'Co-Lead / Active Contributor',
                'availability_hours' => '3-5 hrs/week',
                'deliberation_notes' => 'Competent evaluator with strong student engagement and questionnaire tabulation capabilities.',
                'assessment_completed_at' => now(),
            ],
            'christian.bautista@carsu.edu.ph' => [
                'original_name' => 'Christian_Bautista_Logistics_CV.pdf',
                'file_path' => 'resumes/samples/christian_bautista_cv.pdf',
                'file_size' => 147500,
                'mime_type' => 'application/pdf',
                'extracted_skills' => ['Procurement', 'Budget Tracking', 'Vendor Coordination', 'Catering Logistics', 'Venue Management'],
                'certifications' => ['Government Procurement Reform Act (RA 9184) Seminar'],
                'experience_summary' => 'Handled campus procurement pipelines, supplier quotations, and banquet logistics.',
                'eligibility_status' => 'Eligible',
                'strengths_assessment' => [
                    'logistics_operations' => 4,
                    'documentation_secretariat' => 3,
                    'leadership_facilitation' => 2,
                    'quality_assurance' => 2,
                    'technical_engineering' => 1,
                    'media_creative' => 1,
                ],
                'preferred_task_categories' => ['Event Logistics'],
                'leadership_readiness' => 'Support Role',
                'availability_hours' => '3-5 hrs/week',
                'deliberation_notes' => 'Dependable operations staff member specializing in vendor coordination and venue readiness.',
                'assessment_completed_at' => now(),
            ],
            'bea.alonzo@carsu.edu.ph' => [
                'original_name' => 'Bea_Alonzo_Secretariat_CV.pdf',
                'file_path' => 'resumes/samples/bea_alonzo_cv.pdf',
                'file_size' => 152800,
                'mime_type' => 'application/pdf',
                'extracted_skills' => ['Executive Secretariat', 'PACUCOA Criteria Alignment', 'Report Proofreading', 'Document Indexing'],
                'certifications' => ['Advanced Secretariat & Records Management'],
                'experience_summary' => 'Secretariat lead for university academic council with extensive accreditation filing experience.',
                'eligibility_status' => 'Highly Recommended',
                'strengths_assessment' => [
                    'documentation_secretariat' => 5,
                    'quality_assurance' => 4,
                    'leadership_facilitation' => 4,
                    'media_creative' => 2,
                    'logistics_operations' => 2,
                    'technical_engineering' => 1,
                ],
                'preferred_task_categories' => ['Documentation & Minutes', 'Committee Coordination'],
                'leadership_readiness' => 'Lead or Independent',
                'availability_hours' => '6-10 hrs/week',
                'deliberation_notes' => 'Senior documentation specialist with extensive experience across institutional reviews.',
                'assessment_completed_at' => now(),
            ],
            'john.garcia@carsu.edu.ph' => [
                'original_name' => 'John_Garcia_AV_CV.pdf',
                'file_path' => 'resumes/samples/john_garcia_cv.pdf',
                'file_size' => 166400,
                'mime_type' => 'application/pdf',
                'extracted_skills' => ['Video Production', 'Livestream Setup', 'Audio Engineering', 'Photojournalism', 'Adobe Premiere'],
                'certifications' => ['Broadcast & Live Streaming Operations'],
                'experience_summary' => 'Broadcast engineer with deep familiarity in institutional video showcases and live streaming.',
                'eligibility_status' => 'Eligible',
                'strengths_assessment' => [
                    'media_creative' => 5,
                    'technical_engineering' => 4,
                    'logistics_operations' => 3,
                    'leadership_facilitation' => 2,
                    'documentation_secretariat' => 1,
                    'quality_assurance' => 1,
                ],
                'preferred_task_categories' => ['Media & Visual Production', 'Web & System Setup'],
                'leadership_readiness' => 'Co-Lead / Active Contributor',
                'availability_hours' => '6-10 hrs/week',
                'deliberation_notes' => 'Skilled visual content creator capable of producing professional promotional reels.',
                'assessment_completed_at' => now(),
            ],
            'claire.mendoza@carsu.edu.ph' => [
                'original_name' => 'Claire_Mendoza_Metrics_CV.pdf',
                'file_path' => 'resumes/samples/claire_mendoza_cv.pdf',
                'file_size' => 161200,
                'mime_type' => 'application/pdf',
                'extracted_skills' => ['Evidence Matrix Verification', 'Rubric Scoring', 'Accreditation Benchmarking', 'Metric Validation'],
                'certifications' => ['Higher Education Institutional Accreditation Standards'],
                'experience_summary' => 'Quality assurance analyst working directly on faculty accreditation portfolios and metrics.',
                'eligibility_status' => 'Highly Recommended',
                'strengths_assessment' => [
                    'quality_assurance' => 5,
                    'documentation_secretariat' => 4,
                    'technical_engineering' => 3,
                    'leadership_facilitation' => 3,
                    'logistics_operations' => 2,
                    'media_creative' => 1,
                ],
                'preferred_task_categories' => ['Quality & Evidence Audit', 'Documentation & Minutes'],
                'leadership_readiness' => 'Lead or Independent',
                'availability_hours' => '10+ hrs/week',
                'deliberation_notes' => 'Seasoned auditor skilled in verifying tangible evidence against rigorous accreditation criteria.',
                'assessment_completed_at' => now(),
            ],
            // Profile with NO CV skills to test blank container requirement cleanly
            'juan.delacruz@carsu.edu.ph' => [
                'original_name' => 'Juan_DelaCruz_Record.pdf',
                'file_path' => 'resumes/samples/juan_delacruz.pdf',
                'file_size' => 12000,
                'mime_type' => 'application/pdf',
                'extracted_skills' => [],
                'certifications' => [],
                'experience_summary' => 'General member with confirmed institutional registration.',
                'eligibility_status' => 'Needs Verification',
                'strengths_assessment' => [
                    'documentation_secretariat' => 2,
                    'logistics_operations' => 2,
                    'leadership_facilitation' => 2,
                    'technical_engineering' => 1,
                    'quality_assurance' => 1,
                    'media_creative' => 1,
                ],
                'preferred_task_categories' => [],
                'leadership_readiness' => 'Support Role',
                'availability_hours' => '1-2 hrs/week',
                'deliberation_notes' => 'Pending profile questionnaire submission and CV upload.',
                'assessment_completed_at' => now(),
            ],
        ];

        foreach ($dummyProfiles as $item) {
            \App\Models\MemberResume::updateOrCreate(
                ['user_id' => $item['user']->id],
                $item['resume']
            );
        }

        foreach ($generalAccountProfiles as $email => $profileData) {
            $userRecord = User::where('email', $email)->first();
            if ($userRecord) {
                \App\Models\MemberResume::updateOrCreate(
                    ['user_id' => $userRecord->id],
                    $profileData
                );
            }
        }

        // ---------------------------------------------------------------------
        // 2. TEST PROJECT
        // ---------------------------------------------------------------------
        $project = Project::updateOrCreate(
            ['title' => 'ITASK Test Project'],
            [
                'description' => 'Development and testing project for ITASK capstone workflow verification.',
                'status' => Project::STATUS_ACTIVE,
                'start_date' => '2026-09-01',
                'end_date' => '2026-12-31',
                'created_by' => $leader->id,
            ]
        );

        // ---------------------------------------------------------------------
        // 3. TEST COMMITTEE
        // ---------------------------------------------------------------------
        $committee = Committee::updateOrCreate(
            [
                'project_id' => $project->id,
                'name' => 'Test Committee',
            ],
            [
                'description' => 'Development and testing committee for capstone workflows.',
            ]
        );

        // ---------------------------------------------------------------------
        // 4. PROJECT ROLE ASSIGNMENTS
        // ---------------------------------------------------------------------
        ProjectRoleAssignment::updateOrCreate(
            [
                'project_id' => $project->id,
                'user_id' => $leader->id,
            ],
            [
                'role' => ProjectRoleAssignment::ROLE_PROJECT_LEADER,
                'committee_id' => null,
            ]
        );

        ProjectRoleAssignment::updateOrCreate(
            [
                'project_id' => $project->id,
                'user_id' => $staff->id,
            ],
            [
                'role' => ProjectRoleAssignment::ROLE_PROJECT_STAFF,
                'committee_id' => $committee->id,
            ]
        );

        ProjectRoleAssignment::updateOrCreate(
            [
                'project_id' => $project->id,
                'user_id' => $member1->id,
            ],
            [
                'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
                'committee_id' => $committee->id,
            ]
        );

        ProjectRoleAssignment::updateOrCreate(
            [
                'project_id' => $project->id,
                'user_id' => $member2->id,
            ],
            [
                'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
                'committee_id' => $committee->id,
            ]
        );

        ProjectRoleAssignment::updateOrCreate(
            [
                'project_id' => $project->id,
                'user_id' => $member3->id,
            ],
            [
                'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
                'committee_id' => $committee->id,
            ]
        );

        // ---------------------------------------------------------------------
        // 5. TEST ACTIVITIES
        // ---------------------------------------------------------------------
        $activity1 = Activity::updateOrCreate(
            [
                'committee_id' => $committee->id,
                'title' => 'Normal Activity — Event Logistics',
            ],
            [
                'project_id' => $project->id,
                'created_by' => $staff->id,
                'description' => 'Logistical coordination, audio/visual equipment check, and venue setup.',
                'status' => Activity::STATUS_IN_PROGRESS,
                'start_date' => '2026-09-15',
                'due_date' => '2026-10-15',
            ]
        );

        $activity2 = Activity::updateOrCreate(
            [
                'committee_id' => $committee->id,
                'title' => 'Staff Review Activity — Program Flow',
            ],
            [
                'project_id' => $project->id,
                'created_by' => $staff->id,
                'description' => 'Program scripting, stage cueing, and guest speaker verification requiring staff review.',
                'status' => Activity::STATUS_IN_PROGRESS,
                'start_date' => '2026-09-20',
                'due_date' => '2026-10-20',
            ]
        );

        $activity3 = Activity::updateOrCreate(
            [
                'committee_id' => $committee->id,
                'title' => 'Multiple Tasks Activity — Documentation & Evaluation',
            ],
            [
                'project_id' => $project->id,
                'created_by' => $staff->id,
                'description' => 'Documentation, attendee feedback evaluation, and consolidated reporting across multiple members.',
                'status' => Activity::STATUS_IN_PROGRESS,
                'start_date' => '2026-09-25',
                'due_date' => '2026-10-30',
            ]
        );

        // ---------------------------------------------------------------------
        // 6. TEST TASKS
        // ---------------------------------------------------------------------
        // Activity 1 Tasks
        $task11 = Task::updateOrCreate(
            [
                'activity_id' => $activity1->id,
                'title' => 'Inspect Venue and Audio Setup',
            ],
            [
                'assigned_to' => $member1->id,
                'description' => 'Verify audio systems, microphones, and seating arrangements at the main auditorium.',
                'status' => Task::STATUS_IN_PROGRESS,
                'requires_review' => false,
                'due_date' => '2026-10-05',
            ]
        );

        $task12 = Task::updateOrCreate(
            [
                'activity_id' => $activity1->id,
                'title' => 'Order Technical Cables & Adapters',
            ],
            [
                'assigned_to' => $member2->id,
                'description' => 'Procure backup HDMI, Type-C, and XLR audio patch cables for presenter podium.',
                'status' => Task::STATUS_COMPLETED,
                'requires_review' => false,
                'due_date' => '2026-09-30',
            ]
        );

        $task13 = Task::updateOrCreate(
            [
                'activity_id' => $activity1->id,
                'title' => 'Confirm Wi-Fi Access Points',
            ],
            [
                'assigned_to' => $member3->id,
                'description' => 'Coordinate with ICT department for dedicated SSID and credentials for event attendees.',
                'status' => Task::STATUS_TO_DO,
                'requires_review' => false,
                'due_date' => '2026-10-10',
            ]
        );

        // Activity 2 Tasks
        $task21 = Task::updateOrCreate(
            [
                'activity_id' => $activity2->id,
                'title' => 'Draft Master Program & Script',
            ],
            [
                'assigned_to' => $member1->id,
                'description' => 'Prepare the official minute-by-minute program flow, emcee cue script, and protocol order.',
                'status' => Task::STATUS_UNDER_REVIEW,
                'requires_review' => true,
                'due_date' => '2026-10-10',
            ]
        );

        $task22 = Task::updateOrCreate(
            [
                'activity_id' => $activity2->id,
                'title' => 'Stage Cue Sheet & Timing Plan',
            ],
            [
                'assigned_to' => $member2->id,
                'description' => 'Please revise the timing sequence for the opening segment and resubmit the cue sheet.',
                'status' => Task::STATUS_RETURNED,
                'requires_review' => true,
                'due_date' => '2026-10-12',
            ]
        );

        $task23 = Task::updateOrCreate(
            [
                'activity_id' => $activity2->id,
                'title' => 'Speaker Invitation Confirmations',
            ],
            [
                'assigned_to' => $member3->id,
                'description' => 'Follow up on formal invitation acceptance and brief keynote speakers on time limits.',
                'status' => Task::STATUS_IN_PROGRESS,
                'requires_review' => true,
                'due_date' => '2026-10-18',
            ]
        );

        // Activity 3 Tasks
        $task31 = Task::updateOrCreate(
            [
                'activity_id' => $activity3->id,
                'title' => 'Member 01 Evaluation Rubric Setup',
            ],
            [
                'assigned_to' => $member1->id,
                'description' => 'Construct Google Form survey and quantitative assessment rubric for participants.',
                'status' => Task::STATUS_IN_PROGRESS,
                'requires_review' => false,
                'due_date' => '2026-10-15',
            ]
        );

        $task32 = Task::updateOrCreate(
            [
                'activity_id' => $activity3->id,
                'title' => 'Member 02 Registration Summary',
            ],
            [
                'assigned_to' => $member2->id,
                'description' => 'Collate online registration submissions, cross-check student attendance, and prepare summary.',
                'status' => Task::STATUS_IN_PROGRESS,
                'requires_review' => true,
                'due_date' => '2026-10-20',
            ]
        );

        $task33 = Task::updateOrCreate(
            [
                'activity_id' => $activity3->id,
                'title' => 'Member 03 Photo & Video Archiving',
            ],
            [
                'assigned_to' => $member3->id,
                'description' => 'Organize and label raw event coverage photos and video recordings into cloud drive folders.',
                'status' => Task::STATUS_TO_DO,
                'requires_review' => false,
                'due_date' => '2026-10-25',
            ]
        );

        $task34 = Task::updateOrCreate(
            [
                'activity_id' => $activity3->id,
                'title' => 'Final Consolidated Activity Report',
            ],
            [
                'assigned_to' => $member1->id,
                'description' => 'Consolidate committee findings, attendance numbers, and budget receipts into final activity dossier.',
                'status' => Task::STATUS_COMPLETED,
                'requires_review' => false,
                'due_date' => '2026-10-28',
            ]
        );

        // ---------------------------------------------------------------------
        // 7. CHECKLIST DATA
        // ---------------------------------------------------------------------
        ChecklistItem::updateOrCreate(
            [
                'task_id' => $task11->id,
                'content' => 'Check sound system',
            ],
            [
                'is_completed' => true,
                'order' => 0,
            ]
        );

        ChecklistItem::updateOrCreate(
            [
                'task_id' => $task11->id,
                'content' => 'Position projector screens',
            ],
            [
                'is_completed' => false,
                'order' => 1,
            ]
        );

        ChecklistItem::updateOrCreate(
            [
                'task_id' => $task11->id,
                'content' => 'Arrange presenter chairs',
            ],
            [
                'is_completed' => false,
                'order' => 2,
            ]
        );

        // ---------------------------------------------------------------------
        // 8. SAMPLE EVIDENCE FILES & RECORDS
        // ---------------------------------------------------------------------
        $evidenceDefinitions = [
            [
                'task' => $task21,
                'uploader' => $member1,
                'original_name' => 'program_flow_draft_v1.pdf',
                'file_name' => 'dev_program_flow_draft_v1.pdf',
                'remarks' => 'Draft master program flow submitted for staff review.',
                'title_in_pdf' => 'Program Flow Draft v1 - Master Schedule',
            ],
            [
                'task' => $task22,
                'uploader' => $member2,
                'original_name' => 'cue_sheet_initial.pdf',
                'file_name' => 'dev_cue_sheet_initial.pdf',
                'remarks' => 'Initial stage cue sheet returned for timing revision.',
                'title_in_pdf' => 'Stage Cue Sheet & Timing Plan v0.9',
            ],
            [
                'task' => $task23,
                'uploader' => $member3,
                'original_name' => 'speaker_acknowledgments.pdf',
                'file_name' => 'dev_speaker_acknowledgments.pdf',
                'remarks' => 'Signed speaker acknowledgment receipts and confirmations.',
                'title_in_pdf' => 'Keynote Speaker Confirmations & Bios',
            ],
            [
                'task' => $task34,
                'uploader' => $member1,
                'original_name' => 'preliminary_summary.pdf',
                'file_name' => 'dev_preliminary_summary.pdf',
                'remarks' => 'Preliminary consolidated activity evaluation and summary.',
                'title_in_pdf' => 'Preliminary Documentation & Evaluation Summary',
            ],
        ];

        foreach ($evidenceDefinitions as $evDef) {
            $filePath = 'task_evidences/' . $evDef['file_name'];
            $pdfContent = $this->generateValidSamplePdf($evDef['title_in_pdf']);

            // Ensure physical file exists in storage/app/task_evidences/
            if (! Storage::disk('local')->exists($filePath)) {
                Storage::disk('local')->put($filePath, $pdfContent);
            }

            TaskEvidence::updateOrCreate(
                [
                    'task_id' => $evDef['task']->id,
                    'original_name' => $evDef['original_name'],
                ],
                [
                    'uploaded_by' => $evDef['uploader']->id,
                    'file_path' => $filePath,
                    'file_size' => strlen($pdfContent),
                    'mime_type' => 'application/pdf',
                    'remarks' => $evDef['remarks'],
                ]
            );
        }

        // ---------------------------------------------------------------------
        // 9. SAMPLE NOTIFICATIONS FOR OVERALL CHAIR (Notification Center Demo)
        // ---------------------------------------------------------------------
        if ($leader->notifications()->count() === 0) {
            $leader->notifications()->createMany([
                [
                    'id' => (string) \Illuminate\Support\Str::uuid(),
                    'type' => \App\Notifications\TaskSubmittedForReviewNotification::class,
                    'data' => [
                        'notification_type' => 'task_submitted_for_review',
                        'title' => 'Task Submitted for Review',
                        'message' => "{$member1->name} submitted deliverable 'Draft Master Program & Script' (program_flow_draft_v1.pdf) for review.",
                        'task_id' => $task21->id,
                        'project' => ['id' => $project->id, 'title' => $project->title],
                        'committee' => ['id' => $committee->id, 'name' => $committee->name],
                        'activity' => ['id' => $activity2->id, 'title' => $activity2->title],
                        'task' => ['id' => $task21->id, 'title' => $task21->title],
                    ],
                    'read_at' => null,
                    'created_at' => now()->subMinutes(15),
                    'updated_at' => now()->subMinutes(15),
                ],
                [
                    'id' => (string) \Illuminate\Support\Str::uuid(),
                    'type' => \App\Notifications\TaskDeadlineApproachingNotification::class,
                    'data' => [
                        'notification_type' => 'task_deadline_approaching',
                        'title' => 'Deadline Approaching',
                        'message' => "Task '{$task11->title}' in {$committee->name} is due in 2 days.",
                        'task_id' => $task11->id,
                        'days_remaining' => 2,
                        'project' => ['id' => $project->id, 'title' => $project->title],
                        'committee' => ['id' => $committee->id, 'name' => $committee->name],
                        'activity' => ['id' => $activity1->id, 'title' => $activity1->title],
                        'task' => ['id' => $task11->id, 'title' => $task11->title],
                    ],
                    'read_at' => null,
                    'created_at' => now()->subHours(2),
                    'updated_at' => now()->subHours(2),
                ],
                [
                    'id' => (string) \Illuminate\Support\Str::uuid(),
                    'type' => \App\Notifications\TaskAssignedNotification::class,
                    'data' => [
                        'notification_type' => 'task_assigned',
                        'title' => 'Task Assigned to Committee',
                        'message' => "{$staff->name} assigned '{$task13->title}' to {$member3->name}.",
                        'task_id' => $task13->id,
                        'project' => ['id' => $project->id, 'title' => $project->title],
                        'committee' => ['id' => $committee->id, 'name' => $committee->name],
                        'activity' => ['id' => $activity1->id, 'title' => $activity1->title],
                        'task' => ['id' => $task13->id, 'title' => $task13->title],
                    ],
                    'read_at' => null,
                    'created_at' => now()->subHours(5),
                    'updated_at' => now()->subHours(5),
                ],
                [
                    'id' => (string) \Illuminate\Support\Str::uuid(),
                    'type' => \App\Notifications\TaskReviewedNotification::class,
                    'data' => [
                        'notification_type' => 'task_reviewed',
                        'title' => 'Deliverable Approved & Completed',
                        'message' => "Task '{$task12->title}' was marked Completed with verified MOV evidence.",
                        'task_id' => $task12->id,
                        'project' => ['id' => $project->id, 'title' => $project->title],
                        'committee' => ['id' => $committee->id, 'name' => $committee->name],
                        'activity' => ['id' => $activity1->id, 'title' => $activity1->title],
                        'task' => ['id' => $task12->id, 'title' => $task12->title],
                    ],
                    'read_at' => now()->subHours(18),
                    'created_at' => now()->subDay(),
                    'updated_at' => now()->subDay(),
                ],
            ]);
        }
    }

    /**
     * Generate a minimal, valid PDF 1.4 document stream.
     */
    private function generateValidSamplePdf(string $title): string
    {
        $safeTitle = preg_replace('/[^\w\s\-\.\,\:\#]/', '', $title);
        $streamContent = "BT /F1 14 Tf 50 720 Td (ITASK - " . $safeTitle . ") Tj ET\n"
            . "BT /F1 10 Tf 50 690 Td (Generated for local development and manual verification testing.) Tj ET\n"
            . "BT /F1 10 Tf 50 670 Td (Date: 2026-09-29 | Caraga State University - CCIS) Tj ET";
        $streamLength = strlen($streamContent);

        return "%PDF-1.4\n"
            . "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n"
            . "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n"
            . "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n"
            . "4 0 obj << /Length " . $streamLength . " >> stream\n"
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
            . "0000000350 00000 n \n"
            . "trailer << /Size 6 /Root 1 0 R >>\n"
            . "startxref\n"
            . "429\n"
            . "%%EOF\n";
    }
}

<?php

namespace Database\Seeders;

use App\Models\Skill;
use App\Models\User;
use App\Models\UserSkillRating;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class SpecialOrderPersonnelSeeder extends Seeder
{
    /**
     * Role archetypes mapping to standardized 18-skill ratings (0-4).
     * Every user receives all 18 skill ratings so their eligibility profile
     * is marked complete while remaining realistically differentiated by duty.
     */
    private const ARCHETYPES = [
        'executive_chair' => [
            'criteria_and_evidence_review' => 4,
            'supporting_document_compilation_and_organization' => 3,
            'report_writing' => 4,
            'document_editing_and_formatting' => 3,
            'data_tabulation_and_summary' => 3,
            'official_correspondence' => 4,
            'meeting_minutes' => 3,
            'event_and_activity_planning' => 4,
            'logistics_arrangement' => 3,
            'external_and_office_coordination' => 4,
            'presenting_and_responding_to_queries' => 4,
            'program_hosting' => 3,
            'publicity_and_information_dissemination' => 3,
            'graphic_design_and_layout' => 2,
            'event_photography' => 1,
            'video_recording' => 1,
            'video_editing' => 1,
            'event_technical_support' => 2,
        ],
        'qa_accreditation' => [
            'criteria_and_evidence_review' => 4,
            'supporting_document_compilation_and_organization' => 4,
            'report_writing' => 4,
            'document_editing_and_formatting' => 4,
            'data_tabulation_and_summary' => 4,
            'official_correspondence' => 3,
            'meeting_minutes' => 3,
            'event_and_activity_planning' => 3,
            'logistics_arrangement' => 2,
            'external_and_office_coordination' => 3,
            'presenting_and_responding_to_queries' => 4,
            'program_hosting' => 2,
            'publicity_and_information_dissemination' => 2,
            'graphic_design_and_layout' => 2,
            'event_photography' => 1,
            'video_recording' => 1,
            'video_editing' => 1,
            'event_technical_support' => 2,
        ],
        'secretariat_docs' => [
            'criteria_and_evidence_review' => 3,
            'supporting_document_compilation_and_organization' => 4,
            'report_writing' => 4,
            'document_editing_and_formatting' => 4,
            'data_tabulation_and_summary' => 4,
            'official_correspondence' => 4,
            'meeting_minutes' => 4,
            'event_and_activity_planning' => 3,
            'logistics_arrangement' => 3,
            'external_and_office_coordination' => 3,
            'presenting_and_responding_to_queries' => 3,
            'program_hosting' => 2,
            'publicity_and_information_dissemination' => 3,
            'graphic_design_and_layout' => 2,
            'event_photography' => 2,
            'video_recording' => 2,
            'video_editing' => 1,
            'event_technical_support' => 2,
        ],
        'media_design_av' => [
            'criteria_and_evidence_review' => 2,
            'supporting_document_compilation_and_organization' => 3,
            'report_writing' => 2,
            'document_editing_and_formatting' => 3,
            'data_tabulation_and_summary' => 2,
            'official_correspondence' => 2,
            'meeting_minutes' => 2,
            'event_and_activity_planning' => 3,
            'logistics_arrangement' => 3,
            'external_and_office_coordination' => 3,
            'presenting_and_responding_to_queries' => 2,
            'program_hosting' => 2,
            'publicity_and_information_dissemination' => 4,
            'graphic_design_and_layout' => 4,
            'event_photography' => 4,
            'video_recording' => 4,
            'video_editing' => 4,
            'event_technical_support' => 4,
        ],
        'logistics_ops' => [
            'criteria_and_evidence_review' => 2,
            'supporting_document_compilation_and_organization' => 3,
            'report_writing' => 2,
            'document_editing_and_formatting' => 2,
            'data_tabulation_and_summary' => 3,
            'official_correspondence' => 3,
            'meeting_minutes' => 2,
            'event_and_activity_planning' => 4,
            'logistics_arrangement' => 4,
            'external_and_office_coordination' => 4,
            'presenting_and_responding_to_queries' => 2,
            'program_hosting' => 2,
            'publicity_and_information_dissemination' => 2,
            'graphic_design_and_layout' => 2,
            'event_photography' => 2,
            'video_recording' => 2,
            'video_editing' => 1,
            'event_technical_support' => 4,
        ],
        'program_comms' => [
            'criteria_and_evidence_review' => 3,
            'supporting_document_compilation_and_organization' => 3,
            'report_writing' => 3,
            'document_editing_and_formatting' => 3,
            'data_tabulation_and_summary' => 2,
            'official_correspondence' => 4,
            'meeting_minutes' => 3,
            'event_and_activity_planning' => 4,
            'logistics_arrangement' => 3,
            'external_and_office_coordination' => 4,
            'presenting_and_responding_to_queries' => 4,
            'program_hosting' => 4,
            'publicity_and_information_dissemination' => 4,
            'graphic_design_and_layout' => 3,
            'event_photography' => 2,
            'video_recording' => 2,
            'video_editing' => 2,
            'event_technical_support' => 2,
        ],
        'finance_metrics' => [
            'criteria_and_evidence_review' => 3,
            'supporting_document_compilation_and_organization' => 4,
            'report_writing' => 4,
            'document_editing_and_formatting' => 3,
            'data_tabulation_and_summary' => 4,
            'official_correspondence' => 4,
            'meeting_minutes' => 3,
            'event_and_activity_planning' => 3,
            'logistics_arrangement' => 3,
            'external_and_office_coordination' => 4,
            'presenting_and_responding_to_queries' => 3,
            'program_hosting' => 2,
            'publicity_and_information_dissemination' => 2,
            'graphic_design_and_layout' => 1,
            'event_photography' => 1,
            'video_recording' => 1,
            'video_editing' => 1,
            'event_technical_support' => 2,
        ],
        'subconference_member' => [
            'criteria_and_evidence_review' => 3,
            'supporting_document_compilation_and_organization' => 3,
            'report_writing' => 3,
            'document_editing_and_formatting' => 3,
            'data_tabulation_and_summary' => 3,
            'official_correspondence' => 3,
            'meeting_minutes' => 3,
            'event_and_activity_planning' => 3,
            'logistics_arrangement' => 3,
            'external_and_office_coordination' => 3,
            'presenting_and_responding_to_queries' => 3,
            'program_hosting' => 2,
            'publicity_and_information_dissemination' => 3,
            'graphic_design_and_layout' => 2,
            'event_photography' => 2,
            'video_recording' => 2,
            'video_editing' => 2,
            'event_technical_support' => 2,
        ],
    ];

    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        if (Skill::count() < 18) {
            $this->call(StandardizedSkillsSeeder::class);
        }

        $skillsByCode = Skill::all()->keyBy('code');
        $passwordHash = Hash::make('password');
        $now = now();

        $roster = $this->getCanonicalRoster();

        foreach ($roster as $person) {
            $email = $person['email'];
            $existing = User::where('email', $email)->first();

            if (! $existing) {
                $existing = User::create([
                    'name' => $person['name'],
                    'email' => $email,
                    'password' => $passwordHash,
                    'position_title' => $person['position_title'],
                    'department' => $person['department'],
                    'is_admin' => false,
                ]);
                $existing->forceFill([
                    'email_verified_at' => $now,
                    'skill_onboarding_acknowledged_at' => $now,
                    'skill_assessment_completed_at' => $now,
                ])->save();
            } else {
                $dirty = false;
                if (! $existing->position_title && ! empty($person['position_title'])) {
                    $existing->position_title = $person['position_title'];
                    $dirty = true;
                }
                if (! $existing->department && ! empty($person['department'])) {
                    $existing->department = $person['department'];
                    $dirty = true;
                }
                if (! $existing->email_verified_at) {
                    $existing->email_verified_at = $now;
                    $dirty = true;
                }
                if ($dirty) {
                    $existing->save();
                }
            }

            // Populate all 18 standardized ratings if incomplete so profile eligibility works immediately
            if ($existing->skillRatings()->count() < 18) {
                $archetype = $person['archetype'];
                $ratingsMap = self::ARCHETYPES[$archetype] ?? self::ARCHETYPES['subconference_member'];

                foreach ($ratingsMap as $skillCode => $ratingValue) {
                    if ($skill = $skillsByCode->get($skillCode)) {
                        UserSkillRating::updateOrCreate(
                            [
                                'user_id' => $existing->id,
                                'skill_id' => $skill->id,
                            ],
                            ['rating' => (int) $ratingValue]
                        );
                    }
                }

                $existing->forceFill([
                    'skill_onboarding_acknowledged_at' => $existing->skill_onboarding_acknowledged_at ?? $now,
                    'skill_assessment_completed_at' => $existing->skill_assessment_completed_at ?? $now,
                ])->save();
            }
        }
    }

    /**
     * Canonical deduplicated personnel extracted from S.O. Nos. 435, 527, 621/021,
     * 755 (s. 2025), and S.O. Nos. 350, 521 (s. 2026).
     *
     * @return array<int, array{name: string, email: string, position_title: string, department: string, archetype: string}>
     */
    public function getCanonicalRoster(): array
    {
        $p = fn (string $name, string $email, string $title, string $dept, string $archetype) => [
            'name' => $name,
            'email' => $email,
            'position_title' => $title,
            'department' => $dept,
            'archetype' => $archetype,
        ];

        return [
            // --- Executive / Steering / Organizing Chairs ---

            $p('Dr. Rolyn C. Daguil', 'rolyn.daguil@carsu.edu.ph', 'University President / Steering Chairperson', 'Office of the University President', 'executive_chair'),
            $p('Dr. Jaymer M. Jayoma', 'jaymer.jayoma@carsu.edu.ph', 'Overall Chairperson (COE / BSDS & BSEMC / Food)', 'College of Computing and Information Sciences', 'executive_chair'),
            $p('Dr. Roland P. Abao', 'roland.abao@carsu.edu.ph', 'Overall Chair / CISCON Chairperson', 'College of Computing and Information Sciences', 'executive_chair'),
            $p('Dr. Riah E. Encarnacion', 'riah.encarnacion@carsu.edu.ph', 'Overall Chair (LIKHA 2026 / PICAB)', 'College of Computing and Information Sciences', 'executive_chair'),
            $p('Assoc. Prof. Jesterlyn Q. Timosan', 'jesterlyn.timosan@carsu.edu.ph', 'Overall Co-Chair / Task Force Chairperson', 'College of Computing and Information Sciences', 'executive_chair'),
            $p('Prof. Anamarie Sajonia', 'anamarie.sajonia@carsu.edu.ph', 'CISCON Co-Chair', 'College of Computing and Information Sciences', 'executive_chair'),
            $p('Dr. Jeffrey T. Dellosa', 'jeffrey.dellosa@carsu.edu.ph', 'Steering Co-Chair', 'Caraga State University', 'executive_chair'),
            $p('Dr. Vicente A. Pitogo', 'vicente.pitogo@carsu.edu.ph', 'Steering Committee / BSEMC FS Adviser', 'College of Computing and Information Sciences', 'executive_chair'),
            $p('Dr. Alexander T. Demetillo', 'alexander.demetillo@carsu.edu.ph', 'Finance Committee Chair / Steering Member', 'Caraga State University', 'finance_metrics'),
            $p('Dr. Michelle V. Japitana', 'michelle.japitana@carsu.edu.ph', 'Steering Committee / Geo-STEMS Member', 'Caraga State University', 'executive_chair'),
            $p('Dr. Rissa L. Mercado', 'rissa.mercado@carsu.edu.ph', 'Cultural and Performances Chair / Steering', 'Caraga State University', 'program_comms'),
            $p('Engr. Melgie Rose C. Acero', 'melgierose.acero@carsu.edu.ph', 'Organizing Committee Co-Chair', 'Caraga State University', 'executive_chair'),

            // --- CISCON 2025 / BSIS 435 / PICAB / COE 755 Core CCIS Faculty & Staff ---
            $p('Dr. Cristopher C. Abalorio', 'cristopher.abalorio@carsu.edu.ph', 'Technical Review & COE Criterion 1 Chair', 'College of Computing and Information Sciences', 'qa_accreditation'),
            $p('Dr. Junrie B. Matias', 'junrie.matias@carsu.edu.ph', 'Graphic Design & Website Chair / COE Co-Chair', 'College of Computing and Information Sciences', 'media_design_av'),
            $p('Engr. Ronieto N. Mendoza', 'ronieto.mendoza@carsu.edu.ph', 'Technical & Scientific Review Member', 'Caraga State University', 'qa_accreditation'),
            $p('Engr. Aljon E. Bocobo', 'aljon.bocobo@carsu.edu.ph', 'Technical & Scientific Review Member', 'Caraga State University', 'qa_accreditation'),
            $p('Engr. Arnaldo Gagula', 'arnaldo.gagula@carsu.edu.ph', 'Geo-STEMS Chair / Technical Review Member', 'College of Engineering and Geo-Sciences', 'executive_chair'),
            $p('Engr. Edgardo Ricardo Sajonia Jr.', 'edgardoricardo.sajonia@carsu.edu.ph', 'Technical & Scientific Review Member', 'Caraga State University', 'qa_accreditation'),

            $p('Mr. Jayrhom R. Almonteros', 'jayrhom.almonteros@carsu.edu.ph', 'Website, Social Media & Visual Collaterals Chair', 'College of Computing and Information Sciences', 'media_design_av'),
            $p('Mr. Dexter A. Romaguera', 'dexter.romaguera@carsu.edu.ph', 'Graphic Design & Website Co-Chair', 'College of Computing and Information Sciences', 'media_design_av'),
            $p('Mr. John Mark B. Correa', 'johnmark.correa@carsu.edu.ph', 'International Outlook Chair / Narrative Chair', 'College of Computing and Information Sciences', 'program_comms'),
            $p('Mr. Edwin Manuel M. Jarlata', 'edwinmanuel.jarlata@carsu.edu.ph', 'BSEMC Co-Chair / Website & Media Member', 'College of Computing and Information Sciences', 'media_design_av'),
            $p('Engr. Cindy May C. Belivestre', 'cindymay.belivestre@carsu.edu.ph', 'Website & Visual Collaterals Member', 'College of Computing and Information Sciences', 'media_design_av'),

            $p('Mr. Giovanni T. Esma', 'giovanni.esma@carsu.edu.ph', 'Venue & Hall Preparations Chair', 'College of Computing and Information Sciences', 'logistics_ops'),
            $p('Engr. Marc Lin F. Abonales', 'marclin.abonales@carsu.edu.ph', 'Venue & Hall Preparations / Geo-STEMS', 'Caraga State University', 'logistics_ops'),
            $p('Assoc. Prof. Rudolph Joshua U. Candare', 'rudolphjoshua.candare@carsu.edu.ph', 'BSIS Research Chair / CISCon Member', 'College of Computing and Information Sciences', 'qa_accreditation'),
            $p('Engr. James Earl D. Cubillas', 'jamesearl.cubillas@carsu.edu.ph', 'Venue & Lab Equipment Committee', 'College of Computing and Information Sciences', 'logistics_ops'),
            $p('Mr. Clark Justine L. Gonzales', 'clarkjustine.gonzales@carsu.edu.ph', 'Physical Plant & Technical Multimedia', 'College of Computing and Information Sciences', 'logistics_ops'),
            $p('Mr. Jar-Ar F. Escrin', 'jarar.escrin@carsu.edu.ph', 'Venue Preparations & Overall Documents', 'College of Computing and Information Sciences', 'logistics_ops'),
            $p('Mr. Apple John Capunan', 'applejohn.capunan@carsu.edu.ph', 'Venue Preparations & Overall Documents', 'College of Computing and Information Sciences', 'logistics_ops'),
            $p('Mr. Jestoni G. Mabaga', 'jestoni.mabaga@carsu.edu.ph', 'Venue Preparations & Food Committee', 'College of Computing and Information Sciences', 'logistics_ops'),
            $p('Mr. Rene R. Longakit', 'rene.longakit@carsu.edu.ph', 'Venue Preparations & Overall Documents', 'College of Computing and Information Sciences', 'logistics_ops'),

            $p('Ms. Hannah Faye A. Capoy', 'hannahfaye.capoy@carsu.edu.ph', 'Awards, Token & Certificates Chair / Curriculum Chair', 'College of Computing and Information Sciences', 'secretariat_docs'),
            $p('Engr. Alfred Dennis B. Balamad', 'alfreddennis.balamad@carsu.edu.ph', 'Awards, Token & Certificates Member', 'Caraga State University', 'logistics_ops'),
            $p('Ms. Jenelyn R. Asis', 'jenelyn.asis@carsu.edu.ph', 'CISCon Co-Chair / Service Orientation Co-Chair', 'College of Computing and Information Sciences', 'executive_chair'),
            $p('Prof. Maria Besa Joy M. Ortuyo', 'mariabesajoy.ortuyo@carsu.edu.ph', 'COE Criterion 2 Chair / Students & Faculty Chair', 'College of Computing and Information Sciences', 'qa_accreditation'),

            $p('Ms. Joanna Victoria S. Pitao', 'joannavictoria.pitao@carsu.edu.ph', 'Programs & Invitations Chair / PEO Chair', 'College of Computing and Information Sciences', 'program_comms'),
            $p('Ms. Mary Rose O. Raz', 'maryrose.raz@carsu.edu.ph', 'Library & Script Prep Chair / Overall Docs Co-Chair', 'College of Computing and Information Sciences', 'secretariat_docs'),
            $p('Mr. Paulo A. Duga', 'paulo.duga@carsu.edu.ph', 'Student Support Chair / COE Criterion 3 Co-Chair', 'College of Computing and Information Sciences', 'secretariat_docs'),
            $p('Mr. Jayson C. Dollete', 'jayson.dollete@carsu.edu.ph', 'Service Orientation & Extension Chair', 'College of Computing and Information Sciences', 'program_comms'),
            $p('Engr. Lovely Mae Dagsa-Balamad', 'lovelymae.dagsabalamad@carsu.edu.ph', 'Programs & Invitations Member', 'Caraga State University', 'program_comms'),
            $p('Engr. Jude D. Llenarez', 'jude.llenarez@carsu.edu.ph', 'Programs & Invitations Member', 'Caraga State University', 'program_comms'),
            $p('Ms. Kimberly Ann B. Palaran', 'kimberlyann.palaran@carsu.edu.ph', 'Performance of Graduates Chair / Programs Member', 'College of Computing and Information Sciences', 'qa_accreditation'),
            $p('Ms. Clarielyn Y. Grado', 'clarielyn.grado@carsu.edu.ph', 'Programs, Script Prep & Document Preparation', 'College of Computing and Information Sciences', 'secretariat_docs'),

            $p('Asst. Prof. Regien B. Nakazato', 'regien.nakazato@carsu.edu.ph', 'Secretariat & Documentation Chair / COE Co-Chair', 'College of Computing and Information Sciences', 'secretariat_docs'),
            $p('Prof. Jane Francis P. Jaictin', 'janefrancis.jaictin@carsu.edu.ph', 'Secretariat & Documentation / Program Improvement', 'College of Computing and Information Sciences', 'secretariat_docs'),
            $p('Engr. May Rose B. Osoteo', 'mayrose.osoteo@carsu.edu.ph', 'Secretariat & Documentation Member', 'Caraga State University', 'secretariat_docs'),

            // --- BSIS 435 / PICAB / BSDS 350 / COE 755 Additional Faculty ---
            $p('Dr. Gleen A. Dalaorao', 'gleen.dalaorao@carsu.edu.ph', 'VMGO / FS-Marketability Member', 'College of Computing and Information Sciences', 'qa_accreditation'),
            $p('Mr. Ronnel O. Cacho', 'ronnel.cacho@carsu.edu.ph', 'Laboratories Chair / COE Criterion 4 Co-Chair', 'College of Computing and Information Sciences', 'logistics_ops'),
            $p('Mr. Elbert S. Moyon', 'elbert.moyon@carsu.edu.ph', 'Facilities & Research Creativity Chair', 'College of Computing and Information Sciences', 'logistics_ops'),
            $p('Dr. Luisito I. Tabada', 'luisito.tabada@carsu.edu.ph', 'Administration Area Chair / FS-Adviser', 'College of Computing and Information Sciences', 'executive_chair'),
            $p('Mr. Edsel Matt O. Morales', 'edselmatt.morales@carsu.edu.ph', 'Narrative Research & FS-Administrative', 'College of Computing and Information Sciences', 'secretariat_docs'),
            $p('Mr. Jabez Ian Chris D. Penalver', 'jabezianchris.penalver@carsu.edu.ph', 'Narrative Research Member', 'College of Computing and Information Sciences', 'secretariat_docs'),
            $p('Mr. John Michael F. Cutamora', 'johnmichael.cutamora@carsu.edu.ph', 'Video Preparation Chair / Co-Chair', 'College of Computing and Information Sciences', 'media_design_av'),
            $p('Prof. Jenie P. Nabas', 'jenie.nabas@carsu.edu.ph', 'Institutional Support Chair / International Linkages', 'College of Computing and Information Sciences', 'program_comms'),
            $p('Assoc. Prof. James V. Presbitero', 'james.presbitero@carsu.edu.ph', 'Planning Process Chair / FS-Adviser', 'College of Computing and Information Sciences', 'qa_accreditation'),
            $p('Ms. Gwynn Britney P. Malana', 'gwynnbritney.malana@carsu.edu.ph', 'COE Overall Document Preparation Chair', 'College of Computing and Information Sciences', 'secretariat_docs'),
            $p('Dr. Mark Phil B. Pacot', 'markphil.pacot@carsu.edu.ph', 'BSDS Curriculum & COE International Outlook', 'College of Computing and Information Sciences', 'qa_accreditation'),
            $p('Asst. Prof. Cherry I. Tabada', 'cherry.tabada@carsu.edu.ph', 'BSEMC FS-Financial / PICAB Students Member', 'College of Computing and Information Sciences', 'finance_metrics'),
            $p('Ms. Angel Lorraine M. Morales', 'angellorraine.morales@carsu.edu.ph', 'BSDS Program Chairperson', 'College of Computing and Information Sciences', 'executive_chair'),
            $p('Mr. John Binze B. Escol', 'johnbinze.escol@carsu.edu.ph', 'COE Learner Quality Co-Chair / BSDS Library', 'College of Computing and Information Sciences', 'qa_accreditation'),
            $p('Dr. Takeyasu V. Nakazato', 'takeyasu.nakazato@carsu.edu.ph', 'BSDS FS-Adviser / CISCon Member', 'College of Computing and Information Sciences', 'qa_accreditation'),
            $p('Ms. Glaicel A. Araneta', 'glaicel.araneta@carsu.edu.ph', 'COE Staff Development Co-Chair / Video Prep', 'College of Computing and Information Sciences', 'secretariat_docs'),
            $p('Mr. Robert Lee M. Bawiga', 'robertlee.bawiga@carsu.edu.ph', 'COE Innovation Co-Chair / BSEMC FS-Technical', 'College of Computing and Information Sciences', 'logistics_ops'),
            $p('Mr. Kent T. Espejon', 'kent.espejon@carsu.edu.ph', 'BSEMC Program Chairperson / Video Prep Chair', 'College of Computing and Information Sciences', 'media_design_av'),
            $p('Mr. Paolo L. Pacaldo', 'paolo.pacaldo@carsu.edu.ph', 'COE Criterion 4 Co-Chair / BSEMC Lab Equipment', 'College of Computing and Information Sciences', 'logistics_ops'),
            $p('Mr. Nathan Kit A. Berro', 'nathankit.berro@carsu.edu.ph', 'BSDS & BSEMC FS-Financial Committee', 'College of Computing and Information Sciences', 'finance_metrics'),
            $p('Mr. Nerison S. Pitogo', 'nerison.pitogo@carsu.edu.ph', 'CISCon Organizing Member', 'College of Computing and Information Sciences', 'subconference_member'),
            $p('Ms. Jordylene G. Sagusay', 'jordylene.sagusay@carsu.edu.ph', 'COE Staff Development Co-Chair / BSDS Financial', 'College of Computing and Information Sciences', 'finance_metrics'),
            $p('Ms. Rejeanfe G. Sanchez', 'rejeanfe.sanchez@carsu.edu.ph', 'COE International Outlook Co-Chair / Institutional Support', 'College of Computing and Information Sciences', 'program_comms'),
            $p('Ms. Hannah Mae B. Manaya', 'hannahmae.manaya@carsu.edu.ph', 'PICAB Overall Prep & CISCon Member', 'College of Computing and Information Sciences', 'secretariat_docs'),
            $p('Mr. Klint Jerald L. Matugas', 'klintjerald.matugas@carsu.edu.ph', 'COE Learner and Graduate Quality Member', 'College of Computing and Information Sciences', 'subconference_member'),
            $p('Mr. Al Christian Plaza', 'alchristian.plaza@carsu.edu.ph', 'COE Staff Development Tradition Member', 'College of Computing and Information Sciences', 'subconference_member'),
            $p('Mr. Junward B. Megullas', 'junward.megullas@carsu.edu.ph', 'COE Culture of Research and Creativity Member', 'College of Computing and Information Sciences', 'subconference_member'),
            $p('Ms. Fritzie T. Nuñez', 'fritzie.nunez@carsu.edu.ph', 'COE International Outlook Member', 'College of Computing and Information Sciences', 'program_comms'),
            $p('Ms. Mary Abigail D. Soliva', 'maryabigail.soliva@carsu.edu.ph', 'COE Service Orientation Member', 'College of Computing and Information Sciences', 'program_comms'),

            // --- LIKHA 2026 Working Committees (S.O. 521, s. 2026) ---
            $p('Ms. Mary Pilar J. Barber', 'marypilar.barber@carsu.edu.ph', 'COE Service Orientation Co-Chair / Organizing Member', 'Caraga State University', 'program_comms'),
            $p('Engr. Marlon M. Auguis', 'marlon.auguis@carsu.edu.ph', 'Organizing Committee Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Jean S. Hubo', 'jean.hubo@carsu.edu.ph', 'Organizing Committee Member', 'Caraga State University', 'subconference_member'),
            $p('Mr. Teodoro Castro Abrea Jr.', 'teodorocastro.abrea@carsu.edu.ph', 'Organizing Committee Member', 'Caraga State University', 'subconference_member'),
            $p('Mr. Adelberto G. Laplana', 'adelberto.laplana@carsu.edu.ph', 'Organizing Committee Member', 'Caraga State University', 'subconference_member'),
            $p('Dr. Deomila B. Mamaoag', 'deomila.mamaoag@carsu.edu.ph', 'Organizing Committee Member', 'Caraga State University', 'subconference_member'),

            $p('Prof. Kenneth Ciudad', 'kenneth.ciudad@carsu.edu.ph', 'Program Secretariat & Invitation Chair', 'Caraga State University', 'secretariat_docs'),
            $p('Ms. Maydejan A. Cubol', 'maydejan.cubol@carsu.edu.ph', 'Program Secretariat & Invitation Co-Chair', 'Caraga State University', 'secretariat_docs'),
            $p('Mr. Ian Kent A. Tejamo', 'iankent.tejamo@carsu.edu.ph', 'Event Hosts & Masters of Ceremony Chair', 'Caraga State University', 'program_comms'),
            $p('Ms. Threcita May L. Nellas', 'threcitamay.nellas@carsu.edu.ph', 'Program Secretariat & Invitation Member', 'Caraga State University', 'secretariat_docs'),
            $p('Mr. Jennie Dedumo', 'jennie.dedumo@carsu.edu.ph', 'Program Secretariat & Invitation Member', 'Caraga State University', 'secretariat_docs'),
            $p('Ms. Grace T. Flores', 'grace.flores@carsu.edu.ph', 'Program Secretariat & Invitation Member', 'Caraga State University', 'secretariat_docs'),
            $p('Prof. Vincent N. Cotoron', 'vincent.cotoron@carsu.edu.ph', 'Program Secretariat & ICARES Member', 'Caraga State University', 'secretariat_docs'),
            $p('Dr. Ordem K. Maglente', 'ordem.maglente@carsu.edu.ph', 'Program Secretariat / Leis & HuESSCon Member', 'Caraga State University', 'secretariat_docs'),
            $p('Engr. Novie Dave B. Perez', 'noviedave.perez@carsu.edu.ph', 'Program Secretariat / B2C Member', 'Caraga State University', 'secretariat_docs'),
            $p('Dr. Marichu D. Tulang', 'marichu.tulang@carsu.edu.ph', 'Program Secretariat & Invitation Member', 'Caraga State University', 'secretariat_docs'),
            $p('Engr. Lord Boy Silong', 'lordboy.silong@carsu.edu.ph', 'Program Secretariat & Invitation Member', 'Caraga State University', 'secretariat_docs'),
            $p('Engr. James Audrey Guian G. Roluna', 'jamesaudreyguian.roluna@carsu.edu.ph', 'Program Secretariat & Invitation Member', 'Caraga State University', 'secretariat_docs'),
            $p('Mr. John Carlo E. Ladia', 'johncarlo.ladia@carsu.edu.ph', 'Program Secretariat & Invitation Member', 'Caraga State University', 'secretariat_docs'),
            $p('Ms. Loressa Joy D. Paguta', 'loressajoy.paguta@carsu.edu.ph', 'Program Secretariat & HuESSCon Member', 'Caraga State University', 'secretariat_docs'),

            $p('Dr. Chime Garcia', 'chime.garcia@carsu.edu.ph', 'Registration & Certificate Chair', 'Caraga State University', 'secretariat_docs'),
            $p('Ms. Joanne Langres', 'joanne.langres@carsu.edu.ph', 'Registration & Certificate Co-Chair', 'Caraga State University', 'secretariat_docs'),
            $p('Mr. Glenn B. Engalgado', 'glenn.engalgado@carsu.edu.ph', 'Registration & Certificate Member', 'Caraga State University', 'secretariat_docs'),
            $p('Dr. Rolly N. Apdo', 'rolly.apdo@carsu.edu.ph', 'Registration & HuESSCon Member', 'Caraga State University', 'secretariat_docs'),
            $p('Ms. Ma. Kuh Shiela Anne T. Ladera', 'makuhshielaanne.ladera@carsu.edu.ph', 'Registration & ICARES Member', 'Caraga State University', 'secretariat_docs'),
            $p('Engr. June Love E. Gesta', 'junelove.gesta@carsu.edu.ph', 'Registration & Geo-STEMS Member', 'Caraga State University', 'secretariat_docs'),
            $p('Ms. Maricel C. Palasan', 'maricel.palasan@carsu.edu.ph', 'Registration & HuESSCon Member', 'Caraga State University', 'secretariat_docs'),
            $p('Dr. Breix Michael G. Agua', 'breixmichael.agua@carsu.edu.ph', 'Registration & Certificate Member', 'Caraga State University', 'secretariat_docs'),
            $p('Ms. Jil Shamma R. Galang', 'jilshamma.galang@carsu.edu.ph', 'Registration & Certificate Member', 'Caraga State University', 'secretariat_docs'),
            $p('Ms. Ailyn A. Ratilla', 'ailyn.ratilla@carsu.edu.ph', 'Registration & Certificate Member', 'Caraga State University', 'secretariat_docs'),

            $p('Ms. Kimberly Buna', 'kimberly.buna@carsu.edu.ph', 'Program Graphic Design & Website Member', 'Caraga State University', 'media_design_av'),
            $p('Ms. Chara Q. Giray', 'chara.giray@carsu.edu.ph', 'Program Graphic Design & Website Member', 'Caraga State University', 'media_design_av'),
            $p('Mr. Abzonie B. Reno', 'abzonie.reno@carsu.edu.ph', 'Graphic Design / HuESSCon Member', 'Caraga State University', 'media_design_av'),

            $p('Dr. Nathalie L. Daminar', 'nathalie.daminar@carsu.edu.ph', 'Leis, Tokens, Plaques & Kit Chair', 'Caraga State University', 'logistics_ops'),
            $p('Mr. Julito A. Puebla Jr.', 'julito.puebla@carsu.edu.ph', 'Leis, Tokens & Kit Co-Chair', 'Caraga State University', 'logistics_ops'),
            $p('Ms. Ivy Naptong', 'ivy.naptong@carsu.edu.ph', 'Leis, Tokens & Kit Member', 'Caraga State University', 'logistics_ops'),
            $p('Ms. Sugar Gift Maraunay', 'sugargift.maraunay@carsu.edu.ph', 'Leis, Tokens & B2C Member', 'Caraga State University', 'logistics_ops'),
            $p('Ms. Ailene B. Budiongan', 'ailene.budiongan@carsu.edu.ph', 'Leis, Tokens & B2C Member', 'Caraga State University', 'logistics_ops'),
            $p('Mr. Cresencio C. Cabuga Jr.', 'cresencio.cabuga@carsu.edu.ph', 'Leis, Tokens & B2C Member', 'Caraga State University', 'logistics_ops'),
            $p('Ms. Nicole M. Bajamundi', 'nicole.bajamundi@carsu.edu.ph', 'Leis, Tokens & B2C Member', 'Caraga State University', 'logistics_ops'),
            $p('Ms. Jhea J. Navarroza', 'jhea.navarroza@carsu.edu.ph', 'Leis, Tokens & Kit Member', 'Caraga State University', 'logistics_ops'),
            $p('Ms. Divine Kezia P. Tan', 'divinekezia.tan@carsu.edu.ph', 'Leis, Tokens & B2C Member', 'Caraga State University', 'logistics_ops'),
            $p('Ms. Desiree F. Gonzales', 'desiree.gonzales@carsu.edu.ph', 'Leis, Tokens & HuESSCon Member', 'Caraga State University', 'logistics_ops'),

            $p('Ms. Merinessa D. Gonzaga', 'merinessa.gonzaga@carsu.edu.ph', 'Finance Committee Co-Chair', 'Caraga State University', 'finance_metrics'),
            $p('Ms. Anna Victoria T. Ducena', 'annavictoria.ducena@carsu.edu.ph', 'Finance Committee Member', 'Caraga State University', 'finance_metrics'),
            $p('Ms. Irene Grace V. Satore', 'irenegrace.satore@carsu.edu.ph', 'Finance Committee Member', 'Caraga State University', 'finance_metrics'),
            $p('Ms. Jovelyn C. Miral', 'jovelyn.miral@carsu.edu.ph', 'Finance Committee Member', 'Caraga State University', 'finance_metrics'),
            $p('Mr. Joven P. Jampac', 'joven.jampac@carsu.edu.ph', 'Finance Committee Member', 'Caraga State University', 'finance_metrics'),

            $p('Mr. Julius L. Ocmen', 'julius.ocmen@carsu.edu.ph', 'Procurement & Acquisition Chair', 'Caraga State University', 'logistics_ops'),
            $p('Mr. Karl Mars Glenn R. Cane', 'karlmarsglenn.cane@carsu.edu.ph', 'Procurement & Acquisition Co-Chair', 'Caraga State University', 'logistics_ops'),

            $p('Prof. Sheila Rae Permanes', 'sheilarae.permanes@carsu.edu.ph', 'Accommodation & Transportation Chair', 'Caraga State University', 'logistics_ops'),
            $p('Engr. Ena Ibarra', 'ena.ibarra@carsu.edu.ph', 'Accommodation & Transportation Co-Chair', 'Caraga State University', 'logistics_ops'),
            $p('Mr. Esmeraldo Catipan', 'esmeraldo.catipan@carsu.edu.ph', 'Accommodation & Transportation Member', 'Caraga State University', 'logistics_ops'),
            $p('Mr. Alfredo M. Monoy', 'alfredo.monoy@carsu.edu.ph', 'Accommodation & Transportation Member', 'Caraga State University', 'logistics_ops'),
            $p('Mr. Christopher F. Sison', 'christopher.sison@carsu.edu.ph', 'Accommodation & Transportation Member', 'Caraga State University', 'logistics_ops'),
            $p('Mr. Retchie C. Capangpangan', 'retchie.capangpangan@carsu.edu.ph', 'Accommodation & Transportation Member', 'Caraga State University', 'logistics_ops'),
            $p('Mr. Allan M. Albero', 'allan.albero@carsu.edu.ph', 'Accommodation & Transportation Member', 'Caraga State University', 'logistics_ops'),

            $p('Engr. Mariel M. Delo', 'mariel.delo@carsu.edu.ph', 'Venue Preparation & Restoration Chair', 'Caraga State University', 'logistics_ops'),
            $p('Mr. John Michael A. Dulawan', 'johnmichael.dulawan@carsu.edu.ph', 'Venue Preparation & Restoration Member', 'Caraga State University', 'logistics_ops'),
            $p('Mr. Zynur Chris P. Toraja', 'zynurchris.toraja@carsu.edu.ph', 'Venue Restoration & Stage Decor Member', 'Caraga State University', 'logistics_ops'),

            $p('Dr. Shiela Badiang', 'shiela.badiang@carsu.edu.ph', 'Reception & HuESSCon Chairperson', 'Caraga State University', 'executive_chair'),
            $p('Ms. Shiela Toralba', 'shiela.toralba@carsu.edu.ph', 'Reception Co-Chair & HuESSCon Member', 'Caraga State University', 'program_comms'),
            $p('Ms. Jessa Marie B. Sabado', 'jessamarie.sabado@carsu.edu.ph', 'Reception, Ushers & Usherettes Member', 'Caraga State University', 'program_comms'),
            $p('Ms. Febie Paglinawan', 'febie.paglinawan@carsu.edu.ph', 'Reception, Ushers & Usherettes Member', 'Caraga State University', 'program_comms'),
            $p('Ms. Clarisse Torayno', 'clarisse.torayno@carsu.edu.ph', 'Reception, Ushers & Usherettes Member', 'Caraga State University', 'program_comms'),
            $p('Ms. Lizlit C. Cabag', 'lizlit.cabag@carsu.edu.ph', 'Reception, Ushers & Usherettes Member', 'Caraga State University', 'program_comms'),
            $p('Mr. Rex B. Makinano', 'rex.makinano@carsu.edu.ph', 'Reception, Ushers & Usherettes Member', 'Caraga State University', 'program_comms'),

            $p('Dr. Elizabeth Parac', 'elizabeth.parac@carsu.edu.ph', 'Stage Decoration Chair / ICARES Co-Chair', 'Caraga State University', 'media_design_av'),
            $p('Mr. Edmar Legarse Baluyot', 'edmar.baluyot@carsu.edu.ph', 'Stage Decoration Co-Chair', 'Caraga State University', 'media_design_av'),
            $p('Mr. Ray Angelo Salva', 'rayangelo.salva@carsu.edu.ph', 'Tarpaulin Committee Member', 'Caraga State University', 'media_design_av'),
            $p('Mr. John Angel Bollozos', 'johnangel.bollozos@carsu.edu.ph', 'Tarpaulin Committee Member', 'Caraga State University', 'media_design_av'),
            $p('Mr. John Albert M. Quijano', 'johnalbert.quijano@carsu.edu.ph', 'Tarpaulin & HuESSCon Member', 'Caraga State University', 'media_design_av'),
            $p('Ms. Jayzel O. Dela Peña', 'jayzel.delapena@carsu.edu.ph', 'Stage Decoration Member', 'Caraga State University', 'media_design_av'),
            $p('Mr. Delwin D. Capuyo', 'delwin.capuyo@carsu.edu.ph', 'Stage Decoration Member', 'Caraga State University', 'media_design_av'),

            $p('Engr. Jobelle Capilitan', 'jobelle.capilitan@carsu.edu.ph', 'Technical & Multimedia Chair', 'Caraga State University', 'media_design_av'),
            $p('Ms. Aquessa Piamonte', 'aquessa.piamonte@carsu.edu.ph', 'Social Media Chair / Technical Co-Chair', 'Caraga State University', 'media_design_av'),
            $p('Mr. Rodny L. Genon', 'rodny.genon@carsu.edu.ph', 'Social Media Co-Chair / Technical Member', 'Caraga State University', 'media_design_av'),
            $p('Mr. Marc Gerasmio', 'marc.gerasmio@carsu.edu.ph', 'Technical & Multimedia Member', 'Caraga State University', 'media_design_av'),
            $p('Mr. Christian T. Perez', 'christian.perez@carsu.edu.ph', 'Technical & Multimedia Member', 'Caraga State University', 'media_design_av'),
            $p('Mr. Cyril B. Laag', 'cyril.laag@carsu.edu.ph', 'Technical & Multimedia Member', 'Caraga State University', 'media_design_av'),
            $p('Mr. Kier Patrick Empang', 'kierpatrick.empang@carsu.edu.ph', 'Technical & Multimedia Member', 'Caraga State University', 'media_design_av'),

            $p('Ms. Myan May Declaro', 'myanmay.declaro@carsu.edu.ph', 'Social Media & Documentation Member', 'Caraga State University', 'media_design_av'),
            $p('Mr. Cedrick Roa', 'cedrick.roa@carsu.edu.ph', 'Social Media & Documentation Member', 'Caraga State University', 'media_design_av'),
            $p('Mr. Roider Talingting', 'roider.talingting@carsu.edu.ph', 'Social Media & Documentation Member', 'Caraga State University', 'media_design_av'),
            $p('Mr. Mark Angelo C. Pineda', 'markangelo.pineda@carsu.edu.ph', 'Social Media & HuESSCon Member', 'Caraga State University', 'media_design_av'),
            $p('Mr. Kent Adrianne V. Vinatero', 'kentadrianne.vinatero@carsu.edu.ph', 'Social Media & Documentation Member', 'Caraga State University', 'media_design_av'),

            $p('Ms. Angelica Labiano', 'angelica.labiano@carsu.edu.ph', 'Event Host & Master of Ceremony', 'Caraga State University', 'program_comms'),
            $p('Ms. Jennifer A. Tangonan', 'jennifer.tangonan@carsu.edu.ph', 'Food Committee Member', 'Caraga State University', 'logistics_ops'),
            $p('Mr. Jayrald Mombay', 'jayrald.mombay@carsu.edu.ph', 'Food Committee Member', 'Caraga State University', 'logistics_ops'),

            $p('Ms. Joy Mariz Otero', 'joymariz.otero@carsu.edu.ph', 'Evaluation Committee Chair', 'Caraga State University', 'qa_accreditation'),
            $p('Ms. Shierly F. Agaid', 'shierly.agaid@carsu.edu.ph', 'Evaluation Committee Co-Chair', 'Caraga State University', 'qa_accreditation'),
            $p('Ms. Rhea Lynne E. Fuentes', 'rhealynne.fuentes@carsu.edu.ph', 'Evaluation & HuESSCon Member', 'Caraga State University', 'qa_accreditation'),

            $p('Engr. Marilou Umpad', 'marilou.umpad@carsu.edu.ph', 'Peace & Order Committee Chair', 'Caraga State University', 'logistics_ops'),
            $p('Mr. Warren Harvey T. Lecciones', 'warrenharvey.lecciones@carsu.edu.ph', 'Peace & Order Committee Member', 'Caraga State University', 'logistics_ops'),
            $p('Ms. Bridget Faye Evangelista', 'bridgetfaye.evangelista@carsu.edu.ph', 'Peace & Order Committee Member', 'Caraga State University', 'logistics_ops'),

            $p('Dr. Temmy Vales', 'temmy.vales@carsu.edu.ph', 'Resource Generation & Sponsorship Chair', 'Caraga State University', 'program_comms'),
            $p('Dr. Marco Laurence M. Budlayan', 'marcolaurence.budlayan@carsu.edu.ph', 'Resource Generation Co-Chair', 'Caraga State University', 'program_comms'),
            $p('Dr. Jesson V. Butcon', 'jesson.butcon@carsu.edu.ph', 'Resource Generation Member', 'Caraga State University', 'program_comms'),
            $p('Dr. Karen B. Ambray', 'karen.ambray@carsu.edu.ph', 'Resource Generation Member', 'Caraga State University', 'program_comms'),
            $p('Prof. Genesis Jared A. Cutamora', 'genesisjared.cutamora@carsu.edu.ph', 'Resource Generation Member', 'Caraga State University', 'program_comms'),

            $p('Dr. Glenn Garcia', 'glenn.garcia@carsu.edu.ph', 'International Engagement Chair', 'Caraga State University', 'program_comms'),
            $p('Dr. Maria Elma Quiao-Won', 'mariaelma.quiaowon@carsu.edu.ph', 'International Engagement Co-Chair', 'Caraga State University', 'program_comms'),

            $p('Dr. Adam Roy V. Galolo', 'adamroy.galolo@carsu.edu.ph', 'Cultural & Performances Co-Chair', 'Caraga State University', 'program_comms'),
            $p('Mr. Vince Eduard Danday', 'vinceeduard.danday@carsu.edu.ph', 'Cultural & HuESSCon Member', 'Caraga State University', 'program_comms'),
            $p('Mr. Oscar Jose M. Fajardo', 'oscarjose.fajardo@carsu.edu.ph', 'Cultural & HuESSCon Member', 'Caraga State University', 'program_comms'),
            $p('Ms. Jezriel Valdihueza', 'jezriel.valdihueza@carsu.edu.ph', 'Cultural & Performances Member', 'Caraga State University', 'program_comms'),
            $p('Mr. Rodford Oppus', 'rodford.oppus@carsu.edu.ph', 'Cultural & Performances Member', 'Caraga State University', 'program_comms'),

            // --- ICARES 2026 Subconference ---
            $p('Prof. Henson Dejarme', 'henson.dejarme@carsu.edu.ph', 'ICARES Overall Chair', 'Caraga State University', 'executive_chair'),
            $p('Dr. Roger Sarmiento', 'roger.sarmiento@carsu.edu.ph', 'ICARES Co-Chair', 'Caraga State University', 'executive_chair'),
            $p('Dr. Frances May Pizon', 'francesmay.pizon@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Lady Joie Baloteti', 'ladyjoie.baloteti@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Angel Baybayon', 'angel.baybayon@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Dixie Dumaguing', 'dixie.dumaguing@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Mr. Kirby Feller Lagas', 'kirbyfeller.lagas@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Mr. Hansen Rose Escobido', 'hansenrose.escobido@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Mr. Regjel Frans Balingit', 'regjelfrans.balingit@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Angel Lyn Mirayo', 'angellyn.mirayo@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Jeszianlenn Plaza', 'jeszianlenn.plaza@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Diana Juliet S. Anduyan', 'dianajuliet.anduyan@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Dr. Ian Neil dela Cruz', 'ianneil.delacruz@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Angeline Atacador', 'angeline.atacador@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Dr. Edilberto Cuaresma Jr.', 'edilberto.cuaresma@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Mr. Raphael Terrazola', 'raphael.terrazola@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Geneveive Quisto', 'geneveive.quisto@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Mr. Milburn Oba-ob', 'milburn.obaob@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Mariel Escobal', 'mariel.escobal@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Jade Jusoy', 'jade.jusoy@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Mayvel Suan', 'mayvel.suan@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Mr. Ruel Apas', 'ruel.apas@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Kaye Pajaron', 'kaye.pajaron@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Mr. Junar Lingo', 'junar.lingo@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Jeriel Rendeza', 'jeriel.rendeza@carsu.edu.ph', 'ICARES Subconference Member', 'Caraga State University', 'subconference_member'),

            // --- HuESSCon Subconference ---
            $p('Dr. Leo Codilla', 'leo.codilla@carsu.edu.ph', 'HuESSCon Co-Chair', 'Caraga State University', 'executive_chair'),
            $p('James R. Potente', 'james.potente@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Jay R Logronio', 'jayr.logronio@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Christine Joy P. Aguipon', 'christinejoy.aguipon@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Kristyflor A. Fajarito', 'kristyflor.fajarito@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Esther Faith B. Montilla', 'estherfaith.montilla@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ofelia Villanueva', 'ofelia.villanueva@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Connie Fern B. Miranda', 'conniefern.miranda@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Vincent Vergara', 'vincent.vergara@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Myron T. Cubillan', 'myron.cubillan@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Apple Jane S. Lima', 'applejane.lima@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Petervir A. Paz', 'petervir.paz@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Mischelle M. Madamesila', 'mischelle.madamesila@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Rhea Adrianne G. Gambe', 'rheaadrianne.gambe@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Kyle Joshua R. Coles', 'kylejoshua.coles@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Joseph Richele Apatan', 'josephrichele.apatan@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Donalie G. Gesta', 'donalie.gesta@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ralph Bryan M. Jatap', 'ralphbryan.jatap@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Alvie Jean G. Rebuera', 'alviejean.rebuera@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Janine Gelaga', 'janine.gelaga@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('May Rose C. Dorico', 'mayrose.dorico@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Mikee Macasocol', 'mikee.macasocol@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Russel Dave Landares', 'russeldave.landares@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Hazel H. Montederamos', 'hazel.montederamos@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Erlinda S. Apoli', 'erlinda.apoli@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Rolymejan S. Amante', 'rolymejan.amante@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Nylson James S. Villaflor', 'nylsonjames.villaflor@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Nizza L. Villahermosa', 'nizza.villahermosa@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ronald B. Sarsaba', 'ronald.sarsaba@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Eubert R. Tagupa', 'eubert.tagupa@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Vharga Quibod', 'vharga.quibod@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('John Michael V. Acuzar', 'johnmichael.acuzar@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Allan R. Gitanes', 'allan.gitanes@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Von T. Alesna', 'von.alesna@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Laira Dee Baroquillo', 'lairadee.baroquillo@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Jonne Pearl Alas', 'jonnepearl.alas@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Jereco F. Cultura', 'jereco.cultura@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Azriel P. Barrientos', 'azriel.barrientos@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Marlou G. Tagarao', 'marlou.tagarao@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Melvin Ligaya', 'melvin.ligaya@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Jeremiah B. Napone', 'jeremiah.napone@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Wikko A. Cubillas', 'wikko.cubillas@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Nico Jan D. Bautista', 'nicojan.bautista@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Rosalia P. Austria', 'rosalia.austria@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Hermogenes B. Aying', 'hermogenes.aying@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Tyrene Joy Basal', 'tyrenejoy.basal@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Jerson Genovia', 'jerson.genovia@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Joven R. Lanes', 'joven.lanes@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Jessica Joan Iway', 'jessicajoan.iway@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Raymart L. Teves', 'raymart.teves@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Inah Josanne Dispo', 'inahjosanne.dispo@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Brian Ellodar', 'brian.ellodar@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Jenelin Enero', 'jenelin.enero@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Olivia Rodriguez', 'olivia.rodriguez@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Rolyn Yandug', 'rolyn.yandug@carsu.edu.ph', 'HuESSCon Subconference Member', 'Caraga State University', 'subconference_member'),

            // --- Geo-STEMS 2026 Subconference ---
            $p('Engr. Meriam Makinano-Santillan', 'meriam.makinanosantillan@carsu.edu.ph', 'Geo-STEMS Co-Chair', 'College of Engineering and Geo-Sciences', 'executive_chair'),
            $p('Engr. Monalaine B. Tarnowski', 'monalaine.tarnowski@carsu.edu.ph', 'Geo-STEMS Subconference Member', 'College of Engineering and Geo-Sciences', 'subconference_member'),
            $p('Engr. Maria Belinda Campana', 'mariabelinda.campana@carsu.edu.ph', 'Geo-STEMS Subconference Member', 'College of Engineering and Geo-Sciences', 'subconference_member'),
            $p('Engr. John Rudmark L. Ebol', 'johnrudmark.ebol@carsu.edu.ph', 'Geo-STEMS Subconference Member', 'College of Engineering and Geo-Sciences', 'subconference_member'),
            $p('Engr. Jasper Obedencio', 'jasper.obedencio@carsu.edu.ph', 'Geo-STEMS Subconference Member', 'College of Engineering and Geo-Sciences', 'subconference_member'),
            $p('Engr. Dominique Magpatoc', 'dominique.magpatoc@carsu.edu.ph', 'Geo-STEMS Subconference Member', 'College of Engineering and Geo-Sciences', 'subconference_member'),
            $p('Mr. Nichole Anthony Pacle', 'nicholeanthony.pacle@carsu.edu.ph', 'Geo-STEMS Subconference Member', 'College of Engineering and Geo-Sciences', 'subconference_member'),
            $p('Ms. Riva Karyl Varela', 'rivakaryl.varela@carsu.edu.ph', 'Geo-STEMS Subconference Member', 'College of Engineering and Geo-Sciences', 'subconference_member'),
            $p('Mr. Patrick Sam Buenavista', 'patricksam.buenavista@carsu.edu.ph', 'Geo-STEMS Subconference Member', 'College of Engineering and Geo-Sciences', 'subconference_member'),
            $p('Ms. Shaira Balidoy', 'shaira.balidoy@carsu.edu.ph', 'Geo-STEMS Subconference Member', 'College of Engineering and Geo-Sciences', 'subconference_member'),
            $p('Ms. Yvonne T. Olayvar', 'yvonne.olayvar@carsu.edu.ph', 'Geo-STEMS Subconference Member', 'College of Engineering and Geo-Sciences', 'subconference_member'),
            $p('Mr. Lloyd John Gonzales', 'lloydjohn.gonzales@carsu.edu.ph', 'Geo-STEMS Subconference Member', 'College of Engineering and Geo-Sciences', 'subconference_member'),
            $p('Engr. Shelah Mae Hebra', 'shelahmae.hebra@carsu.edu.ph', 'Geo-STEMS Subconference Member', 'College of Engineering and Geo-Sciences', 'subconference_member'),
            $p('Engr. Stephanie Mae Salcedo-Albores', 'stephaniemae.salcedoalbores@carsu.edu.ph', 'Geo-STEMS Subconference Member', 'College of Engineering and Geo-Sciences', 'subconference_member'),

            // --- B2C 2026 Subconference ---
            $p('Dr. Earl G. Ninofranco', 'earl.ninofranco@carsu.edu.ph', 'B2C Chairperson', 'Caraga State University', 'executive_chair'),
            $p('Dr. Bocarie T. Sultan', 'bocarie.sultan@carsu.edu.ph', 'B2C Co-Chair', 'Caraga State University', 'executive_chair'),
            $p('Mr. Sammy G. Marollano Jr.', 'sammy.marollano@carsu.edu.ph', 'B2C Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Lorena T. Bas', 'lorena.bas@carsu.edu.ph', 'B2C Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Diana Rose B. Calundre', 'dianarose.calundre@carsu.edu.ph', 'B2C Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Jeharah Estrada', 'jeharah.estrada@carsu.edu.ph', 'B2C Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Alvin Orcullo', 'alvin.orcullo@carsu.edu.ph', 'B2C Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Mr. Japheth Shem Bollozos', 'japhethshem.bollozos@carsu.edu.ph', 'B2C Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Kate Minoza', 'kate.minoza@carsu.edu.ph', 'B2C Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Mr. Cyril Judah Mortola', 'cyriljudah.mortola@carsu.edu.ph', 'B2C Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Loida A. Cabaraban', 'loida.cabaraban@carsu.edu.ph', 'B2C Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Dr. Sandra Solis', 'sandra.solis@carsu.edu.ph', 'B2C Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Charisse D. Galusan', 'charisse.galusan@carsu.edu.ph', 'B2C Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Dr. Walter B. Juera', 'walter.juera@carsu.edu.ph', 'B2C Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Chari Rose Tiape', 'charirose.tiape@carsu.edu.ph', 'B2C Subconference Member', 'Caraga State University', 'subconference_member'),
            $p('Ms. Jhea J. Jomoc', 'jhea.jomoc@carsu.edu.ph', 'B2C Subconference Member', 'Caraga State University', 'subconference_member'),
        ];
    }
}

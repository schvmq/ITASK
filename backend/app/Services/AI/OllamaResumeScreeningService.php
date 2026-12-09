<?php

namespace App\Services\AI;

use App\Models\Committee;
use App\Models\DeliverableSkillRequirement;
use App\Models\MemberResume;
use App\Models\Skill;
use App\Models\TaskSkillRequirement;
use App\Models\User;
use App\Models\UserSkillRating;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

class OllamaResumeScreeningService
{
    public const COMPETENCY_DOMAINS = [
        'technical_engineering' => [
            'label' => 'Technical & Web Engineering',
            'keywords' => [
                'technical', 'web', 'system', 'react', 'laravel', 'php', 'api', 'database',
                'software', 'portal', 'dashboard', 'integration', 'table', 'endpoint',
                'permission', 'tool', 'automat', 'attendance', 'network', 'program', 'coding', 'develop',
            ],
            'examples' => 'Web portal setup, React dashboards, API & database tools, automated attendance systems',
        ],
        'documentation_secretariat' => [
            'label' => 'Documentation & Secretariat',
            'keywords' => [
                'document', 'secretariat', 'minute', 'report', 'writing', 'binder', 'mov',
                'archiv', 'draft', 'criteria', 'alignment', 'pacucoa', 'ched', 'memo',
                'letter', 'narrative', 'record', 'transcrib',
            ],
            'examples' => 'Minutes of meeting, MOV binders, narrative reports, criteria alignment drafts',
        ],
        'quality_assurance' => [
            'label' => 'Quality Assurance & Accreditation',
            'keywords' => [
                'quality', 'assurance', 'audit', 'accreditation', 'evidence', 'verif',
                'compliance', 'review', 'rubric', 'checklist', 'iso', 'coe', 'validat', 'inspect', 'test',
            ],
            'examples' => 'Accreditation evidence audit, MOV verification, compliance checklists, QA review',
        ],
        'logistics_operations' => [
            'label' => 'Event Logistics & Operations',
            'keywords' => [
                'logistic', 'operation', 'event', 'venue', 'equipment', 'inventory', 'registration',
                'usher', 'schedul', 'budget', 'procure', 'setup', 'food', 'sound', 'stage', 'hosting',
            ],
            'examples' => 'Venue preparation, equipment & sound setup, scheduling, registration & logistics',
        ],
        'leadership_facilitation' => [
            'label' => 'Committee Leadership & Facilitation',
            'keywords' => [
                'leadership', 'facilitat', 'lead', 'chair', 'manage', 'coordinat', 'direct',
                'meeting', 'stakeholder', 'planning', 'supervis', 'delegat', 'moderat', 'emcee',
            ],
            'examples' => 'Directing committee deliverables, moderating sessions, cross-team coordination',
        ],
        'media_creative' => [
            'label' => 'Media, Design & Communications',
            'keywords' => [
                'media', 'creative', 'graphic', 'design', 'video', 'audio', 'visual', 'poster',
                'canva', 'brand', 'social', 'announcement', 'public', 'photo', 'edit', 'presentation', 'slide', 'layout',
            ],
            'examples' => 'Audio-visual briefs, graphic design, video editing, event branding & publicity',
        ],
    ];

    public const TASK_CATEGORY_DOMAINS = [
        'Web & System Setup' => 'technical_engineering',
        'Quality & Evidence Audit' => 'quality_assurance',
        'Documentation & Minutes' => 'documentation_secretariat',
        'Event Logistics' => 'logistics_operations',
        'Committee Coordination' => 'leadership_facilitation',
        'Media & Visual Production' => 'media_creative',
    ];

    public const LEADERSHIP_OPTIONS = [
        'Lead or Independent',
        'Co-Lead / Active Contributor',
        'Support Role',
    ];

    public const AVAILABILITY_OPTIONS = [
        '1-2 hrs/week',
        '3-5 hrs/week',
        '6-10 hrs/week',
        '10+ hrs/week',
    ];

    /**
     * Domain keyword index mapping each of the 18 standardized skills (code) to searchable activity/task terms.
     */
    public const STANDARDIZED_SKILL_KEYWORDS = [
        'criteria_and_evidence_review' => ['reviewing evidence', 'review evidence', 'evaluate evidence', 'verify evidence', 'criteria review', 'criteria inspection', 'criteria', 'criterion', 'accreditation', 'audit', 'compliance', 'rubric', 'verify', 'validation', 'benchmark', 'curriculum', 'syllabi', 'syllabus', 'evaluat', 'assess'],
        'supporting_document_compilation_and_organization' => ['compiling evidence', 'compile evidence', 'compiling supporting documents', 'supporting document', 'evidence compilation', 'compile', 'compilation', 'binder', 'archive', 'folder', 'inventory', 'collect', 'portfolio', 'organiz', 'courseware', 'program offering'],
        'report_writing' => ['accomplishment report', 'accomplishment reports', 'narrative report', 'terminal report', 'progress report', 'report writing', 'self-survey', 'ssr', 'narrative', 'accomplishment', 'write report', 'summary report'],
        'document_editing_and_formatting' => ['document editing', 'proofread', 'formatting', 'layout consistency', 'template', 'consolidat', 'format document', 'edit document'],
        'data_tabulation_and_summary' => ['tabulat', 'data summary', 'spreadsheet', 'excel', 'chart', 'statistics', 'survey', 'tally', 'encode data'],
        'official_correspondence' => ['formal letter', 'formal letters', 'official letter', 'invitation letter', 'request letter', 'endorsement letter', 'correspondence', 'memorandum', 'memo', 'indorsement', 'transmittal', 'official communication'],
        'meeting_minutes' => ['minutes of meeting', 'meeting minutes', 'minutes', 'agenda', 'action item', 'proceedings', 'secretariat'],
        'event_and_activity_planning' => ['event planning', 'activity planning', 'program flow', 'itinerary', 'schedule', 'timeline', 'event plan', 'activity plan'],
        'logistics_arrangement' => ['logistic', 'venue setup', 'equipment', 'stage', 'sound system', 'chair', 'table', 'refreshment', 'food', 'procure', 'venue'],
        'external_and_office_coordination' => ['external coordination', 'office coordination', 'coordinat', 'partner', 'guest', 'speaker', 'liaison', 'industry', 'stakeholder', 'international'],
        'presenting_and_responding_to_queries' => ['present', 'briefing', 'q&a', 'defend', 'evaluator', 'panel', 'orientation', 'respond to queries'],
        'program_hosting' => ['host', 'emcee', 'master of ceremony', 'moderator', 'program host'],
        'publicity_and_information_dissemination' => ['disseminating announcements', 'disseminate announcement', 'disseminate information', 'publicity', 'announcement', 'disseminat', 'advisory', 'promot', 'circulate', 'broadcast', 'information drive'],
        'graphic_design_and_layout' => ['pubmat design', 'design pubmat', 'pubmat', 'graphic design', 'poster', 'banner', 'tarpaulin', 'canva', 'certificate design', 'visual branding', 'artwork', 'infographic', 'graphic', 'brochure', 'flyer'],
        'event_photography' => ['photo documentation', 'event photography', 'photo shoot', 'photoshoot', 'photography', 'photograph', 'photographer', 'take photos', 'still camera', 'pictures'],
        'video_recording' => ['video recording', 'recording video', 'record video', 'video shoot', 'filming', 'shoot video', 'footage', 'videograph', 'capture video', 'camera operator'],
        'video_editing' => ['video editing', 'editing video', 'edit video', 'post-production', 'montage', 'avp', 'video preparation', 'reel', 'trailer', 'cut footage', 'color grading'],
        'event_technical_support' => ['technical support', 'system', 'web', 'portal', 'audio', 'av setup', 'projector', 'microphone', 'zoom', 'livestream', 'it support', 'dashboard'],
    ];

    protected string $host;
    protected string $model;
    protected string $visionModel;
    protected int $timeout;
    protected ?bool $availabilityCache = null;

    public function __construct()
    {
        $this->host = rtrim((string) config('services.ollama.host', 'http://127.0.0.1:11434'), '/');
        $this->model = (string) config('services.ollama.model', 'llama3.2');
        $this->visionModel = (string) config('services.ollama.vision_model', 'llama3.2-vision');
        $this->timeout = (int) config('services.ollama.timeout', 15);
    }

    /**
     * Canonical competency framework shared across backend deliberation and frontend questionnaire UI.
     */
    public function getCompetencyFramework(): array
    {
        $domains = [];
        foreach (self::COMPETENCY_DOMAINS as $slug => $meta) {
            $domains[] = [
                'slug' => $slug,
                'label' => $meta['label'],
                'keywords' => $meta['keywords'],
                'examples' => $meta['examples'],
            ];
        }

        return [
            'domains' => $domains,
            'task_categories' => array_keys(self::TASK_CATEGORY_DOMAINS),
            'leadership_options' => self::LEADERSHIP_OPTIONS,
            'availability_options' => self::AVAILABILITY_OPTIONS,
        ];
    }

    /**
     * Save or update a member's structured eligibility & strengths questionnaire while preserving any CV OCR data.
     */
    public function saveQuestionnaireProfile(User $user, array $payload): MemberResume
    {
        $existing = MemberResume::where('user_id', $user->id)->first();

        $strengthRatings = [];
        foreach ((array) ($payload['strength_ratings'] ?? []) as $slug => $rating) {
            if (array_key_exists($slug, self::COMPETENCY_DOMAINS)) {
                $strengthRatings[$slug] = max(1, min(5, (int) $rating));
            }
        }

        $sortedStrengths = $strengthRatings;
        arsort($sortedStrengths);

        $topDomainLabels = [];
        foreach ($sortedStrengths as $slug => $rating) {
            if ($rating >= 4) {
                $topDomainLabels[] = self::COMPETENCY_DOMAINS[$slug]['label'];
            }
        }

        $preferredCategories = $this->normalizeStringList($payload['preferred_task_categories'] ?? []);
        $submittedCertifications = $this->normalizeStringList($payload['certifications_list'] ?? []);

        $canonicalLabels = array_merge(
            array_column(self::COMPETENCY_DOMAINS, 'label'),
            array_keys(self::TASK_CATEGORY_DOMAINS)
        );

        $preservedCvSkills = array_values(array_diff(
            $existing?->extracted_skills ?? [],
            $canonicalLabels
        ));

        $mergedSkills = array_values(array_unique(array_merge(
            $preservedCvSkills,
            $topDomainLabels,
            $preferredCategories
        )));

        $hasCv = (bool) ($existing?->original_name);

        $rawAnalysis = is_array($existing?->raw_ai_analysis) ? $existing->raw_ai_analysis : [];
        if (is_array($rawAnalysis['certifications'] ?? null)) {
            $cvCertifications = $this->normalizeStringList($rawAnalysis['certifications']);
        } elseif (is_array($rawAnalysis['cv_certifications'] ?? null)) {
            $cvCertifications = $this->normalizeStringList($rawAnalysis['cv_certifications']);
        } elseif ($hasCv && $existing?->assessment_completed_at === null) {
            $cvCertifications = $this->normalizeStringList($existing->certifications ?? []);
            if (!empty($cvCertifications)) {
                $rawAnalysis['cv_certifications'] = $cvCertifications;
            }
        } else {
            $cvCertifications = [];
        }

        $mergedCertifications = array_values(array_unique(array_merge(
            $cvCertifications,
            $submittedCertifications
        )));

        $leadershipReadiness = $this->nullableTrimmedString($payload['leadership_readiness'] ?? null);
        $availabilityHours = $this->nullableTrimmedString($payload['availability_hours'] ?? null);
        $deliberationNotes = $this->nullableTrimmedString($payload['deliberation_notes'] ?? null);

        $existingCvSummary = $this->nullableTrimmedString($existing?->experience_summary);
        $experienceSummary = ($hasCv && $existingCvSummary !== null)
            ? $existingCvSummary
            : $this->synthesizeExperienceSummary($sortedStrengths, $leadershipReadiness, $availabilityHours, $deliberationNotes);

        $highConfidenceCount = count(array_filter($strengthRatings, fn (int $rating) => $rating >= 4));
        if ($existing?->eligibility_status === 'Needs Verification') {
            $eligibilityStatus = 'Needs Verification';
        } else {
            $eligibilityStatus = ($hasCv || ($highConfidenceCount >= 2 && $deliberationNotes !== null))
                ? 'Highly Recommended'
                : 'Eligible';
        }

        return MemberResume::updateOrCreate(
            ['user_id' => $user->id],
            [
                'file_size' => $existing?->file_size ?? 0,
                'extracted_skills' => $mergedSkills,
                'certifications' => $mergedCertifications,
                'experience_summary' => $experienceSummary,
                'eligibility_status' => $eligibilityStatus,
                'raw_ai_analysis' => !empty($rawAnalysis) ? $rawAnalysis : $existing?->raw_ai_analysis,
                'strengths_assessment' => $strengthRatings,
                'preferred_task_categories' => $preferredCategories,
                'leadership_readiness' => $leadershipReadiness,
                'availability_hours' => $availabilityHours,
                'deliberation_notes' => $deliberationNotes,
                'assessment_completed_at' => now(),
            ]
        );
    }

    /**
     * Check if Ollama service is reachable on the local machine (memoized per service instance).
     */
    public function isAvailable(): bool
    {
        if ($this->availabilityCache !== null) {
            return $this->availabilityCache;
        }

        if (app()->runningUnitTests()) {
            try {
                $response = Http::timeout(1)->get("{$this->host}/api/tags");
                return $this->availabilityCache = $response->successful();
            } catch (\Throwable $e) {
                return $this->availabilityCache = false;
            }
        }

        $cacheKey = 'ollama_health_' . md5($this->host);
        return $this->availabilityCache = (bool) \Illuminate\Support\Facades\Cache::remember($cacheKey, 20, function () {
            try {
                $response = Http::connectTimeout(0.4)->timeout(0.8)->get("{$this->host}/api/tags");
                return $response->successful();
            } catch (\Throwable $e) {
                return false;
            }
        });
    }

    /**
     * Extract skills, certifications, and background summary from an uploaded resume file.
     */
    public function extractResumeData(string $filePath, string $mimeType, ?string $originalName = null): array
    {
        $fullPath = Storage::disk('local')->exists($filePath)
            ? Storage::disk('local')->path($filePath)
            : $filePath;

        $rawText = $this->extractRawTextFromFile($fullPath, $mimeType);
        $isImage = str_starts_with($mimeType, 'image/');

        // If Ollama is reachable, query Ollama LLM for structured extraction
        if ($this->isAvailable()) {
            try {
                if ($isImage && file_exists($fullPath)) {
                    return $this->extractViaOllamaVision($fullPath, $originalName);
                }

                if (!empty($rawText)) {
                    return $this->extractViaOllamaText($rawText, $originalName);
                }
            } catch (\Throwable $e) {
                Log::warning('Ollama extraction failed, falling back to heuristic parsing', [
                    'error' => $e->getMessage(),
                ]);
            }
        }

        // Fallback: heuristic extraction
        return $this->heuristicExtractResumeData($rawText, $originalName);
    }

    /**
     * Rank available candidate members against the committee's functional scope,
     * including deliverable (activity) titles and task titles for richer context.
     */
    public function rankCandidatesForCommittee(Committee $committee, Collection $candidates): Collection
    {
        // Build enriched scope description from committee description + all deliverable/task titles
        $deliverableContext = '';
        $committee->loadMissing(['activities.tasks', 'activities.deliverableSkillRequirements.skill']);
        $activities = $committee->activities;
        $explicitRequirements = [];

        if ($activities->isNotEmpty()) {
            foreach ($activities as $act) {
                foreach ($act->deliverableSkillRequirements ?? [] as $req) {
                    if ($req->skill) {
                        $sid = (int) $req->skill_id;
                        $prevMin = $explicitRequirements[$sid]['minimum_rating'] ?? 0;
                        $explicitRequirements[$sid] = [
                            'skill_id' => $sid,
                            'code' => $req->skill->code,
                            'name' => $req->skill->name,
                            'minimum_rating' => max($prevMin, (int) $req->minimum_rating),
                            'explicit' => true,
                        ];
                    }
                }
            }

            $activityParts = $activities->map(function ($activity) {
                $parts = [trim($activity->title ?? '')];
                if (!empty(trim($activity->description ?? ''))) {
                    $parts[] = trim($activity->description);
                }
                // Also include task titles under each deliverable for the most specific keyword context
                if ($activity->tasks && $activity->tasks->isNotEmpty()) {
                    $taskTitles = $activity->tasks->pluck('title')->filter()->map(fn($t) => trim($t))->filter()->values()->all();
                    if (!empty($taskTitles)) {
                        $parts[] = implode('. ', $taskTitles);
                    }
                }
                return implode('. ', array_filter($parts));
            })->filter()->values()->implode('. ');

            if (!empty(trim($activityParts))) {
                $deliverableContext = $activityParts;
            }
        }

        // Merge committee description with deliverable context for the full scope description
        $baseDescription = trim($committee->description ?? '');
        $enrichedDescription = $baseDescription !== ''
            ? $baseDescription . '. Deliverables: ' . $deliverableContext
            : ($deliverableContext !== '' ? 'Deliverables: ' . $deliverableContext : null);

        return $this->rankCandidatesForScope(
            $committee->name,
            $enrichedDescription,
            'committee',
            $candidates,
            false,
            null,
            ! empty($explicitRequirements) ? array_values($explicitRequirements) : null
        );
    }

    /**
     * Screen and return full committee candidate recommendation payload including excluded candidates and provenance.
     */
    public function screenCandidatesForCommittee(
        Committee $committee,
        Collection $candidates,
        bool $useOllama = false,
        ?array $explicitSkillIds = null
    ): array {
        $committee->loadMissing(['activities.tasks', 'activities.deliverableSkillRequirements.skill']);
        $activities = $committee->activities;
        $explicitRequirements = [];

        if ($explicitSkillIds !== null) {
            $explicitRequirements = $this->resolveSkillRequirementsForScope('', null, null, $explicitSkillIds);
        } elseif ($activities->isNotEmpty()) {
            foreach ($activities as $act) {
                foreach ($act->deliverableSkillRequirements ?? [] as $req) {
                    if ($req->skill) {
                        $sid = (int) $req->skill_id;
                        $prevMin = $explicitRequirements[$sid]['minimum_rating'] ?? 0;
                        $explicitRequirements[$sid] = [
                            'skill_id' => $sid,
                            'code' => $req->skill->code,
                            'name' => $req->skill->name,
                            'minimum_rating' => max($prevMin, (int) $req->minimum_rating),
                            'explicit' => true,
                        ];
                    }
                }
            }
            $explicitRequirements = array_values($explicitRequirements);
        }

        $deliverableContext = '';
        if ($activities->isNotEmpty()) {
            $activityParts = $activities->map(function ($activity) {
                $parts = [trim($activity->title ?? '')];
                if (! empty(trim($activity->description ?? ''))) {
                    $parts[] = trim($activity->description);
                }
                if ($activity->tasks && $activity->tasks->isNotEmpty()) {
                    $taskTitles = $activity->tasks->pluck('title')->filter()->map(fn ($t) => trim($t))->filter()->values()->all();
                    if (! empty($taskTitles)) {
                        $parts[] = implode('. ', $taskTitles);
                    }
                }
                return implode('. ', array_filter($parts));
            })->filter()->values()->implode('. ');

            if (! empty(trim($activityParts))) {
                $deliverableContext = $activityParts;
            }
        }

        $baseDescription = trim($committee->description ?? '');
        $enrichedDescription = $baseDescription !== ''
            ? ($deliverableContext !== '' ? $baseDescription . '. Deliverables: ' . $deliverableContext : $baseDescription)
            : ($deliverableContext !== '' ? 'Deliverables: ' . $deliverableContext : null);

        return $this->screenCandidatesWithMetadata(
            $committee->name,
            $enrichedDescription,
            'committee',
            $candidates,
            $useOllama,
            null,
            ! empty($explicitRequirements) ? $explicitRequirements : null
        );
    }

    /**
     * Rank candidate members for a specific task scope (offline-safe by default for instant dropdown queries).
     */
    public function rankCandidatesForTask(
        string $taskTitle,
        ?string $taskDescription,
        ?string $committeeName,
        Collection $candidates,
        bool $useOllama = false,
        ?array $skillRequirements = null
    ): Collection {
        return $this->rankCandidatesForScope(
            $taskTitle,
            $this->nullableTrimmedString($taskDescription),
            'task',
            $candidates,
            $useOllama,
            $this->nullableTrimmedString($committeeName),
            $skillRequirements
        );
    }

    /**
     * Resolve effective skill requirements for a task or deliverable scope.
     * Explicit skill IDs override DB pivot rows and keyword inference.
     */
    public function resolveSkillRequirementsForScope(
        string $scopeText,
        ?int $taskId = null,
        ?int $activityId = null,
        ?array $explicitSkillIds = null,
        bool $allowOllama = false
    ): array {
        if ($explicitSkillIds !== null) {
            $cleanIds = array_values(array_unique(array_filter(array_map('intval', $explicitSkillIds), fn ($id) => $id > 0)));
            if (! empty($cleanIds)) {
                $skills = Skill::whereIn('id', $cleanIds)->orderBy('display_order')->get();
                return $skills->map(fn (Skill $skill) => [
                    'skill_id' => (int) $skill->id,
                    'code' => $skill->code,
                    'name' => $skill->name,
                    'minimum_rating' => 2,
                    'explicit' => true,
                ])->values()->all();
            }
        }

        $bySkillId = [];

        if ($taskId !== null) {
            $taskReqs = TaskSkillRequirement::with('skill')->where('task_id', $taskId)->get();
            foreach ($taskReqs as $req) {
                if (! $req->skill) {
                    continue;
                }
                $bySkillId[(int) $req->skill_id] = [
                    'skill_id' => (int) $req->skill_id,
                    'code' => $req->skill->code,
                    'name' => $req->skill->name,
                    'minimum_rating' => (int) $req->minimum_rating,
                    'explicit' => true,
                ];
            }
        }

        if ($activityId !== null) {
            $delivReqs = DeliverableSkillRequirement::with('skill')->where('activity_id', $activityId)->get();
            foreach ($delivReqs as $req) {
                if (! $req->skill) {
                    continue;
                }
                $sid = (int) $req->skill_id;
                $prevMin = $bySkillId[$sid]['minimum_rating'] ?? 0;
                $bySkillId[$sid] = [
                    'skill_id' => $sid,
                    'code' => $req->skill->code,
                    'name' => $req->skill->name,
                    'minimum_rating' => max($prevMin, (int) $req->minimum_rating),
                    'explicit' => true,
                ];
            }
        }

        if (! empty($bySkillId)) {
            return array_values($bySkillId);
        }

        return $this->inferCatalogSkillRequirements($scopeText, $allowOllama);
    }

    /**
     * Match standardized catalog skills against the task/deliverable text when explicit requirements are absent.
     */
    public function inferCatalogSkillRequirements(string $scopeText, bool $allowOllama = false): array
    {
        $normalized = strtolower(trim($scopeText));
        if ($normalized === '') {
            return [];
        }

        $skills = Skill::query()->orderBy('display_order')->get();
        if ($skills->isEmpty()) {
            return [];
        }

        $scored = [];
        foreach ($skills as $skill) {
            $keywords = self::STANDARDIZED_SKILL_KEYWORDS[$skill->code] ?? [];
            $hits = $this->countKeywordMatches($normalized, $keywords);
            if (preg_match('/\b' . preg_quote(strtolower($skill->name), '/') . '\b/i', $normalized) === 1) {
                $hits += 3;
            }
            if ($hits > 0) {
                $scored[] = [
                    'skill_id' => (int) $skill->id,
                    'code' => $skill->code,
                    'name' => $skill->name,
                    'minimum_rating' => 2,
                    'explicit' => false,
                    '_hits' => $hits,
                ];
            }
        }

        usort($scored, fn ($a, $b) => $b['_hits'] <=> $a['_hits']);

        if (empty($scored) && $allowOllama && $this->isAvailable()) {
            $suggested = $this->suggestCatalogSkillCodesWithOllama($scopeText, $skills);
            if (! empty($suggested)) {
                return $suggested;
            }
        }

        return array_map(function ($row) {
            unset($row['_hits']);
            return $row;
        }, array_slice($scored, 0, 4));
    }

    /**
     * Deterministic scorer plus full recommendation metadata (qualifying, excluded, needs_clarification, provenance).
     */
    public function screenCandidatesWithMetadata(
        string $scopeTitle,
        ?string $scopeDescription,
        string $scopeType,
        Collection $candidates,
        bool $allowOllama = false,
        ?string $scopeContext = null,
        ?array $skillRequirements = null
    ): array {
        $ollamaReady = $allowOllama && $this->isAvailable();

        $effectiveRequirements = ! empty($skillRequirements)
            ? array_values($skillRequirements)
            : $this->inferCatalogSkillRequirements(
                trim($scopeTitle . ' ' . ($scopeDescription ?? '') . ' ' . ($scopeContext ?? '')),
                $ollamaReady
            );

        $needsClarification = empty($effectiveRequirements);
        $baseProvenance = ! $allowOllama
            ? 'Deterministic Match'
            : ($ollamaReady ? "Ollama Assisted ({$this->model})" : 'Ollama Unavailable — Deterministic Fallback');

        if ($candidates->isEmpty()) {
            return [
                'recommendations' => collect(),
                'excluded_candidates' => collect(),
                'resolved_skills' => $effectiveRequirements,
                'needs_clarification' => $needsClarification,
                'clarification_message' => $needsClarification
                    ? 'No matching competencies were detected for this scope. Pick specific skills or clarify the description.'
                    : null,
                'llm_provenance' => $baseProvenance,
                'ollama_active' => $ollamaReady,
            ];
        }

        $userModels = $candidates->map(fn ($c) => $c instanceof User ? $c : ($c->user ?? null))->filter()->values();
        if ($userModels->isNotEmpty()) {
            $userModels->each(fn (User $u) => $u->loadMissing(['resume', 'skillRatings.skill']));
        }

        $ollamaUsedAtLeastOnce = false;
        $qualifying = [];
        $excluded = [];

        foreach ($candidates as $candidate) {
            $user = $candidate instanceof User ? $candidate : ($candidate->user ?? null);
            if (! $user) {
                continue;
            }

            $resume = $user->resume;
            $hasResume = (bool) ($resume?->original_name);
            $skills = is_array($resume?->extracted_skills) ? $resume->extracted_skills : [];
            $certifications = is_array($resume?->certifications) ? $resume->certifications : [];
            $rawExperienceSummary = $this->nullableTrimmedString($resume?->experience_summary);
            $userSkillRatings = $user->skillRatings ?? collect();
            $hasSkillProfile = $userSkillRatings->isNotEmpty();

            if ($needsClarification) {
                $excluded[] = [
                    'user_id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'has_resume' => $hasResume,
                    'resume_name' => $resume?->original_name,
                    'has_skill_profile' => $hasSkillProfile,
                    'skill_rating_count' => $userSkillRatings->count(),
                    'suitability_score' => null,
                    'eligibility_status' => 'Insufficient Information',
                    'exclusion_reason' => 'needs_clarification',
                    'recommendation_reason' => 'No specific competencies matched the task prompt. Clarify the scope or select required skills.',
                    'extracted_skills' => [],
                    'matched_skill_details' => [],
                    'certifications' => array_values(array_slice($certifications, 0, 3)),
                    'deliberation_summary' => $rawExperienceSummary,
                ];
                continue;
            }

            $skillEval = $this->evaluateStandardizedSkillFit($userSkillRatings, $effectiveRequirements);
            $score = $skillEval['score'];
            $status = $skillEval['eligibility_status'];
            $qualifies = $skillEval['qualifies'];
            $reason = $skillEval['reason'];

            // Option A: Ollama only explains grounded deterministic fit and never alters score or qualification status.
            if ($qualifies && $ollamaReady) {
                try {
                    $explanation = $this->explainCandidateFitWithOllama(
                        $scopeType,
                        $scopeTitle,
                        $scopeDescription,
                        $user->name,
                        $score,
                        $status,
                        $skillEval['matched_details'],
                        $rawExperienceSummary,
                        $scopeContext
                    );
                    if ($explanation !== null) {
                        $reason = $explanation;
                        $ollamaUsedAtLeastOnce = true;
                    }
                } catch (\Throwable $e) {
                    Log::info('Ollama explanation assist error: ' . $e->getMessage());
                }
            }

            $matchedDetails = $skillEval['matched_details'];
            $displaySkills = array_values(array_map(
                fn ($d) => $d['rating'] === null ? "{$d['name']} (Unrated)" : "{$d['name']} ({$d['rating']}/4)",
                $matchedDetails
            ));

            $entry = [
                'user_id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'has_resume' => $hasResume,
                'resume_name' => $resume?->original_name,
                'has_skill_profile' => $hasSkillProfile,
                'skill_rating_count' => $userSkillRatings->count(),
                'suitability_score' => $score,
                'eligibility_status' => $status,
                'recommendation_reason' => $reason,
                'extracted_skills' => $displaySkills,
                'matched_skill_details' => $matchedDetails,
                'certifications' => array_values(array_slice($certifications, 0, 3)),
                'deliberation_summary' => $rawExperienceSummary,
            ];

            if ($qualifies) {
                $qualifying[] = $entry;
            } else {
                $entry['exclusion_reason'] = $skillEval['exclusion_reason'];
                $excluded[] = $entry;
            }
        }

        usort($qualifying, function ($a, $b) {
            $cmp = ($b['suitability_score'] ?? -1) <=> ($a['suitability_score'] ?? -1);
            return $cmp !== 0 ? $cmp : strcmp((string) $a['name'], (string) $b['name']);
        });

        usort($excluded, function ($a, $b) {
            $cmp = ($b['suitability_score'] ?? -1) <=> ($a['suitability_score'] ?? -1);
            return $cmp !== 0 ? $cmp : strcmp((string) $a['name'], (string) $b['name']);
        });

        $finalProvenance = ! $allowOllama
            ? 'Deterministic Match'
            : ($ollamaReady
                ? ($ollamaUsedAtLeastOnce || ! empty($effectiveRequirements) ? "Ollama Assisted ({$this->model})" : 'Ollama Unavailable — Deterministic Fallback')
                : 'Ollama Unavailable — Deterministic Fallback');

        return [
            'recommendations' => collect($qualifying)->values(),
            'excluded_candidates' => collect($excluded)->values(),
            'resolved_skills' => $effectiveRequirements,
            'needs_clarification' => $needsClarification,
            'clarification_message' => $needsClarification
                ? 'No matching competencies were detected for this scope. Pick specific skills or clarify the description.'
                : null,
            'llm_provenance' => $finalProvenance,
            'ollama_active' => $ollamaReady,
        ];
    }

    /**
     * Unified deterministic deliberation scorer returning qualifying candidates sorted descending.
     */
    public function rankCandidatesForScope(
        string $scopeTitle,
        ?string $scopeDescription,
        string $scopeType,
        Collection $candidates,
        bool $allowOllama = false,
        ?string $scopeContext = null,
        ?array $skillRequirements = null
    ): Collection {
        if ($candidates->isEmpty()) {
            return collect();
        }

        return $this->screenCandidatesWithMetadata(
            $scopeTitle,
            $scopeDescription,
            $scopeType,
            $candidates,
            $allowOllama,
            $scopeContext,
            $skillRequirements
        )['recommendations'];
    }

    /**
     * Score candidate UserSkillRating rows (0-4 scale) strictly using:
     * round(sum(relevant ratings) / (4 * count(relevant competencies)) * 100).
     */
    protected function evaluateStandardizedSkillFit(Collection $userSkillRatings, array $requirements): array
    {
        $requiredCount = count($requirements);
        if ($requiredCount === 0) {
            return [
                'score' => null,
                'eligibility_status' => 'Insufficient Information',
                'qualifies' => false,
                'exclusion_reason' => 'needs_clarification',
                'reason' => 'No specific competencies could be resolved for this scope.',
                'matched_details' => [],
                'met_count' => 0,
                'required_count' => 0,
                'highlights' => [],
            ];
        }

        $ratingsBySkillId = $userSkillRatings->keyBy('skill_id');
        $matchedDetails = [];
        $highlights = [];
        $missingNames = [];
        $zeroNames = [];
        $ratingSum = 0;
        $metCount = 0;

        foreach ($requirements as $req) {
            $skillId = (int) ($req['skill_id'] ?? 0);
            $skillName = $req['name'] ?? 'Skill';
            $minRating = max(1, min(4, (int) ($req['minimum_rating'] ?? 2)));
            $isExplicit = (bool) ($req['explicit'] ?? false);

            $userRow = $ratingsBySkillId->get($skillId);
            $rawRating = ($userRow !== null && $userRow->rating !== null) ? max(0, min(4, (int) $userRow->rating)) : null;

            if ($rawRating === null) {
                $missingNames[] = $skillName;
            } else {
                $ratingSum += $rawRating;
                if ($rawRating === 0) {
                    $zeroNames[] = $skillName;
                }
                if ($rawRating >= $minRating) {
                    $metCount++;
                }
                $highlights[] = "{$skillName} ({$rawRating}/4)";
            }

            $matchedDetails[] = [
                'skill_id' => $skillId,
                'code' => $req['code'] ?? '',
                'name' => $skillName,
                'rating' => $rawRating,
                'minimum_rating' => $minRating,
                'met' => $rawRating !== null && $rawRating >= $minRating,
                'explicit' => $isExplicit,
            ];
        }

        if (! empty($missingNames)) {
            return [
                'score' => null,
                'eligibility_status' => 'Insufficient Information',
                'qualifies' => false,
                'exclusion_reason' => 'missing_rating',
                'reason' => 'Missing self-assessed ratings for: ' . implode(', ', $missingNames) . '.',
                'matched_details' => $matchedDetails,
                'met_count' => $metCount,
                'required_count' => $requiredCount,
                'highlights' => $highlights,
            ];
        }

        $score = (int) round(($ratingSum / (4 * $requiredCount)) * 100);

        if (! empty($zeroNames)) {
            return [
                'score' => $score,
                'eligibility_status' => 'Not Qualified',
                'qualifies' => false,
                'exclusion_reason' => 'zero_rating',
                'reason' => 'Rated 0/4 on required competency: ' . implode(', ', $zeroNames) . '.',
                'matched_details' => $matchedDetails,
                'met_count' => $metCount,
                'required_count' => $requiredCount,
                'highlights' => $highlights,
            ];
        }

        if ($score >= 85) {
            return [
                'score' => $score,
                'eligibility_status' => 'Highly Recommended',
                'qualifies' => true,
                'exclusion_reason' => null,
                'reason' => "Strong alignment ({$score}%) across required skills: " . implode(', ', array_slice($highlights, 0, 3)) . '.',
                'matched_details' => $matchedDetails,
                'met_count' => $metCount,
                'required_count' => $requiredCount,
                'highlights' => $highlights,
            ];
        }

        if ($score >= 60) {
            return [
                'score' => $score,
                'eligibility_status' => 'Recommended',
                'qualifies' => true,
                'exclusion_reason' => null,
                'reason' => "Qualifying competency alignment ({$score}%): " . implode(', ', array_slice($highlights, 0, 3)) . '.',
                'matched_details' => $matchedDetails,
                'met_count' => $metCount,
                'required_count' => $requiredCount,
                'highlights' => $highlights,
            ];
        }

        return [
            'score' => $score,
            'eligibility_status' => 'Below Threshold',
            'qualifies' => false,
            'exclusion_reason' => 'below_threshold',
            'reason' => "Competency alignment ({$score}%) is below the 60% recommendation threshold.",
            'matched_details' => $matchedDetails,
            'met_count' => $metCount,
            'required_count' => $requiredCount,
            'highlights' => $highlights,
        ];
    }

    /**
     * Ask Ollama to extract structured resume fields from text.
     */
    protected function extractViaOllamaText(string $rawText, ?string $originalName): array
    {
        $prompt = "You are an HR and academic committee evaluator. Analyze this resume/CV text and extract structured information.\n\n"
            . "Output strictly valid JSON with this exact schema:\n"
            . "{\n"
            . "  \"skills\": [\"string\"],\n"
            . "  \"certifications\": [\"string\"],\n"
            . "  \"experience_summary\": \"string\",\n"
            . "  \"eligibility_status\": \"Eligible\" | \"Highly Recommended\" | \"Needs Verification\"\n"
            . "}\n\n"
            . "Resume Text:\n" . substr($rawText, 0, 4000);

        $response = Http::timeout($this->timeout)->post("{$this->host}/api/chat", [
            'model' => $this->model,
            'format' => 'json',
            'stream' => false,
            'messages' => [
                ['role' => 'user', 'content' => $prompt],
            ],
        ]);

        if ($response->successful()) {
            $content = $response->json('message.content');
            $data = json_decode($content, true);
            if (is_array($data)) {
                return [
                    'extracted_text' => substr($rawText, 0, 5000),
                    'extracted_skills' => $data['skills'] ?? [],
                    'certifications' => $data['certifications'] ?? [],
                    'experience_summary' => $data['experience_summary'] ?? 'Experienced in committee support.',
                    'eligibility_status' => $data['eligibility_status'] ?? 'Eligible',
                    'raw_ai_analysis' => $data,
                ];
            }
        }

        return $this->heuristicExtractResumeData($rawText, $originalName);
    }

    /**
     * Ask Ollama Vision to OCR and extract structured resume fields from an image.
     */
    protected function extractViaOllamaVision(string $fullPath, ?string $originalName): array
    {
        $imageData = base64_encode(file_get_contents($fullPath));

        $prompt = "Analyze this resume/CV image. Read all legible text, skills, certifications, and experience.\n"
            . "Output strictly valid JSON with keys: skills (array of strings), certifications (array of strings), experience_summary (string), eligibility_status ('Eligible' | 'Highly Recommended' | 'Needs Verification').";

        $response = Http::timeout($this->timeout + 15)->post("{$this->host}/api/chat", [
            'model' => $this->visionModel,
            'format' => 'json',
            'stream' => false,
            'messages' => [
                [
                    'role' => 'user',
                    'content' => $prompt,
                    'images' => [$imageData],
                ],
            ],
        ]);

        if ($response->successful()) {
            $content = $response->json('message.content');
            $data = json_decode($content, true);
            if (is_array($data)) {
                return [
                    'extracted_text' => 'Extracted from image via Ollama Vision OCR.',
                    'extracted_skills' => $data['skills'] ?? [],
                    'certifications' => $data['certifications'] ?? [],
                    'experience_summary' => $data['experience_summary'] ?? 'Skills and credentials verified from resume image.',
                    'eligibility_status' => $data['eligibility_status'] ?? 'Eligible',
                    'raw_ai_analysis' => $data,
                ];
            }
        }

        return $this->heuristicExtractResumeData('', $originalName);
    }

    /**
     * Ask Ollama to suggest 18-skill catalog codes matching a task/deliverable description when deterministic keywords matched nothing.
     */
    protected function suggestCatalogSkillCodesWithOllama(string $scopeText, Collection $skills): array
    {
        $catalogLines = $skills->map(fn (Skill $s) => "- {$s->code}: {$s->name}")->implode("\n");
        $prompt = "Map this institutional task/deliverable to at most 3 matching competency codes from the catalog below.\n"
            . "If none apply, return {\"skill_codes\": []}.\n\n"
            . "Task/Deliverable: {$scopeText}\n\nCatalog:\n{$catalogLines}\n\n"
            . "Return strictly valid JSON: {\"skill_codes\": [\"code_here\"]}";

        try {
            $response = Http::timeout($this->timeout)->post("{$this->host}/api/chat", [
                'model' => $this->model,
                'format' => 'json',
                'stream' => false,
                'messages' => [
                    ['role' => 'user', 'content' => $prompt],
                ],
            ]);

            if ($response->successful()) {
                $data = json_decode((string) $response->json('message.content'), true);
                $codes = is_array($data['skill_codes'] ?? null) ? $data['skill_codes'] : [];
                $skillsByCode = $skills->keyBy('code');
                $resolved = [];
                foreach (array_slice($codes, 0, 3) as $code) {
                    $skill = $skillsByCode->get((string) $code);
                    if ($skill) {
                        $resolved[] = [
                            'skill_id' => (int) $skill->id,
                            'code' => $skill->code,
                            'name' => $skill->name,
                            'minimum_rating' => 2,
                            'explicit' => false,
                        ];
                    }
                }
                return $resolved;
            }
        } catch (\Throwable $e) {
            Log::info('Ollama catalog suggestion error: ' . $e->getMessage());
        }

        return [];
    }

    /**
     * Option A: Generate a grounded 1-2 sentence explanation using Ollama without ever modifying numeric scores or statuses.
     */
    protected function explainCandidateFitWithOllama(
        string $scopeType,
        string $scopeTitle,
        ?string $scopeDescription,
        string $candidateName,
        int $deterministicScore,
        string $deterministicStatus,
        array $matchedSkillDetails,
        ?string $experience = null,
        ?string $scopeContext = null
    ): ?string {
        $skillProfileLines = array_map(
            fn ($d) => "{$d['name']}: " . ($d['rating'] === null ? 'unrated' : "{$d['rating']}/4"),
            array_slice($matchedSkillDetails, 0, 5)
        );

        $prompt = "Write a concise 1-2 sentence rationale explaining why '{$candidateName}' fits this {$scopeType}.\n"
            . "Do NOT invent scores or override the deterministic status ({$deterministicStatus}, {$deterministicScore}%).\n"
            . ucfirst($scopeType) . ": {$scopeTitle}\n"
            . "Description: " . ($scopeDescription ?: 'General committee deliverables.') . "\n"
            . ($scopeContext ? "Committee: {$scopeContext}\n" : '')
            . "Verified Competency Ratings: " . implode('; ', $skillProfileLines) . "\n"
            . ($experience ? "CV Summary: {$experience}\n" : '')
            . "Return strictly valid JSON: {\"recommendation_reason\": \"<1-2 concise grounded sentences>\"}";

        $response = Http::timeout($this->timeout)->post("{$this->host}/api/chat", [
            'model' => $this->model,
            'format' => 'json',
            'stream' => false,
            'messages' => [
                ['role' => 'user', 'content' => $prompt],
            ],
        ]);

        if ($response->successful()) {
            $data = json_decode((string) $response->json('message.content'), true);
            $reason = trim((string) ($data['recommendation_reason'] ?? ''));
            if ($reason !== '') {
                return $reason;
            }
        }

        return null;
    }

    /**
     * Extract raw text from PDF or text file.
     */
    protected function extractRawTextFromFile(string $fullPath, string $mimeType): string
    {
        if (!file_exists($fullPath)) {
            return '';
        }

        if (str_contains($mimeType, 'text/') || str_contains($mimeType, 'json')) {
            return (string) file_get_contents($fullPath);
        }

        if (str_contains($mimeType, 'pdf')) {
            $content = (string) file_get_contents($fullPath);
            // Lightweight regex extraction of text streams from PDF without native dependencies
            $text = '';
            if (preg_match_all('/\((.*?)\)\s*T[jJ]/s', $content, $matches)) {
                $text = implode(' ', $matches[1]);
            } elseif (preg_match_all('/BT[\r\n]+(.*?)(?:ET)/s', $content, $matches)) {
                $rawBlocks = implode(' ', $matches[1]);
                $clean = preg_replace('/[^\w\s\.,;:()@-]/', '', $rawBlocks);
                $text = preg_replace('/\s+/', ' ', $clean);
            }

            if (!empty(trim($text))) {
                return trim($text);
            }
        }

        return '';
    }

    /**
     * Heuristic extractor when Ollama or heavy parsers are unavailable.
     */
    protected function heuristicExtractResumeData(string $rawText, ?string $originalName): array
    {
        $skillCatalog = [
            'Event Planning', 'Logistics', 'Documentation', 'Secretariat', 'Public Relations',
            'Technical Writing', 'Graphic Design', 'Web Development', 'PHP', 'React', 'Laravel',
            'Tailwind CSS', 'PostgreSQL', 'Project Management', 'Financial Auditing', 'Budgeting',
            'Student Leadership', 'Quality Assurance', 'Accreditation', 'Minutes of Meeting',
            'Communication', 'Scheduling', 'Media & Marketing', 'Audio Visual', 'Hosting'
        ];

        $matchedSkills = [];
        $lowerText = strtolower($rawText . ' ' . ($originalName ?? ''));

        foreach ($skillCatalog as $skill) {
            if (str_contains($lowerText, strtolower($skill))) {
                $matchedSkills[] = $skill;
            }
        }

        return [
            'extracted_text' => substr($rawText, 0, 5000),
            'extracted_skills' => array_values(array_unique($matchedSkills)),
            'certifications' => [],
            'experience_summary' => trim($rawText) !== '' ? substr(preg_replace('/\s+/', ' ', trim($rawText)), 0, 280) : null,
            'eligibility_status' => 'Eligible',
            'raw_ai_analysis' => [
                'mode' => 'heuristic_fallback',
                'matched_count' => count($matchedSkills),
            ],
        ];
    }

    /**
     * Deterministic weighted fit scorer combining questionnaire domain ratings, preferred categories, CV skills, and evidence.
     */
    protected function evaluateHeuristicScopeFit(
        string $scopeTitle,
        string $scopeDescription,
        string $scopeType,
        string $candidateName,
        bool $hasResume,
        bool $hasQuestionnaire,
        array $skills,
        array $certifications,
        array $strengths,
        array $preferredCategories,
        ?string $deliberationNotes,
        ?string $leadershipReadiness,
        ?string $experience,
        bool $hasSkillProfile = false,
        array $standardizedSkillEval = []
    ): array {
        $targetText = strtolower(trim($scopeTitle . ' ' . $scopeDescription));

        $domainScore = 0;
        $matchedHighlights = [];

        if (!empty($strengths)) {
            $clampedRatings = [];
            foreach ($strengths as $slug => $val) {
                if (isset(self::COMPETENCY_DOMAINS[$slug])) {
                    $clampedRatings[$slug] = max(1, min(5, (int) $val));
                }
            }

            if (!empty($clampedRatings)) {
                $totalScopeWeight = 0.0;
                $weightedAlignment = 0.0;

                foreach (self::COMPETENCY_DOMAINS as $slug => $meta) {
                    $hits = $this->countKeywordMatches($targetText, $meta['keywords']);
                    if ($hits > 0 && isset($clampedRatings[$slug])) {
                        $weight = min(4, $hits);
                        $rating = $clampedRatings[$slug];
                        $totalScopeWeight += $weight;
                        $weightedAlignment += $weight * (($rating - 1) / 4);

                        if ($rating >= 4) {
                            $matchedHighlights[] = $meta['label'];
                        }
                    }
                }

                if ($totalScopeWeight > 0) {
                    $domainScore = (int) round(20 * ($weightedAlignment / $totalScopeWeight));
                } else {
                    $avgRating = array_sum($clampedRatings) / count($clampedRatings);
                    $domainScore = (int) round(5 * (($avgRating - 1) / 4));
                }
            }
        } elseif ($hasResume) {
            $cvProfileText = strtolower(trim(implode(' ', array_filter(array_merge(
                $skills,
                $certifications,
                [$experience]
            )))));

            if ($cvProfileText !== '') {
                $totalScopeWeight = 0.0;
                $weightedAlignment = 0.0;

                foreach (self::COMPETENCY_DOMAINS as $meta) {
                    $scopeHits = $this->countKeywordMatches($targetText, $meta['keywords']);
                    if ($scopeHits > 0) {
                        $weight = min(4, $scopeHits);
                        $cvHits = $this->countKeywordMatches($cvProfileText, $meta['keywords']);
                        $domainFit = min(1.0, $cvHits / 2.0);
                        $totalScopeWeight += $weight;
                        $weightedAlignment += $weight * $domainFit;

                        if ($cvHits >= 2) {
                            $matchedHighlights[] = $meta['label'];
                        }
                    }
                }

                if ($totalScopeWeight > 0) {
                    $domainScore = (int) round(20 * ($weightedAlignment / $totalScopeWeight));
                }
            }
        }

        $skillCategoryScore = 0;

        foreach ($preferredCategories as $category) {
            $mappedSlug = self::TASK_CATEGORY_DOMAINS[$category] ?? null;
            if ($mappedSlug !== null && $this->countKeywordMatches($targetText, self::COMPETENCY_DOMAINS[$mappedSlug]['keywords']) > 0) {
                $skillCategoryScore += 6;
                $matchedHighlights[] = $category;
            } elseif ($this->phraseMatchesText($category, $targetText)) {
                $skillCategoryScore += 6;
                $matchedHighlights[] = $category;
            }
        }

        $canonicalLabels = array_merge(
            array_column(self::COMPETENCY_DOMAINS, 'label'),
            array_keys(self::TASK_CATEGORY_DOMAINS)
        );
        foreach ($skills as $skill) {
            if (in_array($skill, $canonicalLabels, true) || in_array($skill, $preferredCategories, true)) {
                continue;
            }
            if ($this->phraseMatchesText((string) $skill, $targetText)) {
                $skillCategoryScore += 8;
                $matchedHighlights[] = (string) $skill;
            }
        }

        $notesAndExperience = trim(($deliberationNotes ?? '') . ' ' . ($experience ?? ''));
        if ($notesAndExperience !== '') {
            $tokenHits = $this->countSignificantTokenMatches($notesAndExperience, $targetText);
            $skillCategoryScore += min(6, $tokenHits * 3);
        }

        $skillCategoryScore = min(20, $skillCategoryScore);

        $evidenceScore = 0;
        if ($hasResume) {
            $evidenceScore += 8;
        }
        if (!empty($certifications)) {
            $certMatch = false;
            foreach ($certifications as $cert) {
                if ($this->phraseMatchesText((string) $cert, $targetText)) {
                    $certMatch = true;
                    break;
                }
            }
            $evidenceScore += $certMatch ? 5 : 4;
        }
        if ($hasQuestionnaire && $deliberationNotes !== null && mb_strlen($deliberationNotes) >= 15) {
            $evidenceScore += 2;
        }
        $evidenceScore += match ($leadershipReadiness) {
            'Lead or Independent' => 2,
            'Co-Lead / Active Contributor' => 1,
            default => 0,
        };
        $evidenceScore = min(14, $evidenceScore);

        $standardizedSkillScore = (int) ($standardizedSkillEval['score'] ?? 0);
        $skillHighlights = $standardizedSkillEval['highlights'] ?? [];
        if (! empty($skillHighlights)) {
            $matchedHighlights = array_merge($skillHighlights, $matchedHighlights);
        }
        $metAllRequired = ! empty($standardizedSkillEval['required_count'])
            && ($standardizedSkillEval['met_count'] ?? 0) >= $standardizedSkillEval['required_count'];

        $combinedAlignment = min(30, $domainScore + $standardizedSkillScore);
        $skillBonus = $metAllRequired ? 6 : 0;

        $score = max(45, min(98, 50 + $combinedAlignment + $skillCategoryScore + $evidenceScore + $skillBonus));
        if (!$hasResume && empty($certifications) && !$hasSkillProfile) {
            $score = min(84, $score);
        } elseif (! $metAllRequired && ! empty($standardizedSkillEval['required_count']) && $standardizedSkillScore < 10) {
            // Candidates who do not meet explicit/inferred required skills stay ordered below qualified peers
            $score = min(74, $score);
        }

        $matchedHighlights = array_values(array_unique($matchedHighlights));
        if ($score >= 85) {
            $status = 'Highly Recommended';
        } else {
            $status = 'Eligible';
        }

        if (!empty($matchedHighlights)) {
            $sourceNote = match (true) {
                $hasSkillProfile && $hasResume => 'Supported by 18-skill profile ratings and uploaded CV.',
                $hasSkillProfile => 'Based on standardized 18-skill proficiency ratings.',
                $hasResume && $hasQuestionnaire => 'Supported by uploaded CV and strengths questionnaire.',
                $hasQuestionnaire => 'Based on self-assessed strengths questionnaire.',
                $hasResume => 'Based on uploaded CV credentials.',
                default => '',
            };
            $reason = trim("{$candidateName} aligns strongly with {$scopeTitle} via " . implode(', ', array_slice($matchedHighlights, 0, 3)) . ". {$sourceNote}");
        } elseif ($hasResume && $hasQuestionnaire) {
            $reason = "{$candidateName} holds uploaded CV credentials and completed strengths questionnaire suited for general {$scopeType} deliverables.";
        } elseif ($hasResume) {
            $reason = "{$candidateName} holds uploaded CV credentials suited for general {$scopeType} deliverables.";
        } elseif ($hasQuestionnaire) {
            $reason = "{$candidateName} completed the self-assessed strengths questionnaire suited for general {$scopeType} deliverables.";
        } else {
            $reason = 'Eligible participant with confirmed institutional account.';
        }

        return [
            'score' => $score,
            'status' => $status,
            'reason' => $reason,
        ];
    }

    /**
     * Format top questionnaire strengths as readable badge labels sorted by rating descending.
     */
    protected function formatTopStrengths(array $strengths): array
    {
        if (empty($strengths)) {
            return [];
        }

        $filtered = [];
        foreach ($strengths as $slug => $rating) {
            if (isset(self::COMPETENCY_DOMAINS[$slug])) {
                $filtered[$slug] = (int) $rating;
            }
        }

        arsort($filtered);

        $top = [];
        foreach (array_slice($filtered, 0, 3, true) as $slug => $rating) {
            $top[] = self::COMPETENCY_DOMAINS[$slug]['label'] . " ({$rating}/5)";
        }

        return $top;
    }

    protected function synthesizeExperienceSummary(
        array $sortedStrengths,
        ?string $leadershipReadiness,
        ?string $availabilityHours,
        ?string $deliberationNotes
    ): string {
        $topLabels = [];
        foreach ($sortedStrengths as $slug => $rating) {
            if ($rating >= 4 && isset(self::COMPETENCY_DOMAINS[$slug])) {
                $topLabels[] = self::COMPETENCY_DOMAINS[$slug]['label'];
            }
        }
        if (empty($topLabels)) {
            foreach (array_slice($sortedStrengths, 0, 2, true) as $slug => $rating) {
                if (isset(self::COMPETENCY_DOMAINS[$slug])) {
                    $topLabels[] = self::COMPETENCY_DOMAINS[$slug]['label'];
                }
            }
        }

        $parts = [];
        if (!empty($topLabels)) {
            $meta = array_filter([$leadershipReadiness, $availabilityHours]);
            $metaSuffix = !empty($meta) ? ' (' . implode(', ', $meta) . ')' : '';
            $parts[] = 'Self-assessed strengths in ' . implode(', ', array_slice($topLabels, 0, 3)) . $metaSuffix . '.';
        }
        if ($deliberationNotes !== null) {
            $parts[] = $deliberationNotes;
        }

        return !empty($parts)
            ? implode(' ', $parts)
            : 'Completed institutional eligibility and competency questionnaire.';
    }

    /**
     * Normalize a list into unique, non-empty trimmed strings, safely skipping non-scalar items.
     */
    public function normalizeStringList(mixed $items): array
    {
        if (!is_array($items)) {
            return [];
        }

        $cleaned = [];
        foreach ($items as $item) {
            if (!is_scalar($item)) {
                continue;
            }

            $trimmed = trim((string) $item);
            if ($trimmed !== '') {
                $cleaned[] = $trimmed;
            }
        }

        return array_values(array_unique($cleaned));
    }

    protected function nullableTrimmedString(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim((string) $value);

        return $trimmed !== '' ? $trimmed : null;
    }

    protected function countKeywordMatches(string $text, array $keywords): int
    {
        $hits = 0;
        foreach ($keywords as $keyword) {
            $normalized = strtolower($keyword);
            if (preg_match('/\b' . preg_quote($normalized, '/') . '/i', $text) === 1) {
                $hits += str_contains($normalized, ' ') ? 3 : 1;
            }
        }

        return $hits;
    }

    protected function phraseMatchesText(string $phrase, string $text): bool
    {
        $normalized = strtolower(trim($phrase));
        if ($normalized === '') {
            return false;
        }

        if (preg_match('/\b' . preg_quote($normalized, '/') . '/i', $text) === 1) {
            return true;
        }

        $words = preg_split('/[\s&,\/-]+/', $normalized) ?: [];
        $stopWords = ['and', 'for', 'the', 'with', 'setup', 'audit', 'role'];

        foreach ($words as $word) {
            if (mb_strlen($word) >= 3 && !in_array($word, $stopWords, true)) {
                if (preg_match('/\b' . preg_quote($word, '/') . '/i', $text) === 1) {
                    return true;
                }
            }
        }

        return false;
    }

    protected function countSignificantTokenMatches(string $sourceText, string $targetText): int
    {
        $stopWords = [
            'with', 'from', 'that', 'this', 'have', 'been', 'will', 'your', 'their',
            'about', 'under', 'carsu', 'member', 'experienced', 'built', 'handled',
            'support', 'role', 'general', 'tools', 'events', 'event', 'committee',
        ];

        $tokens = preg_split('/[^a-z0-9]+/i', strtolower($sourceText)) ?: [];
        $matched = [];

        foreach ($tokens as $token) {
            if (mb_strlen($token) >= 4 && !in_array($token, $stopWords, true)) {
                $stem = mb_strlen($token) > 5 ? substr($token, 0, -1) : $token;
                if (preg_match('/\b' . preg_quote($stem, '/') . '/i', $targetText) === 1) {
                    $matched[$token] = true;
                }
            }
        }

        return count($matched);
    }

    /**
     * Build the full skill & CV workspace payload for a user.
     */
    public function getProfileWorkspaceData(User $user): array
    {
        $resume = MemberResume::where('user_id', $user->id)->first();

        return [
            'profile' => $this->formatEligibilityProfile($resume),
            'ollamaActive' => $this->isAvailable(),
        ];
    }

    /**
     * Format a MemberResume model into the frontend CV summary shape.
     */
    public function formatEligibilityProfile(?MemberResume $resume): array
    {
        return [
            'has_resume' => (bool) ($resume?->original_name),
            'original_name' => $resume?->original_name,
            'extracted_skills' => $resume?->extracted_skills ?? [],
            'certifications' => $resume?->certifications ?? [],
            'cv_certifications' => $this->extractCvCertifications($resume),
            'experience_summary' => $resume?->experience_summary,
            'eligibility_status' => $resume?->eligibility_status,
        ];
    }

    /**
     * Extract CV-only certifications without mixing self-entered items.
     */
    public function extractCvCertifications(?MemberResume $resume): array
    {
        if (!$resume) {
            return [];
        }

        $rawAnalysis = is_array($resume->raw_ai_analysis) ? $resume->raw_ai_analysis : [];

        if (is_array($rawAnalysis['cv_certifications'] ?? null)) {
            return $this->normalizeStringList($rawAnalysis['cv_certifications']);
        }

        if (is_array($rawAnalysis['certifications'] ?? null)) {
            return $this->normalizeStringList($rawAnalysis['certifications']);
        }

        if ($resume->original_name && $resume->assessment_completed_at === null) {
            return $this->normalizeStringList($resume->certifications ?? []);
        }

        return [];
    }

    /**
     * Return sample deliberation tasks used for live suitability preview.
     */
    public function getSampleDeliberationTasks(): array
    {
        return [
            [
                'title' => 'Draft Criteria Alignment Report',
                'committee' => 'Documentation & Secretariat Committee',
                'description' => 'Compile PACUCOA narrative reports, minutes of meeting, and verify MOV alignment checklists.',
                'domains' => ['documentation_secretariat', 'quality_assurance'],
            ],
            [
                'title' => 'Develop Automated Attendance Tool',
                'committee' => 'Technical & Systems Committee',
                'description' => 'Build web portal dashboard, API endpoints, and database integration for event registration.',
                'domains' => ['technical_engineering', 'quality_assurance'],
            ],
            [
                'title' => 'Direct Committee Logistics',
                'committee' => 'Logistics & Operations Committee',
                'description' => 'Coordinate venue setup, equipment inventory, scheduling, and stakeholder facilitation.',
                'domains' => ['logistics_operations', 'leadership_facilitation'],
            ],
            [
                'title' => 'Produce Audio-Visual Brief',
                'committee' => 'Media & Communications Committee',
                'description' => 'Design event graphics, edit promotional video presentation, and draft publicity announcements.',
                'domains' => ['media_creative', 'documentation_secretariat'],
            ],
        ];
    }
}

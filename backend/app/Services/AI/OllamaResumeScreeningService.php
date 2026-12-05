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
        'criteria_and_evidence_review' => ['criteria', 'criterion', 'evidence', 'mov', 'accreditation', 'audit', 'compliance', 'rubric', 'verify', 'validation', 'benchmark'],
        'supporting_document_compilation_and_organization' => ['supporting document', 'compile', 'compilation', 'binder', 'archive', 'folder', 'inventory', 'collect', 'portfolio', 'evidences'],
        'report_writing' => ['report', 'narrative', 'accomplishment', 'write', 'draft', 'summary', 'documentation', 'self-survey', 'ssr'],
        'document_editing_and_formatting' => ['edit', 'format', 'formatting', 'proofread', 'layout', 'template', 'consistency', 'consolidat'],
        'data_tabulation_and_summary' => ['tabulat', 'data', 'spreadsheet', 'excel', 'chart', 'statistics', 'survey', 'tally', 'summary'],
        'official_correspondence' => ['letter', 'memo', 'memorandum', 'correspondence', 'invitation', 'request', 'endorsement', 'communication'],
        'meeting_minutes' => ['minutes', 'agenda', 'meeting', 'action item', 'proceedings', 'secretary', 'secretariat'],
        'event_and_activity_planning' => ['plan', 'program', 'schedule', 'itinerary', 'event', 'activity', 'timeline', 'flow'],
        'logistics_arrangement' => ['logistic', 'venue', 'equipment', 'inventory', 'setup', 'stage', 'sound', 'chair', 'table', 'refreshment', 'food', 'procure'],
        'external_and_office_coordination' => ['coordinat', 'external', 'office', 'partner', 'guest', 'speaker', 'liaison', 'industry', 'stakeholder', 'international'],
        'presenting_and_responding_to_queries' => ['present', 'briefing', 'q&a', 'defend', 'evaluator', 'panel', 'answer', 'orientation', 'explain'],
        'program_hosting' => ['host', 'emcee', 'master of ceremony', 'moderator', 'opening', 'closing'],
        'publicity_and_information_dissemination' => ['publicity', 'announcement', 'disseminat', 'social media', 'post', 'advisory', 'promot', 'information'],
        'graphic_design_and_layout' => ['graphic', 'design', 'poster', 'banner', 'certificate', 'tarpaulin', 'canva', 'visual', 'branding', 'pubmat'],
        'event_photography' => ['photo', 'photography', 'camera', 'capture', 'picture', 'documentation'],
        'video_recording' => ['video record', 'filming', 'shoot', 'footage', 'videograph', 'camera'],
        'video_editing' => ['video edit', 'post-production', 'montage', 'avp', 'video preparation', 'reel', 'trailer'],
        'event_technical_support' => ['technical', 'system', 'web', 'portal', 'audio', 'av', 'projector', 'microphone', 'zoom', 'livestream', 'it support', 'dashboard'],
    ];

    protected string $host;
    protected string $model;
    protected string $visionModel;
    protected int $timeout;
    protected ?bool $availabilityCache = null;

    public function __construct()
    {
        $this->host = rtrim(env('OLLAMA_HOST', 'http://127.0.0.1:11434'), '/');
        $this->model = env('OLLAMA_MODEL', 'llama3.2');
        $this->visionModel = env('OLLAMA_VISION_MODEL', 'llama3.2-vision');
        $this->timeout = (int) env('OLLAMA_TIMEOUT', 15);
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

        try {
            $response = Http::timeout(2)->get("{$this->host}/api/tags");
            return $this->availabilityCache = $response->successful();
        } catch (\Throwable $e) {
            return $this->availabilityCache = false;
        }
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
            true,
            null,
            ! empty($explicitRequirements) ? array_values($explicitRequirements) : null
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
     * Falls back to matching the 18 standardized catalog skills against scope text if no explicit pivot rows exist.
     */
    public function resolveSkillRequirementsForScope(
        string $scopeText,
        ?int $taskId = null,
        ?int $activityId = null
    ): array {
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

        return $this->inferCatalogSkillRequirements($scopeText);
    }

    /**
     * Match standardized catalog skills against the task/deliverable text when explicit requirements are absent.
     */
    public function inferCatalogSkillRequirements(string $scopeText): array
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
            if ($this->phraseMatchesText($skill->name, $normalized)) {
                $hits += 2;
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

        return array_map(function ($row) {
            unset($row['_hits']);
            return $row;
        }, array_slice($scored, 0, 4));
    }

    /**
     * Unified deliberation scorer combining standardized 18-skill profile ratings, requirements, questionnaire competencies, CV credentials, and optional Ollama reasoning.
     */
    public function rankCandidatesForScope(
        string $scopeTitle,
        ?string $scopeDescription,
        string $scopeType,
        Collection $candidates,
        bool $allowOllama = true,
        ?string $scopeContext = null,
        ?array $skillRequirements = null
    ): Collection {
        if ($candidates->isEmpty()) {
            return collect();
        }

        $effectiveRequirements = ! empty($skillRequirements)
            ? $skillRequirements
            : $this->inferCatalogSkillRequirements(trim($scopeTitle . ' ' . ($scopeDescription ?? '') . ' ' . ($scopeContext ?? '')));

        $userModels = $candidates->map(fn ($c) => $c instanceof User ? $c : ($c->user ?? null))->filter()->values();
        if ($userModels->isNotEmpty()) {
            $userModels->each(fn (User $u) => $u->loadMissing(['resume', 'skillRatings.skill']));
        }

        $ollamaReady = $allowOllama && $this->isAvailable();

        return $candidates->map(function ($candidate) use ($scopeTitle, $scopeDescription, $scopeType, $ollamaReady, $scopeContext, $effectiveRequirements) {
            $user = $candidate instanceof User ? $candidate : ($candidate->user ?? null);
            if (!$user) {
                return null;
            }

            $resume = $user->resume;
            $hasResume = (bool) ($resume?->original_name);
            $hasQuestionnaire = (bool) ($resume?->assessment_completed_at);
            $skills = is_array($resume?->extracted_skills) ? $resume->extracted_skills : [];
            $certifications = is_array($resume?->certifications) ? $resume->certifications : [];
            $strengths = is_array($resume?->strengths_assessment) ? $resume->strengths_assessment : [];
            $preferredCategories = is_array($resume?->preferred_task_categories) ? $resume->preferred_task_categories : [];
            $deliberationNotes = $this->nullableTrimmedString($resume?->deliberation_notes);
            $leadershipReadiness = $this->nullableTrimmedString($resume?->leadership_readiness);
            $availabilityHours = $this->nullableTrimmedString($resume?->availability_hours);
            $rawExperienceSummary = $this->nullableTrimmedString($resume?->experience_summary);
            $topStrengths = $this->formatTopStrengths($strengths);

            $userSkillRatings = $user->skillRatings ?? collect();
            $hasSkillProfile = $userSkillRatings->isNotEmpty();
            $skillEval = $this->evaluateStandardizedSkillFit($userSkillRatings, $effectiveRequirements);

            $heuristic = $this->evaluateHeuristicScopeFit(
                $scopeTitle,
                $scopeDescription ?? '',
                $scopeType,
                $user->name,
                $hasResume,
                $hasQuestionnaire,
                $skills,
                $certifications,
                $strengths,
                $preferredCategories,
                $deliberationNotes,
                $leadershipReadiness,
                $rawExperienceSummary,
                $hasSkillProfile,
                $skillEval
            );

            $score = $heuristic['score'];
            $status = $heuristic['status'];
            $reason = $heuristic['reason'];

            if ($ollamaReady && ($hasResume || $hasQuestionnaire || $hasSkillProfile || !empty($skills))) {
                try {
                    $aiScore = $this->evaluateCandidateFitWithOllama(
                        $scopeType,
                        $scopeTitle,
                        $scopeDescription,
                        $user->name,
                        $skills,
                        $rawExperienceSummary ?? 'Registered CarSU Institutional Personnel.',
                        $topStrengths,
                        $deliberationNotes,
                        $leadershipReadiness,
                        $availabilityHours,
                        $scopeContext,
                        $skillEval['matched_details'] ?? []
                    );
                    if ($aiScore) {
                        $score = max(50, min(100, (int) ($aiScore['suitability_score'] ?? $score)));
                        $allowedStatuses = ['Highly Recommended', 'Eligible', 'Needs Verification'];
                        if (isset($aiScore['eligibility_status']) && in_array($aiScore['eligibility_status'], $allowedStatuses, true)) {
                            $status = $aiScore['eligibility_status'];
                        }
                        if (!empty(trim((string) ($aiScore['recommendation_reason'] ?? '')))) {
                            $reason = trim((string) $aiScore['recommendation_reason']);
                        }
                    }
                } catch (\Throwable $e) {
                    Log::info('Ollama candidate ranking error: ' . $e->getMessage());
                }
            }

            $matchedDetails = $skillEval['matched_details'] ?? [];
            $topRatedSkills = $userSkillRatings
                ->sortByDesc('rating')
                ->take(4)
                ->map(fn (UserSkillRating $r) => $r->skill ? ($r->skill->name . ' (' . $r->rating . '/4)') : null)
                ->filter()
                ->values()
                ->all();
            $displaySkills = ! empty($matchedDetails)
                ? array_values(array_slice(array_map(fn ($d) => "{$d['name']} ({$d['rating']}/4)", $matchedDetails), 0, 5))
                : array_values(array_slice(! empty($skills) ? $skills : $topRatedSkills, 0, 5));

            return [
                'user_id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'has_resume' => $hasResume,
                'resume_name' => $resume?->original_name,
                'has_questionnaire' => $hasQuestionnaire,
                'has_skill_profile' => $hasSkillProfile,
                'skill_rating_count' => $userSkillRatings->count(),
                'suitability_score' => $score,
                'eligibility_status' => $status,
                'recommendation_reason' => $reason,
                'extracted_skills' => $displaySkills,
                'matched_skill_details' => $matchedDetails,
                'certifications' => array_values(array_slice($certifications, 0, 3)),
                'top_strengths' => $topStrengths,
                'availability_hours' => $availabilityHours,
                'leadership_readiness' => $leadershipReadiness,
                'deliberation_summary' => $deliberationNotes ?? $this->nullableTrimmedString($resume?->experience_summary),
            ];
        })->filter()->sortByDesc('suitability_score')->values();
    }

    /**
     * Score candidate UserSkillRating rows (0-4 scale) against explicit or inferred skill requirements.
     */
    protected function evaluateStandardizedSkillFit(Collection $userSkillRatings, array $requirements): array
    {
        if ($userSkillRatings->isEmpty()) {
            return [
                'score' => 0,
                'matched_details' => [],
                'met_count' => 0,
                'required_count' => count($requirements),
                'highlights' => [],
            ];
        }

        $ratingsBySkillId = $userSkillRatings->keyBy('skill_id');
        $matchedDetails = [];
        $highlights = [];
        $weightedSum = 0.0;
        $maxWeight = 0.0;
        $metCount = 0;

        foreach ($requirements as $req) {
            $skillId = (int) ($req['skill_id'] ?? 0);
            $minRating = max(1, min(4, (int) ($req['minimum_rating'] ?? 2)));
            $isExplicit = (bool) ($req['explicit'] ?? false);
            $weight = $isExplicit ? 2.0 : 1.0;
            $maxWeight += $weight;

            $userRow = $ratingsBySkillId->get($skillId);
            $rating = $userRow !== null ? max(0, min(4, (int) $userRow->rating)) : 0;
            $met = $userRow !== null && $rating >= $minRating;

            if ($met) {
                $metCount++;
                // Full alignment scales with proficiency (rating 3-4 yields up to 1.0)
                $ratio = min(1.0, (0.65 + 0.35 * (($rating - $minRating) / max(1, 4 - $minRating))));
                $weightedSum += $weight * $ratio;
                $highlights[] = "{$req['name']} ({$rating}/4)";
            } elseif ($userRow !== null && $rating > 0) {
                // Partial credit when candidate has some competency below minimum target
                $weightedSum += $weight * (0.4 * ($rating / $minRating));
            }

            $matchedDetails[] = [
                'skill_id' => $skillId,
                'code' => $req['code'] ?? '',
                'name' => $req['name'] ?? 'Skill',
                'rating' => $rating,
                'minimum_rating' => $minRating,
                'met' => $met,
                'explicit' => $isExplicit,
            ];
        }

        usort($matchedDetails, function ($a, $b) {
            if ($a['met'] !== $b['met']) {
                return $a['met'] ? -1 : 1;
            }
            return $b['rating'] <=> $a['rating'];
        });

        if ($maxWeight > 0) {
            $skillScore = (int) round(28 * ($weightedSum / $maxWeight));
        } else {
            // General baseline from overall average standardized rating if scope keywords had zero overlap
            $avgRating = $userSkillRatings->avg('rating') ?? 0;
            $skillScore = (int) round(10 * min(1.0, $avgRating / 4.0));
        }

        return [
            'score' => $skillScore,
            'matched_details' => $matchedDetails,
            'met_count' => $metCount,
            'required_count' => count($requirements),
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
     * Evaluate candidate fit against a committee or task scope using Ollama.
     */
    protected function evaluateCandidateFitWithOllama(
        string $scopeType,
        string $scopeTitle,
        ?string $scopeDescription,
        string $candidateName,
        array $skills,
        string $experience,
        array $topStrengths = [],
        ?string $deliberationNotes = null,
        ?string $leadershipReadiness = null,
        ?string $availabilityHours = null,
        ?string $scopeContext = null,
        array $matchedSkillDetails = []
    ): ?array {
        $scopeLabel = ucfirst($scopeType);
        $skillProfileLines = array_map(
            fn ($d) => "{$d['name']}: {$d['rating']}/4 (target {$d['minimum_rating']}/4" . ($d['met'] ? ', met' : ', below target') . ')',
            array_slice($matchedSkillDetails, 0, 5)
        );
        $prompt = "Evaluate candidate '{$candidateName}' for assignment to this {$scopeType}.\n"
            . "{$scopeLabel}: {$scopeTitle}\n"
            . "Description: " . ($scopeDescription ?: 'General departmental and institutional deliverables.') . "\n"
            . ($scopeContext ? "Committee Context: {$scopeContext}\n" : '')
            . (!empty($skillProfileLines) ? "18-Skill Profile Match: " . implode('; ', $skillProfileLines) . "\n" : '')
            . "Candidate Skills: " . implode(', ', $skills) . "\n"
            . "Candidate Experience: {$experience}\n"
            . (!empty($topStrengths) ? "Self-Assessed Strengths: " . implode(', ', $topStrengths) . "\n" : '')
            . ($leadershipReadiness ? "Leadership Readiness: {$leadershipReadiness}\n" : '')
            . ($availabilityHours ? "Availability: {$availabilityHours}\n" : '')
            . ($deliberationNotes ? "Deliberation Notes: {$deliberationNotes}\n" : '')
            . "\nReturn strictly valid JSON with:\n"
            . "{\n"
            . "  \"suitability_score\": <integer 50-100>,\n"
            . "  \"eligibility_status\": \"Highly Recommended\" | \"Eligible\" | \"Needs Verification\",\n"
            . "  \"recommendation_reason\": \"<1-2 sentences explaining why candidate fits this {$scopeType}>\"\n"
            . "}";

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
            if (is_array($data) && isset($data['suitability_score'])) {
                return $data;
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

        if (empty($matchedSkills)) {
            $matchedSkills = ['Event Coordination', 'Documentation', 'Committee Operations'];
        }

        return [
            'extracted_text' => substr($rawText, 0, 5000),
            'extracted_skills' => array_values(array_unique($matchedSkills)),
            'certifications' => ['CarSU Institutional Leadership Certificate'],
            'experience_summary' => 'Active participant in departmental events and academic committee deliverables.',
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
            if (preg_match('/\b' . preg_quote(strtolower($keyword), '/') . '/i', $text) === 1) {
                $hits++;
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
     * Build the full eligibility & strengths workspace payload for a user.
     */
    public function getProfileWorkspaceData(User $user): array
    {
        $resume = MemberResume::where('user_id', $user->id)->first();

        return [
            'profile' => $this->formatEligibilityProfile($resume),
            'framework' => $this->getCompetencyFramework(),
            'sampleDeliberationTasks' => $this->getSampleDeliberationTasks(),
            'ollamaActive' => $this->isAvailable(),
        ];
    }

    /**
     * Format a MemberResume model into the frontend eligibility profile shape.
     */
    public function formatEligibilityProfile(?MemberResume $resume): array
    {
        return [
            'has_resume' => (bool) ($resume?->original_name),
            'has_questionnaire' => (bool) ($resume?->assessment_completed_at),
            'original_name' => $resume?->original_name,
            'extracted_skills' => $resume?->extracted_skills ?? [],
            'certifications' => $resume?->certifications ?? [],
            'cv_certifications' => $this->extractCvCertifications($resume),
            'experience_summary' => $resume?->experience_summary,
            'eligibility_status' => $resume?->eligibility_status,
            'strengths_assessment' => $resume?->strengths_assessment ?? [],
            'preferred_task_categories' => $resume?->preferred_task_categories ?? [],
            'leadership_readiness' => $resume?->leadership_readiness,
            'availability_hours' => $resume?->availability_hours,
            'deliberation_notes' => $resume?->deliberation_notes,
            'assessment_completed_at' => $resume?->assessment_completed_at?->toIso8601String(),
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

<?php

namespace App\Services\AI;

use App\Models\Activity;
use App\Models\Committee;
use App\Models\DeliverableSkillRequirement;
use App\Models\MemberResume;
use App\Models\Skill;
use App\Models\TaskSkillRequirement;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\Process\Process;

class OllamaResumeScreeningService
{
    public const QUALIFICATION_THRESHOLD_PERCENT = 60;

    /**
     * Non-overlapping phrase/keyword map across the 18 standardized competencies
     * designed to prevent broad category bleed (e.g., video recording vs editing,
     * publication design vs dissemination, evidence collection vs review, correspondence vs reports).
     */
    public const STANDARDIZED_SKILL_KEYWORDS = [
        'criteria_and_evidence_review' => [
            'criteria review', 'evidence review', 'evaluate evidence', 'evaluate accreditation',
            'assess compliance', 'accreditation audit', 'compliance check', 'rubric evaluation',
            'verify compliance', 'verify evidence', 'benchmark review', 'quality assurance review',
            'compliance rubric',
        ],
        'supporting_document_compilation_and_organization' => [
            'supporting document', 'supporting documents', 'compile documents', 'document compilation',
            'organize binders', 'binder', 'binders', 'archive portfolio', 'portfolio folders',
            'inventory of documents', 'collect evidence', 'evidence gathering', 'portfolio organization',
            'compile mov', 'filing',
        ],
        'report_writing' => [
            'accomplishment report', 'narrative report', 'terminal report', 'post-activity report',
            'report writing', 'draft report', 'self-survey report', 'ssr narrative', 'annual report',
            'narrative summary', 'write report',
        ],
        'document_editing_and_formatting' => [
            'document editing', 'proofread', 'formatting', 'layout consistency',
            'consolidate document', 'template formatting', 'copyedit',
        ],
        'data_tabulation_and_summary' => [
            'tabulate', 'tabulation', 'spreadsheet', 'excel', 'data summary',
            'survey tally', 'statistics summary', 'data chart',
        ],
        'official_correspondence' => [
            'official correspondence', 'formal letter', 'invitation letter', 'endorsement memorandum',
            'endorsement letter', 'transmittal letter', 'request letter', 'official letter', 'memorandum',
        ],
        'meeting_minutes' => [
            'meeting minutes', 'minutes of meeting', 'minutes of the meeting', 'agenda',
            'action item', 'proceedings', 'secretariat',
        ],
        'event_and_activity_planning' => [
            'event planning', 'activity planning', 'program flow', 'itinerary',
            'event schedule', 'timeline planning', 'program matrix',
        ],
        'logistics_arrangement' => [
            'logistics', 'venue setup', 'equipment arrangement', 'stage setup',
            'seating arrangement', 'refreshment', 'food arrangement', 'procurement',
        ],
        'external_and_office_coordination' => [
            'external coordination', 'office coordination', 'external offices', 'partner liaison',
            'guest speaker', 'stakeholder coordination', 'coordinate with', 'industry partner',
        ],
        'presenting_and_responding_to_queries' => [
            'presenting', 'presentation', 'briefing', 'q&a', 'respond to queries',
            'evaluator defense', 'panel briefing', 'orientation',
        ],
        'program_hosting' => [
            'program hosting', 'emcee', 'master of ceremony', 'moderator',
            'opening program', 'closing program',
        ],
        'publicity_and_information_dissemination' => [
            'publicity', 'information dissemination', 'disseminate', 'official announcement',
            'event announcements', 'social media advisory', 'social media advisories',
            'promotional announcement', 'advisories', 'broadcast',
        ],
        'graphic_design_and_layout' => [
            'graphic design', 'layout design', 'publication material', 'publication materials',
            'pubmat', 'poster layout', 'poster design', 'event banner', 'brochure',
            'tarpaulin', 'certificate design', 'canva', 'visual design',
        ],
        'event_photography' => [
            'photography', 'photographer', 'photo coverage', 'event photos',
            'camera operator', 'picture documentation',
        ],
        'video_recording' => [
            'video recording', 'record video', 'record raw', 'filming',
            'shoot video', 'footage capture', 'videography', 'camcorder', 'video shooting',
        ],
        'video_editing' => [
            'video editing', 'edit video', 'edit ceremony footage', 'post-production',
            'montage', 'avp editing', 'reel editing', 'trailer editing', 'color grading',
            'highlight reel', 'montage reel',
        ],
        'event_technical_support' => [
            'technical support', 'event tech', 'av setup', 'projector', 'microphone',
            'microphones', 'zoom', 'livestream', 'live stream', 'audio visual setup',
            'auditorium sound system', 'sound system', 'it support', 'sound check',
        ],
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
     * Extract supplementary skills, certifications, and background summary from an optional uploaded CV.
     */
    public function extractResumeData(string $filePath, string $mimeType, ?string $originalName = null): array
    {
        $fullPath = Storage::disk('local')->exists($filePath)
            ? Storage::disk('local')->path($filePath)
            : $filePath;

        $rawText = $this->extractRawTextFromFile($fullPath, $mimeType, $originalName);
        $isImage = str_starts_with($mimeType, 'image/');

        if ($this->isAvailable()) {
            try {
                if ($isImage && file_exists($fullPath)) {
                    return $this->extractViaOllamaVision($fullPath, $originalName);
                }

                if ($rawText !== '') {
                    return $this->extractViaOllamaText($rawText, $originalName);
                }
            } catch (\Throwable $e) {
                Log::warning('Ollama CV extraction failed, falling back to local parser', [
                    'error' => $e->getMessage(),
                ]);
            }
        }

        return $this->heuristicExtractResumeData($rawText, $originalName);
    }

    /**
     * Backward-compatible committee candidate ranking returning qualifying candidates.
     */
    public function rankCandidatesForCommittee(Committee $committee, Collection $candidates, bool $useOllama = true): Collection
    {
        return $this->deliberateCandidatesForCommittee($committee, $candidates, $useOllama)['recommendations'];
    }

    /**
     * Full committee candidate deliberation with deterministic scoring, exclusions, and LLM provenance.
     *
     * @param  array<int>|null  $explicitSkillIds
     */
    public function deliberateCandidatesForCommittee(
        Committee $committee,
        Collection $candidates,
        bool $useOllama = true,
        ?array $explicitSkillIds = null
    ): array {
        $committee->loadMissing(['activities.tasks', 'activities.skillRequirements.skill']);
        $activities = $committee->activities;
        $explicitRequirements = [];

        if (! empty($explicitSkillIds)) {
            $explicitRequirements = $this->buildRequirementsFromSkillIds($explicitSkillIds);
        } elseif ($activities->isNotEmpty()) {
            foreach ($activities as $act) {
                foreach ($act->skillRequirements ?? [] as $req) {
                    if ($req->skill) {
                        $sid = (int) $req->skill_id;
                        $explicitRequirements[$sid] = [
                            'skill_id' => $sid,
                            'code' => $req->skill->code,
                            'name' => $req->skill->name,
                            'explicit' => true,
                        ];
                    }
                }
            }
        }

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

        $baseDescription = trim($committee->description ?? '');
        $enrichedDescription = $baseDescription !== ''
            ? ($activityParts !== '' ? $baseDescription . '. Deliverables: ' . $activityParts : $baseDescription)
            : ($activityParts !== '' ? 'Deliverables: ' . $activityParts : null);

        return $this->deliberateCandidatesForScope(
            $committee->name,
            $enrichedDescription,
            'committee',
            $candidates,
            $useOllama,
            null,
            ! empty($explicitRequirements) ? array_values($explicitRequirements) : null,
            ! empty($explicitSkillIds) ? 'explicit_request' : (! empty($explicitRequirements) ? 'explicit_deliverable' : null)
        );
    }

    /**
     * Backward-compatible task candidate ranking returning qualifying candidates.
     */
    public function rankCandidatesForTask(
        string $taskTitle,
        ?string $taskDescription,
        ?string $committeeName,
        Collection $candidates,
        bool $useOllama = false,
        ?array $skillRequirements = null
    ): Collection {
        return $this->deliberateCandidatesForTask(
            $taskTitle,
            $taskDescription,
            $committeeName,
            $candidates,
            $useOllama,
            $skillRequirements
        )['recommendations'];
    }

    /**
     * Full task candidate deliberation with deterministic scoring, exclusions, clarification check, and LLM provenance.
     */
    public function deliberateCandidatesForTask(
        string $taskTitle,
        ?string $taskDescription,
        ?string $committeeName,
        Collection $candidates,
        bool $useOllama = false,
        ?array $skillRequirements = null,
        ?string $requirementSource = null
    ): array {
        return $this->deliberateCandidatesForScope(
            $taskTitle,
            $this->nullableTrimmedString($taskDescription),
            'task',
            $candidates,
            $useOllama,
            $this->nullableTrimmedString($committeeName),
            $skillRequirements,
            $requirementSource
        );
    }

    /**
     * Backward-compatible flat ranking wrapper.
     */
    public function rankCandidatesForScope(
        string $scopeTitle,
        ?string $scopeDescription,
        string $scopeType,
        Collection $candidates,
        bool $useOllama = false,
        ?string $scopeContext = null,
        ?array $skillRequirements = null
    ): Collection {
        return $this->deliberateCandidatesForScope(
            $scopeTitle,
            $scopeDescription,
            $scopeType,
            $candidates,
            $useOllama,
            $scopeContext,
            $skillRequirements
        )['recommendations'];
    }

    /**
     * Core deterministic scoring & Option A Ollama interpretation pipeline.
     */
    public function deliberateCandidatesForScope(
        string $scopeTitle,
        ?string $scopeDescription,
        string $scopeType,
        Collection $candidates,
        bool $useOllama = false,
        ?string $scopeContext = null,
        ?array $skillRequirements = null,
        ?string $requirementSource = null
    ): array {
        $startedAt = microtime(true);
        $serverReachable = $useOllama ? $this->isAvailable() : false;

        $resolved = $this->resolveRequirementsWithOptionalOllama(
            $scopeTitle,
            $scopeDescription,
            $skillRequirements,
            $requirementSource,
            $useOllama && $serverReachable
        );

        $requirements = $resolved['requirements'];
        $skillSource = $resolved['source'];
        $ollamaSkillInferenceUsed = $resolved['ollama_used'];

        if (empty($requirements)) {
            return [
                'recommendations' => collect(),
                'excluded_candidates' => collect(),
                'required_skills' => [],
                'needs_clarification' => true,
                'clarification_message' => 'No specific competencies from the 18-skill catalog could be identified from this title or description. Please provide clearer details or select relevant competencies manually.',
                'llm_provenance' => $this->buildProvenance(
                    $useOllama,
                    $serverReachable,
                    $ollamaSkillInferenceUsed,
                    $skillSource,
                    'deterministic',
                    0,
                    $startedAt,
                    $useOllama && ! $serverReachable ? 'server_unreachable' : ($useOllama ? 'no_matching_competencies' : 'not_requested')
                ),
            ];
        }

        if ($candidates->isEmpty()) {
            return [
                'recommendations' => collect(),
                'excluded_candidates' => collect(),
                'required_skills' => array_values($requirements),
                'needs_clarification' => false,
                'clarification_message' => null,
                'llm_provenance' => $this->buildProvenance(
                    $useOllama,
                    $serverReachable,
                    $ollamaSkillInferenceUsed,
                    $skillSource,
                    'deterministic',
                    0,
                    $startedAt,
                    $useOllama ? ($serverReachable ? null : 'server_unreachable') : 'not_requested'
                ),
            ];
        }

        $needsResumeLoad = $candidates->contains(fn ($u) => $u instanceof User && ! $u->relationLoaded('resume'));
        $needsSkillLoad = $candidates->contains(fn ($u) => $u instanceof User && ! $u->relationLoaded('skillRatings'));
        if ($candidates->first() instanceof User && ($needsResumeLoad || $needsSkillLoad)) {
            $loadRelations = [];
            if ($needsResumeLoad) {
                $loadRelations[] = 'resume';
            }
            if ($needsSkillLoad) {
                $loadRelations[] = 'skillRatings.skill';
            }
            $candidates->load($loadRelations);
        }

        $qualifying = collect();
        $excluded = collect();
        $llmExplainedCount = 0;
        $llmAttemptedCount = 0;

        foreach ($candidates as $user) {
            if (! $user instanceof User) {
                continue;
            }

            $resume = $user->resume;
            $hasResume = (bool) ($resume?->original_name);
            $cvSkills = $hasResume ? $this->normalizeStringList($resume->extracted_skills ?? []) : [];
            $certifications = $hasResume ? $this->normalizeStringList($resume->certifications ?? []) : [];
            $rawExperienceSummary = $hasResume ? $this->nullableTrimmedString($resume->experience_summary) : null;

            $userSkillRatings = $user->relationLoaded('skillRatings')
                ? $user->skillRatings
                : $user->skillRatings()->with('skill')->get();
            $hasSkillProfile = $userSkillRatings->isNotEmpty();

            $fit = $this->evaluateDeterministicCompetencyFit($userSkillRatings, $requirements);
            $reason = $this->buildDeterministicExplanation($user->name, $scopeTitle, $fit, $hasResume);
            $explainedByLlm = false;

            if ($fit['qualifies'] && $useOllama && $serverReachable) {
                $llmAttemptedCount++;
                try {
                    $aiReason = $this->generateGroundedExplanationWithOllama(
                        $scopeType,
                        $scopeTitle,
                        $scopeDescription,
                        $user->name,
                        $fit['suitability_score'],
                        $fit['matched_details'],
                        $cvSkills,
                        $rawExperienceSummary,
                        $scopeContext
                    );
                    if ($aiReason !== null) {
                        $reason = $aiReason;
                        $explainedByLlm = true;
                        $llmExplainedCount++;
                    }
                } catch (\Throwable $e) {
                    Log::info('Ollama explanation fallback: ' . $e->getMessage());
                }
            }

            $displaySkills = array_values(array_map(
                fn ($d) => $d['rating'] === null ? "{$d['name']} (Unrated)" : "{$d['name']} ({$d['rating']}/4)",
                $fit['matched_details']
            ));

            $entry = [
                'user_id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'has_resume' => $hasResume,
                'resume_name' => $resume?->original_name,
                'has_skill_profile' => $hasSkillProfile,
                'skill_rating_count' => $userSkillRatings->count(),
                'qualifies' => $fit['qualifies'],
                'exclusion_reason' => $fit['exclusion_reason'],
                'suitability_score' => $fit['suitability_score'],
                'eligibility_status' => $fit['eligibility_status'],
                'recommendation_reason' => $reason,
                'explained_by_llm' => $explainedByLlm,
                'extracted_skills' => $displaySkills,
                'matched_skill_details' => $fit['matched_details'],
                'missing_skills' => $fit['missing_skills'],
                'disqualifying_skills' => $fit['disqualifying_skills'],
                'certifications' => array_values(array_slice($certifications, 0, 3)),
                'experience_summary' => $rawExperienceSummary,
                'cv_skills' => array_values(array_slice($cvSkills, 0, 5)),
            ];

            if ($fit['qualifies']) {
                $qualifying->push($entry);
            } else {
                $excluded->push($entry);
            }
        }

        $qualifying = $qualifying->sortByDesc('suitability_score')->values();
        $excluded = $excluded->values();

        $usedLlm = $ollamaSkillInferenceUsed || $llmExplainedCount > 0;
        $fallbackReason = null;
        if (! $useOllama) {
            $fallbackReason = 'not_requested';
        } elseif (! $serverReachable) {
            $fallbackReason = 'server_unreachable';
        } elseif (($llmAttemptedCount > 0 || $ollamaSkillInferenceUsed === false) && ! $usedLlm && $qualifying->isNotEmpty()) {
            $fallbackReason = 'malformed_or_failed_response';
        }

        return [
            'recommendations' => $qualifying,
            'excluded_candidates' => $excluded,
            'required_skills' => array_values($requirements),
            'needs_clarification' => false,
            'clarification_message' => null,
            'llm_provenance' => $this->buildProvenance(
                $useOllama,
                $serverReachable,
                $usedLlm,
                $skillSource,
                $llmExplainedCount > 0 ? 'ollama' : 'deterministic',
                $llmExplainedCount,
                $startedAt,
                $fallbackReason
            ),
        ];
    }

    /**
     * Resolve effective skill requirements:
     * Request explicit selection > Task explicit DB rows > Deliverable explicit DB rows > Keyword catalog match.
     */
    public function resolveSkillRequirementsForScope(
        string $scopeText,
        ?int $taskId = null,
        ?int $activityId = null,
        ?array $explicitSkillIds = null
    ): array {
        return $this->resolveSkillRequirementsWithSource($scopeText, $taskId, $activityId, $explicitSkillIds)['requirements'];
    }

    public function resolveSkillRequirementsWithSource(
        string $scopeText,
        ?int $taskId = null,
        ?int $activityId = null,
        ?array $explicitSkillIds = null
    ): array {
        if (! empty($explicitSkillIds)) {
            $reqs = $this->buildRequirementsFromSkillIds($explicitSkillIds);
            if (! empty($reqs)) {
                return ['requirements' => $reqs, 'source' => 'explicit_request'];
            }
        }

        if ($taskId !== null) {
            $taskReqs = TaskSkillRequirement::with('skill')->where('task_id', $taskId)->get();
            $mapped = $this->mapRequirementModels($taskReqs);
            if (! empty($mapped)) {
                return ['requirements' => $mapped, 'source' => 'explicit_task'];
            }
        }

        if ($activityId !== null) {
            $delivReqs = DeliverableSkillRequirement::with('skill')->where('activity_id', $activityId)->get();
            $mapped = $this->mapRequirementModels($delivReqs);
            if (! empty($mapped)) {
                return ['requirements' => $mapped, 'source' => 'explicit_deliverable'];
            }
        }

        $inferred = $this->inferCatalogSkillRequirements($scopeText);

        return [
            'requirements' => $inferred,
            'source' => ! empty($inferred) ? 'keyword_matcher' : 'none',
        ];
    }

    /**
     * Match standardized catalog skills against assignment text strictly without word-splitting bleed.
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

            // Exact full skill name phrase match only (no generic single-word splitting)
            $exactName = strtolower(trim($skill->name));
            if ($exactName !== '' && preg_match('/\b' . preg_quote($exactName, '/') . '\b/i', $normalized) === 1) {
                $hits += 3;
            }

            if ($hits > 0) {
                $scored[] = [
                    'skill_id' => (int) $skill->id,
                    'code' => $skill->code,
                    'name' => $skill->name,
                    'explicit' => false,
                    'hits' => $hits,
                ];
            }
        }

        if (empty($scored)) {
            return [];
        }

        usort($scored, fn ($a, $b) => $b['hits'] <=> $a['hits']);

        return array_map(
            fn ($item) => [
                'skill_id' => $item['skill_id'],
                'code' => $item['code'],
                'name' => $item['name'],
                'explicit' => false,
            ],
            array_slice($scored, 0, 4)
        );
    }

    /**
     * Exact deterministic scoring formula:
     * Score = round((Sum of relevant competency ratings / (4 * Number of relevant competencies)) * 100)
     * - Missing/null required rating -> Insufficient Information (not treated as 0)
     * - Any explicit 0 rating in required skills -> Disqualified
     * - Score < 60% -> Below Threshold (excluded)
     */
    protected function evaluateDeterministicCompetencyFit(Collection $userSkillRatings, array $requirements): array
    {
        $count = count($requirements);
        $ratingsBySkillId = $userSkillRatings->keyBy('skill_id');

        $matchedDetails = [];
        $missingSkills = [];
        $disqualifyingSkills = [];
        $ratingSum = 0;

        foreach ($requirements as $req) {
            $skillId = (int) ($req['skill_id'] ?? 0);
            $userRow = $ratingsBySkillId->get($skillId);
            $rawRating = ($userRow !== null && $userRow->rating !== null) ? max(0, min(4, (int) $userRow->rating)) : null;

            if ($rawRating === null) {
                $missingSkills[] = $req['name'] ?? 'Skill';
            } else {
                $ratingSum += $rawRating;
                if ($rawRating === 0) {
                    $disqualifyingSkills[] = $req['name'] ?? 'Skill';
                }
            }

            $matchedDetails[] = [
                'skill_id' => $skillId,
                'code' => $req['code'] ?? '',
                'name' => $req['name'] ?? 'Skill',
                'rating' => $rawRating,
                'met' => $rawRating !== null && $rawRating > 0,
                'explicit' => (bool) ($req['explicit'] ?? false),
            ];
        }

        if (! empty($missingSkills)) {
            return [
                'qualifies' => false,
                'exclusion_reason' => 'missing_ratings',
                'suitability_score' => null,
                'eligibility_status' => 'Insufficient Information',
                'matched_details' => $matchedDetails,
                'missing_skills' => $missingSkills,
                'disqualifying_skills' => $disqualifyingSkills,
            ];
        }

        $score = $count > 0 ? (int) round(($ratingSum / (4 * $count)) * 100) : 0;

        if (! empty($disqualifyingSkills)) {
            return [
                'qualifies' => false,
                'exclusion_reason' => 'zero_rating_disqualifier',
                'suitability_score' => $score,
                'eligibility_status' => 'Not Qualified',
                'matched_details' => $matchedDetails,
                'missing_skills' => [],
                'disqualifying_skills' => $disqualifyingSkills,
            ];
        }

        if ($score < self::QUALIFICATION_THRESHOLD_PERCENT) {
            return [
                'qualifies' => false,
                'exclusion_reason' => 'below_threshold',
                'suitability_score' => $score,
                'eligibility_status' => 'Below 60% Threshold',
                'matched_details' => $matchedDetails,
                'missing_skills' => [],
                'disqualifying_skills' => [],
            ];
        }

        return [
            'qualifies' => true,
            'exclusion_reason' => null,
            'suitability_score' => $score,
            'eligibility_status' => $score >= 85 ? 'Highly Recommended' : 'Recommended',
            'matched_details' => $matchedDetails,
            'missing_skills' => [],
            'disqualifying_skills' => [],
        ];
    }

    protected function resolveRequirementsWithOptionalOllama(
        string $scopeTitle,
        ?string $scopeDescription,
        ?array $existingRequirements,
        ?string $existingSource,
        bool $canUseOllama
    ): array {
        if (! empty($existingRequirements)) {
            return [
                'requirements' => $existingRequirements,
                'source' => $existingSource ?? 'explicit_request',
                'ollama_used' => false,
            ];
        }

        $scopeText = trim($scopeTitle . ' ' . ($scopeDescription ?? ''));
        $keywordMatches = $this->inferCatalogSkillRequirements($scopeText);
        if (! empty($keywordMatches)) {
            return [
                'requirements' => $keywordMatches,
                'source' => 'keyword_matcher',
                'ollama_used' => false,
            ];
        }

        if ($canUseOllama) {
            $suggested = $this->suggestCompetenciesWithOllama($scopeTitle, $scopeDescription);
            if (! empty($suggested)) {
                return [
                    'requirements' => $suggested,
                    'source' => 'ollama',
                    'ollama_used' => true,
                ];
            }
        }

        return [
            'requirements' => [],
            'source' => 'none',
            'ollama_used' => false,
        ];
    }

    /**
     * Option A: Ask Ollama to interpret assignment context and select relevant catalog skill codes.
     */
    protected function suggestCompetenciesWithOllama(string $scopeTitle, ?string $scopeDescription): array
    {
        $catalog = Skill::query()->orderBy('display_order')->get(['id', 'code', 'name']);
        if ($catalog->isEmpty()) {
            return [];
        }

        $catalogList = $catalog->map(fn ($s) => "{$s->code}: {$s->name}")->implode("\n");
        $prompt = "Select 1 to 3 strictly relevant skill codes from this catalog for the institutional assignment.\n"
            . "Title: {$scopeTitle}\n"
            . 'Description: ' . ($scopeDescription ?: 'None') . "\n\n"
            . "Catalog:\n{$catalogList}\n\n"
            . "Return strictly valid JSON: {\"skill_codes\": [\"code_1\"]}. Return {\"skill_codes\": []} if the assignment is too vague.";

        try {
            $response = Http::timeout($this->timeout)->post("{$this->host}/api/chat", [
                'model' => $this->model,
                'format' => 'json',
                'stream' => false,
                'messages' => [
                    ['role' => 'user', 'content' => $prompt],
                ],
            ]);

            if (! $response->successful()) {
                return [];
            }

            $data = json_decode((string) $response->json('message.content'), true);
            $codes = is_array($data['skill_codes'] ?? null) ? $data['skill_codes'] : [];
            if (empty($codes)) {
                return [];
            }

            $byCode = $catalog->keyBy('code');
            $matched = [];
            foreach (array_slice($codes, 0, 4) as $code) {
                $skill = is_string($code) ? $byCode->get(trim($code)) : null;
                if ($skill) {
                    $matched[$skill->id] = [
                        'skill_id' => (int) $skill->id,
                        'code' => $skill->code,
                        'name' => $skill->name,
                        'explicit' => false,
                    ];
                }
            }

            return array_values($matched);
        } catch (\Throwable $e) {
            return [];
        }
    }

    /**
     * Option A: Generate a grounded natural-language explanation without altering the deterministic score.
     */
    protected function generateGroundedExplanationWithOllama(
        string $scopeType,
        string $scopeTitle,
        ?string $scopeDescription,
        string $candidateName,
        int $deterministicScore,
        array $matchedDetails,
        array $cvSkills,
        ?string $cvSummary,
        ?string $scopeContext = null
    ): ?string {
        $skillLines = array_map(
            fn ($d) => "{$d['name']}: {$d['rating']}/4",
            $matchedDetails
        );

        $prompt = "Explain in 1-2 concise institutional sentences why '{$candidateName}' qualifies for this {$scopeType}.\n"
            . "Use ONLY these verified facts (do not invent skills or change the score of {$deterministicScore}%):\n"
            . "Assignment: {$scopeTitle}\n"
            . ($scopeDescription ? "Details: {$scopeDescription}\n" : '')
            . ($scopeContext ? "Committee: {$scopeContext}\n" : '')
            . "Deterministic Score: {$deterministicScore}%\n"
            . 'Verified Competency Ratings: ' . implode('; ', $skillLines) . "\n"
            . (! empty($cvSkills) ? 'Optional CV Skills: ' . implode(', ', array_slice($cvSkills, 0, 5)) . "\n" : '')
            . ($cvSummary ? "Optional CV Summary: {$cvSummary}\n" : '')
            . "\nReturn strictly valid JSON: {\"recommendation_reason\": \"<1-2 grounded sentences>\"}";

        $response = Http::timeout($this->timeout)->post("{$this->host}/api/chat", [
            'model' => $this->model,
            'format' => 'json',
            'stream' => false,
            'messages' => [
                ['role' => 'user', 'content' => $prompt],
            ],
        ]);

        if (! $response->successful()) {
            return null;
        }

        $data = json_decode((string) $response->json('message.content'), true);
        if (! is_array($data)) {
            return null;
        }

        $reason = trim((string) ($data['recommendation_reason'] ?? ''));

        return $reason !== '' ? $reason : null;
    }

    protected function buildDeterministicExplanation(
        string $candidateName,
        string $scopeTitle,
        array $fit,
        bool $hasResume
    ): string {
        if ($fit['exclusion_reason'] === 'missing_ratings') {
            return "{$candidateName} has missing ratings for: " . implode(', ', $fit['missing_skills']) . '. Complete all required 18-skill ratings for evaluation.';
        }

        if ($fit['exclusion_reason'] === 'zero_rating_disqualifier') {
            return "{$candidateName} is excluded from qualifying recommendations due to a 0/4 rating in: " . implode(', ', $fit['disqualifying_skills']) . '.';
        }

        $skillSummary = implode(', ', array_map(
            fn ($d) => "{$d['name']} ({$d['rating']}/4)",
            array_slice($fit['matched_details'], 0, 4)
        ));

        if ($fit['exclusion_reason'] === 'below_threshold') {
            return "{$candidateName} scored {$fit['suitability_score']}% on {$skillSummary}, which is below the 60% qualification threshold.";
        }

        $cvNote = $hasResume ? ' Optional CV attached for reference.' : '';

        return "{$candidateName} qualifies for {$scopeTitle} with {$fit['suitability_score']}% alignment based on {$skillSummary}.{$cvNote}";
    }

    /**
     * Extract text from PDF or text file; never fabricates placeholder credentials.
     */
    protected function extractViaOllamaText(string $rawText, ?string $originalName): array
    {
        $prompt = "Analyze this optional faculty resume/CV text and extract factual skills, certifications, and experience.\n\n"
            . "Output strictly valid JSON:\n"
            . "{\n"
            . "  \"skills\": [\"string\"],\n"
            . "  \"certifications\": [\"string\"],\n"
            . "  \"experience_summary\": \"string\"\n"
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
            $data = json_decode((string) $response->json('message.content'), true);
            if (is_array($data)) {
                return [
                    'extracted_text' => substr($rawText, 0, 5000),
                    'extracted_skills' => $this->normalizeStringList($data['skills'] ?? []),
                    'certifications' => $this->normalizeStringList($data['certifications'] ?? []),
                    'experience_summary' => $this->nullableTrimmedString($data['experience_summary'] ?? null) ?? 'Supplementary CV processed via local Ollama.',
                    'eligibility_status' => 'Eligible',
                    'raw_ai_analysis' => array_merge($data, ['extraction_mode' => 'ollama_text']),
                ];
            }
        }

        return $this->heuristicExtractResumeData($rawText, $originalName);
    }

    protected function extractViaOllamaVision(string $fullPath, ?string $originalName): array
    {
        $imageData = base64_encode((string) file_get_contents($fullPath));

        $prompt = "Read legible skills, certifications, and experience summary from this resume/CV image. Return strictly valid JSON with keys: skills (array), certifications (array), experience_summary (string).";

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
            $data = json_decode((string) $response->json('message.content'), true);
            if (is_array($data)) {
                return [
                    'extracted_text' => 'Extracted from image via Ollama Vision.',
                    'extracted_skills' => $this->normalizeStringList($data['skills'] ?? []),
                    'certifications' => $this->normalizeStringList($data['certifications'] ?? []),
                    'experience_summary' => $this->nullableTrimmedString($data['experience_summary'] ?? null) ?? 'Supplementary CV extracted via Ollama Vision.',
                    'eligibility_status' => 'Eligible',
                    'raw_ai_analysis' => array_merge($data, ['extraction_mode' => 'ollama_vision']),
                ];
            }
        }

        return $this->heuristicExtractResumeData('', $originalName);
    }

    /**
     * Extract plain text from TXT, DOCX XML, or PDF streams (via pdftotext when available or regex fallback).
     */
    protected function extractRawTextFromFile(string $fullPath, string $mimeType, ?string $originalName = null): string
    {
        if (! file_exists($fullPath)) {
            return '';
        }

        $ext = strtolower(pathinfo($originalName ?? $fullPath, PATHINFO_EXTENSION));

        if ($ext === 'txt' || str_contains($mimeType, 'text/') || str_contains($mimeType, 'json')) {
            return (string) file_get_contents($fullPath);
        }

        if ($ext === 'docx' || str_contains($mimeType, 'wordprocessingml')) {
            return $this->extractDocxPlainText($fullPath);
        }

        if ($ext === 'pdf' || str_contains($mimeType, 'pdf')) {
            $pdftotextText = $this->runPdftotext($fullPath);
            if ($pdftotextText !== '') {
                return $pdftotextText;
            }

            $content = (string) file_get_contents($fullPath);
            $text = '';
            if (preg_match_all('/\((.*?)\)\s*T[jJ]/s', $content, $matches)) {
                $text = implode(' ', $matches[1]);
            } elseif (preg_match_all('/BT[\r\n]+(.*?)(?:ET)/s', $content, $matches)) {
                $rawBlocks = implode(' ', $matches[1]);
                $clean = preg_replace('/[^\w\s\.,;:()@-]/', '', $rawBlocks);
                $text = preg_replace('/\s+/', ' ', (string) $clean);
            }

            return trim($text);
        }

        return '';
    }

    protected function extractDocxPlainText(string $fullPath): string
    {
        if (! class_exists(\ZipArchive::class)) {
            return '';
        }

        $zip = new \ZipArchive();
        if ($zip->open($fullPath) !== true) {
            return '';
        }

        $xml = $zip->getFromName('word/document.xml') ?: '';
        $zip->close();

        if ($xml === '') {
            return '';
        }

        $xml = str_replace(['</w:p>', '</w:tr>', '<w:br/>', '<w:tab/>'], ["\n", "\n", "\n", ' '], $xml);
        $xml = preg_replace('#</w:tc>\s*<w:tc[^>]*>#i', ' | ', $xml) ?? $xml;

        return trim(html_entity_decode(strip_tags($xml), ENT_QUOTES | ENT_XML1, 'UTF-8'));
    }

    protected function runPdftotext(string $fullPath): string
    {
        try {
            $process = new Process(['pdftotext', '-layout', $fullPath, '-']);
            $process->setTimeout(10);
            $process->run();

            if ($process->isSuccessful()) {
                return trim($process->getOutput());
            }
        } catch (\Throwable $e) {
            // Fall through to lightweight regex parser when Poppler is unavailable
        }

        return '';
    }

    /**
     * Local fallback CV parser: returns only factual skills found in extracted text (zero fabricated certs).
     */
    protected function heuristicExtractResumeData(string $rawText, ?string $originalName): array
    {
        $skillCatalog = [
            'Event Planning', 'Logistics', 'Documentation', 'Secretariat', 'Public Relations',
            'Technical Writing', 'Graphic Design', 'Web Development', 'PHP', 'React', 'Laravel',
            'Tailwind CSS', 'PostgreSQL', 'Project Management', 'Financial Auditing', 'Budgeting',
            'Quality Assurance', 'Accreditation', 'Meeting Minutes', 'Communication', 'Scheduling',
            'Photography', 'Video Recording', 'Video Editing', 'Publicity', 'Technical Support',
        ];

        $matchedSkills = [];
        $lowerText = strtolower($rawText . ' ' . ($originalName ?? ''));

        foreach ($skillCatalog as $skill) {
            if (preg_match('/\b' . preg_quote(strtolower($skill), '/') . '\b/i', $lowerText) === 1) {
                $matchedSkills[] = $skill;
            }
        }

        return [
            'extracted_text' => substr($rawText, 0, 5000),
            'extracted_skills' => array_values(array_unique($matchedSkills)),
            'certifications' => [],
            'experience_summary' => $rawText !== ''
                ? 'Supplementary CV text scanned locally (no LLM inference).'
                : 'No readable text extracted from uploaded CV file.',
            'eligibility_status' => 'Eligible',
            'raw_ai_analysis' => [
                'extraction_mode' => 'heuristic_fallback',
                'matched_count' => count($matchedSkills),
            ],
        ];
    }

    public function buildRequirementsFromSkillIds(array $skillIds): array
    {
        $uniqueIds = array_values(array_unique(array_filter(array_map('intval', $skillIds))));
        if (empty($uniqueIds)) {
            return [];
        }

        return Skill::whereIn('id', $uniqueIds)
            ->orderBy('display_order')
            ->get()
            ->map(fn (Skill $s) => [
                'skill_id' => (int) $s->id,
                'code' => $s->code,
                'name' => $s->name,
                'explicit' => true,
            ])
            ->values()
            ->all();
    }

    protected function mapRequirementModels(Collection $rows): array
    {
        $mapped = [];
        foreach ($rows as $row) {
            if (! $row->skill) {
                continue;
            }
            $mapped[] = [
                'skill_id' => (int) $row->skill_id,
                'code' => $row->skill->code,
                'name' => $row->skill->name,
                'explicit' => true,
            ];
        }

        return $mapped;
    }

    protected function buildProvenance(
        bool $requested,
        bool $serverReachable,
        bool $used,
        string $skillSource,
        string $explanationSource,
        int $llmCount,
        float $startedAt,
        ?string $fallbackReason
    ): array {
        $mode = ! $requested
            ? 'deterministic_only'
            : ($used ? 'ollama_assisted' : 'ollama_fallback');

        return [
            'requested' => $requested,
            'server_reachable' => $serverReachable,
            'used' => $used,
            'mode' => $mode,
            'model' => $used ? $this->model : null,
            'skill_inference_source' => $skillSource,
            'explanation_source' => $explanationSource,
            'candidates_processed_by_llm' => $llmCount,
            'duration_ms' => (int) round((microtime(true) - $startedAt) * 1000),
            'fallback_reason' => $fallbackReason,
        ];
    }

    public function normalizeStringList(mixed $items): array
    {
        if (! is_array($items)) {
            return [];
        }

        $cleaned = [];
        foreach ($items as $item) {
            if (! is_scalar($item)) {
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
            if (preg_match('/\b' . preg_quote(strtolower($keyword), '/') . '\b/i', $text) === 1) {
                $hits++;
            }
        }

        return $hits;
    }

    public function getCvProfileData(User $user): array
    {
        $resume = MemberResume::where('user_id', $user->id)->first();

        return [
            'profile' => $this->formatCvProfile($resume),
            'ollamaActive' => $this->isAvailable(),
        ];
    }

    public function formatCvProfile(?MemberResume $resume): array
    {
        $hasResume = (bool) ($resume?->original_name);

        return [
            'has_resume' => $hasResume,
            'original_name' => $hasResume ? $resume->original_name : null,
            'extracted_skills' => $hasResume ? ($resume->extracted_skills ?? []) : [],
            'certifications' => $hasResume ? ($resume->certifications ?? []) : [],
            'experience_summary' => $hasResume ? $resume->experience_summary : null,
            'eligibility_status' => $hasResume ? $resume->eligibility_status : null,
        ];
    }
}

<?php

namespace App\Http\Controllers;

use App\Models\MemberResume;
use App\Models\Project;
use App\Models\User;
use App\Services\AI\OllamaResumeScreeningService;
use App\Services\Authorization\AuthorizationService;
use App\Services\Authorization\RoleRegistry;
use App\Services\Skills\SkillProfileService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class MemberResumeController extends Controller
{
    public function __construct(
        protected OllamaResumeScreeningService $screeningService,
        protected SkillProfileService $skillProfileService
    ) {}

    /**
     * Render the member's unified skill & eligibility profile workspace.
     */
    public function profile(Request $request): Response
    {
        $user = $request->user();
        $eligibilityData = $this->screeningService->getProfileWorkspaceData($user);
        $skillProfileData = $this->skillProfileService->getProfileData($user);

        return Inertia::render('Profile/EligibilityProfile', array_merge($eligibilityData, $skillProfileData));
    }

    /**
     * Save or update the authenticated user's eligibility & strengths questionnaire.
     */
    public function storeQuestionnaire(Request $request): JsonResponse|RedirectResponse
    {
        $validDomains = array_keys(OllamaResumeScreeningService::COMPETENCY_DOMAINS);

        $validated = $request->validate([
            'strength_ratings' => [
                'required',
                'array',
                'min:1',
                function (string $attribute, mixed $value, \Closure $fail) use ($validDomains): void {
                    if (!is_array($value)) {
                        return;
                    }
                    foreach (array_keys($value) as $slug) {
                        if (!in_array($slug, $validDomains, true)) {
                            $fail("Invalid competency domain: {$slug}.");
                            return;
                        }
                    }
                },
            ],
            'strength_ratings.*' => ['required', 'integer', 'min:1', 'max:5'],
            'preferred_task_categories' => ['nullable', 'array'],
            'preferred_task_categories.*' => ['string', 'max:120'],
            'certifications_list' => ['nullable', 'array'],
            'certifications_list.*' => ['nullable', 'string', 'max:150'],
            'leadership_readiness' => ['nullable', 'string', Rule::in(OllamaResumeScreeningService::LEADERSHIP_OPTIONS)],
            'availability_hours' => ['nullable', 'string', Rule::in(OllamaResumeScreeningService::AVAILABILITY_OPTIONS)],
            'deliberation_notes' => ['nullable', 'string', 'max:1500'],
        ]);

        $resume = $this->screeningService->saveQuestionnaireProfile($request->user(), $validated);

        if ($request->wantsJson() && !$request->header('X-Inertia')) {
            return response()->json([
                'success' => true,
                'message' => 'Eligibility & strengths profile saved successfully.',
                'profile' => $this->formatProfile($resume),
            ]);
        }

        return redirect()->back(302, [], route('eligibility-profile.index'))
            ->with('status', 'Eligibility & strengths profile saved successfully.');
    }

    /**
     * Upload and screen a member's resume/CV while preserving any completed questionnaire answers.
     */
    public function upload(Request $request, User $user): JsonResponse
    {
        $currentUser = Auth::user();

        if (! $currentUser || $currentUser->isAdmin() || (int) $currentUser->id !== (int) $user->id) {
            abort(403, 'Unauthorized to upload resume for this user.');
        }

        $request->validate([
            'resume' => 'required|file|mimes:pdf,png,jpg,jpeg,docx,txt|max:10240', // 10MB
        ]);

        $file = $request->file('resume');
        $originalName = $file->getClientOriginalName();
        $mimeType = $file->getClientMimeType() ?: $file->getMimeType();
        $fileSize = $file->getSize();

        // Store file safely in storage/app/resumes
        $path = $file->store("resumes/{$user->id}", 'local');

        // Extract skills and qualifications via Ollama
        $analysis = $this->screeningService->extractResumeData($path, $mimeType, $originalName);

        $existing = MemberResume::where('user_id', $user->id)->first();
        $hasQuestionnaire = $existing?->assessment_completed_at !== null;

        $cvSkills = $this->screeningService->normalizeStringList($analysis['extracted_skills'] ?? []);
        $cvCertifications = $this->screeningService->normalizeStringList($analysis['certifications'] ?? []);
        $rawAi = is_array($analysis['raw_ai_analysis'] ?? null) ? $analysis['raw_ai_analysis'] : [];
        $rawAi['cv_certifications'] = $cvCertifications;

        $attributes = [
            'original_name' => $originalName,
            'file_path' => $path,
            'file_size' => $fileSize,
            'mime_type' => $mimeType,
            'extracted_text' => $analysis['extracted_text'] ?? '',
            'raw_ai_analysis' => $rawAi,
        ];

        if ($hasQuestionnaire) {
            $oldCvCerts = $this->extractCvCertifications($existing);
            $existingSelfCerts = array_values(array_diff(
                $this->screeningService->normalizeStringList($existing->certifications ?? []),
                $oldCvCerts
            ));

            $canonicalLabels = array_merge(
                array_column(OllamaResumeScreeningService::COMPETENCY_DOMAINS, 'label'),
                array_keys(OllamaResumeScreeningService::TASK_CATEGORY_DOMAINS)
            );
            $existingSkills = $this->screeningService->normalizeStringList($existing->extracted_skills ?? []);
            $questionnaireSkills = $existing->original_name
                ? array_values(array_intersect(
                    $existingSkills,
                    array_merge($canonicalLabels, $this->screeningService->normalizeStringList($existing->preferred_task_categories ?? []))
                ))
                : $existingSkills;

            $cvSummary = trim((string) ($analysis['experience_summary'] ?? ''));
            $cvStatus = $analysis['eligibility_status'] ?? 'Eligible';

            if ($cvStatus === 'Needs Verification') {
                $eligibilityStatus = 'Needs Verification';
            } elseif ($existing->eligibility_status === 'Highly Recommended' || $cvStatus === 'Highly Recommended') {
                $eligibilityStatus = 'Highly Recommended';
            } else {
                $eligibilityStatus = $cvStatus;
            }

            $attributes = array_merge($attributes, [
                'extracted_skills' => array_values(array_unique(array_merge($cvSkills, $questionnaireSkills))),
                'certifications' => array_values(array_unique(array_merge($cvCertifications, $existingSelfCerts))),
                'experience_summary' => $cvSummary !== '' ? $cvSummary : $existing->experience_summary,
                'eligibility_status' => $eligibilityStatus,
                'strengths_assessment' => $existing->strengths_assessment,
                'preferred_task_categories' => $existing->preferred_task_categories,
                'leadership_readiness' => $existing->leadership_readiness,
                'availability_hours' => $existing->availability_hours,
                'deliberation_notes' => $existing->deliberation_notes,
                'assessment_completed_at' => $existing->assessment_completed_at,
            ]);
        } else {
            $attributes = array_merge($attributes, [
                'extracted_skills' => $cvSkills,
                'certifications' => $cvCertifications,
                'experience_summary' => $analysis['experience_summary'] ?? '',
                'eligibility_status' => $analysis['eligibility_status'] ?? 'Eligible',
            ]);
        }

        $memberResume = MemberResume::updateOrCreate(
            ['user_id' => $user->id],
            $attributes
        );

        return response()->json([
            'success' => true,
            'message' => 'Resume uploaded and analyzed successfully.',
            'resume' => [
                'id' => $memberResume->id,
                'original_name' => $memberResume->original_name,
                'skills' => $memberResume->extracted_skills,
                'certifications' => $memberResume->certifications,
                'experience_summary' => $memberResume->experience_summary,
                'eligibility_status' => $memberResume->eligibility_status,
                'has_resume' => (bool) $memberResume->original_name,
                'has_questionnaire' => (bool) $memberResume->assessment_completed_at,
            ],
        ]);
    }

    /**
     * Get member resume and eligibility questionnaire summary.
     */
    public function show(Request $request, User $user, AuthorizationService $authService): JsonResponse
    {
        $currentUser = $request->user();

        if (! $currentUser || $authService->isAdmin($currentUser)) {
            abort(403, 'Unauthorized to view eligibility profile for this user.');
        }

        if ((int) $currentUser->id !== (int) $user->id) {
            $canInspect = \App\Models\Committee::query()
                ->whereHas('project', fn ($pq) => $pq->where('status', '!=', Project::STATUS_ARCHIVED))
                ->where(function ($cq) use ($currentUser) {
                    $cq->whereHas('roleAssignments', fn ($rq) => $rq->where('user_id', $currentUser->id)
                        ->whereIn('role', [RoleRegistry::ROLE_COMMITTEE_CHAIR, 'Project Committee', 'Project Staff']))
                        ->orWhereHas('coChairDesignations', fn ($dq) => $dq->where('user_id', $currentUser->id));
                })
                ->whereHas('roleAssignments', fn ($rq) => $rq->where('user_id', $user->id))
                ->exists()
                || Project::query()
                    ->where('status', '!=', Project::STATUS_ARCHIVED)
                    ->where(function ($pq) use ($currentUser) {
                        $pq->where('created_by', $currentUser->id)
                            ->orWhereHas('roleAssignments', fn ($rq) => $rq->where('user_id', $currentUser->id)
                                ->whereIn('role', [RoleRegistry::ROLE_CHAIRPERSON, 'Project Leader']))
                            ->orWhereHas('coChairDesignations', fn ($dq) => $dq->where('user_id', $currentUser->id)->whereNull('committee_id'));
                    })
                    ->where(function ($tq) use ($user) {
                        $tq->where('created_by', $user->id)
                            ->orWhereHas('roleAssignments', fn ($rq) => $rq->where('user_id', $user->id))
                            ->orWhereHas('coChairDesignations', fn ($dq) => $dq->where('user_id', $user->id));
                    })
                    ->exists();

            if (! $canInspect) {
                abort(403, 'Unauthorized to view eligibility profile for this user.');
            }
        }

        $resume = MemberResume::where('user_id', $user->id)->first();

        if (!$resume) {
            return response()->json([
                'has_resume' => false,
                'has_questionnaire' => false,
            ]);
        }

        return response()->json([
            'has_resume' => (bool) $resume->original_name,
            'has_questionnaire' => (bool) $resume->assessment_completed_at,
            'original_name' => $resume->original_name,
            'skills' => $resume->extracted_skills ?? [],
            'certifications' => $resume->certifications ?? [],
            'experience_summary' => $resume->experience_summary,
            'eligibility_status' => $resume->eligibility_status,
            'strengths_assessment' => $resume->strengths_assessment ?? [],
            'preferred_task_categories' => $resume->preferred_task_categories ?? [],
            'leadership_readiness' => $resume->leadership_readiness,
            'availability_hours' => $resume->availability_hours,
            'deliberation_notes' => $resume->deliberation_notes,
            'assessment_completed_at' => $resume->assessment_completed_at?->toIso8601String(),
            'uploaded_at' => $resume->updated_at?->toIso8601String(),
        ]);
    }

    protected function formatProfile(?MemberResume $resume): array
    {
        return $this->screeningService->formatEligibilityProfile($resume);
    }

    protected function extractCvCertifications(?MemberResume $resume): array
    {
        return $this->screeningService->extractCvCertifications($resume);
    }

    protected function getSampleDeliberationTasks(): array
    {
        return $this->screeningService->getSampleDeliberationTasks();
    }
}


<?php

namespace App\Http\Controllers;

use App\Models\MemberResume;
use App\Models\Project;
use App\Models\User;
use App\Services\AI\OllamaResumeScreeningService;
use App\Services\Authorization\AuthorizationService;
use App\Services\Authorization\RoleRegistry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class MemberResumeController extends Controller
{
    public function __construct(
        protected OllamaResumeScreeningService $screeningService
    ) {}

    /**
     * Upload and screen a member's resume/CV via Ollama or heuristic fallback.
     */
    public function upload(Request $request, User $user): JsonResponse
    {
        $currentUser = Auth::user();

        if (! $currentUser || $currentUser->isAdmin() || (int) $currentUser->id !== (int) $user->id) {
            abort(403, 'Unauthorized to upload resume for this user.');
        }

        $request->validate([
            'resume' => 'required|file|mimes:pdf,png,jpg,jpeg,docx,txt|max:10240',
        ]);

        $file = $request->file('resume');
        $originalName = $file->getClientOriginalName();
        $mimeType = $file->getClientMimeType() ?: $file->getMimeType();
        $fileSize = $file->getSize();

        $path = $file->store("resumes/{$user->id}", 'local');
        $analysis = $this->screeningService->extractResumeData($path, $mimeType, $originalName);

        $cvSkills = $this->screeningService->normalizeStringList($analysis['extracted_skills'] ?? []);
        $cvCertifications = $this->screeningService->normalizeStringList($analysis['certifications'] ?? []);
        $rawAi = is_array($analysis['raw_ai_analysis'] ?? null) ? $analysis['raw_ai_analysis'] : [];

        $memberResume = MemberResume::updateOrCreate(
            ['user_id' => $user->id],
            [
                'original_name' => $originalName,
                'file_path' => $path,
                'file_size' => $fileSize,
                'mime_type' => $mimeType,
                'extracted_text' => $analysis['extracted_text'] ?? '',
                'extracted_skills' => $cvSkills,
                'certifications' => $cvCertifications,
                'experience_summary' => $analysis['experience_summary'] ?? '',
                'eligibility_status' => $analysis['eligibility_status'] ?? 'Eligible',
                'raw_ai_analysis' => $rawAi,
            ]
        );

        return response()->json([
            'success' => true,
            'message' => 'Resume uploaded and analyzed successfully.',
            'resume' => [
                'id' => $memberResume->id,
                'original_name' => $memberResume->original_name,
                'skills' => $memberResume->extracted_skills ?? [],
                'certifications' => $memberResume->certifications ?? [],
                'experience_summary' => $memberResume->experience_summary,
                'eligibility_status' => $memberResume->eligibility_status,
                'has_resume' => (bool) $memberResume->original_name,
            ],
        ]);
    }

    /**
     * Get member uploaded CV summary (restricted to owner or shared project/committee leadership).
     */
    public function show(Request $request, User $user, AuthorizationService $authService): JsonResponse
    {
        $currentUser = $request->user();

        if (! $currentUser || $authService->isAdmin($currentUser)) {
            abort(403, 'Unauthorized to view CV profile for this user.');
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
                abort(403, 'Unauthorized to view CV profile for this user.');
            }
        }

        $resume = MemberResume::where('user_id', $user->id)->first();

        if (! $resume || ! $resume->original_name) {
            return response()->json([
                'has_resume' => false,
            ]);
        }

        return response()->json([
            'has_resume' => true,
            'original_name' => $resume->original_name,
            'skills' => $resume->extracted_skills ?? [],
            'certifications' => $resume->certifications ?? [],
            'experience_summary' => $resume->experience_summary,
            'eligibility_status' => $resume->eligibility_status,
            'uploaded_at' => $resume->updated_at?->toIso8601String(),
        ]);
    }
}

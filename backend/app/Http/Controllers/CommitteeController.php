<?php

namespace App\Http\Controllers;

use App\Http\Requests\AssignCommitteeMemberRequest;
use App\Http\Requests\StoreCommitteeRequest;
use App\Http\Requests\UpdateCommitteeRequest;
use App\Models\Activity;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use App\Services\Committees\CommitteeWorkspaceService;
use App\Services\ProjectProgressService;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class CommitteeController extends Controller
{
    public function __construct(
        protected ProjectProgressService $progressService,
        protected CommitteeWorkspaceService $workspaceService
    ) {}
    /**
     * Store a newly created committee in storage.
     */
    public function store(StoreCommitteeRequest $request, Project $project): RedirectResponse
    {
        Gate::authorize('create', [Committee::class, $project]);

        DB::transaction(function () use ($request, $project) {
            $committee = $project->committees()->create([
                'name' => $request->validated('name'),
                'description' => $request->validated('description'),
            ]);

            // Assign Chairperson (Project Staff) if provided
            if ($request->filled('user_id')) {
                $staffUserId = (int) $request->validated('user_id');
                $staffAssignment = ProjectRoleAssignment::where('project_id', $project->id)
                    ->where('user_id', $staffUserId)
                    ->first();

                if ($staffAssignment) {
                    $staffAssignment->update([
                        'role' => ProjectRoleAssignment::ROLE_PROJECT_STAFF,
                        'committee_id' => $committee->id,
                    ]);
                } else {
                    ProjectRoleAssignment::create([
                        'project_id' => $project->id,
                        'user_id' => $staffUserId,
                        'committee_id' => $committee->id,
                        'role' => ProjectRoleAssignment::ROLE_PROJECT_STAFF,
                    ]);
                }
            }

            // Assign Co-Chair if provided
            if ($request->filled('co_chair_id')) {
                $coChairUserId = (int) $request->validated('co_chair_id');
                $coChairAssignment = ProjectRoleAssignment::where('project_id', $project->id)
                    ->where('user_id', $coChairUserId)
                    ->first();

                if ($coChairAssignment) {
                    $coChairAssignment->update([
                        'committee_id' => $committee->id,
                    ]);
                } else {
                    ProjectRoleAssignment::create([
                        'project_id' => $project->id,
                        'user_id' => $coChairUserId,
                        'committee_id' => $committee->id,
                        'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
                    ]);
                }

                \App\Models\CoChairDesignation::create([
                    'project_id' => $project->id,
                    'committee_id' => $committee->id,
                    'user_id' => $coChairUserId,
                    'designated_by' => Auth::id(),
                ]);
            }

            return $committee;
        });

        return redirect()->route('projects.show', $project)->with('status', 'Committee created successfully.');
    }

    /**
     * Display the specified committee details.
     */
    public function show(Project $project, Committee $committee): Response
    {
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        Gate::authorize('view', $committee);

        return Inertia::render(
            'Committees/Show',
            $this->workspaceService->buildShowProps(
                $project,
                $committee,
                Auth::user(),
                (string) request()->query('tab', 'tasks')
            )
        );
    }

    /**
     * Update the specified committee.
     */
    public function update(UpdateCommitteeRequest $request, Project $project, Committee $committee): RedirectResponse
    {
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        Gate::authorize('update', $committee);

        DB::transaction(function () use ($request, $project, $committee) {
            $dataToUpdate = $request->safe()->only(['name', 'description']);
            if (! empty($dataToUpdate)) {
                $committee->update($dataToUpdate);
            }

            if ($request->has('user_id')) {
                $newStaffUserId = $request->validated('user_id') ? (int) $request->validated('user_id') : null;

                // Clear previous staff's committee assignment if different or if unassigning
                ProjectRoleAssignment::where('project_id', $project->id)
                    ->where('committee_id', $committee->id)
                    ->where('role', ProjectRoleAssignment::ROLE_PROJECT_STAFF)
                    ->when($newStaffUserId, fn ($q) => $q->where('user_id', '!=', $newStaffUserId))
                    ->update(['committee_id' => null]);

                // Assign new staff if provided
                if ($newStaffUserId) {
                    $staffAssignment = ProjectRoleAssignment::where('project_id', $project->id)
                        ->where('user_id', $newStaffUserId)
                        ->first();

                    if ($staffAssignment) {
                        $staffAssignment->update([
                            'committee_id' => $committee->id,
                            'role' => ProjectRoleAssignment::ROLE_PROJECT_STAFF,
                        ]);
                    } else {
                        ProjectRoleAssignment::create([
                            'project_id' => $project->id,
                            'user_id' => $newStaffUserId,
                            'committee_id' => $committee->id,
                            'role' => ProjectRoleAssignment::ROLE_PROJECT_STAFF,
                        ]);
                    }
                }
            }
        });

        if (str_contains(url()->previous(), "/projects/{$project->id}") && ! str_contains(url()->previous(), "/committees/{$committee->id}")) {
            return redirect()->route('projects.show', $project)->with('status', 'Committee updated successfully.');
        }

        return redirect()->route('projects.committees.show', [
            'project' => $project->id,
            'committee' => $committee->id,
        ])->with('status', 'Committee updated successfully.');
    }

    /**
     * Assign or change the Project Staff head for this committee.
     */
    public function assignStaff(UpdateCommitteeRequest $request, Project $project, Committee $committee): RedirectResponse
    {
        return $this->update($request, $project, $committee);
    }

    /**
     * Remove the specified committee.
     */
    public function destroy(Project $project, Committee $committee): RedirectResponse
    {
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        Gate::authorize('delete', $committee);

        $committee->delete();

        return redirect()->route('projects.show', $project)->with('status', 'Committee removed successfully.');
    }

    /**
     * Assign a Project Member to this committee.
     */
    public function assignMember(
        AssignCommitteeMemberRequest $request,
        Project $project,
        Committee $committee,
        \App\Services\Committees\CommitteeMembershipService $membershipService
    ): RedirectResponse {
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        Gate::authorize('manageMembers', $committee);

        $userIds = $request->validatedUserIds();
        $membershipService->assignMembers($project, $committee, $userIds);

        $message = count($userIds) > 1
            ? 'Members assigned to committee successfully.'
            : 'Member assigned to committee successfully.';

        return redirect()->route('projects.committees.show', [
            'project' => $project->id,
            'committee' => $committee->id,
        ])->with('status', $message);
    }

    /**
     * Remove a Project Member from this committee without deleting historical task/evidence records.
     */
    public function removeMember(
        Project $project,
        Committee $committee,
        User $user,
        \App\Services\Committees\CommitteeMembershipService $membershipService
    ): RedirectResponse {
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        Gate::authorize('manageMembers', $committee);

        $membershipService->removeMember($project, $committee, $user);

        return redirect()->route('projects.committees.show', [
            'project' => $project->id,
            'committee' => $committee->id,
        ])->with('status', 'Member removed from committee.');
    }

    /**
     * AI-Powered Candidate Ranking and Recommendation using Ollama.
     */
    public function recommendMembers(
        \Illuminate\Http\Request $request,
        Project $project,
        Committee $committee,
        \App\Services\AI\OllamaResumeScreeningService $screeningService
    ): \Illuminate\Http\JsonResponse {
        if ((int) $committee->project_id !== (int) $project->id) {
            abort(404, 'Committee not found in this project.');
        }

        Gate::authorize('manageMembers', $committee);

        $validated = $request->validate([
            'skill_ids' => ['nullable', 'array'],
            'skill_ids.*' => ['integer', 'exists:skills,id'],
            'required_skill_ids' => ['nullable', 'array'],
            'required_skill_ids.*' => ['integer', 'exists:skills,id'],
            'use_ollama' => ['nullable', 'boolean'],
        ]);

        $explicitSkillIds = $validated['skill_ids'] ?? $validated['required_skill_ids'] ?? null;

        $candidateData = $this->workspaceService->eligibleCommitteeMemberCandidates($project, $committee);
        $candidates = $candidateData['users'];
        $allEventUserIds = $candidateData['eventParticipantIds'];

        $deliberation = $screeningService->deliberateCandidatesForCommittee(
            $committee,
            $candidates,
            (bool) ($validated['use_ollama'] ?? false),
            $explicitSkillIds
        );

        $mapParticipant = function ($rec) use ($allEventUserIds) {
            $rec['is_event_participant'] = in_array((int) ($rec['user_id'] ?? 0), $allEventUserIds, true);

            return $rec;
        };

        $sortedRecommendations = $deliberation['recommendations']
            ->map($mapParticipant)
            ->sort(function ($a, $b) {
                $scoreA = (float) ($a['suitability_score'] ?? -1);
                $scoreB = (float) ($b['suitability_score'] ?? -1);
                if ($scoreB !== $scoreA) {
                    return $scoreB <=> $scoreA;
                }

                $inEventA = ! empty($a['is_event_participant']) ? 1 : 0;
                $inEventB = ! empty($b['is_event_participant']) ? 1 : 0;
                if ($inEventB !== $inEventA) {
                    return $inEventB <=> $inEventA;
                }

                $hasResumeA = ! empty($a['has_resume']) ? 1 : 0;
                $hasResumeB = ! empty($b['has_resume']) ? 1 : 0;
                if ($hasResumeB !== $hasResumeA) {
                    return $hasResumeB <=> $hasResumeA;
                }

                return strcasecmp((string) ($a['name'] ?? ''), (string) ($b['name'] ?? ''));
            })
            ->values();

        return response()->json([
            'success' => true,
            'ollama_active' => $deliberation['llm_provenance']['server_reachable'],
            'needs_clarification' => $deliberation['needs_clarification'],
            'clarification_message' => $deliberation['clarification_message'],
            'required_skills' => $deliberation['required_skills'],
            'recommendations' => $sortedRecommendations,
            'excluded_candidates' => $deliberation['excluded_candidates']->map($mapParticipant)->values(),
            'available_members' => $this->workspaceService->buildAvailableMembersPayload($project, $committee, Auth::user(), null, $candidateData),
            'llm_provenance' => $deliberation['llm_provenance'],
        ]);
    }
}

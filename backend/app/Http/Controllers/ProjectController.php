<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreProjectRequest;
use App\Http\Requests\UpdateProjectRequest;
use App\Events\MessageSent;
use App\Models\Activity;
use App\Models\Chat;
use App\Models\Message;
use App\Models\Project;
use App\Models\ProjectApprovalDocument;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;
use App\Services\Cache\TabCache;
use App\Services\ProjectProgressService;
use App\Services\ProjectTimelineService;
use App\Services\Projects\ProjectListingService;
use App\Services\Projects\ProjectWorkspaceService;
use App\Services\SharedPropsService;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class ProjectController extends Controller
{
    public function __construct(
        protected ProjectProgressService $progressService,
        protected ProjectTimelineService $timelineService,
        protected \App\Services\Authorization\AuthorizationService $authService,
        protected ProjectListingService $listingService,
        protected ProjectWorkspaceService $workspaceService
    ) {}

    /**
     * Display a listing of projects.
     */
    public function index(Request $request): Response
    {
        return Inertia::render(
            'Projects/Index',
            $this->listingService->getListingData($request->user())
        );
    }

    /**
     * Join an event as a Project Member using its invitation code.
     */
    public function joinByCode(Request $request): RedirectResponse
    {
        $user = $request->user();
        if (! $user) {
            abort(401);
        }

        if ($user->isAdmin()) {
            abort(403, 'Administrators cannot join events as members.');
        }

        $validated = $request->validate([
            'join_code' => ['required', 'string', 'max:32'],
        ]);

        $normalizedCode = strtoupper(trim($validated['join_code']));

        $project = Project::query()
            ->whereRaw('UPPER(join_code) = ?', [$normalizedCode])
            ->first();

        if (! $project) {
            throw ValidationException::withMessages([
                'join_code' => 'No event found with that invitation code.',
            ]);
        }

        if ($project->status === Project::STATUS_ARCHIVED) {
            throw ValidationException::withMessages([
                'join_code' => 'This event is archived and no longer accepting new members.',
            ]);
        }

        $alreadyMember = (int) $project->created_by === (int) $user->id
            || ProjectRoleAssignment::where('project_id', $project->id)
                ->where('user_id', $user->id)
                ->exists()
            || $project->coChairDesignations()
                ->where('user_id', $user->id)
                ->exists();

        if ($alreadyMember) {
            return redirect()->route('projects.show', $project)
                ->with('status', "You are already a participant in {$project->title}.");
        }

        DB::transaction(function () use ($project, $user) {
            ProjectRoleAssignment::create([
                'project_id' => $project->id,
                'user_id' => $user->id,
                'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
                'committee_id' => null,
            ]);

            if ($project->chat) {
                $project->chat->messages()->create([
                    'sender_id' => null,
                    'type' => Message::TYPE_SYSTEM,
                    'body' => "{$user->name} joined the event via invitation code",
                ]);
            }
        });

        TabCache::forgetUserTabs($user->id, [TabCache::HOME, TabCache::EVENTS, TabCache::CALENDAR]);
        SharedPropsService::forgetWorkCountsCache($user->id);

        return redirect()->route('projects.show', $project)
            ->with('status', "Successfully joined {$project->title}!");
    }

    /**
     * Store a newly created project in storage with its required approval document.
     */
    public function store(StoreProjectRequest $request): RedirectResponse|JsonResponse
    {
        if ($request->user()->isAdmin()) {
            abort(403, 'Administrators cannot create projects. Administrator accounts are restricted to system administration.');
        }

        $file = $request->file('approval_document');
        $storedFilePath = null;
        $duplicateGuard = app(\App\Services\DuplicateGuardService::class);
        $titleInput = (string) $request->validated('title');
        $soNumberInput = $request->validated('so_number');

        try {
            $project = DB::transaction(function () use ($request, $file, &$storedFilePath, $duplicateGuard, $titleInput, $soNumberInput) {
                $duplicateGuard->assertUniqueEvent($titleInput, $soNumberInput);

                $project = Project::create([
                    'title' => $titleInput,
                    'so_number' => $soNumberInput,
                    'description' => $request->validated('description'),
                    'start_date' => $request->validated('start_date'),
                    'end_date' => $request->validated('end_date'),
                    'status' => Project::STATUS_PLANNING,
                    'created_by' => $request->user()->id,
                ]);

                ProjectRoleAssignment::create([
                    'project_id' => $project->id,
                    'user_id' => $request->user()->id,
                    'role' => \App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON,
                    'committee_id' => null,
                ]);

                // Create exactly one group chat in the same database transaction
                $chat = Chat::create([
                    'project_id' => $project->id,
                ]);

                // Post initial system message
                $chat->messages()->create([
                    'sender_id' => null,
                    'type' => Message::TYPE_SYSTEM,
                    'body' => 'Group chat created. Everyone in this event can message here.',
                ]);

                // Assign initial project members if provided
                $memberIds = $request->validated('member_ids') ?? [];
                $memberRoles = $request->validated('member_roles') ?? [];

                $uniqueMemberIds = array_values(array_unique(array_filter(
                    $memberIds,
                    fn ($id) => (int) $id !== (int) $request->user()->id
                )));

                if (! empty($uniqueMemberIds)) {
                    $selectedUsers = User::whereIn('id', $uniqueMemberIds)
                        ->where('is_admin', false)
                        ->get(['id', 'name', 'email']);

                    foreach ($selectedUsers as $memberUser) {
                        $rawRole = $memberRoles[$memberUser->id] ?? \App\Services\Authorization\RoleRegistry::ROLE_MEMBER;
                        $role = \App\Services\Authorization\RoleRegistry::normalizeRole($rawRole) ?? \App\Services\Authorization\RoleRegistry::ROLE_MEMBER;
                        if (! in_array($role, [\App\Services\Authorization\RoleRegistry::ROLE_MEMBER, \App\Services\Authorization\RoleRegistry::ROLE_COMMITTEE_CHAIR], true)) {
                            $role = \App\Services\Authorization\RoleRegistry::ROLE_MEMBER;
                        }

                        ProjectRoleAssignment::create([
                            'project_id' => $project->id,
                            'user_id' => $memberUser->id,
                            'role' => $role,
                            'committee_id' => null,
                        ]);

                        // Post join system message to chat
                        $chat->messages()->create([
                            'sender_id' => null,
                            'type' => Message::TYPE_SYSTEM,
                            'body' => "{$memberUser->name} joined the event",
                        ]);
                    }
                }

                // Store optional approval document on the PRIVATE 'local' disk under project_approvals/{project_id}
                if ($file) {
                    $directory = "project_approvals/{$project->id}";
                    $storedFilePath = $file->store($directory, 'local');

                    ProjectApprovalDocument::create([
                        'project_id' => $project->id,
                        'uploaded_by' => $request->user()->id,
                        'original_name' => $file->getClientOriginalName(),
                        'file_path' => $storedFilePath,
                        'file_size' => $file->getSize(),
                        'mime_type' => $file->getClientMimeType() ?: ($file->getMimeType() ?: 'application/octet-stream'),
                    ]);
                }

                return $project;
            });

            TabCache::forgetUserTabs($request->user()->id, [TabCache::HOME, TabCache::EVENTS, TabCache::CALENDAR]);
            SharedPropsService::forgetWorkCountsCache($request->user()->id);
        } catch (\App\Exceptions\DuplicateEntityException $e) {
            if ($storedFilePath && Storage::disk('local')->exists($storedFilePath)) {
                Storage::disk('local')->delete($storedFilePath);
            }

            if ($request->wantsJson()) {
                return response()->json([
                    'message' => $e->getMessage(),
                    'errors' => [$e->field => [$e->getMessage()]],
                    'existing_project' => $e->conflict,
                ], 422);
            }

            return back()
                ->withInput()
                ->withErrors([$e->field => $e->getMessage()])
                ->with('duplicate_conflict', $e->conflict);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($storedFilePath && Storage::disk('local')->exists($storedFilePath)) {
                Storage::disk('local')->delete($storedFilePath);
            }

            if ($dup = $duplicateGuard->convertUniqueViolation($e, $titleInput, $soNumberInput)) {
                if ($request->wantsJson()) {
                    return response()->json([
                        'message' => $dup->getMessage(),
                        'errors' => [$dup->field => [$dup->getMessage()]],
                        'existing_project' => $dup->conflict,
                    ], 422);
                }

                return back()
                    ->withInput()
                    ->withErrors([$dup->field => $dup->getMessage()])
                    ->with('duplicate_conflict', $dup->conflict);
            }

            throw $e;
        } catch (Throwable $e) {
            // Clean up stored file if database transaction fails after file storage
            if ($storedFilePath && Storage::disk('local')->exists($storedFilePath)) {
                Storage::disk('local')->delete($storedFilePath);
            }

            throw $e;
        }

        return redirect()->route('projects.show', $project)->with('status', 'Project created successfully.');
    }

    /**
     * Display the specified project.
     */
    public function show(string $project, ?string $initialTab = null): Response
    {
        return Inertia::render(
            'Projects/Show',
            $this->workspaceService->buildShowProps($project, Auth::user(), $initialTab)
        );
    }

    /**
     * Update the specified project in storage.
     */
    public function update(UpdateProjectRequest $request, Project $project): RedirectResponse
    {
        Gate::authorize('update', $project);

        $oldTitle = $project->title;

        $project->update($request->safe()->only([
            'title',
            'description',
            'start_date',
            'end_date',
            'status',
        ]));

        if ($oldTitle !== $project->title && $project->chat) {
            $msg = $project->chat->messages()->create([
                'sender_id' => null,
                'type' => Message::TYPE_SYSTEM,
                'body' => "Project renamed to \"{$project->title}\".",
            ]);
            try {
                broadcast(new MessageSent($msg))->toOthers();
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return redirect()->route('projects.show', $project)->with('status', 'Project updated successfully.');
    }

    /**
     * Archive the specified project.
     */
    public function archive(Project $project): RedirectResponse
    {
        Gate::authorize('archive', $project);

        $project->update([
            'status' => Project::STATUS_ARCHIVED,
        ]);

        if ($project->chat) {
            $project->chat->update(['archived_at' => now()]);
            $msg = $project->chat->messages()->create([
                'sender_id' => null,
                'type' => Message::TYPE_SYSTEM,
                'body' => 'This project is archived. Messages are read-only.',
            ]);
            try {
                broadcast(new MessageSent($msg))->toOthers();
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return redirect()->route('projects.show', $project)->with('status', 'Project archived successfully.');
    }

    /**
     * Unarchive the specified project.
     */
    public function unarchive(Project $project): RedirectResponse
    {
        Gate::authorize('archive', $project);

        $project->update([
            'status' => Project::STATUS_ACTIVE,
        ]);

        if ($project->chat) {
            $project->chat->update(['archived_at' => null]);
            $msg = $project->chat->messages()->create([
                'sender_id' => null,
                'type' => Message::TYPE_SYSTEM,
                'body' => 'Project restored from archive.',
            ]);
            try {
                broadcast(new MessageSent($msg))->toOthers();
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return redirect()->route('projects.show', $project)->with('status', 'Project unarchived successfully.');
    }

    /**
     * Soft delete project with 30-day retention period.
     * Owner only. Requires typing the event code (or legacy confirmation_name) to confirm.
     */
    public function destroy(Request $request, Project $project): RedirectResponse
    {
        $user = $request->user();

        if ((int) $project->created_by !== (int) $user->id) {
            abort(403, 'Only the project owner can delete this project.');
        }

        $confirmationCode = trim((string) $request->input('confirmation_code', ''));
        $confirmationName = trim((string) $request->input('confirmation_name', ''));

        if ($confirmationCode !== '') {
            if (strtoupper($confirmationCode) !== strtoupper(trim((string) $project->join_code))) {
                return back()->withErrors([
                    'confirmation_code' => 'The event code does not match. Please type the exact event code to confirm deletion.',
                ]);
            }
        } elseif ($confirmationName !== '') {
            if ($confirmationName !== trim($project->title)) {
                return back()->withErrors([
                    'confirmation_name' => 'Please type the exact project title to confirm deletion.',
                ]);
            }
        } else {
            return back()->withErrors([
                'confirmation_code' => 'Please type the event code to confirm deletion.',
            ]);
        }

        DB::transaction(function () use ($project) {
            if ($project->chat) {
                $project->chat->delete();
            }

            $project->delete();
        });

        $this->invalidateProjectParticipantCaches($project, $user->id);

        return redirect()->route('projects.index')->with(
            'status',
            "Event \"{$project->title}\" deleted. It will be retained for 30 days and can be restored during that time."
        );
    }

    /**
     * Invalidate tab & shared caches for all participants of the given project.
     */
    private function invalidateProjectParticipantCaches(Project $project, int|string|null $actorId = null): void
    {
        $affectedUserIds = collect([$actorId, $project->created_by])
            ->merge($project->roleAssignments()->pluck('user_id'))
            ->merge($project->coChairDesignations()->pluck('user_id'))
            ->filter()
            ->unique()
            ->values();

        foreach ($affectedUserIds as $uid) {
            TabCache::forgetUserTabs($uid, [
                TabCache::HOME,
                TabCache::MY_TASKS,
                TabCache::EVENTS,
                TabCache::CALENDAR,
                TabCache::TIMELINE,
                TabCache::MESSAGES,
            ]);
            SharedPropsService::forgetAllForUser($uid);
        }
    }

    /**
     * Restore a soft-deleted project within retention period.
     */
    public function restore(Request $request, int $projectId): RedirectResponse
    {
        $user = $request->user();

        $project = Project::withTrashed()->find($projectId);

        if (! $project) {
            return back()->withErrors(['error' => 'This project was permanently deleted.']);
        }

        if (! $project->trashed()) {
            return redirect()->route('projects.show', $project);
        }

        if ((int) $project->created_by !== (int) $user->id) {
            abort(403, 'Only the project owner can restore this project.');
        }

        // Handle possible name collision on restore
        $collision = Project::where('created_by', $user->id)
            ->where('title', $project->title)
            ->exists();

        if ($collision) {
            $project->title = $project->title . ' (restored)';
        }

        DB::transaction(function () use ($project) {
            $project->restore();

            $chat = Chat::withTrashed()->where('project_id', $project->id)->first();
            if ($chat) {
                $chat->restore();
                $msg = $chat->messages()->create([
                    'sender_id' => null,
                    'type' => Message::TYPE_SYSTEM,
                    'body' => 'Project restored',
                ]);
                try {
                    broadcast(new MessageSent($msg))->toOthers();
                } catch (\Throwable $e) {
                    report($e);
                }
            }
        });

        $this->invalidateProjectParticipantCaches($project, $user->id);

        return redirect()->route('projects.show', $project)->with('status', 'Project restored successfully.');
    }

    /**
     * Upload an additional approval/supporting document to an existing project.
     * Only the Project Leader is authorized to do this.
     */
    public function uploadDocument(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('uploadDocument', $project);

        $request->validate([
            'approval_document' => [
                'required',
                'file',
                'mimes:pdf,doc,docx,jpg,jpeg,png',
                'max:10240', // 10 MB maximum
            ],
        ], [
            'approval_document.required' => 'Please select an approval document to upload.',
            'approval_document.file'     => 'The uploaded item must be a valid file.',
            'approval_document.mimes'    => 'The document must be a file of type: PDF, DOC, DOCX, JPG, JPEG, or PNG.',
            'approval_document.max'      => 'The document must not exceed 10 MB in size.',
        ]);

        $file = $request->file('approval_document');
        $storedFilePath = null;

        try {
            DB::transaction(function () use ($project, $request, $file, &$storedFilePath) {
                $directory = "project_approvals/{$project->id}";
                $storedFilePath = $file->store($directory, 'local');

                ProjectApprovalDocument::create([
                    'project_id'    => $project->id,
                    'uploaded_by'   => $request->user()->id,
                    'original_name' => $file->getClientOriginalName(),
                    'file_path'     => $storedFilePath,
                    'file_size'     => $file->getSize(),
                    'mime_type'     => $file->getClientMimeType() ?: ($file->getMimeType() ?: 'application/octet-stream'),
                ]);
            });
        } catch (Throwable $e) {
            if ($storedFilePath && Storage::disk('local')->exists($storedFilePath)) {
                Storage::disk('local')->delete($storedFilePath);
            }

            throw $e;
        }

        return redirect()->route('projects.show', $project)
            ->with('status', 'Document uploaded successfully.');
    }

    /**
     * Download or view the specified project approval document securely.
     */
    public function downloadApprovalDocument(Request $request, Project $project, ProjectApprovalDocument $document): \Symfony\Component\HttpFoundation\Response
    {
        // 1. Authorize user against the project (Leader, Staff, Member allowed; unassigned rejected with 403)
        Gate::authorize('downloadDocument', $project);

        // 2. Prevent cross-project document access: verify document belongs to requested project
        if ((int) $document->project_id !== (int) $project->id) {
            abort(404, 'Document not found for this project.');
        }

        // 3. Verify file exists on private local storage
        if (! Storage::disk('local')->exists($document->file_path)) {
            abort(404, 'File not found on storage.');
        }

        // 4. Return inline stream or download response
        if ($request->boolean('inline') || $request->query('disposition') === 'inline') {
            return Storage::disk('local')->response($document->file_path, $document->original_name, [
                'Content-Disposition' => 'inline; filename="' . addslashes($document->original_name) . '"',
            ]);
        }

        return Storage::disk('local')->download($document->file_path, $document->original_name);
    }
}

<?php

namespace App\Http\Controllers;

use App\Models\Activity;
use App\Models\Chat;
use App\Models\CoChairDesignation;
use App\Models\Committee;
use App\Models\Message;
use App\Models\Project;
use App\Models\ProjectApprovalDocument;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Services\Cache\TabCache;
use App\Services\SpecialOrder\SpecialOrderParserService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class SpecialOrderImportController extends Controller
{
    public function __construct(
        protected SpecialOrderParserService $parserService
    ) {}

    /**
     * Show the Smart S.O. Import interface.
     */
    public function create(Request $request): Response
    {
        if ($request->user()->isAdmin()) {
            abort(403, 'System Administrators cannot access Special Order imports or create events.');
        }

        $allUsers = User::where('is_admin', false)
            ->whereNotNull('email_verified_at')
            ->select('id', 'name', 'email')
            ->orderBy('name')
            ->get();

        return Inertia::render('Projects/SmartSOImport', [
            'users' => $allUsers,
            'currentUser' => $request->user()->only(['id', 'name', 'email']),
        ]);
    }

    /**
     * Parse an uploaded S.O. PDF or return sample structure.
     */
    public function parse(Request $request): JsonResponse
    {
        if ($request->user()->isAdmin()) {
            abort(403, 'System Administrators cannot access Special Order imports.');
        }

        @set_time_limit(240);

        try {
            if ($request->boolean('sample')) {
                $parsedData = $this->parserService->getSampleSO755Data();
                return response()->json([
                    'success' => true,
                    'data' => $parsedData,
                    'temp_file_token' => null,
                ]);
            }

            $rawUploadError = $_FILES['file']['error'] ?? null;
            if ($rawUploadError === UPLOAD_ERR_INI_SIZE || $rawUploadError === UPLOAD_ERR_FORM_SIZE) {
                return response()->json([
                    'success' => false,
                    'message' => 'Uploaded Special Order exceeds the maximum upload limit (20MB).',
                ], 422, [], JSON_INVALID_UTF8_SUBSTITUTE);
            }

            $request->validate([
                'file' => ['required', 'file', 'mimes:pdf,docx,txt,png,jpg,jpeg', 'max:20480'],
            ]);

            $uploadedFile = $request->file('file');
            $originalName = $uploadedFile->getClientOriginalName();

            // Store in temporary uploads directory for subsequent confirmation
            $tempPath = $uploadedFile->store('temp_so_uploads', 'local');

            $fullDiskPath = Storage::disk('local')->path($tempPath);
            $parsedData = $this->parserService->parseFile($fullDiskPath, $originalName);

            return response()->json([
                'success' => true,
                'data' => $parsedData,
                'temp_file_path' => $tempPath,
                'original_name' => $originalName,
            ], 200, [], JSON_INVALID_UTF8_SUBSTITUTE);
        } catch (\Illuminate\Validation\ValidationException $e) {
            return response()->json([
                'success' => false,
                'message' => collect($e->errors())->flatten()->first() ?: 'Invalid Special Order file.',
            ], 422, [], JSON_INVALID_UTF8_SUBSTITUTE);
        } catch (\Throwable $e) {
            Log::error('Smart S.O. Parse error: ' . $e->getMessage(), [
                'trace' => $e->getTraceAsString(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Unable to process this document automatically. Please check the file format or create the event manually.',
            ], 422, [], JSON_INVALID_UTF8_SUBSTITUTE);
        }
    }

    /**
     * Confirm and create the full Event structure in a single database transaction.
     */
    public function confirm(Request $request): RedirectResponse|JsonResponse
    {
        if ($request->user()->isAdmin()) {
            abort(403, 'System Administrators cannot create events via Special Order import.');
        }

        $validated = $request->validate([
            'so_number' => ['required', 'string', 'max:255'],
            'event_title' => ['required', 'string', 'max:2000'],
            'event_description' => ['nullable', 'string', 'max:10000'],
            'submission_deadline' => ['nullable', 'date'],
            'overall_chair_user_id' => ['required', 'exists:users,id'],
            'event_co_chair_user_ids' => ['nullable', 'array'],
            'event_co_chair_user_ids.*' => ['exists:users,id'],
            'temp_file_path' => ['nullable', 'string'],
            'original_name' => ['nullable', 'string'],
            'committees' => ['required', 'array', 'min:1'],
            'committees.*.name' => ['required', 'string', 'max:1000'],
            'committees.*.description' => ['nullable', 'string'],
            'committees.*.chairperson_user_id' => ['nullable', 'exists:users,id'],
            'committees.*.co_chair_user_ids' => ['nullable', 'array'],
            'committees.*.co_chair_user_ids.*' => ['exists:users,id'],
            'committees.*.member_user_ids' => ['nullable', 'array'],
            'committees.*.member_user_ids.*' => ['exists:users,id'],
            'committees.*.deliverables' => ['nullable', 'array'],
            'committees.*.deliverables.*.title' => ['required', 'string', 'max:2000'],
            'committees.*.deliverables.*.description' => ['nullable', 'string'],
            'committees.*.deliverables.*.due_date' => ['nullable', 'date'],
            'committees.*.deliverables.*.selected' => ['nullable', 'boolean'],
            'committees.*.tasks' => ['nullable', 'array'],
            'committees.*.tasks.*.title' => ['required', 'string', 'max:1000'],
            'committees.*.tasks.*.description' => ['nullable', 'string', 'max:5000'],
            'committees.*.tasks.*.deliverable_title' => ['nullable', 'string', 'max:2000'],
            'committees.*.tasks.*.assigned_user_id' => ['nullable', 'exists:users,id'],
            'committees.*.tasks.*.priority' => ['nullable', 'string', 'in:Low,Medium,High'],
            'committees.*.tasks.*.due_date' => ['nullable', 'date'],
            'committees.*.tasks.*.requires_review' => ['nullable', 'boolean'],
            'committees.*.tasks.*.selected' => ['nullable', 'boolean'],
        ]);

        // Sanitize/clamp strings safely to Postgres column lengths before persistence
        $validated['so_number'] = Str::limit(trim($validated['so_number']), 120, '');
        $validated['event_title'] = Str::limit(trim($validated['event_title']), 250, '');

        // Prevent selecting System Administrator accounts anywhere in the imported structure
        $selectedUserIds = collect([
            $validated['overall_chair_user_id'],
            ...($validated['event_co_chair_user_ids'] ?? []),
        ]);
        foreach ($validated['committees'] as $cData) {
            if (! empty($cData['chairperson_user_id'])) {
                $selectedUserIds->push($cData['chairperson_user_id']);
            }
            $selectedUserIds = $selectedUserIds
                ->merge($cData['co_chair_user_ids'] ?? [])
                ->merge($cData['member_user_ids'] ?? [])
                ->merge(collect($cData['tasks'] ?? [])->pluck('assigned_user_id'));
        }
        if (User::whereIn('id', $selectedUserIds->filter()->unique())->where('is_admin', true)->exists()) {
            $msg = 'System Administrators cannot be assigned to event or committee roles.';
            return $request->wantsJson()
                ? response()->json(['success' => false, 'message' => $msg, 'errors' => ['overall_chair_user_id' => [$msg]]], 422)
                : back()->withInput()->withErrors(['overall_chair_user_id' => $msg]);
        }

        $duplicateGuard = app(\App\Services\DuplicateGuardService::class);

        try {
            $project = TabCache::withoutInvalidation(fn () => DB::transaction(function () use ($validated, $request, $duplicateGuard) {
                $duplicateGuard->assertUniqueEvent($validated['event_title'], $validated['so_number']);

                $currentUserId = Auth::id();
                $overallChairUserId = (int) $validated['overall_chair_user_id'];

                // 1. Create the Project
                $project = Project::create([
                    'title' => $validated['event_title'],
                    'so_number' => $validated['so_number'],
                    'description' => ! empty(trim((string) ($validated['event_description'] ?? '')))
                        ? trim((string) $validated['event_description'])
                        : "Event organized pursuant to {$validated['so_number']}.",
                    'start_date' => now()->toDateString(),
                    'end_date' => $validated['submission_deadline'] ?? now()->addMonths(3)->toDateString(),
                    'status' => Project::STATUS_PLANNING,
                    'created_by' => $currentUserId,
                ]);

                // 2. Assign Event Chairperson
                ProjectRoleAssignment::create([
                    'project_id' => $project->id,
                    'user_id' => $overallChairUserId,
                    'role' => \App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON,
                    'committee_id' => null,
                ]);

                // If the user initiating the import is not the Chairperson, include them as Member observer at event scope
                if ($currentUserId !== $overallChairUserId) {
                    ProjectRoleAssignment::create([
                        'project_id' => $project->id,
                        'user_id' => $currentUserId,
                        'role' => \App\Services\Authorization\RoleRegistry::ROLE_MEMBER,
                        'committee_id' => null,
                    ]);
                }

                // 3. Create Group Chat for Event
                $chat = Chat::create([
                    'project_id' => $project->id,
                ]);

                $chat->messages()->create([
                    'sender_id' => null,
                    'type' => Message::TYPE_SYSTEM,
                    'body' => "Event structure initialized from {$validated['so_number']}.",
                ]);

                // 4. Assign Event Co-Chairs
                $eventCoChairIds = array_unique(array_filter($validated['event_co_chair_user_ids'] ?? []));
                foreach ($eventCoChairIds as $coChairUserId) {
                    $coChairUserId = (int) $coChairUserId;
                    if ($coChairUserId === $overallChairUserId) {
                        continue;
                    }

                    ProjectRoleAssignment::firstOrCreate(
                        [
                            'project_id' => $project->id,
                            'user_id' => $coChairUserId,
                            'committee_id' => null,
                        ],
                        [
                            'role' => \App\Services\Authorization\RoleRegistry::ROLE_MEMBER,
                        ]
                    );

                    CoChairDesignation::firstOrCreate([
                        'project_id' => $project->id,
                        'committee_id' => null,
                        'user_id' => $coChairUserId,
                    ], [
                        'designated_by' => $currentUserId,
                    ]);
                }

                // 5. Store uploaded Special Order document if present
                if (! empty($validated['temp_file_path']) && Storage::disk('local')->exists($validated['temp_file_path'])) {
                    $targetDir = "project_approvals/{$project->id}";
                    Storage::disk('local')->makeDirectory($targetDir);

                    $fileName = basename($validated['temp_file_path']);
                    $newPath = "{$targetDir}/{$fileName}";
                    Storage::disk('local')->move($validated['temp_file_path'], $newPath);

                    $originalName = $validated['original_name'] ?? "{$validated['so_number']}.pdf";
                    $ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
                    $detectedMime = Storage::disk('local')->mimeType($newPath) ?: match ($ext) {
                        'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                        'png' => 'image/png',
                        'jpg', 'jpeg' => 'image/jpeg',
                        'txt' => 'text/plain',
                        default => 'application/pdf',
                    };

                    ProjectApprovalDocument::create([
                        'project_id' => $project->id,
                        'uploaded_by' => $currentUserId,
                        'original_name' => $originalName,
                        'file_path' => $newPath,
                        'mime_type' => $detectedMime,
                        'file_size' => Storage::disk('local')->size($newPath),
                    ]);
                }

            // 6. Create Committees, Assignments, and Deliverables
            foreach ($validated['committees'] as $cData) {
                $committeeName = Str::limit(trim((string) $cData['name']), 250, '');
                $committee = Committee::create([
                    'project_id' => $project->id,
                    'name' => $committeeName !== '' ? $committeeName : 'Committee',
                    'description' => $cData['description'] ?? null,
                ]);

                // Chairperson
                if (! empty($cData['chairperson_user_id'])) {
                    $chairUserId = (int) $cData['chairperson_user_id'];
                    ProjectRoleAssignment::create([
                        'project_id' => $project->id,
                        'committee_id' => $committee->id,
                        'user_id' => $chairUserId,
                        'role' => ProjectRoleAssignment::ROLE_PROJECT_STAFF,
                    ]);
                }

                // Committee Co-Chairs
                $commCoChairIds = array_unique(array_filter($cData['co_chair_user_ids'] ?? []));
                foreach ($commCoChairIds as $coChairId) {
                    $coChairId = (int) $coChairId;

                    // Committee membership role
                    ProjectRoleAssignment::firstOrCreate(
                        [
                            'project_id' => $project->id,
                            'committee_id' => $committee->id,
                            'user_id' => $coChairId,
                        ],
                        [
                            'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
                        ]
                    );

                    // Committee-level CoChairDesignation
                    CoChairDesignation::firstOrCreate([
                        'project_id' => $project->id,
                        'committee_id' => $committee->id,
                        'user_id' => $coChairId,
                    ], [
                        'designated_by' => $currentUserId,
                    ]);
                }

                // Committee Members
                $memberIds = array_unique(array_filter($cData['member_user_ids'] ?? []));
                foreach ($memberIds as $memberId) {
                    $memberId = (int) $memberId;

                    // Avoid duplicate assignment within the same committee
                    ProjectRoleAssignment::firstOrCreate(
                        [
                            'project_id' => $project->id,
                            'committee_id' => $committee->id,
                            'user_id' => $memberId,
                        ],
                        [
                            'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
                        ]
                    );
                }

                // Instantiate approved deliverables as Activities and create any selected initial Task assignments
                $createdActivities = [];
                if (! empty($cData['deliverables'])) {
                    foreach ($cData['deliverables'] as $deliv) {
                        $isSelected = $deliv['selected'] ?? true;
                        $delivTitle = Str::limit(trim((string) ($deliv['title'] ?? '')), 250, '');
                        if ($isSelected && $delivTitle !== '') {
                            $activity = Activity::create([
                                'project_id' => $project->id,
                                'committee_id' => $committee->id,
                                'created_by' => $currentUserId,
                                'title' => $delivTitle,
                                'description' => $deliv['description'] ?? null,
                                'status' => Activity::STATUS_TODO,
                                'start_date' => now()->toDateString(),
                                'due_date' => ! empty($deliv['due_date']) ? $deliv['due_date'] : $project->end_date,
                            ]);
                            $createdActivities[] = $activity;
                        }
                    }
                }

                if (! empty($cData['tasks'])) {
                    if (empty($createdActivities)) {
                        $createdActivities[] = Activity::create([
                            'project_id' => $project->id,
                            'committee_id' => $committee->id,
                            'created_by' => $currentUserId,
                            'title' => Str::limit("{$committee->name} Core Deliverable", 250, ''),
                            'description' => $committee->description ?? "Primary deliverable initialized under {$validated['so_number']}.",
                            'status' => Activity::STATUS_TODO,
                            'start_date' => now()->toDateString(),
                            'due_date' => $project->end_date,
                        ]);
                    }

                    foreach ($cData['tasks'] as $tData) {
                        $taskTitle = Str::limit(trim((string) ($tData['title'] ?? '')), 250, '');
                        if (! ($tData['selected'] ?? true) || $taskTitle === '') {
                            continue;
                        }

                        $deliverableLookup = Str::limit(trim((string) ($tData['deliverable_title'] ?? '')), 250, '');
                        $targetActivity = collect($createdActivities)->first(function ($act) use ($deliverableLookup) {
                            return $deliverableLookup !== '' && strcasecmp($act->title, $deliverableLookup) === 0;
                        }) ?? $createdActivities[0];

                        $assignedUserId = ! empty($tData['assigned_user_id']) ? (int) $tData['assigned_user_id'] : null;
                        $task = Task::create([
                            'activity_id' => $targetActivity->id,
                            'title' => $taskTitle,
                            'description' => ! empty($tData['description']) ? trim((string) $tData['description']) : null,
                            'due_date' => ! empty($tData['due_date']) ? $tData['due_date'] : $targetActivity->due_date,
                            'status' => Task::STATUS_TO_DO,
                            'assigned_to' => $assignedUserId,
                            'requires_review' => array_key_exists('requires_review', $tData) ? (bool) $tData['requires_review'] : true,
                            'priority' => $tData['priority'] ?? 'Medium',
                        ]);

                        if ($assignedUserId) {
                            DB::table('task_assignees')->updateOrInsert(
                                ['task_id' => $task->id, 'user_id' => $assignedUserId],
                                ['created_at' => now(), 'updated_at' => now()]
                            );

                            ProjectRoleAssignment::firstOrCreate(
                                [
                                    'project_id' => $project->id,
                                    'committee_id' => $committee->id,
                                    'user_id' => $assignedUserId,
                                ],
                                [
                                    'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
                                ]
                            );
                        }
                    }
                }
            }

            return $project;
        }));
            TabCache::forgetForProject($project);
        } catch (\App\Exceptions\DuplicateEntityException $e) {
            return $request->wantsJson()
                ? response()->json([
                    'success' => false,
                    'message' => $e->getMessage(),
                    'errors' => ['event_title' => [$e->getMessage()]],
                    'existing_project' => $e->conflict,
                ], 422)
                : back()->withInput()
                    ->withErrors(['event_title' => $e->getMessage()])
                    ->with('duplicate_conflict', $e->conflict);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($dup = $duplicateGuard->convertUniqueViolation($e, $validated['event_title'], $validated['so_number'])) {
                return $request->wantsJson()
                    ? response()->json([
                        'success' => false,
                        'message' => $dup->getMessage(),
                        'errors' => ['event_title' => [$dup->getMessage()]],
                        'existing_project' => $dup->conflict,
                    ], 422)
                    : back()->withInput()
                        ->withErrors(['event_title' => $dup->getMessage()])
                        ->with('duplicate_conflict', $dup->conflict);
            }
            throw $e;
        }

        if ($request->wantsJson()) {
            return response()->json([
                'success' => true,
                'project_id' => $project->id,
                'redirect_url' => route('projects.show', $project),
            ]);
        }

        return redirect()->route('projects.show', $project)
            ->with('status', "Event structure successfully created from {$validated['so_number']} with " . count($validated['committees']) . " committees!");
    }
}


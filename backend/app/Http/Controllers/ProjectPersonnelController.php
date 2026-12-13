<?php

namespace App\Http\Controllers;

use App\Events\MessageSent;
use App\Events\UserRemovedFromProject;
use App\Http\Requests\StoreProjectPersonnelRequest;
use App\Models\CoChairDesignation;
use App\Models\Message;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\User;
use App\Services\Authorization\RoleRegistry;
use App\Services\Chat\ChatConversationListService;
use App\Services\SharedPropsService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class ProjectPersonnelController extends Controller
{
    /**
     * Assign one or more users as Event Co-Chair, Committee Chair, or Member to the project.
     */
    public function store(StoreProjectPersonnelRequest $request, Project $project): RedirectResponse
    {
        // Only Event Chairperson can assign project roles
        Gate::authorize('update', $project);

        $validated = $request->validated();
        $assignments = collect();

        if (! empty($validated['entries'])) {
            foreach ($validated['entries'] as $entry) {
                $uid = (int) $entry['user_id'];
                $normalizedRole = RoleRegistry::normalizeRole($entry['role']) ?? $entry['role'];
                $assignments->put($uid, $normalizedRole);
            }
        } else {
            $fallbackRole = RoleRegistry::normalizeRole((string) ($validated['role'] ?? ''))
                ?? (string) ($validated['role'] ?? RoleRegistry::ROLE_MEMBER);
            $ids = collect($validated['user_ids'] ?? [])
                ->when(! empty($validated['user_id']), fn ($c) => $c->push($validated['user_id']))
                ->map(fn ($id) => (int) $id)
                ->unique();

            foreach ($ids as $uid) {
                $assignments->put($uid, $fallbackRole);
            }
        }

        $userIds = $assignments->keys()->values();

        foreach ($userIds as $userId) {
            if ((int) $project->created_by === $userId) {
                abort(403, 'The Event Chairperson assignment cannot be altered.');
            }
        }

        $hasExistingLeader = ProjectRoleAssignment::where('project_id', $project->id)
            ->whereIn('user_id', $userIds)
            ->whereIn('role', [RoleRegistry::ROLE_CHAIRPERSON, 'Project Leader'])
            ->exists();

        if ($hasExistingLeader) {
            abort(403, 'The Event Chairperson assignment cannot be altered.');
        }

        $createdMessages = [];
        $actorId = Auth::id();

        DB::transaction(function () use ($project, $userIds, $assignments, $actorId, &$createdMessages): void {
            $existingUserIds = ProjectRoleAssignment::where('project_id', $project->id)
                ->whereIn('user_id', $userIds)
                ->pluck('user_id')
                ->map(fn ($id) => (int) $id)
                ->all();

            $usersById = User::whereIn('id', $userIds)->get()->keyBy('id');

            foreach ($assignments as $userId => $assignedRole) {
                $isNewMember = ! in_array($userId, $existingUserIds, true);

                if ($assignedRole === RoleRegistry::ROLE_CO_CHAIR) {
                    ProjectRoleAssignment::firstOrCreate(
                        [
                            'project_id' => $project->id,
                            'user_id' => $userId,
                            'committee_id' => null,
                        ],
                        [
                            'role' => RoleRegistry::ROLE_MEMBER,
                        ]
                    );

                    CoChairDesignation::firstOrCreate(
                        [
                            'project_id' => $project->id,
                            'committee_id' => null,
                            'user_id' => $userId,
                        ],
                        [
                            'designated_by' => $actorId,
                        ]
                    );
                } else {
                    ProjectRoleAssignment::updateOrCreate(
                        [
                            'project_id' => $project->id,
                            'user_id' => $userId,
                        ],
                        [
                            'role' => $assignedRole,
                        ]
                    );
                }

                SharedPropsService::forgetMessageCountCache($userId);
                ChatConversationListService::forgetForUser($userId);

                if ($isNewMember && ($assignedUser = $usersById->get($userId)) && $project->chat) {
                    $createdMessages[] = $project->chat->messages()->create([
                        'sender_id' => null,
                        'type' => Message::TYPE_SYSTEM,
                        'body' => "{$assignedUser->name} joined the event",
                    ]);
                }
            }
        });

        foreach ($createdMessages as $msg) {
            try {
                broadcast(new MessageSent($msg))->toOthers();
            } catch (\Throwable $e) {
                report($e);
            }
        }

        $singleRole = $assignments->first();
        $statusMessage = $userIds->count() > 1
            ? "{$userIds->count()} personnel added to event successfully."
            : "Personnel assigned as {$singleRole} successfully.";

        return redirect()->route('projects.show', $project)->with('status', $statusMessage);
    }

    /**
     * Remove a user from the project's personnel.
     */
    public function destroy(Project $project, User $user): RedirectResponse
    {
        Gate::authorize('update', $project);

        // Prevent removing the Project Leader
        if ((int) $project->created_by === (int) $user->id) {
            abort(403, 'Cannot remove the Project Leader.');
        }

        $assignment = ProjectRoleAssignment::where('project_id', $project->id)
            ->where('user_id', $user->id)
            ->firstOrFail();

        if ($assignment->isLeader()) {
            abort(403, 'Cannot remove the Project Leader.');
        }

        DB::transaction(function () use ($project, $user): void {
            CoChairDesignation::eventLevel()
                ->where('project_id', $project->id)
                ->where('user_id', $user->id)
                ->delete();

            ProjectRoleAssignment::where('project_id', $project->id)
                ->where('user_id', $user->id)
                ->whereNotIn('role', [RoleRegistry::ROLE_CHAIRPERSON, 'Project Leader'])
                ->delete();
        });

        SharedPropsService::forgetMessageCountCache((int) $user->id);
        ChatConversationListService::forgetForUser((int) $user->id);

        if ($project->chat) {
            $msg = $project->chat->messages()->create([
                'sender_id' => null,
                'type' => Message::TYPE_SYSTEM,
                'body' => "{$user->name} left the event",
            ]);

            try {
                broadcast(new MessageSent($msg))->toOthers();
                broadcast(new UserRemovedFromProject($project->chat->id, $user->id))->toOthers();
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return redirect()->route('projects.show', $project)->with('status', 'Personnel removed from project.');
    }
}

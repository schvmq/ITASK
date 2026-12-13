<?php

namespace App\Http\Controllers;

use App\Events\MessageSent;
use App\Events\UserRemovedFromProject;
use App\Http\Requests\StoreProjectPersonnelRequest;
use App\Models\Message;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class ProjectPersonnelController extends Controller
{
    /**
     * Assign one or more users as Committee Chair or Member to the project.
     */
    public function store(StoreProjectPersonnelRequest $request, Project $project): RedirectResponse
    {
        // Only Event Chairperson can assign project roles
        Gate::authorize('update', $project);

        $validated = $request->validated();
        $userIds = collect($validated['user_ids'] ?? [])
            ->when(! empty($validated['user_id']), fn ($c) => $c->push($validated['user_id']))
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values();

        $role = \App\Services\Authorization\RoleRegistry::normalizeRole($validated['role']) ?? $validated['role'];

        foreach ($userIds as $userId) {
            if ((int) $project->created_by === $userId) {
                abort(403, 'The Event Chairperson assignment cannot be altered.');
            }
        }

        $hasExistingLeader = ProjectRoleAssignment::where('project_id', $project->id)
            ->whereIn('user_id', $userIds)
            ->whereIn('role', [\App\Services\Authorization\RoleRegistry::ROLE_CHAIRPERSON, 'Project Leader'])
            ->exists();

        if ($hasExistingLeader) {
            abort(403, 'The Event Chairperson assignment cannot be altered.');
        }

        $createdMessages = [];

        DB::transaction(function () use ($project, $userIds, $role, &$createdMessages): void {
            $existingUserIds = ProjectRoleAssignment::where('project_id', $project->id)
                ->whereIn('user_id', $userIds)
                ->pluck('user_id')
                ->map(fn ($id) => (int) $id)
                ->all();

            $usersById = User::whereIn('id', $userIds)->get()->keyBy('id');

            foreach ($userIds as $userId) {
                $isNewMember = ! in_array($userId, $existingUserIds, true);

                ProjectRoleAssignment::updateOrCreate(
                    [
                        'project_id' => $project->id,
                        'user_id' => $userId,
                    ],
                    [
                        'role' => $role,
                    ]
                );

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

        $statusMessage = $userIds->count() > 1
            ? "{$userIds->count()} personnel assigned as {$role} successfully."
            : "Personnel assigned as {$role} successfully.";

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

        $assignment->delete();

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

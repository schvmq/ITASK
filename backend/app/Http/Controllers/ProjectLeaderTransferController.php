<?php

namespace App\Http\Controllers;

use App\Models\Message;
use App\Models\Project;
use App\Models\ProjectLeaderTransfer;
use App\Models\ProjectRoleAssignment;
use App\Models\User;
use App\Notifications\OverallChairTransferInitiatedNotification;
use App\Notifications\OverallChairTransferRespondedNotification;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class ProjectLeaderTransferController extends Controller
{
    /**
     * Initiate the transfer of Overall Chair designation to an eligible registered user.
     */
    public function initiate(Request $request, Project $project): RedirectResponse
    {
        Gate::authorize('transferLeadership', $project);

        $validated = $request->validate([
            'recipient_id' => ['required', 'integer', 'exists:users,id'],
            'reason' => ['nullable', 'string', 'max:1000'],
        ]);

        $recipientId = (int) $validated['recipient_id'];
        $currentUserId = (int) $request->user()->id;

        if ($recipientId === $currentUserId) {
            throw ValidationException::withMessages([
                'recipient_id' => 'You cannot transfer Overall Chair designation to yourself.',
            ]);
        }

        $recipient = User::findOrFail($recipientId);

        if (! $recipient->hasVerifiedEmail()) {
            throw ValidationException::withMessages([
                'recipient_id' => 'The proposed recipient must have a verified institutional email address.',
            ]);
        }

        if ((int) $project->created_by === $recipientId) {
            throw ValidationException::withMessages([
                'recipient_id' => 'The proposed recipient is already the Overall Chair of this event.',
            ]);
        }

        $transfer = DB::transaction(function () use ($project, $currentUserId, $recipientId, $validated) {
            // Cancel any previously pending transfers for this project
            ProjectLeaderTransfer::where('project_id', $project->id)
                ->where('status', ProjectLeaderTransfer::STATUS_PENDING)
                ->update(['status' => ProjectLeaderTransfer::STATUS_CANCELLED]);

            return ProjectLeaderTransfer::create([
                'project_id' => $project->id,
                'initiated_by' => $currentUserId,
                'recipient_id' => $recipientId,
                'reason' => $validated['reason'] ?? null,
                'status' => ProjectLeaderTransfer::STATUS_PENDING,
            ]);
        });

        $recipient->notify(new OverallChairTransferInitiatedNotification($project, $transfer, $request->user()));

        return back()->with('success', "Overall Chair transfer invitation sent to {$recipient->name}.");
    }

    /**
     * Cancel a pending transfer (Overall Chair only).
     */
    public function cancel(Request $request, Project $project, ProjectLeaderTransfer $transfer): RedirectResponse
    {
        Gate::authorize('transferLeadership', $project);

        if ($transfer->project_id !== $project->id || ! $transfer->isPending()) {
            abort(404, 'No pending transfer invitation found.');
        }

        $transfer->update([
            'status' => ProjectLeaderTransfer::STATUS_CANCELLED,
            'responded_at' => now(),
        ]);

        return back()->with('success', 'Overall Chair transfer invitation was cancelled.');
    }

    /**
     * Accept a pending transfer (Proposed recipient only).
     */
    public function accept(Request $request, Project $project, ProjectLeaderTransfer $transfer): RedirectResponse
    {
        if ((int) $request->user()->id !== (int) $transfer->recipient_id) {
            abort(403, 'Only the designated recipient may accept this transfer.');
        }

        if ($transfer->project_id !== $project->id || ! $transfer->isPending()) {
            abort(404, 'This transfer invitation is no longer pending.');
        }

        DB::transaction(function () use ($project, $transfer, $request) {
            $oldLeaderId = $transfer->initiated_by;
            $newLeaderId = $transfer->recipient_id;

            $transfer->update([
                'status' => ProjectLeaderTransfer::STATUS_ACCEPTED,
                'responded_at' => now(),
            ]);

            // Single authorized operation updates event creator / leader pointer
            $project->update([
                'created_by' => $newLeaderId,
            ]);

            // 1. Adjust previous Overall Chair's role assignments
            $oldLeaderAssignment = ProjectRoleAssignment::where('project_id', $project->id)
                ->where('user_id', $oldLeaderId)
                ->where('role', ProjectRoleAssignment::ROLE_PROJECT_LEADER)
                ->whereNull('committee_id')
                ->first();

            $hasOtherDesignations = ProjectRoleAssignment::where('project_id', $project->id)
                ->where('user_id', $oldLeaderId)
                ->whereNotNull('committee_id')
                ->exists();

            if ($oldLeaderAssignment) {
                if ($hasOtherDesignations) {
                    // Retains access through specific committee designation(s)
                    $oldLeaderAssignment->delete();
                } else {
                    // Preserves event access as Project Member
                    $oldLeaderAssignment->update([
                        'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
                    ]);
                }
            }

            // 2. Grant new Overall Chair role assignment
            $newLeaderAssignment = ProjectRoleAssignment::where('project_id', $project->id)
                ->where('user_id', $newLeaderId)
                ->whereNull('committee_id')
                ->first();

            if ($newLeaderAssignment) {
                $newLeaderAssignment->update([
                    'role' => ProjectRoleAssignment::ROLE_PROJECT_LEADER,
                ]);
            } else {
                ProjectRoleAssignment::create([
                    'project_id' => $project->id,
                    'user_id' => $newLeaderId,
                    'committee_id' => null,
                    'role' => ProjectRoleAssignment::ROLE_PROJECT_LEADER,
                ]);
            }

            // 3. Post system message to event group chat
            if ($project->chat) {
                $oldUser = User::find($oldLeaderId);
                $newUser = User::find($newLeaderId);
                $project->chat->messages()->create([
                    'sender_id' => null,
                    'type' => Message::TYPE_SYSTEM,
                    'body' => "Overall Chair designation was successfully transferred from {$oldUser?->name} to {$newUser?->name}.",
                ]);
            }

            // 4. Notify previous leader
            $oldUser = User::find($oldLeaderId);
            if ($oldUser) {
                $oldUser->notify(new OverallChairTransferRespondedNotification(
                    $project,
                    $transfer,
                    $request->user(),
                    'accepted'
                ));
            }
        });

        return redirect()->route('projects.show', $project->id)
            ->with('success', "You have accepted the transfer. You are now the Overall Chair of {$project->title}.");
    }

    /**
     * Decline a pending transfer (Proposed recipient only).
     */
    public function decline(Request $request, Project $project, ProjectLeaderTransfer $transfer): RedirectResponse
    {
        if ((int) $request->user()->id !== (int) $transfer->recipient_id) {
            abort(403, 'Only the designated recipient may decline this transfer.');
        }

        if ($transfer->project_id !== $project->id || ! $transfer->isPending()) {
            abort(404, 'This transfer invitation is no longer pending.');
        }

        $transfer->update([
            'status' => ProjectLeaderTransfer::STATUS_DECLINED,
            'responded_at' => now(),
        ]);

        $oldUser = User::find($transfer->initiated_by);
        if ($oldUser) {
            $oldUser->notify(new OverallChairTransferRespondedNotification(
                $project,
                $transfer,
                $request->user(),
                'declined'
            ));
        }

        return back()->with('info', "You declined the Overall Chair invitation for {$project->title}.");
    }
}

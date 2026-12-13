<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\CoChairDesignation;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\TaskEvidence;
use App\Models\User;
use App\Services\Authorization\RoleRegistry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class EventWideFileSharingTest extends TestCase
{
    use RefreshDatabase;

    private User $chairperson;
    private User $chairA;
    private User $coChairA;
    private User $memberA;
    private User $chairB;
    private User $memberB;
    private User $outsider;
    private User $admin;

    private Project $project;
    private Committee $committeeA;
    private Committee $committeeB;
    private Activity $activityA;
    private Task $taskA;
    private TaskEvidence $evidence;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');

        $this->chairperson = User::factory()->create(['email_verified_at' => now()]);
        $this->chairA = User::factory()->create(['email_verified_at' => now()]);
        $this->coChairA = User::factory()->create(['email_verified_at' => now()]);
        $this->memberA = User::factory()->create(['email_verified_at' => now()]);
        $this->chairB = User::factory()->create(['email_verified_at' => now()]);
        $this->memberB = User::factory()->create(['email_verified_at' => now()]);
        $this->outsider = User::factory()->create(['email_verified_at' => now()]);
        $this->admin = User::factory()->create(['email_verified_at' => now(), 'is_admin' => true]);

        $this->project = Project::create([
            'title' => 'Faculty Workshop 2026',
            'status' => Project::STATUS_ACTIVE,
            'created_by' => $this->chairperson->id,
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'user_id' => $this->chairperson->id,
            'role' => RoleRegistry::ROLE_CHAIRPERSON,
            'committee_id' => null,
        ]);

        $this->committeeA = Committee::create(['project_id' => $this->project->id, 'name' => 'Program']);
        $this->committeeB = Committee::create(['project_id' => $this->project->id, 'name' => 'Secretariat']);

        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committeeA->id,
            'user_id' => $this->chairA->id,
            'role' => RoleRegistry::ROLE_COMMITTEE_CHAIR,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committeeA->id,
            'user_id' => $this->coChairA->id,
            'role' => RoleRegistry::ROLE_MEMBER,
        ]);
        CoChairDesignation::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committeeA->id,
            'user_id' => $this->coChairA->id,
            'designated_by' => $this->chairperson->id,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committeeA->id,
            'user_id' => $this->memberA->id,
            'role' => RoleRegistry::ROLE_MEMBER,
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committeeB->id,
            'user_id' => $this->chairB->id,
            'role' => RoleRegistry::ROLE_COMMITTEE_CHAIR,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committeeB->id,
            'user_id' => $this->memberB->id,
            'role' => RoleRegistry::ROLE_MEMBER,
        ]);

        $this->activityA = Activity::create([
            'project_id' => $this->project->id,
            'committee_id' => $this->committeeA->id,
            'created_by' => $this->chairA->id,
            'title' => 'Program Guide Draft',
            'status' => Activity::STATUS_IN_PROGRESS,
        ]);

        $this->taskA = Task::create([
            'activity_id' => $this->activityA->id,
            'assigned_to' => $this->memberA->id,
            'title' => 'Finalize Session Schedule',
            'status' => Task::STATUS_IN_PROGRESS,
            'requires_review' => true,
        ]);

        $path = UploadedFile::fake()->create('session-schedule.pdf', 40, 'application/pdf')->store('task_evidences', 'local');
        $this->evidence = TaskEvidence::create([
            'task_id' => $this->taskA->id,
            'uploaded_by' => $this->memberA->id,
            'original_name' => 'session-schedule.pdf',
            'file_path' => $path,
            'file_size' => 4096,
            'mime_type' => 'application/pdf',
            'remarks' => 'Draft v1',
        ]);
    }

    public function test_committee_files_are_private_by_default_and_only_owning_committee_chair_can_toggle_sharing(): void
    {
        $shareUrl = route('projects.committees.activities.tasks.evidence.share', [
            $this->project,
            $this->committeeA,
            $this->activityA,
            $this->taskA,
            $this->evidence,
        ]);
        $sharedDownloadUrl = route('projects.shared-files.download', [$this->project, $this->evidence]);

        // Private by default: Member B cannot download shared endpoint
        $this->actingAs($this->memberB)->get($sharedDownloadUrl)->assertForbidden();

        // Only owning Committee Chair A can toggle event-wide sharing
        foreach ([$this->chairperson, $this->coChairA, $this->memberA, $this->chairB, $this->memberB, $this->admin] as $unauthorizedUser) {
            $this->actingAs($unauthorizedUser)
                ->patchJson($shareUrl, ['is_shared_event_wide' => true])
                ->assertForbidden();
        }
        $this->assertFalse($this->evidence->fresh()->is_shared_event_wide);

        // Committee Chair A enables event-wide sharing
        $this->actingAs($this->chairA)
            ->patchJson($shareUrl, ['is_shared_event_wide' => true])
            ->assertOk()
            ->assertJsonPath('is_shared_event_wide', true);

        // Same-event Member B can now see it in Project sharedFiles and download read-only
        $this->actingAs($this->memberB)
            ->get(route('projects.show', $this->project))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('project.sharedFiles', 1)
                ->where('project.sharedFiles.0.original_name', 'session-schedule.pdf')
            );

        $this->actingAs($this->memberB)->get($sharedDownloadUrl)->assertOk();

        // Sharing the file does NOT grant parent deliverable/task access or edit/delete rights
        $this->actingAs($this->memberB)
            ->get(route('projects.committees.activities.show', [$this->project, $this->committeeA, $this->activityA]))
            ->assertForbidden();
        $this->actingAs($this->memberB)
            ->delete(route('projects.committees.activities.tasks.evidence.destroy', [
                $this->project,
                $this->committeeA,
                $this->activityA,
                $this->taskA,
                $this->evidence,
            ]))
            ->assertForbidden();
        $this->assertSame(Task::STATUS_IN_PROGRESS, $this->taskA->fresh()->status);

        // Outsider not in this event is still blocked
        $this->actingAs($this->outsider)->get($sharedDownloadUrl)->assertForbidden();

        // Revocation immediately re-locks file
        $this->actingAs($this->chairA)
            ->patchJson($shareUrl, ['is_shared_event_wide' => false])
            ->assertOk()
            ->assertJsonPath('is_shared_event_wide', false);

        $this->actingAs($this->memberB)->get($sharedDownloadUrl)->assertForbidden();
    }
}

<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\ProjectApprovalDocument;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class OptionalApprovalDocumentTest extends TestCase
{
    public function test_b1_direct_event_creation_works_without_approval_document_and_accepts_later_upload(): void
    {
        Storage::fake('local');

        $user = User::factory()->create([
            'email_verified_at' => now(),
            'is_admin' => false,
        ]);

        // Direct web event creation without approval_document succeeds
        $this->actingAs($user)
            ->post('/projects', [
                'title' => 'Event Without Upfront SO',
                'description' => 'Created directly without an upfront PDF attachment.',
            ])
            ->assertRedirect();

        $project = Project::where('title', 'Event Without Upfront SO')->first();
        $this->assertNotNull($project);
        $this->assertCount(0, $project->approvalDocuments);

        // Document can still be attached afterward using the existing upload flow
        $this->actingAs($user)
            ->post("/projects/{$project->id}/documents", [
                'approval_document' => UploadedFile::fake()->create('so-2026-001.pdf', 120, 'application/pdf'),
            ])
            ->assertRedirect();

        $this->assertSame(1, ProjectApprovalDocument::where('project_id', $project->id)->count());
    }
}

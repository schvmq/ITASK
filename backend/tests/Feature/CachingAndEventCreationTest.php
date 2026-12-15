<?php

namespace Tests\Feature;

use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\User;
use App\Services\Cache\TabCache;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CachingAndEventCreationTest extends TestCase
{
    use RefreshDatabase;

    protected function createVerifiedUser(string $name, ?string $email = null): User
    {
        $user = User::create([
            'name' => $name,
            'email' => $email ?? (strtolower(str_replace(' ', '.', $name)) . '.' . uniqid() . '@carsu.edu.ph'),
            'password' => 'SecurePass123!',
            'is_admin' => false,
        ]);

        $user->forceFill(['email_verified_at' => now()])->save();

        return $user;
    }

    public function test_any_verified_member_can_create_own_event_and_assign_personnel_with_cache_invalidation(): void
    {
        Storage::fake('local');

        $creator = $this->createVerifiedUser('Regular Member');
        $assignedChair = $this->createVerifiedUser('Assigned Committee Chair');
        $assignedMember = $this->createVerifiedUser('Assigned Team Member');

        // Pre-warm dashboard & project listing caches for creator and assigned people
        $this->actingAs($creator)->get('/projects')->assertOk();
        $this->actingAs($assignedMember)->getJson('/api/dashboard')->assertOk();

        $this->assertTrue(Cache::has(TabCache::userKey(TabCache::EVENTS, $creator->id)));
        $this->assertTrue(Cache::has(TabCache::userKey(TabCache::HOME_API, $assignedMember->id)));

        $response = $this->actingAs($creator)->post('/projects', [
            'title' => 'Student Tech Symposium 2026',
            'so_number' => 'S.O. No. 101, s. 2026',
            'description' => 'College-wide student research symposium.',
            'start_date' => '2026-12-10',
            'end_date' => '2026-12-20',
            'approval_document' => UploadedFile::fake()->create('so_101.pdf', 128, 'application/pdf'),
            'member_ids' => [$assignedChair->id, $assignedMember->id],
            'member_roles' => [
                $assignedChair->id => 'Project Staff',
                $assignedMember->id => 'Project Member',
            ],
        ]);

        $response->assertRedirect();

        $project = Project::where('title', 'Student Tech Symposium 2026')->firstOrFail();

        $this->assertDatabaseHas('project_role_assignments', [
            'project_id' => $project->id,
            'user_id' => $creator->id,
            'role' => 'Chairperson',
        ]);
        $this->assertDatabaseHas('project_role_assignments', [
            'project_id' => $project->id,
            'user_id' => $assignedChair->id,
            'role' => 'Committee Chair',
        ]);
        $this->assertDatabaseHas('project_role_assignments', [
            'project_id' => $project->id,
            'user_id' => $assignedMember->id,
            'role' => 'Member',
        ]);

        // Both creator and newly assigned user caches are refreshed cleanly
        $dashboardPayload = $this->actingAs($assignedMember)->getJson('/api/dashboard')
            ->assertOk()
            ->json();

        $titles = collect($dashboardPayload['projects'] ?? [])->pluck('title')->all();
        $this->assertContains('Student Tech Symposium 2026', $titles);
    }

    public function test_api_project_show_uses_tab_cache_and_invalidates_when_committee_or_member_added(): void
    {
        $leader = $this->createVerifiedUser('Event Chair');
        $extraMember = $this->createVerifiedUser('Late Joiner');

        $project = Project::create([
            'title' => 'Cached Pop-up Event',
            'description' => 'Testing cached project show API',
            'status' => Project::STATUS_ACTIVE,
            'created_by' => $leader->id,
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $leader->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_LEADER,
        ]);

        // Cold read primes PROJECT_API cache (isolated from Inertia PROJECT_DETAIL)
        DB::enableQueryLog();
        DB::flushQueryLog();
        $first = $this->actingAs($leader)->getJson("/api/projects/{$project->id}")
            ->assertOk()
            ->json();
        $coldQueryCount = count(DB::getQueryLog());

        $this->assertCount(0, $first['project']['committees']);
        $this->assertTrue(Cache::has(TabCache::userKey(TabCache::PROJECT_API, $leader->id, "project:{$project->id}")));
        $this->assertFalse(Cache::has(TabCache::userKey(TabCache::PROJECT_DETAIL, $leader->id, "project:{$project->id}")));

        // Second read uses cache (strictly fewer DB queries than cold read and zero eager-load queries)
        DB::flushQueryLog();
        $second = $this->actingAs($leader)->getJson("/api/projects/{$project->id}")
            ->assertOk()
            ->json();
        $cachedQueries = DB::getQueryLog();
        DB::disableQueryLog();

        $this->assertSame($first['project']['title'], $second['project']['title']);
        $this->assertLessThan($coldQueryCount, count($cachedQueries));

        // Mutate via creating a committee + assigning another member -> observer invalidates cache
        $committee = Committee::create([
            'project_id' => $project->id,
            'name' => 'Program & Secretariat',
            'description' => 'Program committee',
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'committee_id' => $committee->id,
            'user_id' => $extraMember->id,
            'role' => ProjectRoleAssignment::ROLE_PROJECT_MEMBER,
        ]);

        $refreshed = $this->actingAs($leader)->getJson("/api/projects/{$project->id}")
            ->assertOk()
            ->json();

        $this->assertCount(1, $refreshed['project']['committees']);
        $this->assertSame('Program & Secretariat', $refreshed['project']['committees'][0]['name']);
        $this->assertCount(2, $refreshed['project']['personnel']);
    }
}

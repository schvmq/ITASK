<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\Chat;
use App\Models\Committee;
use App\Models\Message;
use App\Models\Project;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\User;
use App\Services\Authorization\RoleRegistry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PerformanceOptimizationTest extends TestCase
{
    use RefreshDatabase;

    private function inertiaHeaders(): array
    {
        $version = app(\App\Http\Middleware\HandleInertiaRequests::class)
            ->version(request()) ?? '';

        return [
            'X-Inertia' => 'true',
            'X-Inertia-Version' => $version,
            'X-Requested-With' => 'XMLHttpRequest',
            'Accept' => 'application/json',
        ];
    }

    public function test_api_dashboard_ignores_soft_deleted_project_committees_and_tasks(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);

        $deletedProject = Project::create([
            'title' => 'Soft Deleted Event',
            'status' => Project::STATUS_ACTIVE,
            'created_by' => $user->id,
        ]);

        $committee = Committee::create([
            'project_id' => $deletedProject->id,
            'name' => 'Orphaned Committee',
        ]);

        ProjectRoleAssignment::create([
            'project_id' => $deletedProject->id,
            'committee_id' => $committee->id,
            'user_id' => $user->id,
            'role' => RoleRegistry::ROLE_COMMITTEE_CHAIR,
        ]);

        $activity = Activity::create([
            'project_id' => $deletedProject->id,
            'committee_id' => $committee->id,
            'title' => 'Orphaned Deliverable',
            'status' => Activity::STATUS_UNDER_REVIEW,
            'created_by' => $user->id,
        ]);

        Task::create([
            'activity_id' => $activity->id,
            'title' => 'Orphaned Task',
            'status' => Task::STATUS_UNDER_REVIEW,
            'assigned_to' => $user->id,
        ]);

        // Soft-delete the parent project without deleting children
        $deletedProject->delete();
        Cache::flush();

        $response = $this->actingAs($user)->getJson('/api/dashboard');

        $response->assertOk()
            ->assertJsonPath('projects', [])
            ->assertJsonPath('committees', [])
            ->assertJsonPath('assigned_tasks', [])
            ->assertJsonPath('pending_reviews', []);
    }

    public function test_shared_props_omits_available_users_on_standard_inertia_visits(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        User::factory()->count(5)->create(['email_verified_at' => now()]);

        $response = $this->actingAs($user)->get('/my-tasks', $this->inertiaHeaders());
        $response->assertOk();

        $props = $response->json('props');
        $this->assertArrayNotHasKey('available_users', $props);

        // Partial reload requesting available_users explicitly must still work
        $partial = $this->actingAs($user)->get('/my-tasks', array_merge($this->inertiaHeaders(), [
            'X-Inertia-Partial-Component' => 'MyTasks/Index',
            'X-Inertia-Partial-Data' => 'available_users',
        ]));
        $partial->assertOk();
        $this->assertArrayHasKey('available_users', $partial->json('props'));
        $this->assertCount(5, $partial->json('props.available_users'));
    }

    public function test_warm_tab_navigation_caches_roles_and_invalidates_on_role_change(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);

        // First visit warms TabCache + SharedPropsService + role caches
        $first = $this->actingAs($user)->get('/my-tasks', $this->inertiaHeaders());
        $first->assertOk();
        $this->assertSame(RoleRegistry::ROLE_MEMBER, $first->json('props.primaryRole'));

        // Warm second visit should run <= 2 SQL queries (no 6x EXISTS role scans)
        DB::flushQueryLog();
        DB::enableQueryLog();
        $warm = $this->actingAs($user)->get('/my-tasks', $this->inertiaHeaders());
        $warm->assertOk();
        $warmQueries = count(DB::getQueryLog());
        DB::disableQueryLog();

        $this->assertLessThanOrEqual(
            2,
            $warmQueries,
            "Expected warm /my-tasks to execute <= 2 SQL queries, got {$warmQueries}"
        );

        // Promote user to Chairperson of a new project — cache must invalidate immediately
        $project = Project::create([
            'title' => 'New Governance Event',
            'status' => Project::STATUS_ACTIVE,
            'created_by' => $user->id,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $user->id,
            'role' => RoleRegistry::ROLE_CHAIRPERSON,
        ]);

        $afterPromotion = $this->actingAs($user)->get('/my-tasks', $this->inertiaHeaders());
        $afterPromotion->assertOk();
        $this->assertSame(RoleRegistry::ROLE_CHAIRPERSON, $afterPromotion->json('props.primaryRole'));
    }

    public function test_timeline_index_cold_load_avoids_n_plus_one_queries(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);

        for ($p = 1; $p <= 2; $p++) {
            $project = Project::create([
                'title' => "Event {$p}",
                'status' => Project::STATUS_ACTIVE,
                'created_by' => $user->id,
                'start_date' => now()->toDateString(),
                'end_date' => now()->addMonth()->toDateString(),
            ]);
            ProjectRoleAssignment::create([
                'project_id' => $project->id,
                'user_id' => $user->id,
                'role' => RoleRegistry::ROLE_CHAIRPERSON,
            ]);

            for ($c = 1; $c <= 3; $c++) {
                $committee = Committee::create([
                    'project_id' => $project->id,
                    'name' => "Committee {$p}-{$c}",
                ]);
                for ($a = 1; $a <= 3; $a++) {
                    $activity = Activity::create([
                        'project_id' => $project->id,
                        'committee_id' => $committee->id,
                        'title' => "Deliverable {$p}-{$c}-{$a}",
                        'status' => Activity::STATUS_IN_PROGRESS,
                        'created_by' => $user->id,
                        'start_date' => now()->toDateString(),
                        'due_date' => now()->addWeeks(2)->toDateString(),
                    ]);
                    for ($t = 1; $t <= 2; $t++) {
                        Task::create([
                            'activity_id' => $activity->id,
                            'title' => "Task {$p}-{$c}-{$a}-{$t}",
                            'status' => Task::STATUS_IN_PROGRESS,
                            'assigned_to' => $user->id,
                            'due_date' => now()->addWeek()->toDateString(),
                        ]);
                    }
                }
            }
        }

        Cache::flush();
        DB::flushQueryLog();
        DB::enableQueryLog();

        $response = $this->actingAs($user)->get('/timeline', $this->inertiaHeaders());
        $response->assertOk();

        $queryCount = count(DB::getQueryLog());
        DB::disableQueryLog();

        $this->assertLessThanOrEqual(
            45,
            $queryCount,
            "Expected cold /timeline to avoid N+1 (<= 45 queries), got {$queryCount}"
        );
    }

    public function test_messages_index_avoids_n_plus_one_queries_on_warm_visit(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $other = User::factory()->create(['email_verified_at' => now()]);

        for ($p = 1; $p <= 2; $p++) {
            $project = Project::create([
                'title' => "Chat Event {$p}",
                'status' => Project::STATUS_ACTIVE,
                'created_by' => $user->id,
            ]);
            ProjectRoleAssignment::create([
                'project_id' => $project->id,
                'user_id' => $user->id,
                'role' => RoleRegistry::ROLE_CHAIRPERSON,
            ]);
            $eventChat = Chat::create([
                'project_id' => $project->id,
                'type' => Chat::TYPE_EVENT,
            ]);
            Message::create([
                'chat_id' => $eventChat->id,
                'sender_id' => $other->id,
                'type' => Message::TYPE_TEXT,
                'body' => "Hello event {$p}",
            ]);

            for ($c = 1; $c <= 3; $c++) {
                $committee = Committee::create([
                    'project_id' => $project->id,
                    'name' => "Chat Committee {$p}-{$c}",
                ]);
                ProjectRoleAssignment::create([
                    'project_id' => $project->id,
                    'committee_id' => $committee->id,
                    'user_id' => $other->id,
                    'role' => RoleRegistry::ROLE_MEMBER,
                ]);
                $commChat = Chat::create([
                    'project_id' => $project->id,
                    'committee_id' => $committee->id,
                    'type' => Chat::TYPE_COMMITTEE,
                ]);
                Message::create([
                    'chat_id' => $commChat->id,
                    'sender_id' => $other->id,
                    'type' => Message::TYPE_TEXT,
                    'body' => "Hello committee {$p}-{$c}",
                ]);
            }
        }

        // First call warms caches & ensures chats exist
        $this->actingAs($user)->get('/messages', $this->inertiaHeaders())->assertOk();

        DB::flushQueryLog();
        DB::enableQueryLog();
        $warm = $this->actingAs($user)->get('/messages', $this->inertiaHeaders());
        $warm->assertOk();
        $warmQueries = count(DB::getQueryLog());
        DB::disableQueryLog();

        $this->assertLessThanOrEqual(
            35,
            $warmQueries,
            "Expected warm /messages to execute <= 35 SQL queries, got {$warmQueries}"
        );
    }

    public function test_project_show_uses_tab_cache_and_invalidates_on_update(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $project = Project::create([
            'title' => 'Cached Event Alpha',
            'status' => Project::STATUS_ACTIVE,
            'created_by' => $user->id,
        ]);
        ProjectRoleAssignment::create([
            'project_id' => $project->id,
            'user_id' => $user->id,
            'role' => RoleRegistry::ROLE_CHAIRPERSON,
        ]);

        // Warm cache
        $first = $this->actingAs($user)->get("/projects/{$project->id}", $this->inertiaHeaders());
        $first->assertOk();
        $this->assertSame('Cached Event Alpha', $first->json('props.project.title'));

        // Warm revisit should use cached payload (<= 10 queries)
        DB::flushQueryLog();
        DB::enableQueryLog();
        $warm = $this->actingAs($user)->get("/projects/{$project->id}", $this->inertiaHeaders());
        $warm->assertOk();
        $warmQueries = count(DB::getQueryLog());
        DB::disableQueryLog();

        $this->assertLessThanOrEqual(
            10,
            $warmQueries,
            "Expected warm /projects/{id} to execute <= 10 SQL queries, got {$warmQueries}"
        );

        // Mutating the project must invalidate the cached detail immediately
        $project->update(['title' => 'Cached Event Beta']);
        $updated = $this->actingAs($user)->get("/projects/{$project->id}", $this->inertiaHeaders());
        $updated->assertOk();
        $this->assertSame('Cached Event Beta', $updated->json('props.project.title'));
    }

    public function test_admin_dashboard_caches_payload_and_invalidates_on_verification(): void
    {
        $admin = User::factory()->create([
            'email_verified_at' => now(),
            'is_admin' => true,
        ]);
        $pending = User::factory()->create([
            'email_verified_at' => null,
            'is_admin' => false,
        ]);

        // Warm cache
        $first = $this->actingAs($admin)->get('/admin/dashboard', $this->inertiaHeaders());
        $first->assertOk();
        $this->assertSame(1, $first->json('props.stats.pending_verifications'));

        // Warm revisit should run <= 6 queries
        DB::flushQueryLog();
        DB::enableQueryLog();
        $warm = $this->actingAs($admin)->get('/admin/dashboard', $this->inertiaHeaders());
        $warm->assertOk();
        $warmQueries = count(DB::getQueryLog());
        DB::disableQueryLog();

        $this->assertLessThanOrEqual(
            6,
            $warmQueries,
            "Expected warm /admin/dashboard to execute <= 6 SQL queries, got {$warmQueries}"
        );

        // Verifying user must invalidate admin dashboard cache immediately
        $this->actingAs($admin)->post("/admin/users/{$pending->id}/verify")->assertRedirect();

        $afterVerify = $this->actingAs($admin)->get('/admin/dashboard', $this->inertiaHeaders());
        $afterVerify->assertOk();
        $this->assertSame(0, $afterVerify->json('props.stats.pending_verifications'));
    }
}

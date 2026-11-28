<?php

namespace App\Providers;

use App\Models\Activity;
use App\Models\ChecklistItem;
use App\Models\Committee;
use App\Models\Project;
use App\Models\Task;
use App\Models\TaskEvidence;
use App\Policies\ActivityPolicy;
use App\Policies\ChecklistItemPolicy;
use App\Policies\CommitteePolicy;
use App\Policies\ProjectPolicy;
use App\Policies\TaskPolicy;
use App\Models\Chat;
use App\Services\Cache\TabCache;
use App\Services\Database\DatabaseSafetyGuard;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        DatabaseSafetyGuard::enforce();

        Gate::policy(Project::class, ProjectPolicy::class);
        Gate::policy(Committee::class, CommitteePolicy::class);
        Gate::policy(Activity::class, ActivityPolicy::class);
        Gate::policy(Task::class, TaskPolicy::class);
        Gate::policy(ChecklistItem::class, ChecklistItemPolicy::class);

        Route::bind('chat', function ($value) {
            return Chat::where('id', $value)->first()
                ?: Chat::where('project_id', $value)->first()
                ?: abort(404, 'Chat not found.');
        });

        // Automatically invalidate tab & shared caches when tasks, deliverables, checklists, or evidence change
        Task::saved(fn (Task $task) => TabCache::forgetForTask($task));
        Task::deleted(fn (Task $task) => TabCache::forgetForTask($task));
        Activity::saved(fn (Activity $activity) => TabCache::forgetForProject($activity->project));
        Activity::deleted(fn (Activity $activity) => TabCache::forgetForProject($activity->project));
        ChecklistItem::saved(fn (ChecklistItem $item) => TabCache::forgetForTask($item->task));
        ChecklistItem::deleted(fn (ChecklistItem $item) => TabCache::forgetForTask($item->task));
        TaskEvidence::saved(fn (TaskEvidence $evidence) => TabCache::forgetForTask($evidence->task));
        TaskEvidence::deleted(fn (TaskEvidence $evidence) => TabCache::forgetForTask($evidence->task));
    }
}

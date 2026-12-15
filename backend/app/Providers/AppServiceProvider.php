<?php

namespace App\Providers;

use App\Models\Activity;
use App\Models\ChecklistItem;
use App\Models\CoChairDesignation;
use App\Models\Committee;
use App\Models\Project;
use App\Models\ProjectApprovalDocument;
use App\Models\ProjectLeaderTransfer;
use App\Models\ProjectRoleAssignment;
use App\Models\Task;
use App\Models\TaskEvidence;
use App\Models\User;
use App\Policies\ActivityPolicy;
use App\Policies\ChecklistItemPolicy;
use App\Policies\CommitteePolicy;
use App\Policies\ProjectPolicy;
use App\Policies\TaskPolicy;
use App\Models\Chat;
use App\Services\Cache\TabCache;
use App\Services\Database\DatabaseSafetyGuard;
use Illuminate\Support\Facades\Cache;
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

        // Automatically invalidate tab & shared caches when projects, committees, roles, tasks, deliverables, checklists, or evidence change
        Project::saved(fn (Project $project) => TabCache::forgetForProject($project));
        Project::deleted(fn (Project $project) => TabCache::forgetForProject($project));
        Committee::saved(fn (Committee $committee) => TabCache::forgetForProject($committee->project));
        Committee::deleted(fn (Committee $committee) => TabCache::forgetForProject($committee->project));
        ProjectRoleAssignment::saved(fn (ProjectRoleAssignment $assignment) => TabCache::forgetForProject($assignment->project, [$assignment->user_id]));
        ProjectRoleAssignment::deleted(fn (ProjectRoleAssignment $assignment) => TabCache::forgetForProject($assignment->project, [$assignment->user_id]));
        CoChairDesignation::saved(fn (CoChairDesignation $designation) => TabCache::forgetForProject($designation->project, [$designation->user_id]));
        CoChairDesignation::deleted(fn (CoChairDesignation $designation) => TabCache::forgetForProject($designation->project, [$designation->user_id]));
        User::saved(fn () => Cache::forget('verified_users_summary'));
        User::deleted(fn () => Cache::forget('verified_users_summary'));
        Task::saved(fn (Task $task) => TabCache::forgetForTask($task));
        Task::deleted(fn (Task $task) => TabCache::forgetForTask($task));
        Activity::saved(fn (Activity $activity) => TabCache::forgetForProject($activity->project));
        Activity::deleted(fn (Activity $activity) => TabCache::forgetForProject($activity->project));
        ChecklistItem::saved(fn (ChecklistItem $item) => TabCache::forgetForTask($item->task));
        ChecklistItem::deleted(fn (ChecklistItem $item) => TabCache::forgetForTask($item->task));
        TaskEvidence::saved(fn (TaskEvidence $evidence) => TabCache::forgetForTask($evidence->task));
        TaskEvidence::deleted(fn (TaskEvidence $evidence) => TabCache::forgetForTask($evidence->task));
        ProjectApprovalDocument::saved(fn (ProjectApprovalDocument $document) => TabCache::forgetForProject($document->project));
        ProjectApprovalDocument::deleted(fn (ProjectApprovalDocument $document) => TabCache::forgetForProject($document->project));
        ProjectLeaderTransfer::saved(fn (ProjectLeaderTransfer $transfer) => TabCache::forgetForProject($transfer->project, [$transfer->initiated_by, $transfer->recipient_id]));
        ProjectLeaderTransfer::deleted(fn (ProjectLeaderTransfer $transfer) => TabCache::forgetForProject($transfer->project, [$transfer->initiated_by, $transfer->recipient_id]));
    }
}

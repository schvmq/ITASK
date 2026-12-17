<?php

namespace App\Providers;

use App\Http\Controllers\Admin\AdminDashboardController;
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
use App\Services\SharedPropsService;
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
        Project::saved(function (Project $project) {
            TabCache::forgetForProject($project);
            AdminDashboardController::forgetDashboardCache();
        });
        Project::deleted(function (Project $project) {
            TabCache::forgetForProject($project);
            AdminDashboardController::forgetDashboardCache();
        });
        ProjectApprovalDocument::saved(fn (ProjectApprovalDocument $doc) => TabCache::forgetForProject($doc->project));
        ProjectApprovalDocument::deleted(fn (ProjectApprovalDocument $doc) => TabCache::forgetForProject($doc->project));
        ProjectLeaderTransfer::saved(fn (ProjectLeaderTransfer $transfer) => TabCache::forgetForProject($transfer->project, [$transfer->initiated_by, $transfer->recipient_id]));
        ProjectLeaderTransfer::deleted(fn (ProjectLeaderTransfer $transfer) => TabCache::forgetForProject($transfer->project, [$transfer->initiated_by, $transfer->recipient_id]));
        Committee::saved(function (Committee $committee) {
            TabCache::forgetForProject($committee->project);
            AdminDashboardController::forgetDashboardCache();
        });
        Committee::deleted(function (Committee $committee) {
            TabCache::forgetForProject($committee->project);
            AdminDashboardController::forgetDashboardCache();
        });
        ProjectRoleAssignment::saved(function (ProjectRoleAssignment $assignment) {
            SharedPropsService::forgetRolesCache($assignment->user_id);
            TabCache::forgetForProject($assignment->project, [$assignment->user_id]);
            AdminDashboardController::forgetDashboardCache();
        });
        ProjectRoleAssignment::deleted(function (ProjectRoleAssignment $assignment) {
            SharedPropsService::forgetRolesCache($assignment->user_id);
            TabCache::forgetForProject($assignment->project, [$assignment->user_id]);
            AdminDashboardController::forgetDashboardCache();
        });
        CoChairDesignation::saved(function (CoChairDesignation $designation) {
            SharedPropsService::forgetRolesCache($designation->user_id);
            TabCache::forgetForProject($designation->project, [$designation->user_id]);
        });
        CoChairDesignation::deleted(function (CoChairDesignation $designation) {
            SharedPropsService::forgetRolesCache($designation->user_id);
            TabCache::forgetForProject($designation->project, [$designation->user_id]);
        });
        User::saved(function (User $user) {
            Cache::forget('verified_users_summary');
            SharedPropsService::forgetRolesCache($user->id);
            AdminDashboardController::forgetDashboardCache();
        });
        User::deleted(function (User $user) {
            Cache::forget('verified_users_summary');
            SharedPropsService::forgetRolesCache($user->id);
            AdminDashboardController::forgetDashboardCache();
        });
        Task::saved(function (Task $task) {
            TabCache::forgetForTask($task);
            AdminDashboardController::forgetDashboardCache();
        });
        Task::deleted(function (Task $task) {
            TabCache::forgetForTask($task);
            AdminDashboardController::forgetDashboardCache();
        });
        Activity::saved(function (Activity $activity) {
            TabCache::forgetForProject($activity->project);
            AdminDashboardController::forgetDashboardCache();
        });
        Activity::deleted(function (Activity $activity) {
            TabCache::forgetForProject($activity->project);
            AdminDashboardController::forgetDashboardCache();
        });
        ChecklistItem::saved(fn (ChecklistItem $item) => TabCache::forgetForTask($item->task));
        ChecklistItem::deleted(fn (ChecklistItem $item) => TabCache::forgetForTask($item->task));
        TaskEvidence::saved(function (TaskEvidence $evidence) {
            TabCache::forgetForTask($evidence->task);
            AdminDashboardController::forgetDashboardCache();
        });
        TaskEvidence::deleted(function (TaskEvidence $evidence) {
            TabCache::forgetForTask($evidence->task);
            AdminDashboardController::forgetDashboardCache();
        });
        ProjectApprovalDocument::saved(fn (ProjectApprovalDocument $document) => TabCache::forgetForProject($document->project));
        ProjectApprovalDocument::deleted(fn (ProjectApprovalDocument $document) => TabCache::forgetForProject($document->project));
        ProjectLeaderTransfer::saved(fn (ProjectLeaderTransfer $transfer) => TabCache::forgetForProject($transfer->project, [$transfer->initiated_by, $transfer->recipient_id]));
        ProjectLeaderTransfer::deleted(fn (ProjectLeaderTransfer $transfer) => TabCache::forgetForProject($transfer->project, [$transfer->initiated_by, $transfer->recipient_id]));
    }
}

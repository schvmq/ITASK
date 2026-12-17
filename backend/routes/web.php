<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\CalendarController;
use App\Http\Controllers\ChatController;
use App\Http\Controllers\ChecklistItemController;
use App\Http\Controllers\CommitteeController;
use App\Http\Controllers\MyTasksController;
use App\Http\Controllers\ProjectController;
use App\Http\Controllers\ProjectPersonnelController;
use App\Http\Controllers\SpecialOrderImportController;
use App\Http\Controllers\TimelineIndexController;
use App\Models\User;
use Illuminate\Foundation\Auth\EmailVerificationRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

// Application entry point redirects to login
Route::redirect('/', '/login');

// Login
Route::get('/login', function () {
    return Inertia::render('Auth/Login');
})->name('login');

Route::post('/login', [AuthController::class, 'login']);

// Registration
Route::get('/register', function () {
    return Inertia::render('Auth/Register');
})->name('register.form');

Route::post('/register', [AuthController::class, 'register'])->name('register');

// Email Verification Notice
Route::get('/verify-email', function (Request $request) {
    return Inertia::render('Auth/VerifyEmail', [
        'email' => Auth::user()?->email,
        'status' => $request->session()->get('status'),
    ]);
})->middleware('auth')->name('verification.notice');

// Email Verification Handler
Route::get('/verify-email/{id}/{hash}', function (
    EmailVerificationRequest $request
) {
    $user = $request->user();
    $wasAlreadyVerified = $user ? $user->hasVerifiedEmail() : false;

    $request->fulfill();

    if ($user && ! $wasAlreadyVerified && ! $user->hasAcknowledgedSkillOnboarding()) {
        return redirect()->route('onboarding.skills');
    }

    return redirect()->route('dashboard');
})->middleware(['auth', 'signed'])->name('verification.verify');

// Resend Verification Email
Route::post('/email/verification-notification', function (Request $request) {
    $request->user()->sendEmailVerificationNotification();

    return back()->with(
        'status',
        'A fresh verification link has been sent to your institutional email address.'
    );
})->middleware(['auth', 'throttle:6,1'])->name('verification.send');

// Authenticated Application / Dashboard Route
Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('/dashboard', function (
        Request $request,
        \App\Services\Dashboard\DashboardService $dashboardService,
        \App\Services\SharedPropsService $sharedPropsService,
        \App\Services\Authorization\AuthorizationService $authService
    ) {
        $user = $request->user();
        $data = $dashboardService->getDashboardData($user);

        // Strictly verify view authorization for every surfaced deliverable and event
        if (! empty($data['upcomingDeliverables'])) {
            $delivIds = collect($data['upcomingDeliverables'])->pluck('id')->filter()->all();
            $activitiesById = \App\Models\Activity::with(['project', 'committee'])
                ->whereIn('id', $delivIds)
                ->get()
                ->keyBy('id');

            $data['upcomingDeliverables'] = array_values(array_filter(
                $data['upcomingDeliverables'],
                function (array $item) use ($activitiesById, $authService, $user) {
                    $act = $activitiesById->get((int) ($item['id'] ?? 0));
                    return $act !== null && $authService->canViewActivity($user, $act);
                }
            ));
        }

        if (! empty($data['projects'])) {
            $projIds = collect($data['projects'])->pluck('id')->filter()->all();
            $projectsById = \App\Models\Project::whereIn('id', $projIds)->get()->keyBy('id');

            $data['projects'] = array_values(array_filter(
                $data['projects'],
                function (array $item) use ($projectsById, $authService, $user) {
                    $proj = $projectsById->get((int) ($item['id'] ?? 0));
                    return $proj !== null && $authService->canViewProject($user, $proj);
                }
            ));
        }

        return Inertia::render('Welcome', [
            ...$data,
            'recentNotifications' => $sharedPropsService->recentNotifications($user),
            'unreadNotificationsCount' => $sharedPropsService->unreadNotificationCount($user),
        ]);
    })->name('dashboard');

    // Post-Verification Skill Onboarding
    Route::get('/onboarding/skills', [\App\Http\Controllers\UserSkillProfileController::class, 'showOnboarding'])->name('onboarding.skills');
    Route::post('/onboarding/skills/complete-later', [\App\Http\Controllers\UserSkillProfileController::class, 'completeLater'])->name('onboarding.skills.complete-later');

    // Member Profile Directory (event-scoped task & deliverable visibility)
    Route::get('/users/{user}', [\App\Http\Controllers\MemberProfileController::class, 'show'])->name('users.show');

    // User Profile & Settings (Account + Skills & Eligibility + Settings)
    Route::get('/profile', [\App\Http\Controllers\ProfileController::class, 'edit'])->name('profile.edit');
    Route::get('/profile/settings', [\App\Http\Controllers\ProfileController::class, 'settings'])->name('profile.settings');
    Route::patch('/profile', [\App\Http\Controllers\ProfileController::class, 'update'])->name('profile.update');
    Route::post('/profile/avatar', [\App\Http\Controllers\ProfileController::class, 'updateAvatar'])->name('profile.avatar.update');
    Route::delete('/profile/avatar', [\App\Http\Controllers\ProfileController::class, 'destroyAvatar'])->name('profile.avatar.destroy');
    Route::get('/profile/avatar/{user}', [\App\Http\Controllers\ProfileController::class, 'showAvatar'])->name('profile.avatar');
    Route::put('/profile/password', [\App\Http\Controllers\ProfileController::class, 'updatePassword'])->name('profile.password.update');

    // Account Skill Profile Management
    Route::get('/profile/skills', [\App\Http\Controllers\UserSkillProfileController::class, 'showProfile'])->name('profile.skills');
    Route::post('/profile/skills', [\App\Http\Controllers\UserSkillProfileController::class, 'update'])->name('profile.skills.update');

    // My Tasks (cross-project task hub, role-scoped)
    Route::get('/my-tasks', [MyTasksController::class, 'index'])->name('my-tasks.index');

    // Calendar (date-oriented view of project/activity/task dates)
    Route::get('/calendar', [CalendarController::class, 'index'])->name('calendar.index');

    // Timeline index (project list → select project → view Gantt)
    Route::get('/timeline', [TimelineIndexController::class, 'index'])->name('timeline.index');

    // Notifications
    Route::get('/notifications', [\App\Http\Controllers\NotificationController::class, 'index'])->name('notifications.index');
    Route::post('/notifications/{notification}/read', [\App\Http\Controllers\NotificationController::class, 'markAsRead'])->name('notifications.read');
    Route::post('/notifications/mark-all-read', [\App\Http\Controllers\NotificationController::class, 'markAllAsRead'])->name('notifications.mark-all-read');

    // Chat / Messaging System (FR13 Multi-Conversation Architecture)
    Route::get('/chat/{projectId?}', [ChatController::class, 'index'])->name('chat.index');
    Route::get('/messages/{projectId?}', [ChatController::class, 'index'])->name('messages.index');
    Route::get('/chat/{project}/conversations', [ChatController::class, 'conversations'])->name('chat.conversations');
    Route::post('/chat/{project}/event', [ChatController::class, 'provisionEvent'])->name('chat.event.provision');
    Route::post('/chat/{project}/provision/event', [ChatController::class, 'provisionEvent']);
    Route::patch('/chat/{chat}/settings', [ChatController::class, 'updateSettings'])->name('chat.settings.update');
    Route::post('/chat/{chat}/avatar', [ChatController::class, 'updateAvatar'])->name('chat.avatar.update');
    Route::delete('/chat/{chat}/avatar', [ChatController::class, 'destroyAvatar'])->name('chat.avatar.destroy');
    Route::get('/chat/{chat}/avatar', [ChatController::class, 'showAvatar'])->name('chat.avatar');
    Route::post('/chat/{project}/committees/{committee}', [ChatController::class, 'provisionCommittee'])->name('chat.committee.provision');
    Route::post('/chat/{project}/committees/{committee}/provision', [ChatController::class, 'provisionCommittee']);
    Route::get('/chat/{project}/eligible-direct-users', [ChatController::class, 'eligibleDirectUsers'])->name('chat.direct.eligible');
    Route::post('/chat/{project}/direct', [ChatController::class, 'provisionDirect'])->name('chat.direct.provision');
    Route::post('/chat/{project}/provision/direct', [ChatController::class, 'provisionDirect']);
    Route::get('/chat/{chat}/messages', [ChatController::class, 'messages'])->name('chat.messages.index');
    Route::post('/chat/{chat}/messages', [ChatController::class, 'store'])->name('chat.messages.store');
    Route::post('/chat/{chat}/messages/{message}/delete', [ChatController::class, 'destroyMessage'])->name('chat.messages.destroy');
    Route::delete('/chat/messages/{message}', [ChatController::class, 'destroyMessage']);
    Route::post('/chat/{chat}/messages/{messageId}/restore', [ChatController::class, 'restoreMessage'])->name('chat.messages.restore');
    Route::post('/chat/messages/{message}/restore', [ChatController::class, 'restoreMessage']);
    Route::post('/chat/{chat}/tasks', [ChatController::class, 'createTask'])->name('chat.tasks.store');
    Route::post('/chat/{chat}/read', [ChatController::class, 'markAsRead'])->name('chat.markAsRead');
    Route::post('/chat/{chat}/typing', [ChatController::class, 'typing'])->name('chat.typing');
    Route::post('/chat/{chat}/pin', [ChatController::class, 'togglePin'])->name('chat.pin');
    Route::post('/chat/{chat}/mute', [ChatController::class, 'toggleMute'])->name('chat.mute');
    Route::get('/chat/attachments/{message}', [ChatController::class, 'downloadAttachment'])->name('chat.attachments.download');
    Route::get('/chat/messages/{message}/attachment', [ChatController::class, 'downloadAttachment']);

    // Smart S.O. Import (Special Order Document Parsing & Event Structure Generator)
    Route::get('/projects/smart-import', [SpecialOrderImportController::class, 'create'])->name('projects.smart-import.create');
    Route::post('/projects/smart-import/parse', [SpecialOrderImportController::class, 'parse'])->name('projects.smart-import.parse');
    Route::post('/projects/smart-import/confirm', [SpecialOrderImportController::class, 'confirm'])->name('projects.smart-import.confirm');

    Route::get('/projects', [ProjectController::class, 'index'])->name('projects.index');
    Route::post('/projects', [ProjectController::class, 'store'])->name('projects.store');
    Route::post('/projects/join-by-code', [ProjectController::class, 'joinByCode'])->name('projects.join-by-code');
    Route::get('/projects/{project}', [ProjectController::class, 'show'])->name('projects.show');
    Route::get('/projects/{project}/timeline', [\App\Http\Controllers\ProjectTimelineController::class, 'show'])->name('projects.timeline');
    Route::match(['put', 'patch'], '/projects/{project}', [ProjectController::class, 'update'])->name('projects.update');
    Route::post('/projects/{project}/archive', [ProjectController::class, 'archive'])->name('projects.archive');
    Route::post('/projects/{project}/unarchive', [ProjectController::class, 'unarchive'])->name('projects.unarchive');
    Route::delete('/projects/{project}', [ProjectController::class, 'destroy'])->name('projects.destroy');
    Route::post('/projects/{projectId}/restore', [ProjectController::class, 'restore'])->name('projects.restore');
    Route::get('/projects/{project}/documents/{document}', [ProjectController::class, 'downloadApprovalDocument'])->name('projects.documents.download');
    Route::post('/projects/{project}/documents', [ProjectController::class, 'uploadDocument'])->name('projects.documents.store');
    Route::get('/projects/{project}/shared-files/{evidence}/download', [\App\Http\Controllers\TaskEvidenceController::class, 'downloadShared'])->name('projects.shared-files.download');

    // Project Personnel / Roles
    Route::post('/projects/{project}/personnel', [ProjectPersonnelController::class, 'store'])->name('projects.personnel.store');
    Route::delete('/projects/{project}/personnel/{user}', [ProjectPersonnelController::class, 'destroy'])->name('projects.personnel.destroy');
    Route::post('/projects/{project}/co-chairs', [\App\Http\Controllers\CoChairDesignationController::class, 'storeEvent'])->name('projects.co-chairs.store');
    Route::delete('/projects/{project}/co-chairs/{user}', [\App\Http\Controllers\CoChairDesignationController::class, 'destroyEvent'])->name('projects.co-chairs.destroy');

    // Overall Chair Transfer (FR15)
    Route::post('/projects/{project}/transfers', [\App\Http\Controllers\ProjectLeaderTransferController::class, 'initiate'])->name('projects.transfers.initiate');
    Route::post('/projects/{project}/transfers/{transfer}/cancel', [\App\Http\Controllers\ProjectLeaderTransferController::class, 'cancel'])->name('projects.transfers.cancel');
    Route::post('/projects/{project}/transfers/{transfer}/accept', [\App\Http\Controllers\ProjectLeaderTransferController::class, 'accept'])->name('projects.transfers.accept');
    Route::post('/projects/{project}/transfers/{transfer}/decline', [\App\Http\Controllers\ProjectLeaderTransferController::class, 'decline'])->name('projects.transfers.decline');

    // Committees
    Route::post('/projects/{project}/committees', [CommitteeController::class, 'store'])->name('projects.committees.store');
    Route::get('/projects/{project}/committees/{committee}', [CommitteeController::class, 'show'])->name('projects.committees.show');
    Route::match(['put', 'patch'], '/projects/{project}/committees/{committee}', [CommitteeController::class, 'update'])->name('projects.committees.update');
    Route::post('/projects/{project}/committees/{committee}/staff', [CommitteeController::class, 'assignStaff'])->name('projects.committees.staff.store');
    Route::delete('/projects/{project}/committees/{committee}', [CommitteeController::class, 'destroy'])->name('projects.committees.destroy');

    // Member CV Profile & Skill Alias Route
    Route::get('/eligibility-profile', [\App\Http\Controllers\UserSkillProfileController::class, 'showProfile'])->name('eligibility-profile.index');

    // Committee Members
    Route::post('/projects/{project}/committees/{committee}/members', [CommitteeController::class, 'assignMember'])->name('projects.committees.members.store');
    Route::delete('/projects/{project}/committees/{committee}/members/{user}', [CommitteeController::class, 'removeMember'])->name('projects.committees.members.destroy');
    Route::post('/projects/{project}/committees/{committee}/co-chairs', [\App\Http\Controllers\CoChairDesignationController::class, 'storeCommittee'])->name('projects.committees.co-chairs.store');
    Route::delete('/projects/{project}/committees/{committee}/co-chairs/{user}', [\App\Http\Controllers\CoChairDesignationController::class, 'destroyCommittee'])->name('projects.committees.co-chairs.destroy');
    Route::post('/projects/{project}/committees/{committee}/recommend-members', [CommitteeController::class, 'recommendMembers'])->name('projects.committees.members.recommend');
    Route::post('/projects/{project}/committees/{committee}/remind-incomplete', [\App\Http\Controllers\TaskController::class, 'remindCommitteeIncomplete'])->name('projects.committees.tasks.remind-incomplete');
    Route::post('/users/{user}/resume', [\App\Http\Controllers\MemberResumeController::class, 'upload'])->name('users.resume.upload');
    Route::get('/users/{user}/resume', [\App\Http\Controllers\MemberResumeController::class, 'show'])->name('users.resume.show');

    // Activities
    Route::post('/projects/{project}/committees/{committee}/activities', [\App\Http\Controllers\ActivityController::class, 'store'])->name('projects.committees.activities.store');
    Route::get('/projects/{project}/committees/{committee}/activities/{activity}', [\App\Http\Controllers\ActivityController::class, 'show'])->name('projects.committees.activities.show');
    Route::match(['put', 'patch'], '/projects/{project}/committees/{committee}/activities/{activity}', [\App\Http\Controllers\ActivityController::class, 'update'])->name('projects.committees.activities.update');
    Route::delete('/projects/{project}/committees/{committee}/activities/{activity}', [\App\Http\Controllers\ActivityController::class, 'destroy'])->name('projects.committees.activities.destroy');
    Route::post('/projects/{project}/committees/{committee}/activities/{activity}/submit', [\App\Http\Controllers\ActivityController::class, 'submit'])->name('projects.committees.activities.submit');
    Route::post('/projects/{project}/committees/{committee}/activities/{activity}/review', [\App\Http\Controllers\ActivityController::class, 'review'])->name('projects.committees.activities.review');
    Route::post('/projects/{project}/committees/{committee}/activities/{activity}/complete', [\App\Http\Controllers\ActivityController::class, 'markCompleted'])->name('projects.committees.activities.complete');
    Route::post('/projects/{project}/committees/{committee}/activities/{activity}/return', [\App\Http\Controllers\ActivityController::class, 'returnForRevision'])->name('projects.committees.activities.return');
    Route::post('/projects/{project}/committees/{committee}/activities/{activity}/remind', [\App\Http\Controllers\ActivityController::class, 'sendReminder'])->name('projects.committees.activities.remind');

    // Tasks
    Route::post('/projects/{project}/tasks', [\App\Http\Controllers\TaskController::class, 'storeProjectTask'])->name('projects.tasks.store');
    Route::post('/projects/{project}/tasks/recommend-assignees', [\App\Http\Controllers\TaskController::class, 'recommendAssignees'])->name('projects.tasks.recommend-assignees');
    Route::post('/projects/{project}/committees/{committee}/activities/{activity}/tasks', [\App\Http\Controllers\TaskController::class, 'store'])->name('projects.committees.activities.tasks.store');
    Route::match(['put', 'patch'], '/projects/{project}/committees/{committee}/activities/{activity}/tasks/{task}', [\App\Http\Controllers\TaskController::class, 'update'])->name('projects.committees.activities.tasks.update');
    Route::delete('/projects/{project}/committees/{committee}/activities/{activity}/tasks/{task}', [\App\Http\Controllers\TaskController::class, 'destroy'])->name('projects.committees.activities.tasks.destroy');
    Route::post('/projects/{project}/committees/{committee}/activities/{activity}/tasks/{task}/submit', [\App\Http\Controllers\TaskController::class, 'submit'])->name('projects.committees.activities.tasks.submit');
    Route::post('/projects/{project}/committees/{committee}/activities/{activity}/tasks/{task}/withdraw-review', [\App\Http\Controllers\TaskController::class, 'withdrawReview'])->name('projects.committees.activities.tasks.withdraw-review');
    Route::post('/projects/{project}/committees/{committee}/activities/{activity}/tasks/{task}/approve', [\App\Http\Controllers\TaskController::class, 'approve'])->name('projects.committees.activities.tasks.approve');
    Route::post('/projects/{project}/committees/{committee}/activities/{activity}/tasks/{task}/complete', [\App\Http\Controllers\TaskController::class, 'approve'])->name('projects.committees.activities.tasks.complete');
    Route::post('/projects/{project}/committees/{committee}/activities/{activity}/tasks/{task}/return', [\App\Http\Controllers\TaskController::class, 'returnForRevision'])->name('projects.committees.activities.tasks.return');
    Route::post('/projects/{project}/committees/{committee}/activities/{activity}/tasks/{task}/resubmit', [\App\Http\Controllers\TaskController::class, 'resubmit'])->name('projects.committees.activities.tasks.resubmit');
    Route::post('/projects/{project}/committees/{committee}/activities/{activity}/tasks/{task}/remind', [\App\Http\Controllers\TaskController::class, 'remind'])->name('projects.committees.activities.tasks.remind');

    // Checklist Items
    Route::post('/projects/{project}/committees/{committee}/activities/{activity}/tasks/{task}/checklist', [ChecklistItemController::class, 'store'])->name('projects.committees.activities.tasks.checklist.store');
    Route::match(['put', 'patch'], '/projects/{project}/committees/{committee}/activities/{activity}/tasks/{task}/checklist/{checklist_item}', [ChecklistItemController::class, 'update'])->name('projects.committees.activities.tasks.checklist.update');
    Route::delete('/projects/{project}/committees/{committee}/activities/{activity}/tasks/{task}/checklist/{checklist_item}', [ChecklistItemController::class, 'destroy'])->name('projects.committees.activities.tasks.checklist.destroy');

    // Task Evidence / MOV
    Route::post('/projects/{project}/committees/{committee}/activities/{activity}/tasks/{task}/evidence', [\App\Http\Controllers\TaskEvidenceController::class, 'store'])->name('projects.committees.activities.tasks.evidence.store');
    Route::get('/projects/{project}/committees/{committee}/activities/{activity}/tasks/{task}/evidence/{evidence}/download', [\App\Http\Controllers\TaskEvidenceController::class, 'download'])->name('projects.committees.activities.tasks.evidence.download');
    Route::patch('/projects/{project}/committees/{committee}/activities/{activity}/tasks/{task}/evidence/{evidence}/share', [\App\Http\Controllers\TaskEvidenceController::class, 'toggleShare'])->name('projects.committees.activities.tasks.evidence.share');
    Route::delete('/projects/{project}/committees/{committee}/activities/{activity}/tasks/{task}/evidence/{evidence}', [\App\Http\Controllers\TaskEvidenceController::class, 'destroy'])->name('projects.committees.activities.tasks.evidence.destroy');

    // Administration Routes (Admin Only)
    Route::middleware('admin')->prefix('admin')->name('admin.')->group(function () {
        Route::get('/dashboard', [\App\Http\Controllers\Admin\AdminDashboardController::class, 'index'])->name('dashboard');
        Route::get('/', fn () => redirect()->route('admin.dashboard'));
        Route::post('/users/{user}/verify', [\App\Http\Controllers\Admin\AdminDashboardController::class, 'verifyUser'])->name('users.verify');
        Route::post('/users/{user}/deny', [\App\Http\Controllers\Admin\AdminDashboardController::class, 'denyUser'])->name('users.deny');
        Route::post('/users/{user}/role', [\App\Http\Controllers\Admin\AdminDashboardController::class, 'updateRole'])->name('users.role');
        Route::post('/users/{user}/toggle-admin', [\App\Http\Controllers\Admin\AdminDashboardController::class, 'toggleAdmin'])->name('users.toggle-admin');
        Route::delete('/users/{user}', [\App\Http\Controllers\Admin\AdminDashboardController::class, 'destroy'])->name('users.destroy');
        Route::post('/projects/{project}/toggle-archive', [\App\Http\Controllers\Admin\AdminDashboardController::class, 'toggleProjectArchive'])->name('projects.toggle-archive');
        Route::post('/settings', [\App\Http\Controllers\Admin\AdminDashboardController::class, 'updateSettings'])->name('settings.update');
    });
});

// Logout
Route::match(['get', 'post'], '/logout', function (Request $request) {
    if ($user = Auth::user()) {
        Cache::forget("user_online_{$user->id}");
    }
    Auth::logout();

    $request->session()->invalidate();
    $request->session()->regenerateToken();

    return redirect('/login');
})->name('logout');

// Development-Only Preview Shortcut
Route::get('/dev/login', function (Request $request) {
    if (! App::environment('local')) {
        abort(404);
    }

    $user = User::firstOrCreate(
        ['email' => 'dev@carsu.edu.ph'],
        [
            'name' => 'ITASK Development User',
            'password' => Hash::make('dev_password_2026'),
            'email_verified_at' => now(),
        ]
    );

    if (! $user->email_verified_at) {
        $user->forceFill([
            'email_verified_at' => now(),
        ])->save();
    }

    Auth::login($user);
    $request->session()->regenerate();

    return redirect()->route('dashboard');
})->name('dev.login');

// Development-Only UI Showcase
Route::get('/dev/showcase', function () {
    return Inertia::render('Welcome');
})->name('dev.showcase');
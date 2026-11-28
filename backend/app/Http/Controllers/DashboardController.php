<?php

namespace App\Http\Controllers;

use App\Services\Dashboard\DashboardService;
use App\Services\SharedPropsService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __construct(
        protected DashboardService $dashboardService,
        protected SharedPropsService $sharedPropsService
    ) {}

    /**
     * Display the role-scoped user dashboard.
     */
    public function index(Request $request): Response
    {
        $user = $request->user();
        $data = $this->dashboardService->getDashboardData($user);

        return Inertia::render('Welcome', [
            ...$data,
            'recentNotifications' => $this->sharedPropsService->recentNotifications($user),
            'unreadNotificationsCount' => $this->sharedPropsService->unreadNotificationCount($user),
        ]);
    }
}

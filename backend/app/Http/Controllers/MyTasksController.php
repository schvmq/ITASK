<?php

namespace App\Http\Controllers;

use App\Services\Tasks\MyTasksService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class MyTasksController extends Controller
{
    public function __construct(
        protected MyTasksService $myTasksService
    ) {}

    /**
     * Display a role-scoped "My Tasks" view for the authenticated user.
     *
     * - Project Member: tasks assigned to them
     * - Project Staff:  tasks in their assigned committee + activities under review
     * - Project Leader: tasks across projects they lead
     */
    public function index(Request $request): Response
    {
        return Inertia::render(
            'MyTasks/Index',
            $this->myTasksService->getDashboardData($request->user())
        );
    }
}

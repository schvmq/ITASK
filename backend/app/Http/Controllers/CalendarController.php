<?php

namespace App\Http\Controllers;

use App\Services\Calendar\CalendarEventService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CalendarController extends Controller
{
    public function __construct(
        protected CalendarEventService $calendarEventService
    ) {}

    /**
     * Display a calendar view of existing ITASK project/activity/task deadlines.
     *
     * Respects project/committee authorization — users only see dates
     * for projects/activities/tasks they are authorized to access.
     */
    public function index(Request $request): Response
    {
        return Inertia::render('Calendar/Index', [
            'events' => $this->calendarEventService->getDeadlineEventsForUser($request->user()),
        ]);
    }
}

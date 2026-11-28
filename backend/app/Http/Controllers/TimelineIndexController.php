<?php

namespace App\Http\Controllers;

use App\Services\ProjectTimelineService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class TimelineIndexController extends Controller
{
    public function __construct(
        protected ProjectTimelineService $timelineService
    ) {}

    /**
     * Show all projects accessible to the user with their Gantt timelines.
     */
    public function index(Request $request): Response
    {
        return Inertia::render(
            'Timeline/Index',
            $this->timelineService->getGlobalTimelinePayload($request->user())
        );
    }
}

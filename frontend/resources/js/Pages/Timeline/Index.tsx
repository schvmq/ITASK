import React from 'react';
import { Head } from '@inertiajs/react';
import { AppLayout } from '@/Layouts/AppLayout';
import { type ProjectTimelineData } from '@/types';
import {
    UnifiedScheduleView,
    type TimelineProjectSummary,
} from '@/Components/Schedule/UnifiedScheduleView';

interface TimelineIndexProps {
    projects: TimelineProjectSummary[];
    timelines?: ProjectTimelineData[];
}

export default function TimelineIndex({ projects = [], timelines = [] }: TimelineIndexProps) {
    return (
        <AppLayout hidePageHeadingBanner={true} pageKey="schedule">
            <Head title="Schedule — Timeline" />

            <UnifiedScheduleView
                initialMode="timeline"
                initialProjects={projects}
                initialTimelines={timelines}
            />
        </AppLayout>
    );
}

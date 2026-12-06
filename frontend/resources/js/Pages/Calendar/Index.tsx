import React from 'react';
import { Head } from '@inertiajs/react';
import { AppLayout } from '@/Layouts/AppLayout';
import { type WorkspaceCalendarEvent } from '@/Components/WorkspaceCalendarPanel';
import { UnifiedScheduleView } from '@/Components/Schedule/UnifiedScheduleView';

interface CalendarIndexProps {
    events?: WorkspaceCalendarEvent[];
}

export default function CalendarIndex({ events = [] }: CalendarIndexProps) {
    return (
        <AppLayout hidePageHeadingBanner={true} pageKey="schedule">
            <Head title="Schedule — Calendar" />

            <UnifiedScheduleView initialMode="calendar" initialEvents={events} />
        </AppLayout>
    );
}

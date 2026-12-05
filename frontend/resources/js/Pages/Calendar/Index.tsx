import React from 'react';
import { Head } from '@inertiajs/react';
import { AppLayout } from '@/Layouts/AppLayout';
import { WorkspaceCalendarPanel, type WorkspaceCalendarEvent } from '@/Components/WorkspaceCalendarPanel';

interface CalendarIndexProps {
    events?: WorkspaceCalendarEvent[];
}

export default function CalendarIndex({ events = [] }: CalendarIndexProps) {
    return (
        <AppLayout hidePageHeadingBanner={true} pageKey="calendar">
            <Head title="Calendar" />

            <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[color:var(--border)]">
                    <div>
                        <h1 className="text-[26px] font-bold text-[color:var(--text)] tracking-tight">
                            Calendar
                        </h1>
                        <p className="text-[15px] text-[color:var(--muted)] mt-1">
                            Event, deliverable, and task deadlines at a glance.
                        </p>
                    </div>
                </div>

                <WorkspaceCalendarPanel events={events} />
            </div>
        </AppLayout>
    );
}

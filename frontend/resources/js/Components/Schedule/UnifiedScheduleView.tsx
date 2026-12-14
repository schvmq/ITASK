import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarDays, GanttChartSquare } from 'lucide-react';
import { WorkspaceCalendarPanel, type WorkspaceCalendarEvent } from '@/Components/WorkspaceCalendarPanel';
import { GanttTimeline } from '@/Components/GanttTimeline';
import { LoaderGooeyBlobs } from '@/Components/ui/loaders-gooey-blobs';
import { EmptyState } from '@/Components/EmptyState';
import { Card } from '@/Components/Card';
import { FADE_EASE, SPRING_UI } from '@/animations';
import { type ProjectTimelineData } from '@/types';

export interface TimelineProjectSummary {
    id: string;
    title: string;
    description: string;
    status: string;
    role: string;
    start_date: string | null;
    end_date: string | null;
    progress: number;
    total_tasks: number;
    completed_tasks: number;
    committees_count: number;
    timeline_url?: string;
    project_url?: string;
}

interface UnifiedScheduleViewProps {
    initialMode: 'calendar' | 'timeline';
    initialEvents?: WorkspaceCalendarEvent[];
    initialProjects?: TimelineProjectSummary[];
    initialTimelines?: ProjectTimelineData[];
}

export const UnifiedScheduleView: React.FC<UnifiedScheduleViewProps> = ({
    initialMode,
    initialEvents,
    initialProjects,
    initialTimelines,
}) => {
    const [mode, setMode] = useState<'calendar' | 'timeline'>(initialMode);

    // Calendar data state
    const [calendarEvents, setCalendarEvents] = useState<WorkspaceCalendarEvent[]>(
        initialEvents || []
    );
    const [calendarLoaded, setCalendarLoaded] = useState<boolean>(initialEvents !== undefined);
    const [loadingCalendar, setLoadingCalendar] = useState<boolean>(false);

    // Timeline data state
    const [timelineProjects, setTimelineProjects] = useState<TimelineProjectSummary[]>(
        initialProjects || []
    );
    const [timelines, setTimelines] = useState<ProjectTimelineData[]>(initialTimelines || []);
    const [timelineLoaded, setTimelineLoaded] = useState<boolean>(
        initialTimelines !== undefined || initialProjects !== undefined
    );
    const [loadingTimeline, setLoadingTimeline] = useState<boolean>(false);

    // Lazy load secondary mode data when user switches tabs
    useEffect(() => {
        if (mode === 'calendar' && !calendarLoaded && !loadingCalendar) {
            setLoadingCalendar(true);
            axios
                .get('/api/calendar')
                .then((res) => {
                    const list = Array.isArray(res.data?.events) ? res.data.events : [];
                    const normalized: WorkspaceCalendarEvent[] = list.map((ev: any) => {
                        let fallbackUrl = '/projects';
                        if (ev.project?.id && ev.committee?.id && ev.activity?.id) {
                            fallbackUrl = `/projects/${ev.project.id}/committees/${ev.committee.id}/activities/${ev.activity.id}`;
                        } else if (ev.project?.id) {
                            fallbackUrl = `/projects/${ev.project.id}`;
                        }
                        return {
                            ...ev,
                            url: ev.url || fallbackUrl,
                        };
                    });
                    setCalendarEvents(normalized);
                    setCalendarLoaded(true);
                })
                .catch(() => {
                    setCalendarLoaded(true);
                })
                .finally(() => setLoadingCalendar(false));
        }

        if (mode === 'timeline' && !timelineLoaded && !loadingTimeline) {
            setLoadingTimeline(true);
            axios
                .get('/api/timeline')
                .then(async (res) => {
                    const list: TimelineProjectSummary[] = Array.isArray(res.data?.projects)
                        ? res.data.projects
                        : [];
                    setTimelineProjects(list);

                    if (list.length > 0) {
                        const detailed = await Promise.all(
                            list.slice(0, 8).map(async (p) => {
                                try {
                                    const tRes = await axios.get(`/api/projects/${p.id}/timeline`);
                                    const payload = tRes.data?.data ?? tRes.data?.timeline ?? tRes.data;
                                    if (payload && payload.id) {
                                        return payload as ProjectTimelineData;
                                    }
                                    return null;
                                } catch {
                                    return null;
                                }
                            })
                        );
                        const validTimelines = detailed.filter(
                            (item): item is ProjectTimelineData => Boolean(item && item.id)
                        );
                        if (validTimelines.length > 0) {
                            setTimelines(validTimelines);
                        }
                    }
                    setTimelineLoaded(true);
                })
                .catch(() => {
                    setTimelineLoaded(true);
                })
                .finally(() => setLoadingTimeline(false));
        }
    }, [mode, calendarLoaded, loadingCalendar, timelineLoaded, loadingTimeline]);

    const effectiveTimelines: ProjectTimelineData[] = useMemo(() => {
        if (timelines && timelines.length > 0) {
            return timelines;
        }
        if (timelineProjects && timelineProjects.length > 0) {
            return timelineProjects.map((p) => ({
                id: p.id,
                name: p.title,
                title: p.title,
                description: p.description,
                status: p.status,
                start_date: p.start_date,
                start_date_raw: p.start_date,
                end_date: p.end_date,
                end_date_raw: p.end_date,
                duration_days: null,
                progress: p.progress,
                total_committees: p.committees_count,
                total_activities: 0,
                completed_activities: 0,
                total_tasks: p.total_tasks,
                completed_tasks: p.completed_tasks,
                committees: [],
                parent_id: null,
                type: 'project',
            }));
        }
        return [];
    }, [timelines, timelineProjects]);

    return (
        <div className="space-y-5">
            {/* ══ Unified Schedule Header & Segmented Calendar | Timeline Switcher ══ */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="font-heading text-[1.625rem] font-bold text-[color:var(--text)] tracking-tight leading-tight">
                        Schedule
                    </h1>
                    <p className="text-[0.84375rem] text-[color:var(--muted)] mt-1">
                        {mode === 'calendar'
                            ? 'Calendar deadlines and deliverables across your events.'
                            : 'Gantt schedule and milestone timeline across your CCIS events.'}
                    </p>
                </div>

                <div
                    className="glass-subtle !rounded-full inline-flex items-center p-1 shrink-0 self-start sm:self-auto"
                    role="tablist"
                    aria-label="Schedule view switcher"
                >
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'calendar'}
                        onClick={() => setMode('calendar')}
                        className={`relative px-4 min-h-[34px] rounded-full text-[0.8125rem] font-medium transition-colors cursor-pointer ${
                            mode === 'calendar'
                                ? 'text-white dark:text-[#16130F] font-semibold'
                                : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                        }`}
                    >
                        {mode === 'calendar' && (
                            <motion.span
                                layoutId="schedule-mode-pill"
                                transition={SPRING_UI}
                                aria-hidden="true"
                                className="absolute inset-0 rounded-full bg-[#16130F] dark:bg-[#F5F3EF] pointer-events-none"
                            />
                        )}
                        <span className="relative z-10">Calendar</span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'timeline'}
                        onClick={() => setMode('timeline')}
                        className={`relative px-4 min-h-[34px] rounded-full text-[0.8125rem] font-medium transition-colors cursor-pointer ${
                            mode === 'timeline'
                                ? 'text-white dark:text-[#16130F] font-semibold'
                                : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                        }`}
                    >
                        {mode === 'timeline' && (
                            <motion.span
                                layoutId="schedule-mode-pill"
                                transition={SPRING_UI}
                                aria-hidden="true"
                                className="absolute inset-0 rounded-full bg-[#16130F] dark:bg-[#F5F3EF] pointer-events-none"
                            />
                        )}
                        <span className="relative z-10">Timeline</span>
                    </button>
                </div>
            </div>

            {/* ══ Active Content ══ */}
            <AnimatePresence mode="wait">
                {mode === 'calendar' ? (
                    loadingCalendar ? (
                        <motion.div
                            key="calendar-loading"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={FADE_EASE}
                        >
                            <Card className="p-10 flex flex-col items-center justify-center gap-3.5 text-[0.8125rem] text-[color:var(--muted)]">
                                <LoaderGooeyBlobs size={14} color="#FF5A36" />
                                <span className="font-mono text-xs">Loading calendar deadlines...</span>
                            </Card>
                        </motion.div>
                    ) : (
                        <motion.div
                            key="calendar-content"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={FADE_EASE}
                        >
                            <WorkspaceCalendarPanel events={calendarEvents} />
                        </motion.div>
                    )
                ) : loadingTimeline ? (
                    <motion.div
                        key="timeline-loading"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={FADE_EASE}
                    >
                        <Card className="p-10 flex flex-col items-center justify-center gap-3.5 text-[0.8125rem] text-[color:var(--muted)]">
                            <LoaderGooeyBlobs size={14} color="#FF5A36" />
                            <span className="font-mono text-xs">Loading Gantt schedule...</span>
                        </Card>
                    </motion.div>
                ) : effectiveTimelines.length === 0 ? (
                    <motion.div
                        key="timeline-empty"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={FADE_EASE}
                    >
                        <EmptyState
                            icon={<GanttChartSquare className="w-6 h-6" />}
                            title="No timeline data available"
                            description="Events with scheduled start dates and deadlines will appear on the Gantt timeline."
                        />
                    </motion.div>
                ) : (
                    <motion.div
                        key="timeline-content"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={FADE_EASE}
                    >
                        <GanttTimeline timelines={effectiveTimelines} isGlobal={true} />
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

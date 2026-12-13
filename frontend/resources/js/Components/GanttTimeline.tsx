import React, { useState, useMemo } from 'react';
import { Link } from '@inertiajs/react';
import axios from 'axios';
import {
    Bell,
    Check,
    ChevronRight,
    ChevronDown,
    Layers,
    Calendar,
} from 'lucide-react';
import {
    type ProjectTimelineData,
    type CommitteeTimelineItem,
    type ActivityTimelineItem,
    type TaskTimelineItem,
} from '@/types';
import { Button } from '@/Components/Button';
import { Card } from '@/Components/Card';
import { FilterPopover } from '@/Components/FilterPopover';
import {
    matchesMultiProgress,
    PROGRESS_SORT_OPTIONS,
    resolveEffectiveProgressSort,
    sortByProgressOrder,
    type ProgressSortOrder,
} from '@/lib/filters';

export interface GanttTimelineProps {
    timeline?: ProjectTimelineData | null;
    timelines?: ProjectTimelineData[] | null;
    className?: string;
    isGlobal?: boolean;
}

// ─── Timeline Scale Types ─────────────────────────────────────────────────────

export type TimelineScale = 'day' | 'week' | 'month';

interface TimelineColumn {
    id: string;
    label: string;
    subLabel?: string;
    date: Date;
    widthPx: number;
}

// Helper: Calculate ISO week number (1-53)
function getWeekNumber(d: Date): number {
    const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
    return Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

// ─── Status Configurations & Color Legend ─────────────────────────────────────

interface StatusTheme {
    label: string;
    dotColor: string;
    barFill: string;
    textColor: string;
}

const CORE_STATUS_THEMES: Record<string, StatusTheme> = {
    Completed: {
        label: 'Completed',
        dotColor: 'bg-[color:var(--status-success)]',
        barFill: 'bg-[color:var(--status-success)]',
        textColor: 'text-[color:var(--status-success-text)]',
    },
    'Under Review': {
        label: 'Under Review',
        dotColor: 'bg-amber-500',
        barFill: 'bg-amber-500',
        textColor: 'text-amber-600 dark:text-amber-400',
    },
    'In Progress': {
        label: 'In Progress',
        dotColor: 'bg-blue-500',
        barFill: 'bg-blue-500',
        textColor: 'text-blue-600 dark:text-blue-400',
    },
    'To Do': {
        label: 'To Do',
        dotColor: 'bg-[color:var(--muted)]',
        barFill: 'bg-[color:var(--muted)]',
        textColor: 'text-[color:var(--muted)]',
    },
};

const EXTRA_STATUS_THEMES: Record<string, StatusTheme> = {
    Returned: {
        label: 'Returned',
        dotColor: 'bg-[color:var(--status-danger)]',
        barFill: 'bg-[color:var(--status-danger)]',
        textColor: 'text-[color:var(--status-danger-text)]',
    },
    Submitted: {
        label: 'Under Review',
        dotColor: 'bg-amber-500',
        barFill: 'bg-amber-500',
        textColor: 'text-amber-600 dark:text-amber-400',
    },
};

function getStatusTheme(status: string): StatusTheme {
    if (CORE_STATUS_THEMES[status]) return CORE_STATUS_THEMES[status];
    if (EXTRA_STATUS_THEMES[status]) return EXTRA_STATUS_THEMES[status];
    if (status === 'Active') return CORE_STATUS_THEMES['Completed'];
    if (status === 'Planning') return CORE_STATUS_THEMES['To Do'];
    return {
        label: status || 'To Do',
        dotColor: 'bg-[color:var(--muted)]',
        barFill: 'bg-[color:var(--muted)]',
        textColor: 'text-[color:var(--muted)]',
    };
}

function matchesGanttStatus(itemStatus: string | undefined, filters: string[]): boolean {
    if (filters.length === 0) return true;
    const normalized = itemStatus || 'To Do';
    return filters.some((filter) => {
        if (filter === 'Under Review') {
            return normalized === 'Under Review' || normalized === 'Submitted';
        }
        if (filter === 'To Do') {
            return normalized === 'To Do' || normalized === 'Planning';
        }
        if (filter === 'Completed') {
            return normalized === 'Completed' || normalized === 'Active';
        }
        return normalized === filter;
    });
}

// ─── Main Component ──────────────────────────────────────────────────────────

export const GanttTimeline: React.FC<GanttTimelineProps> = ({
    timeline,
    timelines,
    className = '',
    isGlobal = false,
}) => {
    // 1. Determine list of projects to render
    const allProjects = useMemo<ProjectTimelineData[]>(() => {
        if (timelines && timelines.length > 0) {
            return timelines;
        }
        if (timeline) {
            return [timeline];
        }
        return [];
    }, [timeline, timelines]);

    // 2. Filters & View State
    const showEventRow = isGlobal || allProjects.length > 1;
    const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
    const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
    const [selectedProgresses, setSelectedProgresses] = useState<string[]>([]);
    const [progressSortOrder, setProgressSortOrder] = useState<ProgressSortOrder>('all');
    const [scale, setScale] = useState<TimelineScale>('week');
    const [remindingTaskId, setRemindingTaskId] = useState<string | null>(null);
    const [remindedTaskIds, setRemindedTaskIds] = useState<Record<string, boolean>>({});
    const [reminderNotice, setReminderNotice] = useState<string | null>(null);

    const handleSendTaskReminder = async (task: TaskTimelineItem) => {
        if (!task.remind_url || remindingTaskId === task.id) return;
        setRemindingTaskId(task.id);
        setReminderNotice(null);
        try {
            const response = await axios.post(task.remind_url, {}, {
                headers: { Accept: 'application/json' },
            });
            setRemindedTaskIds((prev) => ({ ...prev, [task.id]: true }));
            setReminderNotice(response.data?.message || `Reminder sent for "${task.title}".`);
        } catch (err: any) {
            const msg = err?.response?.data?.message || 'Unable to send reminder right now.';
            setReminderNotice(msg);
        } finally {
            setRemindingTaskId(null);
        }
    };

    // 3. Expand / Collapse State by Hierarchy Level (Committees | Deliverables | Tasks)
    type ExpandDepth = 'events' | 'committees' | 'deliverables' | 'tasks';
    const [activeExpandDepth, setActiveExpandDepth] = useState<ExpandDepth | null>('deliverables');
    const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
        const initial = new Set<string>();
        allProjects.forEach((proj) => {
            initial.add(`project-${proj.id}`);
            (proj.committees || []).forEach((c) => {
                initial.add(`committee-${c.id}`);
            });
        });
        return initial;
    });

    const toggleExpand = (id: string) => {
        setActiveExpandDepth(null);
        setExpandedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    const handleSetExpandDepth = (depth: ExpandDepth) => {
        const next = new Set<string>();
        if (depth !== 'events') {
            allProjects.forEach((proj) => {
                next.add(`project-${proj.id}`);
                if (depth === 'deliverables' || depth === 'tasks') {
                    (proj.committees || []).forEach((c) => {
                        next.add(`committee-${c.id}`);
                        if (depth === 'tasks') {
                            (c.activities || []).forEach((a) => {
                                next.add(`activity-${a.id}`);
                            });
                        }
                    });
                }
            });
        }
        setExpandedIds(next);
        setActiveExpandDepth(depth);
    };

    const expandDepthOptions: { key: ExpandDepth; label: string }[] = showEventRow
        ? [
              { key: 'events', label: 'Events' },
              { key: 'committees', label: 'Committees' },
              { key: 'deliverables', label: 'Deliverables' },
              { key: 'tasks', label: 'Tasks' },
          ]
        : [
              { key: 'committees', label: 'Committees' },
              { key: 'deliverables', label: 'Deliverables' },
              { key: 'tasks', label: 'Tasks' },
          ];

    // 4. Filtered dataset based on status & progress filters (prune non-matching committees/activities)
    const filteredProjects = useMemo(() => {
        const effectiveSortOrder = resolveEffectiveProgressSort(progressSortOrder, selectedProgresses);
        const hasItemFilters = selectedStatuses.length > 0 || selectedProgresses.length > 0 || effectiveSortOrder !== null;
        return allProjects
            .filter((p) => {
                if (selectedProjectIds.length > 0 && !selectedProjectIds.includes(String(p.id))) {
                    return false;
                }
                return true;
            })
            .map((p) => {
                if (!hasItemFilters) return p;

                const filteredCommittees = (p.committees || [])
                    .map((c) => {
                        const activities = c.activities || [];
                        if (activities.length === 0) {
                            // Empty committee only passes when no status filter and progress matches
                            return selectedStatuses.length === 0 && matchesMultiProgress(c.progress, selectedProgresses)
                                ? c
                                : null;
                        }

                        const filteredActivities = activities
                            .map((a) => {
                                if (!matchesMultiProgress(a.progress, selectedProgresses)) {
                                    return null;
                                }
                                if (selectedStatuses.length === 0) {
                                    return a;
                                }
                                const matchingTasks = (a.tasks || []).filter((t) =>
                                    matchesGanttStatus(t.status, selectedStatuses)
                                );
                                if (matchesGanttStatus(a.status, selectedStatuses) || matchingTasks.length > 0) {
                                    return { ...a, tasks: matchingTasks };
                                }
                                return null;
                            })
                            .filter((a): a is ActivityTimelineItem => a !== null);

                        if (filteredActivities.length === 0) {
                            return null;
                        }
                        const sortedActivities = effectiveSortOrder
                            ? sortByProgressOrder(filteredActivities, (a) => a.progress, effectiveSortOrder, (a) => a.title)
                            : filteredActivities;

                        return { ...c, activities: sortedActivities };
                    })
                    .filter((c): c is CommitteeTimelineItem => c !== null);

                const sortedCommittees = effectiveSortOrder
                    ? sortByProgressOrder(filteredCommittees, (c) => c.progress, effectiveSortOrder, (c) => c.name)
                    : filteredCommittees;

                return { ...p, committees: sortedCommittees };
            });
    }, [allProjects, selectedProjectIds, selectedStatuses, selectedProgresses, progressSortOrder]);

    // 5. Timeline Date Range & Column Calculations adapting to Day / Week / Month
    const { gridStart, gridEnd, totalMs, timeColumns, timelineTotalWidthPx } = useMemo(() => {
        let minDate: Date | null = null;
        let maxDate: Date | null = null;

        const considerDate = (dateStr?: string | null) => {
            if (!dateStr) return;
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return;
            if (!minDate || d < minDate) minDate = d;
            if (!maxDate || d > maxDate) maxDate = d;
        };

        allProjects.forEach((proj) => {
            considerDate(proj.start_date_raw);
            considerDate(proj.end_date_raw);
            (proj.committees || []).forEach((c) => {
                considerDate(c.start_date_raw);
                considerDate(c.end_date_raw);
                (c.activities || []).forEach((a) => {
                    considerDate(a.start_date_raw);
                    considerDate(a.due_date_raw);
                    (a.tasks || []).forEach((t) => {
                        considerDate(t.start_date_raw);
                        considerDate(t.due_date_raw);
                    });
                });
            });
        });

        const today = new Date();
        if (!minDate) {
            minDate = new Date(today);
            minDate.setDate(today.getDate() - 14);
        }
        if (!maxDate) {
            maxDate = new Date(today);
            maxDate.setDate(today.getDate() + 45);
        }

        // Add padding buffers before and after
        const start = new Date(minDate);
        start.setHours(0, 0, 0, 0);

        const end = new Date(maxDate);
        end.setHours(23, 59, 59, 999);

        // Adjust boundaries according to scale
        if (scale === 'day') {
            start.setDate(start.getDate() - 3);
            end.setDate(end.getDate() + 7);
        } else if (scale === 'week') {
            // align start to Sunday or Monday
            const day = start.getDay();
            start.setDate(start.getDate() - day - 7);
            const endDay = end.getDay();
            end.setDate(end.getDate() + (6 - endDay) + 14);
        } else {
            // month scale: full month coverage
            start.setDate(1);
            start.setMonth(start.getMonth() - 1);
            end.setMonth(end.getMonth() + 2);
            end.setDate(0);
        }

        const cols: TimelineColumn[] = [];
        const current = new Date(start);

        if (scale === 'day') {
            const colWidth = 48;
            while (current <= end) {
                const dayLetter = current.toLocaleDateString('en-US', { weekday: 'narrow' });
                const dayNum = current.getDate();
                const monthStr = current.toLocaleDateString('en-US', { month: 'short' });

                cols.push({
                    id: `day-${current.toISOString().slice(0, 10)}`,
                    label: `${dayNum}`,
                    subLabel: `${dayLetter} ${monthStr}`,
                    date: new Date(current),
                    widthPx: colWidth,
                });
                current.setDate(current.getDate() + 1);
            }
        } else if (scale === 'week') {
            const colWidth = 90;
            while (current <= end) {
                const weekNum = getWeekNumber(current);
                const monthStr = current.toLocaleDateString('en-US', { month: 'short' });
                const dayNum = current.getDate();

                cols.push({
                    id: `week-${current.toISOString().slice(0, 10)}`,
                    label: `W${weekNum}`,
                    subLabel: `${monthStr} ${dayNum}`,
                    date: new Date(current),
                    widthPx: colWidth,
                });
                current.setDate(current.getDate() + 7);
            }
        } else {
            // month scale
            const colWidth = 130;
            while (current <= end) {
                const monthLabel = current.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });

                cols.push({
                    id: `month-${current.getFullYear()}-${current.getMonth()}`,
                    label: monthLabel,
                    subLabel: `${current.getFullYear()}`,
                    date: new Date(current),
                    widthPx: colWidth,
                });
                current.setMonth(current.getMonth() + 1);
            }
        }

        const totalWidth = cols.reduce((acc, col) => acc + col.widthPx, 0);
        const totalDuration = Math.max(1, end.getTime() - start.getTime());

        return {
            gridStart: start,
            gridEnd: end,
            totalMs: totalDuration,
            timeColumns: cols,
            timelineTotalWidthPx: totalWidth,
        };
    }, [allProjects, scale]);

    // 6. Today indicator position percentage
    const todayPct = useMemo(() => {
        const today = new Date();
        today.setHours(12, 0, 0, 0);
        const todayMs = today.getTime();
        if (todayMs < gridStart.getTime() || todayMs > gridEnd.getTime()) return null;
        return ((todayMs - gridStart.getTime()) / totalMs) * 100;
    }, [gridStart, gridEnd, totalMs]);

    // 7. Calculate Gantt Bar Style (accurate across Day / Week / Month)
    const calculateBarStyle = (startRaw?: string | null, endRaw?: string | null, isMilestone = false) => {
        if (!startRaw && !endRaw) return null;

        const parse = (d?: string | null) => (d ? new Date(d).getTime() : null);
        const s = parse(startRaw) || parse(endRaw);
        const e = parse(endRaw) || parse(startRaw);

        if (!s || !e) return null;

        // If completely outside the visible timeline range
        if (e < gridStart.getTime() || s > gridEnd.getTime()) {
            return null;
        }

        const clampedStart = Math.max(gridStart.getTime(), s);
        const clampedEnd = Math.min(gridEnd.getTime(), e);

        const leftPct = ((clampedStart - gridStart.getTime()) / totalMs) * 100;
        const dayMs = 86400000;
        const effectiveSpanMs = isMilestone ? dayMs : Math.max(dayMs, clampedEnd - clampedStart + dayMs);
        const widthPct = (effectiveSpanMs / totalMs) * 100;

        return {
            left: `${Math.max(0, leftPct)}%`,
            width: `${Math.min(100 - leftPct, Math.max(1.0, widthPct))}%`,
        };
    };

    if (allProjects.length === 0) {
        return (
            <Card className="p-12 text-center border-dashed">
                <Layers className="w-10 h-10 text-[color:var(--muted)] mx-auto mb-3" />
                <h3 className="text-base font-bold text-[color:var(--text)]">No Timeline Data Scheduled</h3>
                <p className="text-sm text-[color:var(--muted)] mt-1 max-w-sm mx-auto leading-relaxed">
                    There are no scheduled events, committees, or deliverables configured yet.
                </p>
                {isGlobal && (
                    <div className="mt-4">
                        <Link href="/projects">
                            <Button variant="secondary" size="sm">
                                Go to Events
                            </Button>
                        </Link>
                    </div>
                )}
            </Card>
        );
    }

    return (
        <div className={className}>
            {/* ── Unified Gantt Chart Container (Toolbar + Legend + Timeline Grid in 1 card) ── */}
            <div className="itask-card">
                {/* Compact Single-Strip Controls & Inline Legend */}
                <div className="px-4 py-2.5 bg-[color:var(--card)] rounded-t-[12px] border-b border-[color:var(--border)] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <FilterPopover
                            label="Filter"
                            onReset={() => {
                                setSelectedProjectIds([]);
                                setSelectedStatuses([]);
                                setSelectedProgresses([]);
                                setProgressSortOrder('all');
                            }}
                            groups={[
                                ...(isGlobal || allProjects.length > 1
                                    ? [
                                          {
                                              key: 'event',
                                              label: 'Event',
                                              values: selectedProjectIds,
                                              onMultiChange: setSelectedProjectIds,
                                              searchable: true,
                                              options: [
                                                  { value: 'all', label: 'All Events' },
                                                  ...allProjects.map((p) => ({
                                                      value: String(p.id),
                                                      label: p.title || p.name || 'Untitled Event',
                                                  })),
                                              ],
                                          },
                                      ]
                                    : []),
                                {
                                    key: 'status',
                                    label: 'Status',
                                    values: selectedStatuses,
                                    onMultiChange: setSelectedStatuses,
                                    options: [
                                        { value: 'all', label: 'All Status' },
                                        ...Object.entries(CORE_STATUS_THEMES).map(([statusKey, theme]) => ({
                                            value: statusKey,
                                            label: theme.label,
                                            dotClassName: theme.dotColor,
                                        })),
                                    ],
                                },
                                {
                                    key: 'progress',
                                    label: 'Progress',
                                    values: selectedProgresses,
                                    onMultiChange: setSelectedProgresses,
                                    options: [
                                        { value: 'all', label: 'All Progress' },
                                        { value: '0', label: '0% (Not Started)' },
                                        { value: '25', label: '25%+ Progress' },
                                        { value: '50', label: '50%+ Progress' },
                                        { value: '75', label: '75%+ Progress' },
                                        { value: '100', label: '100% (Completed)' },
                                    ],
                                },
                                {
                                    key: 'progress-sort',
                                    label: 'Sort Progress',
                                    multiple: false,
                                    value: progressSortOrder,
                                    onChange: (val) => setProgressSortOrder((val as ProgressSortOrder) || 'all'),
                                    options: PROGRESS_SORT_OPTIONS,
                                },
                            ]}
                        />

                        {/* Scale Selector: Day | Week | Month */}
                        <div className="inline-flex items-center rounded-[8px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] p-0.5 shrink-0">
                            {(['day', 'week', 'month'] as TimelineScale[]).map((s) => (
                                <button
                                    key={s}
                                    type="button"
                                    onClick={() => setScale(s)}
                                    className={`px-2.5 py-1 rounded-[6px] text-xs font-semibold capitalize transition-colors cursor-pointer whitespace-nowrap ${
                                        scale === s
                                            ? 'bg-[color:var(--primary)] text-white'
                                            : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                    }`}
                                >
                                    {s}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Inline Compact Legend & Hierarchy Depth Toggle (Committees | Deliverables | Tasks) */}
                    <div className="flex items-center gap-3 flex-wrap">
                        {reminderNotice && (
                            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 px-2.5 py-1 rounded-full">
                                {reminderNotice}
                            </span>
                        )}
                        <div className="hidden xl:flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                            {Object.entries(CORE_STATUS_THEMES).map(([statusKey, theme]) => (
                                <span key={statusKey} className="inline-flex items-center gap-1.5">
                                    <span className={`w-2 h-2 rounded-full ${theme.dotColor} shrink-0`} />
                                    <span>{theme.label}</span>
                                </span>
                            ))}
                        </div>

                        <div
                            role="group"
                            aria-label="Expand or collapse timeline level"
                            className="inline-flex items-center rounded-[8px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] p-0.5 shrink-0"
                        >
                            {expandDepthOptions.map((opt) => (
                                <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => handleSetExpandDepth(opt.key)}
                                    className={`px-2.5 py-1 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                        activeExpandDepth === opt.key
                                            ? 'bg-[color:var(--primary)] text-white'
                                            : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Compact Legend strip on smaller screens */}
                <div className="xl:hidden px-4 py-2 bg-[color:var(--soft-surface)]/40 border-b border-[color:var(--border)] flex items-center gap-x-4 gap-y-1.5 flex-wrap text-xs text-slate-500 dark:text-slate-400">
                    {Object.entries(CORE_STATUS_THEMES).map(([statusKey, theme]) => (
                        <span key={statusKey} className="inline-flex items-center gap-1.5">
                            <span className={`w-2 h-2 rounded-full ${theme.dotColor} shrink-0`} />
                            <span>{theme.label}</span>
                        </span>
                    ))}
                </div>
                <div className="overflow-x-auto relative rounded-b-[12px]">
                    <div className="flex w-max min-w-full divide-x divide-[color:var(--border)]">
                        {/* ── LEFT COLUMN: Projects & Hierarchy ── */}
                        <div className="w-[310px] sm:w-[390px] shrink-0 sticky left-0 z-10 bg-[color:var(--card)] border-r border-[color:var(--border)] flex flex-col">
                            {/* Column Header */}
                            <div className="h-[50px] px-3.5 bg-[color:var(--soft-surface)] border-b border-[color:var(--border)] flex items-center justify-between text-xs font-bold text-[color:var(--muted)] uppercase tracking-wider">
                                <span>{showEventRow ? 'Events & Workflows' : 'Committees & Workflows'}</span>
                            </div>

                            {/* Left Rows */}
                            <div className="divide-y divide-[color:var(--border)] flex-1">
                                {filteredProjects.length === 0 ? (
                                    <div className="p-6 text-center text-[0.8125rem] text-[color:var(--muted)]">
                                        No items match
                                    </div>
                                ) : (
                                    filteredProjects.map((project) => {
                                        const isProjectExpanded = showEventRow ? expandedIds.has(`project-${project.id}`) : true;
                                        const hasCommittees = (project.committees || []).length > 0;

                                        return (
                                            <React.Fragment key={`left-proj-${project.id}`}>
                                                {/* Project Left Row (hidden in single-event workspace since event header already names it) */}
                                                {showEventRow && (
                                                    <div className="h-[48px] px-3 bg-[color:var(--soft-surface)] text-[color:var(--text)] flex items-center justify-between gap-1.5 border-l-4 border-l-[color:var(--primary)]">
                                                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                                            {hasCommittees ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => toggleExpand(`project-${project.id}`)}
                                                                    className="w-5 h-5 rounded-[4px] hover:bg-[color:var(--border)] flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors shrink-0 cursor-pointer"
                                                                    aria-label={isProjectExpanded ? 'Collapse' : 'Expand'}
                                                                >
                                                                    {isProjectExpanded ? (
                                                                        <ChevronDown className="w-3.5 h-3.5 stroke-[2]" />
                                                                    ) : (
                                                                        <ChevronRight className="w-3.5 h-3.5 stroke-[2]" />
                                                                    )}
                                                                </button>
                                                            ) : (
                                                                <span className="w-5 shrink-0" />
                                                            )}
                                                            <Link
                                                                href={`/projects/${project.id}`}
                                                                className="font-bold text-sm text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors truncate"
                                                                title={project.title || project.name}
                                                            >
                                                                {project.title || project.name}
                                                            </Link>
                                                        </div>
                                                    </div>
                                                )}

                                                {/* Committee Left Rows */}
                                                {isProjectExpanded && (
                                                    hasCommittees ? (
                                                        project.committees.map((committee) => {
                                                            const isCommExpanded = expandedIds.has(`committee-${committee.id}`);
                                                            const hasActivities = (committee.activities || []).length > 0;

                                                            return (
                                                                <React.Fragment key={`left-comm-${committee.id}`}>
                                                                    <div className={`h-[48px] ${showEventRow ? 'pl-6' : 'pl-3'} pr-3 bg-[color:var(--card)] hover:bg-[color:var(--soft-surface)] flex items-center justify-between gap-1.5 transition-colors`}>
                                                                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                                                            {hasActivities ? (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => toggleExpand(`committee-${committee.id}`)}
                                                                                    className="w-4.5 h-4.5 rounded-[4px] hover:bg-[color:var(--border)] flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors shrink-0 cursor-pointer"
                                                                                    aria-label={isCommExpanded ? 'Collapse' : 'Expand'}
                                                                                >
                                                                                    {isCommExpanded ? (
                                                                                        <ChevronDown className="w-3.5 h-3.5 stroke-[2]" />
                                                                                    ) : (
                                                                                        <ChevronRight className="w-3.5 h-3.5 stroke-[2]" />
                                                                                    )}
                                                                                </button>
                                                                            ) : (
                                                                                <span className="w-4.5 shrink-0" />
                                                                            )}
                                                                            <div className="min-w-0 flex-1">
                                                                                <Link
                                                                                    href={`/projects/${project.id}/committees/${committee.id}`}
                                                                                    className="text-sm font-semibold text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors truncate block"
                                                                                    title={committee.name}
                                                                                >
                                                                                    {committee.name}
                                                                                </Link>
                                                                                <div className="text-xs text-[color:var(--muted)] truncate">
                                                                                    {committee.activities?.length || 0} {committee.activities?.length === 1 ? 'deliverable' : 'deliverables'}
                                                                                </div>
                                                                            </div>
                                                                        </div>
                                                                    </div>

                                                                    {/* Activity Left Rows */}
                                                                    {isCommExpanded && (
                                                                        hasActivities ? (
                                                                            committee.activities.map((activity) => {
                                                                                const isActExpanded = expandedIds.has(`activity-${activity.id}`);
                                                                                const hasTasks = (activity.tasks || []).length > 0;

                                                                                return (
                                                                                    <React.Fragment key={`left-act-${activity.id}`}>
                                                                                        <div className={`h-[44px] ${showEventRow ? 'pl-11' : 'pl-8'} pr-3 bg-[color:var(--card-surface)] hover:bg-[color:var(--soft-surface)] flex items-center justify-between gap-1.5 transition-colors`}>
                                                                                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                                                                                {hasTasks ? (
                                                                                                    <button
                                                                                                        type="button"
                                                                                                        onClick={() => toggleExpand(`activity-${activity.id}`)}
                                                                                                        className="w-4 h-4 rounded-[4px] hover:bg-[color:var(--border)] flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors shrink-0 cursor-pointer"
                                                                                                        aria-label={isActExpanded ? 'Collapse' : 'Expand'}
                                                                                                    >
                                                                                                        {isActExpanded ? (
                                                                                                            <ChevronDown className="w-3 h-3 stroke-[2]" />
                                                                                                        ) : (
                                                                                                            <ChevronRight className="w-3 h-3 stroke-[2]" />
                                                                                                        )}
                                                                                                    </button>
                                                                                                ) : (
                                                                                                    <span className="w-4 shrink-0" />
                                                                                                )}
                                                                                                <div className="min-w-0 flex-1">
                                                                                                    <Link
                                                                                                        href={`/projects/${project.id}/committees/${committee.id}/activities/${activity.id}`}
                                                                                                        className="text-[0.8125rem] font-medium text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors truncate block"
                                                                                                        title={activity.title || activity.name}
                                                                                                    >
                                                                                                        {activity.title || activity.name}
                                                                                                    </Link>
                                                                                                    <div className="text-[0.71875rem] text-[color:var(--muted)] truncate">
                                                                                                        {activity.tasks?.length || 0} {activity.tasks?.length === 1 ? 'task' : 'tasks'}
                                                                                                    </div>
                                                                                                </div>
                                                                                            </div>
                                                                                        </div>

                                                                                        {/* Task Left Rows */}
                                                                                        {isActExpanded &&
                                                                                            activity.tasks.map((task) => {
                                                                                                const taskTheme = getStatusTheme(task.status);
                                                                                                const isReminded = Boolean(remindedTaskIds[task.id]);
                                                                                                const isReminding = remindingTaskId === task.id;
                                                                                                const startSummary = task.started_at_date
                                                                                                    ? `Started ${task.started_at_date}`
                                                                                                    : 'Not started';
                                                                                                const subMeta = task.assignee_name
                                                                                                    ? `${startSummary} · ${task.assignee_name}`
                                                                                                    : startSummary;

                                                                                                return (
                                                                                                    <div
                                                                                                        key={`left-task-${task.id}`}
                                                                                                        className={`h-[44px] ${showEventRow ? 'pl-16' : 'pl-13'} pr-3 bg-[color:var(--card)] hover:bg-[color:var(--soft-surface)] flex items-center justify-between gap-2 transition-colors`}
                                                                                                    >
                                                                                                        <div className="flex items-center gap-2 min-w-0 flex-1">
                                                                                                            <span
                                                                                                                className={`w-2 h-2 rounded-full ${taskTheme.dotColor} shrink-0`}
                                                                                                                title={`Status: ${task.status}`}
                                                                                                            />
                                                                                                            <div className="min-w-0 flex-1">
                                                                                                                <Link
                                                                                                                    href={`/projects/${project.id}/committees/${committee.id}/activities/${activity.id}`}
                                                                                                                    className="text-[0.8125rem] font-medium text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors truncate block"
                                                                                                                    title={task.title}
                                                                                                                >
                                                                                                                    {task.title}
                                                                                                                </Link>
                                                                                                                <div className="text-[0.6875rem] text-[color:var(--muted)] truncate" title={subMeta}>
                                                                                                                    {subMeta}
                                                                                                                </div>
                                                                                                            </div>
                                                                                                        </div>

                                                                                                        {task.can_remind && task.status !== 'Completed' && (
                                                                                                            <button
                                                                                                                type="button"
                                                                                                                disabled={isReminding}
                                                                                                                onClick={() => handleSendTaskReminder(task)}
                                                                                                                title={isReminded ? 'Reminder sent' : 'Send reminder to assigned member'}
                                                                                                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[0.6875rem] font-semibold border transition-colors shrink-0 cursor-pointer ${
                                                                                                                    isReminded
                                                                                                                        ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/50'
                                                                                                                        : 'bg-[color:var(--soft-surface)] text-[color:var(--text)] border-[color:var(--border)] hover:border-[color:var(--primary)] hover:text-[color:var(--primary)]'
                                                                                                                }`}
                                                                                                            >
                                                                                                                {isReminded ? (
                                                                                                                    <Check className="w-3 h-3" />
                                                                                                                ) : (
                                                                                                                    <Bell className="w-3 h-3" />
                                                                                                                )}
                                                                                                                <span>{isReminding ? 'Sending...' : isReminded ? 'Sent' : 'Remind'}</span>
                                                                                                            </button>
                                                                                                        )}
                                                                                                    </div>
                                                                                                );
                                                                                            })}
                                                                                    </React.Fragment>
                                                                                );
                                                                            })
                                                                        ) : (
                                                                            <div className={`h-[40px] ${showEventRow ? 'pl-11' : 'pl-8'} pr-3 flex items-center text-xs text-[color:var(--muted)] italic`}>
                                                                                No deliverables
                                                                            </div>
                                                                        )
                                                                    )}
                                                                </React.Fragment>
                                                            );
                                                        })
                                                    ) : (
                                                        <div className={`h-[40px] ${showEventRow ? 'pl-6' : 'pl-3'} pr-3 flex items-center text-xs text-[color:var(--muted)] italic`}>
                                                            No committees
                                                        </div>
                                                    )
                                                )}
                                            </React.Fragment>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        {/* ── RIGHT COLUMN: Broad Timeline Area (Main Visual Focus) ── */}
                        <div
                            className="flex-1 relative flex flex-col"
                            style={{
                                width: `${timelineTotalWidthPx}px`,
                                minWidth: `${timelineTotalWidthPx}px`,
                            }}
                        >
                            {/* Calendar Scale Header */}
                            <div className="h-[50px] bg-[color:var(--soft-surface)] border-b border-[color:var(--border)] flex relative select-none">
                                {timeColumns.map((col) => (
                                    <div
                                        key={col.id}
                                        className="border-r border-[color:var(--border)] px-1 py-1 flex flex-col items-center justify-center shrink-0"
                                        style={{ width: `${col.widthPx}px` }}
                                    >
                                        <span className="text-xs font-bold text-[color:var(--text)] truncate">
                                            {col.label}
                                        </span>
                                        {col.subLabel && (
                                            <span className="text-[0.6875rem] font-medium text-[color:var(--muted)] truncate">
                                                {col.subLabel}
                                            </span>
                                        )}
                                    </div>
                                ))}

                                {/* Today Marker Tag & Vertical Guide Line in Header */}
                                {todayPct !== null && (
                                    <div
                                        className="absolute top-0 bottom-0 pointer-events-none z-20"
                                        style={{ left: `${todayPct}%` }}
                                    >
                                        <div className="absolute top-1 -translate-x-1/2 flex flex-col items-center">
                                            <span className="text-[0.6875rem] font-bold text-white bg-[color:var(--primary)] border border-[color:var(--primary)] px-1.5 py-0.2 rounded-full">
                                                Today
                                            </span>
                                        </div>
                                        <div className="h-full border-r-2 border-[color:var(--primary)] border-dashed" />
                                    </div>
                                )}
                            </div>

                            {/* Timeline Rows with Background Grid Lines & Gantt Bars */}
                            <div className="divide-y divide-[color:var(--border)] flex-1 relative">
                                {filteredProjects.length === 0 ? (
                                    <div className="p-6 text-center text-[0.8125rem] text-[color:var(--muted)]">
                                        No timeline items
                                    </div>
                                ) : (
                                    filteredProjects.map((project) => {
                                        const isProjectExpanded = showEventRow ? expandedIds.has(`project-${project.id}`) : true;
                                        const projectBarStyle = calculateBarStyle(project.start_date_raw, project.end_date_raw);
                                        const hasCommittees = (project.committees || []).length > 0;

                                        return (
                                            <React.Fragment key={`right-proj-${project.id}`}>
                                                {/* ── PROJECT BAR ROW (hidden in single-event workspace) ── */}
                                                {showEventRow && (
                                                    <div className="h-[48px] bg-[color:var(--soft-surface)] relative flex items-center">
                                                        {/* Background grid lines */}
                                                        <div className="absolute inset-0 flex pointer-events-none">
                                                            {timeColumns.map((col) => (
                                                                <div
                                                                    key={`grid-proj-${col.id}`}
                                                                    className="border-r border-[color:var(--border)]/50 h-full shrink-0"
                                                                    style={{ width: `${col.widthPx}px` }}
                                                                />
                                                            ))}
                                                        </div>

                                                        {/* Today vertical line */}
                                                        {todayPct !== null && (
                                                            <div
                                                                className="absolute top-0 bottom-0 pointer-events-none z-10 border-r-2 border-[color:var(--primary)]/60 border-dashed"
                                                                style={{ left: `${todayPct}%` }}
                                                            />
                                                        )}

                                                        {/* Project Parent Bar */}
                                                        {projectBarStyle ? (
                                                            <div
                                                                className="absolute h-6 rounded-[6px] bg-[color:var(--primary)] text-white border border-[color:var(--primary)] flex items-center px-2 transition-all pointer-events-auto shadow-none"
                                                                style={projectBarStyle}
                                                                title={`${project.title || project.name}: ${project.start_date || ''} → ${project.end_date || ''}`}
                                                            >
                                                                <span className="text-xs font-bold truncate text-white">
                                                                    {project.title || project.name}
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <span className="text-xs text-[color:var(--muted)] italic pl-3 select-none">
                                                                No dates scheduled
                                                            </span>
                                                        )}
                                                    </div>
                                                )}

                                                {/* ── COMMITTEES BAR ROWS ── */}
                                                {isProjectExpanded && (
                                                    hasCommittees ? (
                                                        project.committees.map((committee) => {
                                                            const isCommExpanded = expandedIds.has(`committee-${committee.id}`);
                                                            const commBarStyle = calculateBarStyle(committee.start_date_raw, committee.end_date_raw);
                                                            const hasActivities = (committee.activities || []).length > 0;

                                                            return (
                                                                <React.Fragment key={`right-comm-${committee.id}`}>
                                                                    <div className="h-[48px] bg-[color:var(--card)] hover:bg-[color:var(--soft-surface)] relative flex items-center transition-colors">
                                                                        {/* Background grid lines */}
                                                                        <div className="absolute inset-0 flex pointer-events-none">
                                                                            {timeColumns.map((col) => (
                                                                                <div
                                                                                    key={`grid-comm-${col.id}`}
                                                                                    className="border-r border-[color:var(--border)]/40 h-full shrink-0"
                                                                                    style={{ width: `${col.widthPx}px` }}
                                                                                />
                                                                            ))}
                                                                        </div>

                                                                        {/* Today line */}
                                                                        {todayPct !== null && (
                                                                            <div
                                                                                className="absolute top-0 bottom-0 pointer-events-none z-10 border-r-2 border-[color:var(--primary)]/50 border-dashed"
                                                                                style={{ left: `${todayPct}%` }}
                                                                            />
                                                                        )}

                                                                        {/* Committee Bar */}
                                                                        {commBarStyle ? (
                                                                            <div
                                                                                className="absolute flex items-center pointer-events-auto"
                                                                                style={commBarStyle}
                                                                            >
                                                                                <div
                                                                                    className="h-4 w-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] rounded-full overflow-hidden flex items-center"
                                                                                    title={`${committee.name}: ${committee.progress}%`}
                                                                                >
                                                                                    <div
                                                                                        className="h-full rounded-full bg-[color:var(--primary)] transition-all duration-300"
                                                                                        style={{ width: `${committee.progress}%` }}
                                                                                    />
                                                                                </div>
                                                                                <span className="text-xs font-semibold text-[color:var(--text)] ml-2 shrink-0 select-none">
                                                                                    {committee.progress}%
                                                                                </span>
                                                                            </div>
                                                                        ) : (
                                                                            <span className="text-xs text-[color:var(--muted)] italic pl-3 select-none">
                                                                                No dates scheduled
                                                                            </span>
                                                                        )}
                                                                    </div>

                                                                    {/* ── ACTIVITIES BAR ROWS ── */}
                                                                    {isCommExpanded && (
                                                                        hasActivities ? (
                                                                            committee.activities.map((activity) => {
                                                                                const isActExpanded = expandedIds.has(`activity-${activity.id}`);
                                                                                const actBarStyle = calculateBarStyle(activity.start_date_raw, activity.due_date_raw);
                                                                                const actTheme = getStatusTheme(activity.status);
                                                                                const hasTasks = (activity.tasks || []).length > 0;

                                                                                return (
                                                                                    <React.Fragment key={`right-act-${activity.id}`}>
                                                                                        <div className="h-[44px] bg-[color:var(--card-surface)] hover:bg-[color:var(--soft-surface)] relative flex items-center transition-colors">
                                                                                            {/* Grid lines */}
                                                                                            <div className="absolute inset-0 flex pointer-events-none">
                                                                                                {timeColumns.map((col) => (
                                                                                                    <div
                                                                                                        key={`grid-act-${col.id}`}
                                                                                                        className="border-r border-[color:var(--border)]/40 h-full shrink-0"
                                                                                                        style={{ width: `${col.widthPx}px` }}
                                                                                                    />
                                                                                                ))}
                                                                                            </div>

                                                                                            {/* Today line */}
                                                                                            {todayPct !== null && (
                                                                                                <div
                                                                                                    className="absolute top-0 bottom-0 pointer-events-none z-10 border-r-2 border-[color:var(--primary)]/50 border-dashed"
                                                                                                    style={{ left: `${todayPct}%` }}
                                                                                                />
                                                                                            )}

                                                                                            {/* Activity Bar */}
                                                                                            {actBarStyle ? (
                                                                                                <div
                                                                                                    className="absolute flex items-center pointer-events-auto"
                                                                                                    style={actBarStyle}
                                                                                                >
                                                                                                    <div
                                                                                                        className="h-3.5 w-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] rounded-full overflow-hidden flex items-center"
                                                                                                        title={`${activity.title}: ${activity.progress}% (${activity.status})`}
                                                                                                    >
                                                                                                        <div
                                                                                                            className={`h-full rounded-full ${actTheme.barFill} transition-all duration-300`}
                                                                                                            style={{ width: `${activity.progress}%` }}
                                                                                                        />
                                                                                                    </div>
                                                                                                    <span className="text-xs font-semibold text-[color:var(--muted)] ml-2 shrink-0 select-none">
                                                                                                        {activity.progress}%
                                                                                                    </span>
                                                                                                </div>
                                                                                            ) : (
                                                                                                <span className="text-xs text-[color:var(--muted)] italic pl-3 select-none">
                                                                                                    No dates scheduled
                                                                                                </span>
                                                                                            )}
                                                                                        </div>

                                                                                        {/* ── TASKS BAR ROWS ── */}
                                                                                        {isActExpanded &&
                                                                                            activity.tasks.map((task) => {
                                                                                                const hasStart = Boolean(task.start_date_raw);
                                                                                                const hasDue = Boolean(task.due_date_raw);
                                                                                                const taskBarStyle = calculateBarStyle(
                                                                                                    task.start_date_raw || task.due_date_raw,
                                                                                                    task.due_date_raw || task.start_date_raw,
                                                                                                    !(hasStart && hasDue)
                                                                                                );
                                                                                                const taskTheme = getStatusTheme(task.status);
                                                                                                const barTitle = [
                                                                                                    `${task.title}: ${task.status}`,
                                                                                                    task.started_at ? `Started: ${task.started_at}` : 'Not started yet',
                                                                                                    task.due_date ? `Due: ${task.due_date}` : null,
                                                                                                ]
                                                                                                    .filter(Boolean)
                                                                                                    .join(' · ');

                                                                                                return (
                                                                                                    <div
                                                                                                        key={`right-task-${task.id}`}
                                                                                                        className="h-[44px] bg-[color:var(--card)] hover:bg-[color:var(--soft-surface)] relative flex items-center transition-colors"
                                                                                                    >
                                                                                                        {/* Grid lines */}
                                                                                                        <div className="absolute inset-0 flex pointer-events-none">
                                                                                                            {timeColumns.map((col) => (
                                                                                                                <div
                                                                                                                    key={`grid-task-${col.id}`}
                                                                                                                    className="border-r border-[color:var(--border)]/40 h-full shrink-0"
                                                                                                                    style={{ width: `${col.widthPx}px` }}
                                                                                                                />
                                                                                                            ))}
                                                                                                        </div>

                                                                                                        {/* Today line */}
                                                                                                        {todayPct !== null && (
                                                                                                            <div
                                                                                                                className="absolute top-0 bottom-0 pointer-events-none z-10 border-r-2 border-[color:var(--primary)]/50 border-dashed"
                                                                                                                style={{ left: `${todayPct}%` }}
                                                                                                            />
                                                                                                        )}

                                                                                                        {/* Task Bar */}
                                                                                                        {taskBarStyle ? (
                                                                                                            <div
                                                                                                                className="absolute flex items-center pointer-events-auto"
                                                                                                                style={taskBarStyle}
                                                                                                            >
                                                                                                                <div
                                                                                                                    className={`h-3 ${hasStart && hasDue ? 'w-full min-w-[20px]' : 'w-5'} rounded-full ${taskTheme.barFill}`}
                                                                                                                    title={barTitle}
                                                                                                                />
                                                                                                                <span className="text-xs font-medium text-[color:var(--muted)] ml-1.5 shrink-0 select-none whitespace-nowrap">
                                                                                                                    {task.started_at_date && !hasDue
                                                                                                                        ? `Started ${task.started_at_date}`
                                                                                                                        : task.status}
                                                                                                                </span>
                                                                                                            </div>
                                                                                                        ) : (
                                                                                                            <span className="text-xs text-[color:var(--muted)] italic pl-3 select-none">
                                                                                                                No dates scheduled
                                                                                                            </span>
                                                                                                        )}
                                                                                                    </div>
                                                                                                );
                                                                                            })}
                                                                                    </React.Fragment>
                                                                                );
                                                                            })
                                                                        ) : (
                                                                            <div className="h-[40px] flex items-center pl-3 text-xs text-[color:var(--muted)] italic">
                                                                                No deliverables scheduled
                                                                            </div>
                                                                        )
                                                                    )}
                                                                </React.Fragment>
                                                            );
                                                        })
                                                    ) : (
                                                        <div className="h-[40px] flex items-center pl-3 text-xs text-[color:var(--muted)] italic">
                                                            No committees scheduled yet in this project
                                                        </div>
                                                    )
                                                )}
                                            </React.Fragment>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

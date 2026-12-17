import React, { useMemo, useState } from 'react';
import { Link } from '@inertiajs/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Card } from '@/Components/Card';

export interface WorkspaceCalendarEvent {
    id: string;
    type: 'task_due' | 'activity_due' | 'project_deadline' | string;
    title: string;
    label: string;
    date: string;
    date_formatted: string;
    status: string;
    url: string;
    role?: string;
    is_mine?: boolean;
    project?: { id: string; title: string } | null;
    committee?: { id: string; name: string } | null;
    activity?: { id: string; title: string } | null;
    assignee?: { id: number; name: string } | null;
}

export interface WorkspaceCalendarPanelProps {
    events: WorkspaceCalendarEvent[];
    emptyTitle?: string;
    emptyDescription?: string;
    showProjectDeadlineFilter?: boolean;
}

const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAYS = [
    { short: 'SUN', letter: 'S' },
    { short: 'MON', letter: 'M' },
    { short: 'TUE', letter: 'T' },
    { short: 'WED', letter: 'W' },
    { short: 'THU', letter: 'T' },
    { short: 'FRI', letter: 'F' },
    { short: 'SAT', letter: 'S' },
];

function parseYMD(dateStr: string): { year: number; month: number; day: number } {
    const parts = (dateStr || '').split('-').map((n) => parseInt(n, 10));
    if (parts.length !== 3 || parts.some(isNaN)) {
        return { year: NaN, month: NaN, day: NaN };
    }
    return { year: parts[0], month: parts[1] - 1, day: parts[2] };
}

function formatLongDate(dateStr: string | null): string {
    if (!dateStr) return 'Select a day';
    const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
    });
}

function formatCompactWeekdayDate(dateStr: string): string {
    const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
    });
}

function getEventDotColor(type: string): string {
    if (type === 'task_due') return 'bg-[#3B82F6]';
    if (type === 'activity_due') return 'bg-[#8B5CF6]';
    return 'bg-[#10B981]';
}

export const WorkspaceCalendarPanel: React.FC<WorkspaceCalendarPanelProps> = ({
    events = [],
    emptyTitle = 'Nothing due today.',
    showProjectDeadlineFilter = true,
}) => {
    const today = useMemo(() => new Date(), []);
    const todayStr = useMemo(() => {
        const y = today.getFullYear();
        const m = String(today.getMonth() + 1).padStart(2, '0');
        const d = String(today.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }, [today]);

    const [viewYear, setViewYear] = useState(() => today.getFullYear());
    const [viewMonth, setViewMonth] = useState(() => today.getMonth());
    const [selectedDate, setSelectedDate] = useState<string | null>(todayStr);
    const [showAllDayEvents, setShowAllDayEvents] = useState(false);
    const [filterType, setFilterType] = useState<
        'all' | 'task_due' | 'activity_due' | 'project_deadline'
    >('all');

    const deadlineEvents = useMemo(() => {
        return (events || []).filter(
            (e) =>
                e.type === 'task_due' ||
                e.type === 'activity_due' ||
                e.type === 'project_deadline'
        );
    }, [events]);

    const filteredEvents = useMemo(() => {
        if (filterType === 'all') return deadlineEvents;
        return deadlineEvents.filter((e) => e.type === filterType);
    }, [deadlineEvents, filterType]);

    const eventsByDate = useMemo(() => {
        const map = new Map<string, WorkspaceCalendarEvent[]>();
        filteredEvents.forEach((e) => {
            const list = map.get(e.date) ?? [];
            list.push(e);
            map.set(e.date, list);
        });
        return map;
    }, [filteredEvents]);

    const daysInCurrentMonth = useMemo(
        () => new Date(viewYear, viewMonth + 1, 0).getDate(),
        [viewYear, viewMonth]
    );
    const firstDayWeekday = useMemo(
        () => new Date(viewYear, viewMonth, 1).getDay(),
        [viewYear, viewMonth]
    );
    const daysInPrevMonth = useMemo(
        () => new Date(viewYear, viewMonth, 0).getDate(),
        [viewYear, viewMonth]
    );
    const trailingDaysCount = useMemo(() => {
        const total = firstDayWeekday + daysInCurrentMonth;
        const remainder = total % 7;
        return remainder === 0 ? 0 : 7 - remainder;
    }, [firstDayWeekday, daysInCurrentMonth]);

    const handlePrevMonth = () => {
        if (viewMonth === 0) {
            setViewMonth(11);
            setViewYear((y) => y - 1);
        } else {
            setViewMonth((m) => m - 1);
        }
    };

    const handleNextMonth = () => {
        if (viewMonth === 11) {
            setViewMonth(0);
            setViewYear((y) => y + 1);
        } else {
            setViewMonth((m) => m + 1);
        }
    };

    const handleTodayClick = () => {
        setViewYear(today.getFullYear());
        setViewMonth(today.getMonth());
        setSelectedDate(todayStr);
    };

    const selectedEvents = useMemo(() => {
        if (!selectedDate) return [];
        return eventsByDate.get(selectedDate) ?? [];
    }, [selectedDate, eventsByDate]);

    const upcomingDeadlines = useMemo(() => {
        const active = filteredEvents.filter((e) => {
            const status = (e.status || '').toLowerCase();
            return status !== 'completed' && status !== 'archived' && e.date >= todayStr;
        });
        return active.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
    }, [filteredEvents, todayStr]);

    const handleJumpToDate = (dateStr: string) => {
        const { year, month } = parseYMD(dateStr);
        if (!isNaN(year) && !isNaN(month)) {
            setViewYear(year);
            setViewMonth(month);
            setSelectedDate(dateStr);
        }
    };

    const filterTabs = [
        { key: 'all' as const, label: 'All deadlines' },
        { key: 'task_due' as const, label: 'Task due' },
        { key: 'activity_due' as const, label: 'Deliverable due' },
        ...(showProjectDeadlineFilter
            ? [{ key: 'project_deadline' as const, label: 'Event deadline' }]
            : []),
    ];

    return (
        <div className="space-y-4">
            {/* Compact Filter Pills */}
            <div
                className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[8px] bg-[color:var(--soft-surface)] border border-[color:var(--border)]"
                role="tablist"
                aria-label="Filter deadlines by type"
            >
                {filterTabs.map((tab) => {
                    const isActive = filterType === tab.key;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => setFilterType(tab.key)}
                            className={`px-3 min-h-[34px] rounded-[6px] text-[0.78125rem] font-medium transition-colors cursor-pointer ${
                                isActive
                                    ? 'bg-[color:var(--surface)] text-[color:var(--text)] font-semibold border border-[color:var(--border)]'
                                    : 'text-[color:var(--muted)] hover:text-[color:var(--text)] border border-transparent'
                            }`}
                        >
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {/* Clean 2-Column Calendar Grid + Next Up */}
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_290px] gap-5 items-start">
                <Card padding="none" className="overflow-hidden">
                    {/* Month Bar */}
                    <div className="px-5 py-3.5 border-b border-[color:var(--border)] flex items-center justify-between gap-3">
                        <h2 className="font-heading text-[0.9375rem] font-bold text-[color:var(--text)]">
                            {MONTH_NAMES[viewMonth]} {viewYear}
                        </h2>
                        <div className="flex items-center gap-1.5 shrink-0">
                            <button
                                type="button"
                                onClick={handleTodayClick}
                                className="px-3 min-h-[34px] rounded-[6px] border border-[color:var(--border)] bg-[color:var(--surface)] hover:bg-[color:var(--soft-surface)] text-[0.78125rem] font-medium text-[color:var(--text)] cursor-pointer transition-colors"
                            >
                                Today
                            </button>
                            <button
                                type="button"
                                onClick={handlePrevMonth}
                                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-[6px] border border-[color:var(--border)] hover:bg-[color:var(--soft-surface)] text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                aria-label="Previous month"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button
                                type="button"
                                onClick={handleNextMonth}
                                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-[6px] border border-[color:var(--border)] hover:bg-[color:var(--soft-surface)] text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                aria-label="Next month"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                    </div>

                    {/* Weekday Header */}
                    <div className="grid grid-cols-7 border-b border-[color:var(--border)] bg-[color:var(--soft-surface)]/35">
                        {WEEKDAYS.map((w, idx) => (
                            <div
                                key={idx}
                                className="py-2 px-2 text-[0.65625rem] font-semibold text-[color:var(--muted)] tracking-wider"
                            >
                                <span className="hidden sm:inline">{w.short}</span>
                                <span className="sm:hidden">{w.letter}</span>
                            </div>
                        ))}
                    </div>

                    {/* Hairline Grid Cells */}
                    <div className="grid grid-cols-7 divide-x divide-y divide-[color:var(--border)]">
                        {Array.from({ length: firstDayWeekday }).map((_, i) => {
                            const dayNumber = daysInPrevMonth - firstDayWeekday + i + 1;
                            return (
                                <div
                                    key={`prev-${i}`}
                                    className="min-h-[78px] sm:min-h-[92px] p-2 bg-[color:var(--soft-surface)]/25 text-[color:var(--muted)] opacity-50 text-xs font-mono"
                                >
                                    {dayNumber}
                                </div>
                            );
                        })}

                        {Array.from({ length: daysInCurrentMonth }).map((_, i) => {
                            const dayNumber = i + 1;
                            const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(dayNumber).padStart(2, '0')}`;
                            const isCurrentToday = dateStr === todayStr;
                            const isSelected = dateStr === selectedDate;
                            const dayEvents = eventsByDate.get(dateStr) ?? [];

                            return (
                                <button
                                    key={`current-${dayNumber}`}
                                    type="button"
                                    onClick={() => {
                                        setSelectedDate(dateStr);
                                        setShowAllDayEvents(false);
                                    }}
                                    className={`min-h-[78px] sm:min-h-[92px] p-2 text-left flex flex-col justify-start gap-1.5 transition-colors cursor-pointer ${
                                        isSelected
                                            ? 'bg-[color:var(--status-primary-bg)]/50 ring-1 ring-inset ring-[color:var(--accent)]'
                                            : 'bg-[color:var(--surface)] hover:bg-[color:var(--soft-surface)]/40'
                                    }`}
                                >
                                    <span
                                        className={`text-xs font-mono font-semibold ${
                                            isCurrentToday
                                                ? 'w-6 h-6 rounded-full bg-[color:var(--accent)] text-white flex items-center justify-center'
                                                : 'text-[color:var(--text)]'
                                        }`}
                                    >
                                        {dayNumber}
                                    </span>

                                    <div className="space-y-1 w-full overflow-hidden">
                                        {dayEvents.slice(0, 3).map((ev) => (
                                            <div
                                                key={ev.id}
                                                className="text-[0.6875rem] font-medium px-1.5 py-0.5 rounded-[4px] bg-[color:var(--soft-surface)] text-[color:var(--text)] flex items-center gap-1.5 min-w-0"
                                                title={`${ev.label}: ${ev.title}`}
                                            >
                                                <span
                                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${getEventDotColor(ev.type)}`}
                                                />
                                                <span className="truncate">{ev.title}</span>
                                            </div>
                                        ))}
                                        {dayEvents.length > 3 && (
                                            <span className="text-[0.625rem] font-mono text-[color:var(--muted)] block">
                                                +{dayEvents.length - 3} more
                                            </span>
                                        )}
                                    </div>
                                </button>
                            );
                        })}

                        {Array.from({ length: trailingDaysCount }).map((_, i) => (
                            <div
                                key={`next-${i}`}
                                className="min-h-[78px] sm:min-h-[92px] p-2 bg-[color:var(--soft-surface)]/25 text-[color:var(--muted)] opacity-50 text-xs font-mono"
                            >
                                {i + 1}
                            </div>
                        ))}
                    </div>
                </Card>

                {/* Right Column: Selected Day + Next up */}
                <div className="space-y-4">
                    <Card padding="none">
                        <div className="px-4 py-3 border-b border-[color:var(--border)]">
                            <h2 className="text-[0.84375rem] font-semibold text-[color:var(--text)]">
                                {formatLongDate(selectedDate)}
                            </h2>
                        </div>

                        {selectedEvents.length === 0 ? (
                            <p className="p-4 text-[0.8125rem] text-[color:var(--muted)] leading-relaxed">
                                {emptyTitle}
                            </p>
                        ) : (
                            <>
                                <div className="divide-y divide-[color:var(--border)]">
                                    {(showAllDayEvents ? selectedEvents : selectedEvents.slice(0, 12)).map((ev) => (
                                        <Link
                                            key={ev.id}
                                            href={ev.url}
                                            className="px-4 py-3 block hover:bg-[color:var(--soft-surface)]/50 transition-colors"
                                        >
                                            <p className="text-[0.8125rem] font-semibold text-[color:var(--text)] truncate">
                                                {ev.title}
                                            </p>
                                            <p className="text-[0.71875rem] text-[color:var(--muted)] truncate mt-0.5">
                                                {ev.label}
                                                {ev.project?.title ? ` · ${ev.project.title}` : ''}
                                            </p>
                                        </Link>
                                    ))}
                                </div>
                                {selectedEvents.length > 12 && (
                                    <div className="px-4 py-2 border-t border-[color:var(--border)] text-center">
                                        <button
                                            type="button"
                                            onClick={() => setShowAllDayEvents((v) => !v)}
                                            className="text-xs font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                                        >
                                            {showAllDayEvents ? 'Show fewer' : `Show all ${selectedEvents.length} items`}
                                        </button>
                                    </div>
                                )}
                            </>
                        )}
                    </Card>

                    <Card padding="none">
                        <div className="px-4 py-3 border-b border-[color:var(--border)]">
                            <h3 className="text-[0.84375rem] font-semibold text-[color:var(--text)]">
                                Next up
                            </h3>
                        </div>

                        {upcomingDeadlines.length === 0 ? (
                            <p className="p-4 text-[0.8125rem] text-[color:var(--muted)]">
                                No upcoming deadlines.
                            </p>
                        ) : (
                            <div className="divide-y divide-[color:var(--border)]">
                                {upcomingDeadlines.map((item) => (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => handleJumpToDate(item.date)}
                                        className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-[color:var(--soft-surface)]/50 transition-colors cursor-pointer"
                                    >
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[0.8125rem] font-semibold text-[color:var(--text)] truncate">
                                                {item.title}
                                            </p>
                                            <p className="text-[0.71875rem] text-[color:var(--muted)] truncate mt-0.5">
                                                {item.label}
                                            </p>
                                        </div>
                                        <span className="font-mono text-[0.71875rem] text-[color:var(--muted)] shrink-0 tabular-nums">
                                            {formatCompactWeekdayDate(item.date)}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </Card>
                </div>
            </div>
        </div>
    );
};

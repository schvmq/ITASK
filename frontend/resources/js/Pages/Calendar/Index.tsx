import React, { useState, useMemo } from 'react';
import { Head, Link } from '@inertiajs/react';
import { AppLayout } from '@/Layouts/AppLayout';
import {
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    Flag,
    Clock,
    CheckSquare,
    ExternalLink,
    Filter,
} from 'lucide-react';
import { Button } from '@/Components/Button';
import { Badge } from '@/Components/Badge';
import { Card } from '@/Components/Card';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/Components/ui/tooltip';

type EventColorGroup = 'project' | 'project_deadline' | 'activity' | 'activity_due' | 'task';
type EventType = 'project_start' | 'project_deadline' | 'activity_start' | 'activity_due' | 'task_due';

interface CalendarEvent {
    id: string;
    type: EventType;
    title: string;
    label: string;
    date: string; // YYYY-MM-DD
    date_formatted: string;
    status: string;
    role?: string;
    project?: { id: string; title: string };
    committee?: { id: string; name: string };
    activity?: { id: string; title: string };
    assignee?: { id: number; name: string } | null;
    is_mine?: boolean;
    url: string;
    color_group: EventColorGroup;
}

interface CalendarIndexProps {
    events: CalendarEvent[];
}

const WEEKDAYS = [
    { short: 'Sun', letter: 'S' },
    { short: 'Mon', letter: 'M' },
    { short: 'Tue', letter: 'T' },
    { short: 'Wed', letter: 'W' },
    { short: 'Thu', letter: 'T' },
    { short: 'Fri', letter: 'F' },
    { short: 'Sat', letter: 'S' },
];

const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

function getEventBadgeVariant(type: EventType): 'danger' | 'secondary' | 'accent' | 'primary' {
    if (type === 'project_deadline' || type === 'task_due') return 'danger';
    if (type === 'activity_due') return 'secondary';
    return 'primary';
}

function parseYMD(dateStr: string): { year: number; month: number; day: number } {
    const parts = dateStr.split('-').map(Number);
    return { year: parts[0], month: parts[1] - 1, day: parts[2] };
}

function formatDisplayDate(dateStr: string | null): string {
    if (!dateStr) return 'Select a date';
    const { year, month, day } = parseYMD(dateStr);
    if (isNaN(year) || isNaN(month) || isNaN(day)) return dateStr;
    return `${MONTH_NAMES[month]} ${day}, ${year}`;
}

export default function CalendarIndex({ events = [] }: CalendarIndexProps) {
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
    const [filterType, setFilterType] = useState<'all' | 'task_due' | 'activity_due' | 'project_deadline'>('all');

    // Deadlines only
    const deadlineEvents = useMemo(() => {
        return events.filter(
            (e) => e.type === 'task_due' || e.type === 'activity_due' || e.type === 'project_deadline'
        );
    }, [events]);

    const filteredEvents = useMemo(() => {
        if (filterType === 'all') return deadlineEvents;
        return deadlineEvents.filter((e) => e.type === filterType);
    }, [deadlineEvents, filterType]);

    // Map of date -> events
    const eventsByDate = useMemo(() => {
        const map = new Map<string, CalendarEvent[]>();
        filteredEvents.forEach((e) => {
            const list = map.get(e.date) ?? [];
            list.push(e);
            map.set(e.date, list);
        });
        return map;
    }, [filteredEvents]);

    // Calendar grid calculations
    const daysInCurrentMonth = useMemo(() => {
        return new Date(viewYear, viewMonth + 1, 0).getDate();
    }, [viewYear, viewMonth]);

    const firstDayWeekday = useMemo(() => {
        return new Date(viewYear, viewMonth, 1).getDay();
    }, [viewYear, viewMonth]);

    const daysInPrevMonth = useMemo(() => {
        return new Date(viewYear, viewMonth, 0).getDate();
    }, [viewYear, viewMonth]);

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

    // Upcoming deadlines list (synced with active filter)
    const upcomingDeadlines = useMemo(() => {
        const active = filteredEvents.filter((e) => {
            const status = (e.status || '').toLowerCase();
            return status !== 'completed' && status !== 'archived';
        });
        return active.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
    }, [filteredEvents]);

    const handleJumpToDate = (dateStr: string) => {
        const { year, month } = parseYMD(dateStr);
        if (!isNaN(year) && !isNaN(month)) {
            setViewYear(year);
            setViewMonth(month);
            setSelectedDate(dateStr);
        }
    };

    return (
        <AppLayout hidePageHeadingBanner={true} pageKey="calendar">
            <Head title="Calendar" />

            <div className="space-y-6">
                {/* ══ 1. Page Header ══ */}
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

                {/* ══ 2. Filters & Legend ══ */}
                <Card className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--muted)]">
                            Filter:
                        </span>
                        <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[color:var(--soft-surface)] border border-[color:var(--border)]">
                            {[
                                { key: 'all' as const, label: 'All deadlines', dotClass: null },
                                { key: 'task_due' as const, label: 'Task due', dotClass: 'bg-blue-500' },
                                { key: 'activity_due' as const, label: 'Deliverable due', dotClass: 'bg-purple-500' },
                                { key: 'project_deadline' as const, label: 'Event deadline', dotClass: 'bg-orange-500' },
                            ].map((tab) => {
                                const isActive = filterType === tab.key;
                                return (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => setFilterType(tab.key)}
                                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                            isActive
                                                ? 'bg-[color:var(--primary)] text-white shadow-xs'
                                                : 'bg-[color:var(--card)] text-[color:var(--text)] border border-[color:var(--border)] hover:border-[color:var(--primary)]/60 hover:bg-[color:var(--soft-surface)]'
                                        }`}
                                    >
                                        {tab.dotClass && (
                                            <span
                                                className={`w-2 h-2 rounded-full shrink-0 ${
                                                    isActive ? 'bg-white' : tab.dotClass
                                                }`}
                                            />
                                        )}
                                        <span>{tab.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </Card>

                {/* ══ 3. Calendar Grid & Inspector Layout ══ */}
                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)] gap-5">
                    {/* Calendar Month Grid */}
                    <Card className="p-4 sm:p-5 overflow-hidden">
                        {/* Calendar Header: Month & Year + Navigation */}
                        <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-[color:var(--border)]">
                            <h2 className="text-[16px] font-bold text-[color:var(--text)] tabular-nums">
                                {MONTH_NAMES[viewMonth]} {viewYear}
                            </h2>
                            <div className="flex items-center gap-2 shrink-0">
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={handleTodayClick}
                                >
                                    Today
                                </Button>
                                <div className="flex items-center gap-1 border border-[color:var(--border)] rounded-[8px] p-0.5 bg-[color:var(--soft-surface)]">
                                    <button
                                        type="button"
                                        onClick={handlePrevMonth}
                                        className="p-1.5 rounded-[6px] text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--card)] transition-colors cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2"
                                        aria-label="Previous month"
                                    >
                                        <ChevronLeft className="w-4 h-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleNextMonth}
                                        className="p-1.5 rounded-[6px] text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--card)] transition-colors cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2"
                                        aria-label="Next month"
                                    >
                                        <ChevronRight className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        </div>
                        {/* Day of Week Headers */}
                        <div className="grid grid-cols-7 gap-1 pb-2 border-b border-[color:var(--border)] text-center">
                            {WEEKDAYS.map((w, idx) => (
                                <div
                                    key={idx}
                                    className="text-[12px] font-semibold text-[color:var(--muted)] uppercase tracking-wider py-1"
                                >
                                    <span className="hidden sm:inline">{w.short}</span>
                                    <span className="sm:hidden">{w.letter}</span>
                                </div>
                            ))}
                        </div>

                        {/* Month Cells Grid */}
                        <div className="grid grid-cols-7 gap-1 pt-2">
                            {/* Prev Month Trailing Days */}
                            {Array.from({ length: firstDayWeekday }).map((_, i) => {
                                const dayNumber = daysInPrevMonth - firstDayWeekday + i + 1;
                                return (
                                    <div
                                        key={`prev-${i}`}
                                        className="min-h-[72px] sm:min-h-[88px] p-1.5 rounded-[8px] bg-[color:var(--soft-surface)]/40 border border-transparent text-[color:var(--muted)] opacity-35 text-[12px] font-medium tabular-nums"
                                    >
                                        <span>{dayNumber}</span>
                                    </div>
                                );
                            })}

                            {/* Current Month Days */}
                            {Array.from({ length: daysInCurrentMonth }).map((_, i) => {
                                const dayNumber = i + 1;
                                const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(dayNumber).padStart(2, '0')}`;
                                const isCurrentToday = dateStr === todayStr;
                                const isSelected = dateStr === selectedDate;
                                const dayEvents = eventsByDate.get(dateStr) ?? [];
                                const hasEvents = dayEvents.length > 0;

                                return (
                                    <button
                                        key={`current-${dayNumber}`}
                                        type="button"
                                        onClick={() => setSelectedDate(dateStr)}
                                        className={`min-h-[72px] sm:min-h-[88px] p-1.5 rounded-[8px] border text-left flex flex-col justify-between transition-colors cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2 ${
                                            isSelected
                                                ? 'border-[color:var(--primary)] bg-[color:var(--soft-surface)] shadow-xs'
                                                : isCurrentToday
                                                ? 'border-[color:var(--border)] bg-[color:var(--card)] font-bold'
                                                : 'border-[color:var(--border)] bg-[color:var(--card)] hover:bg-[color:var(--soft-surface)]'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between w-full">
                                            <span
                                                className={`text-[12px] font-semibold tabular-nums ${
                                                    isCurrentToday
                                                        ? 'w-5 h-5 rounded-full bg-[color:var(--primary)] text-white flex items-center justify-center font-bold text-[11px]'
                                                        : 'text-[color:var(--text)]'
                                                }`}
                                            >
                                                {dayNumber}
                                            </span>
                                            {hasEvents && (
                                                <span className="text-[10px] font-semibold text-[color:var(--muted)] tabular-nums">
                                                    {dayEvents.length}
                                                </span>
                                            )}
                                        </div>

                                        {/* Day Events preview */}
                                        <div className="space-y-1 w-full overflow-hidden mt-1">
                                            {dayEvents.slice(0, 2).map((ev) => {
                                                const evStyle =
                                                    ev.type === 'task_due'
                                                        ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60'
                                                        : ev.type === 'activity_due'
                                                        ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/60'
                                                        : 'bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800/60';
                                                return (
                                                    <div
                                                        key={ev.id}
                                                        className={`text-[10px] font-medium truncate px-1.5 py-0.5 rounded-[4px] border ${evStyle}`}
                                                        title={`${ev.label}: ${ev.title}`}
                                                    >
                                                        {ev.title}
                                                    </div>
                                                );
                                            })}
                                            {dayEvents.length > 2 && (
                                                <span className="text-[10px] text-[color:var(--muted)] font-semibold tabular-nums block">
                                                    +{dayEvents.length - 2} more
                                                </span>
                                            )}
                                        </div>
                                    </button>
                                );
                            })}

                            {/* Next Month Trailing Days */}
                            {Array.from({ length: trailingDaysCount }).map((_, i) => (
                                <div
                                    key={`next-${i}`}
                                    className="min-h-[72px] sm:min-h-[88px] p-1.5 rounded-[8px] bg-[color:var(--soft-surface)]/40 border border-transparent text-[color:var(--muted)] opacity-35 text-[12px] font-medium tabular-nums"
                                >
                                    <span>{i + 1}</span>
                                </div>
                            ))}
                        </div>
                    </Card>

                    {/* Day Deliverables Inspector Panel */}
                    <Card className="p-5 space-y-4 flex flex-col justify-between">
                        <div>
                            <div className="flex items-center justify-between pb-3 border-b border-[color:var(--border)]">
                                <div>
                                    <h2 className="text-[15px] font-bold text-[color:var(--text)]">
                                        Deadlines for day
                                    </h2>
                                    <p className="text-[12px] text-[color:var(--muted)] mt-0.5 tabular-nums">
                                        {formatDisplayDate(selectedDate)}
                                    </p>
                                </div>
                                <span className="text-[12px] font-bold px-2 py-0.5 rounded-full bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] tabular-nums">
                                    {selectedEvents.length}
                                </span>
                            </div>

                            {selectedEvents.length === 0 ? (
                                <div className="py-10 text-center space-y-2">
                                    <Clock className="w-8 h-8 text-[color:var(--muted)] mx-auto opacity-50" />
                                    <p className="text-[13px] text-[color:var(--muted)]">
                                        No deadlines scheduled for this day.
                                    </p>
                                </div>
                            ) : (
                                <div className="divide-y divide-[color:var(--border)] max-h-[340px] overflow-y-auto pr-1">
                                    {selectedEvents.map((ev) => {
                                        const tagClass =
                                            ev.type === 'task_due'
                                                ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60'
                                                : ev.type === 'activity_due'
                                                ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/60'
                                                : 'bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800/60';
                                        const dotClass =
                                            ev.type === 'task_due'
                                                ? 'bg-blue-500'
                                                : ev.type === 'activity_due'
                                                ? 'bg-purple-500'
                                                : 'bg-orange-500';
                                        const fullContext = [
                                            ev.project?.title,
                                            ev.committee?.name,
                                            ev.activity?.title,
                                        ].filter(Boolean).join(' · ');

                                        return (
                                            <Tooltip key={ev.id} delayDuration={200}>
                                                <TooltipTrigger asChild>
                                                    <div className="py-3 first:pt-1 last:pb-1 space-y-1.5">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${tagClass}`}>
                                                                <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                                                                {ev.label}
                                                            </span>
                                                            <span className="text-[11px] text-[color:var(--muted)]">
                                                                {ev.status}
                                                            </span>
                                                        </div>

                                                        <Link
                                                            href={ev.url}
                                                            className="font-semibold text-[13px] text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors block truncate"
                                                        >
                                                            {ev.title}
                                                        </Link>

                                                        <p className="text-[11px] text-[color:var(--muted)] truncate">
                                                            {fullContext}
                                                        </p>
                                                    </div>
                                                </TooltipTrigger>
                                                <TooltipContent side="left" className="max-w-xs p-3 space-y-1 text-left">
                                                    <p className="text-[12px] font-bold leading-snug">{ev.title}</p>
                                                    {fullContext && (
                                                        <p className="text-[11px] opacity-85 leading-snug">{fullContext}</p>
                                                    )}
                                                    {ev.assignee && (
                                                        <p className="text-[10px] opacity-75">Assignee: {ev.assignee.name}</p>
                                                    )}
                                                </TooltipContent>
                                            </Tooltip>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Upcoming deadlines shortcut list */}
                        <div className="pt-4 border-t border-[color:var(--border)]">
                            <h3 className="text-[13px] font-bold text-[color:var(--text)] mb-2.5">
                                Next upcoming deadlines
                            </h3>
                            <div className="space-y-2">
                                {upcomingDeadlines.slice(0, 3).map((item) => {
                                    const dotClass =
                                        item.type === 'task_due'
                                            ? 'bg-blue-500'
                                            : item.type === 'activity_due'
                                            ? 'bg-purple-500'
                                            : 'bg-orange-500';
                                    const fullContext = [
                                        item.project?.title,
                                        item.committee?.name,
                                        item.activity?.title,
                                    ].filter(Boolean).join(' · ');

                                    return (
                                        <Tooltip key={item.id} delayDuration={200}>
                                            <TooltipTrigger asChild>
                                                <button
                                                    type="button"
                                                    onClick={() => handleJumpToDate(item.date)}
                                                    className="w-full text-left p-2.5 rounded-[8px] bg-[color:var(--soft-surface)] hover:bg-[color:var(--border)]/40 transition-colors text-[12px] flex items-center justify-between gap-2 cursor-pointer"
                                                >
                                                    <div className="min-w-0 flex-1 flex items-start gap-2">
                                                        <span className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${dotClass}`} />
                                                        <div className="min-w-0 flex-1">
                                                            <span className="font-medium text-[color:var(--text)] truncate block">
                                                                {item.title}
                                                            </span>
                                                            <span className="text-[10px] text-[color:var(--muted)] truncate block">
                                                                {item.label} · {item.project?.title}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <span className="text-[11px] text-[color:var(--muted)] tabular-nums shrink-0">
                                                        {item.date_formatted}
                                                    </span>
                                                </button>
                                            </TooltipTrigger>
                                            <TooltipContent side="left" className="max-w-xs p-3 space-y-1 text-left">
                                                <p className="text-[12px] font-bold leading-snug">{item.title}</p>
                                                {fullContext && (
                                                    <p className="text-[11px] opacity-85 leading-snug">{fullContext}</p>
                                                )}
                                                <p className="text-[10px] opacity-75">Click to jump to {item.date_formatted}</p>
                                            </TooltipContent>
                                        </Tooltip>
                                    );
                                })}
                            </div>
                        </div>
                    </Card>
                </div>
            </div>
        </AppLayout>
    );
}

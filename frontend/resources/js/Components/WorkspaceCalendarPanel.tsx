import React, { useMemo, useState } from 'react';
import { Link } from '@inertiajs/react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Card } from '@/Components/Card';
import { FADE_EASE, staggerContainer, surfaceRiseVariant } from '@/animations';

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

function formatAgendaHeading(dateStr: string | null): string {
    if (!dateStr) return 'SELECT A DAY';
    const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return dateStr.toUpperCase();
    const weekday = d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
    const month = d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
    return `${weekday}, ${month} ${d.getDate()}`;
}

function formatCompactChipDate(dateStr: string): string {
    const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return dateStr;
    const weekday = d.toLocaleDateString('en-US', { weekday: 'short' });
    return `${weekday} ${d.getDate()}`;
}

function getEventPillClasses(type: string): string {
    if (type === 'task_due') {
        return 'bg-[#EBF1FE] text-[#2B509E] dark:bg-[#1E3A5F]/45 dark:text-[#93C5FD]';
    }
    if (type === 'activity_due') {
        return 'bg-[#FDECE3] text-[#A83A06] dark:bg-[#5C2610]/50 dark:text-[#FDBA74]';
    }
    return 'bg-[#E7F6EE] text-[#126B46] dark:bg-[#134E36]/50 dark:text-[#6EE7B7]';
}

export const WorkspaceCalendarPanel: React.FC<WorkspaceCalendarPanelProps> = ({
    events = [],
    emptyTitle = 'Nothing due on this day.',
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

    const selectedEvents = useMemo(() => {
        if (!selectedDate) return [];
        return eventsByDate.get(selectedDate) ?? [];
    }, [selectedDate, eventsByDate]);

    const upcomingDeadlines = useMemo(() => {
        const anchor = selectedDate || todayStr;
        return [...filteredEvents]
            .filter((e) => e.date > anchor)
            .sort((a, b) => a.date.localeCompare(b.date))
            .slice(0, 6);
    }, [filteredEvents, selectedDate, todayStr]);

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

    const handleJumpToDate = (dateStr: string) => {
        const { year, month } = parseYMD(dateStr);
        if (!isNaN(year) && !isNaN(month)) {
            setViewYear(year);
            setViewMonth(month);
            setSelectedDate(dateStr);
        }
    };

    const legendItems = [
        { key: 'task_due' as const, label: 'Task due', pillClass: getEventPillClasses('task_due') },
        { key: 'activity_due' as const, label: 'Deliverable due', pillClass: getEventPillClasses('activity_due') },
        ...(showProjectDeadlineFilter
            ? [{ key: 'project_deadline' as const, label: 'Event deadline', pillClass: getEventPillClasses('project_deadline') }]
            : []),
    ];

    return (
        <>
        <div className="itask-home-dotfield" aria-hidden="true" />
        <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="relative z-10 grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-5 items-start"
        >
            {/* Left Column: Crisp White Month Calendar Card */}
            <motion.div variants={surfaceRiseVariant}>
                <Card padding="none" className="overflow-hidden">
                    {/* Month Bar */}
                    <div className="px-5 py-4 flex items-center justify-between gap-3">
                        <h2 className="font-heading text-[1.125rem] font-bold tracking-[-0.02em] text-[color:var(--text)]">
                            {MONTH_NAMES[viewMonth]} {viewYear}
                        </h2>
                        <div className="flex items-center gap-1.5 shrink-0">
                            <button
                                type="button"
                                onClick={handleTodayClick}
                                className="px-3.5 min-h-[34px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--surface)] hover:bg-[color:var(--soft-surface)] hover:border-[color:var(--border-strong)] text-xs font-medium text-[color:var(--text)] shadow-[var(--shadow-2xs)] cursor-pointer transition-colors"
                            >
                                Today
                            </button>
                            <button
                                type="button"
                                onClick={handlePrevMonth}
                                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-[8px] border border-[color:var(--border)] bg-[color:var(--surface)] hover:bg-[color:var(--soft-surface)] hover:border-[color:var(--border-strong)] text-[color:var(--muted)] hover:text-[color:var(--text)] shadow-[var(--shadow-2xs)] cursor-pointer transition-colors"
                                aria-label="Previous month"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button
                                type="button"
                                onClick={handleNextMonth}
                                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-[8px] border border-[color:var(--border)] bg-[color:var(--surface)] hover:bg-[color:var(--soft-surface)] hover:border-[color:var(--border-strong)] text-[color:var(--muted)] hover:text-[color:var(--text)] shadow-[var(--shadow-2xs)] cursor-pointer transition-colors"
                                aria-label="Next month"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                    </div>

                    {/* Weekday Header */}
                    <div className="grid grid-cols-7 px-3 sm:px-5 pb-2">
                        {WEEKDAYS.map((w, idx) => (
                            <div
                                key={idx}
                                className="px-1.5 text-[0.6875rem] font-mono font-medium text-[color:var(--muted)] tracking-wider uppercase"
                            >
                                <span className="hidden sm:inline">{w.short}</span>
                                <span className="sm:hidden">{w.letter}</span>
                            </div>
                        ))}
                    </div>

                    {/* Clean Hairline Grid with Smooth Month Cross-Fade */}
                    <div className="px-3 sm:px-5">
                        <AnimatePresence mode="wait" initial={false}>
                        <motion.div
                            key={`${viewYear}-${viewMonth}`}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={FADE_EASE}
                            className="grid grid-cols-7 border border-[color:var(--border)] rounded-[12px] overflow-hidden divide-x divide-y divide-[color:var(--border)]"
                        >
                            {Array.from({ length: firstDayWeekday }).map((_, i) => {
                                const dayNumber = daysInPrevMonth - firstDayWeekday + i + 1;
                                return (
                                    <div
                                        key={`prev-${i}`}
                                        className="min-h-[78px] sm:min-h-[94px] p-2 bg-[color:var(--card-surface)]/50 text-[color:var(--muted)] opacity-50 text-xs font-mono"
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
                                        onClick={() => setSelectedDate(dateStr)}
                                        className={`min-h-[78px] sm:min-h-[94px] p-2 text-left flex flex-col justify-start gap-1.5 transition-colors cursor-pointer ${
                                            isCurrentToday || isSelected
                                                ? 'bg-[color:var(--surface)] ring-[1.5px] ring-inset ring-[color:var(--accent)] relative z-10'
                                                : 'bg-[color:var(--surface)] hover:bg-[color:var(--card-surface)]'
                                        }`}
                                    >
                                        <span
                                            className={`text-xs font-mono leading-none ${
                                                isCurrentToday
                                                    ? 'font-bold text-[color:var(--accent)]'
                                                    : 'font-medium text-[color:var(--text)]'
                                            }`}
                                        >
                                            {dayNumber}
                                        </span>

                                        <div className="space-y-1 w-full overflow-hidden">
                                            {dayEvents.slice(0, 2).map((ev) => (
                                                <div
                                                    key={ev.id}
                                                    className={`text-[0.6875rem] font-medium px-1.5 py-0.5 rounded-[5px] truncate leading-snug ${getEventPillClasses(ev.type)}`}
                                                    title={`${ev.label}: ${ev.title}`}
                                                >
                                                    {ev.title}
                                                </div>
                                            ))}
                                            {dayEvents.length > 2 && (
                                                <span className="text-[0.625rem] font-mono text-[color:var(--muted)] block pl-0.5">
                                                    +{dayEvents.length - 2} more
                                                </span>
                                            )}
                                        </div>
                                    </button>
                                );
                            })}

                            {Array.from({ length: trailingDaysCount }).map((_, i) => (
                                <div
                                    key={`next-${i}`}
                                    className="min-h-[78px] sm:min-h-[94px] p-2 bg-[color:var(--card-surface)]/50 text-[color:var(--muted)] opacity-50 text-xs font-mono"
                                >
                                    {i + 1}
                                </div>
                            ))}
                        </motion.div>
                        </AnimatePresence>
                    </div>

                    {/* Interactive Pastel Legend Bar */}
                    <div
                        className="px-5 py-3.5 flex flex-wrap items-center gap-2"
                        role="tablist"
                        aria-label="Filter deadlines by type"
                    >
                        {legendItems.map((item) => {
                            const isActive = filterType === item.key;
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    role="tab"
                                    aria-selected={isActive}
                                    onClick={() =>
                                        setFilterType((prev) => (prev === item.key ? 'all' : item.key))
                                    }
                                    className={`px-2.5 py-1 rounded-[6px] text-[0.71875rem] font-medium transition-all cursor-pointer ${item.pillClass} ${
                                        isActive
                                            ? 'ring-2 ring-[color:var(--accent)] ring-offset-1'
                                            : filterType !== 'all'
                                              ? 'opacity-45 hover:opacity-80'
                                              : 'hover:opacity-90'
                                    }`}
                                >
                                    {item.label}
                                </button>
                            );
                        })}
                        {filterType !== 'all' && (
                            <button
                                type="button"
                                onClick={() => setFilterType('all')}
                                className="text-[0.71875rem] font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] underline ml-1 cursor-pointer"
                            >
                                Show all
                            </button>
                        )}
                    </div>
                </Card>
            </motion.div>

            {/* Right Column: Unified Crisp White Agenda Card (Selected Day + NEXT UP) */}
            <motion.div variants={surfaceRiseVariant}>
                <Card padding="none" className="overflow-hidden">
                    {/* Selected Day Section with Smooth Day Switch */}
                    <div className="p-5 space-y-4">
                        <h3 className="font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-[color:var(--muted)]">
                            {formatAgendaHeading(selectedDate)}
                        </h3>

                        <AnimatePresence mode="wait" initial={false}>
                        <motion.div
                            key={selectedDate || 'none'}
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -5 }}
                            transition={FADE_EASE}
                        >
                        {selectedEvents.length === 0 ? (
                            <p className="text-[0.8125rem] text-[color:var(--muted)] leading-relaxed">
                                {emptyTitle}
                            </p>
                        ) : (
                            <div className="space-y-4">
                                {selectedEvents.map((ev) => {
                                    const isTodayItem = ev.date === todayStr;
                                    return (
                                        <Link
                                            key={ev.id}
                                            href={ev.url}
                                            className="flex items-start gap-3 group rounded-[10px] -mx-1.5 px-1.5 py-1 hover:bg-[color:var(--soft-surface)]/70 transition-colors"
                                        >
                                            <span
                                                className={`mt-0.5 px-2.5 py-1 rounded-[6px] font-mono text-[0.6875rem] font-semibold shrink-0 tabular-nums ${
                                                    isTodayItem
                                                        ? 'bg-[color:var(--accent)] text-white'
                                                        : 'bg-[color:var(--soft-surface)] text-[color:var(--text)]'
                                                }`}
                                            >
                                                {isTodayItem ? 'Today' : formatCompactChipDate(ev.date)}
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-[0.84375rem] font-semibold text-[color:var(--text)] group-hover:text-[color:var(--accent)] transition-colors leading-snug">
                                                    {ev.title}
                                                </p>
                                                <p className="text-[0.75rem] text-[color:var(--muted)] mt-0.5 leading-snug">
                                                    {ev.label}
                                                    {ev.project?.title ? ` · ${ev.project.title}` : ''}
                                                </p>
                                            </div>
                                        </Link>
                                    );
                                })}
                            </div>
                        )}
                        </motion.div>
                        </AnimatePresence>
                    </div>

                    {/* Next Up Section */}
                    <div className="p-5 border-t border-[color:var(--border)] space-y-3.5">
                        <h3 className="font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-[color:var(--muted)]">
                            NEXT UP
                        </h3>

                        {upcomingDeadlines.length === 0 ? (
                            <p className="text-[0.8125rem] text-[color:var(--muted)]">
                                No upcoming deadlines.
                            </p>
                        ) : (
                            <div className="space-y-3">
                                {upcomingDeadlines.map((item) => (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => handleJumpToDate(item.date)}
                                        className="w-full text-left flex items-start gap-3 group rounded-[10px] -mx-1.5 px-1.5 py-1 hover:bg-[color:var(--soft-surface)]/70 transition-colors cursor-pointer"
                                    >
                                        <span className="mt-0.5 px-2 py-1 rounded-[6px] bg-[color:var(--soft-surface)] font-mono text-[0.6875rem] font-medium text-[color:var(--muted)] shrink-0 tabular-nums">
                                            {formatCompactChipDate(item.date)}
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[0.84375rem] font-semibold text-[color:var(--text)] group-hover:text-[color:var(--accent)] transition-colors leading-snug">
                                                {item.title}
                                            </p>
                                            <p className="text-[0.75rem] text-[color:var(--muted)] mt-0.5 leading-snug">
                                                {item.label}
                                            </p>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </Card>
            </motion.div>
        </motion.div>
        </>
    );
};

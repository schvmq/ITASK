import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Card } from '@/Components/Card';
import { MyTask } from './types';
import { CalendarAgendaGroup, MyTasksCalendarAgenda } from './MyTasksCalendarAgenda';

interface MyTasksCalendarViewProps {
    filteredTasks: MyTask[];
    paginatedTasks: MyTask[];
    safePage: number;
    totalPages: number;
    totalItems: number;
    pageSize: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: number) => void;
}

export const MyTasksCalendarView: React.FC<MyTasksCalendarViewProps> = React.memo(
    ({
        filteredTasks,
        paginatedTasks,
        safePage,
        totalPages,
        totalItems,
        pageSize,
        onPageChange,
        onPageSizeChange,
    }) => {
        const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
            const d = new Date();
            d.setDate(1);
            d.setHours(0, 0, 0, 0);
            return d;
        });

        const [hoveredCalTaskId, setHoveredCalTaskId] = useState<string | null>(null);
        const [pinnedCalTaskId, setPinnedCalTaskId] = useState<string | null>(null);
        const [focusedCalTaskId, setFocusedCalTaskId] = useState<string | null>(null);
        const [lockedCalTaskId, setLockedCalTaskId] = useState<string | null>(null);
        const [collapsedProjects, setCollapsedProjects] = useState<Record<string, boolean>>({});
        const calHoverTimerRef = useRef<number | null>(null);

        useEffect(() => {
            return () => {
                if (calHoverTimerRef.current) window.clearTimeout(calHoverTimerRef.current);
            };
        }, []);

        useEffect(() => {
            const onKeyDown = (e: KeyboardEvent) => {
                if (e.key === 'Escape') {
                    if (calHoverTimerRef.current) window.clearTimeout(calHoverTimerRef.current);
                    if (document.activeElement instanceof HTMLElement) {
                        document.activeElement.blur();
                    }
                    setPinnedCalTaskId(null);
                    setHoveredCalTaskId(null);
                    setFocusedCalTaskId(null);
                    setLockedCalTaskId(null);
                }
            };
            const onDocMouseDown = (e: MouseEvent) => {
                const clickedCalId =
                    (e.target as HTMLElement | null)
                        ?.closest('[data-cal-task]')
                        ?.getAttribute('data-cal-task') ?? null;
                if (clickedCalId !== pinnedCalTaskId) {
                    setPinnedCalTaskId(null);
                    setLockedCalTaskId(null);
                }
                if (!clickedCalId) {
                    setFocusedCalTaskId(null);
                    setHoveredCalTaskId(null);
                }
            };
            window.addEventListener('keydown', onKeyDown);
            document.addEventListener('mousedown', onDocMouseDown);
            return () => {
                window.removeEventListener('keydown', onKeyDown);
                document.removeEventListener('mousedown', onDocMouseDown);
            };
        }, [pinnedCalTaskId]);

        const calendarCells = useMemo(() => {
            const year = calendarMonth.getFullYear();
            const month = calendarMonth.getMonth();
            const firstDayOfWeek = new Date(year, month, 1).getDay();
            const daysInMonth = new Date(year, month + 1, 0).getDate();
            const todayIso = new Date().toISOString().slice(0, 10);

            const cells: Array<{
                key: string;
                dateNum: number | null;
                iso: string | null;
                isToday: boolean;
                tasks: MyTask[];
            }> = [];

            for (let i = 0; i < firstDayOfWeek; i++) {
                cells.push({ key: `pad-${i}`, dateNum: null, iso: null, isToday: false, tasks: [] });
            }

            for (let d = 1; d <= daysInMonth; d++) {
                const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                cells.push({
                    key: iso,
                    dateNum: d,
                    iso,
                    isToday: iso === todayIso,
                    tasks: filteredTasks.filter((t) => t.due_date === iso),
                });
            }

            return cells;
        }, [calendarMonth, filteredTasks]);

        const groupedAgenda = useMemo(() => {
            const groups: CalendarAgendaGroup[] = [];
            const map = new Map<string, CalendarAgendaGroup>();

            paginatedTasks.forEach((t) => {
                const pid = String(t.project.id);
                let g = map.get(pid);
                if (!g) {
                    g = { projectId: pid, projectTitle: t.project.title, items: [] };
                    map.set(pid, g);
                    groups.push(g);
                }
                g.items.push(t);
            });

            return groups;
        }, [paginatedTasks]);

        const scheduleHover = useCallback((taskId: string) => {
            if (calHoverTimerRef.current) window.clearTimeout(calHoverTimerRef.current);
            calHoverTimerRef.current = window.setTimeout(() => setHoveredCalTaskId(taskId), 75);
        }, []);

        const scheduleUnhover = useCallback((taskId: string) => {
            if (calHoverTimerRef.current) window.clearTimeout(calHoverTimerRef.current);
            calHoverTimerRef.current = window.setTimeout(
                () => setHoveredCalTaskId((curr) => (curr === taskId ? null : curr)),
                180
            );
        }, []);

        const focusTask = useCallback((taskId: string) => setFocusedCalTaskId(taskId), []);
        const blurTask = useCallback(
            (taskId: string) => setFocusedCalTaskId((curr) => (curr === taskId ? null : curr)),
            []
        );
        const togglePinTask = useCallback(
            (taskId: string) => setPinnedCalTaskId((curr) => (curr === taskId ? null : taskId)),
            []
        );
        const toggleProjectCollapse = useCallback(
            (projectId: string) =>
                setCollapsedProjects((prev) => ({ ...prev, [projectId]: !prev[projectId] })),
            []
        );
        const handleInteractionLockChange = useCallback((taskId: string, locked: boolean) => {
            setLockedCalTaskId((curr) => (locked ? taskId : curr === taskId ? null : curr));
        }, []);

        const activeCalTaskId =
            pinnedCalTaskId ?? focusedCalTaskId ?? lockedCalTaskId ?? hoveredCalTaskId;

        return (
            <Card className="p-5 space-y-5">
                <div className="flex items-center justify-between gap-3">
                    <h2 className="font-heading text-base font-bold text-[color:var(--text)]">
                        {calendarMonth.toLocaleDateString('en-US', {
                            month: 'long',
                            year: 'numeric',
                        })}
                    </h2>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() =>
                                setCalendarMonth(
                                    new Date(
                                        calendarMonth.getFullYear(),
                                        calendarMonth.getMonth() - 1,
                                        1
                                    )
                                )
                            }
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[8px] border border-[color:var(--border)] hover:bg-[color:var(--soft-surface)] cursor-pointer"
                            aria-label="Previous month"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                const d = new Date();
                                d.setDate(1);
                                setCalendarMonth(d);
                            }}
                            className="px-3 min-h-[36px] rounded-[8px] border border-[color:var(--border)] hover:bg-[color:var(--soft-surface)] text-xs font-semibold cursor-pointer"
                        >
                            Today
                        </button>
                        <button
                            type="button"
                            onClick={() =>
                                setCalendarMonth(
                                    new Date(
                                        calendarMonth.getFullYear(),
                                        calendarMonth.getMonth() + 1,
                                        1
                                    )
                                )
                            }
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[8px] border border-[color:var(--border)] hover:bg-[color:var(--soft-surface)] cursor-pointer"
                            aria-label="Next month"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                        <div
                            key={d}
                            className="py-1.5 text-center text-[0.6875rem] font-mono font-semibold uppercase text-[color:var(--muted)]"
                        >
                            {d}
                        </div>
                    ))}
                    {calendarCells.map((cell) => (
                        <div
                            key={cell.key}
                            className={`min-h-[88px] p-1.5 rounded-[8px] border flex flex-col gap-1 ${
                                cell.dateNum === null
                                    ? 'border-transparent bg-transparent'
                                    : cell.isToday
                                        ? 'border-[color:var(--accent)] bg-[color:var(--status-primary-bg)]'
                                        : 'border-[color:var(--border)] bg-[color:var(--surface)]'
                            }`}
                        >
                            {cell.dateNum !== null && (
                                <>
                                    <span
                                        className={`text-[0.6875rem] font-mono font-bold ${
                                            cell.isToday
                                                ? 'text-[color:var(--accent)]'
                                                : 'text-[color:var(--text)]'
                                        }`}
                                    >
                                        {cell.dateNum}
                                    </span>
                                    <div className="space-y-1">
                                        {cell.tasks.slice(0, 2).map((t) => (
                                            <button
                                                key={`cal-${t.id}`}
                                                type="button"
                                                data-cal-task={t.id}
                                                onMouseEnter={() => {
                                                    if (calHoverTimerRef.current)
                                                        window.clearTimeout(calHoverTimerRef.current);
                                                    calHoverTimerRef.current = window.setTimeout(
                                                        () => setHoveredCalTaskId(t.id),
                                                        75
                                                    );
                                                }}
                                                onMouseLeave={() => {
                                                    if (calHoverTimerRef.current)
                                                        window.clearTimeout(calHoverTimerRef.current);
                                                    calHoverTimerRef.current = window.setTimeout(
                                                        () =>
                                                            setHoveredCalTaskId((curr) =>
                                                                curr === t.id ? null : curr
                                                            ),
                                                        180
                                                    );
                                                }}
                                                onClick={() => {
                                                    const next = pinnedCalTaskId === t.id ? null : t.id;
                                                    setPinnedCalTaskId(next);
                                                    if (next) {
                                                        setCollapsedProjects((prev) => ({
                                                            ...prev,
                                                            [String(t.project.id)]: false,
                                                        }));
                                                        setTimeout(() => {
                                                            document
                                                                .getElementById(`cal-agenda-${t.id}`)
                                                                ?.scrollIntoView({
                                                                    behavior: 'smooth',
                                                                    block: 'nearest',
                                                                });
                                                        }, 60);
                                                    }
                                                }}
                                                className={`w-full text-left px-1.5 py-0.5 rounded border text-[0.6875rem] font-medium truncate cursor-pointer transition-colors ${
                                                    activeCalTaskId === t.id
                                                        ? 'border-[color:var(--accent)] bg-[color:var(--status-primary-bg)] text-[color:var(--text)]'
                                                        : 'bg-[color:var(--soft-surface)] border-[color:var(--border)] hover:border-[color:var(--accent)] text-[color:var(--text)]'
                                                }`}
                                            >
                                                {t.title}
                                            </button>
                                        ))}
                                        {cell.tasks.length > 2 && (
                                            <span className="text-[0.625rem] font-mono text-[color:var(--muted)] block px-1">
                                                +{cell.tasks.length - 2} more
                                            </span>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                    ))}
                </div>

                <MyTasksCalendarAgenda
                    groups={groupedAgenda}
                    collapsedProjects={collapsedProjects}
                    onToggleProjectCollapse={toggleProjectCollapse}
                    activeCalTaskId={activeCalTaskId}
                    pinnedCalTaskId={pinnedCalTaskId}
                    onScheduleHover={scheduleHover}
                    onScheduleUnhover={scheduleUnhover}
                    onFocusTask={focusTask}
                    onBlurTask={blurTask}
                    onTogglePinTask={togglePinTask}
                    onInteractionLockChange={handleInteractionLockChange}
                    safePage={safePage}
                    totalPages={totalPages}
                    totalItems={totalItems}
                    pageSize={pageSize}
                    onPageChange={onPageChange}
                    onPageSizeChange={onPageSizeChange}
                />
            </Card>
        );
    }
);

MyTasksCalendarView.displayName = 'MyTasksCalendarView';

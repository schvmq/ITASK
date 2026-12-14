import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import axios from 'axios';
import { Head, router } from '@inertiajs/react';
import { motion } from 'motion/react';
import { AppLayout, openCreateTaskModal } from '@/Layouts/AppLayout';
import { NumberCounter } from '@/Components/NumberCounter';
import { staggerContainer, surfaceRiseVariant, SPRING_UI } from '@/animations';
import { Search, X, ChevronLeft, ChevronRight, ChevronDown, Calendar } from 'lucide-react';
import { Badge } from '@/Components/Badge';
import { Card } from '@/Components/Card';
import { EmptyState } from '@/Components/EmptyState';
import { Pagination } from '@/Components/Pagination';
import { calculateProgressPercentage } from '@/lib/progress';
import { clearEventPopupCache } from '@/lib/popupCache';
import { MyTask, MyTasksIndexProps } from '@/Components/MyTasks/types';
import { MyTasksListView } from '@/Components/MyTasks/MyTasksListView';
import { MyTasksBoardView } from '@/Components/MyTasks/MyTasksBoardView';
import { InlineTaskPanel } from '@/Components/MyTasks/InlineTaskPanel';

type ViewMode = 'board' | 'list' | 'calendar';
type ScopeMode = 'all' | 'mine';
type DueFilterMode = 'ALL' | 'WITHIN' | 'OVERDUE';

export default function MyTasksIndex({ tasks = [], roleContext }: MyTasksIndexProps) {
    const searchParams =
        typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search)
            : new URLSearchParams();
    const initialStatus = searchParams.get('status') || 'ALL';
    const initialProject = searchParams.get('project') || 'ALL';
    const rawDue = searchParams.get('due');
    const initialDueMode: DueFilterMode =
        rawDue === 'WITHIN' || rawDue === 'OVERDUE' ? rawDue : 'ALL';
    const rawDays = searchParams.get('days');
    const initialDueDays =
        rawDays !== null && /^\d+$/.test(rawDays) ? rawDays : '3';
    const rawView = searchParams.get('view');
    const initialView: ViewMode =
        rawView === 'board' || rawView === 'calendar' || rawView === 'list' ? rawView : 'board';
    const initialSearch = searchParams.get('q') || '';
    const initialScope: ScopeMode =
        searchParams.get('scope') === 'all' ? 'all' : tasks.some((t) => t.is_mine) ? 'mine' : 'all';
    const initialPage = parseInt(searchParams.get('page') || '1', 10);
    const initialSize = parseInt(searchParams.get('size') || '5', 10);

    const [viewMode, setViewMode] = useState<ViewMode>(initialView);
    const [scopeMode, setScopeMode] = useState<ScopeMode>(initialScope);
    const [statusFilter, setStatusFilter] = useState<string>(initialStatus);
    const [projectFilter, setProjectFilter] = useState<string>(initialProject);
    const [dueMode, setDueMode] = useState<DueFilterMode>(initialDueMode);
    const [dueDaysInput, setDueDaysInput] = useState<string>(initialDueDays);
    const [searchTerm, setSearchTerm] = useState<string>(initialSearch);
    const [currentPage, setCurrentPage] = useState<number>(
        Number.isInteger(initialPage) && initialPage > 0 ? initialPage : 1
    );
    const [pageSize, setPageSize] = useState<number>(
        [5, 10, 25].includes(initialSize) ? initialSize : 5
    );

    const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
        const d = new Date();
        d.setDate(1);
        d.setHours(0, 0, 0, 0);
        return d;
    });

    // Calendar inline hover/pin state (zero popup modals)
    const [hoveredCalTaskId, setHoveredCalTaskId] = useState<string | null>(null);
    const [pinnedCalTaskId, setPinnedCalTaskId] = useState<string | null>(null);
    const [focusedCalTaskId, setFocusedCalTaskId] = useState<string | null>(null);
    const [lockedCalTaskId, setLockedCalTaskId] = useState<string | null>(null);
    const calHoverTimerRef = useRef<number | null>(null);

    const [completingTaskIds, setCompletingTaskIds] = useState<Set<string>>(new Set());
    const [locallyCompletedTaskIds, setLocallyCompletedTaskIds] = useState<Set<string>>(new Set());
    const [locallyUncompletedTaskIds, setLocallyUncompletedTaskIds] = useState<Set<string>>(
        new Set()
    );
    const [optimisticStatusMap, setOptimisticStatusMap] = useState<Record<string, string>>({});
    const [boardMoveError, setBoardMoveError] = useState<string | null>(null);
    const [listGateError, setListGateError] = useState<{ task: MyTask; message: string } | null>(
        null
    );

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

    const effectiveTasks = useMemo(
        () =>
            tasks.map((t) =>
                optimisticStatusMap[t.id] ? { ...t, status: optimisticStatusMap[t.id] } : t
            ),
        [tasks, optimisticStatusMap]
    );

    const isTaskCompleted = useCallback(
        (taskId: string, initialStatusStr: string) => {
            const idStr = String(taskId);
            if (optimisticStatusMap[idStr]) {
                return optimisticStatusMap[idStr] === 'Completed';
            }
            if (locallyCompletedTaskIds.has(idStr)) return true;
            if (locallyUncompletedTaskIds.has(idStr)) return false;
            return initialStatusStr === 'Completed';
        },
        [optimisticStatusMap, locallyCompletedTaskIds, locallyUncompletedTaskIds]
    );

    const updateUrlParams = useCallback(
        (
            newView: ViewMode,
            newScope: ScopeMode,
            newStatus: string,
            newProject: string,
            newQuery: string,
            newPage: number,
            newSize: number,
            newDueMode: DueFilterMode = 'ALL',
            newDueDays: string = '3'
        ) => {
            if (typeof window === 'undefined') return;
            const url = new URL(window.location.href);
            if (newView !== 'board') url.searchParams.set('view', newView);
            else url.searchParams.delete('view');
            if (newScope !== 'mine') url.searchParams.set('scope', newScope);
            else url.searchParams.delete('scope');
            if (newStatus !== 'ALL') url.searchParams.set('status', newStatus);
            else url.searchParams.delete('status');
            if (newProject !== 'ALL') url.searchParams.set('project', newProject);
            else url.searchParams.delete('project');
            if (newDueMode !== 'ALL') {
                url.searchParams.set('due', newDueMode);
                if (newDueMode === 'WITHIN' && newDueDays !== '') {
                    url.searchParams.set('days', newDueDays);
                } else {
                    url.searchParams.delete('days');
                }
            } else {
                url.searchParams.delete('due');
                url.searchParams.delete('days');
            }
            if (newQuery) url.searchParams.set('q', newQuery);
            else url.searchParams.delete('q');
            url.searchParams.set('page', String(newPage));
            url.searchParams.set('size', String(newSize));
            window.history.replaceState({}, '', url.toString());
        },
        []
    );

    const handleViewToggle = (mode: ViewMode) => {
        setViewMode(mode);
        setCurrentPage(1);
        updateUrlParams(mode, scopeMode, statusFilter, projectFilter, searchTerm, 1, pageSize, dueMode, dueDaysInput);
    };

    const handleScopeToggle = (scope: ScopeMode) => {
        setScopeMode(scope);
        setCurrentPage(1);
        updateUrlParams(viewMode, scope, statusFilter, projectFilter, searchTerm, 1, pageSize, dueMode, dueDaysInput);
    };

    const handleStatusFilterChange = (status: string) => {
        setStatusFilter(status);
        setCurrentPage(1);
        updateUrlParams(viewMode, scopeMode, status, projectFilter, searchTerm, 1, pageSize, dueMode, dueDaysInput);
    };

    const handleProjectFilterChange = (proj: string) => {
        setProjectFilter(proj);
        setCurrentPage(1);
        updateUrlParams(viewMode, scopeMode, statusFilter, proj, searchTerm, 1, pageSize, dueMode, dueDaysInput);
    };

    const handleDueModeChange = (nextMode: DueFilterMode) => {
        setDueMode(nextMode);
        setCurrentPage(1);
        const nextDays = nextMode === 'WITHIN' && dueDaysInput.trim() === '' ? '3' : dueDaysInput;
        if (nextDays !== dueDaysInput) setDueDaysInput(nextDays);
        updateUrlParams(viewMode, scopeMode, statusFilter, projectFilter, searchTerm, 1, pageSize, nextMode, nextDays);
    };

    const handleDueDaysChange = (raw: string) => {
        const cleaned = raw.replace(/[^\d]/g, '').slice(0, 3);
        setDueDaysInput(cleaned);
        setCurrentPage(1);
        updateUrlParams(viewMode, scopeMode, statusFilter, projectFilter, searchTerm, 1, pageSize, dueMode, cleaned);
    };

    const handleSearchChange = (query: string) => {
        setSearchTerm(query);
        setCurrentPage(1);
        updateUrlParams(viewMode, scopeMode, statusFilter, projectFilter, query, 1, pageSize, dueMode, dueDaysInput);
    };

    const handlePageChange = (page: number) => {
        setCurrentPage(page);
        updateUrlParams(viewMode, scopeMode, statusFilter, projectFilter, searchTerm, page, pageSize, dueMode, dueDaysInput);
    };

    const handlePageSizeChange = (size: number) => {
        setPageSize(size);
        setCurrentPage(1);
        updateUrlParams(viewMode, scopeMode, statusFilter, projectFilter, searchTerm, 1, size, dueMode, dueDaysInput);
    };

    const handleMoveTaskStatus = useCallback(
        async (task: MyTask, targetStatus: string) => {
            const currentStatus = optimisticStatusMap[task.id] || task.status;
            if (currentStatus === targetStatus) return;

            setBoardMoveError(null);

            const canUpdateStatus = task.can?.update === true && (task.can?.updateStatus ?? true);
            if (!canUpdateStatus) {
                setBoardMoveError(`You do not have permission to change the status of "${task.title}".`);
                return;
            }
            if (currentStatus === 'Under Review' && !task.can?.delete) {
                setBoardMoveError(`"${task.title}" is locked while under Committee Chair review.`);
                return;
            }
            if (task.requires_review && currentStatus === 'Completed' && !task.can?.delete) {
                setBoardMoveError(`"${task.title}" has already been approved by the Committee Chair.`);
                return;
            }
            if (task.requires_review && targetStatus === 'Completed' && !task.can?.delete) {
                setBoardMoveError(
                    `"${task.title}" requires Committee Chair review. Drag it to Under Review to submit.`
                );
                return;
            }
            const hasIncompleteChecklist = (task.checklist_items ?? []).some((i) => !i.is_completed);
            if (hasIncompleteChecklist && (targetStatus === 'Completed' || targetStatus === 'Under Review')) {
                setBoardMoveError(
                    `Complete all checklist items inside "${task.title}" before moving it to ${targetStatus}.`
                );
                return;
            }
            if (targetStatus === 'Under Review') {
                if (!task.requires_review && !task.can?.delete) {
                    setBoardMoveError(
                        `"${task.title}" does not require review. Drag it directly to Complete when done.`
                    );
                    return;
                }
                if (task.requires_review && (task.evidences?.length ?? 0) === 0) {
                    setBoardMoveError(
                        `Attach at least 1 Evidence / MOV file inside "${task.title}" before moving to Under Review.`
                    );
                    return;
                }
            }

            setOptimisticStatusMap((prev) => ({ ...prev, [task.id]: targetStatus }));

            const clearOptimistic = () => {
                setOptimisticStatusMap((prev) => {
                    const next = { ...prev };
                    delete next[task.id];
                    return next;
                });
            };

            const baseApiUrl = `/api/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}/tasks/${task.id}`;

            try {
                if (targetStatus === 'Under Review' && task.requires_review) {
                    await axios.post(`${baseApiUrl}/submit`, {});
                } else {
                    await axios.patch(baseApiUrl, { status: targetStatus });
                }
                clearEventPopupCache(task.project.id);
                router.reload({
                    only: ['tasks', 'stats'],
                    onFinish: clearOptimistic,
                });
            } catch (err: any) {
                clearOptimistic();
                const apiErr =
                    err?.response?.data?.errors &&
                    (Object.values(err.response.data.errors).flat()[0] as string | undefined);
                setBoardMoveError(
                    apiErr ||
                        err?.response?.data?.message ||
                        `Unable to move "${task.title}" to ${targetStatus}.`
                );
            }
        },
        [optimisticStatusMap]
    );

    const projectOptions = useMemo(() => {
        const map = new Map<string, string>();
        tasks.forEach((t) => map.set(t.project.id, t.project.title));
        return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
    }, [tasks]);

    const handleToggleTaskCompletion = (task: MyTask) => {
        if (!task.is_mine) return;

        const isDone = isTaskCompleted(task.id, task.status);
        setListGateError(null);

        if (!isDone && task.requires_review && (task.evidences?.length ?? 0) === 0) {
            setListGateError({
                task,
                message: `Attach at least 1 Evidence / MOV file inside "${task.title}" before submitting for review.`,
            });
            return;
        }
        if (!isDone && (task.checklist_items ?? []).some((i) => !i.is_completed)) {
            setListGateError({
                task,
                message: `Complete all checklist items inside "${task.title}" before completing or submitting.`,
            });
            return;
        }
        if (task.status === 'Under Review') {
            setListGateError({
                task,
                message: `"${task.title}" is currently under Committee Chair review.`,
            });
            return;
        }

        if (isDone) {
            setLocallyCompletedTaskIds((prev) => {
                const next = new Set(prev);
                next.delete(task.id);
                return next;
            });
            setLocallyUncompletedTaskIds((prev) => new Set(prev).add(task.id));
        } else {
            setLocallyUncompletedTaskIds((prev) => {
                const next = new Set(prev);
                next.delete(task.id);
                return next;
            });
            setLocallyCompletedTaskIds((prev) => new Set(prev).add(task.id));
        }

        setCompletingTaskIds((prev) => new Set(prev).add(task.id));

        if (!isDone && task.requires_review) {
            router.post(
                `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}/tasks/${task.id}/submit`,
                {},
                {
                    preserveScroll: true,
                    onError: () => {
                        setLocallyCompletedTaskIds((prev) => {
                            const next = new Set(prev);
                            next.delete(task.id);
                            return next;
                        });
                        setLocallyUncompletedTaskIds((prev) => new Set(prev).add(task.id));
                    },
                    onFinish: () => {
                        setCompletingTaskIds((prev) => {
                            const next = new Set(prev);
                            next.delete(task.id);
                            return next;
                        });
                    },
                }
            );
        } else {
            const nextStatus = isDone ? 'In Progress' : 'Completed';
            router.patch(
                `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}/tasks/${task.id}`,
                { status: nextStatus },
                {
                    preserveScroll: true,
                    onError: () => {
                        setLocallyCompletedTaskIds((prev) => {
                            const next = new Set(prev);
                            next.delete(task.id);
                            return next;
                        });
                        setLocallyUncompletedTaskIds((prev) => new Set(prev).add(task.id));
                    },
                    onFinish: () => {
                        setCompletingTaskIds((prev) => {
                            const next = new Set(prev);
                            next.delete(task.id);
                            return next;
                        });
                    },
                }
            );
        }
    };

    const parsedDueDays = useMemo(() => {
        if (dueDaysInput.trim() === '') return null;
        const n = Number.parseInt(dueDaysInput, 10);
        return Number.isFinite(n) && n >= 0 ? n : null;
    }, [dueDaysInput]);

    const filteredTasks = useMemo(() => {
        const todayMidnight = new Date();
        todayMidnight.setHours(0, 0, 0, 0);

        return effectiveTasks.filter((task) => {
            if (scopeMode === 'mine' && !task.is_mine) {
                return false;
            }
            if (projectFilter !== 'ALL' && task.project.id !== projectFilter) {
                return false;
            }

            const isDone = isTaskCompleted(task.id, task.status);
            if (statusFilter !== 'ALL') {
                if (statusFilter === 'ACTIVE' && isDone) return false;
                if (statusFilter === 'Completed' && !isDone) return false;
                if (
                    statusFilter !== 'ACTIVE' &&
                    statusFilter !== 'Completed' &&
                    task.status !== statusFilter
                ) {
                    return false;
                }
            }

            if (dueMode !== 'ALL') {
                if (!task.due_date) return false;
                const dueDate = new Date(`${task.due_date.slice(0, 10)}T00:00:00`);
                if (Number.isNaN(dueDate.getTime())) return false;
                const diffDays = Math.round(
                    (dueDate.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
                );

                if (dueMode === 'OVERDUE') {
                    if (diffDays >= 0 || isDone) return false;
                } else if (dueMode === 'WITHIN' && parsedDueDays !== null) {
                    if (diffDays < 0 || diffDays > parsedDueDays) return false;
                }
            }

            if (searchTerm.trim() !== '') {
                const query = searchTerm.toLowerCase();
                const matchesTask = task.title.toLowerCase().includes(query);
                const matchesAssignee = (task.assignee?.name || '').toLowerCase().includes(query);
                const matchesProject = task.project.title.toLowerCase().includes(query);
                if (!matchesTask && !matchesAssignee && !matchesProject) return false;
            }

            return true;
        });
    }, [effectiveTasks, scopeMode, projectFilter, statusFilter, dueMode, parsedDueDays, searchTerm, isTaskCompleted]);

    const scopedStats = useMemo(() => {
        const scoped = scopeMode === 'mine' ? effectiveTasks.filter((t) => t.is_mine) : effectiveTasks;
        const done = scoped.filter((t) => isTaskCompleted(t.id, t.status)).length;
        return {
            done,
            total: scoped.length,
            pct: calculateProgressPercentage(done, scoped.length),
        };
    }, [effectiveTasks, scopeMode, isTaskCompleted]);

    const totalItems = filteredTasks.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const paginatedTasks = filteredTasks.slice((safePage - 1) * pageSize, safePage * pageSize);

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

    const activeCalTaskId = pinnedCalTaskId ?? focusedCalTaskId ?? lockedCalTaskId ?? hoveredCalTaskId;

    return (
        <AppLayout hidePageHeadingBanner={true} pageKey="my-tasks">
            <Head title="My Tasks" />
            <div className="itask-home-dotfield" aria-hidden="true" />

            <motion.div
                variants={staggerContainer}
                initial="hidden"
                animate="visible"
                className="relative z-10 space-y-5 pt-2"
            >
                {/* ══ 1. Slim Header + View Mode Switcher ══ */}
                <motion.div
                    variants={surfaceRiseVariant}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                    <div>
                        <h1 className="font-heading text-2xl sm:text-[1.75rem] font-bold text-[color:var(--text)] tracking-[-0.03em] leading-tight">
                            My Tasks
                        </h1>
                        <p className="text-[0.84375rem] text-[color:var(--muted)] mt-1 max-w-[72ch]">
                            Drag tasks across status columns or click to expand subtasks and MOV attachments.
                        </p>
                    </div>

                    <div
                        className="bg-[color:var(--surface)] border border-[color:var(--border)] shadow-[var(--shadow-2xs)] rounded-full inline-flex items-center p-1 shrink-0 self-start sm:self-auto"
                        role="tablist"
                        aria-label="Tasks view mode"
                    >
                        {(['board', 'list', 'calendar'] as ViewMode[]).map((mode) => {
                            const active = viewMode === mode;
                            const label =
                                mode === 'board' ? 'Board' : mode === 'list' ? 'List' : 'Calendar';
                            return (
                                <button
                                    key={mode}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => handleViewToggle(mode)}
                                    data-testid={`tasks-${mode}-view-btn`}
                                    className={`relative px-4 min-h-[34px] rounded-full text-[0.78125rem] font-medium transition-colors cursor-pointer ${
                                        active
                                            ? 'text-white dark:text-[#0F171E] font-semibold'
                                            : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                    }`}
                                >
                                    {active && (
                                        <motion.span
                                            layoutId="mytasks-view-pill"
                                            transition={SPRING_UI}
                                            aria-hidden="true"
                                            className="absolute inset-0 rounded-full bg-[#0F171E] dark:bg-[#F3F4F6] pointer-events-none"
                                        />
                                    )}
                                    <span className="relative z-10">{label}</span>
                                </button>
                            );
                        })}
                    </div>
                </motion.div>

                {/* ══ 2. Compact Filter & Progress Toolbar ══ */}
                <motion.div
                    variants={surfaceRiseVariant}
                    className="flex flex-wrap items-center justify-between gap-2.5"
                >
                    <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                        <div
                            className="bg-[color:var(--surface)] border border-[color:var(--border)] shadow-[var(--shadow-2xs)] rounded-full inline-flex items-center p-1 shrink-0"
                            role="tablist"
                            aria-label="Task scope"
                        >
                            <button
                                type="button"
                                role="tab"
                                aria-selected={scopeMode === 'mine'}
                                onClick={() => handleScopeToggle('mine')}
                                className={`relative px-3.5 min-h-[30px] rounded-full text-xs font-medium transition-colors cursor-pointer ${
                                    scopeMode === 'mine'
                                        ? 'text-white dark:text-[#0F171E] font-semibold'
                                        : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                }`}
                            >
                                {scopeMode === 'mine' && (
                                    <motion.span
                                        layoutId="mytasks-scope-pill"
                                        transition={SPRING_UI}
                                        aria-hidden="true"
                                        className="absolute inset-0 rounded-full bg-[#0F171E] dark:bg-[#F3F4F6] pointer-events-none"
                                    />
                                )}
                                <span className="relative z-10">Assigned to me</span>
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={scopeMode === 'all'}
                                onClick={() => handleScopeToggle('all')}
                                className={`relative px-3.5 min-h-[30px] rounded-full text-xs font-medium transition-colors cursor-pointer ${
                                    scopeMode === 'all'
                                        ? 'text-white dark:text-[#0F171E] font-semibold'
                                        : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                }`}
                            >
                                {scopeMode === 'all' && (
                                    <motion.span
                                        layoutId="mytasks-scope-pill"
                                        transition={SPRING_UI}
                                        aria-hidden="true"
                                        className="absolute inset-0 rounded-full bg-[#0F171E] dark:bg-[#F3F4F6] pointer-events-none"
                                    />
                                )}
                                <span className="relative z-10">All team tasks</span>
                            </button>
                        </div>

                        <div className="relative flex-1 min-w-[180px] max-w-xs">
                            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--muted)] pointer-events-none" />
                            <input
                                type="text"
                                placeholder="Search task or assignee..."
                                value={searchTerm}
                                onChange={(e) => handleSearchChange(e.target.value)}
                                className="w-full min-h-[38px] pl-9 pr-7 text-[0.78125rem] bg-[color:var(--surface)] border border-[color:var(--border)] shadow-[var(--shadow-2xs)] rounded-[10px] text-[color:var(--text)] placeholder:text-[color:var(--muted)] focus-visible:outline-2 focus-visible:outline-[color:var(--accent)]"
                            />
                            {searchTerm && (
                                <button
                                    type="button"
                                    onClick={() => handleSearchChange('')}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                    aria-label="Clear search"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>

                        <select
                            value={projectFilter}
                            onChange={(e) => handleProjectFilterChange(e.target.value)}
                            className="min-h-[38px] py-1 px-2.5 text-[0.78125rem] bg-[color:var(--surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] cursor-pointer"
                            aria-label="Filter by event"
                        >
                            <option value="ALL">All events</option>
                            {projectOptions.map((proj) => (
                                <option key={proj.id} value={proj.id}>
                                    {proj.title}
                                </option>
                            ))}
                        </select>

                        <select
                            value={statusFilter}
                            onChange={(e) => handleStatusFilterChange(e.target.value)}
                            className="min-h-[38px] py-1 px-2.5 text-[0.78125rem] bg-[color:var(--surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] cursor-pointer"
                            aria-label="Filter by status"
                        >
                            <option value="ALL">All statuses</option>
                            <option value="ACTIVE">All active</option>
                            <option value="To Do">To Do</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Under Review">Under Review</option>
                            <option value="Returned">Returned</option>
                            <option value="Completed">Completed</option>
                        </select>

                        {/* Due-within N days filter */}
                        <div className="inline-flex items-center min-h-[38px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--surface)] px-2.5 gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                            <select
                                value={dueMode}
                                onChange={(e) => handleDueModeChange(e.target.value as DueFilterMode)}
                                className="py-1 bg-transparent text-[0.78125rem] text-[color:var(--text)] focus:outline-none cursor-pointer"
                                aria-label="Filter by due window"
                            >
                                <option value="ALL">Any due date</option>
                                <option value="WITHIN">Due within N days</option>
                                <option value="OVERDUE">Overdue</option>
                            </select>

                            {dueMode === 'WITHIN' && (
                                <div className="inline-flex items-center gap-1 pl-2 border-l border-[color:var(--border)]">
                                    <input
                                        type="number"
                                        min={0}
                                        max={365}
                                        inputMode="numeric"
                                        value={dueDaysInput}
                                        onChange={(e) => handleDueDaysChange(e.target.value)}
                                        placeholder="3"
                                        aria-label="Days away"
                                        data-testid="due-days-input"
                                        className="w-12 h-7 px-1.5 text-center font-mono text-[0.78125rem] bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[6px] focus-visible:outline-2 focus-visible:outline-[color:var(--accent)]"
                                    />
                                    <span className="text-[0.71875rem] text-[color:var(--muted)] whitespace-nowrap">
                                        {parsedDueDays === 1 ? 'day' : 'days'}
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Compact Glass Completion Pill */}
                    <div
                        className="glass-subtle !rounded-full inline-flex items-center gap-2.5 px-3.5 py-1.5 shrink-0"
                        title={`${scopedStats.done} of ${scopedStats.total} tasks completed`}
                    >
                        <span className="font-mono text-[0.71875rem] font-medium text-[color:var(--muted)] tabular-nums">
                            {scopedStats.done}/{scopedStats.total} done
                        </span>
                        <div className="w-16 h-1.5 rounded-full bg-[color:var(--soft-surface)] overflow-hidden">
                            <div
                                className="h-full rounded-full bg-[color:var(--status-success)] transition-all duration-300"
                                style={{ width: `${scopedStats.pct}%` }}
                            />
                        </div>
                        <NumberCounter
                            value={scopedStats.pct}
                            suffix="%"
                            className="text-[0.6875rem] font-semibold text-[color:var(--text)]"
                        />
                    </div>
                </motion.div>

                {/* ══ 3. Active Mode Content ══ */}
                <motion.div variants={surfaceRiseVariant}>
                {totalItems === 0 ? (
                    <Card className="py-10">
                        <EmptyState
                            className="border-0 bg-transparent p-0 shadow-none"
                            title={tasks.length === 0 ? 'No tasks assigned yet' : 'No tasks found'}
                            description={
                                tasks.length === 0
                                    ? 'Tasks assigned to you or your committees will appear here.'
                                    : 'No tasks matched your active search or filters.'
                            }
                            actionLabel={
                                tasks.length > 0 &&
                                (searchTerm ||
                                    projectFilter !== 'ALL' ||
                                    statusFilter !== 'ALL' ||
                                    dueMode !== 'ALL')
                                    ? 'Reset filters'
                                    : undefined
                            }
                            onAction={() => {
                                setScopeMode('all');
                                setStatusFilter('ALL');
                                setProjectFilter('ALL');
                                setDueMode('ALL');
                                setDueDaysInput('3');
                                setSearchTerm('');
                                updateUrlParams(viewMode, 'all', 'ALL', 'ALL', '', 1, pageSize, 'ALL', '3');
                            }}
                        />
                    </Card>
                ) : viewMode === 'board' ? (
                    <MyTasksBoardView
                        tasks={filteredTasks}
                        isTaskCompleted={isTaskCompleted}
                        onMoveTaskStatus={handleMoveTaskStatus}
                        moveError={boardMoveError}
                        onDismissMoveError={() => setBoardMoveError(null)}
                        onAddTask={roleContext !== 'member' ? () => openCreateTaskModal() : undefined}
                    />
                ) : viewMode === 'calendar' ? (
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

                        {/* Inline Expandable Calendar Task Agenda (Zero Modal) */}
                        <div className="pt-4 border-t border-[color:var(--border)] space-y-2">
                            <div className="divide-y divide-[color:var(--border)]">
                                {paginatedTasks.map((t) => {
                                    const isExpanded = activeCalTaskId === t.id;
                                    const isPinned = pinnedCalTaskId === t.id;
                                    return (
                                        <div
                                            key={`cal-row-${t.id}`}
                                            id={`cal-agenda-${t.id}`}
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
                                            onFocusCapture={() => setFocusedCalTaskId(t.id)}
                                            onBlurCapture={(e) => {
                                                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                                                    setFocusedCalTaskId((curr) =>
                                                        curr === t.id ? null : curr
                                                    );
                                                }
                                            }}
                                            className={`py-2.5 px-2.5 rounded-[8px] transition-colors ${
                                                isExpanded ? 'bg-[color:var(--soft-surface)]/50' : ''
                                            }`}
                                        >
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setPinnedCalTaskId((curr) =>
                                                        curr === t.id ? null : t.id
                                                    )
                                                }
                                                className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                                            >
                                                <div className="flex items-center gap-2 min-w-0">
                                                    {isExpanded ? (
                                                        <ChevronDown className="w-3.5 h-3.5 text-[color:var(--accent)] shrink-0" />
                                                    ) : (
                                                        <ChevronRight className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                                    )}
                                                    <div className="min-w-0">
                                                        <p className="text-[0.8125rem] font-semibold text-[color:var(--text)] truncate">
                                                            {t.title}
                                                        </p>
                                                        <p className="text-[0.71875rem] text-[color:var(--muted)] truncate">
                                                            {t.project.title} · {t.committee.name}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    {t.status === 'Returned' && (
                                                        <Badge variant="danger">Returned</Badge>
                                                    )}
                                                    <span className="font-mono text-[0.6875rem] text-[color:var(--muted)]">
                                                        {t.due_date_formatted || t.due_date || 'No date'}
                                                    </span>
                                                    {isPinned && (
                                                        <X className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                    )}
                                                </div>
                                            </button>

                                            {isExpanded && (
                                                <div className="mt-2">
                                                    <InlineTaskPanel
                                                        task={t}
                                                        onInteractionLockChange={(locked) => {
                                                            setLockedCalTaskId((curr) =>
                                                                locked
                                                                    ? t.id
                                                                    : curr === t.id
                                                                        ? null
                                                                        : curr
                                                            );
                                                        }}
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="pt-2.5 border-t border-[color:var(--border)] w-full">
                                <Pagination
                                    compact
                                    currentPage={safePage}
                                    totalPages={totalPages}
                                    totalItems={totalItems}
                                    pageSize={pageSize}
                                    onPageChange={handlePageChange}
                                    onPageSizeChange={handlePageSizeChange}
                                    pageSizeOptions={[5, 10, 25]}
                                />
                            </div>
                        </div>
                    </Card>
                ) : (
                    <MyTasksListView
                        tasks={paginatedTasks}
                        completingTaskIds={completingTaskIds}
                        isTaskCompleted={isTaskCompleted}
                        onToggleTaskCompletion={handleToggleTaskCompletion}
                        listGateError={listGateError}
                        onDismissGateError={() => setListGateError(null)}
                        safePage={safePage}
                        totalPages={totalPages}
                        totalItems={totalItems}
                        pageSize={pageSize}
                        onPageChange={handlePageChange}
                        onPageSizeChange={handlePageSizeChange}
                    />
                )}
                </motion.div>
            </motion.div>
        </AppLayout>
    );
}

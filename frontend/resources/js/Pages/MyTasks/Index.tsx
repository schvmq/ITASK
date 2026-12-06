import React, { useState, useMemo, useCallback } from 'react';
import { Head, router } from '@inertiajs/react';
import { AppLayout, openCreateTaskModal, openTaskPopup } from '@/Layouts/AppLayout';
import {
    Search,
    X,
    ChevronLeft,
    ChevronRight,
} from 'lucide-react';
import { Button } from '@/Components/Button';
import { Badge } from '@/Components/Badge';
import { Card } from '@/Components/Card';
import { Modal } from '@/Components/Modal';
import { EmptyState } from '@/Components/EmptyState';
import { Pagination } from '@/Components/Pagination';
import { StatusProgressBar } from '@/Components/StatusProgressBar';
import { calculateProgressPercentage } from '@/lib/progress';
import { MyTask, MyTasksIndexProps } from '@/Components/MyTasks/types';
import { MyTasksListView } from '@/Components/MyTasks/MyTasksListView';
import { MyTasksBoardView } from '@/Components/MyTasks/MyTasksBoardView';

type ViewMode = 'board' | 'list' | 'calendar';
type ScopeMode = 'all' | 'mine';

export default function MyTasksIndex({ tasks = [], roleContext }: MyTasksIndexProps) {
    const searchParams =
        typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search)
            : new URLSearchParams();
    const initialStatus = searchParams.get('status') || 'ALL';
    const initialProject = searchParams.get('project') || 'ALL';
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

    const [completingTaskIds, setCompletingTaskIds] = useState<Set<string>>(new Set());
    const [locallyCompletedTaskIds, setLocallyCompletedTaskIds] = useState<Set<string>>(new Set());
    const [locallyUncompletedTaskIds, setLocallyUncompletedTaskIds] = useState<Set<string>>(
        new Set()
    );
    const [listGateError, setListGateError] = useState<{ task: MyTask; message: string } | null>(
        null
    );
    const [taskPendingUncomplete, setTaskPendingUncomplete] = useState<MyTask | null>(null);

    const isTaskCompleted = useCallback(
        (taskId: string, initialStatusStr: string) => {
            const idStr = String(taskId);
            if (locallyCompletedTaskIds.has(idStr)) return true;
            if (locallyUncompletedTaskIds.has(idStr)) return false;
            return initialStatusStr === 'Completed';
        },
        [locallyCompletedTaskIds, locallyUncompletedTaskIds]
    );

    const openInCenteredPopup = useCallback((task: MyTask) => {
        openTaskPopup({
            id: task.id,
            title: task.title,
            description: task.description,
            status: task.status,
            priority: task.priority,
            due_date: task.due_date,
            due_date_formatted: task.due_date_formatted,
            requires_review: task.requires_review,
            project: task.project,
            committee: task.committee,
            activity: task.activity,
            assignee: task.assignee,
            checklist_items: task.checklist_items,
            evidences: task.evidences?.map((e) => ({
                id: e.id,
                original_name: e.original_name,
                remarks: e.remarks,
            })),
            can: task.can,
        });
    }, []);

    const updateUrlParams = useCallback(
        (
            newView: ViewMode,
            newScope: ScopeMode,
            newStatus: string,
            newProject: string,
            newQuery: string,
            newPage: number,
            newSize: number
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
        updateUrlParams(mode, scopeMode, statusFilter, projectFilter, searchTerm, 1, pageSize);
    };

    const handleScopeToggle = (scope: ScopeMode) => {
        setScopeMode(scope);
        setCurrentPage(1);
        updateUrlParams(viewMode, scope, statusFilter, projectFilter, searchTerm, 1, pageSize);
    };

    const handleStatusFilterChange = (status: string) => {
        setStatusFilter(status);
        setCurrentPage(1);
        updateUrlParams(viewMode, scopeMode, status, projectFilter, searchTerm, 1, pageSize);
    };

    const handleProjectFilterChange = (proj: string) => {
        setProjectFilter(proj);
        setCurrentPage(1);
        updateUrlParams(viewMode, scopeMode, statusFilter, proj, searchTerm, 1, pageSize);
    };

    const handleSearchChange = (query: string) => {
        setSearchTerm(query);
        setCurrentPage(1);
        updateUrlParams(viewMode, scopeMode, statusFilter, projectFilter, query, 1, pageSize);
    };

    const handlePageChange = (page: number) => {
        setCurrentPage(page);
        updateUrlParams(viewMode, scopeMode, statusFilter, projectFilter, searchTerm, page, pageSize);
    };

    const handlePageSizeChange = (size: number) => {
        setPageSize(size);
        setCurrentPage(1);
        updateUrlParams(viewMode, scopeMode, statusFilter, projectFilter, searchTerm, 1, size);
    };

    const projectOptions = useMemo(() => {
        const map = new Map<string, string>();
        tasks.forEach((t) => map.set(t.project.id, t.project.title));
        return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
    }, [tasks]);

    const handleToggleTaskCompletion = (task: MyTask, confirmedUncomplete = false) => {
        if (!task.is_mine) {
            openInCenteredPopup(task);
            return;
        }

        const isDone = isTaskCompleted(task.id, task.status);
        setListGateError(null);

        if (!isDone && task.requires_review && (task.evidences?.length ?? 0) === 0) {
            setListGateError({
                task,
                message: `Attach at least 1 Evidence / MOV file inside "${task.title}" before submitting for review.`,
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
        if (isDone && !confirmedUncomplete) {
            setTaskPendingUncomplete(task);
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

    const filteredTasks = useMemo(() => {
        return tasks.filter((task) => {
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

            if (searchTerm.trim() !== '') {
                const query = searchTerm.toLowerCase();
                const matchesTask = task.title.toLowerCase().includes(query);
                const matchesCommittee = task.committee.name.toLowerCase().includes(query);
                const matchesProject = task.project.title.toLowerCase().includes(query);
                const matchesAssignee = (task.assignee?.name || '').toLowerCase().includes(query);
                if (!matchesTask && !matchesCommittee && !matchesProject && !matchesAssignee) {
                    return false;
                }
            }

            return true;
        });
    }, [tasks, scopeMode, projectFilter, statusFilter, searchTerm, isTaskCompleted]);

    const totalItems = filteredTasks.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safePage = Math.min(currentPage, Math.max(1, totalPages));

    const paginatedTasks = useMemo(() => {
        if (viewMode === 'board') return filteredTasks;
        const start = (safePage - 1) * pageSize;
        return filteredTasks.slice(start, start + pageSize);
    }, [filteredTasks, safePage, pageSize, viewMode]);

    // Month grid cells for Calendar view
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

        for (let day = 1; day <= daysInMonth; day++) {
            const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            cells.push({
                key: iso,
                dateNum: day,
                iso,
                isToday: iso === todayIso,
                tasks: filteredTasks.filter((t) => t.due_date === iso),
            });
        }

        return cells;
    }, [calendarMonth, filteredTasks]);

    return (
        <AppLayout hidePageHeadingBanner={true} pageKey="my-tasks">
            <Head title="My Tasks" />

            <div className="space-y-5">
                {/* ══ 1. Clean Header + Board | List | Calendar Segmented Pill ══ */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h1 className="font-heading text-[26px] font-bold text-[color:var(--text)] tracking-tight leading-tight">
                            My Tasks
                        </h1>
                        <p className="text-[13.5px] text-[color:var(--muted)] mt-1">
                            Assign and track tasks across committee members and deliverables.
                        </p>
                    </div>

                    <div
                        className="inline-flex items-center p-1 rounded-[8px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] shrink-0 self-start sm:self-auto"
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
                                    className={`px-3.5 min-h-[34px] rounded-[6px] text-[13px] font-medium transition-colors cursor-pointer ${
                                        active
                                            ? 'bg-[color:var(--surface)] text-[color:var(--text)] font-semibold border border-[color:var(--border)]'
                                            : 'text-[color:var(--muted)] hover:text-[color:var(--text)] border border-transparent'
                                    }`}
                                >
                                    {label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* ══ Task Progress & Status Summary Strip ══ */}
                {(() => {
                    const scoped = scopeMode === 'mine' ? tasks.filter((t) => t.is_mine) : tasks;
                    const todoCount = scoped.filter((t) => t.status === 'To Do' && !isTaskCompleted(t.id, t.status)).length;
                    const inProgCount = scoped.filter((t) => (t.status === 'In Progress' || t.status === 'Returned') && !isTaskCompleted(t.id, t.status)).length;
                    const reviewCount = scoped.filter((t) => t.status === 'Under Review' && !isTaskCompleted(t.id, t.status)).length;
                    const doneCount = scoped.filter((t) => isTaskCompleted(t.id, t.status)).length;
                    const pct = calculateProgressPercentage(doneCount, scoped.length);

                    return (
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                            {[
                                { label: 'To Do', count: todoCount, dot: 'bg-[#64748B]', filter: 'To Do' },
                                { label: 'In Progress', count: inProgCount, dot: 'bg-[#C94A0C]', filter: 'In Progress' },
                                { label: 'Under Review', count: reviewCount, dot: 'bg-[#1D4ED8]', filter: 'Under Review' },
                                { label: 'Completed', count: doneCount, dot: 'bg-[#126B46]', filter: 'Completed' },
                            ].map((stat) => (
                                <button
                                    key={stat.label}
                                    type="button"
                                    onClick={() => handleStatusFilterChange(statusFilter === stat.filter ? 'ALL' : stat.filter)}
                                    className={`p-3 rounded-[10px] border text-left transition-[border-color,background-color] cursor-pointer flex items-center justify-between gap-2 ${
                                        statusFilter === stat.filter
                                            ? 'border-[color:var(--accent)] bg-[#FFF8F4]'
                                            : 'border-[color:var(--border)] bg-[color:var(--surface)] hover:border-[color:var(--border-strong)]'
                                    }`}
                                >
                                    <div>
                                        <p className="text-[11.5px] font-medium text-[color:var(--muted)]">{stat.label}</p>
                                        <p className="font-heading text-[20px] font-semibold text-[color:var(--text)] tabular-nums leading-tight mt-0.5">
                                            {stat.count}
                                        </p>
                                    </div>
                                    <span className={`w-2.5 h-2.5 rounded-full ${stat.dot} shrink-0`} aria-hidden="true" />
                                </button>
                            ))}

                            <div className="col-span-2 sm:col-span-3 lg:col-span-1 p-3 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--surface)] flex flex-col justify-between gap-1.5">
                                <StatusProgressBar
                                    progress={pct}
                                    isCompleted={scoped.length > 0 && doneCount >= scoped.length}
                                    size="sm"
                                    showLabel
                                    showBadge
                                    labelText={`${doneCount}/${scoped.length} done`}
                                    ariaLabel="Task completion percentage"
                                />
                            </div>
                        </div>
                    );
                })()}

                {/* ══ 2. Single Clean Filter Row ══ */}
                <div className="flex flex-wrap items-center gap-2.5">
                    <div
                        className="inline-flex items-center p-1 rounded-[8px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] shrink-0"
                        role="tablist"
                        aria-label="Task scope"
                    >
                        <button
                            type="button"
                            role="tab"
                            aria-selected={scopeMode === 'mine'}
                            onClick={() => handleScopeToggle('mine')}
                            className={`px-3 min-h-[34px] rounded-[6px] text-[12.5px] font-medium transition-colors cursor-pointer ${
                                scopeMode === 'mine'
                                    ? 'bg-[color:var(--surface)] text-[color:var(--text)] font-semibold border border-[color:var(--border)]'
                                    : 'text-[color:var(--muted)] hover:text-[color:var(--text)] border border-transparent'
                            }`}
                        >
                            Assigned to me
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={scopeMode === 'all'}
                            onClick={() => handleScopeToggle('all')}
                            className={`px-3 min-h-[34px] rounded-[6px] text-[12.5px] font-medium transition-colors cursor-pointer ${
                                scopeMode === 'all'
                                    ? 'bg-[color:var(--surface)] text-[color:var(--text)] font-semibold border border-[color:var(--border)]'
                                    : 'text-[color:var(--muted)] hover:text-[color:var(--text)] border border-transparent'
                            }`}
                        >
                            All team tasks
                        </button>
                    </div>

                    <div className="relative flex-1 min-w-[200px] max-w-xs">
                        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--muted)] pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Search task or assignee..."
                            value={searchTerm}
                            onChange={(e) => handleSearchChange(e.target.value)}
                            className="w-full min-h-[40px] pl-8 pr-8 text-[13px] bg-[color:var(--surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] placeholder:text-[color:var(--muted)] focus-visible:outline-2 focus-visible:outline-[color:var(--accent)]"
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
                        className="min-h-[40px] py-1.5 px-3 text-[13px] bg-[color:var(--surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] cursor-pointer"
                        aria-label="Filter by event"
                    >
                        <option value="ALL">All events</option>
                        {projectOptions.map((proj) => (
                            <option key={proj.id} value={proj.id}>
                                {proj.title}
                            </option>
                        ))}
                    </select>

                    {viewMode !== 'board' && (
                        <select
                            value={statusFilter}
                            onChange={(e) => handleStatusFilterChange(e.target.value)}
                            className="min-h-[40px] py-1.5 px-3 text-[13px] bg-[color:var(--surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] cursor-pointer"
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
                    )}
                </div>

                {/* ══ 3. Active Mode Content ══ */}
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
                                (searchTerm || projectFilter !== 'ALL' || statusFilter !== 'ALL')
                                    ? 'Reset filters'
                                    : undefined
                            }
                            onAction={() => {
                                setScopeMode('all');
                                setStatusFilter('ALL');
                                setProjectFilter('ALL');
                                setSearchTerm('');
                                updateUrlParams(viewMode, 'all', 'ALL', 'ALL', '', 1, pageSize);
                            }}
                        />
                    </Card>
                ) : viewMode === 'board' ? (
                    <MyTasksBoardView
                        tasks={filteredTasks}
                        isTaskCompleted={isTaskCompleted}
                        onSelectTask={openInCenteredPopup}
                        onAddTask={roleContext !== 'member' ? () => openCreateTaskModal() : undefined}
                    />
                ) : viewMode === 'calendar' ? (
                    <Card className="p-5 space-y-5">
                        <div className="flex items-center justify-between gap-3">
                            <h2 className="font-heading text-[16px] font-bold text-[color:var(--text)]">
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
                                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-[8px] border border-[color:var(--border)] hover:bg-[color:var(--soft-surface)] cursor-pointer"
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
                                    className="px-3 min-h-[38px] rounded-[8px] border border-[color:var(--border)] hover:bg-[color:var(--soft-surface)] text-[12px] font-semibold cursor-pointer"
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
                                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-[8px] border border-[color:var(--border)] hover:bg-[color:var(--soft-surface)] cursor-pointer"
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
                                    className="py-1.5 text-center text-[11px] font-mono font-semibold uppercase text-[color:var(--muted)]"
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
                                                className={`text-[11px] font-mono font-bold ${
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
                                                        onClick={() => openInCenteredPopup(t)}
                                                        className="w-full text-left px-1.5 py-0.5 rounded bg-[color:var(--soft-surface)] border border-[color:var(--border)] hover:border-[color:var(--accent)] text-[11px] font-medium text-[color:var(--text)] truncate cursor-pointer"
                                                    >
                                                        {t.title}
                                                    </button>
                                                ))}
                                                {cell.tasks.length > 2 && (
                                                    <span className="text-[10px] font-mono text-[color:var(--muted)] block px-1">
                                                        +{cell.tasks.length - 2} more
                                                    </span>
                                                )}
                                            </div>
                                        </>
                                    )}
                                </div>
                            ))}
                        </div>

                        <div className="pt-4 border-t border-[color:var(--border)] space-y-2">
                            <div className="divide-y divide-[color:var(--border)]">
                                {paginatedTasks.map((t) => (
                                    <button
                                        key={`cal-row-${t.id}`}
                                        type="button"
                                        onClick={() => openInCenteredPopup(t)}
                                        className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[color:var(--soft-surface)]/50 px-2 rounded-[6px] cursor-pointer"
                                    >
                                        <div className="min-w-0">
                                            <p className="text-[13px] font-semibold text-[color:var(--text)] truncate">
                                                {t.title}
                                            </p>
                                            <p className="text-[11.5px] text-[color:var(--muted)] truncate">
                                                {t.project.title} · {t.committee.name}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            {t.status === 'Returned' && (
                                                <Badge variant="danger">Returned</Badge>
                                            )}
                                            <span className="font-mono text-[11px] text-[color:var(--muted)]">
                                                {t.due_date_formatted || t.due_date || 'No date'}
                                            </span>
                                        </div>
                                    </button>
                                ))}
                            </div>

                            <div className="pt-2 flex justify-center">
                                <Pagination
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
                        onSelectTask={openInCenteredPopup}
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
            </div>

            <Modal
                isOpen={Boolean(taskPendingUncomplete)}
                onClose={() => setTaskPendingUncomplete(null)}
                title="Reopen Completed Task?"
                description="Confirm moving this completed task back to In Progress."
                maxWidth="md"
            >
                {taskPendingUncomplete && (
                    <div className="space-y-4 pt-1">
                        <p className="text-[13px] text-[color:var(--text)] leading-relaxed">
                            Are you sure you want to uncheck{' '}
                            <span className="font-semibold">"{taskPendingUncomplete.title}"</span>{' '}
                            and mark it as <span className="font-semibold">In Progress</span>?
                        </p>
                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[color:var(--border)]">
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => setTaskPendingUncomplete(null)}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={() => {
                                    const targetTask = taskPendingUncomplete;
                                    setTaskPendingUncomplete(null);
                                    handleToggleTaskCompletion(targetTask, true);
                                }}
                            >
                                Yes, Reopen Task
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>
        </AppLayout>
    );
}

import React, { useEffect, useMemo, useState } from 'react';
import { Link, useForm } from '@inertiajs/react';
import { Card } from '@/Components/Card';
import { FilterPopover } from '@/Components/FilterPopover';
import { InputError } from '@/Components/InputError';
import { Pagination } from '@/Components/Pagination';
import { Calendar, FileText, LayoutGrid, LayoutList, ListTodo, Plus, X } from 'lucide-react';
import { getProgressBarGradient } from '@/lib/progress';
import {
    buildProgressFilterOptions,
    matchesMultiProgress,
    PROGRESS_SORT_OPTIONS,
    resolveEffectiveProgressSort,
    sortByProgressOrder,
    sortByStatusPriority,
    type ProgressSortOrder,
} from '@/lib/filters';
import { getActivityStatusBadge, getActivityStatusDot, type CommitteeData } from './types';

interface DeliverablesTabProps {
    projectId: string;
    committee: CommitteeData;
    openAddTrigger?: number;
}

/**
 * Committee Deliverables tab with list/card view switch, multi-criteria filtering,
 * progress sort, inline deliverable creation, and pagination.
 */
export default function DeliverablesTab({ projectId, committee, openAddTrigger = 0 }: DeliverablesTabProps) {
    const [deliverablesViewMode, setDeliverablesViewMode] = useState<'list' | 'cards'>('list');
    const [deliverableStatusFilter, setDeliverableStatusFilter] = useState<string[]>([]);
    const [deliverableProgressFilter, setDeliverableProgressFilter] = useState<string[]>([]);
    const [deliverableProgressSort, setDeliverableProgressSort] = useState<ProgressSortOrder>('all');
    const [deliverablesPage, setDeliverablesPage] = useState(1);
    const [deliverablesPageSize, setDeliverablesPageSize] = useState(5);
    const [isInlineAddingActivity, setIsInlineAddingActivity] = useState(false);

    const {
        data: activityData,
        setData: setActivityData,
        post: submitCreateActivity,
        processing: activityProcessing,
        errors: activityErrors,
        reset: resetActivityForm,
        clearErrors: clearActivityErrors,
    } = useForm({
        title: '',
        description: '',
        start_date: '',
        due_date: '',
        required_skill_ids: [] as number[],
    });

    useEffect(() => {
        if (openAddTrigger > 0) {
            resetActivityForm();
            clearActivityErrors();
            setIsInlineAddingActivity(true);
        }
    }, [openAddTrigger]);

    useEffect(() => {
        setDeliverablesPage(1);
    }, [deliverableStatusFilter, deliverableProgressFilter, deliverableProgressSort]);

    const filteredDeliverables = useMemo(() => {
        const list = (committee?.activities || []).filter((act) => {
            if (deliverableStatusFilter.length > 0 && !deliverableStatusFilter.includes(act.status)) {
                return false;
            }
            if (!matchesMultiProgress(act.progress, deliverableProgressFilter)) {
                return false;
            }
            return true;
        });
        const order = resolveEffectiveProgressSort(deliverableProgressSort, deliverableProgressFilter);
        if (order) {
            return sortByProgressOrder(list, (a) => a.progress, order, (a) => a.title);
        }
        return sortByStatusPriority(list);
    }, [committee?.activities, deliverableStatusFilter, deliverableProgressFilter, deliverableProgressSort]);

    const totalFilteredDeliverables = filteredDeliverables.length;
    const totalDeliverablesPages = Math.max(1, Math.ceil(totalFilteredDeliverables / deliverablesPageSize));
    const safeDeliverablesPage = Math.min(deliverablesPage, totalDeliverablesPages);
    const paginatedDeliverables = useMemo(() => {
        const start = (safeDeliverablesPage - 1) * deliverablesPageSize;
        return filteredDeliverables.slice(start, start + deliverablesPageSize);
    }, [filteredDeliverables, safeDeliverablesPage, deliverablesPageSize]);

    const handleOpenInlineCreateActivity = () => {
        resetActivityForm();
        clearActivityErrors();
        setIsInlineAddingActivity(true);
    };

    const handleCreateActivitySubmit = (e: React.FormEvent) => {
        e.preventDefault();
        submitCreateActivity(
            `/projects/${projectId}/committees/${committee.id}/activities`,
            {
                preserveScroll: true,
                onSuccess: () => {
                    setIsInlineAddingActivity(false);
                    resetActivityForm();
                },
            }
        );
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-[0.9375rem] font-bold text-slate-900 dark:text-slate-100">
                        Deliverables ({(committee.activities || []).length})
                    </h2>
                    {(committee.activities || []).length > 0 && (
                        <>
                            <div
                                role="group"
                                aria-label="Deliverables layout view"
                                className="inline-flex items-center rounded-[8px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] p-0.5"
                            >
                                <button
                                    type="button"
                                    onClick={() => setDeliverablesViewMode('list')}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer ${
                                        deliverablesViewMode === 'list'
                                            ? 'bg-[color:var(--primary)] text-white'
                                            : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                    }`}
                                >
                                    <LayoutList className="w-3.5 h-3.5" />
                                    <span>List</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setDeliverablesViewMode('cards')}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer ${
                                        deliverablesViewMode === 'cards'
                                            ? 'bg-[color:var(--primary)] text-white'
                                            : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                    }`}
                                >
                                    <LayoutGrid className="w-3.5 h-3.5" />
                                    <span>Cards</span>
                                </button>
                            </div>

                            <FilterPopover
                                label="Filter"
                                onReset={() => {
                                    setDeliverableStatusFilter([]);
                                    setDeliverableProgressFilter([]);
                                    setDeliverableProgressSort('all');
                                }}
                                groups={[
                                    {
                                        key: 'status',
                                        label: 'Status',
                                        values: deliverableStatusFilter,
                                        onMultiChange: setDeliverableStatusFilter,
                                        options: [
                                            { value: 'all', label: 'All Status', count: (committee.activities || []).length },
                                            ...(['Completed', 'Under Review', 'In Progress', 'To Do'] as const).map((st) => ({
                                                value: st,
                                                label: st,
                                                count: (committee.activities || []).filter((a) => a.status === st).length,
                                                dotClassName: getActivityStatusDot(st),
                                            })),
                                        ],
                                    },
                                    {
                                        key: 'progress',
                                        label: 'Progress',
                                        values: deliverableProgressFilter,
                                        onMultiChange: setDeliverableProgressFilter,
                                        options: buildProgressFilterOptions(committee.activities || [], (a) => a.progress ?? 0),
                                    },
                                    {
                                        key: 'progress-sort',
                                        label: 'Sort Progress',
                                        multiple: false,
                                        value: deliverableProgressSort,
                                        onChange: (val) => setDeliverableProgressSort((val as ProgressSortOrder) || 'all'),
                                        options: PROGRESS_SORT_OPTIONS,
                                    },
                                ]}
                            />
                        </>
                    )}
                </div>
            </div>

            {committee.can?.createActivity && (
                isInlineAddingActivity ? (
                    <form
                        onSubmit={handleCreateActivitySubmit}
                        className="rounded-[12px] border-2 border-slate-800 dark:border-slate-400 bg-[color:var(--card)] p-4 shadow-sm space-y-3"
                    >
                        <div className="flex items-center gap-2">
                            <input
                                type="text"
                                value={activityData.title}
                                onChange={(e) => setActivityData('title', e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Escape' && !activityProcessing) {
                                        setIsInlineAddingActivity(false);
                                    }
                                }}
                                placeholder="Deliverable Name..."
                                autoFocus
                                required
                                className="itask-borderless-input flex-1 min-w-0 bg-transparent text-sm font-semibold text-[color:var(--text)] placeholder:text-[color:var(--muted)]"
                            />
                            <button
                                type="submit"
                                disabled={activityProcessing || !activityData.title.trim()}
                                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                                    activityData.title.trim() && !activityProcessing
                                        ? 'bg-[color:var(--primary)] text-white hover:opacity-90 shadow-2xs'
                                        : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)] cursor-not-allowed'
                                }`}
                            >
                                <span>{activityProcessing ? 'Saving...' : 'Save ↵'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => !activityProcessing && setIsInlineAddingActivity(false)}
                                aria-label="Cancel adding deliverable"
                                className="p-1.5 rounded-lg text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer shrink-0"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <InputError message={activityErrors.title} />

                        <div className="space-y-2 pt-1 text-xs">
                            <div className="flex flex-wrap items-center gap-2 text-[color:var(--muted)]">
                                <Calendar className="w-3.5 h-3.5 shrink-0" />
                                <input
                                    type="date"
                                    aria-label="Start Date"
                                    value={activityData.start_date}
                                    onChange={(e) => setActivityData('start_date', e.target.value)}
                                    className="itask-borderless-input bg-transparent text-xs text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] rounded px-1.5 py-1 cursor-pointer"
                                />
                                <span className="text-[color:var(--muted)]">→</span>
                                <input
                                    type="date"
                                    aria-label="Target Due Date"
                                    value={activityData.due_date}
                                    onChange={(e) => setActivityData('due_date', e.target.value)}
                                    className="itask-borderless-input bg-transparent text-xs text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] rounded px-1.5 py-1 cursor-pointer"
                                />
                            </div>
                            <InputError message={activityErrors.start_date || activityErrors.due_date} />

                            <div className="flex items-start gap-2 text-[color:var(--muted)] pt-0.5">
                                <FileText className="w-3.5 h-3.5 shrink-0 mt-1" />
                                <textarea
                                    rows={1}
                                    value={activityData.description}
                                    onChange={(e) => {
                                        setActivityData('description', e.target.value);
                                        e.currentTarget.style.height = 'auto';
                                        e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                                    }}
                                    placeholder="Add description..."
                                    className="itask-borderless-input w-full bg-transparent text-xs text-[color:var(--text)] placeholder:text-[color:var(--muted)] resize-none overflow-hidden leading-relaxed py-0.5"
                                />
                            </div>
                            <InputError message={activityErrors.description} />
                        </div>
                    </form>
                ) : (
                    <button
                        type="button"
                        onClick={handleOpenInlineCreateActivity}
                        className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-[12px] text-[0.8125rem] font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--card)] border border-[color:var(--border)] bg-[color:var(--card)]/70 transition-colors cursor-pointer"
                    >
                        <Plus className="w-4 h-4" />
                        <span>Add Deliverable</span>
                    </button>
                )
            )}

            {committee.activities && committee.activities.length > 0 ? (
                filteredDeliverables.length === 0 ? (
                    <Card padding="none" className="p-6 text-center space-y-2">
                        <p className="text-sm font-semibold text-[color:var(--text)]">No matching deliverables</p>
                        <p className="text-xs text-[color:var(--muted)]">
                            No deliverables match the selected status or progress filter.
                        </p>
                        <button
                            type="button"
                            onClick={() => {
                                setDeliverableStatusFilter([]);
                                setDeliverableProgressFilter([]);
                                setDeliverableProgressSort('all');
                            }}
                            className="text-xs font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                        >
                            Reset filters
                        </button>
                    </Card>
                ) : deliverablesViewMode === 'list' ? (
                    <Card padding="none" className="divide-y divide-[color:var(--border)] overflow-hidden">
                        {paginatedDeliverables.map((act) => {
                            const assignedName =
                                act.assignee_names && act.assignee_names.length > 0
                                    ? act.assignee_names.join(', ')
                                    : 'Unassigned';
                            const actVal = Math.round(act.progress ?? 0);
                            const isDone = act.status === 'Completed' || actVal >= 100;
                            const actStyles = getProgressBarGradient(actVal, isDone);

                            return (
                                <Link
                                    key={act.id}
                                    href={`/projects/${projectId}/committees/${committee.id}/activities/${act.id}`}
                                    className="group px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[color:var(--soft-surface)]/50 transition-colors"
                                >
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className="text-sm font-semibold text-[color:var(--text)] group-hover:text-[color:var(--primary)] truncate transition-colors">
                                                {act.title}
                                            </span>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                                            <span>{assignedName}</span>
                                            <span>·</span>
                                            <span>{act.completed_tasks_count}/{act.tasks_count} tasks</span>
                                            <span>·</span>
                                            <span>{act.due_date ? `Due ${act.due_date}` : 'No deadline'}</span>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-3 shrink-0">
                                        <div className="hidden sm:flex items-center gap-2 w-28">
                                            <div className="flex-1 h-1.5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden">
                                                <div
                                                    className={`h-full rounded-full ${actStyles.barGradient}`}
                                                    style={{ width: `${actVal > 0 ? Math.max(3, actVal) : 0}%` }}
                                                />
                                            </div>
                                            <span className="text-xs font-bold tabular-nums text-[color:var(--text)] w-8 text-right">
                                                {actVal}%
                                            </span>
                                        </div>
                                        {act.status && act.status !== 'To Do' && (
                                            <span
                                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold border shrink-0 ${getActivityStatusBadge(
                                                    act.status
                                                )}`}
                                            >
                                                <span className={`w-1.5 h-1.5 rounded-full ${getActivityStatusDot(act.status)}`} />
                                                <span>{act.status}</span>
                                            </span>
                                        )}
                                    </div>
                                </Link>
                            );
                        })}
                        {totalFilteredDeliverables > 0 && (
                            <div className="px-4 py-2 bg-[color:var(--soft-surface)]/25">
                                <Pagination
                                    compact
                                    currentPage={safeDeliverablesPage}
                                    totalPages={totalDeliverablesPages}
                                    totalItems={totalFilteredDeliverables}
                                    pageSize={deliverablesPageSize}
                                    onPageChange={setDeliverablesPage}
                                    onPageSizeChange={(newSize) => {
                                        setDeliverablesPageSize(newSize);
                                        setDeliverablesPage(1);
                                    }}
                                    pageSizeOptions={[5, 10, 25]}
                                />
                            </div>
                        )}
                    </Card>
                ) : (
                    <div className="space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                            {paginatedDeliverables.map((act) => {
                                const assignedName =
                                    act.assignee_names && act.assignee_names.length > 0
                                        ? act.assignee_names.join(', ')
                                        : 'Unassigned';
                                const actVal = Math.round(act.progress ?? 0);
                                const isDone = act.status === 'Completed' || actVal >= 100;
                                const actStyles = getProgressBarGradient(actVal, isDone);

                                return (
                                    <Link
                                        key={act.id}
                                        href={`/projects/${projectId}/committees/${committee.id}/activities/${act.id}`}
                                        className="group block rounded-[12px] h-full"
                                    >
                                        <Card
                                            padding="none"
                                            className="p-4 h-full flex flex-col justify-between gap-2.5 hover:border-[color:var(--primary)] transition-colors cursor-pointer"
                                        >
                                            <div className="space-y-2">
                                                <div className="flex items-start justify-between gap-2">
                                                    <h3 className="text-sm font-bold text-[color:var(--text)] group-hover:text-[color:var(--primary)] line-clamp-2 leading-snug transition-colors">
                                                        {act.title}
                                                    </h3>
                                                    <span className="text-xs font-bold text-[color:var(--text)] tabular-nums shrink-0">
                                                        {actVal}%
                                                    </span>
                                                </div>

                                                <div className="w-full h-1.5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden">
                                                    <div
                                                        className={`h-full rounded-full ${actStyles.barGradient}`}
                                                        style={{ width: `${actVal > 0 ? Math.max(3, actVal) : 0}%` }}
                                                    />
                                                </div>

                                                {act.description && (
                                                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                                                        {act.description}
                                                    </p>
                                                )}
                                            </div>

                                            <div className="flex items-center justify-between gap-2 pt-1 text-xs text-slate-500 dark:text-slate-400">
                                                <span className="truncate">
                                                    {assignedName} · {act.completed_tasks_count}/{act.tasks_count} tasks
                                                </span>
                                                {act.status && act.status !== 'To Do' && (
                                                    <span
                                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.625rem] font-semibold border shrink-0 ${getActivityStatusBadge(
                                                            act.status
                                                        )}`}
                                                    >
                                                        <span className={`w-1.5 h-1.5 rounded-full ${getActivityStatusDot(act.status)}`} />
                                                        <span>{act.status}</span>
                                                    </span>
                                                )}
                                            </div>
                                        </Card>
                                    </Link>
                                );
                            })}
                        </div>
                        {totalFilteredDeliverables > 0 && (
                            <div className="px-4 py-2 rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card)]">
                                <Pagination
                                    compact
                                    currentPage={safeDeliverablesPage}
                                    totalPages={totalDeliverablesPages}
                                    totalItems={totalFilteredDeliverables}
                                    pageSize={deliverablesPageSize}
                                    onPageChange={setDeliverablesPage}
                                    onPageSizeChange={(newSize) => {
                                        setDeliverablesPageSize(newSize);
                                        setDeliverablesPage(1);
                                    }}
                                    pageSizeOptions={[5, 10, 25]}
                                />
                            </div>
                        )}
                    </div>
                )
            ) : !isInlineAddingActivity ? (
                <div className="py-8 px-4 text-center rounded-xl border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)]/40">
                    <ListTodo className="w-7 h-7 text-slate-400 dark:text-slate-500 mx-auto mb-2" />
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">No deliverables established yet</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
                        Form deliverables under this committee to organize tasks and assignments.
                    </p>
                </div>
            ) : null}
        </div>
    );
}

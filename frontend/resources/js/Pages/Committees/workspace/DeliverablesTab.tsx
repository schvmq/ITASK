import React, { useEffect, useMemo, useState } from 'react';
import { Link, useForm } from '@inertiajs/react';
import axios from 'axios';
import { Button } from '@/Components/Button';
import { Card } from '@/Components/Card';
import { FilterPopover } from '@/Components/FilterPopover';
import { InputError } from '@/Components/InputError';
import { Label } from '@/Components/Label';
import { Modal } from '@/Components/Modal';
import { Pagination } from '@/Components/Pagination';
import { AssigneeHoverTooltip } from '@/Components/Tasks/AssigneeHoverTooltip';
import { InlineDatePopover } from '@/Components/Tasks/InlineDatePopover';
import { Bell, Calendar, ChevronDown, ChevronRight, FileText, LayoutGrid, LayoutList, ListTodo, Plus, Send, X } from 'lucide-react';
import { getProgressBarGradient } from '@/lib/progress';
import {
    buildProgressFilterOptions,
    CLICKUP_STATUS_BADGE_STYLES,
    groupItemsByActiveStatus,
    matchesMultiProgress,
    PROGRESS_SORT_OPTIONS,
    resolveEffectiveProgressSort,
    sortByProgressOrder,
    sortTasksActiveFirst,
    type ProgressSortOrder,
} from '@/lib/filters';
import {
    getActivityStatusBadge,
    getActivityStatusDot,
    getAvatarColor,
    getInitials,
    type CommitteeActivityItem,
    type CommitteeData,
} from './types';

interface DeliverablesTabProps {
    projectId: string;
    committee: CommitteeData;
    openAddTrigger?: number;
    onReminderFeedback?: (feedback: { type: 'success' | 'info' | 'error'; message: string }) => void;
}

/**
 * Committee Deliverables tab with list/card view switch, multi-criteria filtering,
 * progress sort, inline deliverable creation, per-deliverable reminders, and pagination.
 */
export default function DeliverablesTab({
    projectId,
    committee,
    openAddTrigger = 0,
    onReminderFeedback,
}: DeliverablesTabProps) {
    const [deliverablesViewMode, setDeliverablesViewMode] = useState<'list' | 'cards'>('list');
    const [deliverableStatusFilter, setDeliverableStatusFilter] = useState<string[]>([]);
    const [deliverableProgressFilter, setDeliverableProgressFilter] = useState<string[]>([]);
    const [deliverableProgressSort, setDeliverableProgressSort] = useState<ProgressSortOrder>('all');
    const [deliverablesPage, setDeliverablesPage] = useState(1);
    const [deliverablesPageSize, setDeliverablesPageSize] = useState(10);
    const [isInlineAddingActivity, setIsInlineAddingActivity] = useState(false);
    const [collapsedStatuses, setCollapsedStatuses] = useState<Record<string, boolean>>({});
    const [remindingActivity, setRemindingActivity] = useState<CommitteeActivityItem | null>(null);
    const [reminderMessage, setReminderMessage] = useState('');
    const [reminderSending, setReminderSending] = useState(false);
    const [reminderModalError, setReminderModalError] = useState<string | null>(null);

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
        return sortTasksActiveFirst(list);
    }, [committee?.activities, deliverableStatusFilter, deliverableProgressFilter, deliverableProgressSort]);

    const effectiveProgressOrder = resolveEffectiveProgressSort(deliverableProgressSort, deliverableProgressFilter);

    const totalFilteredDeliverables = filteredDeliverables.length;
    const totalDeliverablesPages = Math.max(1, Math.ceil(totalFilteredDeliverables / deliverablesPageSize));
    const safeDeliverablesPage = Math.min(deliverablesPage, totalDeliverablesPages);
    const paginatedDeliverables = useMemo(() => {
        const start = (safeDeliverablesPage - 1) * deliverablesPageSize;
        return filteredDeliverables.slice(start, start + deliverablesPageSize);
    }, [filteredDeliverables, safeDeliverablesPage, deliverablesPageSize]);

    const groupedDeliverables = useMemo(() => {
        const groups = groupItemsByActiveStatus(paginatedDeliverables);
        if (effectiveProgressOrder === 'desc') {
            return [...groups].sort((a, b) => {
                const maxA = Math.max(...a.items.map((i) => Math.round(i.progress ?? 0)));
                const maxB = Math.max(...b.items.map((i) => Math.round(i.progress ?? 0)));
                return maxB - maxA;
            });
        }
        return groups;
    }, [paginatedDeliverables, effectiveProgressOrder]);

    const todayYmd = useMemo(() => {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }, []);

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
                                            ...(['In Progress', 'Under Review', 'Returned', 'To Do', 'Completed'] as const).map((st) => ({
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
                    <Card padding="none" className="overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="table-fixed w-full min-w-[760px] text-left border-collapse">
                                <colgroup>
                                    <col />
                                    <col className="w-[185px]" />
                                    <col className="w-[110px]" />
                                    <col className="w-[145px]" />
                                    <col className="w-[80px]" />
                                    <col className="w-[116px]" />
                                </colgroup>
                                <thead>
                                    <tr className="border-b border-[color:var(--border)] text-[0.6875rem] font-normal text-[color:var(--muted)]">
                                        <th className="py-2 pl-4 pr-3 font-normal">Name</th>
                                        <th className="py-2 px-3 font-normal">Assignees</th>
                                        <th className="py-2 px-3 font-normal">Due date</th>
                                        <th className="py-2 px-3 font-normal">Progress</th>
                                        <th className="py-2 px-3 font-normal">Tasks</th>
                                        <th className="py-2 pl-2 pr-4 font-normal text-right" />
                                    </tr>
                                </thead>
                                <tbody>
                                    {groupedDeliverables.map((sg) => {
                                        const isStatusCollapsed = Boolean(collapsedStatuses[sg.status]);
                                        const pillClass =
                                            CLICKUP_STATUS_BADGE_STYLES[sg.status] ??
                                            'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200';

                                        return (
                                            <React.Fragment key={sg.status}>
                                                <tr className="border-b border-[color:var(--border)]/70 bg-[color:var(--soft-surface)]/20">
                                                    <td colSpan={6} className="py-1.5 pl-4 pr-3">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setCollapsedStatuses((prev) => ({
                                                                    ...prev,
                                                                    [sg.status]: !prev[sg.status],
                                                                }))
                                                            }
                                                            className="inline-flex items-center gap-2 cursor-pointer"
                                                        >
                                                            {isStatusCollapsed ? (
                                                                <ChevronRight className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                            ) : (
                                                                <ChevronDown className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                            )}
                                                            <span
                                                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[0.625rem] font-medium uppercase tracking-wide ${pillClass}`}
                                                            >
                                                                {sg.status}
                                                            </span>
                                                            <span className="text-xs font-normal text-[color:var(--muted)] tabular-nums">
                                                                {sg.items.length}
                                                            </span>
                                                        </button>
                                                    </td>
                                                </tr>

                                                {!isStatusCollapsed &&
                                                    sg.items.map((act) => {
                                                        const deliverableHref = `/projects/${projectId}/committees/${committee.id}/activities/${act.id}`;
                                                        const assigneeList = (act.assignee_names || []).map((name, idx) => ({
                                                            id: idx + 1,
                                                            name,
                                                        }));
                                                        const actVal = Math.round(act.progress ?? 0);
                                                        const isDone = act.status === 'Completed' || actVal >= 100;
                                                        const isOverdue = Boolean(
                                                            act.due_date_raw && !isDone && act.due_date_raw < todayYmd
                                                        );
                                                        const actStyles = getProgressBarGradient(actVal, isDone, act.status);

                                                        return (
                                                            <tr
                                                                key={act.id}
                                                                className="group border-b border-[color:var(--border)] last:border-b-0 hover:bg-[color:var(--soft-surface)]/45 transition-colors"
                                                            >
                                                                {/* Name column (ONLY Deliverable Name is bold) */}
                                                                <td className="py-2.5 pl-4 pr-3">
                                                                    <div className="flex items-center gap-2 min-w-0">
                                                                        <span
                                                                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${getActivityStatusDot(
                                                                                act.status
                                                                            )}`}
                                                                            title={act.status}
                                                                        />
                                                                        <Link
                                                                            href={deliverableHref}
                                                                            className={`text-[0.8125rem] font-semibold truncate transition-colors ${
                                                                                act.status === 'Completed'
                                                                                    ? 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                                                                    : 'text-[color:var(--text)] hover:text-[color:var(--primary)]'
                                                                            }`}
                                                                        >
                                                                            {act.title}
                                                                        </Link>
                                                                    </div>
                                                                </td>

                                                                {/* Assignees column (normal weight + hover tooltip) */}
                                                                <td className="py-2 px-3 whitespace-nowrap">
                                                                    {assigneeList.length > 0 ? (
                                                                        <AssigneeHoverTooltip assignees={assigneeList}>
                                                                            <div
                                                                                title={assigneeList.map((u) => u.name).join(', ')}
                                                                                className="inline-flex items-center gap-1.5 text-xs font-normal text-[color:var(--text)] cursor-default"
                                                                            >
                                                                                <span className="flex items-center -space-x-1 shrink-0">
                                                                                    {assigneeList.slice(0, 3).map((u) => (
                                                                                        <span
                                                                                            key={u.id}
                                                                                            className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[0.5625rem] font-semibold ring-2 ring-[color:var(--card)] ${getAvatarColor(
                                                                                                u.name
                                                                                            )}`}
                                                                                        >
                                                                                            {getInitials(u.name)}
                                                                                        </span>
                                                                                    ))}
                                                                                    {assigneeList.length > 3 && (
                                                                                        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[0.5625rem] font-semibold bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] ring-2 ring-[color:var(--card)]">
                                                                                            +{assigneeList.length - 3}
                                                                                        </span>
                                                                                    )}
                                                                                </span>
                                                                                <span className="truncate max-w-[125px] font-normal">
                                                                                    {assigneeList.length === 1
                                                                                        ? assigneeList[0].name
                                                                                        : `${assigneeList[0].name.split(' ')[0]} +${assigneeList.length - 1}`}
                                                                                </span>
                                                                            </div>
                                                                        </AssigneeHoverTooltip>
                                                                    ) : (
                                                                        <span className="text-xs font-normal text-[color:var(--muted)]">—</span>
                                                                    )}
                                                                </td>

                                                                {/* Due date column (normal weight, compact date) */}
                                                                <td className="py-2 px-3 whitespace-nowrap">
                                                                    {act.due_date_raw || act.due_date ? (
                                                                        <InlineDatePopover
                                                                            value={act.due_date_raw}
                                                                            displayValue={act.due_date}
                                                                            isOverdue={isOverdue}
                                                                            disabled
                                                                            onSelectDate={() => {}}
                                                                            ariaLabel={`Due date for ${act.title}`}
                                                                        />
                                                                    ) : (
                                                                        <span className="py-1 text-xs font-normal text-[color:var(--muted)]">—</span>
                                                                    )}
                                                                </td>

                                                                {/* Progress column (normal weight) */}
                                                                <td className="py-2 px-3 whitespace-nowrap">
                                                                    <div className="flex items-center gap-2 w-28">
                                                                        <div className="flex-1 h-1.5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden">
                                                                            <div
                                                                                className={`h-full rounded-full ${actStyles.barGradient}`}
                                                                                style={{
                                                                                    width: `${actVal > 0 ? Math.max(3, actVal) : 0}%`,
                                                                                }}
                                                                            />
                                                                        </div>
                                                                        <span className="text-xs font-normal tabular-nums text-[color:var(--muted)] w-8 text-right">
                                                                            {actVal}%
                                                                        </span>
                                                                    </div>
                                                                </td>

                                                                {/* Tasks count column (normal weight) */}
                                                                <td className="py-2 px-3 whitespace-nowrap">
                                                                    <span className="text-xs font-normal tabular-nums text-[color:var(--muted)]">
                                                                        {act.completed_tasks_count}/{act.tasks_count}
                                                                    </span>
                                                                </td>

                                                                {/* Action column */}
                                                                <td className="py-2 pl-2 pr-4 whitespace-nowrap text-right">
                                                                    <div className="inline-flex items-center justify-end gap-1">
                                                                        {(act.can?.sendReminder ?? committee.can?.remindIncompleteTasks) &&
                                                                            act.status !== 'Completed' &&
                                                                            act.tasks_count > 0 && (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        setRemindingActivity(act);
                                                                                        setReminderMessage('');
                                                                                        setReminderModalError(null);
                                                                                    }}
                                                                                    title="Send reminder to deliverable assignees"
                                                                                    aria-label={`Send reminder for ${act.title}`}
                                                                                    className="p-1.5 rounded-md text-[color:var(--muted)] hover:text-[color:var(--primary)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                                                                                >
                                                                                    <Bell className="w-3.5 h-3.5" />
                                                                                </button>
                                                                            )}
                                                                        {committee.can?.update && act.status === 'Under Review' ? (
                                                                            <Link href={deliverableHref}>
                                                                                <Button type="button" variant="primary" size="sm" className="cursor-pointer">
                                                                                    Review
                                                                                </Button>
                                                                            </Link>
                                                                        ) : (
                                                                            <Link
                                                                                href={deliverableHref}
                                                                                className="inline-block px-2.5 py-1 rounded-md text-xs font-normal text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors"
                                                                            >
                                                                                Open
                                                                            </Link>
                                                                        )}
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                            </React.Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        {totalFilteredDeliverables > 0 && (
                            <div className="px-4 py-2 border-t border-[color:var(--border)] bg-[color:var(--soft-surface)]/25">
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
                                    pageSizeOptions={[5, 10, 25, 50]}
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
                                                    <h3 className="text-sm font-semibold text-[color:var(--text)] group-hover:text-[color:var(--primary)] line-clamp-2 leading-snug transition-colors">
                                                        {act.title}
                                                    </h3>
                                                    <span className="text-xs font-normal text-[color:var(--muted)] tabular-nums shrink-0">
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

            <Modal
                isOpen={remindingActivity !== null}
                onClose={() => !reminderSending && setRemindingActivity(null)}
                title="Send Deliverable Reminder"
                maxWidth="md"
            >
                {remindingActivity && (
                    <form
                        onSubmit={async (e) => {
                            e.preventDefault();
                            if (reminderSending) return;
                            setReminderSending(true);
                            setReminderModalError(null);
                            try {
                                const res = await axios.post(
                                    `/projects/${projectId}/committees/${committee.id}/activities/${remindingActivity.id}/remind`,
                                    { message: reminderMessage.trim() || undefined },
                                    { headers: { Accept: 'application/json' } }
                                );
                                const count = Number(res.data?.recipients_count ?? 0);
                                setRemindingActivity(null);
                                setReminderMessage('');
                                onReminderFeedback?.({
                                    type: count > 0 ? 'success' : 'info',
                                    message: res.data?.message || 'Deliverable reminder sent.',
                                });
                            } catch (err: any) {
                                setReminderModalError(
                                    err?.response?.data?.message || 'Unable to send deliverable reminder right now.'
                                );
                            } finally {
                                setReminderSending(false);
                            }
                        }}
                        className="space-y-4 pt-1"
                    >
                        <div className="p-3.5 bg-[color:var(--soft-surface)] rounded-xl border border-[color:var(--border)] space-y-1">
                            <span className="text-[0.6875rem] font-semibold text-[color:var(--muted)] uppercase tracking-wider block">
                                Deliverable
                            </span>
                            <p className="text-sm font-semibold text-[color:var(--text)]">
                                {remindingActivity.title}
                            </p>
                            <p className="text-xs text-[color:var(--muted)]">
                                Recipients:{' '}
                                {remindingActivity.assignee_names && remindingActivity.assignee_names.length > 0
                                    ? remindingActivity.assignee_names.join(', ')
                                    : 'Assigned personnel on incomplete tasks'}
                            </p>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="deliverable-reminder-message">Optional Message</Label>
                            <textarea
                                id="deliverable-reminder-message"
                                rows={3}
                                maxLength={2000}
                                value={reminderMessage}
                                onChange={(e) => setReminderMessage(e.target.value)}
                                disabled={reminderSending}
                                placeholder="Add a message for the assigned personnel (optional)"
                                className="w-full px-3 py-2 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-xl focus:outline-none focus:border-[color:var(--primary)] resize-y"
                            />
                            {reminderModalError && <InputError message={reminderModalError} />}
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={reminderSending}
                                onClick={() => setRemindingActivity(null)}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" variant="primary" size="sm" disabled={reminderSending} isLoading={reminderSending}>
                                <Send className="w-3.5 h-3.5 mr-1.5" />
                                <span>Send Reminder</span>
                            </Button>
                        </div>
                    </form>
                )}
            </Modal>
        </div>
    );
}

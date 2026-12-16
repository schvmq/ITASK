import React, { useEffect, useMemo, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import { Card } from '@/Components/Card';
import { Button } from '@/Components/Button';
import { EmptyState } from '@/Components/EmptyState';
import { FilterPopover } from '@/Components/FilterPopover';
import { Pagination } from '@/Components/Pagination';
import type { SkillCategoryOption } from '@/Components/Skills/SkillRequirementPicker';
import { ChevronDown, ChevronRight, ListTodo, Plus, Search, X } from 'lucide-react';
import { getTaskActiveFirstRank, sortTasksActiveFirst } from '@/lib/filters';
import InlineCreateTaskCard from './InlineCreateTaskCard';
import TaskListRow from './TaskListRow';
import {
    getActivityStatusDot,
    type CommitteeData,
    type CommitteeTaskItem,
} from './types';

interface TasksTabProps {
    projectId: string;
    committee: CommitteeData;
    tasks: CommitteeTaskItem[];
    eligibleAssignees: Array<{ id: number; name: string; email: string; is_co_chair?: boolean }>;
    skillCatalog: SkillCategoryOption[];
    duplicateConflict: any;
    updatingAssigneeTaskId: string | null;
    onInlineAssignTask: (task: Pick<CommitteeTaskItem, 'id' | 'activity'>, nextIds: number[]) => Promise<void>;
    onOpenTaskModal: (task: CommitteeTaskItem) => void;
    onOpenInlineCreateActivity: () => void;
}

const STATUS_BADGE_STYLES: Record<string, string> = {
    'In Progress': 'bg-blue-600 text-white',
    'Under Review': 'bg-amber-500 text-white',
    Returned: 'bg-rose-600 text-white',
    'To Do': 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200',
    Completed: 'bg-emerald-600 text-white',
};

/**
 * ClickUp-inspired Committee Tasks list grouped by Deliverable & Status (Completed last),
 * with bold-only task names and inline title, assignee, due date, and priority editing.
 */
export default function TasksTab({
    projectId,
    committee,
    tasks,
    eligibleAssignees,
    skillCatalog,
    duplicateConflict,
    updatingAssigneeTaskId,
    onInlineAssignTask,
    onOpenTaskModal,
    onOpenInlineCreateActivity,
}: TasksTabProps) {
    const [taskStatusFilter, setTaskStatusFilter] = useState<string[]>([]);
    const [taskSearchQuery, setTaskSearchQuery] = useState<string>('');
    const [taskAssigneeFilter, setTaskAssigneeFilter] = useState<string[]>([]);
    const [tasksPage, setTasksPage] = useState(1);
    const [tasksPageSize, setTasksPageSize] = useState(10);
    const [isInlineAddingTask, setIsInlineAddingTask] = useState(false);
    const [savingTaskKey, setSavingTaskKey] = useState<string | null>(null);
    const [collapsedDeliverables, setCollapsedDeliverables] = useState<Record<string, boolean>>({});
    const [collapsedStatuses, setCollapsedStatuses] = useState<Record<string, boolean>>({});

    useEffect(() => {
        setTasksPage(1);
    }, [taskStatusFilter, taskSearchQuery, taskAssigneeFilter]);

    const taskStatusCounts = useMemo(() => {
        const counts: Record<string, number> = {
            all: tasks.length,
            'To Do': 0,
            'In Progress': 0,
            'Under Review': 0,
            Returned: 0,
            Completed: 0,
        };
        tasks.forEach((t) => {
            if (counts[t.status] !== undefined) {
                counts[t.status] += 1;
            }
        });
        return counts;
    }, [tasks]);

    const filteredTasks = useMemo(() => {
        const list = tasks.filter((t) => {
            if (taskStatusFilter.length > 0 && !taskStatusFilter.includes(t.status)) {
                return false;
            }
            if (taskAssigneeFilter.length > 0) {
                const wantsUnassigned = taskAssigneeFilter.includes('unassigned');
                const isUnassigned = !t.assignee && (!t.assignees || t.assignees.length === 0);
                const selectedIds = taskAssigneeFilter.filter((v) => v !== 'unassigned').map((v) => Number(v));
                const matchesUser =
                    selectedIds.length > 0 &&
                    ((t.assignee && selectedIds.includes(t.assignee.id)) ||
                        (t.assignees || []).some((u) => selectedIds.includes(u.id)));
                if (!(wantsUnassigned && isUnassigned) && !matchesUser) {
                    return false;
                }
            }
            if (taskSearchQuery.trim() !== '') {
                const q = taskSearchQuery.toLowerCase();
                if (!t.title.toLowerCase().includes(q) && !(t.activity?.title || '').toLowerCase().includes(q)) {
                    return false;
                }
            }
            return true;
        });

        // Sort active tasks first, Completed last, grouped coherently per deliverable
        const deliverableHasActive = new Map<string, boolean>();
        list.forEach((t) => {
            const aid = String(t.activity?.id ?? '');
            if (t.status !== 'Completed') {
                deliverableHasActive.set(aid, true);
            } else if (!deliverableHasActive.has(aid)) {
                deliverableHasActive.set(aid, false);
            }
        });

        return sortTasksActiveFirst(list).sort((a, b) => {
            const aDone = a.status === 'Completed' ? 1 : 0;
            const bDone = b.status === 'Completed' ? 1 : 0;
            if (aDone !== bDone) return aDone - bDone;

            const aActActive = deliverableHasActive.get(String(a.activity?.id ?? '')) ? 0 : 1;
            const bActActive = deliverableHasActive.get(String(b.activity?.id ?? '')) ? 0 : 1;
            if (aActActive !== bActActive) return aActActive - bActActive;

            const actCmp = (a.activity?.title || '').localeCompare(b.activity?.title || '');
            if (actCmp !== 0) return actCmp;

            return getTaskActiveFirstRank(a.status) - getTaskActiveFirstRank(b.status);
        });
    }, [tasks, taskStatusFilter, taskAssigneeFilter, taskSearchQuery]);

    const totalFilteredTasks = filteredTasks.length;
    const totalTasksPages = Math.max(1, Math.ceil(totalFilteredTasks / tasksPageSize));
    const safeTasksPage = Math.min(tasksPage, totalTasksPages);
    const paginatedTasks = useMemo(() => {
        const start = (safeTasksPage - 1) * tasksPageSize;
        return filteredTasks.slice(start, start + tasksPageSize);
    }, [filteredTasks, safeTasksPage, tasksPageSize]);

    const groupedByDeliverable = useMemo(() => {
        const groups: Array<{
            activityId: string;
            activityTitle: string;
            hasActive: boolean;
            statusGroups: Array<{ status: string; items: CommitteeTaskItem[] }>;
        }> = [];
        const map = new Map<string, typeof groups[number]>();

        paginatedTasks.forEach((task) => {
            const aid = String(task.activity?.id ?? 'unknown');
            let group = map.get(aid);
            if (!group) {
                group = {
                    activityId: aid,
                    activityTitle: task.activity?.title || 'Deliverable',
                    hasActive: false,
                    statusGroups: [],
                };
                map.set(aid, group);
                groups.push(group);
            }
            if (task.status !== 'Completed') {
                group.hasActive = true;
            }

            let sg = group.statusGroups.find((s) => s.status === task.status);
            if (!sg) {
                sg = { status: task.status, items: [] };
                group.statusGroups.push(sg);
            }
            sg.items.push(task);
        });

        groups.forEach((g) => {
            g.statusGroups.sort((a, b) => getTaskActiveFirstRank(a.status) - getTaskActiveFirstRank(b.status));
        });

        return groups;
    }, [paginatedTasks]);

    const handleInlinePatchTask = (
        task: CommitteeTaskItem,
        field: 'title' | 'due_date' | 'priority',
        payload: Record<string, string | null>
    ): Promise<void> => {
        const busyKey = `${task.id}:${field}`;
        setSavingTaskKey(busyKey);
        return new Promise((resolve) => {
            router.patch(
                `/projects/${projectId}/committees/${committee.id}/activities/${task.activity.id}/tasks/${task.id}`,
                payload,
                {
                    preserveScroll: true,
                    onFinish: () => {
                        setSavingTaskKey((prev) => (prev === busyKey ? null : prev));
                        resolve();
                    },
                }
            );
        });
    };

    const hasDeliverables = (committee.activities || []).length > 0;
    const committeeTaskFilterOptions = [
        { key: 'all', label: 'All', count: taskStatusCounts.all },
        { key: 'In Progress', label: 'In Progress', count: taskStatusCounts['In Progress'] },
        { key: 'Under Review', label: 'Under Review', count: taskStatusCounts['Under Review'] },
        { key: 'Returned', label: 'Returned', count: taskStatusCounts.Returned },
        { key: 'To Do', label: 'To Do', count: taskStatusCounts['To Do'] },
        { key: 'Completed', label: 'Completed', count: taskStatusCounts.Completed },
    ];

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="w-3.5 h-3.5 text-[color:var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={taskSearchQuery}
                        onChange={(e) => setTaskSearchQuery(e.target.value)}
                        placeholder="Search tasks or deliverables..."
                        className="itask-borderless-input w-full pl-8 pr-8 py-1.5 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-full focus:border-[color:var(--primary)]"
                    />
                    {taskSearchQuery && (
                        <button
                            type="button"
                            onClick={() => setTaskSearchQuery('')}
                            aria-label="Clear task search"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>

                <FilterPopover
                    align="right"
                    label="Filter"
                    onReset={() => {
                        setTaskStatusFilter([]);
                        setTaskAssigneeFilter([]);
                    }}
                    groups={[
                        {
                            key: 'status',
                            label: 'Task Status',
                            values: taskStatusFilter,
                            onMultiChange: setTaskStatusFilter,
                            options: committeeTaskFilterOptions.map((opt) => ({
                                value: opt.key,
                                label: opt.label,
                                count: opt.count,
                                dotClassName: opt.key !== 'all' ? getActivityStatusDot(opt.key) : undefined,
                            })),
                        },
                        {
                            key: 'assignee',
                            label: 'Assignee',
                            values: taskAssigneeFilter,
                            onMultiChange: setTaskAssigneeFilter,
                            searchable: true,
                            options: [
                                { value: 'all', label: 'All Assignees' },
                                { value: 'unassigned', label: 'Unassigned Only' },
                                ...eligibleAssignees.map((u) => ({
                                    value: String(u.id),
                                    label: u.name,
                                })),
                            ],
                        },
                    ]}
                />
            </div>

            {committee.can.createTask && hasDeliverables && (tasks.length > 0 || isInlineAddingTask) && (
                isInlineAddingTask ? (
                    <InlineCreateTaskCard
                        projectId={projectId}
                        committee={committee}
                        eligibleAssignees={eligibleAssignees}
                        skillCatalog={skillCatalog}
                        duplicateConflict={duplicateConflict}
                        onClose={() => setIsInlineAddingTask(false)}
                    />
                ) : (
                    <button
                        type="button"
                        onClick={() => setIsInlineAddingTask(true)}
                        className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-[12px] text-[0.8125rem] font-normal text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--card)] border border-[color:var(--border)] bg-[color:var(--card)]/70 transition-colors cursor-pointer"
                    >
                        <Plus className="w-4 h-4" />
                        <span>Add Task</span>
                    </button>
                )
            )}

            {tasks.length === 0 && !isInlineAddingTask ? (
                <EmptyState
                    title="No committee tasks yet"
                    description={
                        hasDeliverables
                            ? 'Create a task under one of this committee’s deliverables and assign it to committee members.'
                            : 'Create a committee deliverable first before adding tasks.'
                    }
                    actionLabel={
                        committee.can.createTask && hasDeliverables
                            ? '+ Add Task'
                            : committee.can.createActivity
                            ? '+ Add Deliverable'
                            : undefined
                    }
                    onAction={
                        committee.can.createTask && hasDeliverables
                            ? () => setIsInlineAddingTask(true)
                            : committee.can.createActivity
                            ? onOpenInlineCreateActivity
                            : undefined
                    }
                />
            ) : tasks.length > 0 && filteredTasks.length === 0 ? (
                <Card className="p-8 text-center space-y-2">
                    <ListTodo className="w-8 h-8 text-[color:var(--muted)] mx-auto opacity-60" />
                    <p className="text-sm font-semibold text-[color:var(--text)]">No matching tasks</p>
                    <p className="text-xs text-[color:var(--muted)]">
                        No tasks match the selected status or search filter.
                    </p>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                            setTaskStatusFilter([]);
                            setTaskSearchQuery('');
                            setTaskAssigneeFilter([]);
                        }}
                        className="mt-2 cursor-pointer"
                    >
                        Reset filters
                    </Button>
                </Card>
            ) : (
                <div className="space-y-4">
                    {groupedByDeliverable.map((group) => {
                        const isDeliverableCollapsed = Boolean(collapsedDeliverables[group.activityId]);
                        const activityHref = `/projects/${projectId}/committees/${committee.id}/activities/${group.activityId}`;
                        const totalInDeliverable = group.statusGroups.reduce((acc, s) => acc + s.items.length, 0);

                        return (
                            <Card key={group.activityId} padding="none" className="overflow-hidden">
                                {/* Deliverable Section Header */}
                                <div className="px-4 py-2.5 bg-[color:var(--soft-surface)]/45 border-b border-[color:var(--border)] flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setCollapsedDeliverables((prev) => ({
                                                    ...prev,
                                                    [group.activityId]: !prev[group.activityId],
                                                }))
                                            }
                                            aria-label={isDeliverableCollapsed ? `Expand ${group.activityTitle}` : `Collapse ${group.activityTitle}`}
                                            className="p-0.5 rounded text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer shrink-0"
                                        >
                                            {isDeliverableCollapsed ? (
                                                <ChevronRight className="w-4 h-4" />
                                            ) : (
                                                <ChevronDown className="w-4 h-4" />
                                            )}
                                        </button>
                                        <span className="text-[0.6875rem] font-normal text-[color:var(--muted)] shrink-0">
                                            Deliverable
                                        </span>
                                        <Link
                                            href={activityHref}
                                            className="text-[0.84375rem] font-medium text-[color:var(--text)] hover:text-[color:var(--primary)] truncate"
                                        >
                                            {group.activityTitle}
                                        </Link>
                                        <span className="text-xs font-normal text-[color:var(--muted)] tabular-nums shrink-0">
                                            {totalInDeliverable}
                                        </span>
                                    </div>
                                </div>

                                {!isDeliverableCollapsed && (
                                    <div className="overflow-x-auto">
                                        <table className="table-fixed w-full min-w-[740px] text-left border-collapse">
                                            <colgroup>
                                                <col />
                                                <col className="w-[185px]" />
                                                <col className="w-[110px]" />
                                                <col className="w-[110px]" />
                                                <col className="w-[88px]" />
                                            </colgroup>
                                            <thead>
                                                <tr className="border-b border-[color:var(--border)] text-[0.6875rem] font-normal text-[color:var(--muted)]">
                                                    <th className="py-2 pl-4 pr-3 font-normal">Name</th>
                                                    <th className="py-2 px-3 font-normal">Assignee</th>
                                                    <th className="py-2 px-3 font-normal">Due date</th>
                                                    <th className="py-2 px-3 font-normal">Priority</th>
                                                    <th className="py-2 pl-2 pr-4 font-normal text-right" />
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {group.statusGroups.map((sg) => {
                                                    const sgKey = `${group.activityId}:${sg.status}`;
                                                    const isStatusCollapsed = Boolean(collapsedStatuses[sgKey]);
                                                    const pillClass =
                                                        STATUS_BADGE_STYLES[sg.status] ??
                                                        'bg-slate-200 text-slate-700';

                                                    return (
                                                        <React.Fragment key={sgKey}>
                                                            <tr className="border-b border-[color:var(--border)]/70 bg-[color:var(--soft-surface)]/20">
                                                                <td colSpan={5} className="py-1.5 pl-4 pr-3">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            setCollapsedStatuses((prev) => ({
                                                                                ...prev,
                                                                                [sgKey]: !prev[sgKey],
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
                                                                sg.items.map((task) => (
                                                                    <TaskListRow
                                                                        key={task.id}
                                                                        projectId={projectId}
                                                                        committeeId={committee.id}
                                                                        task={task}
                                                                        eligibleAssignees={eligibleAssignees}
                                                                        updatingAssigneeTaskId={updatingAssigneeTaskId}
                                                                        savingTaskKey={savingTaskKey}
                                                                        onInlineAssignTask={onInlineAssignTask}
                                                                        onInlinePatchTask={handleInlinePatchTask}
                                                                        onOpenTaskModal={onOpenTaskModal}
                                                                    />
                                                                ))}
                                                        </React.Fragment>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </Card>
                        );
                    })}

                    {totalFilteredTasks > 0 && (
                        <Card padding="none" className="px-4 py-2">
                            <Pagination
                                compact
                                currentPage={safeTasksPage}
                                totalPages={totalTasksPages}
                                totalItems={totalFilteredTasks}
                                pageSize={tasksPageSize}
                                onPageChange={setTasksPage}
                                onPageSizeChange={(newSize) => {
                                    setTasksPageSize(newSize);
                                    setTasksPage(1);
                                }}
                                pageSizeOptions={[5, 10, 25, 50]}
                            />
                        </Card>
                    )}
                </div>
            )}
        </div>
    );
}

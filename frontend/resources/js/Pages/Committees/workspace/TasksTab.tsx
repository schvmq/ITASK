import React, { useEffect, useMemo, useState } from 'react';
import { Link } from '@inertiajs/react';
import { Card } from '@/Components/Card';
import { Badge } from '@/Components/Badge';
import { Button } from '@/Components/Button';
import { EmptyState } from '@/Components/EmptyState';
import { FilterPopover } from '@/Components/FilterPopover';
import { Pagination } from '@/Components/Pagination';
import { InlineAssigneePopover } from '@/Components/Tasks/InlineAssigneePopover';
import type { SkillCategoryOption } from '@/Components/Skills/SkillRequirementPicker';
import { ListTodo, Plus, Search, X } from 'lucide-react';
import { sortByStatusPriority } from '@/lib/filters';
import InlineCreateTaskCard from './InlineCreateTaskCard';
import {
    getActivityStatusBadge,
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

/**
 * Committee Tasks tab featuring search, multi-select status/assignee filtering,
 * ClickUp-style inline task creation, inline multi-assignee updates, and pagination.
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
    const [tasksPageSize, setTasksPageSize] = useState(5);

    const [isInlineAddingTask, setIsInlineAddingTask] = useState(false);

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
        return sortByStatusPriority(list);
    }, [tasks, taskStatusFilter, taskAssigneeFilter, taskSearchQuery]);

    const totalFilteredTasks = filteredTasks.length;
    const totalTasksPages = Math.max(1, Math.ceil(totalFilteredTasks / tasksPageSize));
    const safeTasksPage = Math.min(tasksPage, totalTasksPages);
    const paginatedTasks = useMemo(() => {
        const start = (safeTasksPage - 1) * tasksPageSize;
        return filteredTasks.slice(start, start + tasksPageSize);
    }, [filteredTasks, safeTasksPage, tasksPageSize]);

    const hasDeliverables = (committee.activities || []).length > 0;
    const committeeTaskFilterOptions = [
        { key: 'all', label: 'All', count: taskStatusCounts.all },
        { key: 'Completed', label: 'Completed', count: taskStatusCounts.Completed },
        { key: 'Under Review', label: 'Under Review', count: taskStatusCounts['Under Review'] },
        { key: 'In Progress', label: 'In Progress', count: taskStatusCounts['In Progress'] },
        { key: 'Returned', label: 'Returned', count: taskStatusCounts.Returned },
        { key: 'To Do', label: 'To Do', count: taskStatusCounts['To Do'] },
    ];

    const handleOpenInlineCreateTask = () => {
        setIsInlineAddingTask(true);
    };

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
                        onClick={handleOpenInlineCreateTask}
                        className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-[12px] text-[0.8125rem] font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--card)] border border-[color:var(--border)] bg-[color:var(--card)]/70 transition-colors cursor-pointer"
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
                            ? handleOpenInlineCreateTask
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
            ) : filteredTasks.length > 0 ? (
                <Card padding="none" className="divide-y divide-[color:var(--border)] overflow-hidden">
                    {paginatedTasks.map((task) => {
                        const assigneeLabel =
                            task.assignees && task.assignees.length > 0
                                ? task.assignees.map((u) => u.name).join(', ')
                                : task.assignee?.name || 'Unassigned';
                        const activityHref = `/projects/${projectId}/committees/${committee.id}/activities/${task.activity.id}`;

                        return (
                            <div
                                key={task.id}
                                className="px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5 hover:bg-[color:var(--soft-surface)]/60 transition-colors"
                            >
                                <div className="min-w-0 space-y-1.5 flex-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <button
                                            type="button"
                                            onClick={() => onOpenTaskModal(task)}
                                            className="text-sm font-bold text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors truncate text-left cursor-pointer"
                                        >
                                            {task.title}
                                        </button>
                                        <span
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold border ${getActivityStatusBadge(
                                                task.status
                                            )}`}
                                        >
                                            <span className={`w-1.5 h-1.5 rounded-full ${getActivityStatusDot(task.status)}`} />
                                            {task.status}
                                        </span>
                                        {task.requires_review && task.status !== 'Completed' && (
                                            <Badge variant="soft">Review Required</Badge>
                                        )}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[color:var(--muted)]">
                                        <span>
                                            Deliverable:{' '}
                                            <Link href={activityHref} className="font-medium text-[color:var(--text)] hover:underline">
                                                {task.activity.title}
                                            </Link>
                                        </span>
                                        <span>•</span>
                                        <span>Assignee: <strong className="font-medium text-[color:var(--text)]">{assigneeLabel}</strong></span>
                                        {task.due_date && (
                                            <>
                                                <span>•</span>
                                                <span className={task.is_overdue ? 'text-rose-600 font-semibold' : ''}>
                                                    Due {task.due_date}
                                                </span>
                                            </>
                                        )}
                                        {task.checklist_total > 0 && (
                                            <>
                                                <span>•</span>
                                                <span>{task.checklist_completed}/{task.checklist_total} checklist</span>
                                            </>
                                        )}
                                        {task.evidences.length > 0 && (
                                            <>
                                                <span>•</span>
                                                <span>{task.evidences.length} file{task.evidences.length === 1 ? '' : 's'}</span>
                                            </>
                                        )}
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                    {(task.can.assistAssignment || task.can.editDetails) && task.status !== 'Completed' && (
                                        <InlineAssigneePopover
                                            members={eligibleAssignees}
                                            selectedIds={
                                                task.assignees && task.assignees.length > 0
                                                    ? task.assignees.map((u) => u.id)
                                                    : task.assignee
                                                        ? [task.assignee.id]
                                                        : []
                                            }
                                            isSaving={updatingAssigneeTaskId === String(task.id)}
                                            onCommit={(nextIds) => onInlineAssignTask(task, nextIds)}
                                            skillContext={{
                                                projectId,
                                                committeeId: committee.id,
                                                activityId: task.activity.id,
                                                taskId: task.id,
                                                taskTitle: task.title,
                                                taskDescription: task.description,
                                            }}
                                            placeholder="Assign"
                                            ariaLabel={`Assign members to ${task.title}`}
                                        />
                                    )}
                                    {task.can.review && task.status === 'Under Review' ? (
                                        <Button
                                            type="button"
                                            variant="primary"
                                            size="sm"
                                            onClick={() => onOpenTaskModal(task)}
                                            className="cursor-pointer"
                                        >
                                            Review
                                        </Button>
                                    ) : (
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            size="sm"
                                            onClick={() => onOpenTaskModal(task)}
                                            className="cursor-pointer"
                                        >
                                            Open
                                        </Button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                    {totalFilteredTasks > 0 && (
                        <div className="px-4 py-2 bg-[color:var(--soft-surface)]/25">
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
                                pageSizeOptions={[5, 10, 25]}
                            />
                        </div>
                    )}
                </Card>
            ) : null}
        </div>
    );
}

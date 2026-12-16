import React, { useMemo, useState } from 'react';
import { Button } from '@/Components/Button';
import { Card } from '@/Components/Card';
import { EmptyState } from '@/Components/EmptyState';
import { FilterPopover } from '@/Components/FilterPopover';
import { Pagination } from '@/Components/Pagination';
import type { SkillCategoryOption } from '@/Components/Skills/SkillRequirementPicker';
import TaskListRow, { type TaskListRowTask } from '@/Pages/Committees/workspace/TaskListRow';
import { CLICKUP_STATUS_BADGE_STYLES, groupItemsByActiveStatus } from '@/lib/filters';
import { ChevronDown, ChevronRight, ListTodo, Plus, Search, X } from 'lucide-react';
import InlineCreateActivityTaskForm, { type CreateTaskFormData } from './InlineCreateActivityTaskForm';
import { getStatusDotClass, type ActivityData, type EligibleAssignee, type TaskItem, type TaskStatus } from './types';

interface ActivityTasksSectionProps {
    projectId: string;
    committeeId: string;
    activity: ActivityData;
    tasksList: TaskItem[];
    filteredTasks: TaskItem[];
    paginatedTasks: TaskItem[];
    eligibleAssignees: EligibleAssignee[];
    skillCatalog: SkillCategoryOption[];
    taskSearchQuery: string;
    setTaskSearchQuery: (q: string) => void;
    taskStatusFilter: string[];
    setTaskStatusFilter: (v: string[]) => void;
    taskAssigneeFilter: string[];
    setTaskAssigneeFilter: (v: string[]) => void;
    hasMyTasks: boolean;
    taskAssigneeOptions: Array<{ value: string; label: string }>;
    tasksPage: number;
    setTasksPage: (page: number) => void;
    totalTasksPages: number;
    totalFilteredTasks: number;
    tasksPageSize: number;
    setTasksPageSize: (size: number) => void;
    isInlineAddingTask: boolean;
    onOpenCreateTask: () => void;
    onCancelCreateTask: () => void;
    taskData: CreateTaskFormData;
    setTaskData: any;
    taskErrors: Partial<Record<string, string>>;
    taskProcessing: boolean;
    showInlineTaskExtras: boolean;
    setShowInlineTaskExtras: React.Dispatch<React.SetStateAction<boolean>>;
    onCreateTaskSubmit: (e: React.FormEvent) => void;
    statusUpdatingTaskId: string | null;
    savingTaskKey: string | null;
    onInlineAssignTask: (task: TaskItem, nextIds: number[]) => Promise<void>;
    onInlinePatchTask: (task: TaskItem, field: 'title' | 'due_date' | 'priority', payload: Record<string, string | null>) => Promise<void>;
    onOpenTaskModal: (task: TaskItem) => void;
}

export default function ActivityTasksSection({
    projectId,
    committeeId,
    activity,
    tasksList,
    filteredTasks,
    paginatedTasks,
    eligibleAssignees,
    skillCatalog,
    taskSearchQuery,
    setTaskSearchQuery,
    taskStatusFilter,
    setTaskStatusFilter,
    taskAssigneeFilter,
    setTaskAssigneeFilter,
    hasMyTasks,
    taskAssigneeOptions,
    tasksPage,
    setTasksPage,
    totalTasksPages,
    totalFilteredTasks,
    tasksPageSize,
    setTasksPageSize,
    isInlineAddingTask,
    onOpenCreateTask,
    onCancelCreateTask,
    taskData,
    setTaskData,
    taskErrors,
    taskProcessing,
    showInlineTaskExtras,
    setShowInlineTaskExtras,
    onCreateTaskSubmit,
    statusUpdatingTaskId,
    savingTaskKey,
    onInlineAssignTask,
    onInlinePatchTask,
    onOpenTaskModal,
}: ActivityTasksSectionProps) {
    const [collapsedTaskStatuses, setCollapsedTaskStatuses] = useState<Record<string, boolean>>({});

    const groupedTasks = useMemo(() => groupItemsByActiveStatus(paginatedTasks), [paginatedTasks]);

    const taskFilterStatusOptions = useMemo(() => {
        const statuses: TaskStatus[] = ['In Progress', 'Under Review', 'Returned', 'To Do', 'Completed'];
        return [
            { key: 'all', label: 'All Status', count: tasksList.length },
            ...statuses.map((st) => ({
                key: st,
                label: st,
                count: tasksList.filter((t) => t.status === st).length,
            })),
        ];
    }, [tasksList]);

    const todayYmd = useMemo(() => {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }, []);

    const mappedAssignees = useMemo(
        () =>
            eligibleAssignees.map((a) => ({
                id: a.id,
                name: a.name,
                email: a.email,
                is_co_chair: a.role.toLowerCase().includes('co-chair'),
            })),
        [eligibleAssignees]
    );

    const addTaskButton = (
        <button
            type="button"
            onClick={onOpenCreateTask}
            className="w-full rounded-[12px] border border-dashed border-[color:var(--border-strong)] hover:border-[color:var(--primary)] bg-[color:var(--card)]/40 hover:bg-[color:var(--card)] px-4 py-3 flex items-center justify-center gap-2 text-sm font-semibold text-[color:var(--muted)] hover:text-[color:var(--primary)] transition-colors cursor-pointer"
        >
            <Plus className="w-4 h-4" />
            <span>Add Task</span>
        </button>
    );

    const inlineForm = (
        <InlineCreateActivityTaskForm
            projectId={projectId}
            committeeId={committeeId}
            activityId={activity.id}
            eligibleAssignees={eligibleAssignees}
            skillCatalog={skillCatalog}
            taskData={taskData}
            setTaskData={setTaskData}
            taskErrors={taskErrors}
            taskProcessing={taskProcessing}
            showInlineTaskExtras={showInlineTaskExtras}
            setShowInlineTaskExtras={setShowInlineTaskExtras}
            onSubmit={onCreateTaskSubmit}
            onCancel={onCancelCreateTask}
        />
    );

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-[200px]">
                    <h2 className="text-[0.9375rem] font-bold text-slate-900 dark:text-slate-100 shrink-0">
                        Tasks ({tasksList.length})
                    </h2>
                    {tasksList.length > 0 && (
                        <div className="relative flex-1 min-w-[180px] max-w-sm">
                            <Search className="w-3.5 h-3.5 text-[color:var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                value={taskSearchQuery}
                                onChange={(e) => setTaskSearchQuery(e.target.value)}
                                placeholder="Search tasks..."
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
                    )}
                </div>

                {tasksList.length > 0 && (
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
                                options: taskFilterStatusOptions.map((opt) => ({
                                    value: opt.key,
                                    label: opt.label,
                                    count: opt.count,
                                    dotClassName: opt.key !== 'all' ? getStatusDotClass(opt.key) : undefined,
                                })),
                            },
                            {
                                key: 'assignee',
                                label: 'Assignee',
                                values: taskAssigneeFilter,
                                onMultiChange: setTaskAssigneeFilter,
                                searchable: taskAssigneeOptions.length > 5,
                                options: [
                                    { value: 'all', label: 'All Assignees' },
                                    ...(hasMyTasks ? [{ value: 'me', label: 'Assigned to Me' }] : []),
                                    { value: 'unassigned', label: 'Unassigned Only' },
                                    ...taskAssigneeOptions,
                                ],
                            },
                        ]}
                    />
                )}
            </div>

            {tasksList.length > 0 ? (
                <div className="space-y-3">
                    {activity.can.createTask && <div>{isInlineAddingTask ? inlineForm : addTaskButton}</div>}

                    {filteredTasks.length > 0 ? (
                        <Card padding="none" className="overflow-hidden">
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
                                        {groupedTasks.map((sg) => {
                                            const isCollapsed = Boolean(collapsedTaskStatuses[sg.status]);
                                            const pillClass =
                                                CLICKUP_STATUS_BADGE_STYLES[sg.status] ??
                                                'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200';

                                            return (
                                                <React.Fragment key={sg.status}>
                                                    <tr className="border-b border-[color:var(--border)]/70 bg-[color:var(--soft-surface)]/20">
                                                        <td colSpan={5} className="py-1.5 pl-4 pr-3">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setCollapsedTaskStatuses((prev) => ({
                                                                        ...prev,
                                                                        [sg.status]: !prev[sg.status],
                                                                    }))
                                                                }
                                                                className="inline-flex items-center gap-2 cursor-pointer"
                                                            >
                                                                {isCollapsed ? (
                                                                    <ChevronRight className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                                ) : (
                                                                    <ChevronDown className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                                )}
                                                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[0.625rem] font-medium uppercase tracking-wide ${pillClass}`}>
                                                                    {sg.status}
                                                                </span>
                                                                <span className="text-xs font-normal text-[color:var(--muted)] tabular-nums">
                                                                    {sg.items.length}
                                                                </span>
                                                            </button>
                                                        </td>
                                                    </tr>
                                                    {!isCollapsed &&
                                                        sg.items.map((task) => {
                                                            const mappedRowTask: TaskListRowTask & { rawTask: TaskItem } = {
                                                                id: task.id,
                                                                title: task.title,
                                                                description: task.description,
                                                                status: task.status,
                                                                priority: task.priority ?? 'Medium',
                                                                requires_review: task.requires_review,
                                                                due_date: task.due_date,
                                                                due_date_raw: task.due_date_raw,
                                                                is_overdue: Boolean(task.due_date_raw && task.status !== 'Completed' && task.due_date_raw < todayYmd),
                                                                assignee: task.assignee,
                                                                assignees: task.assignees,
                                                                activity: { id: activity.id, title: activity.title },
                                                                checklist_total: task.checklist_items?.length ?? 0,
                                                                checklist_completed: task.checklist_items?.filter((i) => i.is_completed).length ?? 0,
                                                                evidences: task.evidences ?? [],
                                                                can: {
                                                                    editDetails: task.can.editDetails,
                                                                    assistAssignment: task.can.assistAssignment,
                                                                    review: task.can.review,
                                                                },
                                                                rawTask: task,
                                                            };

                                                            return (
                                                                <TaskListRow
                                                                    key={task.id}
                                                                    projectId={projectId}
                                                                    committeeId={committeeId}
                                                                    task={mappedRowTask}
                                                                    eligibleAssignees={mappedAssignees}
                                                                    updatingAssigneeTaskId={statusUpdatingTaskId}
                                                                    savingTaskKey={savingTaskKey}
                                                                    onInlineAssignTask={(r, nextIds) => onInlineAssignTask(r.rawTask, nextIds)}
                                                                    onInlinePatchTask={(r, f, p) => onInlinePatchTask(r.rawTask, f, p)}
                                                                    onOpenTaskModal={(r) => onOpenTaskModal(r.rawTask)}
                                                                />
                                                            );
                                                        })}
                                                </React.Fragment>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            {totalFilteredTasks > 0 && (
                                <div className="px-4 py-2 border-t border-[color:var(--border)] bg-[color:var(--soft-surface)]/25">
                                    <Pagination
                                        compact
                                        currentPage={tasksPage}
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
                                </div>
                            )}
                        </Card>
                    ) : (
                        <Card className="p-8 text-center space-y-2">
                            <ListTodo className="w-8 h-8 text-[color:var(--muted)] mx-auto opacity-60" />
                            <p className="text-sm font-semibold text-[color:var(--text)]">No matching tasks</p>
                            <p className="text-xs text-[color:var(--muted)]">
                                No tasks match the selected status, assignee, or search filter.
                            </p>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    setTaskStatusFilter([]);
                                    setTaskAssigneeFilter([]);
                                    setTaskSearchQuery('');
                                }}
                                className="mt-2 cursor-pointer"
                            >
                                Reset filters
                            </Button>
                        </Card>
                    )}
                </div>
            ) : !isInlineAddingTask ? (
                <EmptyState
                    title="No tasks created yet"
                    description="Break down this deliverable into actionable tasks and assign them to committee members."
                    actionNode={activity.can.createTask ? addTaskButton : undefined}
                />
            ) : activity.can.createTask ? (
                inlineForm
            ) : null}
        </>
    );
}

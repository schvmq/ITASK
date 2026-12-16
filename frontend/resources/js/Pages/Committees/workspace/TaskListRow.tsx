import React, { useEffect, useRef, useState } from 'react';
import { GitBranch, Loader2, Paperclip, Pencil } from 'lucide-react';
import { Button } from '@/Components/Button';
import { InlineAssigneePopover } from '@/Components/Tasks/InlineAssigneePopover';
import { AssigneeHoverTooltip } from '@/Components/Tasks/AssigneeHoverTooltip';
import { InlineDatePopover } from '@/Components/Tasks/InlineDatePopover';
import { InlinePriorityPopover, type TaskPriorityLevel } from '@/Components/Tasks/InlinePriorityPopover';
import { getAvatarColor, getInitials, getActivityStatusDot, type CommitteeTaskItem } from './types';

export interface TaskListRowTask {
    id: string;
    title: string;
    description: string | null;
    status: string;
    priority?: string;
    requires_review?: boolean;
    due_date: string | null;
    due_date_raw: string | null;
    is_overdue?: boolean;
    assignee: { id: number; name: string; email: string } | null;
    assignees?: Array<{ id: number; name: string; email: string }>;
    activity: { id: string; title: string };
    checklist_total: number;
    checklist_completed: number;
    evidences: Array<{ id: string }>;
    can: {
        editDetails?: boolean;
        assistAssignment?: boolean;
        review?: boolean;
    };
}

interface TaskListRowProps<TTask extends TaskListRowTask = CommitteeTaskItem> {
    projectId: string;
    committeeId: string;
    task: TTask;
    eligibleAssignees: Array<{ id: number; name: string; email: string; is_co_chair?: boolean }>;
    updatingAssigneeTaskId: string | null;
    savingTaskKey: string | null;
    onInlineAssignTask: (task: TTask, nextIds: number[]) => Promise<void>;
    onInlinePatchTask: (
        task: TTask,
        field: 'title' | 'due_date' | 'priority',
        payload: Record<string, string | null>
    ) => Promise<void>;
    onOpenTaskModal: (task: TTask) => void;
}

export default function TaskListRow<TTask extends TaskListRowTask = CommitteeTaskItem>({
    projectId,
    committeeId,
    task,
    eligibleAssignees,
    updatingAssigneeTaskId,
    savingTaskKey,
    onInlineAssignTask,
    onInlinePatchTask,
    onOpenTaskModal,
}: TaskListRowProps<TTask>) {
    const [isEditingTitle, setIsEditingTitle] = useState(false);
    const [titleDraft, setTitleDraft] = useState(task.title);
    const titleInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        if (!isEditingTitle) {
            setTitleDraft(task.title);
        }
    }, [task.title, isEditingTitle]);

    useEffect(() => {
        if (isEditingTitle) {
            titleInputRef.current?.focus();
            titleInputRef.current?.select();
        }
    }, [isEditingTitle]);

    const isCompleted = task.status === 'Completed';
    const canEditConfig = Boolean(task.can.editDetails && !isCompleted);
    const canAssign = Boolean((task.can.assistAssignment || task.can.editDetails) && !isCompleted);

    const assignedUsers =
        task.assignees && task.assignees.length > 0
            ? task.assignees
            : task.assignee
            ? [task.assignee]
            : [];

    const commitTitleEdit = async () => {
        const trimmed = titleDraft.trim();
        setIsEditingTitle(false);
        if (!trimmed || trimmed === task.title) {
            setTitleDraft(task.title);
            return;
        }
        await onInlinePatchTask(task, 'title', { title: trimmed });
    };

    const isSavingTitle = savingTaskKey === `${task.id}:title`;

    return (
        <tr className="group border-b border-[color:var(--border)] last:border-b-0 hover:bg-[color:var(--soft-surface)]/45 transition-colors">
            {/* Name column (ONLY Task Name is bold) */}
            <td className="py-2.5 pl-4 pr-3 min-w-[260px]">
                <div className="flex items-center gap-2 min-w-0">
                    <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${getActivityStatusDot(task.status)}`}
                        title={task.status}
                    />

                    {isEditingTitle ? (
                        <input
                            ref={titleInputRef}
                            type="text"
                            value={titleDraft}
                            onChange={(e) => setTitleDraft(e.target.value)}
                            onBlur={commitTitleEdit}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    commitTitleEdit();
                                } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setTitleDraft(task.title);
                                    setIsEditingTitle(false);
                                }
                            }}
                            aria-label={`Rename ${task.title}`}
                            className="flex-1 min-w-0 px-2 py-0.5 text-[0.8125rem] font-semibold bg-[color:var(--card)] border border-[color:var(--primary)] rounded outline-none text-[color:var(--text)]"
                        />
                    ) : (
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <button
                                type="button"
                                onClick={() => onOpenTaskModal(task)}
                                className={`text-[0.8125rem] font-semibold text-left truncate cursor-pointer transition-colors ${
                                    isCompleted
                                        ? 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                        : 'text-[color:var(--text)] hover:text-[color:var(--primary)]'
                                }`}
                            >
                                {task.title}
                            </button>

                            {isSavingTitle && (
                                <Loader2 className="w-3 h-3 animate-spin text-[color:var(--muted)] shrink-0" />
                            )}

                            {canEditConfig && !isSavingTitle && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setTitleDraft(task.title);
                                        setIsEditingTitle(true);
                                    }}
                                    aria-label={`Rename task ${task.title}`}
                                    title="Rename task"
                                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-opacity cursor-pointer shrink-0"
                                >
                                    <Pencil className="w-3 h-3" />
                                </button>
                            )}

                            {task.checklist_total > 0 && (
                                <span
                                    className="inline-flex items-center gap-0.5 text-[0.6875rem] font-normal text-[color:var(--muted)] shrink-0"
                                    title={`${task.checklist_completed}/${task.checklist_total} subtasks completed`}
                                >
                                    <GitBranch className="w-3 h-3" />
                                    <span className="tabular-nums">
                                        {task.checklist_completed}/{task.checklist_total}
                                    </span>
                                </span>
                            )}

                            {task.evidences.length > 0 && (
                                <span
                                    className="inline-flex items-center gap-0.5 text-[0.6875rem] font-normal text-[color:var(--muted)] shrink-0"
                                    title={`${task.evidences.length} attachment${task.evidences.length === 1 ? '' : 's'}`}
                                >
                                    <Paperclip className="w-3 h-3" />
                                    <span className="tabular-nums">{task.evidences.length}</span>
                                </span>
                            )}

                            {task.requires_review && !isCompleted && (
                                <span className="hidden lg:inline-flex px-1.5 py-0.5 rounded text-[0.625rem] font-normal bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)] shrink-0">
                                    Review Required
                                </span>
                            )}
                        </div>
                    )}
                </div>
            </td>

            {/* Assignee column (normal weight) */}
            <td className="py-2 px-3 whitespace-nowrap">
                {canAssign ? (
                    <InlineAssigneePopover
                        members={eligibleAssignees}
                        selectedIds={assignedUsers.map((u) => u.id)}
                        isSaving={updatingAssigneeTaskId === String(task.id)}
                        onCommit={(nextIds) => onInlineAssignTask(task, nextIds)}
                        skillContext={{
                            projectId,
                            committeeId,
                            activityId: task.activity.id,
                            taskId: task.id,
                            taskTitle: task.title,
                            taskDescription: task.description,
                        }}
                        triggerVariant="minimal"
                        placeholder=""
                        align="start"
                        ariaLabel={`Assign members to ${task.title}`}
                    />
                ) : assignedUsers.length > 0 ? (
                    <AssigneeHoverTooltip assignees={assignedUsers}>
                        <div
                            title={assignedUsers.map((u) => u.name).join(', ')}
                            className="inline-flex items-center gap-1.5 text-xs font-normal text-[color:var(--text)] cursor-default"
                        >
                            <span className="flex items-center -space-x-1 shrink-0">
                                {assignedUsers.slice(0, 3).map((u) => (
                                    <span
                                        key={u.id}
                                        className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[0.5625rem] font-semibold ring-2 ring-[color:var(--card)] ${getAvatarColor(
                                            u.name
                                        )}`}
                                    >
                                        {getInitials(u.name)}
                                    </span>
                                ))}
                                {assignedUsers.length > 3 && (
                                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[0.5625rem] font-semibold bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] ring-2 ring-[color:var(--card)]">
                                        +{assignedUsers.length - 3}
                                    </span>
                                )}
                            </span>
                            <span className="truncate max-w-[130px] font-normal">
                                {assignedUsers.length === 1
                                    ? assignedUsers[0].name
                                    : `${assignedUsers[0].name.split(' ')[0]} +${assignedUsers.length - 1}`}
                            </span>
                        </div>
                    </AssigneeHoverTooltip>
                ) : (
                    <span className="text-xs font-normal text-[color:var(--muted)]">—</span>
                )}
            </td>

            {/* Due date column (normal weight, inline calendar popover) */}
            <td className="py-2 px-3 whitespace-nowrap">
                <InlineDatePopover
                    value={task.due_date_raw}
                    displayValue={task.due_date}
                    isOverdue={task.is_overdue && !isCompleted}
                    disabled={!canEditConfig}
                    isSaving={savingTaskKey === `${task.id}:due_date`}
                    onSelectDate={(ymd) => onInlinePatchTask(task, 'due_date', { due_date: ymd })}
                    ariaLabel={`Edit due date for ${task.title}`}
                />
            </td>

            {/* Priority column (normal weight, inline flag picker) */}
            <td className="py-2 px-3 whitespace-nowrap">
                <InlinePriorityPopover
                    value={task.priority}
                    disabled={!canEditConfig}
                    isSaving={savingTaskKey === `${task.id}:priority`}
                    onSelectPriority={(priority: TaskPriorityLevel) =>
                        onInlinePatchTask(task, 'priority', { priority })
                    }
                    ariaLabel={`Edit priority for ${task.title}`}
                />
            </td>

            {/* Action column */}
            <td className="py-2 pl-2 pr-4 whitespace-nowrap text-right">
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
                    <button
                        type="button"
                        onClick={() => onOpenTaskModal(task)}
                        className="px-2.5 py-1 rounded-md text-xs font-normal text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                    >
                        Open
                    </button>
                )}
            </td>
        </tr>
    );
}

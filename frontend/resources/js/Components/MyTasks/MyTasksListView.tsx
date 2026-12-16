import React, { useEffect, useMemo, useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import { AlertTriangle, ChevronDown, ChevronRight, ExternalLink, Pencil, X } from 'lucide-react';
import { openTaskPopup } from '@/Layouts/AppLayout';
import { Button } from '@/Components/Button';
import { Card } from '@/Components/Card';
import { Checkbox } from '@/Components/Checkbox';
import { Pagination } from '@/Components/Pagination';
import { InlineDatePopover } from '@/Components/Tasks/InlineDatePopover';
import { InlinePriorityPopover, type TaskPriorityLevel } from '@/Components/Tasks/InlinePriorityPopover';
import { AssigneeHoverTooltip } from '@/Components/Tasks/AssigneeHoverTooltip';
import { getTaskActiveFirstRank } from '@/lib/filters';
import { MyTask } from './types';
import { InlineTaskPanel } from './InlineTaskPanel';

interface MyTasksListViewProps {
    tasks: MyTask[];
    completingTaskIds: Set<string>;
    isTaskCompleted: (taskId: string, initialStatus: string) => boolean;
    onToggleTaskCompletion: (task: MyTask) => void;
    listGateError: { task: MyTask; message: string } | null;
    onDismissGateError: () => void;
    safePage: number;
    totalPages: number;
    totalItems: number;
    pageSize: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: number) => void;
}

function getInitials(name?: string | null): string {
    if (!name) return '?';
    return name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('');
}

const STATUS_DOT_CLASS: Record<string, string> = {
    'In Progress': 'bg-blue-500',
    'Under Review': 'bg-amber-500',
    Returned: 'bg-rose-500',
    'To Do': 'bg-slate-400',
    Completed: 'bg-emerald-500',
};

export const MyTasksListView: React.FC<MyTasksListViewProps> = React.memo(
    ({
        tasks,
        completingTaskIds,
        isTaskCompleted,
        onToggleTaskCompletion,
        listGateError,
        onDismissGateError,
        safePage,
        totalPages,
        totalItems,
        pageSize,
        onPageChange,
        onPageSizeChange,
    }) => {
        const [expandedTaskIds, setExpandedTaskIds] = useState<Set<string>>(new Set());
        const [collapsedProjects, setCollapsedProjects] = useState<Record<string, boolean>>({});
        const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
        const [titleDraft, setTitleDraft] = useState('');
        const [savingTaskKey, setSavingTaskKey] = useState<string | null>(null);
        const listRef = useRef<HTMLDivElement>(null);
        const titleInputRef = useRef<HTMLInputElement | null>(null);

        useEffect(() => {
            const onKeyDown = (e: KeyboardEvent) => {
                if (e.key === 'Escape') {
                    setExpandedTaskIds(new Set());
                    setEditingTaskId(null);
                }
            };
            window.addEventListener('keydown', onKeyDown);
            return () => window.removeEventListener('keydown', onKeyDown);
        }, []);

        useEffect(() => {
            if (editingTaskId) {
                titleInputRef.current?.focus();
                titleInputRef.current?.select();
            }
        }, [editingTaskId]);

        const toggleRowExpand = (taskId: string) => {
            setExpandedTaskIds((prev) => {
                const next = new Set(prev);
                if (next.has(taskId)) next.delete(taskId);
                else next.add(taskId);
                return next;
            });
        };

        const ensureRowExpanded = (taskId: string) => {
            setExpandedTaskIds((prev) => {
                if (prev.has(taskId)) return prev;
                const next = new Set(prev);
                next.add(taskId);
                return next;
            });
        };

        const patchTaskField = (
            task: MyTask,
            field: 'title' | 'due_date' | 'priority',
            payload: Record<string, string | null>
        ) => {
            const busyKey = `${task.id}:${field}`;
            setSavingTaskKey(busyKey);
            router.patch(
                `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}/tasks/${task.id}`,
                payload,
                {
                    preserveScroll: true,
                    onFinish: () => setSavingTaskKey((prev) => (prev === busyKey ? null : prev)),
                }
            );
        };

        const groupedByProject = useMemo(() => {
            const groups: Array<{ projectId: string; projectTitle: string; items: MyTask[] }> = [];
            const map = new Map<string, { projectId: string; projectTitle: string; items: MyTask[] }>();

            tasks.forEach((task) => {
                const pid = String(task.project.id);
                let g = map.get(pid);
                if (!g) {
                    g = { projectId: pid, projectTitle: task.project.title, items: [] };
                    map.set(pid, g);
                    groups.push(g);
                }
                g.items.push(task);
            });

            groups.forEach((g) => {
                g.items.sort((a, b) => {
                    const aStatus = isTaskCompleted(a.id, a.status) ? 'Completed' : a.status;
                    const bStatus = isTaskCompleted(b.id, b.status) ? 'Completed' : b.status;
                    return getTaskActiveFirstRank(aStatus) - getTaskActiveFirstRank(bStatus);
                });
            });

            return groups;
        }, [tasks, isTaskCompleted]);

        return (
            <div ref={listRef} className="space-y-4">
                {listGateError && (
                    <div className="p-3 rounded-[10px] bg-[color:var(--status-danger-bg)] border border-[color:var(--status-danger-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                            <AlertTriangle className="w-4 h-4 text-[color:var(--status-danger-text)] shrink-0 mt-0.5" />
                            <p className="text-[0.8125rem] font-normal text-[color:var(--status-danger-text)]">
                                {listGateError.message}
                            </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                    ensureRowExpanded(listGateError.task.id);
                                    onDismissGateError();
                                }}
                            >
                                Expand inline
                            </Button>
                            <button
                                type="button"
                                onClick={onDismissGateError}
                                className="p-1 text-[color:var(--status-danger-text)] cursor-pointer"
                                aria-label="Dismiss error"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                )}

                {groupedByProject.map((group) => {
                    const isProjectCollapsed = Boolean(collapsedProjects[group.projectId]);
                    return (
                        <div
                            key={group.projectId}
                            className="bg-[color:var(--surface)] border border-[color:var(--border)] rounded-[12px] overflow-hidden"
                        >
                            {/* Project Group Header */}
                            <div className="px-4 py-2.5 bg-[color:var(--soft-surface)]/45 border-b border-[color:var(--border)] flex items-center justify-between gap-2">
                                <button
                                    type="button"
                                    onClick={() =>
                                        setCollapsedProjects((prev) => ({
                                            ...prev,
                                            [group.projectId]: !prev[group.projectId],
                                        }))
                                    }
                                    className="inline-flex items-center gap-2 text-left min-w-0 cursor-pointer"
                                >
                                    {isProjectCollapsed ? (
                                        <ChevronRight className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                                    ) : (
                                        <ChevronDown className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                                    )}
                                    <span className="text-[0.84375rem] font-medium text-[color:var(--text)] truncate">
                                        {group.projectTitle}
                                    </span>
                                    <span className="text-xs font-normal text-[color:var(--muted)] tabular-nums shrink-0">
                                        {group.items.length}
                                    </span>
                                </button>
                            </div>

                            {!isProjectCollapsed && (
                                <div className="overflow-x-auto">
                                    <table className="table-fixed w-full min-w-[740px] text-left border-collapse">
                                        <colgroup>
                                            <col />
                                            <col className="w-[185px]" />
                                            <col className="w-[120px]" />
                                            <col className="w-[110px]" />
                                            <col className="w-[125px]" />
                                        </colgroup>
                                        <thead>
                                            <tr className="border-b border-[color:var(--border)] text-[0.6875rem] font-normal text-[color:var(--muted)]">
                                                <th className="py-2 pl-5 pr-3 font-normal">Name</th>
                                                <th className="py-2 px-3 font-normal">Assignee</th>
                                                <th className="py-2 px-3 font-normal">Status</th>
                                                <th className="py-2 px-3 font-normal">Due date</th>
                                                <th className="py-2 pl-3 pr-5 font-normal text-right">Priority</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[color:var(--border)] text-[0.84375rem]">
                                            {group.items.map((task) => {
                                                const isCompleting = completingTaskIds.has(task.id);
                                                const isCompleted = isTaskCompleted(task.id, task.status);
                                                const statusText = isCompleted ? 'Completed' : task.status;
                                                const isExpanded = expandedTaskIds.has(task.id);
                                                const canEditConfig = Boolean(
                                                    (task.can?.editDetails || task.can?.manageConfig) && !isCompleted
                                                );
                                                const deliverableUrl =
                                                    task.action_url ||
                                                    `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}`;

                                                return (
                                                    <React.Fragment key={task.id}>
                                                        <tr
                                                            data-task-row={task.id}
                                                            onClick={() => toggleRowExpand(task.id)}
                                                            className={`transition-colors cursor-pointer group ${
                                                                isExpanded
                                                                    ? 'bg-[color:var(--soft-surface)]/65'
                                                                    : 'hover:bg-[color:var(--soft-surface)]/40'
                                                            } ${isCompleting ? 'opacity-40 pointer-events-none' : ''}`}
                                                        >
                                                            {/* TASK NAME (ONLY bold text in row) */}
                                                            <td className="py-2.5 pl-5 pr-3">
                                                                <div
                                                                    className="flex items-center gap-2 min-w-0"
                                                                    onClick={(e) => e.stopPropagation()}
                                                                >
                                                                    <Checkbox
                                                                        checked={isCompleted}
                                                                        disabled={!(task.can?.update === true && (task.can?.updateStatus ?? true))}
                                                                        onChange={() => {
                                                                            if (task.can?.update === true && (task.can?.updateStatus ?? true)) {
                                                                                onToggleTaskCompletion(task);
                                                                            }
                                                                        }}
                                                                        aria-label={`Toggle completion for ${task.title}`}
                                                                    />
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => toggleRowExpand(task.id)}
                                                                        aria-expanded={isExpanded}
                                                                        aria-label={isExpanded ? `Collapse ${task.title}` : `Expand ${task.title}`}
                                                                        className="p-0.5 rounded text-[color:var(--muted)] hover:text-[color:var(--accent)] cursor-pointer shrink-0"
                                                                    >
                                                                        {isExpanded ? (
                                                                            <ChevronDown className="w-3.5 h-3.5 text-[color:var(--accent)] shrink-0" />
                                                                        ) : (
                                                                            <ChevronRight className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                                                        )}
                                                                    </button>

                                                                    {editingTaskId === task.id ? (
                                                                        <input
                                                                            ref={titleInputRef}
                                                                            type="text"
                                                                            value={titleDraft}
                                                                            onChange={(e) => setTitleDraft(e.target.value)}
                                                                            onBlur={() => {
                                                                                const trimmed = titleDraft.trim();
                                                                                setEditingTaskId(null);
                                                                                if (trimmed && trimmed !== task.title) {
                                                                                    patchTaskField(task, 'title', { title: trimmed });
                                                                                }
                                                                            }}
                                                                            onKeyDown={(e) => {
                                                                                if (e.key === 'Enter') {
                                                                                    e.preventDefault();
                                                                                    const trimmed = titleDraft.trim();
                                                                                    setEditingTaskId(null);
                                                                                    if (trimmed && trimmed !== task.title) {
                                                                                        patchTaskField(task, 'title', { title: trimmed });
                                                                                    }
                                                                                } else if (e.key === 'Escape') {
                                                                                    e.preventDefault();
                                                                                    setEditingTaskId(null);
                                                                                }
                                                                            }}
                                                                            className="flex-1 min-w-0 px-2 py-0.5 text-[0.8125rem] font-semibold bg-[color:var(--card)] border border-[color:var(--primary)] rounded outline-none text-[color:var(--text)]"
                                                                        />
                                                                    ) : (
                                                                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() =>
                                                                                    openTaskPopup({
                                                                                        ...task,
                                                                                        is_assigned_to_me: task.is_mine,
                                                                                    })
                                                                                }
                                                                                className="text-left min-w-0 cursor-pointer"
                                                                            >
                                                                                <span
                                                                                    className={`font-semibold text-[color:var(--text)] hover:text-[color:var(--accent)] transition-colors truncate block ${
                                                                                        isCompleted ? 'line-through text-[color:var(--muted)]' : ''
                                                                                    }`}
                                                                                >
                                                                                    {task.title}
                                                                                </span>
                                                                            </button>
                                                                            {canEditConfig && (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        setTitleDraft(task.title);
                                                                                        setEditingTaskId(task.id);
                                                                                    }}
                                                                                    aria-label={`Rename ${task.title}`}
                                                                                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer shrink-0"
                                                                                >
                                                                                    <Pencil className="w-3 h-3" />
                                                                                </button>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </td>

                                                            {/* ASSIGNEE (normal weight, hover tooltip shows all assignees) */}
                                                            <td className="py-2.5 px-3 whitespace-nowrap">
                                                                {(() => {
                                                                    const assignedUsers =
                                                                        task.assignees && task.assignees.length > 0
                                                                            ? task.assignees
                                                                            : task.assignee
                                                                            ? [task.assignee]
                                                                            : [];
                                                                    if (assignedUsers.length === 0) {
                                                                        return (
                                                                            <span className="text-xs font-normal text-[color:var(--muted)]">
                                                                                Unassigned
                                                                            </span>
                                                                        );
                                                                    }
                                                                    return (
                                                                        <AssigneeHoverTooltip assignees={assignedUsers}>
                                                                            <span
                                                                                title={assignedUsers.map((u) => u.name).join(', ')}
                                                                                className="inline-flex items-center gap-1.5 text-xs font-normal text-[color:var(--text)] cursor-default"
                                                                            >
                                                                                <span className="flex items-center -space-x-1 shrink-0">
                                                                                    {assignedUsers.slice(0, 3).map((u) => (
                                                                                        <span
                                                                                            key={u.id}
                                                                                            className="w-5 h-5 rounded-full bg-[color:var(--accent)] text-white text-[0.59375rem] font-semibold ring-2 ring-[color:var(--surface)] flex items-center justify-center shrink-0"
                                                                                        >
                                                                                            {getInitials(u.name)}
                                                                                        </span>
                                                                                    ))}
                                                                                </span>
                                                                                <span className="truncate max-w-[130px]">
                                                                                    {assignedUsers.length === 1
                                                                                        ? assignedUsers[0].name
                                                                                        : `${assignedUsers[0].name.split(' ')[0]} +${assignedUsers.length - 1}`}
                                                                                </span>
                                                                            </span>
                                                                        </AssigneeHoverTooltip>
                                                                    );
                                                                })()}
                                                            </td>

                                                            {/* STATUS (normal weight) */}
                                                            <td className="py-2.5 px-3 whitespace-nowrap">
                                                                <span className="inline-flex items-center gap-1.5 text-xs font-normal text-[color:var(--text-secondary)]">
                                                                    <span
                                                                        className={`w-2 h-2 rounded-full ${
                                                                            STATUS_DOT_CLASS[statusText] ?? 'bg-slate-400'
                                                                        }`}
                                                                    />
                                                                    <span>{statusText}</span>
                                                                </span>
                                                            </td>

                                                            {/* DUE DATE */}
                                                            <td className="py-2.5 px-3 whitespace-nowrap">
                                                                <InlineDatePopover
                                                                    value={task.due_date_raw ?? task.due_date}
                                                                    displayValue={task.due_date_formatted}
                                                                    isOverdue={task.is_overdue && !isCompleted}
                                                                    disabled={!canEditConfig}
                                                                    isSaving={savingTaskKey === `${task.id}:due_date`}
                                                                    onSelectDate={(ymd) =>
                                                                        patchTaskField(task, 'due_date', { due_date: ymd })
                                                                    }
                                                                />
                                                            </td>

                                                            {/* PRIORITY + QUICK ACTIONS */}
                                                            <td className="py-2.5 pl-3 pr-5 whitespace-nowrap text-right">
                                                                <div className="inline-flex items-center justify-end gap-1.5">
                                                                    <InlinePriorityPopover
                                                                        value={task.priority}
                                                                        disabled={!canEditConfig}
                                                                        isSaving={savingTaskKey === `${task.id}:priority`}
                                                                        className={isExpanded ? '' : '-mr-2'}
                                                                        onSelectPriority={(priority: TaskPriorityLevel) =>
                                                                            patchTaskField(task, 'priority', { priority })
                                                                        }
                                                                    />
                                                                    {isExpanded && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                router.visit(deliverableUrl);
                                                                            }}
                                                                            title="Open Deliverable Page"
                                                                            aria-label={`Open Deliverable Page for ${task.title}`}
                                                                            className="w-6 h-6 rounded-[6px] inline-flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--accent)] cursor-pointer"
                                                                        >
                                                                            <ExternalLink className="w-3.5 h-3.5" />
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </td>
                                                        </tr>

                                                        {isExpanded && (
                                                            <tr
                                                                data-task-row={task.id}
                                                                className="bg-[color:var(--surface)]"
                                                            >
                                                                <td colSpan={5} className="px-5 pb-4 pt-1">
                                                                    <InlineTaskPanel task={task} />
                                                                </td>
                                                            </tr>
                                                        )}
                                                    </React.Fragment>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    );
                })}

                <Card padding="none" className="px-4 py-2">
                    <Pagination
                        compact
                        currentPage={safePage}
                        totalPages={totalPages}
                        totalItems={totalItems}
                        pageSize={pageSize}
                        onPageChange={onPageChange}
                        onPageSizeChange={onPageSizeChange}
                        pageSizeOptions={[5, 10, 25]}
                    />
                </Card>
            </div>
        );
    }
);

MyTasksListView.displayName = 'MyTasksListView';

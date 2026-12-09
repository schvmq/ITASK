import React, { useEffect, useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import { AlertTriangle, ChevronDown, ChevronRight, X } from 'lucide-react';
import { Button } from '@/Components/Button';
import { Checkbox } from '@/Components/Checkbox';
import { Pagination } from '@/Components/Pagination';
import { MyTask } from './types';
import { InlineTaskPanel, TaskQuickActionsBar } from './InlineTaskPanel';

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

function formatDueChip(dueDate?: string | null, isOverdue?: boolean): string {
    if (!dueDate) return '';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(`${dueDate.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(due.getTime())) return '';
    const diff = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (isOverdue || diff < 0) return `${Math.abs(diff)}d overdue`;
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    return `in ${diff} days`;
}

function formatShortDate(dueDate?: string | null, formatted?: string | null): string {
    if (dueDate) {
        const d = new Date(`${dueDate.slice(0, 10)}T00:00:00`);
        if (!Number.isNaN(d.getTime())) {
            return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        }
    }
    return formatted || '—';
}

const EVENT_DOT_COLORS = [
    'bg-[#3B82F6]',
    'bg-[#10B981]',
    'bg-[#EC4899]',
    'bg-[#F59E0B]',
    'bg-[#8B5CF6]',
];

function getDotForEvent(id: string): string {
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
    return EVENT_DOT_COLORS[Math.abs(hash) % EVENT_DOT_COLORS.length];
}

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

        const [subtaskFocusMap, setSubtaskFocusMap] = useState<Record<string, number>>({});
        const [attachMap, setAttachMap] = useState<Record<string, number>>({});
        const [quickDoneMap, setQuickDoneMap] = useState<Record<string, number>>({});

        const listRef = useRef<HTMLDivElement>(null);

        useEffect(() => {
            const onKeyDown = (e: KeyboardEvent) => {
                if (e.key === 'Escape') {
                    setExpandedTaskIds(new Set());
                }
            };
            window.addEventListener('keydown', onKeyDown);
            return () => window.removeEventListener('keydown', onKeyDown);
        }, []);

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

        return (
            <div ref={listRef} className="space-y-4">
                {listGateError && (
                    <div className="p-3 rounded-[10px] bg-[color:var(--status-danger-bg)] border border-[color:var(--status-danger-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                            <AlertTriangle className="w-4 h-4 text-[color:var(--status-danger-text)] shrink-0 mt-0.5" />
                            <p className="text-[0.8125rem] font-medium text-[color:var(--status-danger-text)]">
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

                <div className="bg-[color:var(--surface)] border border-[color:var(--border)] rounded-[12px] overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-[color:var(--border)] bg-[color:var(--soft-surface)]/45 text-[0.6875rem] font-semibold uppercase tracking-wider text-[color:var(--muted)]">
                                    <th className="py-2.5 pl-5 pr-3">Task</th>
                                    <th className="py-2.5 px-3">Assignee</th>
                                    <th className="py-2.5 px-3">Event</th>
                                    <th className="py-2.5 px-3">Status</th>
                                    <th className="py-2.5 pl-3 pr-5 text-right">Due</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[color:var(--border)] text-[0.84375rem]">
                                {tasks.map((task) => {
                                    const isCompleting = completingTaskIds.has(task.id);
                                    const isCompleted = isTaskCompleted(task.id, task.status);
                                    const dueChip = formatDueChip(task.due_date, task.is_overdue);
                                    const statusText = isCompleted ? 'Completed' : task.status;
                                    const isExpanded = expandedTaskIds.has(task.id);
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
                                                {/* TASK */}
                                                <td className="py-3 pl-5 pr-3">
                                                    <div
                                                        className="flex items-center gap-2.5 min-w-0"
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
                                                            className="text-left min-w-0 flex-1 cursor-pointer flex items-center gap-2"
                                                        >
                                                            {isExpanded ? (
                                                                <ChevronDown className="w-3.5 h-3.5 text-[color:var(--accent)] shrink-0" />
                                                            ) : (
                                                                <ChevronRight className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                                            )}
                                                            <span
                                                                className={`font-semibold text-[color:var(--text)] group-hover:text-[color:var(--accent)] transition-colors truncate ${
                                                                    isCompleted ? 'line-through text-[color:var(--muted)]' : ''
                                                                }`}
                                                            >
                                                                {task.title}
                                                            </span>
                                                        </button>
                                                    </div>
                                                </td>

                                                {/* ASSIGNEE */}
                                                <td className="py-3 px-3 whitespace-nowrap">
                                                    {task.assignee?.name ? (
                                                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[color:var(--text)]">
                                                            <span className="w-5 h-5 rounded-full bg-[color:var(--accent)] text-white text-[0.59375rem] font-bold flex items-center justify-center shrink-0">
                                                                {getInitials(task.assignee.name)}
                                                            </span>
                                                            <span className="truncate max-w-[130px]">
                                                                {task.assignee.name}
                                                            </span>
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs text-[color:var(--muted)]">
                                                            Unassigned
                                                        </span>
                                                    )}
                                                </td>

                                                {/* EVENT */}
                                                <td className="py-3 px-3 whitespace-nowrap">
                                                    <span className="inline-flex items-center gap-1.5 text-[0.78125rem] text-[color:var(--text)]">
                                                        <span
                                                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${getDotForEvent(task.project.id)}`}
                                                        />
                                                        <span className="truncate max-w-[170px]">
                                                            {task.project.title}
                                                        </span>
                                                    </span>
                                                </td>

                                                {/* STATUS */}
                                                <td className="py-3 px-3 whitespace-nowrap">
                                                    <span
                                                        className={`px-2 py-0.5 rounded-[5px] text-[0.71875rem] font-medium ${
                                                            statusText === 'Returned'
                                                                ? 'bg-[color:var(--status-danger-bg)] text-[color:var(--status-danger-text)]'
                                                                : statusText === 'Completed'
                                                                    ? 'bg-[color:var(--status-success-bg)] text-[color:var(--status-success-text)]'
                                                                    : 'bg-[color:var(--soft-surface)] text-[color:var(--text-secondary)]'
                                                        }`}
                                                    >
                                                        {statusText}
                                                    </span>
                                                </td>

                                                {/* DUE + HOVER QUICK ACTIONS */}
                                                <td className="py-3 pl-3 pr-5 whitespace-nowrap text-right">
                                                    <div className="inline-flex items-center justify-end gap-2">
                                                        {isExpanded ? (
                                                            <div className="inline-flex items-center gap-1">
                                                                <TaskQuickActionsBar
                                                                    task={task}
                                                                    isDone={isCompleted}
                                                                    visible
                                                                    onQuickComplete={() => {
                                                                        ensureRowExpanded(task.id);
                                                                        setQuickDoneMap((m) => ({
                                                                            ...m,
                                                                            [task.id]: (m[task.id] || 0) + 1,
                                                                        }));
                                                                    }}
                                                                    onQuickSubtask={() => {
                                                                        ensureRowExpanded(task.id);
                                                                        setSubtaskFocusMap((m) => ({
                                                                            ...m,
                                                                            [task.id]: (m[task.id] || 0) + 1,
                                                                        }));
                                                                    }}
                                                                    onQuickAttach={() => {
                                                                        ensureRowExpanded(task.id);
                                                                        setAttachMap((m) => ({
                                                                            ...m,
                                                                            [task.id]: (m[task.id] || 0) + 1,
                                                                        }));
                                                                    }}
                                                                    onOpenDeliverable={() => router.visit(deliverableUrl)}
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        toggleRowExpand(task.id);
                                                                    }}
                                                                    aria-label="Collapse details"
                                                                    className="w-6 h-6 rounded-[6px] inline-flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                                                >
                                                                    <X className="w-3.5 h-3.5" />
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <div className="inline-flex items-center gap-2 font-mono text-xs">
                                                                <span className="text-[color:var(--text)] tabular-nums">
                                                                    {formatShortDate(task.due_date, task.due_date_formatted)}
                                                                </span>
                                                                {dueChip && !isCompleted && (
                                                                    <span
                                                                        className={`px-2 py-0.5 rounded-[5px] text-[0.6875rem] ${
                                                                            task.is_overdue
                                                                                ? 'bg-[color:var(--status-danger-bg)] text-[color:var(--status-danger-text)]'
                                                                                : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)]'
                                                                        }`}
                                                                    >
                                                                        {dueChip}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>

                                            {/* Inline Click-Expanded Detail Drawer inside Table */}
                                            {isExpanded && (
                                                <tr
                                                    data-task-row={task.id}
                                                    className="bg-[color:var(--surface)]"
                                                >
                                                    <td colSpan={5} className="px-5 pb-4 pt-1">
                                                        <InlineTaskPanel
                                                            task={task}
                                                            focusSubtaskNonce={subtaskFocusMap[task.id] || 0}
                                                            attachTriggerNonce={attachMap[task.id] || 0}
                                                            quickCompleteNonce={quickDoneMap[task.id] || 0}
                                                        />
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    <div className="px-5 py-3 border-t border-[color:var(--border)] flex justify-between items-center">
                        <Pagination
                            currentPage={safePage}
                            totalPages={totalPages}
                            totalItems={totalItems}
                            pageSize={pageSize}
                            onPageChange={onPageChange}
                            onPageSizeChange={onPageSizeChange}
                            pageSizeOptions={[5, 10, 25]}
                        />
                    </div>
                </div>
            </div>
        );
    }
);

MyTasksListView.displayName = 'MyTasksListView';

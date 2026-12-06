import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Button } from '@/Components/Button';
import { Checkbox } from '@/Components/Checkbox';
import { Pagination } from '@/Components/Pagination';
import { StatusProgressBar } from '@/Components/StatusProgressBar';
import { calculateTaskCompletionPercentage } from '@/lib/progress';
import { MyTask } from './types';

interface MyTasksListViewProps {
    tasks: MyTask[];
    completingTaskIds: Set<string>;
    isTaskCompleted: (taskId: string, initialStatus: string) => boolean;
    onToggleTaskCompletion: (task: MyTask) => void;
    onSelectTask: (task: MyTask) => void;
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
        onSelectTask,
        listGateError,
        onDismissGateError,
        safePage,
        totalPages,
        totalItems,
        pageSize,
        onPageChange,
        onPageSizeChange,
    }) => {
        return (
            <div className="space-y-4">
                {listGateError && (
                    <div className="p-3.5 rounded-[10px] bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                            <p className="text-[13px] font-medium text-rose-800 dark:text-rose-200">
                                {listGateError.message}
                            </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                    onSelectTask(listGateError.task);
                                    onDismissGateError();
                                }}
                            >
                                Open details
                            </Button>
                            <button
                                type="button"
                                onClick={onDismissGateError}
                                className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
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
                                <tr className="border-b border-[color:var(--border)] bg-[color:var(--soft-surface)]/45 text-[11px] font-semibold uppercase tracking-wider text-[color:var(--muted)]">
                                    <th className="py-3 pl-5 pr-3">Task</th>
                                    <th className="py-3 px-3">Assignee</th>
                                    <th className="py-3 px-3">Event</th>
                                    <th className="py-3 px-3">Status</th>
                                    <th className="py-3 pl-3 pr-5 text-right">Due</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[color:var(--border)] text-[13.5px]">
                                {tasks.map((task) => {
                                    const isCompleting = completingTaskIds.has(task.id);
                                    const isCompleted = isTaskCompleted(task.id, task.status);
                                    const dueChip = formatDueChip(task.due_date, task.is_overdue);
                                    const statusText = isCompleted ? 'Completed' : task.status;

                                    return (
                                        <tr
                                            key={task.id}
                                            onClick={() => onSelectTask(task)}
                                            className={`hover:bg-[color:var(--soft-surface)]/50 transition-colors cursor-pointer group ${
                                                isCompleting ? 'opacity-40 pointer-events-none' : ''
                                            }`}
                                        >
                                            {/* TASK */}
                                            <td className="py-3.5 pl-5 pr-3">
                                                <div
                                                    className="flex items-center gap-2.5 min-w-0"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    <Checkbox
                                                        checked={isCompleted}
                                                        disabled={!task.is_mine}
                                                        onChange={() => {
                                                            if (task.is_mine) {
                                                                onToggleTaskCompletion(task);
                                                            }
                                                        }}
                                                        aria-label={`Toggle completion for ${task.title}`}
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => onSelectTask(task)}
                                                        className="text-left min-w-0 flex-1 cursor-pointer space-y-1"
                                                    >
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <span
                                                                className={`font-semibold text-[color:var(--text)] group-hover:text-[color:var(--accent)] transition-colors ${
                                                                    isCompleted ? 'line-through text-[color:var(--muted)]' : ''
                                                                }`}
                                                            >
                                                                {task.title}
                                                            </span>
                                                            <span className="text-[12px] text-[color:var(--muted)]">
                                                                {task.committee.name}
                                                            </span>
                                                        </div>
                                                        <div className="flex items-center gap-2 max-w-[180px]">
                                                            <StatusProgressBar
                                                                progress={calculateTaskCompletionPercentage({
                                                                    status: statusText,
                                                                    checklistCompleted: task.checklist_completed,
                                                                    checklistTotal: task.checklist_total,
                                                                })}
                                                                status={statusText}
                                                                isCompleted={isCompleted}
                                                                size="xs"
                                                                ariaLabel={`${task.title} completion`}
                                                            />
                                                            <span className="font-mono text-[10.5px] text-[color:var(--muted)] tabular-nums shrink-0">
                                                                {task.checklist_total > 0
                                                                    ? `${task.checklist_completed}/${task.checklist_total}`
                                                                    : `${calculateTaskCompletionPercentage({ status: statusText })}%`}
                                                            </span>
                                                        </div>
                                                    </button>
                                                </div>
                                            </td>

                                            {/* ASSIGNEE */}
                                            <td className="py-3.5 px-3 whitespace-nowrap">
                                                {task.assignee?.name ? (
                                                    <span className="inline-flex items-center gap-2 pr-2.5 pl-1 py-0.5 rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] text-[12px] font-medium text-[color:var(--text)]">
                                                        <span className="w-5 h-5 rounded-full bg-[color:var(--accent)] text-white text-[9.5px] font-bold flex items-center justify-center shrink-0">
                                                            {getInitials(task.assignee.name)}
                                                        </span>
                                                        <span className="truncate max-w-[130px]">
                                                            {task.assignee.name}
                                                        </span>
                                                    </span>
                                                ) : (
                                                    <span className="text-[12px] text-[color:var(--muted)]">
                                                        Unassigned
                                                    </span>
                                                )}
                                            </td>

                                            {/* EVENT */}
                                            <td className="py-3.5 px-3 whitespace-nowrap">
                                                <span className="inline-flex items-center gap-1.5 text-[12.5px] text-[color:var(--text)]">
                                                    <span
                                                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${getDotForEvent(task.project.id)}`}
                                                    />
                                                    <span className="truncate max-w-[170px]">
                                                        {task.project.title}
                                                    </span>
                                                </span>
                                            </td>

                                            {/* STATUS */}
                                            <td className="py-3.5 px-3 whitespace-nowrap">
                                                <span
                                                    className={`px-2 py-0.5 rounded-[5px] text-[11.5px] font-medium ${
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

                                            {/* DUE */}
                                            <td className="py-3.5 pl-3 pr-5 whitespace-nowrap text-right">
                                                <div className="inline-flex items-center gap-2 font-mono text-[12px]">
                                                    <span className="text-[color:var(--text)] tabular-nums">
                                                        {formatShortDate(task.due_date, task.due_date_formatted)}
                                                    </span>
                                                    {dueChip && !isCompleted && (
                                                        <span
                                                            className={`px-2 py-0.5 rounded-[5px] text-[11px] ${
                                                                task.is_overdue
                                                                    ? 'bg-[color:var(--status-danger-bg)] text-[color:var(--status-danger-text)]'
                                                                    : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)]'
                                                            }`}
                                                        >
                                                            {dueChip}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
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

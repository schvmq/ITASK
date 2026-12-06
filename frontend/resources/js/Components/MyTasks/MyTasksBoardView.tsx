import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { StatusProgressBar } from '@/Components/StatusProgressBar';
import { calculateTaskCompletionPercentage } from '@/lib/progress';
import { MyTask } from './types';

interface MyTasksBoardViewProps {
    tasks: MyTask[];
    isTaskCompleted: (taskId: string, initialStatus: string) => boolean;
    onSelectTask: (task: MyTask) => void;
    onAddTask?: () => void;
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
    if (!dueDate) return 'No date';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(`${dueDate.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(due.getTime())) return dueDate;
    const diff = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (isOverdue || diff < 0) return `${Math.abs(diff)}d overdue`;
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    return `in ${diff} days`;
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

const CARD_CAP = 3;

export const MyTasksBoardView: React.FC<MyTasksBoardViewProps> = React.memo(
    ({ tasks, isTaskCompleted, onSelectTask, onAddTask }) => {
        const [expandedCols, setExpandedCols] = useState<Set<string>>(new Set());

        const toggleColExpand = (colId: string) => {
            setExpandedCols((prev) => {
                const next = new Set(prev);
                if (next.has(colId)) next.delete(colId);
                else next.add(colId);
                return next;
            });
        };

        const returnedTasksCount = tasks.filter(
            (t) => !isTaskCompleted(t.id, t.status) && t.status === 'Returned'
        ).length;

        const columns = [
            { id: 'To Do', title: 'To Do' },
            { id: 'In Progress', title: 'In Progress' },
            { id: 'Under Review', title: 'Under Review' },
            ...(returnedTasksCount > 0 ? [{ id: 'Returned', title: 'Returned' }] : []),
            { id: 'Completed', title: 'Completed' },
        ];

        return (
            <div
                className={`grid grid-cols-1 md:grid-cols-2 ${
                    columns.length === 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
                } gap-4`}
            >
                {columns.map((col) => {
                    const colTasks = tasks.filter((t) => {
                        const isDone = isTaskCompleted(t.id, t.status);
                        if (col.id === 'Completed') return isDone;
                        if (isDone) return false;
                        return t.status === col.id;
                    });

                    const isExpanded = expandedCols.has(col.id);
                    const visibleTasks = isExpanded ? colTasks : colTasks.slice(0, CARD_CAP);
                    const hiddenCount = Math.max(0, colTasks.length - CARD_CAP);

                    return (
                        <div
                            key={col.id}
                            className="rounded-[12px] bg-[color:var(--soft-surface)] border border-[color:var(--border)]/60 p-3 flex flex-col min-h-[320px]"
                        >
                            {/* Clean Column Header */}
                            <div className="flex items-center justify-between px-1 pb-3">
                                <h3 className="text-[13px] font-semibold text-[color:var(--text)]">
                                    {col.title}
                                </h3>
                                <span className="font-mono text-[12px] text-[color:var(--muted)] tabular-nums">
                                    {colTasks.length}
                                </span>
                            </div>

                            {/* Minimal White Cards */}
                            <div className="space-y-2.5 flex-1">
                                {visibleTasks.map((task) => {
                                    const isDone = isTaskCompleted(task.id, task.status);
                                    const isReturned = !isDone && task.status === 'Returned';
                                    return (
                                        <button
                                            key={`kanban-${task.id}`}
                                            type="button"
                                            onClick={() => onSelectTask(task)}
                                            className="w-full text-left p-3.5 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--surface)] hover:border-[color:var(--accent)] cursor-pointer transition-colors space-y-3 block"
                                        >
                                            <div className="space-y-1">
                                                <h4
                                                    className={`text-[13.5px] font-semibold text-[color:var(--text)] leading-snug line-clamp-2 ${
                                                        isDone ? 'line-through opacity-60' : ''
                                                    }`}
                                                >
                                                    {task.title}
                                                </h4>

                                                <p className="inline-flex items-center gap-1.5 text-[11.5px] text-[color:var(--muted)] max-w-full">
                                                    <span
                                                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${getDotForEvent(task.project.id)}`}
                                                    />
                                                    <span className="truncate">{task.project.title}</span>
                                                </p>
                                            </div>

                                            <StatusProgressBar
                                                progress={calculateTaskCompletionPercentage({
                                                    status: isDone ? 'Completed' : task.status,
                                                    checklistCompleted: task.checklist_completed,
                                                    checklistTotal: task.checklist_total,
                                                })}
                                                status={isDone ? 'Completed' : task.status}
                                                isCompleted={isDone}
                                                size="xs"
                                                ariaLabel={`${task.title} completion`}
                                            />

                                            <div className="flex items-center justify-between gap-2 pt-0.5">
                                                <span
                                                    className={`px-2 py-0.5 rounded-[5px] text-[11px] font-mono ${
                                                        isReturned || task.is_overdue
                                                            ? 'bg-[color:var(--status-danger-bg)] text-[color:var(--status-danger-text)]'
                                                            : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)]'
                                                    }`}
                                                >
                                                    {isReturned
                                                        ? 'Returned'
                                                        : formatDueChip(task.due_date, task.is_overdue)}
                                                </span>

                                                <div className="flex items-center gap-2 shrink-0">
                                                    {task.checklist_total > 0 && (
                                                        <span className="font-mono text-[11px] text-[color:var(--muted)] tabular-nums">
                                                            {task.checklist_completed}/{task.checklist_total}
                                                        </span>
                                                    )}
                                                    {task.assignee?.name && (
                                                        <span
                                                            title={task.assignee.name}
                                                            className="w-6 h-6 rounded-full bg-[color:var(--accent)] text-white text-[10px] font-bold inline-flex items-center justify-center shrink-0"
                                                        >
                                                            {getInitials(task.assignee.name)}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })}

                                {hiddenCount > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => toggleColExpand(col.id)}
                                        className="w-full py-1.5 text-[12px] font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors cursor-pointer"
                                    >
                                        {isExpanded ? 'Show top 3' : `+${hiddenCount} more`}
                                    </button>
                                )}
                            </div>

                            {onAddTask && (
                                <button
                                    type="button"
                                    onClick={onAddTask}
                                    className="mt-2.5 px-2 py-1.5 rounded-[6px] text-[12.5px] font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-black/5 dark:hover:bg-white/5 inline-flex items-center gap-1.5 transition-colors cursor-pointer self-start"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Add task</span>
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>
        );
    }
);

MyTasksBoardView.displayName = 'MyTasksBoardView';

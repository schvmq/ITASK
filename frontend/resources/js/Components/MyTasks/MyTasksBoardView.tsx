import React from 'react';
import { CheckSquare } from 'lucide-react';
import { MyTask } from './types';
import { KANBAN_COLUMNS, renderDaysBadge, renderPriorityBadge } from './taskUtils';

interface MyTasksBoardViewProps {
    tasks: MyTask[];
    isTaskCompleted: (taskId: string, initialStatus: string) => boolean;
    onSelectTask: (task: MyTask) => void;
}

export const MyTasksBoardView: React.FC<MyTasksBoardViewProps> = React.memo(({
    tasks,
    isTaskCompleted,
    onSelectTask,
}) => {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 pt-4">
            {KANBAN_COLUMNS.map((col) => {
                const colTasks = tasks.filter((t) => {
                    const isDone = isTaskCompleted(t.id, t.status);
                    if (col.id === 'Completed') return isDone;
                    if (isDone) return false;
                    return t.status === col.id;
                });

                return (
                    <div
                        key={col.id}
                        className={`rounded-xl border ${col.color} bg-[color:var(--soft-surface)]/40 p-3 flex flex-col min-h-[420px]`}
                    >
                        {/* Column Header */}
                        <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-[color:var(--border)]">
                            <div className="flex items-center gap-2">
                                <h3 className="text-[13px] font-bold text-[color:var(--text)]">
                                    {col.title}
                                </h3>
                                <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-[color:var(--card)] text-[color:var(--muted)] border border-[color:var(--border)] tabular-nums">
                                    {colTasks.length}
                                </span>
                            </div>
                        </div>

                        {/* Column Cards */}
                        <div className="space-y-2.5 flex-1 overflow-y-auto">
                            {colTasks.length === 0 ? (
                                <div className="py-8 text-center text-[12px] text-[color:var(--muted)]">
                                    No tasks
                                </div>
                            ) : (
                                colTasks.map((task) => {
                                    const isDone = isTaskCompleted(task.id, task.status);
                                    return (
                                        <div
                                            key={`kanban-${task.id}`}
                                            onClick={() => onSelectTask(task)}
                                            className="p-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] hover:border-[color:var(--primary)] hover:shadow-xs hover:-translate-y-0.5 cursor-pointer transition-all duration-150 space-y-2"
                                        >
                                            {/* Top tag & priority */}
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-[11px] font-semibold text-[color:var(--muted)] truncate">
                                                    {task.project.title}
                                                </span>
                                                <div className="shrink-0 flex items-center gap-1.5">
                                                    {renderPriorityBadge(task.priority)}
                                                </div>
                                            </div>

                                            {/* Task Title */}
                                            <h4 className={`text-[13px] font-bold text-[color:var(--text)] line-clamp-2 ${isDone ? 'line-through opacity-70' : ''}`}>
                                                {task.title}
                                            </h4>

                                            {/* Activity / committee breadcrumb */}
                                            <p className="text-[11px] text-[color:var(--muted)] truncate">
                                                {task.committee.name} · {task.activity.title}
                                            </p>

                                            {/* Footer: Due date, checklist ratio */}
                                            <div className="pt-2 border-t border-[color:var(--border)] flex items-center justify-between text-[11px] text-[color:var(--muted)]">
                                                <div className="flex items-center gap-1">
                                                    {renderDaysBadge(task, isDone)}
                                                </div>

                                                {task.checklist_total > 0 && (
                                                    <div className="flex items-center gap-1 tabular-nums font-medium text-[color:var(--muted)]">
                                                        <CheckSquare className="w-3 h-3 text-[color:var(--primary)]" />
                                                        <span>
                                                            {task.checklist_completed}/{task.checklist_total}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
});

MyTasksBoardView.displayName = 'MyTasksBoardView';

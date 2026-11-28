import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Badge } from '@/Components/Badge';
import { Button } from '@/Components/Button';
import { Checkbox } from '@/Components/Checkbox';
import { Pagination } from '@/Components/Pagination';
import { MyTask, TaskGroup } from './types';
import { renderDaysBadge, renderPriorityBadge } from './taskUtils';

interface MyTasksListViewProps {
    groupedListTasks: TaskGroup[];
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

export const MyTasksListView: React.FC<MyTasksListViewProps> = React.memo(({
    groupedListTasks,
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
        <div className="space-y-6 pt-4">
            {listGateError && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                            Open Details
                        </Button>
                        <button
                            type="button"
                            onClick={onDismissGateError}
                            className="p-1 text-rose-500 hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer"
                            aria-label="Dismiss error"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}

            {groupedListTasks.map((group) => (
                <div key={group.id} className="space-y-2">
                    {/* Group Header */}
                    <div className="flex items-center justify-between pb-2 border-b border-[color:var(--border)]">
                        <div className="flex items-center gap-2">
                            <h3 className="text-[15px] font-bold text-[color:var(--text)]">
                                {group.title}
                            </h3>
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)] tabular-nums">
                                {group.tasks.length}
                            </span>
                        </div>
                    </div>

                    {/* Task Rows — no heavy stagger/layout remounting so switching filters/groupings updates smoothly inside the container */}
                    <div className="divide-y divide-[color:var(--border)]">
                        {group.tasks.map((task) => {
                            const isCompleting = completingTaskIds.has(task.id);
                            const isCompleted = isTaskCompleted(task.id, task.status);
                            const missingRequiredEvidence =
                                !isCompleted &&
                                task.requires_review &&
                                (task.evidences?.length ?? 0) === 0;
                            const isLockedForReview = task.status === 'Under Review';
                            const isCheckboxDisabled = !task.is_mine;

                            return (
                                <div
                                    key={task.id}
                                    className={`py-3 first:pt-1 last:pb-1 flex items-start gap-3 transition-colors duration-150 ${
                                        isCompleting ? 'opacity-40 pointer-events-none' : ''
                                    }`}
                                >
                                    {/* Inline Completion Checkbox */}
                                    <div
                                        className={`pt-0.5 shrink-0 ${missingRequiredEvidence || isLockedForReview ? 'opacity-60' : ''}`}
                                        title={
                                            !task.is_mine
                                                ? `Assigned to ${task.assignee?.name || 'team member'} — view details to manage`
                                                : missingRequiredEvidence
                                                ? 'Attach Evidence / MOV in Details before checking off this task'
                                                : isLockedForReview
                                                ? 'Task is currently under review'
                                                : undefined
                                        }
                                    >
                                        <Checkbox
                                            checked={isCompleted}
                                            disabled={isCheckboxDisabled}
                                            onChange={() => {
                                                if (!isCheckboxDisabled) {
                                                    onToggleTaskCompletion(task);
                                                }
                                            }}
                                            aria-label={`Mark task ${task.title} as ${isCompleted ? 'incomplete' : 'completed'}`}
                                        />
                                    </div>

                                    {/* Task Details */}
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center justify-between gap-3 flex-wrap">
                                            <button
                                                type="button"
                                                onClick={() => onSelectTask(task)}
                                                className={`text-[14px] font-semibold text-[color:var(--text)] hover:text-[color:var(--primary)] text-left transition-colors truncate cursor-pointer ${
                                                    isCompleted ? 'line-through text-[color:var(--muted)]' : ''
                                                }`}
                                            >
                                                {task.title}
                                            </button>

                                            <div className="flex items-center gap-2 shrink-0">
                                                {renderPriorityBadge(task.priority)}
                                                {!isCompleted && renderDaysBadge(task, isCompleted)}
                                                <Badge variant={isCompleted ? 'accent' : task.status === 'Under Review' ? 'secondary' : task.status === 'Returned' ? 'danger' : 'soft'}>
                                                    {isCompleted ? 'Completed' : task.status}
                                                </Badge>
                                                <button
                                                    type="button"
                                                    onClick={() => onSelectTask(task)}
                                                    className="px-2.5 py-1 text-[11px] font-semibold text-[color:var(--text)] hover:text-[color:var(--primary)] rounded-[6px] border border-[color:var(--border)] bg-[color:var(--card)] hover:border-[color:var(--primary)]/50 transition-colors cursor-pointer"
                                                >
                                                    Details
                                                </button>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2 text-[12px] text-[color:var(--muted)] mt-1 flex-wrap">
                                            <span className="font-medium text-[color:var(--text)]">
                                                {task.project.title}
                                            </span>
                                            <span>·</span>
                                            <span>{task.committee.name}</span>
                                            <span>·</span>
                                            <span>{task.activity.title}</span>
                                            {task.checklist_total > 0 && (
                                                <>
                                                    <span>·</span>
                                                    <span className="font-medium tabular-nums">
                                                        {task.checklist_completed}/{task.checklist_total} subtasks
                                                    </span>
                                                </>
                                            )}
                                            {task.due_date_formatted && (
                                                <>
                                                    <span>·</span>
                                                    <span className="tabular-nums">Due {task.due_date_formatted}</span>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            ))}

            {/* Pagination for List View */}
            <div className="pt-4 border-t border-[color:var(--border)] flex justify-center w-full">
                <Pagination
                    currentPage={safePage}
                    totalPages={totalPages}
                    totalItems={totalItems}
                    pageSize={pageSize}
                    onPageChange={onPageChange}
                    onPageSizeChange={onPageSizeChange}
                    pageSizeOptions={[10, 25, 50]}
                />
            </div>
        </div>
    );
});

MyTasksListView.displayName = 'MyTasksListView';

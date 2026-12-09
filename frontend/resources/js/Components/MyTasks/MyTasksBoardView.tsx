import React, { useEffect, useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import {
    AlertTriangle,
    Calendar,
    ChevronDown,
    ChevronRight,
    Flag,
    GitBranch,
    GripVertical,
    Paperclip,
    Plus,
    X,
} from 'lucide-react';
import { MyTask } from './types';
import {
    InlineTaskPanel,
    TaskQuickActionsBar,
    formatDueBadge,
    getPriorityMeta,
} from './InlineTaskPanel';

interface MyTasksBoardViewProps {
    tasks: MyTask[];
    isTaskCompleted: (taskId: string, initialStatus: string) => boolean;
    onMoveTaskStatus: (task: MyTask, targetStatus: string) => void;
    moveError?: string | null;
    onDismissMoveError?: () => void;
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

const COLUMN_STYLES: Record<string, { badge: string; dot: string; label: string }> = {
    'To Do': {
        badge: 'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
        dot: 'bg-slate-500',
        label: 'TO DO',
    },
    'In Progress': {
        badge: 'bg-[#FDE8DC] text-[#A23B09] dark:bg-orange-950/60 dark:text-orange-300',
        dot: 'bg-[#C94A0C]',
        label: 'IN PROGRESS',
    },
    'Under Review': {
        badge: 'bg-[#DBEAFE] text-[#1E40AF] dark:bg-blue-950/60 dark:text-blue-300',
        dot: 'bg-[#1D4ED8]',
        label: 'UNDER REVIEW',
    },
    Returned: {
        badge: 'bg-[#FEE2E2] text-[#B42318] dark:bg-rose-950/60 dark:text-rose-300',
        dot: 'bg-[#B42318]',
        label: 'RETURNED',
    },
    Completed: {
        badge: 'bg-[#D1FAE5] text-[#126B46] dark:bg-emerald-950/60 dark:text-emerald-300',
        dot: 'bg-[#126B46]',
        label: 'COMPLETE',
    },
};

const CARD_CAP = 5;

export const MyTasksBoardView: React.FC<MyTasksBoardViewProps> = React.memo(
    ({
        tasks,
        isTaskCompleted,
        onMoveTaskStatus,
        moveError = null,
        onDismissMoveError,
        onAddTask,
    }) => {
        const [expandedCols, setExpandedCols] = useState<Set<string>>(new Set());
        const [expandedTaskIds, setExpandedTaskIds] = useState<Set<string>>(new Set());
        const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
        const [dragOverColId, setDragOverColId] = useState<string | null>(null);

        // Nonce triggers forwarded to the expanded card's InlineTaskPanel
        const [subtaskFocusMap, setSubtaskFocusMap] = useState<Record<string, number>>({});
        const [attachMap, setAttachMap] = useState<Record<string, number>>({});
        const [quickDoneMap, setQuickDoneMap] = useState<Record<string, number>>({});

        const boardRef = useRef<HTMLDivElement>(null);

        useEffect(() => {
            const onKeyDown = (e: KeyboardEvent) => {
                if (e.key === 'Escape') {
                    setExpandedTaskIds(new Set());
                }
            };
            window.addEventListener('keydown', onKeyDown);
            return () => window.removeEventListener('keydown', onKeyDown);
        }, []);

        const toggleTaskExpand = (taskId: string) => {
            setExpandedTaskIds((prev) => {
                const next = new Set(prev);
                if (next.has(taskId)) next.delete(taskId);
                else next.add(taskId);
                return next;
            });
        };

        const ensureTaskExpanded = (taskId: string) => {
            setExpandedTaskIds((prev) => {
                if (prev.has(taskId)) return prev;
                const next = new Set(prev);
                next.add(taskId);
                return next;
            });
        };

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
            <div ref={boardRef} className="space-y-3">
                {moveError && (
                    <div className="p-3 rounded-[10px] bg-[color:var(--status-danger-bg)] border border-[color:var(--status-danger-border)] flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                            <AlertTriangle className="w-4 h-4 text-[color:var(--status-danger-text)] shrink-0" />
                            <p className="text-[0.8125rem] font-medium text-[color:var(--status-danger-text)]">
                                {moveError}
                            </p>
                        </div>
                        {onDismissMoveError && (
                            <button
                                type="button"
                                onClick={onDismissMoveError}
                                className="p-1 text-[color:var(--status-danger-text)] hover:opacity-80 cursor-pointer shrink-0"
                                aria-label="Dismiss drag error"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        )}
                    </div>
                )}

                <div className="flex flex-col md:flex-row gap-3 md:overflow-x-auto pb-2 items-start">
                    {columns.map((col) => {
                        const colTasks = tasks.filter((t) => {
                            const isDone = isTaskCompleted(t.id, t.status);
                            if (col.id === 'Completed') return isDone;
                            if (isDone) return false;
                            return t.status === col.id;
                        });

                        const isColExpanded = expandedCols.has(col.id);
                        const visibleTasks = isColExpanded ? colTasks : colTasks.slice(0, CARD_CAP);
                        const hiddenCount = Math.max(0, colTasks.length - CARD_CAP);
                        const style = COLUMN_STYLES[col.id] || COLUMN_STYLES['To Do'];
                        const isDragTarget = dragOverColId === col.id && draggingTaskId !== null;

                        return (
                            <div
                                key={col.id}
                                data-status-column={col.id}
                                onDragOver={(e) => {
                                    if (!draggingTaskId) return;
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = 'move';
                                    if (dragOverColId !== col.id) {
                                        setDragOverColId(col.id);
                                    }
                                }}
                                onDragLeave={(e) => {
                                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                                        setDragOverColId((curr) => (curr === col.id ? null : curr));
                                    }
                                }}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    const droppedId =
                                        e.dataTransfer.getData('text/plain') || draggingTaskId;
                                    setDraggingTaskId(null);
                                    setDragOverColId(null);
                                    if (droppedId) {
                                        const droppedTask = tasks.find((t) => t.id === droppedId);
                                        if (droppedTask) {
                                            onMoveTaskStatus(droppedTask, col.id);
                                        }
                                    }
                                }}
                                className={`w-full md:flex-1 md:min-w-[245px] rounded-[12px] p-2.5 flex flex-col min-h-[260px] transition-all border ${
                                    isDragTarget
                                        ? 'bg-[color:var(--primary)]/5 border-[color:var(--accent)] ring-2 ring-[color:var(--accent)]/25'
                                        : 'bg-[color:var(--soft-surface)]/80 border-[color:var(--border)]/60'
                                }`}
                            >
                                {/* ClickUp Colored Column Header Pill */}
                                <div className="flex items-center justify-between gap-2 px-1 pb-2.5">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span
                                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] text-[0.6875rem] font-bold tracking-wide uppercase ${style.badge}`}
                                        >
                                            <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                                            <span>{style.label}</span>
                                        </span>
                                        <span className="font-mono text-xs font-medium text-[color:var(--muted)] tabular-nums">
                                            {colTasks.length}
                                        </span>
                                    </div>

                                    {onAddTask && col.id === 'To Do' && (
                                        <button
                                            type="button"
                                            onClick={onAddTask}
                                            title="Add task"
                                            aria-label="Add task"
                                            className="w-6 h-6 rounded-[6px] inline-flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                                        >
                                            <Plus className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>

                                {/* ClickUp Cards (Drag & Drop + Click-Only Subtask Dropdown) */}
                                <div className="space-y-2 flex-1">
                                    {visibleTasks.map((task) => {
                                        const isDone = isTaskCompleted(task.id, task.status);
                                        const isReturned = !isDone && task.status === 'Returned';
                                        const isExpanded = expandedTaskIds.has(task.id);
                                        const isDragging = draggingTaskId === task.id;
                                        const canDrag =
                                            task.can?.update === true &&
                                            (task.can?.updateStatus ?? true) &&
                                            task.status !== 'Under Review' &&
                                            !(Boolean(task.requires_review) && isDone) &&
                                            !isExpanded;

                                        const dueMeta = formatDueBadge(
                                            task.due_date,
                                            task.due_date_formatted,
                                            task.is_overdue
                                        );
                                        const priorityMeta = getPriorityMeta(task.priority);
                                        const evidenceCount = task.evidences?.length ?? 0;
                                        const checklistTotal =
                                            task.checklist_total ?? task.checklist_items?.length ?? 0;
                                        const checklistCompleted =
                                            task.checklist_completed ??
                                            (task.checklist_items?.filter((i) => i.is_completed).length ??
                                                0);

                                        const deliverableUrl =
                                            task.action_url ||
                                            `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}`;

                                        return (
                                            <div
                                                key={`kanban-${task.id}`}
                                                data-task-card={task.id}
                                                data-testid={`task-card-${task.id}`}
                                                draggable={canDrag}
                                                onDragStart={(e) => {
                                                    if (!canDrag) {
                                                        e.preventDefault();
                                                        return;
                                                    }
                                                    e.dataTransfer.setData('text/plain', task.id);
                                                    e.dataTransfer.effectAllowed = 'move';
                                                    setDraggingTaskId(task.id);
                                                }}
                                                onDragEnd={() => {
                                                    setDraggingTaskId(null);
                                                    setDragOverColId(null);
                                                }}
                                                className={`group relative rounded-[10px] border bg-[color:var(--surface)] px-3.5 py-3 transition-all duration-150 ${
                                                    isDragging
                                                        ? 'opacity-45 scale-[0.98] border-dashed border-[color:var(--accent)]'
                                                        : isExpanded
                                                            ? 'border-[color:var(--accent)]/60 shadow-md ring-1 ring-[color:var(--accent)]/15'
                                                            : 'border-[color:var(--border)] shadow-[var(--shadow-2xs)] hover:border-[color:var(--border-strong)]'
                                                } ${canDrag ? 'cursor-grab active:cursor-grabbing' : ''}`}
                                            >
                                                {/* Title Row */}
                                                <div className="min-w-0 space-y-2">
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="flex items-start gap-1.5 min-w-0 flex-1">
                                                            {canDrag && (
                                                                <GripVertical
                                                                    aria-hidden="true"
                                                                    className="w-3.5 h-3.5 mt-0.5 text-[color:var(--muted)]/50 group-hover:text-[color:var(--muted)] shrink-0"
                                                                />
                                                            )}
                                                            {(isReturned || (task.is_overdue && !isDone)) && (
                                                                <span
                                                                    title={
                                                                        isReturned
                                                                            ? 'Returned for revision'
                                                                            : 'Overdue'
                                                                    }
                                                                    className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#B42318] shrink-0"
                                                                />
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleTaskExpand(task.id)}
                                                                className="text-left min-w-0 flex-1 cursor-pointer"
                                                            >
                                                                <h4
                                                                    className={`text-[0.84375rem] font-semibold text-[color:var(--text)] leading-snug ${
                                                                        isExpanded ? '' : 'line-clamp-2'
                                                                    } ${isDone ? 'line-through opacity-60' : ''}`}
                                                                >
                                                                    {task.title}
                                                                </h4>
                                                            </button>
                                                        </div>

                                                        {isExpanded && (
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleTaskExpand(task.id)}
                                                                title="Collapse details"
                                                                aria-label="Collapse details"
                                                                className="w-5 h-5 rounded-[5px] inline-flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] cursor-pointer shrink-0"
                                                            >
                                                                <X className="w-3.5 h-3.5" />
                                                            </button>
                                                        )}
                                                    </div>

                                                    {/* ClickUp Attribute Chips Row (Assignee, Due Date, Priority, MOV count) */}
                                                    <div className="flex flex-wrap items-center gap-1.5 text-[0.6875rem]">
                                                        {task.assignee?.name && (
                                                            <span
                                                                title={task.assignee.name}
                                                                className="w-6 h-6 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)] text-[0.625rem] font-bold inline-flex items-center justify-center shrink-0"
                                                            >
                                                                {getInitials(task.assignee.name)}
                                                            </span>
                                                        )}

                                                        {task.due_date && (
                                                            <span
                                                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] border ${
                                                                    dueMeta.urgent && !isDone
                                                                        ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-300 font-semibold'
                                                                        : 'bg-[color:var(--card)] border-[color:var(--border)] text-[color:var(--text)]'
                                                                }`}
                                                            >
                                                                <Calendar className="w-3 h-3 shrink-0" />
                                                                <span>{dueMeta.text}</span>
                                                            </span>
                                                        )}

                                                        <span
                                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] border border-[color:var(--border)] bg-[color:var(--card)] ${priorityMeta.colorClass}`}
                                                        >
                                                            <Flag className="w-3 h-3 shrink-0" />
                                                            <span>{priorityMeta.label}</span>
                                                        </span>

                                                        {evidenceCount > 0 && (
                                                            <span
                                                                title={`${evidenceCount} MOV / evidence file(s)`}
                                                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--muted)]"
                                                            >
                                                                <Paperclip className="w-3 h-3" />
                                                                <span className="tabular-nums">{evidenceCount}</span>
                                                            </span>
                                                        )}
                                                    </div>

                                                    {/* ClickUp Subtask / Inline Details Dropdown Toggle */}
                                                    <div className="pt-1 border-t border-[color:var(--border)]/60 flex items-center justify-between gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleTaskExpand(task.id)}
                                                            aria-expanded={isExpanded}
                                                            className={`inline-flex items-center gap-1.5 px-1.5 py-1 -mx-1.5 rounded-[6px] text-xs font-medium transition-colors cursor-pointer ${
                                                                isExpanded
                                                                    ? 'text-[color:var(--accent)] bg-[color:var(--primary)]/5'
                                                                    : 'text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)]'
                                                            }`}
                                                        >
                                                            {isExpanded ? (
                                                                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                                                            ) : (
                                                                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                                                            )}
                                                            <GitBranch className="w-3.5 h-3.5 shrink-0" />
                                                            <span>
                                                                {checklistTotal > 0
                                                                    ? `${checklistCompleted}/${checklistTotal} subtask${checklistTotal === 1 ? '' : 's'}`
                                                                    : 'Subtasks & MOV'}
                                                            </span>
                                                        </button>

                                                        <span
                                                            className="text-[0.6875rem] text-[color:var(--muted)] truncate max-w-[110px]"
                                                            title={task.project.title}
                                                        >
                                                            {task.project.title}
                                                        </span>
                                                    </div>
                                                </div>

                                                {/* Click-Expanded ClickUp Subtask & MOV Workspace */}
                                                {isExpanded && (
                                                    <div
                                                        className="mt-2.5 pt-2.5 border-t border-[color:var(--border)] space-y-2"
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        <div className="flex items-center justify-end">
                                                            <TaskQuickActionsBar
                                                                task={task}
                                                                isDone={isDone}
                                                                visible
                                                                onQuickComplete={() => {
                                                                    ensureTaskExpanded(task.id);
                                                                    setQuickDoneMap((m) => ({
                                                                        ...m,
                                                                        [task.id]: (m[task.id] || 0) + 1,
                                                                    }));
                                                                }}
                                                                onQuickSubtask={() => {
                                                                    ensureTaskExpanded(task.id);
                                                                    setSubtaskFocusMap((m) => ({
                                                                        ...m,
                                                                        [task.id]: (m[task.id] || 0) + 1,
                                                                    }));
                                                                }}
                                                                onQuickAttach={() => {
                                                                    ensureTaskExpanded(task.id);
                                                                    setAttachMap((m) => ({
                                                                        ...m,
                                                                        [task.id]: (m[task.id] || 0) + 1,
                                                                    }));
                                                                }}
                                                                onOpenDeliverable={() =>
                                                                    router.visit(deliverableUrl)
                                                                }
                                                            />
                                                        </div>
                                                        <InlineTaskPanel
                                                            task={task}
                                                            compact
                                                            focusSubtaskNonce={subtaskFocusMap[task.id] || 0}
                                                            attachTriggerNonce={attachMap[task.id] || 0}
                                                            quickCompleteNonce={quickDoneMap[task.id] || 0}
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}

                                    {isDragTarget && (
                                        <div className="rounded-[10px] border-2 border-dashed border-[color:var(--accent)]/60 bg-[color:var(--surface)]/70 py-3 px-3 text-center text-xs font-semibold text-[color:var(--accent)]">
                                            Drop to move to {col.title}
                                        </div>
                                    )}

                                    {hiddenCount > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => toggleColExpand(col.id)}
                                            className="w-full py-1.5 text-xs font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors cursor-pointer"
                                        >
                                            {isColExpanded ? `Show top ${CARD_CAP}` : `+${hiddenCount} more`}
                                        </button>
                                    )}
                                </div>

                                {onAddTask && (
                                    <button
                                        type="button"
                                        onClick={onAddTask}
                                        className="mt-2 px-2 py-1.5 rounded-[6px] text-[0.78125rem] font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-black/5 dark:hover:bg-white/5 inline-flex items-center gap-1.5 transition-colors cursor-pointer self-start"
                                    >
                                        <Plus className="w-3.5 h-3.5" />
                                        <span>Add Task</span>
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        );
    }
);

MyTasksBoardView.displayName = 'MyTasksBoardView';

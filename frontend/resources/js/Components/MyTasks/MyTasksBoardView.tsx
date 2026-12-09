import React, { useEffect, useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import { Plus, X } from 'lucide-react';
import { MyTask } from './types';
import { InlineTaskPanel, TaskQuickActionsBar } from './InlineTaskPanel';

interface MyTasksBoardViewProps {
    tasks: MyTask[];
    isTaskCompleted: (taskId: string, initialStatus: string) => boolean;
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
    ({ tasks, isTaskCompleted, onAddTask }) => {
        const [expandedCols, setExpandedCols] = useState<Set<string>>(new Set());
        const [hoveredTaskId, setHoveredTaskId] = useState<string | null>(null);
        const [pinnedTaskId, setPinnedTaskId] = useState<string | null>(null);
        const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null);
        const [lockedTaskId, setLockedTaskId] = useState<string | null>(null);

        // Nonce triggers forwarded to the expanded card's InlineTaskPanel
        const [subtaskFocusMap, setSubtaskFocusMap] = useState<Record<string, number>>({});
        const [attachMap, setAttachMap] = useState<Record<string, number>>({});
        const [quickDoneMap, setQuickDoneMap] = useState<Record<string, number>>({});

        const hoverEnterTimerRef = useRef<number | null>(null);
        const hoverLeaveTimerRef = useRef<number | null>(null);
        const boardRef = useRef<HTMLDivElement>(null);

        const clearTimers = () => {
            if (hoverEnterTimerRef.current) {
                window.clearTimeout(hoverEnterTimerRef.current);
                hoverEnterTimerRef.current = null;
            }
            if (hoverLeaveTimerRef.current) {
                window.clearTimeout(hoverLeaveTimerRef.current);
                hoverLeaveTimerRef.current = null;
            }
        };

        useEffect(() => {
            const onKeyDown = (e: KeyboardEvent) => {
                if (e.key === 'Escape') {
                    clearTimers();
                    if (
                        document.activeElement instanceof HTMLElement &&
                        boardRef.current?.contains(document.activeElement)
                    ) {
                        document.activeElement.blur();
                    }
                    setPinnedTaskId(null);
                    setHoveredTaskId(null);
                    setFocusedTaskId(null);
                    setLockedTaskId(null);
                }
            };
            const onDocMouseDown = (e: MouseEvent) => {
                const clickedId =
                    (e.target as HTMLElement | null)
                        ?.closest('[data-task-card]')
                        ?.getAttribute('data-task-card') ?? null;
                if (clickedId !== pinnedTaskId) {
                    setPinnedTaskId(null);
                    setLockedTaskId(null);
                }
                if (!clickedId) {
                    setFocusedTaskId(null);
                    setHoveredTaskId(null);
                }
            };
            window.addEventListener('keydown', onKeyDown);
            document.addEventListener('mousedown', onDocMouseDown);
            return () => {
                clearTimers();
                window.removeEventListener('keydown', onKeyDown);
                document.removeEventListener('mousedown', onDocMouseDown);
            };
        }, [pinnedTaskId]);

        const activeExpandedId = pinnedTaskId ?? focusedTaskId ?? lockedTaskId ?? hoveredTaskId;

        const handleCardMouseEnter = (taskId: string) => {
            if (hoverLeaveTimerRef.current) {
                window.clearTimeout(hoverLeaveTimerRef.current);
                hoverLeaveTimerRef.current = null;
            }
            if (hoverEnterTimerRef.current) {
                window.clearTimeout(hoverEnterTimerRef.current);
            }
            hoverEnterTimerRef.current = window.setTimeout(() => {
                setHoveredTaskId(taskId);
            }, 75);
        };

        const handleCardMouseLeave = (taskId: string) => {
            if (hoverEnterTimerRef.current) {
                window.clearTimeout(hoverEnterTimerRef.current);
                hoverEnterTimerRef.current = null;
            }
            hoverLeaveTimerRef.current = window.setTimeout(() => {
                setHoveredTaskId((curr) => (curr === taskId ? null : curr));
            }, 180);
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
            <div
                ref={boardRef}
                className="flex flex-col md:flex-row gap-3 md:overflow-x-auto pb-2 items-start"
            >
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

                    return (
                        <div
                            key={col.id}
                            className="w-full md:flex-1 md:min-w-[230px] rounded-[12px] bg-[color:var(--soft-surface)]/80 border border-[color:var(--border)]/60 p-2.5 flex flex-col min-h-[260px]"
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

                            {/* Minimal ClickUp Cards with Hover Expansion */}
                            <div className="space-y-2 flex-1">
                                {visibleTasks.map((task) => {
                                    const isDone = isTaskCompleted(task.id, task.status);
                                    const isReturned = !isDone && task.status === 'Returned';
                                    const isExpanded = activeExpandedId === task.id;
                                    const isPinned = pinnedTaskId === task.id;
                                    const deliverableUrl =
                                        task.action_url ||
                                        `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}`;

                                    return (
                                        <div
                                            key={`kanban-${task.id}`}
                                            data-task-card={task.id}
                                            data-testid={`task-card-${task.id}`}
                                            onMouseEnter={() => handleCardMouseEnter(task.id)}
                                            onMouseLeave={() => handleCardMouseLeave(task.id)}
                                            onFocusCapture={() => setFocusedTaskId(task.id)}
                                            onBlurCapture={(e) => {
                                                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                                                    setFocusedTaskId((curr) => (curr === task.id ? null : curr));
                                                }
                                            }}
                                            onClick={() => setPinnedTaskId((curr) => (curr === task.id ? null : task.id))}
                                            className={`group relative rounded-[10px] border bg-[color:var(--surface)] px-3.5 py-2.5 transition-all duration-150 cursor-pointer ${
                                                isExpanded
                                                    ? 'border-[color:var(--accent)]/60 shadow-md ring-1 ring-[color:var(--accent)]/15'
                                                    : 'border-[color:var(--border)] shadow-[var(--shadow-2xs)] hover:border-[color:var(--border-strong)]'
                                            }`}
                                        >
                                            {/* Full-Width Minimal Title + Event Row (No Hidden Toolbar Squeeze) */}
                                            <div className="min-w-0 space-y-1">
                                                <div className="flex items-start justify-between gap-1.5">
                                                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                                        {(isReturned || (task.is_overdue && !isDone)) && !isExpanded && (
                                                            <span
                                                                title={isReturned ? 'Returned for revision' : 'Overdue'}
                                                                className="w-1.5 h-1.5 rounded-full bg-[#B42318] shrink-0"
                                                            />
                                                        )}
                                                        <h4
                                                            className={`text-[0.84375rem] font-semibold text-[color:var(--text)] leading-snug ${
                                                                isExpanded ? '' : 'line-clamp-2'
                                                            } ${isDone ? 'line-through opacity-60' : ''}`}
                                                        >
                                                            {task.title}
                                                        </h4>
                                                    </div>
                                                    {isPinned && (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setPinnedTaskId(null);
                                                                setFocusedTaskId(null);
                                                                setLockedTaskId(null);
                                                                setHoveredTaskId(null);
                                                            }}
                                                            title="Collapse card (Esc)"
                                                            aria-label="Collapse card"
                                                            className="w-5 h-5 rounded-[5px] inline-flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] cursor-pointer shrink-0"
                                                        >
                                                            <X className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                </div>

                                                {/* Minimal Resting Subtitle + Avatar */}
                                                <div className="flex items-center justify-between gap-2">
                                                    <p className="inline-flex items-center gap-1.5 text-[0.71875rem] text-[color:var(--muted)] min-w-0">
                                                        <span
                                                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${getDotForEvent(task.project.id)}`}
                                                        />
                                                        <span className="truncate">
                                                            {task.project.title}
                                                        </span>
                                                    </p>
                                                    {!isExpanded && task.assignee?.name && (
                                                        <span
                                                            title={task.assignee.name}
                                                            className="w-5 h-5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)] text-[0.59375rem] font-bold inline-flex items-center justify-center shrink-0"
                                                        >
                                                            {getInitials(task.assignee.name)}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Smooth Inline Hover-Expanded Details */}
                                            <div
                                                className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                                                    isExpanded
                                                        ? 'grid-rows-[1fr] opacity-100 mt-2'
                                                        : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                                                }`}
                                            >
                                                <div className="overflow-hidden">
                                                    {isExpanded && (
                                                        <div className="space-y-1.5" onClick={(e) => e.stopPropagation()}>
                                                            <div className="flex items-center justify-between gap-2">
                                                                <TaskQuickActionsBar
                                                                    task={task}
                                                                    isDone={isDone}
                                                                    visible
                                                                    onQuickComplete={() => {
                                                                        setPinnedTaskId(task.id);
                                                                        setQuickDoneMap((m) => ({
                                                                            ...m,
                                                                            [task.id]: (m[task.id] || 0) + 1,
                                                                        }));
                                                                    }}
                                                                    onQuickSubtask={() => {
                                                                        setPinnedTaskId(task.id);
                                                                        setSubtaskFocusMap((m) => ({
                                                                            ...m,
                                                                            [task.id]: (m[task.id] || 0) + 1,
                                                                        }));
                                                                    }}
                                                                    onQuickAttach={() => {
                                                                        setPinnedTaskId(task.id);
                                                                        setAttachMap((m) => ({
                                                                            ...m,
                                                                            [task.id]: (m[task.id] || 0) + 1,
                                                                        }));
                                                                    }}
                                                                    onOpenDeliverable={() => router.visit(deliverableUrl)}
                                                                />
                                                            </div>
                                                            <InlineTaskPanel
                                                                task={task}
                                                                compact
                                                                focusSubtaskNonce={subtaskFocusMap[task.id] || 0}
                                                                attachTriggerNonce={attachMap[task.id] || 0}
                                                                quickCompleteNonce={quickDoneMap[task.id] || 0}
                                                                onInteractionLockChange={(locked) => {
                                                                    setLockedTaskId((curr) =>
                                                                        locked
                                                                            ? task.id
                                                                            : curr === task.id
                                                                                ? null
                                                                                : curr
                                                                    );
                                                                }}
                                                            />
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}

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
        );
    }
);

MyTasksBoardView.displayName = 'MyTasksBoardView';

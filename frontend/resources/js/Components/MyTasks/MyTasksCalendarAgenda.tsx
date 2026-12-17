import React from 'react';
import { ChevronDown, ChevronRight, X } from 'lucide-react';
import { Badge } from '@/Components/Badge';
import { Pagination } from '@/Components/Pagination';
import { MyTask } from './types';
import { InlineTaskPanel } from './InlineTaskPanel';

export interface CalendarAgendaGroup {
    projectId: string;
    projectTitle: string;
    items: MyTask[];
}

interface MyTasksCalendarAgendaProps {
    groups: CalendarAgendaGroup[];
    collapsedProjects: Record<string, boolean>;
    onToggleProjectCollapse: (projectId: string) => void;
    activeCalTaskId: string | null;
    pinnedCalTaskId: string | null;
    onScheduleHover: (taskId: string) => void;
    onScheduleUnhover: (taskId: string) => void;
    onFocusTask: (taskId: string) => void;
    onBlurTask: (taskId: string) => void;
    onTogglePinTask: (taskId: string) => void;
    onInteractionLockChange: (taskId: string, locked: boolean) => void;
    safePage: number;
    totalPages: number;
    totalItems: number;
    pageSize: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: number) => void;
}

export const MyTasksCalendarAgenda: React.FC<MyTasksCalendarAgendaProps> = React.memo(
    ({
        groups,
        collapsedProjects,
        onToggleProjectCollapse,
        activeCalTaskId,
        pinnedCalTaskId,
        onScheduleHover,
        onScheduleUnhover,
        onFocusTask,
        onBlurTask,
        onTogglePinTask,
        onInteractionLockChange,
        safePage,
        totalPages,
        totalItems,
        pageSize,
        onPageChange,
        onPageSizeChange,
    }) => (
        <div className="pt-4 border-t border-[color:var(--border)] space-y-3">
            {groups.map((group) => {
                const isGroupCollapsed = Boolean(collapsedProjects[group.projectId]);
                return (
                    <div
                        key={group.projectId}
                        className="rounded-[10px] border border-[color:var(--border)] bg-[color:var(--surface)] overflow-hidden"
                    >
                        <button
                            type="button"
                            onClick={() => onToggleProjectCollapse(group.projectId)}
                            className="w-full px-3.5 py-2 bg-[color:var(--soft-surface)]/45 border-b border-[color:var(--border)] flex items-center justify-between gap-2 text-left cursor-pointer"
                        >
                            <span className="inline-flex items-center gap-2 min-w-0">
                                {isGroupCollapsed ? (
                                    <ChevronRight className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                ) : (
                                    <ChevronDown className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                )}
                                <span className="text-[0.8125rem] font-semibold text-[color:var(--text)] truncate">
                                    {group.projectTitle}
                                </span>
                                <span className="text-xs font-normal text-[color:var(--muted)] tabular-nums shrink-0">
                                    {group.items.length}
                                </span>
                            </span>
                        </button>

                        {!isGroupCollapsed && (
                            <div className="divide-y divide-[color:var(--border)]">
                                {group.items.map((t) => {
                                    const isExpanded = activeCalTaskId === t.id;
                                    const isPinned = pinnedCalTaskId === t.id;
                                    return (
                                        <div
                                            key={`cal-row-${t.id}`}
                                            id={`cal-agenda-${t.id}`}
                                            data-cal-task={t.id}
                                            onMouseEnter={() => onScheduleHover(t.id)}
                                            onMouseLeave={() => onScheduleUnhover(t.id)}
                                            onFocusCapture={() => onFocusTask(t.id)}
                                            onBlurCapture={(e) => {
                                                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                                                    onBlurTask(t.id);
                                                }
                                            }}
                                            className={`py-2.5 px-3.5 transition-colors ${
                                                isExpanded ? 'bg-[color:var(--soft-surface)]/50' : ''
                                            }`}
                                        >
                                            <button
                                                type="button"
                                                onClick={() => onTogglePinTask(t.id)}
                                                className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                                            >
                                                <div className="flex items-center gap-2 min-w-0">
                                                    {isExpanded ? (
                                                        <ChevronDown className="w-3.5 h-3.5 text-[color:var(--accent)] shrink-0" />
                                                    ) : (
                                                        <ChevronRight className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                                    )}
                                                    <div className="min-w-0">
                                                        <p className="text-[0.8125rem] font-semibold text-[color:var(--text)] truncate">
                                                            {t.title}
                                                        </p>
                                                        <p className="text-[0.71875rem] text-[color:var(--muted)] truncate">
                                                            {t.committee.name}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    {t.status === 'Returned' && (
                                                        <Badge variant="danger">Returned</Badge>
                                                    )}
                                                    <span className="font-mono text-[0.6875rem] text-[color:var(--muted)]">
                                                        {t.due_date_formatted || t.due_date || 'No date'}
                                                    </span>
                                                    {isPinned && (
                                                        <X className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                    )}
                                                </div>
                                            </button>

                                            {isExpanded && (
                                                <div className="mt-2">
                                                    <InlineTaskPanel
                                                        task={t}
                                                        onInteractionLockChange={(locked) =>
                                                            onInteractionLockChange(t.id, locked)
                                                        }
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                );
            })}

            <div className="pt-2.5 border-t border-[color:var(--border)] w-full">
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
            </div>
        </div>
    )
);

MyTasksCalendarAgenda.displayName = 'MyTasksCalendarAgenda';

import React, { Suspense, lazy, useMemo, useState } from 'react';
import { DropdownMenu, DropdownMenuTrigger } from '@/Components/ui/dropdown-menu';
import { Calendar, CircleDot, Clock, FileText, ListTodo, MoreHorizontal, User } from 'lucide-react';
import { WorkspaceHeader } from '@/Components/WorkspaceHeader/WorkspaceHeader';
import { useStatusCounts } from '@/Components/WorkspaceHeader/useStatusCounts';
import type { WorkspaceHeaderPropertyItem } from '@/Components/WorkspaceHeader/types';
import {
    getActivityStatusBadgeClass,
    getInitials,
    getStatusDotClass,
    type ActivityData,
    type AssigneeItem,
    type TaskItem,
} from './types';

const ActivityHeaderMenu = lazy(() => import('./ActivityHeaderMenu'));

interface ActivityHeaderProps {
    projectId: string;
    committee: {
        id: string;
        name: string;
        head: AssigneeItem | null;
    };
    activity: ActivityData;
    tasksList: TaskItem[];
    taskProgressPercent: number;
    onOpenCreateTask: () => void;
    onOpenReminderModal: () => void;
    onOpenEditActivity: () => void;
    onOpenDeleteActivity: () => void;
}

/**
 * Compact borderless Deliverable Detail header backed by the shared WorkspaceHeader shell.
 */
const ActivityHeader = React.memo(function ActivityHeader({
    projectId,
    committee,
    activity,
    tasksList,
    taskProgressPercent,
    onOpenCreateTask,
    onOpenReminderModal,
    onOpenEditActivity,
    onOpenDeleteActivity,
}: ActivityHeaderProps) {
    const [menuOpen, setMenuOpen] = useState(false);

    const statusSegments = useStatusCounts(tasksList, 'tasks');

    const statusPillClass = useMemo(
        () => getActivityStatusBadgeClass(activity.status),
        [activity.status]
    );
    const statusDotClass = useMemo(
        () => getStatusDotClass(activity.status),
        [activity.status]
    );

    const properties = useMemo<WorkspaceHeaderPropertyItem[]>(
        () => [
            {
                key: 'status',
                column: 'left',
                icon: CircleDot,
                label: 'Status',
                title: activity.status,
                value: (
                    <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border leading-snug ${statusPillClass}`}
                    >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDotClass}`} />
                        <span>{activity.status}</span>
                    </span>
                ),
            },
            {
                key: 'chair',
                column: 'left',
                icon: User,
                label: 'Committee Chair',
                title: committee.head ? committee.head.name : 'Unassigned',
                value: committee.head ? (
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-bold text-[0.625rem] inline-flex items-center justify-center shrink-0">
                            {getInitials(committee.head.name)}
                        </span>
                        <span className="truncate">{committee.head.name}</span>
                    </span>
                ) : (
                    <span className="text-[color:var(--muted)] font-normal italic">Unassigned</span>
                ),
            },
            ...(activity.description
                ? [
                      {
                          key: 'description',
                          column: 'left' as const,
                          icon: FileText,
                          label: 'Description',
                          value: activity.description,
                          title: activity.description,
                          multiline: true,
                      },
                  ]
                : []),
            {
                key: 'start',
                column: 'right',
                icon: Calendar,
                label: 'Start date',
                value: activity.start_date || 'Not set',
            },
            {
                key: 'due',
                column: 'right',
                icon: Clock,
                label: 'Due date',
                value: activity.due_date || 'No deadline',
            },
            {
                key: 'tasks',
                column: 'right',
                icon: ListTodo,
                label: 'Tasks',
                value: tasksList.length,
            },
        ],
        [activity.status, statusPillClass, statusDotClass, activity.description, activity.start_date, activity.due_date, committee.head, tasksList.length]
    );

    const showOverflowMenu = Boolean(
        activity.can.createTask ||
            activity.can.sendReminder ||
            activity.can.update ||
            activity.can.delete
    );

    const overflowMenu = showOverflowMenu ? (
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    aria-label="Deliverable actions"
                    className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                >
                    <MoreHorizontal className="w-4 h-4" />
                </button>
            </DropdownMenuTrigger>
            {menuOpen && (
                <Suspense fallback={null}>
                    <ActivityHeaderMenu
                        projectId={projectId}
                        activity={activity}
                        onOpenCreateTask={onOpenCreateTask}
                        onOpenReminderModal={onOpenReminderModal}
                        onOpenEditActivity={onOpenEditActivity}
                        onOpenDeleteActivity={onOpenDeleteActivity}
                    />
                </Suspense>
            )}
        </DropdownMenu>
    ) : null;

    return (
        <WorkspaceHeader
            title={activity.title}
            overflowMenu={overflowMenu}
            properties={properties}
            progress={{
                label: 'Deliverable Progress',
                percentage: taskProgressPercent,
                segments: statusSegments,
            }}
        />
    );
});

export default ActivityHeader;

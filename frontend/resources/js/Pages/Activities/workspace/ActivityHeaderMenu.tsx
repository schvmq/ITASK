import React from 'react';
import { router } from '@inertiajs/react';
import {
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
} from '@/Components/ui/dropdown-menu';
import { Bell, Calendar, Edit3, Plus, Trash2 } from 'lucide-react';
import type { ActivityData } from './types';

interface ActivityHeaderMenuProps {
    projectId: string;
    activity: ActivityData;
    onOpenCreateTask: () => void;
    onOpenReminderModal: () => void;
    onOpenEditActivity: () => void;
    onOpenDeleteActivity: () => void;
}

export default function ActivityHeaderMenu({
    projectId,
    activity,
    onOpenCreateTask,
    onOpenReminderModal,
    onOpenEditActivity,
    onOpenDeleteActivity,
}: ActivityHeaderMenuProps) {
    return (
        <DropdownMenuContent
            align="end"
            className="w-56 bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] shadow-lg rounded-xl p-1 z-50"
        >
            {activity.can.createTask && (
                <DropdownMenuItem
                    onClick={onOpenCreateTask}
                    className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2"
                >
                    <Plus className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                    <span>Add Task</span>
                </DropdownMenuItem>
            )}
            <DropdownMenuItem
                onClick={() => router.visit(`/projects/${projectId}/timeline`)}
                className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2"
            >
                <Calendar className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                <span>View in Gantt Timeline</span>
            </DropdownMenuItem>
            {activity.can.sendReminder && (
                <DropdownMenuItem
                    onClick={onOpenReminderModal}
                    className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2"
                >
                    <Bell className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                    <span>Send Reminders</span>
                </DropdownMenuItem>
            )}
            {activity.can.update && (
                <DropdownMenuItem
                    onClick={onOpenEditActivity}
                    className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2"
                >
                    <Edit3 className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                    <span>Edit Deliverable</span>
                </DropdownMenuItem>
            )}
            {activity.can.delete && (
                <>
                    <DropdownMenuSeparator className="my-1 border-t border-[color:var(--border)]" />
                    <DropdownMenuItem
                        onClick={onOpenDeleteActivity}
                        className="cursor-pointer text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg px-2.5 py-2 flex items-center gap-2"
                    >
                        <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                        <span>Delete Deliverable</span>
                    </DropdownMenuItem>
                </>
            )}
        </DropdownMenuContent>
    );
}

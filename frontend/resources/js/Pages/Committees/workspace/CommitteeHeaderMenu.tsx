import React from 'react';
import {
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
} from '@/Components/ui/dropdown-menu';
import { Bell, Edit3, Plus, Trash2, UserCheck, UserPlus, Users } from 'lucide-react';
import type { CommitteeData } from './types';

interface CommitteeHeaderMenuProps {
    committee: CommitteeData;
    canManageCommitteeMembers: boolean;
    hasDeliverables: boolean;
    bulkRemindProcessing: boolean;
    incompleteRemindableCount: number;
    onOpenInlineCreateActivity: () => void;
    onOpenAssignModal: () => void;
    onOpenCoChairModal: () => void;
    onOpenRemindModal: () => void;
    onOpenEditModal: () => void;
    onOpenStaffModal: () => void;
    onOpenDeleteModal: () => void;
}

export default function CommitteeHeaderMenu({
    committee,
    canManageCommitteeMembers,
    hasDeliverables,
    bulkRemindProcessing,
    incompleteRemindableCount,
    onOpenInlineCreateActivity,
    onOpenAssignModal,
    onOpenCoChairModal,
    onOpenRemindModal,
    onOpenEditModal,
    onOpenStaffModal,
    onOpenDeleteModal,
}: CommitteeHeaderMenuProps) {
    return (
        <DropdownMenuContent
            align="end"
            className="w-56 bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] shadow-lg rounded-xl p-1 z-50"
        >
            {committee.can.createActivity && committee.can.createTask && hasDeliverables && (
                <DropdownMenuItem
                    onClick={onOpenInlineCreateActivity}
                    className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2"
                >
                    <Plus className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                    <span>Add Deliverable</span>
                </DropdownMenuItem>
            )}
            {canManageCommitteeMembers && (
                <DropdownMenuItem
                    onClick={onOpenAssignModal}
                    className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2"
                >
                    <Users className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                    <span>Manage Members</span>
                </DropdownMenuItem>
            )}
            {committee.can.designateCoChair && (
                <DropdownMenuItem
                    onClick={onOpenCoChairModal}
                    className="cursor-pointer text-xs font-medium text-amber-700 dark:text-amber-300 rounded-lg px-2.5 py-2 flex items-center gap-2"
                >
                    <UserCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Committee Co-Chairs ({(committee.coChairs || []).length})</span>
                </DropdownMenuItem>
            )}
            {committee.can.remindIncompleteTasks && (
                <DropdownMenuItem
                    disabled={bulkRemindProcessing || incompleteRemindableCount === 0}
                    onClick={onOpenRemindModal}
                    className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 disabled:opacity-50"
                >
                    <span className="flex items-center gap-2">
                        <Bell className="w-3.5 h-3.5 text-[color:var(--primary)]" />
                        <span>Send Task Reminders</span>
                    </span>
                    <span className="text-[0.6875rem] font-mono text-[color:var(--muted)] tabular-nums">
                        {incompleteRemindableCount}
                    </span>
                </DropdownMenuItem>
            )}
            {committee.can.update && (
                <>
                    <DropdownMenuItem
                        onClick={onOpenEditModal}
                        className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2"
                    >
                        <Edit3 className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                        <span>Edit Committee</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        onClick={onOpenStaffModal}
                        className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2"
                    >
                        <UserPlus className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                        <span>{committee.head ? 'Change Committee Chair' : 'Assign Committee Chair'}</span>
                    </DropdownMenuItem>
                </>
            )}
            {committee.can.delete && (
                <>
                    <DropdownMenuSeparator className="my-1 border-t border-[color:var(--border)]" />
                    <DropdownMenuItem
                        onClick={onOpenDeleteModal}
                        className="cursor-pointer text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg px-2.5 py-2 flex items-center gap-2"
                    >
                        <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                        <span>Remove Committee</span>
                    </DropdownMenuItem>
                </>
            )}
        </DropdownMenuContent>
    );
}

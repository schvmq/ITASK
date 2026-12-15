import React from 'react';
import { Button } from '@/Components/Button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/Components/ui/dropdown-menu';
import { Bell, Edit3, MoreHorizontal, Plus, Trash2, UserCheck, UserPlus, Users } from 'lucide-react';
import { getProgressBarGradient } from '@/lib/progress';
import { getInitials, type CommitteeData, type CommitteeTabKey } from './types';

interface CommitteeHeaderProps {
    committee: CommitteeData;
    committeeRole: string;
    canManageCommitteeMembers: boolean;
    hasDeliverables: boolean;
    bulkRemindProcessing: boolean;
    incompleteRemindableCount: number;
    tabs: { key: CommitteeTabKey; label: string; count?: number }[];
    activeTab: CommitteeTabKey;
    onSelectTab: (tab: CommitteeTabKey) => void;
    onOpenInlineCreateActivity: () => void;
    onOpenAssignModal: () => void;
    onOpenCoChairModal: () => void;
    onOpenRemindModal: () => void;
    onOpenEditModal: () => void;
    onOpenStaffModal: () => void;
    onOpenDeleteModal: () => void;
}

/**
 * ClickUp-style Committee Workspace header with role pill, Chair & count strip,
 * action dropdown, deliverable progress bar, and tab navigation.
 */
export default function CommitteeHeader({
    committee,
    committeeRole,
    canManageCommitteeMembers,
    hasDeliverables,
    bulkRemindProcessing,
    incompleteRemindableCount,
    tabs,
    activeTab,
    onSelectTab,
    onOpenInlineCreateActivity,
    onOpenAssignModal,
    onOpenCoChairModal,
    onOpenRemindModal,
    onOpenEditModal,
    onOpenStaffModal,
    onOpenDeleteModal,
}: CommitteeHeaderProps) {
    const headerRoleStyle =
        committeeRole === 'Committee Chair'
            ? {
                  pill: 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50',
                  dot: 'bg-emerald-500',
              }
            : committeeRole === 'Co-Chair'
                ? {
                      pill: 'bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50',
                      dot: 'bg-amber-500',
                  }
                : committeeRole === 'Member'
                    ? {
                          pill: 'bg-sky-50 dark:bg-sky-950/35 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/50',
                          dot: 'bg-sky-500',
                      }
                    : {
                          pill: 'bg-[color:var(--soft-surface)] text-[color:var(--text)] border-[color:var(--border)]',
                          dot: 'bg-[color:var(--primary)]',
                      };

    const cVal = Math.round(committee.progress ?? 0);
    const isDone = cVal >= 100;
    const cStyles = getProgressBarGradient(cVal, isDone);

    return (
        <div className="bg-[color:var(--card)] border-b border-[color:var(--border)]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-0 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2.5 flex-wrap">
                            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
                                {committee.name}
                            </h1>
                            <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border shrink-0 ${headerRoleStyle.pill}`}
                            >
                                <span className={`w-1.5 h-1.5 rounded-full ${headerRoleStyle.dot}`} />
                                <span>Your Role: {committeeRole}</span>
                            </span>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 flex-wrap">
                            {committee.head ? (
                                <div className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                                    <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-bold text-[0.625rem] flex items-center justify-center shrink-0">
                                        {getInitials(committee.head.name)}
                                    </span>
                                    <span>{committee.head.name}</span>
                                    <span className="text-slate-500 dark:text-slate-400 font-normal">(Committee Chair)</span>
                                </div>
                            ) : (
                                <span className="text-slate-400 dark:text-slate-500 italic">No Committee Chair Assigned</span>
                            )}
                            <span className="text-slate-300 dark:text-slate-600">•</span>
                            <span>
                                {committee.members.length} member{committee.members.length === 1 ? '' : 's'}
                            </span>
                            <span className="text-slate-300 dark:text-slate-600">•</span>
                            <span>
                                {(committee.activities || []).length} deliverable{(committee.activities || []).length === 1 ? '' : 's'}
                            </span>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        {!hasDeliverables && canManageCommitteeMembers ? (
                            <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={onOpenAssignModal}
                                className="font-semibold cursor-pointer"
                            >
                                <UserPlus className="w-4 h-4 mr-1" />
                                Manage Members
                            </Button>
                        ) : null}

                        {(committee.can.update ||
                            committee.can.delete ||
                            canManageCommitteeMembers ||
                            committee.can.createActivity ||
                            committee.can.designateCoChair ||
                            committee.can.remindIncompleteTasks) && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button
                                        type="button"
                                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-[color:var(--card)] text-slate-600 dark:text-slate-300 hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                                        aria-label="Committee actions"
                                    >
                                        <MoreHorizontal className="w-4 h-4" />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56 bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] shadow-lg rounded-xl p-1 z-50">
                                    {committee.can.createActivity && committee.can.createTask && hasDeliverables && (
                                        <DropdownMenuItem onClick={onOpenInlineCreateActivity} className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2">
                                            <Plus className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                            <span>Add Deliverable</span>
                                        </DropdownMenuItem>
                                    )}
                                    {canManageCommitteeMembers && (
                                        <DropdownMenuItem onClick={onOpenAssignModal} className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2">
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
                                            <DropdownMenuItem onClick={onOpenEditModal} className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2">
                                                <Edit3 className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                <span>Edit Committee</span>
                                            </DropdownMenuItem>
                                            <DropdownMenuItem onClick={onOpenStaffModal} className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2">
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
                            </DropdownMenu>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">Deliverable Progress</span>
                    <div className="flex-1 max-w-sm h-1.5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden p-0">
                        <div
                            className={`h-full rounded-full transition-all duration-300 ${cStyles.barGradient}`}
                            style={{ width: `${cVal > 0 ? Math.max(3, cVal) : 0}%` }}
                        />
                    </div>
                    <span className="text-xs font-bold tabular-nums text-[color:var(--text)] shrink-0">
                        {isDone ? '100%' : `${cVal}%`}
                    </span>
                </div>

                <div className="flex items-center space-x-1 overflow-x-auto pt-0.5">
                    {tabs.map((tab) => {
                        const isActive = activeTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => onSelectTab(tab.key)}
                                className={`pb-2.5 px-3 text-sm font-medium border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                                    isActive
                                        ? 'border-[color:var(--primary)] text-[color:var(--primary)] font-semibold'
                                        : 'border-transparent text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                }`}
                            >
                                <span>{tab.label}</span>
                                {tab.count !== undefined && (
                                    <span className="text-[0.6875rem] font-bold px-1.5 py-0.2 rounded-full bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)] tabular-nums">
                                        {tab.count}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}

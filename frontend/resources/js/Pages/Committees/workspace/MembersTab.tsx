import React from 'react';
import { Link } from '@inertiajs/react';
import { Card } from '@/Components/Card';
import { Button } from '@/Components/Button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/Components/ui/dropdown-menu';
import { MoreHorizontal, UserCheck, UserMinus, UserPlus, Users } from 'lucide-react';
import { getProgressBarGradient } from '@/lib/progress';
import { getAvatarColor, getInitials, type CommitteeData, type MemberItem } from './types';

interface MembersTabProps {
    committee: CommitteeData;
    currentUserId?: number;
    canManageCommitteeMembers: boolean;
    coChairProcessing: boolean;
    onOpenCoChairModal: () => void;
    onOpenAssignModal: () => void;
    onDesignateCoChair: (userId: number) => void;
    onRemoveCoChair: (userId: number) => void;
    onOpenRemoveMemberModal: (member: MemberItem) => void;
}

/**
 * Committee member & chair roster tab with task progress bars and management actions.
 */
export default function MembersTab({
    committee,
    currentUserId,
    canManageCommitteeMembers,
    coChairProcessing,
    onOpenCoChairModal,
    onOpenAssignModal,
    onDesignateCoChair,
    onRemoveCoChair,
    onOpenRemoveMemberModal,
}: MembersTabProps) {
    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-[0.9375rem] font-bold text-slate-900 dark:text-slate-100">
                    Committee Members ({committee.members.length})
                </h2>
                <div className="flex items-center gap-2">
                    {committee.can?.designateCoChair && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={onOpenCoChairModal}
                            className="cursor-pointer text-amber-700 border-amber-200 hover:bg-amber-50 dark:text-amber-300 dark:border-amber-800/50"
                        >
                            <UserCheck className="w-3.5 h-3.5 mr-1.5" />
                            <span>Co-Chairs ({committee.coChairs?.length || 0})</span>
                        </Button>
                    )}
                    {canManageCommitteeMembers && (
                        <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={onOpenAssignModal}
                            className="cursor-pointer"
                        >
                            <UserPlus className="w-3.5 h-3.5 mr-1.5" />
                            <span>Assign Members</span>
                        </Button>
                    )}
                </div>
            </div>

            {committee.members.length === 0 && !committee.head ? (
                <div className="py-8 px-4 text-center rounded-xl border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)]/40">
                    <Users className="w-7 h-7 text-slate-400 dark:text-slate-500 mx-auto mb-2" />
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">No members assigned</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto mt-1">
                        No personnel have been assigned to this committee yet.
                    </p>
                </div>
            ) : (
                <Card padding="none" className="divide-y divide-[color:var(--border)] overflow-hidden">
                    {committee.head && (
                        <div className="px-4 py-3 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-bold text-xs flex items-center justify-center shrink-0">
                                    {getInitials(committee.head.name)}
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                            {committee.head.name}
                                        </p>
                                        {currentUserId && committee.head.id === currentUserId && (
                                            <span className="text-[0.625rem] px-1.5 py-0.2 rounded font-semibold bg-orange-100 dark:bg-orange-950/40 text-[color:var(--primary)] border border-orange-200 dark:border-orange-800/50">
                                                You
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                        Committee Chair
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {committee.members.map((member) => (
                        <div key={member.id} className="px-4 py-3 space-y-2">
                            <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className={`w-8 h-8 rounded-full font-bold text-xs flex items-center justify-center shrink-0 ${getAvatarColor(member.name)}`}>
                                        {getInitials(member.name)}
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <Link
                                                href={`/users/${member.id}`}
                                                className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-[color:var(--primary)] hover:underline truncate"
                                            >
                                                {member.name}
                                            </Link>
                                            {member.is_co_chair && (
                                                <span className="text-[0.625rem] px-1.5 py-0.5 rounded-full font-bold bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/40 inline-flex items-center gap-0.5">
                                                    <UserCheck className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" />
                                                    Co-Chair
                                                </span>
                                            )}
                                            {currentUserId && member.id === currentUserId && (
                                                <span className="text-[0.625rem] px-1.5 py-0.2 rounded font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40">
                                                    You
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            {member.is_co_chair ? 'Member · Committee Co-Chair' : 'Member'}
                                        </p>
                                    </div>
                                </div>

                                <div className="shrink-0 flex items-center gap-3">
                                    <div className="hidden sm:flex items-center gap-2 w-24">
                                        <div className="flex-1 h-1.5 rounded-full bg-[color:var(--soft-surface)] overflow-hidden">
                                            <div
                                                className={`h-full rounded-full ${getProgressBarGradient(member.progress ?? 0).barGradient}`}
                                                style={{ width: `${member.progress ?? 0}%` }}
                                            />
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                                            {member.progress ?? 0}%
                                        </span>
                                        <p className="text-[0.6875rem] text-slate-500 dark:text-slate-400">
                                            {member.tasks_count ?? 0} task{(member.tasks_count ?? 0) === 1 ? '' : 's'}
                                        </p>
                                    </div>

                                    {(committee.can?.designateCoChair || canManageCommitteeMembers) && (
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <button
                                                    type="button"
                                                    className="p-1.5 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)] text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                                    aria-label={`Actions for ${member.name}`}
                                                >
                                                    <MoreHorizontal className="w-3.5 h-3.5" />
                                                </button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end" className="w-48 bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] shadow-lg">
                                                {committee.can?.designateCoChair && (
                                                    <DropdownMenuItem
                                                        onClick={() => member.is_co_chair ? onRemoveCoChair(member.id) : onDesignateCoChair(member.id)}
                                                        disabled={coChairProcessing}
                                                        className="text-xs cursor-pointer"
                                                    >
                                                        <UserCheck className="w-3.5 h-3.5 mr-2 text-amber-600" />
                                                        {member.is_co_chair ? 'Remove Co-Chair role' : 'Designate as Co-Chair'}
                                                    </DropdownMenuItem>
                                                )}
                                                {canManageCommitteeMembers && (
                                                    <DropdownMenuItem
                                                        onClick={() => onOpenRemoveMemberModal(member)}
                                                        className="text-xs text-rose-600 cursor-pointer"
                                                    >
                                                        <UserMinus className="w-3.5 h-3.5 mr-2" />
                                                        Remove from committee
                                                    </DropdownMenuItem>
                                                )}
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </Card>
            )}
        </div>
    );
}

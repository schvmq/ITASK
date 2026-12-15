import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Button } from '@/Components/Button';
import { Badge } from '@/Components/Badge';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/Components/ui/dropdown-menu';
import {
    Archive,
    ArrowRightLeft,
    Check,
    Clock,
    Copy,
    Edit3,
    KeyRound,
    MoreHorizontal,
    Trash2,
    Upload,
    Users,
} from 'lucide-react';
import { getProgressBarGradient } from '@/lib/progress';
import type { ProjectData, TabKey } from './types';

interface ProjectHeaderProps {
    project: ProjectData;
    scopedCommitteesCount: number;
    participantsCount: number;
    isLeader: boolean;
    canCreateCommittee: boolean;
    isTransferResponding: boolean;
    tabs: { key: TabKey; label: string; count?: number }[];
    effectiveTab: TabKey;
    onSelectTab: (tab: TabKey) => void;
    onAcceptTransfer: () => void;
    onDeclineTransfer: () => void;
    onCancelTransfer: () => void;
    onTriggerAttachFile: () => void;
    onOpenMembersModal: () => void;
    onOpenTransferModal: () => void;
    onOpenEditModal: () => void;
    onOpenArchiveModal: () => void;
    onOpenDeleteModal: () => void;
}

/**
 * Sticky edge-to-edge Event Workspace header with leadership transfer banners,
 * metadata summary, overflow actions, overall progress bar, and navigation tabs.
 */
export default function ProjectHeader({
    project,
    scopedCommitteesCount,
    participantsCount,
    isLeader,
    canCreateCommittee,
    isTransferResponding,
    tabs,
    effectiveTab,
    onSelectTab,
    onAcceptTransfer,
    onDeclineTransfer,
    onCancelTransfer,
    onTriggerAttachFile,
    onOpenMembersModal,
    onOpenTransferModal,
    onOpenEditModal,
    onOpenArchiveModal,
    onOpenDeleteModal,
}: ProjectHeaderProps) {
    const [copiedJoinCode, setCopiedJoinCode] = useState(false);

    const progVal = Math.round(project.progress ?? 0);
    const isComplete = project.status === 'Completed' || progVal >= 100;
    const pStyles = getProgressBarGradient(progVal, isComplete);

    return (
        <div className="bg-[color:var(--card)] border-b border-[color:var(--border)] shadow-[0_1px_3px_0_rgb(0,0,0,0.02)]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-0 space-y-3">
                {project.pendingTransfer && project.pendingTransfer.can_accept_or_decline && (
                    <div className="p-4 rounded-xl border border-blue-500/30 bg-blue-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                        <div className="flex items-start gap-3.5">
                            <div className="p-2.5 rounded-lg bg-blue-600 text-white shrink-0 mt-0.5 shadow">
                                <ArrowRightLeft className="w-5 h-5" />
                            </div>
                            <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-[0.9375rem] font-bold text-blue-950 dark:text-blue-100">
                                        Event Chairperson Leadership Invitation
                                    </span>
                                    <Badge variant="accent">Action Required</Badge>
                                </div>
                                <p className="text-sm text-blue-900/80 dark:text-blue-200 mt-1">
                                    <strong>{project.pendingTransfer.initiator_name}</strong> has invited you to take over as the{' '}
                                    <strong>Chairperson</strong> for this event.
                                </p>
                                {project.pendingTransfer.reason && (
                                    <p className="text-[0.8125rem] text-blue-800/80 dark:text-blue-300 italic mt-1.5 bg-blue-500/10 px-2.5 py-1 rounded">
                                        Note: &ldquo;{project.pendingTransfer.reason}&rdquo;
                                    </p>
                                )}
                            </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            <Button
                                size="sm"
                                variant="primary"
                                className="bg-blue-600 hover:bg-blue-700 text-white text-sm"
                                disabled={isTransferResponding}
                                onClick={onAcceptTransfer}
                            >
                                Accept Leadership
                            </Button>
                            <Button
                                size="sm"
                                variant="secondary"
                                className="text-sm"
                                disabled={isTransferResponding}
                                onClick={onDeclineTransfer}
                            >
                                Decline
                            </Button>
                        </div>
                    </div>
                )}

                {project.pendingTransfer && project.pendingTransfer.can_cancel && (
                    <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 text-sm text-amber-900 dark:text-amber-200">
                            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>
                                Pending Leadership Transfer invitation to{' '}
                                <strong>{project.pendingTransfer.recipient_name}</strong> ({project.pendingTransfer.recipient_email}).
                                Awaiting acceptance.
                            </span>
                        </div>
                        <Button
                            size="sm"
                            variant="secondary"
                            className="text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 text-xs h-8 shrink-0"
                            disabled={isTransferResponding}
                            onClick={onCancelTransfer}
                        >
                            Cancel Invitation
                        </Button>
                    </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1.5 min-w-0 flex-1">
                        <h1 className="text-2xl sm:text-[1.75rem] font-bold tracking-tight text-[color:var(--text)] leading-tight">
                            {project.title}
                        </h1>

                        {project.description && (
                            <p className="text-[0.9375rem] text-[color:var(--muted)] leading-relaxed max-w-3xl">
                                {project.description}
                            </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500 dark:text-slate-400 pt-0.5">
                            <div>
                                <span>Chairperson: </span>
                                <span className="font-semibold text-[color:var(--text)]">
                                    {project.leader?.name || 'Unassigned'}
                                </span>
                            </div>

                            {project.eventCoChairs && project.eventCoChairs.length > 0 && (
                                <>
                                    <span className="text-slate-300 dark:text-slate-600">•</span>
                                    <div>
                                        <span>Co-Chair(s): </span>
                                        <span className="font-semibold text-[color:var(--text)]">
                                            {project.eventCoChairs.map((cc) => cc.name).join(', ')}
                                        </span>
                                    </div>
                                </>
                            )}

                            <span className="text-slate-300 dark:text-slate-600">•</span>
                            <div>
                                <span>Committees: </span>
                                <span className="font-semibold text-[color:var(--text)]">{scopedCommitteesCount}</span>
                            </div>

                            {project.end_date && (
                                <>
                                    <span className="text-slate-300 dark:text-slate-600">•</span>
                                    <div className="inline-flex items-center gap-1.5">
                                        <Clock className="w-4 h-4 shrink-0" />
                                        <span>Deadline: </span>
                                        <span className="font-semibold text-[color:var(--text)]">{project.end_date}</span>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-start">
                        {!canCreateCommittee && project.can?.uploadDocument && (
                            <Button variant="primary" size="md" onClick={onTriggerAttachFile} className="cursor-pointer">
                                <Upload className="w-4 h-4 mr-1.5" />
                                <span>Attach file</span>
                            </Button>
                        )}

                        {(isLeader ||
                            canCreateCommittee ||
                            project.can?.uploadDocument ||
                            project.can?.designateCoChair ||
                            Boolean(project.join_code)) && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" size="md" className="px-2.5 cursor-pointer" aria-label="More event options">
                                        <MoreHorizontal className="w-4 h-4" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56 bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] shadow-lg">
                                    {project.join_code && (
                                        <>
                                            <DropdownMenuItem
                                                onClick={(e) => {
                                                    e.preventDefault();
                                                    navigator.clipboard?.writeText(project.join_code!);
                                                    setCopiedJoinCode(true);
                                                    setTimeout(() => setCopiedJoinCode(false), 1800);
                                                }}
                                                className="text-sm cursor-pointer flex items-center justify-between gap-2"
                                            >
                                                <span className="inline-flex items-center gap-2 min-w-0">
                                                    <KeyRound className="w-3.5 h-3.5 text-[color:var(--primary)] shrink-0" />
                                                    <span className="font-mono font-semibold truncate">{project.join_code}</span>
                                                </span>
                                                {copiedJoinCode ? (
                                                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                                ) : (
                                                    <Copy className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                                )}
                                            </DropdownMenuItem>
                                            <DropdownMenuSeparator className="bg-[color:var(--border)]" />
                                        </>
                                    )}
                                    {canCreateCommittee && project.can?.uploadDocument && (
                                        <DropdownMenuItem onClick={onTriggerAttachFile} className="text-sm cursor-pointer">
                                            <Upload className="w-3.5 h-3.5 mr-2" />
                                            Attach file
                                        </DropdownMenuItem>
                                    )}
                                    <DropdownMenuItem onClick={onOpenMembersModal} className="text-sm cursor-pointer">
                                        <Users className="w-3.5 h-3.5 mr-2" />
                                        Event Members ({participantsCount})
                                    </DropdownMenuItem>
                                    {isLeader && (
                                        <>
                                            <DropdownMenuSeparator className="bg-[color:var(--border)]" />
                                            <DropdownMenuItem onClick={onOpenTransferModal} className="text-sm text-blue-600 dark:text-blue-400 cursor-pointer">
                                                <ArrowRightLeft className="w-3.5 h-3.5 mr-2" />
                                                Transfer Chairperson
                                            </DropdownMenuItem>
                                            <DropdownMenuItem onClick={onOpenEditModal} className="text-sm cursor-pointer">
                                                <Edit3 className="w-3.5 h-3.5 mr-2" />
                                                Edit event
                                            </DropdownMenuItem>
                                            <DropdownMenuItem onClick={onOpenArchiveModal} className="text-sm text-rose-600 dark:text-rose-400 cursor-pointer">
                                                <Archive className="w-3.5 h-3.5 mr-2" />
                                                Archive event
                                            </DropdownMenuItem>
                                            {project.can?.delete && (
                                                <DropdownMenuItem onClick={onOpenDeleteModal} className="text-sm text-rose-600 dark:text-rose-400 cursor-pointer">
                                                    <Trash2 className="w-3.5 h-3.5 mr-2" />
                                                    Delete event
                                                </DropdownMenuItem>
                                            )}
                                        </>
                                    )}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-3 pt-0.5">
                    <span className="text-sm font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                        Overall Deliverable Progress
                    </span>
                    <div className="flex-1 max-w-md h-2 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden p-[0.5px]">
                        <motion.div
                            className={`h-full rounded-full transition-all ${pStyles.barGradient} ${pStyles.shadow}`}
                            initial={{ width: 0 }}
                            animate={{ width: `${progVal > 0 ? Math.max(2, progVal) : 0}%` }}
                            transition={{ type: 'spring', stiffness: 220, damping: 26 }}
                            role="progressbar"
                            aria-valuenow={progVal}
                            aria-valuemin={0}
                            aria-valuemax={100}
                        />
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full font-bold text-xs border tabular-nums shadow-2xs shrink-0 ${pStyles.badgeBg} ${pStyles.badgeText} ${pStyles.badgeBorder}`}>
                        {isComplete ? 'Complete' : `${progVal}%`}
                    </span>
                </div>

                <div className="flex items-center space-x-2 overflow-x-auto pt-1">
                    {tabs.map((tab) => {
                        const isActive = effectiveTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => onSelectTab(tab.key)}
                                className={`pb-3 px-3 text-[0.9375rem] font-medium border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                                    isActive
                                        ? 'border-[color:var(--primary)] text-[color:var(--primary)] font-semibold'
                                        : 'border-transparent text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                }`}
                            >
                                <span>{tab.label}</span>
                                {tab.count !== undefined && (
                                    <span className="text-xs font-bold px-1.5 py-0.5 rounded-full bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)] tabular-nums">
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

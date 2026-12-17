import React, { Suspense, lazy, useMemo, useState } from 'react';
import { Button } from '@/Components/Button';
import { Badge } from '@/Components/Badge';
import { DropdownMenu, DropdownMenuTrigger } from '@/Components/ui/dropdown-menu';
import { ArrowRightLeft, Clock, FileText, FolderKanban, MoreHorizontal, Upload, User, Users } from 'lucide-react';
import { WorkspaceHeader } from '@/Components/WorkspaceHeader/WorkspaceHeader';
import { useStatusCounts } from '@/Components/WorkspaceHeader/useStatusCounts';
import type { WorkspaceHeaderBadge, WorkspaceHeaderPropertyItem } from '@/Components/WorkspaceHeader/types';
import type { ProjectData, TabKey } from './types';

const ProjectHeaderMenu = lazy(() => import('./ProjectHeaderMenu'));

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

function getEventStatusBadge(status: string): WorkspaceHeaderBadge | null {
    if (status === 'Completed') {
        return {
            label: status,
            pillClassName:
                'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50',
            dotClassName: 'bg-emerald-500',
        };
    }
    if (status === 'Archived') {
        return {
            label: status,
            pillClassName:
                'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
            dotClassName: 'bg-slate-400',
        };
    }
    return null;
}

/**
 * Compact borderless Event Workspace header backed by the shared WorkspaceHeader shell.
 */
const ProjectHeader = React.memo(function ProjectHeader({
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
    const [menuOpen, setMenuOpen] = useState(false);

    const statusSegments = useStatusCounts(project.activities, 'deliverables');
    const progVal = Math.round(project.progress ?? 0);
    const badge = useMemo(() => getEventStatusBadge(project.status), [project.status]);

    const coChairNames = useMemo(
        () => (project.eventCoChairs || []).map((cc) => cc.name).filter(Boolean).join(', '),
        [project.eventCoChairs]
    );

    const properties = useMemo<WorkspaceHeaderPropertyItem[]>(
        () => [
            {
                key: 'chairperson',
                column: 'left',
                icon: User,
                label: 'Chairperson',
                value: project.leader?.name || 'Unassigned',
            },
            {
                key: 'co-chairs',
                column: 'left',
                icon: Users,
                label: 'Co-Chair(s)',
                value: coChairNames || 'None assigned',
                title: coChairNames || 'None assigned',
            },
            ...(project.description
                ? [
                      {
                          key: 'description',
                          column: 'left' as const,
                          icon: FileText,
                          label: 'Description',
                          value: project.description,
                          title: project.description,
                          multiline: true,
                      },
                  ]
                : []),
            {
                key: 'committees',
                column: 'right',
                icon: FolderKanban,
                label: 'Committees',
                value: scopedCommitteesCount,
            },
            {
                key: 'deadline',
                column: 'right',
                icon: Clock,
                label: 'Deadline',
                value: project.end_date || 'No deadline',
            },
        ],
        [project.leader?.name, coChairNames, project.description, scopedCommitteesCount, project.end_date]
    );

    const topBanners = useMemo(() => {
        if (!project.pendingTransfer) return null;
        return (
            <>
                {project.pendingTransfer.can_accept_or_decline && (
                    <div className="p-3 rounded-xl border border-blue-500/30 bg-blue-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                            <div className="p-2 rounded-lg bg-blue-600 text-white shrink-0">
                                <ArrowRightLeft className="w-4 h-4" />
                            </div>
                            <div className="text-xs">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-bold text-blue-950 dark:text-blue-100">
                                        Event Chairperson Leadership Invitation
                                    </span>
                                    <Badge variant="accent">Action Required</Badge>
                                </div>
                                <p className="text-blue-900/80 dark:text-blue-200 mt-0.5">
                                    <strong>{project.pendingTransfer.initiator_name}</strong> invited you to take over as{' '}
                                    <strong>Chairperson</strong>.
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            <Button
                                size="sm"
                                variant="primary"
                                className="bg-blue-600 hover:bg-blue-700 text-white text-xs"
                                disabled={isTransferResponding}
                                onClick={onAcceptTransfer}
                            >
                                Accept Leadership
                            </Button>
                            <Button
                                size="sm"
                                variant="secondary"
                                className="text-xs"
                                disabled={isTransferResponding}
                                onClick={onDeclineTransfer}
                            >
                                Decline
                            </Button>
                        </div>
                    </div>
                )}

                {project.pendingTransfer.can_cancel && (
                    <div className="p-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
                            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>
                                Pending transfer to <strong>{project.pendingTransfer.recipient_name}</strong> (
                                {project.pendingTransfer.recipient_email}).
                            </span>
                        </div>
                        <Button
                            size="sm"
                            variant="secondary"
                            className="text-amber-800 dark:text-amber-300 text-xs shrink-0"
                            disabled={isTransferResponding}
                            onClick={onCancelTransfer}
                        >
                            Cancel Invitation
                        </Button>
                    </div>
                )}
            </>
        );
    }, [project.pendingTransfer, isTransferResponding, onAcceptTransfer, onDeclineTransfer, onCancelTransfer]);

    const primaryAction =
        !canCreateCommittee && project.can?.uploadDocument ? (
            <Button variant="primary" size="sm" onClick={onTriggerAttachFile} className="cursor-pointer">
                <Upload className="w-3.5 h-3.5 mr-1" />
                <span>Attach file</span>
            </Button>
        ) : null;

    const showMenu =
        isLeader ||
        canCreateCommittee ||
        project.can?.uploadDocument ||
        project.can?.designateCoChair ||
        Boolean(project.join_code);

    const overflowMenu = showMenu ? (
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    aria-label="More event options"
                    className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                >
                    <MoreHorizontal className="w-4 h-4" />
                </button>
            </DropdownMenuTrigger>
            {menuOpen && (
                <Suspense fallback={null}>
                    <ProjectHeaderMenu
                        project={project}
                        participantsCount={participantsCount}
                        isLeader={isLeader}
                        canCreateCommittee={canCreateCommittee}
                        onTriggerAttachFile={onTriggerAttachFile}
                        onOpenMembersModal={onOpenMembersModal}
                        onOpenTransferModal={onOpenTransferModal}
                        onOpenEditModal={onOpenEditModal}
                        onOpenArchiveModal={onOpenArchiveModal}
                        onOpenDeleteModal={onOpenDeleteModal}
                    />
                </Suspense>
            )}
        </DropdownMenu>
    ) : null;

    return (
        <WorkspaceHeader
            title={project.title}
            badge={badge}
            primaryAction={primaryAction}
            overflowMenu={overflowMenu}
            topBanners={topBanners}
            properties={properties}
            progress={{
                label: 'Overall Deliverable Progress',
                percentage: progVal,
                segments: statusSegments,
            }}
            tabs={tabs}
            activeTab={effectiveTab}
            onSelectTab={(key) => onSelectTab(key as TabKey)}
        />
    );
});

export default ProjectHeader;

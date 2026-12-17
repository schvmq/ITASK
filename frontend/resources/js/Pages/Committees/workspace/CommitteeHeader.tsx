import React, { Suspense, lazy, useMemo, useState } from 'react';
import { Button } from '@/Components/Button';
import { DropdownMenu, DropdownMenuTrigger } from '@/Components/ui/dropdown-menu';
import { BadgeCheck, FileText, ListTodo, MoreHorizontal, User, UserPlus, Users } from 'lucide-react';
import { WorkspaceHeader } from '@/Components/WorkspaceHeader/WorkspaceHeader';
import { useStatusCounts } from '@/Components/WorkspaceHeader/useStatusCounts';
import type { WorkspaceHeaderBadge, WorkspaceHeaderPropertyItem } from '@/Components/WorkspaceHeader/types';
import { getInitials, type CommitteeData, type CommitteeTabKey } from './types';

const CommitteeHeaderMenu = lazy(() => import('./CommitteeHeaderMenu'));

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

function getCommitteeRoleBadge(committeeRole: string): WorkspaceHeaderBadge {
    if (committeeRole === 'Committee Chair') {
        return {
            label: `Your Role: ${committeeRole}`,
            pillClassName:
                'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50',
            dotClassName: 'bg-emerald-500',
        };
    }
    if (committeeRole === 'Co-Chair') {
        return {
            label: `Your Role: ${committeeRole}`,
            pillClassName:
                'bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50',
            dotClassName: 'bg-amber-500',
        };
    }
    if (committeeRole === 'Member') {
        return {
            label: `Your Role: ${committeeRole}`,
            pillClassName:
                'bg-sky-50 dark:bg-sky-950/35 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/50',
            dotClassName: 'bg-sky-500',
        };
    }
    return {
        label: `Your Role: ${committeeRole}`,
        pillClassName:
            'bg-[color:var(--soft-surface)] text-[color:var(--text)] border-[color:var(--border)]',
        dotClassName: 'bg-[color:var(--primary)]',
    };
}

/**
 * Compact borderless Committee Workspace header backed by the shared WorkspaceHeader shell.
 */
const CommitteeHeader = React.memo(function CommitteeHeader({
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
    const [menuOpen, setMenuOpen] = useState(false);

    const statusSegments = useStatusCounts(committee.activities, 'deliverables');
    const progVal = Math.round(committee.progress ?? 0);
    const roleBadge = useMemo(() => getCommitteeRoleBadge(committeeRole), [committeeRole]);

    const properties = useMemo<WorkspaceHeaderPropertyItem[]>(
        () => [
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
            {
                key: 'your-role',
                column: 'left',
                icon: BadgeCheck,
                label: 'Your Role',
                title: committeeRole,
                value: (
                    <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border leading-snug ${roleBadge.pillClassName}`}
                    >
                        {roleBadge.dotClassName && (
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${roleBadge.dotClassName}`} />
                        )}
                        <span>{committeeRole}</span>
                    </span>
                ),
            },
            ...(committee.description
                ? [
                      {
                          key: 'description',
                          column: 'left' as const,
                          icon: FileText,
                          label: 'Description',
                          value: committee.description,
                          title: committee.description,
                          multiline: true,
                      },
                  ]
                : []),
            {
                key: 'members',
                column: 'right',
                icon: Users,
                label: 'Members',
                value: committee.members.length,
            },
            {
                key: 'deliverables',
                column: 'right',
                icon: ListTodo,
                label: 'Deliverables',
                value: (committee.activities || []).length,
            },
        ],
        [committee.head, committeeRole, roleBadge, committee.description, committee.members.length, committee.activities]
    );

    const primaryAction =
        !hasDeliverables && canManageCommitteeMembers ? (
            <Button type="button" variant="primary" size="sm" onClick={onOpenAssignModal} className="cursor-pointer">
                <UserPlus className="w-3.5 h-3.5 mr-1" />
                <span>Manage Members</span>
            </Button>
        ) : null;

    const showOverflow =
        committee.can.update ||
        committee.can.delete ||
        canManageCommitteeMembers ||
        committee.can.createActivity ||
        committee.can.designateCoChair ||
        committee.can.remindIncompleteTasks;

    const overflowMenu = showOverflow ? (
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    aria-label="Committee actions"
                    className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                >
                    <MoreHorizontal className="w-4 h-4" />
                </button>
            </DropdownMenuTrigger>
            {menuOpen && (
                <Suspense fallback={null}>
                    <CommitteeHeaderMenu
                        committee={committee}
                        canManageCommitteeMembers={canManageCommitteeMembers}
                        hasDeliverables={hasDeliverables}
                        bulkRemindProcessing={bulkRemindProcessing}
                        incompleteRemindableCount={incompleteRemindableCount}
                        onOpenInlineCreateActivity={onOpenInlineCreateActivity}
                        onOpenAssignModal={onOpenAssignModal}
                        onOpenCoChairModal={onOpenCoChairModal}
                        onOpenRemindModal={onOpenRemindModal}
                        onOpenEditModal={onOpenEditModal}
                        onOpenStaffModal={onOpenStaffModal}
                        onOpenDeleteModal={onOpenDeleteModal}
                    />
                </Suspense>
            )}
        </DropdownMenu>
    ) : null;

    return (
        <WorkspaceHeader
            title={committee.name}
            primaryAction={primaryAction}
            overflowMenu={overflowMenu}
            properties={properties}
            progress={{
                label: 'Deliverable Progress',
                percentage: progVal,
                segments: statusSegments,
            }}
            tabs={tabs}
            activeTab={activeTab}
            onSelectTab={(key) => onSelectTab(key as CommitteeTabKey)}
        />
    );
});

export default CommitteeHeader;

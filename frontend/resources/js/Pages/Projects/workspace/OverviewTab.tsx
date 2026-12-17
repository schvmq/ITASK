import React, { useMemo, useState } from 'react';
import { Link } from '@inertiajs/react';
import { Card } from '@/Components/Card';
import { Badge } from '@/Components/Badge';
import { FilterPopover } from '@/Components/FilterPopover';
import {
    buildProgressFilterOptions,
    matchesMultiProgress,
    PROGRESS_SORT_OPTIONS,
    resolveEffectiveProgressSort,
    sortByProgressOrder,
    type ProgressSortOrder,
} from '@/lib/filters';
import type {
    CommitteeItem,
    DocumentItem,
    ProjectActivityItem,
    SharedCommitteeFileItem,
} from './types';

interface OverviewTabProps {
    projectId: string | number;
    allCommittees: CommitteeItem[];
    scopedCommittees: CommitteeItem[];
    allDeliverables: ProjectActivityItem[];
    allDocuments: DocumentItem[];
    sharedFiles: SharedCommitteeFileItem[];
    onViewCommittees: () => void;
}

/**
 * Chairperson-level overview tab summarizing deliverable completion, event files,
 * and committee progress distribution.
 */
export default function OverviewTab({
    projectId,
    allCommittees,
    scopedCommittees,
    allDeliverables,
    allDocuments,
    sharedFiles,
    onViewCommittees,
}: OverviewTabProps) {
    const [progressFilter, setProgressFilter] = useState<string[]>([]);
    const [progressSort, setProgressSort] = useState<ProgressSortOrder>('all');

    const progressFilterGroup = useMemo(
        () => ({
            key: 'progress',
            label: 'Deliverable Progress',
            values: progressFilter,
            onMultiChange: setProgressFilter,
            options: buildProgressFilterOptions(scopedCommittees, (c) => c.progress),
        }),
        [scopedCommittees, progressFilter]
    );

    const progressSortGroup = useMemo(
        () => ({
            key: 'progress-sort',
            label: 'Sort Progress',
            multiple: false,
            value: progressSort,
            onChange: (val: string) => setProgressSort((val as ProgressSortOrder) || 'all'),
            options: PROGRESS_SORT_OPTIONS,
        }),
        [progressSort]
    );

    const visibleCommittees = useMemo(() => {
        const filtered = scopedCommittees.filter((comm) =>
            matchesMultiProgress(comm.progress, progressFilter)
        );
        const order = resolveEffectiveProgressSort(progressSort, progressFilter);
        if (order) {
            return sortByProgressOrder(filtered, (c) => c.progress, order, (c) => c.name);
        }
        return filtered;
    }, [scopedCommittees, progressFilter, progressSort]);

    return (
        <Card padding="none" className="border-[color:var(--border)]">
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[color:var(--border)] bg-[color:var(--soft-surface)]/45 rounded-t-[11px] border-b border-[color:var(--border)]">
                <div className="px-5 py-4">
                    <span className="text-[0.8125rem] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Deliverables Completed
                    </span>
                    <p className="text-2xl font-bold text-[color:var(--text)] tabular-nums mt-0.5">
                        {allDeliverables.filter((d) => d.status === 'Completed').length}
                        <span className="text-base font-medium text-slate-500 dark:text-slate-400">
                            {' '}/ {allDeliverables.length}
                        </span>
                    </p>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                        Visible deliverables across teams
                    </p>
                </div>

                <div className="px-5 py-4">
                    <span className="text-[0.8125rem] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Documents &amp; Shared MOVs
                    </span>
                    <p className="text-2xl font-bold text-[color:var(--text)] tabular-nums mt-0.5">
                        {allDocuments.length + sharedFiles.length}
                    </p>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                        {allDocuments.length} official · {sharedFiles.length} shared event-wide
                    </p>
                </div>

                <div className="px-5 py-4">
                    <span className="text-[0.8125rem] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Functional Committees
                    </span>
                    <p className="text-2xl font-bold text-[color:var(--text)] tabular-nums mt-0.5">
                        {allCommittees.length}
                    </p>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                        {allCommittees.filter((c) => c.progress >= 100).length} completed
                    </p>
                </div>
            </div>

            <div className="px-5 py-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-base font-bold text-[color:var(--text)]">
                            Committees summary
                        </h2>
                        {allCommittees.length > 0 && (
                            <FilterPopover
                                label="Filter"
                                onReset={() => {
                                    setProgressFilter([]);
                                    setProgressSort('all');
                                }}
                                groups={[progressFilterGroup, progressSortGroup]}
                            />
                        )}
                    </div>
                    {allCommittees.length > 0 && (
                        <button
                            type="button"
                            onClick={onViewCommittees}
                            className="text-sm font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                        >
                            View all committees
                        </button>
                    )}
                </div>

                {allCommittees.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
                        No committees have been added to this event yet.
                    </p>
                ) : visibleCommittees.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
                        No committees match this deliverable progress status.
                    </p>
                ) : (
                    <div className="divide-y divide-[color:var(--border)]">
                        {visibleCommittees.map((comm) => (
                            <div key={comm.id} className="py-3 flex items-center justify-between gap-3 text-[0.9375rem]">
                                <div className="min-w-0 flex items-center gap-2.5">
                                    {comm.can?.view === false ? (
                                        <span className="font-medium text-slate-500 dark:text-slate-400 truncate">
                                            {comm.name}
                                        </span>
                                    ) : (
                                        <Link
                                            href={`/projects/${projectId}/committees/${comm.id}`}
                                            className="font-semibold text-[color:var(--text)] hover:text-[color:var(--primary)] truncate"
                                        >
                                            {comm.name}
                                        </Link>
                                    )}
                                    {comm.generalStatus && comm.generalStatus !== 'To Do' && (
                                        <Badge variant={comm.generalStatus === 'Completed' ? 'accent' : 'soft'}>
                                            {comm.generalStatus}
                                        </Badge>
                                    )}
                                </div>
                                <span className="text-sm font-bold tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                                    {comm.progress}%
                                </span>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </Card>
    );
}

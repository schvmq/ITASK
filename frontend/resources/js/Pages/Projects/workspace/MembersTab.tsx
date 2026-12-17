import React, { useMemo, useState } from 'react';
import { Link } from '@inertiajs/react';
import { Card } from '@/Components/Card';
import { Badge } from '@/Components/Badge';
import { EmptyState } from '@/Components/EmptyState';
import { FilterPopover } from '@/Components/FilterPopover';
import { ChevronDown, ChevronRight, Search, Users, X } from 'lucide-react';
import { getProgressBarGradient } from '@/lib/progress';
import {
    buildProgressFilterOptions,
    matchesMultiProgress,
    PROGRESS_SORT_OPTIONS,
    resolveEffectiveProgressSort,
    sortByProgressOrder,
    type ProgressSortOrder,
} from '@/lib/filters';
import { getInitials, type MemberOverviewItem } from './types';

interface MembersTabProps {
    allMemberOverview: MemberOverviewItem[];
}

/**
 * Chairperson-level member workload and progress tracker with search,
 * completion band filtering, sort order, and expand/collapse controls.
 */
export default function MembersTab({ allMemberOverview }: MembersTabProps) {
    const [memberSearch, setMemberSearch] = useState('');
    const [memberProgressFilter, setMemberProgressFilter] = useState<string[]>([]);
    const [memberProgressSort, setMemberProgressSort] = useState<ProgressSortOrder>('all');
    const [memberAssignmentFilter, setMemberAssignmentFilter] = useState<string[]>([]);
    const [expandedMemberIds, setExpandedMemberIds] = useState<Set<number>>(new Set());

    const memberProgressFilterGroup = useMemo(
        () => ({
            key: 'member-progress',
            label: 'Task Completion',
            values: memberProgressFilter,
            onMultiChange: setMemberProgressFilter,
            options: buildProgressFilterOptions(allMemberOverview, (m) => (m.total_tasks > 0 ? m.progress : 0)),
        }),
        [allMemberOverview, memberProgressFilter]
    );

    const memberProgressSortGroup = useMemo(
        () => ({
            key: 'member-progress-sort',
            label: 'Sort Progress',
            multiple: false,
            value: memberProgressSort,
            onChange: (val: string) => setMemberProgressSort((val as ProgressSortOrder) || 'all'),
            options: PROGRESS_SORT_OPTIONS,
        }),
        [memberProgressSort]
    );

    const memberAssignmentFilterGroup = useMemo(
        () => ({
            key: 'member-assignment',
            label: 'Tasks',
            values: memberAssignmentFilter,
            onMultiChange: setMemberAssignmentFilter,
            options: [
                { value: 'all', label: 'All Members', count: allMemberOverview.length },
                {
                    value: 'assigned',
                    label: 'With Assigned Tasks',
                    count: allMemberOverview.filter((m) => m.total_tasks > 0).length,
                },
                {
                    value: 'unassigned',
                    label: 'No Tasks Assigned',
                    count: allMemberOverview.filter((m) => m.total_tasks === 0).length,
                },
            ],
        }),
        [allMemberOverview, memberAssignmentFilter]
    );

    const visibleMembers = useMemo(() => {
        const query = memberSearch.trim().toLowerCase();
        const filtered = allMemberOverview.filter((member) => {
            if (memberAssignmentFilter.length > 0) {
                const wantsAssigned = memberAssignmentFilter.includes('assigned');
                const wantsUnassigned = memberAssignmentFilter.includes('unassigned');
                const matchesAssign =
                    (wantsAssigned && member.total_tasks > 0) ||
                    (wantsUnassigned && member.total_tasks === 0);
                if (!matchesAssign) return false;
            }

            if (memberProgressFilter.length > 0) {
                const effectivePct = member.total_tasks > 0 ? member.progress : 0;
                if (!matchesMultiProgress(effectivePct, memberProgressFilter)) {
                    return false;
                }
            }

            if (!query) return true;

            const matchesMemberMeta =
                member.name.toLowerCase().includes(query) ||
                member.email.toLowerCase().includes(query) ||
                (member.position_title || '').toLowerCase().includes(query) ||
                (member.department || '').toLowerCase().includes(query) ||
                member.roles.some((r) => r.toLowerCase().includes(query)) ||
                member.committees.some((c) => c.toLowerCase().includes(query));

            if (matchesMemberMeta) return true;

            return member.tasks.some(
                (t) =>
                    t.title.toLowerCase().includes(query) ||
                    t.activity_title.toLowerCase().includes(query) ||
                    t.committee_name.toLowerCase().includes(query)
            );
        });

        const order = resolveEffectiveProgressSort(memberProgressSort, memberProgressFilter);
        if (order) {
            return sortByProgressOrder(filtered, (m) => m.progress, order, (m) => m.name);
        }

        return filtered;
    }, [allMemberOverview, memberSearch, memberProgressFilter, memberProgressSort, memberAssignmentFilter]);

    const toggleMemberExpanded = (memberId: number) => {
        setExpandedMemberIds((prev) => {
            const next = new Set(prev);
            if (next.has(memberId)) {
                next.delete(memberId);
            } else {
                next.add(memberId);
            }
            return next;
        });
    };

    const expandableVisibleMemberIds = useMemo(
        () => visibleMembers.filter((m) => m.tasks.length > 0).map((m) => m.id),
        [visibleMembers]
    );
    const areAllVisibleMembersExpanded =
        expandableVisibleMemberIds.length > 0 &&
        expandableVisibleMemberIds.every((id) => expandedMemberIds.has(id));
    const areAllVisibleMembersCollapsed =
        expandableVisibleMemberIds.length > 0 &&
        expandableVisibleMemberIds.every((id) => !expandedMemberIds.has(id));

    const expandAllMembers = () => {
        setExpandedMemberIds((prev) => {
            const next = new Set(prev);
            expandableVisibleMemberIds.forEach((id) => next.add(id));
            return next;
        });
    };

    const collapseAllMembers = () => {
        setExpandedMemberIds((prev) => {
            const next = new Set(prev);
            expandableVisibleMemberIds.forEach((id) => next.delete(id));
            return next;
        });
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
                    <div className="relative flex-1 min-w-[220px] max-w-md">
                        <Search className="w-4 h-4 text-[color:var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={memberSearch}
                            onChange={(e) => setMemberSearch(e.target.value)}
                            placeholder="Search member, role, committee, or task..."
                            aria-label="Search members"
                            className="w-full h-9 pl-9 pr-8 rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-sm text-[color:var(--text)] placeholder:text-[color:var(--muted)] focus:outline-none focus:border-[color:var(--primary)] transition-colors"
                        />
                        {memberSearch && (
                            <button
                                type="button"
                                onClick={() => setMemberSearch('')}
                                aria-label="Clear member search"
                                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    {allMemberOverview.length > 0 && (
                        <FilterPopover
                            label="Filter"
                            onReset={() => {
                                setMemberProgressFilter([]);
                                setMemberProgressSort('all');
                                setMemberAssignmentFilter([]);
                            }}
                            groups={[memberProgressFilterGroup, memberProgressSortGroup, memberAssignmentFilterGroup]}
                        />
                    )}

                    {expandableVisibleMemberIds.length > 0 && (
                        <div
                            role="group"
                            aria-label="Expand or collapse member tasks"
                            className="inline-flex items-center rounded-[8px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] p-0.5 shrink-0"
                        >
                            <button
                                type="button"
                                onClick={expandAllMembers}
                                className={`px-2.5 py-1 text-xs font-medium rounded-[6px] transition-colors cursor-pointer ${
                                    areAllVisibleMembersExpanded
                                        ? 'bg-[color:var(--card)] text-[color:var(--text)] shadow-xs'
                                        : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                }`}
                            >
                                Expand All
                            </button>
                            <button
                                type="button"
                                onClick={collapseAllMembers}
                                className={`px-2.5 py-1 text-xs font-medium rounded-[6px] transition-colors cursor-pointer ${
                                    areAllVisibleMembersCollapsed
                                        ? 'bg-[color:var(--card)] text-[color:var(--text)] shadow-xs'
                                        : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                }`}
                            >
                                Collapse All
                            </button>
                        </div>
                    )}
                </div>

                <span className="text-xs font-medium text-[color:var(--muted)] shrink-0">
                    Showing {visibleMembers.length} of {allMemberOverview.length}{' '}
                    {allMemberOverview.length === 1 ? 'member' : 'members'}
                </span>
            </div>

            {allMemberOverview.length === 0 ? (
                <EmptyState
                    icon={<Users className="w-6 h-6" />}
                    title="No members in this event yet"
                    description="Assign Committee Chairs and members inside committees to track their assigned tasks and progress."
                />
            ) : visibleMembers.length === 0 ? (
                <Card padding="none" className="p-6 text-center space-y-2">
                    <p className="text-sm font-semibold text-[color:var(--text)]">
                        No members match your search or progress filter
                    </p>
                    <button
                        type="button"
                        onClick={() => {
                            setMemberSearch('');
                            setMemberProgressFilter([]);
                            setMemberProgressSort('all');
                            setMemberAssignmentFilter([]);
                        }}
                        className="text-sm font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                    >
                        Reset filters
                    </button>
                </Card>
            ) : (
                <Card padding="none" className="divide-y divide-[color:var(--border)] overflow-hidden">
                    {visibleMembers.map((member) => {
                        const hasTasks = member.tasks.length > 0;
                        const isExpanded = hasTasks && expandedMemberIds.has(member.id);
                        const mComplete = hasTasks && member.progress >= 100;
                        const mStyles = getProgressBarGradient(member.progress, mComplete);

                        return (
                            <div key={member.id}>
                                <div className="px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[color:var(--soft-surface)]/35 transition-colors">
                                    <div className="flex items-center gap-3 min-w-0">
                                        {hasTasks ? (
                                            <button
                                                type="button"
                                                onClick={() => toggleMemberExpanded(member.id)}
                                                aria-label={isExpanded ? `Collapse tasks for ${member.name}` : `Expand tasks for ${member.name}`}
                                                className="w-6 h-6 rounded-[6px] hover:bg-[color:var(--soft-surface)] flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors shrink-0 cursor-pointer"
                                            >
                                                {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                            </button>
                                        ) : (
                                            <span className="w-6 shrink-0" />
                                        )}

                                        {member.avatar_url ? (
                                            <img
                                                src={member.avatar_url}
                                                alt={member.name}
                                                className="w-9 h-9 rounded-full object-cover border border-[color:var(--border)] shrink-0"
                                            />
                                        ) : (
                                            <div className="w-9 h-9 rounded-full bg-[color:var(--primary)]/12 text-[color:var(--primary)] border border-[color:var(--primary)]/20 flex items-center justify-center text-xs font-bold shrink-0">
                                                {getInitials(member.name)}
                                            </div>
                                        )}

                                        <div className="min-w-0 space-y-0.5">
                                            <Link
                                                href={`/users/${member.id}`}
                                                className="text-sm font-semibold text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors block truncate"
                                            >
                                                {member.name}
                                            </Link>
                                            <p className="text-xs text-[color:var(--muted)] truncate">
                                                {member.roles.length > 0 ? member.roles.join(' · ') : member.email}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-3 sm:gap-4 pl-9 sm:pl-0 shrink-0">
                                        <span className="text-xs font-medium text-[color:var(--muted)] whitespace-nowrap">
                                            {hasTasks
                                                ? `${member.completed_tasks}/${member.total_tasks} ${member.total_tasks === 1 ? 'task' : 'tasks'}`
                                                : 'No tasks'}
                                        </span>

                                        <div className="flex items-center gap-2">
                                            <div className="w-24 h-1.5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden">
                                                <div
                                                    className={`h-full rounded-full transition-all duration-300 ${mStyles.barGradient}`}
                                                    style={{ width: `${member.progress > 0 ? Math.max(4, member.progress) : 0}%` }}
                                                />
                                            </div>
                                            <span className="text-xs font-bold text-[color:var(--text)] w-9 text-right shrink-0">
                                                {member.progress}%
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {isExpanded && (
                                    <div className="divide-y divide-[color:var(--border)] bg-[color:var(--soft-surface)]/25 border-t border-[color:var(--border)] pl-14 pr-4 sm:pr-5">
                                        {member.tasks.map((task) => {
                                            const tComplete = task.status === 'Completed';
                                            const tStyles = getProgressBarGradient(task.progress, tComplete);
                                            return (
                                                <div
                                                    key={`${member.id}-${task.id}`}
                                                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                                >
                                                    <div className="min-w-0 space-y-0.5">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <Link
                                                                href={task.url}
                                                                className="text-sm font-medium text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors truncate"
                                                            >
                                                                {task.title}
                                                            </Link>
                                                            {task.status && task.status !== 'To Do' && (
                                                                <Badge
                                                                    variant={
                                                                        tComplete
                                                                            ? 'success'
                                                                            : task.status === 'Returned'
                                                                                ? 'danger'
                                                                                : task.status === 'Under Review'
                                                                                    ? 'warning'
                                                                                    : 'primary'
                                                                    }
                                                                >
                                                                    {task.status}
                                                                </Badge>
                                                            )}
                                                        </div>
                                                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[color:var(--muted)]">
                                                            <span>{task.committee_name}</span>
                                                            <span>·</span>
                                                            <span>Deliverable: {task.activity_title}</span>
                                                            {task.due_date && (
                                                                <>
                                                                    <span>·</span>
                                                                    <span>Due {task.due_date}</span>
                                                                </>
                                                            )}
                                                            {task.checklist_total > 0 && (
                                                                <>
                                                                    <span>·</span>
                                                                    <span>
                                                                        {task.checklist_completed}/{task.checklist_total} checklist
                                                                    </span>
                                                                </>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <div className="w-16 h-1.5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden">
                                                            <div
                                                                className={`h-full rounded-full ${tStyles.barGradient}`}
                                                                style={{ width: `${task.progress > 0 ? Math.max(4, task.progress) : 0}%` }}
                                                            />
                                                        </div>
                                                        <span className="text-xs font-semibold text-[color:var(--muted)] w-9 text-right">
                                                            {task.progress}%
                                                        </span>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </Card>
            )}
        </div>
    );
}

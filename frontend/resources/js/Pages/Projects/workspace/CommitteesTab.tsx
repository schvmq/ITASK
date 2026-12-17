import React, { useMemo, useState } from 'react';
import { Link, useForm } from '@inertiajs/react';
import { Card } from '@/Components/Card';
import { Badge } from '@/Components/Badge';
import { EmptyState } from '@/Components/EmptyState';
import { FilterPopover } from '@/Components/FilterPopover';
import { InputError } from '@/Components/InputError';
import { FileText, Lock, Plus, UserCheck, Users, X } from 'lucide-react';
import { getProgressBarGradient } from '@/lib/progress';
import {
    buildProgressFilterOptions,
    matchesMultiProgress,
    PROGRESS_SORT_OPTIONS,
    resolveEffectiveProgressSort,
    sortByProgressOrder,
    type ProgressSortOrder,
} from '@/lib/filters';
import type { CommitteeItem, ProjectData } from './types';

interface CommitteesTabProps {
    project: ProjectData;
    scopedCommittees: CommitteeItem[];
    canCreateCommittee: boolean;
    isLeader: boolean;
    globalAvailableUsers: Array<{ id: number; name: string; email: string }>;
}

/**
 * Committees grid tab with role/progress filters, progress sort, and inline committee creation.
 */
export default function CommitteesTab({
    project,
    scopedCommittees,
    canCreateCommittee,
    isLeader,
    globalAvailableUsers,
}: CommitteesTabProps) {
    const [isInlineAddingCommittee, setIsInlineAddingCommittee] = useState(false);
    const [progressFilter, setProgressFilter] = useState<string[]>([]);
    const [roleFilter, setRoleFilter] = useState<string[]>([]);
    const [progressSort, setProgressSort] = useState<ProgressSortOrder>('all');

    const {
        data: committeeData,
        setData: setCommitteeData,
        post: submitCommittee,
        processing: committeeProcessing,
        errors: committeeErrors,
        reset: resetCommitteeForm,
        clearErrors: clearCommitteeErrors,
    } = useForm({
        name: '',
        description: '',
        user_id: '',
        co_chair_id: '',
    });

    const committeeCandidates = useMemo(() => {
        const leaderId = project?.leader?.id || project?.creator?.id;
        const seen = new Set<number>();
        if (leaderId) seen.add(Number(leaderId));

        const list: Array<{ id: number; name: string; email: string; label: string }> = [];

        (project?.eventCoChairs || []).forEach((u) => {
            const uid = Number(u.id);
            if (!seen.has(uid)) {
                seen.add(uid);
                list.push({ id: uid, name: u.name, email: u.email, label: `${u.name} (${u.email}) — Event Co-Chair` });
            }
        });

        (project?.projectStaff || []).forEach((u) => {
            const uid = Number(u.id);
            if (!seen.has(uid)) {
                seen.add(uid);
                list.push({ id: uid, name: u.name, email: u.email, label: `${u.name} (${u.email}) — Committee Chair` });
            }
        });

        (project?.projectMembers || []).forEach((u) => {
            const uid = Number(u.id);
            if (!seen.has(uid)) {
                seen.add(uid);
                list.push({ id: uid, name: u.name, email: u.email, label: `${u.name} (${u.email}) — Member` });
            }
        });

        (project?.availablePersonnel || []).forEach((u) => {
            const uid = Number(u.id);
            if (!seen.has(uid)) {
                seen.add(uid);
                list.push({ id: uid, name: u.name, email: u.email, label: `${u.name} (${u.email})` });
            }
        });

        (globalAvailableUsers || []).forEach((u) => {
            const uid = Number(u.id);
            if (!seen.has(uid)) {
                seen.add(uid);
                list.push({ id: uid, name: u.name, email: u.email, label: `${u.name} (${u.email})` });
            }
        });

        return list.sort((a, b) => a.name.localeCompare(b.name));
    }, [project, globalAvailableUsers]);

    const committeeProgressFilterGroup = useMemo(
        () => ({
            key: 'progress',
            label: 'Deliverable Progress',
            values: progressFilter,
            onMultiChange: setProgressFilter,
            options: buildProgressFilterOptions(scopedCommittees, (c) => c.progress),
        }),
        [scopedCommittees, progressFilter]
    );

    const committeeProgressSortGroup = useMemo(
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

    const committeeRoleFilterGroup = useMemo(() => {
        const counts = {
            'Committee Chair': scopedCommittees.filter((c) => c.myRole === 'Committee Chair').length,
            'Co-Chair': scopedCommittees.filter((c) => c.myRole === 'Co-Chair').length,
            Member: scopedCommittees.filter((c) => c.myRole === 'Member').length,
        };
        return {
            key: 'role',
            label: 'Your Role',
            values: roleFilter,
            onMultiChange: setRoleFilter,
            options: [
                { value: 'Committee Chair', label: 'Committee Chair', count: counts['Committee Chair'], dotClassName: 'bg-emerald-500' },
                { value: 'Co-Chair', label: 'Co-Chair', count: counts['Co-Chair'], dotClassName: 'bg-amber-500' },
                { value: 'Member', label: 'Member', count: counts.Member, dotClassName: 'bg-sky-500' },
            ].filter((o) => o.count > 0),
        };
    }, [scopedCommittees, roleFilter]);

    const visibleCommittees = useMemo(() => {
        const filtered = scopedCommittees.filter((comm) => {
            if (!matchesMultiProgress(comm.progress, progressFilter)) {
                return false;
            }
            if (roleFilter.length > 0 && (!comm.myRole || !roleFilter.includes(comm.myRole))) {
                return false;
            }
            return true;
        });
        const order = resolveEffectiveProgressSort(progressSort, progressFilter);
        if (order) {
            return sortByProgressOrder(filtered, (c) => c.progress, order, (c) => c.name);
        }
        return filtered;
    }, [scopedCommittees, progressFilter, roleFilter, progressSort]);

    const handleCreateCommitteeSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        submitCommittee(`/projects/${project.id}/committees`, {
            preserveScroll: true,
            onSuccess: () => {
                setIsInlineAddingCommittee(false);
                resetCommitteeForm();
            },
        });
    };

    const inlineAddCommitteeCard = canCreateCommittee && (
        isInlineAddingCommittee ? (
            <form
                onSubmit={handleCreateCommitteeSubmit}
                className="rounded-[12px] border-2 border-slate-800 dark:border-slate-400 bg-[color:var(--card)] p-4 space-y-2.5 shadow-sm flex flex-col justify-between self-start"
            >
                <div className="space-y-2.5">
                    <div className="flex items-center gap-2">
                        <input
                            type="text"
                            value={committeeData.name}
                            onChange={(e) => setCommitteeData('name', e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                    setIsInlineAddingCommittee(false);
                                    resetCommitteeForm();
                                    clearCommitteeErrors();
                                }
                            }}
                            placeholder="Committee Name..."
                            autoFocus
                            required
                            className="itask-borderless-input flex-1 min-w-0 bg-transparent text-[0.9375rem] font-semibold text-[color:var(--text)] placeholder:text-slate-400 dark:placeholder:text-slate-500"
                        />
                        <button
                            type="submit"
                            disabled={committeeProcessing || !committeeData.name.trim()}
                            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
                                committeeData.name.trim()
                                    ? 'bg-[color:var(--primary)] text-white hover:opacity-90'
                                    : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                            }`}
                        >
                            {committeeProcessing ? 'Saving...' : 'Save ↵'}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setIsInlineAddingCommittee(false);
                                resetCommitteeForm();
                                clearCommitteeErrors();
                            }}
                            aria-label="Cancel add committee"
                            className="p-1 rounded text-slate-400 hover:text-[color:var(--text)] cursor-pointer shrink-0"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                    <InputError message={committeeErrors.name} />

                    <div className="space-y-1.5 text-sm">
                        {isLeader && (
                            <>
                                <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                                    <UserCheck className="w-4 h-4 shrink-0" />
                                    <select
                                        aria-label="Committee Chairperson"
                                        value={committeeData.user_id}
                                        onChange={(e) => setCommitteeData('user_id', e.target.value)}
                                        className="itask-borderless-input w-full bg-transparent text-sm text-[color:var(--text)] cursor-pointer truncate"
                                    >
                                        <option value="">Add chairperson</option>
                                        {committeeCandidates.map((c) => (
                                            <option key={c.id} value={c.id} disabled={String(c.id) === String(committeeData.co_chair_id)}>
                                                {c.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <InputError message={committeeErrors.user_id} />

                                <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                                    <Users className="w-4 h-4 shrink-0" />
                                    <select
                                        aria-label="Committee Co-Chair"
                                        value={committeeData.co_chair_id}
                                        onChange={(e) => setCommitteeData('co_chair_id', e.target.value)}
                                        className="itask-borderless-input w-full bg-transparent text-sm text-[color:var(--text)] cursor-pointer truncate"
                                    >
                                        <option value="">Add co-chair</option>
                                        {committeeCandidates.map((c) => (
                                            <option key={c.id} value={c.id} disabled={String(c.id) === String(committeeData.user_id)}>
                                                {c.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <InputError message={committeeErrors.co_chair_id} />
                            </>
                        )}

                        <div className="flex items-start gap-2 text-slate-500 dark:text-slate-400 pt-0.5">
                            <FileText className="w-4 h-4 shrink-0 mt-0.5" />
                            <textarea
                                rows={1}
                                value={committeeData.description}
                                onChange={(e) => {
                                    setCommitteeData('description', e.target.value);
                                    e.currentTarget.style.height = 'auto';
                                    e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                                }}
                                placeholder="Add scope or description..."
                                className="itask-borderless-input w-full bg-transparent text-sm text-[color:var(--text)] placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none overflow-hidden leading-relaxed"
                            />
                        </div>
                        <InputError message={committeeErrors.description} />
                    </div>
                </div>
            </form>
        ) : (
            <button
                type="button"
                onClick={() => {
                    resetCommitteeForm();
                    clearCommitteeErrors();
                    setIsInlineAddingCommittee(true);
                }}
                className="rounded-[12px] border border-dashed border-[color:var(--border-strong)] hover:border-[color:var(--primary)] bg-[color:var(--card)]/40 hover:bg-[color:var(--card)] p-4 flex items-center justify-center gap-2 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-[color:var(--primary)] transition-colors cursor-pointer min-h-[124px]"
            >
                <Plus className="w-4 h-4" />
                <span>Add Committee</span>
            </button>
        )
    );

    return (
        <div className="space-y-4">
            {scopedCommittees.length > 0 && (
                <div className="flex items-center justify-between gap-2">
                    <FilterPopover
                        label="Filter"
                        onReset={() => {
                            setProgressFilter([]);
                            setRoleFilter([]);
                            setProgressSort('all');
                        }}
                        groups={[
                            ...(committeeRoleFilterGroup.options.length > 0 ? [committeeRoleFilterGroup] : []),
                            committeeProgressFilterGroup,
                            committeeProgressSortGroup,
                        ]}
                    />
                </div>
            )}

            {scopedCommittees.length === 0 && !canCreateCommittee ? (
                <EmptyState
                    title="No committees established"
                    description="Organize your event into functional committees headed by designated Committee Chairs."
                />
            ) : visibleCommittees.length === 0 && !canCreateCommittee ? (
                <Card padding="none" className="p-6 text-center space-y-2">
                    <p className="text-sm font-semibold text-[color:var(--text)]">No committees match this filter</p>
                    <button
                        type="button"
                        onClick={() => {
                            setProgressFilter([]);
                            setRoleFilter([]);
                            setProgressSort('all');
                        }}
                        className="text-sm font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                    >
                        Show all committees
                    </button>
                </Card>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {inlineAddCommitteeCard}

                    {visibleCommittees.map((comm) => {
                        const canViewComm = comm.can?.view !== false;
                        const cStyles = getProgressBarGradient(comm.progress, comm.progress >= 100);
                        const roleMeta =
                            comm.myRole === 'Committee Chair'
                                ? {
                                      label: 'Committee Chair',
                                      accent: 'border-l-[3px] border-l-emerald-500',
                                      pill: 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50',
                                      dot: 'bg-emerald-500',
                                  }
                                : comm.myRole === 'Co-Chair'
                                    ? {
                                          label: 'Co-Chair',
                                          accent: 'border-l-[3px] border-l-amber-500',
                                          pill: 'bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50',
                                          dot: 'bg-amber-500',
                                      }
                                    : comm.myRole === 'Member'
                                        ? {
                                              label: 'Member',
                                              accent: 'border-l-[3px] border-l-sky-500',
                                              pill: 'bg-sky-50 dark:bg-sky-950/35 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/50',
                                              dot: 'bg-sky-500',
                                          }
                                        : null;
                        const cardInner = (
                            <Card
                                padding="none"
                                className={`p-4 space-y-2.5 h-full flex flex-col justify-between transition-colors ${
                                    roleMeta ? roleMeta.accent : ''
                                } ${
                                    canViewComm ? 'hover:border-[color:var(--primary)] cursor-pointer' : 'opacity-90'
                                }`}
                            >
                                <div className="space-y-2">
                                    <div className="flex items-start justify-between gap-2">
                                        <h3
                                            className={`text-base font-bold text-[color:var(--text)] truncate transition-colors ${
                                                canViewComm ? 'group-hover:text-[color:var(--primary)]' : ''
                                            }`}
                                        >
                                            {comm.name}
                                        </h3>
                                        <span className="text-sm font-bold text-[color:var(--text)] tabular-nums shrink-0">
                                            {comm.progress}%
                                        </span>
                                    </div>

                                    <div className="w-full h-1.5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden p-0">
                                        <div
                                            className={`h-full rounded-full transition-all duration-300 ${cStyles.barGradient}`}
                                            style={{ width: `${comm.progress > 0 ? Math.max(3, comm.progress) : 0}%` }}
                                        />
                                    </div>

                                    {canViewComm ? (
                                        <>
                                            {comm.description && (
                                                <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-2">
                                                    {comm.description}
                                                </p>
                                            )}

                                            <div className="text-sm text-slate-500 dark:text-slate-400 space-y-1">
                                                <p>
                                                    Committee Chair:{' '}
                                                    <span className="font-semibold text-[color:var(--text)]">
                                                        {comm.leadName || 'Unassigned'}
                                                    </span>
                                                </p>
                                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                                    <span>
                                                        {comm.membersCount} {comm.membersCount === 1 ? 'member' : 'members'} ·{' '}
                                                        {comm.activitiesCount} {comm.activitiesCount === 1 ? 'deliverable' : 'deliverables'}
                                                    </span>
                                                    {roleMeta && (
                                                        <span
                                                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold border shrink-0 ${roleMeta.pill}`}
                                                        >
                                                            <span className={`w-1.5 h-1.5 rounded-full ${roleMeta.dot}`} />
                                                            <span>{roleMeta.label}</span>
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="space-y-2 pt-1">
                                            <div className="flex items-center justify-between gap-2">
                                                <Badge variant={comm.generalStatus === 'Completed' ? 'accent' : 'soft'}>
                                                    {comm.generalStatus === 'To Do' ? 'Not Started' : comm.generalStatus || 'In Progress'}
                                                </Badge>
                                                <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                                                    <Lock className="w-3.5 h-3.5 shrink-0" />
                                                    Summary only
                                                </span>
                                            </div>
                                            <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                                                Restricted to assigned committee members
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </Card>
                        );

                        return canViewComm ? (
                            <Link
                                key={comm.id}
                                href={`/projects/${project.id}/committees/${comm.id}`}
                                className="group block rounded-[12px] h-full"
                            >
                                {cardInner}
                            </Link>
                        ) : (
                            <div key={comm.id} className="h-full">
                                {cardInner}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

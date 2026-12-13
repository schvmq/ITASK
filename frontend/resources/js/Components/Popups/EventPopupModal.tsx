import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { router } from '@inertiajs/react';
import {
    Calendar,
    CheckCircle2,
    ChevronRight,
    ExternalLink,
    FolderOpen,
    Lock,
    MessageSquare,
    Plus,
    Trash2,
    Users,
    AlertTriangle,
    Loader2,
} from 'lucide-react';
import { Modal } from '@/Components/Modal';
import { Button } from '@/Components/Button';
import { Badge } from '@/Components/Badge';
import { ProjectRoleBadge } from '@/Components/ProjectRoleBadge';
import { StatusProgressBar } from '@/Components/StatusProgressBar';
import {
    clearEventPopupCache,
    getCachedEventPopup,
    setCachedEventPopup,
} from '@/lib/popupCache';

export interface EventPopupTaskItem {
    id: string;
    title: string;
    description?: string;
    status: string;
    priority?: string;
    due_date?: string | null;
    due_date_raw?: string | null;
    requires_review?: boolean;
    activity_id: string;
    activity_title?: string;
    committee_id: string;
    committee_name?: string;
    project_id: string;
    project_title?: string;
    assigned_user?: { id: number; name: string; email?: string } | null;
    can?: {
        update?: boolean;
        updateStatus?: boolean;
        manageConfig?: boolean;
        editDetails?: boolean;
        assign?: boolean;
        assistAssignment?: boolean;
        delete?: boolean;
        manageChecklist?: boolean;
        uploadEvidence?: boolean;
        submit?: boolean;
        submitReview?: boolean;
        review?: boolean;
        resubmit?: boolean;
    };
}

interface CommitteeNode {
    id: string | number;
    name: string;
    description?: string | null;
    progress?: number;
    members_count?: number;
    can?: { view?: boolean; createTask?: boolean };
    activities?: Array<{
        id: string;
        title: string;
        status?: string;
        due_date?: string | null;
        tasks?: EventPopupTaskItem[];
    }>;
}

interface EventPopupData {
    id: string;
    title: string;
    so_number?: string | null;
    description?: string | null;
    status: string;
    start_date?: string | null;
    end_date?: string | null;
    role: string;
    progress?: {
        progress?: number;
        total_activities?: number;
        completed_activities?: number;
        total_tasks?: number;
        completed_tasks?: number;
    };
    committees: CommitteeNode[];
    personnel: Array<{
        id: number;
        user_id: number;
        committee_id: number | null;
        user_name: string;
        user_email: string;
        role: string;
    }>;
}

interface EventPopupModalProps {
    projectId: string | number | null;
    isOpen: boolean;
    onClose: () => void;
    onOpenTaskPopup?: (task: EventPopupTaskItem) => void;
    onMutated?: () => void;
}

function getInitials(name: string): string {
    return (name || 'U')
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('');
}

export const EventPopupModal: React.FC<EventPopupModalProps> = ({
    projectId,
    isOpen,
    onClose,
    onOpenTaskPopup,
    onMutated,
}) => {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [eventData, setEventData] = useState<EventPopupData | null>(null);
    const [timelineCommittees, setTimelineCommittees] = useState<CommitteeNode[]>([]);
    const [canManage, setCanManage] = useState<{ update?: boolean; archive?: boolean; createTask?: boolean }>({});

    // Inline Assign Task state
    const [newTaskTitle, setNewTaskTitle] = useState('');
    const [selectedActivityKey, setSelectedActivityKey] = useState(''); // "committeeId:activityId"
    const [newTaskAssigneeId, setNewTaskAssigneeId] = useState('');
    const [newTaskDueDate, setNewTaskDueDate] = useState('');
    const [isAssigning, setIsAssigning] = useState(false);
    const [assignError, setAssignError] = useState<string | null>(null);

    // Inline Delete Confirmation
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [showAllTeam, setShowAllTeam] = useState(false);

    const loadEvent = useCallback(async (forceRefresh = false) => {
        if (!projectId) return;
        setError(null);
        setConfirmDelete(false);
        setAssignError(null);

            const cached = !forceRefresh ? getCachedEventPopup(projectId) : null;
        if (cached) {
            setEventData(cached.project);
            setCanManage(cached.can || {});
            setTimelineCommittees(cached.timelineCommittees || []);
            const creatableIds = new Set(
                (cached.project?.committees || [])
                    .filter((c: CommitteeNode) => c.can?.createTask === true)
                    .map((c: CommitteeNode) => String(c.id))
            );
            for (const comm of cached.timelineCommittees || []) {
                if (creatableIds.has(String(comm.id)) && comm.activities && comm.activities.length > 0) {
                    setSelectedActivityKey(`${comm.id}:${comm.activities[0].id}`);
                    break;
                }
            }
            setLoading(false);
            return;
        }

        setLoading(true);
        try {
            const [projRes, timelineRes] = await Promise.all([
                axios.get(`/api/projects/${projectId}`),
                axios.get(`/api/projects/${projectId}/timeline`).catch(() => null),
            ]);

            const proj: EventPopupData | undefined = projRes.data?.project;
            if (!proj) {
                setError('Event data unavailable.');
                return;
            }
            const nextCan = projRes.data?.can || {};
            const tCommittees: CommitteeNode[] = timelineRes?.data?.data?.committees || [];

            setCachedEventPopup(projectId, {
                project: proj,
                can: nextCan,
                timelineCommittees: tCommittees,
            });

            setEventData(proj);
            setCanManage(nextCan);
            setTimelineCommittees(tCommittees);

            // Default activity selection strictly within committees where user is Committee Chair
            const creatableIds = new Set(
                (proj.committees || [])
                    .filter((c) => c.can?.createTask === true)
                    .map((c) => String(c.id))
            );
            for (const comm of tCommittees) {
                if (creatableIds.has(String(comm.id)) && comm.activities && comm.activities.length > 0) {
                    setSelectedActivityKey(`${comm.id}:${comm.activities[0].id}`);
                    break;
                }
            }
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Unable to load event details.');
        } finally {
            setLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        if (isOpen && projectId) {
            setShowAllTeam(false);
            loadEvent();
        } else if (!isOpen) {
            setEventData(null);
            setTimelineCommittees([]);
            setNewTaskTitle('');
            setAssignError(null);
            setConfirmDelete(false);
            setShowAllTeam(false);
        }
    }, [isOpen, projectId, loadEvent]);

    const creatableCommitteeIds = React.useMemo(() => {
        const ids = new Set<string>();
        (eventData?.committees || []).forEach((c) => {
            if (c.can?.createTask === true) {
                ids.add(String(c.id));
            }
        });
        return ids;
    }, [eventData?.committees]);

    // Assignable deliverables strictly scoped to committees where user is owning Committee Chair
    const deliverableOptions = React.useMemo(() => {
        const list: Array<{ key: string; committeeId: string; activityId: string; label: string }> = [];
        timelineCommittees.forEach((c) => {
            if (!creatableCommitteeIds.has(String(c.id))) return;
            (c.activities || []).forEach((a) => {
                list.push({
                    key: `${c.id}:${a.id}`,
                    committeeId: String(c.id),
                    activityId: String(a.id),
                    label: `${c.name} — ${a.title}`,
                });
            });
        });
        return list;
    }, [timelineCommittees, creatableCommitteeIds]);

    const selectedQuickCommitteeId = selectedActivityKey ? selectedActivityKey.split(':')[0] : '';

    // Filter assignee candidates to members/co-chairs within the target committee
    const uniqueTeam = React.useMemo(() => {
        if (!eventData?.personnel) return [];
        const seen = new Set<number>();
        return eventData.personnel.filter((p) => {
            if (
                selectedQuickCommitteeId &&
                String(p.committee_id) !== String(selectedQuickCommitteeId)
            ) {
                return false;
            }
            if (p.role === 'Chairperson' || p.role === 'Committee Chair') return false;
            if (seen.has(p.user_id)) return false;
            seen.add(p.user_id);
            return true;
        });
    }, [eventData?.personnel, selectedQuickCommitteeId]);

    const canQuickAssignTask = Boolean(canManage.createTask) && deliverableOptions.length > 0;

    const handleQuickAssignTask = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!eventData || !newTaskTitle.trim() || !selectedActivityKey || isAssigning) return;

        const [committeeId, activityId] = selectedActivityKey.split(':');
        if (!committeeId || !activityId) return;

        setIsAssigning(true);
        setAssignError(null);
        try {
            await axios.post(
                `/api/projects/${eventData.id}/committees/${committeeId}/activities/${activityId}/tasks`,
                {
                    title: newTaskTitle.trim(),
                    assigned_to: newTaskAssigneeId ? Number(newTaskAssigneeId) : null,
                    due_date: newTaskDueDate || null,
                    requires_review: true,
                }
            );
            setNewTaskTitle('');
            setNewTaskAssigneeId('');
            setNewTaskDueDate('');
            clearEventPopupCache(eventData.id);
            await loadEvent(true);
            onMutated?.();
        } catch (err: any) {
            const msg =
                err?.response?.data?.message ||
                (err?.response?.data?.errors ? Object.values(err.response.data.errors).flat().join(' ') : null) ||
                'Unable to assign task.';
            setAssignError(msg);
        } finally {
            setIsAssigning(false);
        }
    };

    const handleDeleteEvent = async () => {
        if (!eventData || isDeleting) return;
        setIsDeleting(true);
        try {
            await axios.delete(`/api/projects/${eventData.id}`);
            clearEventPopupCache(eventData.id);
            onClose();
            onMutated?.();
            router.reload();
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Failed to delete event.');
            setConfirmDelete(false);
        } finally {
            setIsDeleting(false);
        }
    };

    // Map committees combining summary permissions with timeline details
    const mergedCommittees = React.useMemo(() => {
        if (!eventData) return [];
        const byId = new Map<string, CommitteeNode>();
        timelineCommittees.forEach((tc) => byId.set(String(tc.id), tc));
        return eventData.committees.map((c) => {
            const canView = c.can?.view !== false;
            const rich = byId.get(String(c.id));
            return {
                ...c,
                canView,
                activities: canView ? rich?.activities || [] : [],
            };
        });
    }, [eventData, timelineCommittees]);

    const deliverablesTotal = eventData?.progress?.total_activities ?? 0;
    const deliverablesDone = eventData?.progress?.completed_activities ?? 0;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            maxWidth="popup"
            title={eventData ? eventData.title : 'Event Overview'}
            description={
                eventData
                    ? `${eventData.committees.length} committees · ${deliverablesDone}/${deliverablesTotal} deliverables completed`
                    : 'Loading workspace overview...'
            }
            footer={
                eventData ? (
                    <div className="w-full flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                leftIcon={<MessageSquare className="w-4 h-4" />}
                                onClick={() => {
                                    onClose();
                                    router.visit('/messages');
                                }}
                            >
                                Open event chat
                            </Button>

                            {Boolean(canManage.archive) && !confirmDelete && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="text-[color:var(--status-danger-text)] hover:bg-[color:var(--status-danger-bg)]"
                                    leftIcon={<Trash2 className="w-4 h-4" />}
                                    onClick={() => setConfirmDelete(true)}
                                >
                                    Delete event
                                </Button>
                            )}

                            {confirmDelete && (
                                <div className="inline-flex items-center gap-1.5 bg-[color:var(--status-danger-bg)] border border-[color:var(--status-danger-border)] px-2.5 py-1 rounded-[8px]">
                                    <span className="text-xs font-semibold text-[color:var(--status-danger-text)]">
                                        Confirm delete?
                                    </span>
                                    <button
                                        type="button"
                                        disabled={isDeleting}
                                        onClick={handleDeleteEvent}
                                        className="min-h-[36px] px-2.5 rounded-[6px] bg-[color:var(--status-danger)] text-white text-xs font-semibold cursor-pointer"
                                    >
                                        {isDeleting ? 'Deleting...' : 'Delete'}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={isDeleting}
                                        onClick={() => setConfirmDelete(false)}
                                        className="min-h-[36px] px-2 rounded-[6px] text-xs text-[color:var(--text)] hover:bg-[color:var(--card)] cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                rightIcon={<ExternalLink className="w-3.5 h-3.5" />}
                                onClick={() => {
                                    onClose();
                                    router.visit(`/projects/${eventData.id}`);
                                }}
                            >
                                Full Workspace
                            </Button>
                            <Button type="button" variant="primary" size="sm" onClick={onClose}>
                                Done
                            </Button>
                        </div>
                    </div>
                ) : undefined
            }
        >
            {loading ? (
                <div className="space-y-3 py-6" role="status" aria-live="polite">
                    <div className="flex items-center gap-2 text-[0.8125rem] font-medium text-[color:var(--muted)]">
                        <Loader2 className="w-4 h-4 animate-spin text-[color:var(--primary)] shrink-0" />
                        <span>Loading event details...</span>
                    </div>
                    <div className="h-5 w-1/2 skeleton-shimmer" />
                    <div className="h-20 w-full skeleton-shimmer" />
                    <div className="h-32 w-full skeleton-shimmer" />
                </div>
            ) : error ? (
                <div className="p-4 rounded-[8px] bg-[color:var(--status-danger-bg)] border border-[color:var(--status-danger-border)] text-[color:var(--status-danger-text)] text-[0.8125rem] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                </div>
            ) : eventData ? (
                <div className="space-y-5">
                    {/* Meta Strip */}
                    <div className="flex flex-wrap items-center gap-2">
                        <ProjectRoleBadge role={eventData.role} />
                        {eventData.so_number && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] text-[0.6875rem] font-mono font-medium bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)]">
                                {eventData.so_number}
                            </span>
                        )}
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[0.6875rem] font-mono bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--muted)]">
                            <Calendar className="w-3 h-3" />
                            <span>{eventData.end_date || 'No deadline'}</span>
                        </span>
                        <Badge variant={eventData.status === 'Completed' ? 'success' : 'neutral'} dot>
                            {eventData.status}
                        </Badge>
                    </div>

                    {eventData.description && (
                        <p className="text-[0.8125rem] text-[color:var(--muted)] leading-relaxed">
                            {eventData.description}
                        </p>
                    )}

                    {/* Event Deliverable Progress */}
                    <div className="p-3 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--surface)]">
                        <StatusProgressBar
                            progress={eventData.progress?.progress ?? 0}
                            status={eventData.status}
                            isCompleted={eventData.status === 'Completed'}
                            size="sm"
                            showLabel
                            showBadge
                            labelText={
                                deliverablesTotal > 0
                                    ? `${deliverablesDone} of ${deliverablesTotal} deliverables completed`
                                    : 'Overall event completion'
                            }
                            ariaLabel="Event deliverable progress"
                        />
                    </div>

                    {/* Assigned Team */}
                    <div className="space-y-2">
                        <h4 className="text-[0.6875rem] font-semibold uppercase tracking-wider text-[color:var(--muted)] flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5" />
                            <span>Assigned Team ({uniqueTeam.length})</span>
                        </h4>
                        {uniqueTeam.length === 0 ? (
                            <p className="text-xs text-[color:var(--muted)]">No visible members listed.</p>
                        ) : (
                            <div className="flex flex-wrap gap-1.5">
                                {(showAllTeam ? uniqueTeam : uniqueTeam.slice(0, 12)).map((member) => (
                                    <div
                                        key={member.user_id}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[color:var(--border)] bg-[color:var(--soft-surface)] text-xs"
                                    >
                                        <span className="w-5 h-5 rounded-full bg-[color:var(--ink)] text-white text-[0.625rem] font-bold flex items-center justify-center shrink-0">
                                            {getInitials(member.user_name)}
                                        </span>
                                        <span className="font-medium text-[color:var(--text)] truncate max-w-[140px]">
                                            {member.user_name}
                                        </span>
                                    </div>
                                ))}
                                {uniqueTeam.length > 12 && (
                                    <button
                                        type="button"
                                        onClick={() => setShowAllTeam((prev) => !prev)}
                                        className="inline-flex items-center px-2.5 py-1 rounded-full border border-[color:var(--border)] bg-[color:var(--card)] hover:border-[color:var(--primary)] hover:text-[color:var(--primary)] text-[0.6875rem] font-mono font-medium text-[color:var(--muted)] transition-colors cursor-pointer"
                                    >
                                        {showAllTeam ? 'Show less' : `+${uniqueTeam.length - 12} more`}
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Committees, Deliverables & Tasks */}
                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                            <h4 className="text-[0.6875rem] font-semibold uppercase tracking-wider text-[color:var(--muted)] flex items-center gap-1.5">
                                <FolderOpen className="w-3.5 h-3.5" />
                                <span>Committees & Tasks</span>
                            </h4>
                            <span className="text-[0.6875rem] font-mono text-[color:var(--muted)]">
                                {eventData.progress?.progress ?? 0}% complete
                            </span>
                        </div>

                        <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                            {mergedCommittees.map((comm) => (
                                <div
                                    key={comm.id}
                                    className="rounded-[10px] border border-[color:var(--border)] bg-[color:var(--card)] overflow-hidden"
                                >
                                    <div className="px-3.5 py-2.5 bg-[color:var(--soft-surface)] border-b border-[color:var(--border)] flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2 min-w-0">
                                            {!comm.canView && <Lock className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />}
                                            <span className="text-[0.8125rem] font-semibold text-[color:var(--text)] truncate">
                                                {comm.name}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <span className="text-[0.6875rem] font-mono text-[color:var(--muted)] tabular-nums">
                                                {comm.progress ?? 0}%
                                            </span>
                                            {comm.canView && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        onClose();
                                                        router.visit(`/projects/${eventData.id}/committees/${comm.id}`);
                                                    }}
                                                    className="min-h-[32px] px-2 rounded-[6px] text-[0.6875rem] font-semibold text-[color:var(--primary)] hover:bg-[color:var(--card)] inline-flex items-center gap-0.5 cursor-pointer"
                                                >
                                                    <span>Open</span>
                                                    <ChevronRight className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {!comm.canView ? (
                                        <p className="px-3.5 py-2.5 text-xs text-[color:var(--muted)]">
                                            Summary only · Restricted to assigned committee members.
                                        </p>
                                    ) : comm.activities.length === 0 ? (
                                        <p className="px-3.5 py-2.5 text-xs text-[color:var(--muted)]">
                                            No deliverables recorded in this committee yet.
                                        </p>
                                    ) : (
                                        <div className="divide-y divide-[color:var(--border)]">
                                            {comm.activities.map((act) => (
                                                <div key={act.id} className="px-3.5 py-2 space-y-1.5">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-xs font-semibold text-[color:var(--text)] truncate">
                                                            {act.title}
                                                        </span>
                                                        {act.status && act.status !== 'To Do' && (
                                                            <span className="text-[0.6875rem] font-mono text-[color:var(--muted)] shrink-0">
                                                                {act.status}
                                                            </span>
                                                        )}
                                                    </div>

                                                    {(act.tasks || []).length > 0 && (
                                                        <div className="space-y-1 pl-2 border-l-2 border-[color:var(--border)]">
                                                            {(act.tasks || []).map((t) => (
                                                                <button
                                                                    key={t.id}
                                                                    type="button"
                                                                    onClick={() => {
                                                                        if (onOpenTaskPopup) {
                                                                            onOpenTaskPopup({
                                                                                ...t,
                                                                                priority: t.priority,
                                                                                can: t.can,
                                                                                activity_id: String(act.id),
                                                                                activity_title: act.title,
                                                                                committee_id: String(comm.id),
                                                                                committee_name: comm.name,
                                                                                project_id: String(eventData.id),
                                                                                project_title: eventData.title,
                                                                            });
                                                                        } else {
                                                                            onClose();
                                                                            router.visit(
                                                                                `/projects/${eventData.id}/committees/${comm.id}/activities/${act.id}`
                                                                            );
                                                                        }
                                                                    }}
                                                                    className="w-full min-h-[40px] flex items-center justify-between gap-2 px-2 py-1 rounded-[6px] hover:bg-[color:var(--soft-surface)] text-left transition-colors cursor-pointer"
                                                                >
                                                                    <div className="flex items-center gap-2 min-w-0">
                                                                        <CheckCircle2
                                                                            className={`w-3.5 h-3.5 shrink-0 ${
                                                                                t.status === 'Completed'
                                                                                    ? 'text-[color:var(--status-success-text)]'
                                                                                    : 'text-[color:var(--muted)]'
                                                                            }`}
                                                                        />
                                                                        <span className="text-[0.78125rem] font-medium text-[color:var(--text)] truncate">
                                                                            {t.title}
                                                                        </span>
                                                                    </div>
                                                                    <div className="flex items-center gap-2 shrink-0">
                                                                        {t.assigned_user && (
                                                                            <span
                                                                                className="w-5 h-5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[0.5625rem] font-bold flex items-center justify-center text-[color:var(--text)]"
                                                                                title={t.assigned_user.name}
                                                                            >
                                                                                {getInitials(t.assigned_user.name)}
                                                                            </span>
                                                                        )}
                                                                        {t.status && t.status !== 'To Do' && (
                                                                            <span className="text-[0.65625rem] font-mono px-1.5 py-0.5 rounded bg-[color:var(--soft-surface)] text-[color:var(--muted)]">
                                                                                {t.status}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Inline Quick Assign Task (Owning Committee Chair only) */}
                    {canQuickAssignTask && (
                        <form
                            onSubmit={handleQuickAssignTask}
                            className="p-3.5 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] space-y-2.5"
                        >
                            <p className="text-[0.6875rem] font-semibold uppercase tracking-wider text-[color:var(--muted)] flex items-center gap-1.5">
                                <Plus className="w-3.5 h-3.5 text-[color:var(--primary)]" />
                                <span>Assign new task</span>
                            </p>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                    type="text"
                                    value={newTaskTitle}
                                    onChange={(e) => setNewTaskTitle(e.target.value)}
                                    placeholder="Task title..."
                                    required
                                    className="min-h-[44px] px-3 py-2 text-[0.8125rem] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)]"
                                />
                                <select
                                    value={selectedActivityKey}
                                    onChange={(e) => setSelectedActivityKey(e.target.value)}
                                    className="min-h-[44px] px-3 py-2 text-[0.8125rem] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] cursor-pointer"
                                    aria-label="Target deliverable"
                                >
                                    {deliverableOptions.map((opt) => (
                                        <option key={opt.key} value={opt.key}>
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <select
                                    value={newTaskAssigneeId}
                                    onChange={(e) => setNewTaskAssigneeId(e.target.value)}
                                    className="flex-1 min-w-[160px] min-h-[44px] px-3 py-2 text-[0.8125rem] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] cursor-pointer"
                                    aria-label="Assign member"
                                >
                                    <option value="">-- Assign to member --</option>
                                    {uniqueTeam.map((m) => (
                                        <option key={m.user_id} value={m.user_id}>
                                            {m.user_name}
                                        </option>
                                    ))}
                                </select>
                                <input
                                    type="date"
                                    value={newTaskDueDate}
                                    onChange={(e) => setNewTaskDueDate(e.target.value)}
                                    className="min-h-[44px] px-3 py-2 text-[0.8125rem] font-mono rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)]"
                                    aria-label="Due date"
                                />
                                <Button
                                    type="submit"
                                    variant="primary"
                                    size="sm"
                                    isLoading={isAssigning}
                                    disabled={isAssigning || !newTaskTitle.trim()}
                                >
                                    Assign
                                </Button>
                            </div>

                            {assignError && (
                                <p className="text-xs text-[color:var(--status-danger-text)] font-medium">
                                    {assignError}
                                </p>
                            )}
                        </form>
                    )}
                </div>
            ) : null}
        </Modal>
    );
};

import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { router } from '@inertiajs/react';
import { AnimatePresence, motion } from 'motion/react';
import { LoaderGooeyBlobs } from '@/Components/ui/loaders-gooey-blobs';
import {
    AlertTriangle,
    Calendar,
    Check,
    CheckCircle2,
    ChevronDown,
    Download,
    ExternalLink,
    FileText,
    Flag,
    GitBranch,
    Paperclip,
    Plus,
    RotateCcw,
    Send,
    Trash2,
    User as UserIcon,
} from 'lucide-react';
import { StatusProgressBar } from '@/Components/StatusProgressBar';
import { calculateTaskCompletionPercentage } from '@/lib/progress';
import { clearEventPopupCache, getCachedEventPopup } from '@/lib/popupCache';
import { ChecklistItem, MyTask, TaskEvidenceItem } from './types';

export function getPriorityMeta(priority?: string | null): {
    label: string;
    colorClass: string;
} {
    switch (priority) {
        case 'Urgent':
            return { label: 'Urgent', colorClass: 'text-[#B42318] dark:text-rose-400' };
        case 'High':
            return { label: 'High', colorClass: 'text-[#C94A0C] dark:text-amber-400' };
        case 'Low':
            return { label: 'Low', colorClass: 'text-[color:var(--muted)]' };
        default:
            return { label: 'Medium', colorClass: 'text-[#1D4ED8] dark:text-sky-400' };
    }
}

export function formatDueBadge(
    dueDate?: string | null,
    formatted?: string | null,
    isOverdue?: boolean
): { text: string; urgent: boolean } {
    if (!dueDate) {
        return { text: formatted || 'No date', urgent: false };
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(`${dueDate.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(due.getTime())) {
        return { text: formatted || dueDate, urgent: false };
    }
    const diff = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diff < -1) return { text: `${Math.abs(diff)} days ago`, urgent: true };
    if (diff === -1 || (isOverdue && diff <= 0)) return { text: diff === -1 ? 'Yesterday' : 'Today', urgent: true };
    if (diff === 0) return { text: 'Today', urgent: true };
    if (diff === 1) return { text: 'Tomorrow', urgent: false };
    return {
        text: due.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        urgent: false,
    };
}

interface TaskQuickActionsBarProps {
    task: MyTask;
    isDone: boolean;
    visible: boolean;
    busy?: boolean;
    onQuickComplete: () => void;
    onQuickSubtask: () => void;
    onQuickAttach: () => void;
    onOpenDeliverable: () => void;
}

/**
 * ClickUp-style floating hover action pills in the top-right of a card/row.
 */
export const TaskQuickActionsBar: React.FC<TaskQuickActionsBarProps> = ({
    task,
    isDone,
    visible,
    busy = false,
    onQuickComplete,
    onQuickSubtask,
    onQuickAttach,
    onOpenDeliverable,
}) => {
    const isUnderReview = task.status === 'Under Review';
    const canUpdate = task.can?.update === true;
    const canUpdateStatus = canUpdate && (task.can?.updateStatus ?? true);
    const canManageChecklist = Boolean(task.can?.manageChecklist);
    const canUploadEvidence = Boolean(task.can?.uploadEvidence);
    const canSubmit = Boolean(task.can?.submit ?? task.can?.submitReview);
    const canQuickAct =
        !isUnderReview &&
        ((!task.requires_review && canUpdateStatus) || (task.requires_review && !isDone && canSubmit));

    return (
        <div
            onClick={(e) => e.stopPropagation()}
            className={`inline-flex items-center gap-0.5 p-0.5 rounded-[8px] border border-[color:var(--border)] bg-[color:var(--surface)] shadow-sm transition-opacity duration-150 ${
                visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
            }`}
        >
            {canQuickAct && (
                <button
                    type="button"
                    disabled={busy}
                    onClick={onQuickComplete}
                    title={
                        isDone
                            ? 'Reopen task'
                            : task.requires_review
                                ? 'Submit for review'
                                : 'Mark as done'
                    }
                    aria-label={isDone ? `Reopen ${task.title}` : `Complete ${task.title}`}
                    className={`w-6 h-6 rounded-[6px] inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 ${
                        isDone
                            ? 'bg-[color:var(--status-success-bg)] text-[color:var(--status-success-text)]'
                            : 'text-[color:var(--muted)] hover:bg-[color:var(--status-success-bg)] hover:text-[color:var(--status-success-text)]'
                    }`}
                >
                    <Check className="w-3.5 h-3.5 stroke-[2.25]" />
                </button>
            )}

            {!isUnderReview && canManageChecklist && (
                <button
                    type="button"
                    disabled={busy}
                    onClick={onQuickSubtask}
                    title="Add subtask"
                    aria-label={`Add subtask to ${task.title}`}
                    className="w-6 h-6 rounded-[6px] inline-flex items-center justify-center text-[color:var(--muted)] hover:bg-[color:var(--soft-surface)] hover:text-[color:var(--text)] transition-colors cursor-pointer"
                >
                    <Plus className="w-3.5 h-3.5" />
                </button>
            )}

            {!isUnderReview && !(Boolean(task.requires_review) && isDone) && canUploadEvidence && (
                <button
                    type="button"
                    disabled={busy}
                    onClick={onQuickAttach}
                    title="Attach Evidence / MOV"
                    aria-label={`Attach MOV to ${task.title}`}
                    className="w-6 h-6 rounded-[6px] inline-flex items-center justify-center text-[color:var(--muted)] hover:bg-[color:var(--soft-surface)] hover:text-[color:var(--text)] transition-colors cursor-pointer"
                >
                    <Paperclip className="w-3.5 h-3.5" />
                </button>
            )}

            <button
                type="button"
                onClick={onOpenDeliverable}
                title="Open Deliverable Page"
                aria-label={`Open Deliverable Page for ${task.title}`}
                className="w-6 h-6 rounded-[6px] inline-flex items-center justify-center text-[color:var(--muted)] hover:bg-[color:var(--soft-surface)] hover:text-[color:var(--accent)] transition-colors cursor-pointer"
            >
                <ExternalLink className="w-3.5 h-3.5" />
            </button>
        </div>
    );
};

interface InlineTaskPanelProps {
    task: MyTask;
    onInteractionLockChange?: (locked: boolean) => void;
    onCollapse?: () => void;
    focusSubtaskNonce?: number;
    attachTriggerNonce?: number;
    quickCompleteNonce?: number;
    compact?: boolean;
}

/**
 * ClickUp-inspired inline task details workspace rendered inside expanded cards,
 * list rows, or calendar agenda selections without opening a blocking popup modal.
 */
export const InlineTaskPanel: React.FC<InlineTaskPanelProps> = ({
    task,
    onInteractionLockChange,
    onCollapse,
    focusSubtaskNonce = 0,
    attachTriggerNonce = 0,
    quickCompleteNonce = 0,
    compact = false,
}) => {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const subtaskInputRef = useRef<HTMLInputElement>(null);
    const prevFocusNonceRef = useRef(0);
    const prevAttachNonceRef = useRef(0);
    const prevQuickNonceRef = useRef(0);

    const [status, setStatus] = useState(task.status || 'To Do');
    const [priority, setPriority] = useState(task.priority || 'Medium');
    const [assigneeId, setAssigneeId] = useState<string>(task.assignee?.id ? String(task.assignee.id) : '');
    const [teamOptions, setTeamOptions] = useState<Array<{ id: number; name: string }>>([]);

    const canAssignPerm = Boolean(task.can?.assign ?? task.can?.assistAssignment ?? false);

    const [checklist, setChecklist] = useState<ChecklistItem[]>(task.checklist_items ?? []);
    const [evidences, setEvidences] = useState<TaskEvidenceItem[]>(task.evidences ?? []);
    const [newSubtask, setNewSubtask] = useState('');
    const [showSubtaskForm, setShowSubtaskForm] = useState(false);
    const [showReturnBox, setShowReturnBox] = useState(false);
    const [confirmReopen, setConfirmReopen] = useState(false);
    const [confirmWithdraw, setConfirmWithdraw] = useState(false);
    const [reviewFeedbackInput, setReviewFeedbackInput] = useState('');

    const [isSaving, setIsSaving] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [statusMsg, setStatusMsg] = useState<string | null>(null);

    const projectId = task.project.id;
    const committeeId = task.committee.id;
    const activityId = task.activity.id;
    const baseApiUrl = `/api/projects/${projectId}/committees/${committeeId}/activities/${activityId}/tasks/${task.id}`;
    const deliverableUrl =
        task.action_url || `/projects/${projectId}/committees/${committeeId}/activities/${activityId}`;

    // Sync local optimistic state when server props refresh
    useEffect(() => {
        setStatus(task.status || 'To Do');
        setPriority(task.priority || 'Medium');
        setAssigneeId(task.assignee?.id ? String(task.assignee.id) : '');
        setChecklist(task.checklist_items ?? []);
        setEvidences(task.evidences ?? []);
    }, [task]);

    // Load owning-committee assignee candidates ONLY when viewer has backend assign permission
    useEffect(() => {
        if (!canAssignPerm) {
            setTeamOptions([]);
            return;
        }
        let active = true;
        const applyProj = (proj: any) => {
            if (!active || !proj) return;
            const seen = new Set<number>();
            const list: Array<{ id: number; name: string }> = [];
            (proj.personnel || []).forEach((p: any) => {
                if (
                    p.user_id &&
                    String(p.committee_id) === String(committeeId) &&
                    p.role !== 'Chairperson' &&
                    p.role !== 'Committee Chair' &&
                    !seen.has(p.user_id)
                ) {
                    seen.add(p.user_id);
                    list.push({ id: p.user_id, name: p.user_name });
                }
            });
            setTeamOptions(list);
        };

        const cached = getCachedEventPopup(projectId);
        if (cached?.project) {
            applyProj(cached.project);
        } else {
            axios
                .get(`/api/projects/${projectId}`)
                .then((res) => applyProj(res.data?.project))
                .catch(() => {});
        }
        return () => {
            active = false;
        };
    }, [projectId, committeeId, canAssignPerm]);

    useEffect(() => {
        onInteractionLockChange?.(isUploading || showReturnBox || confirmReopen || showSubtaskForm);
    }, [isUploading, showReturnBox, confirmReopen, showSubtaskForm, onInteractionLockChange]);

    // Respond to hover quick-action "+" button
    useEffect(() => {
        if (focusSubtaskNonce !== prevFocusNonceRef.current) {
            prevFocusNonceRef.current = focusSubtaskNonce;
            setShowSubtaskForm(true);
            setTimeout(() => subtaskInputRef.current?.focus(), 40);
        }
    }, [focusSubtaskNonce]);

    // Respond to hover quick-action "Attach MOV" button
    useEffect(() => {
        if (attachTriggerNonce !== prevAttachNonceRef.current) {
            prevAttachNonceRef.current = attachTriggerNonce;
            setTimeout(() => fileInputRef.current?.click(), 20);
        }
    }, [attachTriggerNonce]);

    const reloadMyTasks = () => {
        clearEventPopupCache(projectId);
        router.reload({ only: ['tasks', 'stats'] });
    };

    const handlePatchTask = async (patch: Record<string, any>, note: string) => {
        if (isSaving) return;
        setIsSaving(true);
        setErrorMsg(null);
        setStatusMsg(null);
        try {
            await axios.patch(baseApiUrl, patch);
            if (patch.status) setStatus(patch.status);
            if (patch.priority) setPriority(patch.priority);
            if ('assigned_to' in patch) setAssigneeId(patch.assigned_to ? String(patch.assigned_to) : '');
            setConfirmReopen(false);
            setStatusMsg(note);
            reloadMyTasks();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Permission denied or invalid update.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleSubmitForReview = async () => {
        if (isSaving) return;
        const hasIncompleteChecklist = checklist.some((item) => !item.is_completed);
        const missingEvidence = Boolean(task.requires_review) && evidences.length === 0;

        if (Boolean(task.requires_review) && hasIncompleteChecklist && missingEvidence) {
            setErrorMsg('Complete all subtasks and attach at least 1 Evidence / MOV file below before submitting for review.');
            return;
        }
        if (hasIncompleteChecklist) {
            setErrorMsg('Complete all subtasks before submitting for review.');
            return;
        }
        if (missingEvidence) {
            setErrorMsg('Attach at least 1 Evidence / MOV file below before submitting for review.');
            return;
        }
        setIsSaving(true);
        setErrorMsg(null);
        setStatusMsg(null);
        try {
            await axios.post(`${baseApiUrl}/submit`, {});
            setStatus('Under Review');
            setStatusMsg('Submitted for Committee Chair review.');
            reloadMyTasks();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Unable to submit for review.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleWithdrawReview = async () => {
        if (isSaving) return;
        setIsSaving(true);
        setErrorMsg(null);
        setStatusMsg(null);
        try {
            await axios.post(`${baseApiUrl}/withdraw-review`, {});
            setStatus('In Progress');
            setConfirmWithdraw(false);
            setStatusMsg('Review submission canceled. Moved back to In Progress.');
            reloadMyTasks();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Unable to cancel review submission.');
        } finally {
            setIsSaving(false);
        }
    };

    // Respond to hover quick-action "✓" button
    useEffect(() => {
        if (quickCompleteNonce !== prevQuickNonceRef.current) {
            prevQuickNonceRef.current = quickCompleteNonce;
            const currentlyDone = status === 'Completed';
            if (currentlyDone) {
                setConfirmReopen(true);
            } else if (task.requires_review) {
                handleSubmitForReview();
            } else {
                handlePatchTask({ status: 'Completed' }, 'Task marked done.');
            }
        }
    }, [quickCompleteNonce]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleApprove = async () => {
        if (isSaving) return;
        setIsSaving(true);
        setErrorMsg(null);
        try {
            await axios.post(`${baseApiUrl}/approve`, {});
            setStatus('Completed');
            setStatusMsg('Approved & Completed.');
            reloadMyTasks();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Only the Committee Chair may approve.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleReturnTask = async () => {
        if (isSaving || !reviewFeedbackInput.trim()) return;
        setIsSaving(true);
        setErrorMsg(null);
        try {
            await axios.post(`${baseApiUrl}/return`, { review_feedback: reviewFeedbackInput.trim() });
            setStatus('Returned');
            setShowReturnBox(false);
            setReviewFeedbackInput('');
            setStatusMsg('Returned with feedback.');
            reloadMyTasks();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Unable to return task.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleResubmit = async () => {
        if (isSaving) return;
        setIsSaving(true);
        setErrorMsg(null);
        try {
            await axios.post(`${baseApiUrl}/resubmit`, {});
            setStatus('In Progress');
            setStatusMsg('Resubmitted to In Progress.');
            reloadMyTasks();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Unable to resubmit task.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleToggleChecklist = async (item: ChecklistItem) => {
        const nextVal = !item.is_completed;
        setChecklist((prev) => prev.map((c) => (c.id === item.id ? { ...c, is_completed: nextVal } : c)));
        try {
            const res = await axios.patch(`${baseApiUrl}/checklist/${item.id}`, { is_completed: nextVal });
            if (res.data?.task_status && res.data.task_status !== status) {
                setStatus(res.data.task_status);
            }
            reloadMyTasks();
        } catch (err: any) {
            setChecklist((prev) =>
                prev.map((c) => (c.id === item.id ? { ...c, is_completed: item.is_completed } : c))
            );
            setErrorMsg(err?.response?.data?.message || 'Unable to update subtask.');
        }
    };

    const handleAddChecklist = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newSubtask.trim() || isSaving) return;
        setIsSaving(true);
        setErrorMsg(null);
        try {
            const res = await axios.post(`${baseApiUrl}/checklist`, { content: newSubtask.trim() });
            if (res.data?.item) {
                setChecklist((prev) => [
                    ...prev,
                    {
                        id: String(res.data.item.id),
                        content: res.data.item.content,
                        is_completed: Boolean(res.data.item.is_completed),
                        order: Number(res.data.item.order ?? prev.length),
                    },
                ]);
            }
            if (res.data?.task_status && res.data.task_status !== status) {
                setStatus(res.data.task_status);
            }
            setNewSubtask('');
            reloadMyTasks();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Unable to add subtask.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleDeleteChecklist = async (item: ChecklistItem) => {
        const prev = checklist;
        setChecklist((curr) => curr.filter((c) => c.id !== item.id));
        try {
            await axios.delete(`${baseApiUrl}/checklist/${item.id}`);
            reloadMyTasks();
        } catch (err: any) {
            setChecklist(prev);
            setErrorMsg(err?.response?.data?.message || 'Unable to remove subtask.');
        }
    };

    const handleUploadEvidence = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsUploading(true);
        setErrorMsg(null);
        setStatusMsg(null);
        try {
            const formData = new FormData();
            formData.append('file', file);
            const res = await axios.post(`${baseApiUrl}/evidence`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            if (res.data?.evidence) {
                const ev = res.data.evidence;
                setEvidences((prev) => [
                    ...prev,
                    {
                        id: String(ev.id),
                        original_name: ev.original_name,
                        file_size_formatted: ev.file_size_formatted || '',
                        remarks: ev.remarks,
                        download_url: `/projects/${projectId}/committees/${committeeId}/activities/${activityId}/tasks/${task.id}/evidence/${ev.id}/download`,
                        can: { delete: true },
                    },
                ]);
            }
            setStatusMsg(`Attached ${file.name}`);
            reloadMyTasks();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Failed to upload MOV file.');
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleDeleteEvidence = async (ev: TaskEvidenceItem) => {
        const prev = evidences;
        setEvidences((curr) => curr.filter((e) => e.id !== ev.id));
        try {
            await axios.delete(`${baseApiUrl}/evidence/${ev.id}`);
            reloadMyTasks();
        } catch (err: any) {
            setEvidences(prev);
            setErrorMsg(err?.response?.data?.message || 'Unable to delete evidence file.');
        }
    };

    const isCompleted = status === 'Completed';
    const isUnderReview = status === 'Under Review';
    const isReturned = status === 'Returned';
    const canManageConfig = Boolean(task.can?.manageConfig ?? task.can?.editDetails ?? false) && !isUnderReview;
    const canAssign = canAssignPerm && !isUnderReview;
    const canEditStatus = Boolean(task.can?.update === true && (task.can?.updateStatus ?? true) && !isUnderReview && !isCompleted);
    const canManageChecklist =
        Boolean(task.can?.manageChecklist ?? false) &&
        !isUnderReview &&
        !(Boolean(task.requires_review) && isCompleted);
    const canUploadEvidence =
        Boolean(task.can?.uploadEvidence ?? false) &&
        !isUnderReview &&
        !(Boolean(task.requires_review) && isCompleted);
    const canSubmit =
        Boolean(task.requires_review) &&
        Boolean(task.can?.submit ?? task.can?.submitReview ?? false) &&
        !isUnderReview &&
        !isCompleted &&
        !isReturned;
    const canWithdrawReview =
        Boolean(task.requires_review) &&
        isUnderReview &&
        Boolean(task.can?.withdrawReview ?? task.can?.submit ?? task.can?.submitReview ?? false);
    const canResubmit = Boolean(task.can?.resubmit ?? false) && isReturned;
    const canReview = Boolean(task.can?.review ?? false) && isUnderReview;
    const dueInfo = formatDueBadge(task.due_date, task.due_date_formatted, task.is_overdue);
    const priorityInfo = getPriorityMeta(priority);
    const completedSubCount = checklist.filter((c) => c.is_completed).length;

    return (
        <div
            onClick={(e) => e.stopPropagation()}
            className={`${compact ? 'space-y-2.5 pt-2' : 'space-y-2.5 pt-3 border-t border-[color:var(--border)]/70'}`}
        >
            {/* ClickUp-style Inline Metadata Pills (full view only; Board cards keep clean top-row hierarchy) */}
            {!compact && (
                <div className="flex flex-wrap items-center gap-1.5">
                    {/* Assignee Pill */}
                    {canAssign && teamOptions.length > 0 ? (
                        <label className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border border-[color:var(--border)] bg-[color:var(--soft-surface)]/70 text-[0.71875rem] text-[color:var(--text)] hover:border-[color:var(--border-strong)] cursor-pointer">
                            <UserIcon className="w-3 h-3 text-[color:var(--muted)] shrink-0" />
                            <select
                                value={assigneeId}
                                disabled={isSaving}
                                onChange={(e) =>
                                    handlePatchTask(
                                        { assigned_to: e.target.value ? Number(e.target.value) : null },
                                        'Assignee updated.'
                                    )
                                }
                                aria-label="Task assignee"
                                className="bg-transparent text-[0.71875rem] font-medium focus:outline-none cursor-pointer max-w-[130px] truncate"
                            >
                                <option value="">Unassigned</option>
                                {teamOptions.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                    ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border border-[color:var(--border)] bg-[color:var(--soft-surface)]/70 text-[0.71875rem] text-[color:var(--text)]">
                            <UserIcon className="w-3 h-3 text-[color:var(--muted)] shrink-0" />
                            <span className="truncate max-w-[140px]">
                                {task.assignee?.name || 'Unassigned'}
                            </span>
                        </span>
                    )}

                    {/* Due Date Pill */}
                    <span
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border text-[0.71875rem] font-mono ${
                            dueInfo.urgent && !isCompleted
                                ? 'border-[color:var(--status-danger-border)] bg-[color:var(--status-danger-bg)] text-[color:var(--status-danger-text)]'
                                : 'border-[color:var(--border)] bg-[color:var(--soft-surface)]/70 text-[color:var(--muted)]'
                        }`}
                    >
                        <Calendar className="w-3 h-3 shrink-0" />
                        <span>{dueInfo.text}</span>
                    </span>

                    {/* Priority Flag Pill (interactive ONLY for owning Committee Chair via manageConfig) */}
                    {canManageConfig ? (
                        <label className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border border-[color:var(--border)] bg-[color:var(--soft-surface)]/70 text-[0.71875rem] hover:border-[color:var(--border-strong)] cursor-pointer">
                            <Flag className={`w-3 h-3 shrink-0 ${priorityInfo.colorClass}`} />
                            <select
                                value={priority}
                                disabled={isSaving}
                                onChange={(e) => handlePatchTask({ priority: e.target.value }, `Priority: ${e.target.value}`)}
                                aria-label="Task priority"
                                className="bg-transparent text-[0.71875rem] font-medium text-[color:var(--text)] focus:outline-none cursor-pointer"
                            >
                                <option value="Urgent">Urgent</option>
                                <option value="High">High</option>
                                <option value="Medium">Medium</option>
                                <option value="Low">Low</option>
                            </select>
                        </label>
                    ) : (
                        <span
                            data-testid="readonly-priority-pill"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border border-[color:var(--border)] bg-[color:var(--soft-surface)]/70 text-[0.71875rem] font-medium text-[color:var(--text)]"
                        >
                            <Flag className={`w-3 h-3 shrink-0 ${priorityInfo.colorClass}`} />
                            <span>{priorityInfo.label}</span>
                        </span>
                    )}

                    {/* Status Pill (interactive ONLY when can.update & can.updateStatus) */}
                    {canEditStatus ? (
                        <select
                            value={status}
                            disabled={isSaving}
                            onChange={(e) => handlePatchTask({ status: e.target.value }, `Status: ${e.target.value}`)}
                            aria-label="Task status"
                            className="px-2 py-1 rounded-[6px] border border-[color:var(--border)] bg-[color:var(--soft-surface)]/70 text-[0.71875rem] font-medium text-[color:var(--text)] focus:outline-none cursor-pointer disabled:opacity-60"
                        >
                            <option value="To Do">To Do</option>
                            <option value="In Progress">In Progress</option>
                            {isUnderReview && <option value="Under Review">Under Review</option>}
                            {isReturned && <option value="Returned">Returned</option>}
                            {!task.requires_review && <option value="Completed">Completed</option>}
                            {isCompleted && <option value="Completed">Completed</option>}
                        </select>
                    ) : (
                        <span
                            data-testid="readonly-status-badge"
                            className="px-2 py-1 rounded-[6px] border border-[color:var(--border)] bg-[color:var(--soft-surface)]/70 text-[0.71875rem] font-medium text-[color:var(--text)]"
                        >
                            {status}
                        </span>
                    )}

                    {task.requires_review && (
                        <span className="px-2 py-0.5 rounded-[5px] text-[0.65625rem] font-mono bg-[color:var(--status-info-bg)] text-[color:var(--status-info-text)] border border-[color:var(--status-info-border)]">
                            MOV Review
                        </span>
                    )}
                </div>
            )}

            {/* Inline Status / Error Feedback */}
            {errorMsg && (
                <div className="px-2.5 py-1.5 rounded-[7px] bg-[color:var(--status-danger-bg)] border border-[color:var(--status-danger-border)] text-[color:var(--status-danger-text)] text-[0.71875rem] flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{errorMsg}</span>
                </div>
            )}
            {statusMsg && !errorMsg && (
                <div className="px-2.5 py-1 rounded-[7px] bg-[color:var(--status-success-bg)] border border-[color:var(--status-success-border)] text-[color:var(--status-success-text)] text-[0.71875rem] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{statusMsg}</span>
                </div>
            )}

            {/* Description + Progress (List/Calendar full drawer only; Board card keeps clean ClickUp hierarchy) */}
            {!compact && task.description && (
                <p className="text-xs text-[color:var(--muted)] leading-relaxed line-clamp-3">
                    {task.description}
                </p>
            )}

            {!compact && (
                <StatusProgressBar
                    progress={calculateTaskCompletionPercentage({
                        status,
                        checklistCompleted: completedSubCount,
                        checklistTotal: checklist.length,
                    })}
                    status={status}
                    isCompleted={isCompleted}
                    size="xs"
                    showLabel
                    showBadge
                    labelText={
                        checklist.length > 0
                            ? `${completedSubCount}/${checklist.length} subtasks`
                            : status
                    }
                    ariaLabel={`${task.title} completion`}
                />
            )}

            {/* ClickUp Nested Subtasks Container */}
            <div className="rounded-[8px] border border-[color:var(--border)] bg-[color:var(--soft-surface)]/45 p-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2 px-0.5">
                    {compact && onCollapse ? (
                        <button
                            type="button"
                            onClick={onCollapse}
                            className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold text-[color:var(--muted)] hover:text-[color:var(--text)] uppercase tracking-wide whitespace-nowrap cursor-pointer"
                        >
                            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                            <GitBranch className="w-3 h-3 shrink-0" />
                            <span>Subtasks ({completedSubCount}/{checklist.length})</span>
                        </button>
                    ) : (
                        <span className="text-[0.6875rem] font-semibold text-[color:var(--muted)] uppercase tracking-wide whitespace-nowrap">
                            Subtasks ({completedSubCount}/{checklist.length})
                        </span>
                    )}
                    {canManageChecklist && !showSubtaskForm && (
                        <button
                            type="button"
                            onClick={() => {
                                setShowSubtaskForm(true);
                                setTimeout(() => subtaskInputRef.current?.focus(), 30);
                            }}
                            className="text-[0.6875rem] font-medium text-[color:var(--accent)] hover:underline inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap shrink-0"
                        >
                            <Plus className="w-3 h-3 shrink-0" />
                            <span>{compact ? 'Add' : 'Add subtask'}</span>
                        </button>
                    )}
                </div>

                {checklist.length > 0 && (
                    <div className="space-y-1">
                        {checklist.map((item) => (
                            <div
                                key={item.id}
                                className="group/sub flex items-center gap-2 px-1.5 py-1 rounded-[6px] hover:bg-[color:var(--surface)] transition-colors"
                            >
                                {canManageChecklist ? (
                                    <button
                                        type="button"
                                        onClick={() => handleToggleChecklist(item)}
                                        className="flex items-center gap-2 flex-1 min-w-0 text-left cursor-pointer"
                                    >
                                        <span
                                            className={`w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 ${
                                                item.is_completed
                                                    ? 'bg-[color:var(--primary)] border-[color:var(--primary)] text-white'
                                                    : 'border-[color:var(--border-strong)] bg-[color:var(--surface)]'
                                            }`}
                                        >
                                            {item.is_completed && <Check className="w-3 h-3 stroke-[2.5]" />}
                                        </span>
                                        <span
                                            className={`text-xs truncate ${
                                                item.is_completed
                                                    ? 'line-through text-[color:var(--muted)]'
                                                    : 'text-[color:var(--text)]'
                                            }`}
                                        >
                                            {item.content}
                                        </span>
                                    </button>
                                ) : (
                                    <div className="flex items-center gap-2 flex-1 min-w-0">
                                        <span
                                            className={`w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 ${
                                                item.is_completed
                                                    ? 'bg-[color:var(--primary)]/80 border-[color:var(--primary)]/80 text-white'
                                                    : 'border-[color:var(--border)] bg-[color:var(--surface)]'
                                            }`}
                                        >
                                            {item.is_completed && <Check className="w-3 h-3 stroke-[2.5]" />}
                                        </span>
                                        <span
                                            className={`text-xs truncate ${
                                                item.is_completed
                                                    ? 'line-through text-[color:var(--muted)]'
                                                    : 'text-[color:var(--text)]'
                                            }`}
                                        >
                                            {item.content}
                                        </span>
                                    </div>
                                )}
                                {canManageChecklist && (
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteChecklist(item)}
                                        aria-label={`Delete subtask ${item.content}`}
                                        className="opacity-0 group-hover/sub:opacity-100 p-0.5 text-[color:var(--muted)] hover:text-[color:var(--status-danger-text)] transition-opacity cursor-pointer"
                                    >
                                        <Trash2 className="w-3 h-3" />
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                )}

                {canManageChecklist && showSubtaskForm && (
                    <form onSubmit={handleAddChecklist} className="flex items-center gap-1.5 pt-0.5">
                        <input
                            ref={subtaskInputRef}
                            type="text"
                            value={newSubtask}
                            onChange={(e) => setNewSubtask(e.target.value)}
                            placeholder="Subtask name..."
                            className="flex-1 min-w-0 h-8 px-2.5 text-xs rounded-[6px] border border-[color:var(--border)] bg-[color:var(--surface)] text-[color:var(--text)] placeholder:text-[color:var(--muted)] focus-visible:outline-2 focus-visible:outline-[color:var(--accent)]"
                        />
                        <button
                            type="submit"
                            disabled={!newSubtask.trim() || isSaving}
                            className="h-8 px-2.5 rounded-[6px] bg-[color:var(--accent)] text-white text-[0.71875rem] font-semibold hover:bg-[color:var(--accent-hover)] disabled:opacity-50 cursor-pointer shrink-0"
                        >
                            Add
                        </button>
                    </form>
                )}
            </div>

            {/* Inline Evidence / MOV Section */}
            <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                    <span className="text-[0.6875rem] font-semibold text-[color:var(--muted)] uppercase tracking-wide whitespace-nowrap">
                        {compact ? `MOV (${evidences.length})` : `Evidence / MOV (${evidences.length})`}
                    </span>
                    {canUploadEvidence && (
                        <>
                            <input
                                ref={fileInputRef}
                                type="file"
                                className="hidden"
                                onChange={handleUploadEvidence}
                            />
                            <button
                                type="button"
                                disabled={isUploading}
                                onClick={() => fileInputRef.current?.click()}
                                className="glass-subtle !rounded-full px-3 py-1 hover:border-[color:var(--accent)] text-[0.6875rem] font-medium text-[color:var(--text)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 min-h-[28px]"
                            >
                                <AnimatePresence mode="wait" initial={false}>
                                    {isUploading ? (
                                        <motion.span
                                            key="mov-uploading"
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                            exit={{ opacity: 0 }}
                                            transition={{ duration: 0.2, ease: 'easeOut' }}
                                            className="inline-flex items-center gap-1.5"
                                        >
                                            <LoaderGooeyBlobs size={6} color="#C94A0C" />
                                            <span className="sr-only">Uploading</span>
                                        </motion.span>
                                    ) : (
                                        <motion.span
                                            key="mov-attach"
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                            exit={{ opacity: 0 }}
                                            transition={{ duration: 0.2, ease: 'easeOut' }}
                                            className="inline-flex items-center gap-1"
                                        >
                                            <Paperclip className="w-3 h-3 shrink-0" />
                                            <span>Attach MOV</span>
                                        </motion.span>
                                    )}
                                </AnimatePresence>
                            </button>
                        </>
                    )}
                </div>

                {evidences.length > 0 && (
                    <div className="space-y-1">
                        {evidences.map((ev) => (
                            <div
                                key={ev.id}
                                className="flex items-center justify-between gap-2 px-2 py-1 rounded-[6px] border border-[color:var(--border)] bg-[color:var(--soft-surface)]/55 text-[0.71875rem]"
                            >
                                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                                    <FileText className="w-3.5 h-3.5 text-[color:var(--primary)] shrink-0" />
                                    <span className="truncate">{ev.original_name}</span>
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                    <a
                                        href={
                                            ev.download_url ||
                                            `/projects/${projectId}/committees/${committeeId}/activities/${activityId}/tasks/${task.id}/evidence/${ev.id}/download`
                                        }
                                        className="text-[0.6875rem] font-semibold text-[color:var(--primary)] hover:underline inline-flex items-center gap-0.5"
                                    >
                                        <Download className="w-3 h-3" />
                                    </a>
                                    {ev.can?.delete && !isUnderReview && !isCompleted && (
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteEvidence(ev)}
                                            aria-label={`Remove ${ev.original_name}`}
                                            className="text-[color:var(--muted)] hover:text-[color:var(--status-danger-text)] cursor-pointer"
                                        >
                                            <Trash2 className="w-3 h-3" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Inline Review Return Box */}
            {showReturnBox && (
                <div className="p-2 rounded-[8px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] space-y-1.5">
                    <textarea
                        rows={2}
                        value={reviewFeedbackInput}
                        onChange={(e) => setReviewFeedbackInput(e.target.value)}
                        placeholder="Revision feedback..."
                        className="w-full px-2.5 py-1.5 text-xs rounded-[6px] border border-[color:var(--border)] bg-[color:var(--surface)] text-[color:var(--text)]"
                    />
                    <div className="flex justify-end gap-1.5">
                        <button
                            type="button"
                            onClick={() => setShowReturnBox(false)}
                            className="px-2 py-1 text-[0.6875rem] text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={!reviewFeedbackInput.trim() || isSaving}
                            onClick={handleReturnTask}
                            className="px-2.5 py-1 rounded-[6px] bg-[#B42318] text-white text-[0.6875rem] font-semibold disabled:opacity-50 cursor-pointer"
                        >
                            Confirm Return
                        </button>
                    </div>
                </div>
            )}

            {/* Inline Reopen Confirmation */}
            {confirmReopen && (
                <div className="p-2 rounded-[8px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] flex items-center justify-between gap-2 text-[0.71875rem]">
                    <span className="text-[color:var(--text)] font-medium">Reopen to In Progress?</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                        <button
                            type="button"
                            onClick={() => setConfirmReopen(false)}
                            className="px-2 py-0.5 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handlePatchTask({ status: 'In Progress' }, 'Task reopened.')}
                            className="px-2 py-0.5 rounded-[5px] bg-[color:var(--accent)] text-white font-semibold cursor-pointer"
                        >
                            Reopen
                        </button>
                    </div>
                </div>
            )}

            {/* Inline Withdraw Review Confirmation */}
            {confirmWithdraw && (
                <div className="p-2 rounded-[8px] border border-amber-300/70 dark:border-amber-800/50 bg-amber-50/70 dark:bg-amber-950/20 flex items-center justify-between gap-2 text-[0.71875rem]">
                    <span className="text-[color:var(--text)] font-medium">Cancel review submission &amp; edit?</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                        <button
                            type="button"
                            onClick={() => setConfirmWithdraw(false)}
                            className="px-2 py-0.5 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                        >
                            Keep
                        </button>
                        <button
                            type="button"
                            disabled={isSaving}
                            onClick={handleWithdrawReview}
                            className="px-2 py-0.5 rounded-[5px] bg-[color:var(--accent)] text-white font-semibold cursor-pointer"
                        >
                            Confirm Cancel
                        </button>
                    </div>
                </div>
            )}

            {/* Footer Action Strip (in compact Board View, omit Deliverable & Mark done because they are in the floating overlay bar) */}
            {(!compact || canResubmit || canReview || canWithdrawReview) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[color:var(--border)]/60">
                    {!compact && (
                        <a
                            href={deliverableUrl}
                            onClick={(e) => {
                                e.preventDefault();
                                router.visit(deliverableUrl);
                            }}
                            className="inline-flex items-center gap-1 text-[0.71875rem] font-medium text-[color:var(--muted)] hover:text-[color:var(--accent)] whitespace-nowrap"
                        >
                            <span>Deliverable Page</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                    )}

                    <div className="flex items-center gap-1.5 flex-wrap ml-auto">
                        {!compact && canEditStatus && !task.requires_review && !isCompleted && (
                            <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => handlePatchTask({ status: 'Completed' }, 'Task marked done.')}
                                className="px-2 py-1 rounded-[6px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] hover:border-[color:var(--accent)] text-[0.6875rem] font-semibold text-[color:var(--text)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                                <Check className="w-3 h-3 shrink-0" />
                                <span>Mark as done</span>
                            </button>
                        )}

                        {!compact &&
                            Boolean(task.can?.updateStatus) &&
                            !task.requires_review &&
                            isCompleted &&
                            !confirmReopen && (
                                <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => setConfirmReopen(true)}
                                    className="px-2 py-1 rounded-[6px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] hover:border-[color:var(--accent)] text-[0.6875rem] font-semibold text-[color:var(--text)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                    <RotateCcw className="w-3 h-3 shrink-0" />
                                    <span>Reopen</span>
                                </button>
                            )}

                        {!compact && canSubmit && (
                            <button
                                type="button"
                                disabled={isSaving}
                                onClick={handleSubmitForReview}
                                className="px-2 py-1 rounded-[6px] bg-[color:var(--accent)] hover:bg-[color:var(--accent-hover)] text-white text-[0.6875rem] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                                <Send className="w-3 h-3 shrink-0" />
                                <span>Submit for review</span>
                            </button>
                        )}

                        {canWithdrawReview && !confirmWithdraw && (
                            <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => setConfirmWithdraw(true)}
                                className="px-2 py-1 rounded-[6px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] hover:border-[color:var(--accent)] text-[0.6875rem] font-semibold text-[color:var(--text)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                                <RotateCcw className="w-3 h-3 shrink-0" />
                                <span>Cancel submission</span>
                            </button>
                        )}

                        {canResubmit && (
                            <button
                                type="button"
                                disabled={isSaving}
                                onClick={handleResubmit}
                                className="px-2 py-1 rounded-[6px] bg-[color:var(--accent)] hover:bg-[color:var(--accent-hover)] text-white text-[0.6875rem] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                                <RotateCcw className="w-3 h-3 shrink-0" />
                                <span>Resubmit</span>
                            </button>
                        )}

                        {canReview && (
                            <>
                                <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => setShowReturnBox((p) => !p)}
                                    className="px-2 py-1 rounded-[6px] border border-[color:var(--border)] bg-[color:var(--surface)] text-[0.6875rem] font-semibold text-[color:var(--text)] cursor-pointer whitespace-nowrap"
                                >
                                    Return
                                </button>
                                <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={handleApprove}
                                    className="px-2 py-1 rounded-[6px] bg-[#126B46] text-white text-[0.6875rem] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                                    <span>Approve</span>
                                </button>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

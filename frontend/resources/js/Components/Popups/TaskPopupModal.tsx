import React, { useEffect, useState, useCallback, useRef } from 'react';
import axios from 'axios';
import { router } from '@inertiajs/react';
import {
    AlertTriangle,
    Calendar,
    Check,
    CheckCircle2,
    Download,
    ExternalLink,
    FileText,
    Paperclip,
    Plus,
    RotateCcw,
    Send,
} from 'lucide-react';
import { Modal } from '@/Components/Modal';
import { Button } from '@/Components/Button';
import { Badge } from '@/Components/Badge';
import { StatusProgressBar } from '@/Components/StatusProgressBar';
import { calculateTaskCompletionPercentage } from '@/lib/progress';
import { clearEventPopupCache, getCachedEventPopup } from '@/lib/popupCache';

export interface TaskPopupChecklistItem {
    id: string | number;
    content: string;
    is_completed: boolean;
}

export interface TaskPopupEvidenceItem {
    id: string | number;
    original_name: string;
    file_size?: number;
    remarks?: string | null;
}

export interface TaskPopupInput {
    id: string | number;
    title: string;
    description?: string | null;
    status: string;
    priority?: string | null;
    due_date?: string | null;
    due_date_raw?: string | null;
    due_date_formatted?: string | null;
    requires_review?: boolean;
    review_feedback?: string | null;
    project_id?: string | number;
    project_title?: string;
    project?: { id: string | number; title: string };
    committee_id?: string | number;
    committee_name?: string;
    committee?: { id: string | number; name: string };
    activity_id?: string | number;
    activity_title?: string;
    activity?: { id: string | number; title: string };
    assignee?: { id: number; name: string; email?: string } | null;
    assigned_user?: { id: number; name: string; email?: string } | null;
    checklist_items?: TaskPopupChecklistItem[];
    evidences?: TaskPopupEvidenceItem[];
    can?: {
        update?: boolean;
        updateStatus?: boolean;
        manageConfig?: boolean;
        editDetails?: boolean;
        assign?: boolean;
        assistAssignment?: boolean;
        delete?: boolean;
        submit?: boolean;
        submitReview?: boolean;
        review?: boolean;
        resubmit?: boolean;
        manageChecklist?: boolean;
        uploadEvidence?: boolean;
    };
}

interface TaskPopupModalProps {
    task: TaskPopupInput | null;
    isOpen: boolean;
    onClose: () => void;
    onOpenEventPopup?: (projectId: string | number) => void;
    onMutated?: () => void;
}

export const TaskPopupModal: React.FC<TaskPopupModalProps> = ({
    task,
    isOpen,
    onClose,
    onOpenEventPopup,
    onMutated,
}) => {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [detail, setDetail] = useState<TaskPopupInput | null>(null);
    const [teamOptions, setTeamOptions] = useState<Array<{ id: number; name: string }>>([]);

    const [status, setStatus] = useState('To Do');
    const [priority, setPriority] = useState('Medium');
    const [assigneeId, setAssigneeId] = useState<string>('');
    const [checklist, setChecklist] = useState<TaskPopupChecklistItem[]>([]);
    const [evidences, setEvidences] = useState<TaskPopupEvidenceItem[]>([]);
    const [newCheckContent, setNewCheckContent] = useState('');
    const [reviewFeedbackInput, setReviewFeedbackInput] = useState('');
    const [showReturnBox, setShowReturnBox] = useState(false);
    const [confirmReopen, setConfirmReopen] = useState(false);

    const [isSaving, setIsSaving] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);

    const projectId = detail?.project?.id ?? detail?.project_id ?? task?.project?.id ?? task?.project_id;
    const committeeId = detail?.committee?.id ?? detail?.committee_id ?? task?.committee?.id ?? task?.committee_id;
    const activityId = detail?.activity?.id ?? detail?.activity_id ?? task?.activity?.id ?? task?.activity_id;

    const projectTitle =
        detail?.project?.title ?? detail?.project_title ?? task?.project?.title ?? task?.project_title ?? 'Event';
    const committeeTitle =
        detail?.committee?.name ?? detail?.committee_name ?? task?.committee?.name ?? task?.committee_name ?? 'Committee';

    const syncFromTask = useCallback((src: TaskPopupInput) => {
        setDetail(src);
        setStatus(src.status || 'To Do');
        setPriority(src.priority || 'Medium');
        const assigneeObj = src.assignee || src.assigned_user;
        setAssigneeId(assigneeObj?.id ? String(assigneeObj.id) : '');
        setChecklist(Array.isArray(src.checklist_items) ? src.checklist_items : []);
        setEvidences(Array.isArray(src.evidences) ? src.evidences : []);
    }, []);

    useEffect(() => {
        if (!isOpen || !task) {
            setDetail(null);
            setErrorMsg(null);
            setSuccessMsg(null);
            setShowReturnBox(false);
            setReviewFeedbackInput('');
            return;
        }

        syncFromTask(task);
        setErrorMsg(null);
        setSuccessMsg(null);
        setShowReturnBox(false);
        setConfirmReopen(false);

        const pId = task.project?.id ?? task.project_id;
        const cId = task.committee?.id ?? task.committee_id;
        const canAssignTask = Boolean(task.can?.assign ?? task.can?.assistAssignment ?? false);
        if (pId && canAssignTask) {
            const applyProjectPersonnel = (proj: any) => {
                if (!proj) return;
                const seen = new Set<number>();
                const members: Array<{ id: number; name: string }> = [];
                (proj.personnel || []).forEach((p: any) => {
                    if (
                        p.user_id &&
                        (!cId || String(p.committee_id) === String(cId)) &&
                        p.role !== 'Chairperson' &&
                        p.role !== 'Committee Chair' &&
                        !seen.has(p.user_id)
                    ) {
                        seen.add(p.user_id);
                        members.push({ id: p.user_id, name: p.user_name });
                    }
                });
                setTeamOptions(members);
            };

            const cached = getCachedEventPopup(pId);
            if (cached?.project) {
                applyProjectPersonnel(cached.project);
            } else {
                axios
                    .get(`/api/projects/${pId}`)
                    .then((res) => applyProjectPersonnel(res.data?.project))
                    .catch(() => {});
            }
        } else {
            setTeamOptions([]);
        }
    }, [isOpen, task, syncFromTask]);

    if (!task) return null;

    const activeTask = detail || task;
    const baseTaskUrl =
        projectId && committeeId && activityId
            ? `/api/projects/${projectId}/committees/${committeeId}/activities/${activityId}/tasks/${activeTask.id}`
            : null;

    const handlePatchTask = async (patch: Record<string, any>, label: string) => {
        if (!baseTaskUrl || isSaving) return;
        setIsSaving(true);
        setErrorMsg(null);
        setSuccessMsg(null);
        try {
            await axios.patch(baseTaskUrl, patch);
            if (patch.status) setStatus(patch.status);
            if (patch.priority) setPriority(patch.priority);
            if ('assigned_to' in patch) setAssigneeId(patch.assigned_to ? String(patch.assigned_to) : '');
            setConfirmReopen(false);
            setSuccessMsg(label);
            clearEventPopupCache(projectId);
            onMutated?.();
            router.reload({ only: ['assignedTasks', 'tasks', 'projects', 'stats'] });
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Permission denied or invalid update.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleToggleChecklist = async (item: TaskPopupChecklistItem) => {
        if (!baseTaskUrl || isSaving) return;
        const nextVal = !item.is_completed;
        setChecklist((prev) => prev.map((c) => (c.id === item.id ? { ...c, is_completed: nextVal } : c)));
        try {
            const res = await axios.patch(`${baseTaskUrl}/checklist/${item.id}`, { is_completed: nextVal });
            if (res.data?.task_status && res.data.task_status !== status) {
                setStatus(res.data.task_status);
                router.reload({ only: ['assignedTasks', 'tasks', 'projects', 'stats'] });
            }
            clearEventPopupCache(projectId);
            onMutated?.();
        } catch (err: any) {
            setChecklist((prev) => prev.map((c) => (c.id === item.id ? { ...c, is_completed: item.is_completed } : c)));
            setErrorMsg(err?.response?.data?.message || 'Unable to update subtask.');
        }
    };

    const handleAddChecklist = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!baseTaskUrl || !newCheckContent.trim() || isSaving) return;
        setIsSaving(true);
        setErrorMsg(null);
        try {
            const res = await axios.post(`${baseTaskUrl}/checklist`, { content: newCheckContent.trim() });
            if (res.data?.item) {
                setChecklist((prev) => [...prev, res.data.item]);
            }
            if (res.data?.task_status && res.data.task_status !== status) {
                setStatus(res.data.task_status);
                router.reload({ only: ['assignedTasks', 'tasks', 'projects', 'stats'] });
            }
            setNewCheckContent('');
            clearEventPopupCache(projectId);
            onMutated?.();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Unable to add checklist item.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleUploadEvidence = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !baseTaskUrl) return;

        setIsUploading(true);
        setErrorMsg(null);
        setSuccessMsg(null);
        try {
            const formData = new FormData();
            formData.append('file', file);
            const res = await axios.post(`${baseTaskUrl}/evidence`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            if (res.data?.evidence) {
                setEvidences((prev) => [...prev, res.data.evidence]);
            }
            setSuccessMsg(`Uploaded ${file.name}`);
            clearEventPopupCache(projectId);
            onMutated?.();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Failed to upload evidence file.');
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleSubmitForReview = async () => {
        if (!baseTaskUrl || isSaving) return;
        setIsSaving(true);
        setErrorMsg(null);
        try {
            await axios.post(`${baseTaskUrl}/submit`, {});
            setStatus('Under Review');
            setSuccessMsg('Submitted for Committee Chair review.');
            clearEventPopupCache(projectId);
            onMutated?.();
            router.reload();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Cannot submit task for review yet (attach MOV if required).');
        } finally {
            setIsSaving(false);
        }
    };

    const handleApprove = async () => {
        if (!baseTaskUrl || isSaving) return;
        setIsSaving(true);
        setErrorMsg(null);
        try {
            await axios.post(`${baseTaskUrl}/approve`, {});
            setStatus('Completed');
            setSuccessMsg('Task approved and marked Completed.');
            clearEventPopupCache(projectId);
            onMutated?.();
            router.reload();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Only the Committee Chair may approve this task.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleReturnTask = async () => {
        if (!baseTaskUrl || isSaving || !reviewFeedbackInput.trim()) return;
        setIsSaving(true);
        setErrorMsg(null);
        try {
            await axios.post(`${baseTaskUrl}/return`, { review_feedback: reviewFeedbackInput.trim() });
            setStatus('Returned');
            setShowReturnBox(false);
            setReviewFeedbackInput('');
            setSuccessMsg('Returned to assignee with feedback.');
            clearEventPopupCache(projectId);
            onMutated?.();
            router.reload();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Unable to return task.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleResubmitTask = async () => {
        if (!baseTaskUrl || isSaving) return;
        setIsSaving(true);
        setErrorMsg(null);
        try {
            await axios.post(`${baseTaskUrl}/resubmit`, {});
            setStatus('In Progress');
            setSuccessMsg('Task resubmitted to In Progress.');
            clearEventPopupCache(projectId);
            onMutated?.();
            router.reload();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Unable to resubmit task.');
        } finally {
            setIsSaving(false);
        }
    };

    const isCompleted = status === 'Completed';
    const isUnderReview = status === 'Under Review';
    const isReturned = status === 'Returned';
    const displayDueDate =
        activeTask.due_date_formatted || activeTask.due_date || activeTask.due_date_raw || 'No deadline';
    const canManageConfig = Boolean(activeTask.can?.manageConfig ?? activeTask.can?.editDetails ?? false) && !isUnderReview;
    const canAssign = Boolean(activeTask.can?.assign ?? activeTask.can?.assistAssignment ?? false) && !isUnderReview;
    const canEditStatus = Boolean(activeTask.can?.update === true && (activeTask.can?.updateStatus ?? true) && !isUnderReview && !isCompleted);
    const canReopenCompleted = Boolean((activeTask.can?.updateStatus ?? false) && !activeTask.requires_review && isCompleted);
    const hasAssignee = Boolean(activeTask.assignee || activeTask.assigned_user);
    const isChecklistLocked = isUnderReview || (Boolean(activeTask.requires_review) && isCompleted);
    const canManageChecklist = Boolean(activeTask.can?.manageChecklist ?? false) && (Boolean(activeTask.can?.updateStatus) || !hasAssignee) && !isChecklistLocked;
    const canUploadEvidence =
        Boolean(activeTask.can?.uploadEvidence ?? false) &&
        !isUnderReview &&
        !(Boolean(activeTask.requires_review) && isCompleted);
    const canSubmit = Boolean(activeTask.can?.submit ?? activeTask.can?.submitReview ?? false) && !isUnderReview && !isCompleted;
    const canResubmit = Boolean(activeTask.can?.resubmit ?? false) && isReturned;
    const canReview = Boolean(activeTask.can?.review ?? false) && isUnderReview;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            maxWidth="popup"
            title={activeTask.title}
            description={`${projectTitle} › ${committeeTitle}`}
            footer={
                <div className="w-full flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        {projectId && committeeId && activityId && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                rightIcon={<ExternalLink className="w-3.5 h-3.5" />}
                                onClick={() => {
                                    onClose();
                                    router.visit(`/projects/${projectId}/committees/${committeeId}/activities/${activityId}`);
                                }}
                            >
                                Deliverable Page
                            </Button>
                        )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                        {canEditStatus && !activeTask.requires_review && !isCompleted && (
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={isSaving}
                                leftIcon={<Check className="w-3.5 h-3.5" />}
                                onClick={() => handlePatchTask({ status: 'Completed' }, 'Task completed.')}
                            >
                                Mark as done
                            </Button>
                        )}

                        {canReopenCompleted && !confirmReopen && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isSaving}
                                leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                                onClick={() => setConfirmReopen(true)}
                            >
                                Reopen to In Progress
                            </Button>
                        )}

                        {confirmReopen && (
                            <div className="flex items-center gap-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)] px-2.5 py-1 text-xs">
                                <span className="font-medium text-[color:var(--text)]">
                                    Reopen to In Progress?
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setConfirmReopen(false)}
                                    className="px-1.5 py-0.5 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => handlePatchTask({ status: 'In Progress' }, 'Task reopened to In Progress.')}
                                    className="px-2 py-0.5 rounded bg-[color:var(--primary)] text-white font-semibold cursor-pointer"
                                >
                                    Confirm
                                </button>
                            </div>
                        )}

                        {!isUnderReview && !isCompleted && canSubmit && (
                            <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                isLoading={isSaving}
                                leftIcon={<Send className="w-3.5 h-3.5" />}
                                onClick={handleSubmitForReview}
                            >
                                Submit for review
                            </Button>
                        )}

                        {canResubmit && (
                            <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                isLoading={isSaving}
                                leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                                onClick={handleResubmitTask}
                            >
                                Resubmit
                            </Button>
                        )}

                        {canReview && (
                            <>
                                <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    disabled={isSaving}
                                    onClick={() => setShowReturnBox((p) => !p)}
                                >
                                    Return
                                </Button>
                                <Button
                                    type="button"
                                    variant="primary"
                                    size="sm"
                                    isLoading={isSaving}
                                    leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                                    onClick={handleApprove}
                                >
                                    Approve
                                </Button>
                            </>
                        )}
                    </div>
                </div>
            }
        >
            <div className="space-y-4">
                {/* Status + Deadline Badges */}
                <div className="flex flex-wrap items-center gap-2">
                    <Badge
                        variant={
                            isCompleted ? 'success' : isReturned ? 'danger' : isUnderReview ? 'warning' : 'neutral'
                        }
                        dot
                    >
                        {status}
                    </Badge>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] text-[11.5px] font-mono bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--muted)]">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{displayDueDate}</span>
                    </span>
                    {activeTask.requires_review && (
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-[6px] bg-[color:var(--status-info-bg)] text-[color:var(--status-info-text)] border border-[color:var(--status-info-border)]">
                            MOV + Committee Chair Review Required
                        </span>
                    )}
                </div>

                {errorMsg && (
                    <div className="p-3 rounded-[8px] bg-[color:var(--status-danger-bg)] border border-[color:var(--status-danger-border)] text-[color:var(--status-danger-text)] text-[12.5px] flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{errorMsg}</span>
                    </div>
                )}

                {successMsg && (
                    <div className="p-3 rounded-[8px] bg-[color:var(--status-success-bg)] border border-[color:var(--status-success-border)] text-[color:var(--status-success-text)] text-[12.5px] flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{successMsg}</span>
                    </div>
                )}

                {isReturned && activeTask.review_feedback && (
                    <div className="p-3 rounded-[8px] bg-[color:var(--status-danger-bg)] border border-[color:var(--status-danger-border)] text-[12.5px]">
                        <p className="font-semibold text-[color:var(--status-danger-text)]">Committee Chair Feedback:</p>
                        <p className="text-[color:var(--text)] mt-0.5">{activeTask.review_feedback}</p>
                    </div>
                )}

                {showReturnBox && (
                    <div className="p-3 rounded-[8px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] space-y-2">
                        <label className="block text-[12px] font-semibold text-[color:var(--text)]">
                            Revision Feedback
                        </label>
                        <textarea
                            rows={2}
                            value={reviewFeedbackInput}
                            onChange={(e) => setReviewFeedbackInput(e.target.value)}
                            placeholder="Explain what needs revision..."
                            className="w-full px-3 py-2 text-[13px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)]"
                        />
                        <div className="flex justify-end gap-2">
                            <Button type="button" variant="ghost" size="sm" onClick={() => setShowReturnBox(false)}>
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                variant="danger"
                                size="sm"
                                isLoading={isSaving}
                                disabled={!reviewFeedbackInput.trim()}
                                onClick={handleReturnTask}
                            >
                                Confirm Return
                            </Button>
                        </div>
                    </div>
                )}

                {/* 2x2 Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--soft-surface)]">
                    <div>
                        <label className="block text-[11px] font-mono uppercase tracking-wider text-[color:var(--muted)] mb-1">
                            Assignee
                        </label>
                        {canAssign && teamOptions.length > 0 ? (
                            <select
                                value={assigneeId}
                                onChange={(e) =>
                                    handlePatchTask(
                                        { assigned_to: e.target.value ? Number(e.target.value) : null },
                                        'Assignee updated.'
                                    )
                                }
                                disabled={isSaving}
                                className="w-full min-h-[44px] px-3 py-2 text-[13px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] cursor-pointer"
                            >
                                <option value="">Unassigned</option>
                                {teamOptions.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.name}
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <div
                                data-testid="popup-readonly-assignee"
                                className="min-h-[44px] px-3 py-2 rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[13px] font-medium flex items-center"
                            >
                                {(activeTask.assignee || activeTask.assigned_user)?.name || 'Unassigned'}
                            </div>
                        )}
                    </div>

                    <div>
                        <label className="block text-[11px] font-mono uppercase tracking-wider text-[color:var(--muted)] mb-1">
                            Status
                        </label>
                        {canEditStatus ? (
                            <select
                                value={status}
                                disabled={isSaving}
                                onChange={(e) => handlePatchTask({ status: e.target.value }, `Status set to ${e.target.value}.`)}
                                className="w-full min-h-[44px] px-3 py-2 text-[13px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] cursor-pointer disabled:opacity-60"
                            >
                                <option value="To Do">To Do</option>
                                <option value="In Progress">In Progress</option>
                                {isUnderReview && <option value="Under Review">Under Review</option>}
                                {isReturned && <option value="Returned">Returned</option>}
                                {!activeTask.requires_review && <option value="Completed">Completed</option>}
                                {isCompleted && <option value="Completed">Completed</option>}
                            </select>
                        ) : (
                            <div
                                data-testid="popup-readonly-status"
                                className="min-h-[44px] px-3 py-2 rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[13px] font-medium flex items-center text-[color:var(--text)]"
                            >
                                {status}
                            </div>
                        )}
                    </div>

                    <div>
                        <label className="block text-[11px] font-mono uppercase tracking-wider text-[color:var(--muted)] mb-1">
                            Priority
                        </label>
                        {canManageConfig ? (
                            <select
                                value={priority}
                                disabled={isSaving}
                                onChange={(e) => handlePatchTask({ priority: e.target.value }, `Priority set to ${e.target.value}.`)}
                                className="w-full min-h-[44px] px-3 py-2 text-[13px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] cursor-pointer disabled:opacity-60"
                            >
                                <option value="Urgent">Urgent</option>
                                <option value="High">High</option>
                                <option value="Medium">Medium</option>
                                <option value="Low">Low</option>
                            </select>
                        ) : (
                            <div
                                data-testid="popup-readonly-priority"
                                className="min-h-[44px] px-3 py-2 rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[13px] font-medium flex items-center text-[color:var(--text)]"
                            >
                                {priority}
                            </div>
                        )}
                    </div>

                    <div>
                        <label className="block text-[11px] font-mono uppercase tracking-wider text-[color:var(--muted)] mb-1">
                            Event Workspace
                        </label>
                        <button
                            type="button"
                            onClick={() => {
                                if (projectId && onOpenEventPopup) {
                                    onOpenEventPopup(projectId);
                                } else if (projectId) {
                                    onClose();
                                    router.visit(`/projects/${projectId}`);
                                }
                            }}
                            className="w-full min-h-[44px] px-3 py-2 text-left text-[13px] font-semibold text-[color:var(--primary)] hover:underline rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] truncate cursor-pointer"
                        >
                            {projectTitle}
                        </button>
                    </div>
                </div>

                {activeTask.description && (
                    <p className="text-[13px] text-[color:var(--muted)] leading-relaxed">{activeTask.description}</p>
                )}

                {/* Live Animated Completion Bar */}
                <div className="p-3 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--surface)]">
                    <StatusProgressBar
                        progress={calculateTaskCompletionPercentage({
                            status,
                            checklistCompleted: checklist.filter((c) => c.is_completed).length,
                            checklistTotal: checklist.length,
                        })}
                        status={status}
                        isCompleted={isCompleted}
                        size="sm"
                        showLabel
                        showBadge
                        labelText={
                            checklist.length > 0
                                ? `${checklist.filter((c) => c.is_completed).length} of ${checklist.length} subtasks finished`
                                : `Stage: ${status}`
                        }
                        ariaLabel="Task completion progress"
                    />
                </div>

                {/* Subtasks Checklist */}
                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <h4 className="text-[11px] font-mono uppercase tracking-wider text-[color:var(--muted)] font-semibold">
                            Subtasks ({checklist.filter((c) => c.is_completed).length}/{checklist.length})
                        </h4>
                    </div>

                    {checklist.length > 0 && (
                        <div className="divide-y divide-[color:var(--border)] rounded-[10px] border border-[color:var(--border)] bg-[color:var(--card)]">
                            {checklist.map((item) =>
                                canManageChecklist ? (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => handleToggleChecklist(item)}
                                        className="w-full min-h-[44px] px-3.5 py-2 flex items-center gap-3 text-left hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                                    >
                                        <span
                                            className={`w-5 h-5 rounded-[5px] border flex items-center justify-center shrink-0 ${
                                                item.is_completed
                                                    ? 'bg-[color:var(--primary)] border-[color:var(--primary)] text-white'
                                                    : 'border-[color:var(--border-strong)] bg-[color:var(--card)]'
                                            }`}
                                        >
                                            {item.is_completed && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                                        </span>
                                        <span
                                            className={`text-[13px] flex-1 ${
                                                item.is_completed
                                                    ? 'line-through text-[color:var(--muted)]'
                                                    : 'text-[color:var(--text)]'
                                            }`}
                                        >
                                            {item.content}
                                        </span>
                                    </button>
                                ) : (
                                    <div
                                        key={item.id}
                                        className="w-full min-h-[44px] px-3.5 py-2 flex items-center gap-3 text-left"
                                    >
                                        <span
                                            className={`w-5 h-5 rounded-[5px] border flex items-center justify-center shrink-0 ${
                                                item.is_completed
                                                    ? 'bg-[color:var(--primary)]/80 border-[color:var(--primary)]/80 text-white'
                                                    : 'border-[color:var(--border)] bg-[color:var(--card)]'
                                            }`}
                                        >
                                            {item.is_completed && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                                        </span>
                                        <span
                                            className={`text-[13px] flex-1 ${
                                                item.is_completed
                                                    ? 'line-through text-[color:var(--muted)]'
                                                    : 'text-[color:var(--text)]'
                                            }`}
                                        >
                                            {item.content}
                                        </span>
                                    </div>
                                )
                            )}
                        </div>
                    )}

                    {canManageChecklist && baseTaskUrl && (
                        <form onSubmit={handleAddChecklist} className="flex items-center gap-2">
                            <input
                                type="text"
                                value={newCheckContent}
                                onChange={(e) => setNewCheckContent(e.target.value)}
                                placeholder="Add subtask checklist item..."
                                className="flex-1 min-h-[44px] px-3 py-2 text-[13px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)]"
                            />
                            <Button
                                type="submit"
                                variant="secondary"
                                size="sm"
                                disabled={!newCheckContent.trim() || isSaving}
                                leftIcon={<Plus className="w-4 h-4" />}
                            >
                                Add
                            </Button>
                        </form>
                    )}
                </div>

                {/* MOV Evidence Attachments */}
                {baseTaskUrl && (
                    <div className="space-y-2 pt-2 border-t border-[color:var(--border)]">
                        <div className="flex items-center justify-between gap-2">
                            <h4 className="text-[11px] font-mono uppercase tracking-wider text-[color:var(--muted)] font-semibold">
                                Evidence / MOV Files ({evidences.length})
                            </h4>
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
                                        className="min-h-[36px] px-3 rounded-[8px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] hover:bg-[color:var(--card)] text-[12px] font-medium text-[color:var(--text)] inline-flex items-center gap-1.5 cursor-pointer"
                                    >
                                        <Paperclip className="w-3.5 h-3.5" />
                                        <span>{isUploading ? 'Uploading...' : 'Attach MOV'}</span>
                                    </button>
                                </>
                            )}
                        </div>

                        {evidences.length > 0 && (
                            <div className="space-y-1.5">
                                {evidences.map((ev) => (
                                    <div
                                        key={ev.id}
                                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-[8px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] text-[12.5px]"
                                    >
                                        <span className="inline-flex items-center gap-2 min-w-0 truncate font-medium">
                                            <FileText className="w-4 h-4 text-[color:var(--primary)] shrink-0" />
                                            <span className="truncate">{ev.original_name}</span>
                                        </span>
                                        <a
                                            href={`/projects/${projectId}/committees/${committeeId}/activities/${activityId}/tasks/${activeTask.id}/evidence/${ev.id}/download`}
                                            className="min-h-[32px] px-2 inline-flex items-center gap-1 text-[11.5px] font-semibold text-[color:var(--primary)] hover:underline shrink-0"
                                        >
                                            <Download className="w-3.5 h-3.5" />
                                            <span>Download</span>
                                        </a>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </Modal>
    );
};

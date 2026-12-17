import React, { useEffect, useRef, useState } from 'react';
import { Link } from '@inertiajs/react';
import { AnimatePresence, motion } from 'motion/react';
import {
    AlertTriangle,
    Bell,
    Calendar,
    Check,
    CheckCircle2,
    CheckSquare,
    CircleDot,
    Clock,
    Download,
    Edit3,
    ExternalLink,
    FileText,
    Flag,
    Paperclip,
    Plus,
    RotateCcw,
    Send,
    Shield,
    Trash2,
    Upload,
    User,
    X,
} from 'lucide-react';
import { Modal } from '@/Components/Modal';
import { Button } from '@/Components/Button';
import { staggerContainer, rowVariant } from '@/animations';
import {
    InlineAssigneePopover,
    type AssignableMember,
    type SkillMatchContext,
} from '@/Components/Tasks/InlineAssigneePopover';

export type TaskStatus = 'To Do' | 'In Progress' | 'Under Review' | 'Completed' | 'Returned';

export interface TaskChecklistItemData {
    id: string;
    content: string;
    is_completed: boolean;
    order?: number;
}

export interface TaskEvidenceItemData {
    id: string;
    original_name: string;
    file_size?: number;
    file_size_formatted?: string;
    mime_type?: string | null;
    remarks?: string | null;
    uploaded_at?: string | null;
    uploader?: {
        id: number;
        name: string;
    } | null;
    download_url: string;
    can?: {
        delete?: boolean;
    };
}

export interface TaskDetailsData {
    id: string;
    title: string;
    description?: string | null;
    status: TaskStatus | string;
    priority?: string | null;
    requires_review?: boolean;
    review_feedback?: string | null;
    started_at?: string | null;
    started_at_date?: string | null;
    due_date?: string | null;
    due_date_raw?: string | null;
    is_assigned_to_me?: boolean;
    assignee?: {
        id: number;
        name: string;
        email?: string;
    } | null;
    assignees?: Array<{
        id: number;
        name: string;
        email?: string;
    }>;
    assigned_user?: {
        id: number;
        name: string;
        email?: string;
    } | null;
    checklist_items?: TaskChecklistItemData[];
    evidences?: TaskEvidenceItemData[];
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
        withdrawReview?: boolean;
        review?: boolean;
        resubmit?: boolean;
        sendReminder?: boolean;
    };
}

export interface TaskDetailsModalProps {
    isOpen: boolean;
    onClose: () => void;
    task: TaskDetailsData | null;
    contextLabel?: string;
    deliverableHref?: string;
    onNavigateDeliverable?: () => void;
    eventLabel?: string;
    onOpenEvent?: () => void;
    assignableMembers?: AssignableMember[];
    skillDeliberationContext?: Omit<SkillMatchContext, 'taskId' | 'taskTitle' | 'taskDescription'>;
    onStatusChange?: (task: TaskDetailsData, newStatus: TaskStatus) => Promise<void> | void;
    onAssigneeChange?: (task: TaskDetailsData, userId: number | null) => Promise<void> | void;
    onAssigneesChange?: (task: TaskDetailsData, userIds: number[]) => Promise<void> | void;
    onPriorityChange?: (task: TaskDetailsData, priority: string) => Promise<void> | void;
    onChecklistToggle?: (task: TaskDetailsData, item: TaskChecklistItemData) => Promise<void>;
    onChecklistAdd?: (task: TaskDetailsData, content: string) => Promise<void>;
    onChecklistEdit?: (task: TaskDetailsData, item: TaskChecklistItemData, content: string) => Promise<void>;
    onChecklistDelete?: (task: TaskDetailsData, item: TaskChecklistItemData) => Promise<void>;
    onEvidenceUpload?: (task: TaskDetailsData, file: File, remarks: string) => Promise<void>;
    onEvidenceDelete?: (task: TaskDetailsData, evidence: TaskEvidenceItemData) => Promise<void> | void;
    onSubmitForReview?: (task: TaskDetailsData) => void;
    onWithdrawReview?: (task: TaskDetailsData) => Promise<void> | void;
    onApproveTask?: (task: TaskDetailsData) => void;
    onReturnTask?: (task: TaskDetailsData, feedback?: string) => Promise<void> | void;
    useInlineReturnBox?: boolean;
    onResubmitTask?: (task: TaskDetailsData) => Promise<void> | void;
    onEditTask?: (task: TaskDetailsData) => void;
    onDeleteTask?: (task: TaskDetailsData) => void;
    onSendReminder?: (task: TaskDetailsData) => Promise<void> | void;
    statusUpdating?: boolean;
    actionProcessing?: boolean;
    reminderProcessing?: boolean;
    checklistProcessing?: boolean;
    checklistError?: string | null;
    evidenceProcessing?: boolean;
    evidenceError?: string | null;
    evidenceSuccess?: string | null;
    errorMessage?: string | null;
    successMessage?: string | null;
}

const getTaskStatusBadge = (status: string): string => {
    switch (status) {
        case 'Completed':
            return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60';
        case 'Under Review':
            return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60';
        case 'In Progress':
            return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60';
        case 'Returned':
            return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60';
        default:
            return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    }
};

export const getAvailableTaskStatusOptions = (task: TaskDetailsData): TaskStatus[] => {
    if (task.can?.delete) {
        return ['To Do', 'In Progress', 'Under Review', 'Completed', 'Returned'];
    }

    if (task.requires_review) {
        if (task.status === 'To Do' || task.status === 'In Progress') {
            return ['To Do', 'In Progress'];
        }
        if (task.status === 'Returned') {
            return ['Returned', 'In Progress'];
        }
        return [task.status as TaskStatus];
    }

    if (task.status === 'Completed') {
        return ['Completed', 'In Progress'];
    }

    return ['To Do', 'In Progress', 'Completed'];
};

export const TaskDetailsModal: React.FC<TaskDetailsModalProps> = ({
    isOpen,
    onClose,
    task,
    contextLabel,
    deliverableHref,
    onNavigateDeliverable,
    eventLabel,
    onOpenEvent,
    assignableMembers = [],
    skillDeliberationContext,
    onStatusChange,
    onAssigneeChange,
    onAssigneesChange,
    onPriorityChange,
    onChecklistToggle,
    onChecklistAdd,
    onChecklistEdit,
    onChecklistDelete,
    onEvidenceUpload,
    onEvidenceDelete,
    onSubmitForReview,
    onWithdrawReview,
    onApproveTask,
    onReturnTask,
    useInlineReturnBox = false,
    onResubmitTask,
    onEditTask,
    onDeleteTask,
    onSendReminder,
    statusUpdating = false,
    actionProcessing = false,
    reminderProcessing = false,
    checklistProcessing = false,
    checklistError = null,
    evidenceProcessing = false,
    evidenceError = null,
    evidenceSuccess = null,
    errorMessage = null,
    successMessage = null,
}) => {
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [confirmReopen, setConfirmReopen] = useState(false);
    const [newChecklistContent, setNewChecklistContent] = useState('');
    const [editingChecklistId, setEditingChecklistId] = useState<string | null>(null);
    const [editingChecklistContent, setEditingChecklistContent] = useState('');
    const [localChecklistError, setLocalChecklistError] = useState<string | null>(null);
    const [localChecklistBusy, setLocalChecklistBusy] = useState(false);

    const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
    const [evidenceRemarks, setEvidenceRemarks] = useState('');
    const [localEvidenceError, setLocalEvidenceError] = useState<string | null>(null);
    const [localEvidenceBusy, setLocalEvidenceBusy] = useState(false);

    const [showInlineReturnBox, setShowInlineReturnBox] = useState(false);
    const [inlineReturnFeedback, setInlineReturnFeedback] = useState('');
    const [confirmWithdrawReview, setConfirmWithdrawReview] = useState(false);
    const [localActionError, setLocalActionError] = useState<string | null>(null);

    useEffect(() => {
        setConfirmReopen(false);
        setConfirmWithdrawReview(false);
        setLocalActionError(null);
        setNewChecklistContent('');
        setEditingChecklistId(null);
        setEditingChecklistContent('');
        setLocalChecklistError(null);
        setEvidenceFile(null);
        setEvidenceRemarks('');
        setLocalEvidenceError(null);
        setShowInlineReturnBox(false);
        setInlineReturnFeedback('');
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    }, [task?.id, isOpen]);

    if (!task) return null;

    const resolvedAssignee = task.assignee || task.assigned_user || null;
    const resolvedAssignees =
        task.assignees && task.assignees.length > 0
            ? task.assignees
            : resolvedAssignee
                ? [resolvedAssignee]
                : [];
    const resolvedAssigneeIds = resolvedAssignees.map((u) => u.id);
    const isCompleted = task.status === 'Completed';
    const isUnderReview = task.status === 'Under Review';
    const isReturned = task.status === 'Returned';
    const requiresReview = Boolean(task.requires_review);

    const canUpdateStatus = Boolean(task.can?.updateStatus);
    const isAssignedToViewer =
        Boolean(task.is_assigned_to_me) || (canUpdateStatus && resolvedAssignees.length > 0);
    const isAssignedToAnotherMember = resolvedAssignees.length > 0 && !isAssignedToViewer;
    const isChecklistLockedForReview = isUnderReview || (requiresReview && isCompleted);
    const canInteractChecklist =
        Boolean(task.can?.manageChecklist) &&
        !isAssignedToAnotherMember &&
        !isChecklistLockedForReview;

    const canUploadEvidence =
        Boolean(task.can?.uploadEvidence) &&
        !isUnderReview &&
        !(requiresReview && isCompleted);
    const canAssign =
        Boolean((task.can?.assign ?? false) || task.can?.assistAssignment || task.can?.editDetails) &&
        !isUnderReview &&
        !isCompleted;
    const canManageConfig = Boolean(task.can?.manageConfig ?? task.can?.editDetails) && !isUnderReview;
    const canReview = Boolean(task.can?.review) && isUnderReview;
    const canWithdrawReview =
        isUnderReview &&
        requiresReview &&
        (Boolean(task.can?.withdrawReview) || (Boolean(task.can?.submitReview ?? task.can?.submit) && isAssignedToViewer));
    const canSubmitReview =
        (task.status === 'To Do' || task.status === 'In Progress') &&
        requiresReview &&
        (Boolean(task.can?.submitReview ?? task.can?.submit) || isAssignedToViewer);
    const canResubmit =
        isReturned &&
        requiresReview &&
        (Boolean(task.can?.resubmit) || isAssignedToViewer);

    const statusOptions = getAvailableTaskStatusOptions(task);
    const canShowStatusSelect =
        Boolean(onStatusChange) &&
        canUpdateStatus &&
        statusOptions.length > 1 &&
        !isUnderReview &&
        !(requiresReview && isCompleted);

    const checklistItems = task.checklist_items ?? [];
    const completedChecklistCount = checklistItems.filter((i) => i.is_completed).length;
    const hasIncompleteChecklist = checklistItems.some((i) => !i.is_completed);
    const checklistPercent =
        checklistItems.length > 0
            ? Math.round((completedChecklistCount / checklistItems.length) * 100)
            : 0;
    const evidences = task.evidences ?? [];

    const isChecklistBusy = checklistProcessing || localChecklistBusy;
    const isEvidenceBusy = evidenceProcessing || localEvidenceBusy;
    const displayedChecklistError = checklistError || localChecklistError;
    const displayedEvidenceError = evidenceError || localEvidenceError;

    const handleSelectStatus = async (nextStatus: TaskStatus) => {
        if (!onStatusChange || nextStatus === task.status) return;
        if (task.status === 'Completed' && nextStatus === 'In Progress' && !requiresReview) {
            setConfirmReopen(true);
            return;
        }
        await onStatusChange(task, nextStatus);
    };

    const handleConfirmReopen = async () => {
        if (!onStatusChange) return;
        await onStatusChange(task, 'In Progress');
        setConfirmReopen(false);
    };

    const handleAddChecklistSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!onChecklistAdd) return;
        const content = newChecklistContent.trim();
        if (!content) {
            setLocalChecklistError('The checklist item content is required.');
            return;
        }
        if (content.length > 500) {
            setLocalChecklistError('Checklist item content cannot exceed 500 characters.');
            return;
        }

        setLocalChecklistError(null);
        setLocalChecklistBusy(true);
        try {
            await onChecklistAdd(task, content);
            setNewChecklistContent('');
        } catch (err: any) {
            setLocalChecklistError(err?.message || 'Failed to add checklist item.');
        } finally {
            setLocalChecklistBusy(false);
        }
    };

    const handleSaveEditSubmit = async (item: TaskChecklistItemData) => {
        if (!onChecklistEdit) return;
        const content = editingChecklistContent.trim();
        if (!content) {
            setLocalChecklistError('The checklist item content is required.');
            return;
        }
        if (content === item.content) {
            setEditingChecklistId(null);
            return;
        }

        setLocalChecklistError(null);
        setLocalChecklistBusy(true);
        try {
            await onChecklistEdit(task, item, content);
            setEditingChecklistId(null);
        } catch (err: any) {
            setLocalChecklistError(err?.message || 'Failed to update checklist item.');
        } finally {
            setLocalChecklistBusy(false);
        }
    };

    const clearSelectedEvidence = () => {
        setEvidenceFile(null);
        setEvidenceRemarks('');
        setLocalEvidenceError(null);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const handleUploadSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!onEvidenceUpload) return;
        if (!evidenceFile) {
            setLocalEvidenceError('Please select a file to upload.');
            return;
        }

        setLocalEvidenceError(null);
        setLocalEvidenceBusy(true);
        try {
            await onEvidenceUpload(task, evidenceFile, evidenceRemarks.trim());
            clearSelectedEvidence();
        } catch (err: any) {
            setLocalEvidenceError(err?.message || 'Failed to upload evidence.');
        } finally {
            setLocalEvidenceBusy(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={task.title}
            description={contextLabel}
            maxWidth="4xl"
        >
            <div className="space-y-5 pt-1">
                {errorMessage && (
                    <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{errorMessage}</span>
                    </div>
                )}

                {successMessage && (
                    <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{successMessage}</span>
                    </div>
                )}

                {/* ClickUp-style Borderless 2-Column Property Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3 py-3 border-y border-[color:var(--border)] text-sm">
                    <div className="flex items-center gap-3 min-h-[32px]">
                        <span className="w-28 shrink-0 inline-flex items-center gap-2 text-xs font-medium text-[color:var(--muted)]">
                            <CircleDot className="w-3.5 h-3.5" />
                            <span>Status</span>
                        </span>
                        {canShowStatusSelect ? (
                            <select
                                value={task.status}
                                onChange={(e) => handleSelectStatus(e.target.value as TaskStatus)}
                                disabled={statusUpdating}
                                className={`text-xs font-semibold px-2.5 py-1 rounded-md border cursor-pointer focus:outline-none focus:ring-1 focus:ring-[color:var(--primary)] transition-colors ${getTaskStatusBadge(
                                    task.status
                                )}`}
                            >
                                {statusOptions.map((opt) => (
                                    <option
                                        key={opt}
                                        value={opt}
                                        disabled={hasIncompleteChecklist && (opt === 'Completed' || opt === 'Under Review')}
                                        className="bg-[color:var(--card)] text-[color:var(--text)]"
                                    >
                                        {opt}
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <span
                                data-testid="popup-readonly-status"
                                className={`inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-md border ${getTaskStatusBadge(
                                    task.status
                                )}`}
                            >
                                {task.status}
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-3 min-h-[32px]">
                        <span className="w-28 shrink-0 inline-flex items-center gap-2 text-xs font-medium text-[color:var(--muted)]">
                            <User className="w-3.5 h-3.5" />
                            <span>Assignees</span>
                        </span>
                        {(onAssigneesChange || onAssigneeChange) && canAssign && assignableMembers.length > 0 ? (
                            <InlineAssigneePopover
                                members={assignableMembers}
                                selectedIds={resolvedAssigneeIds}
                                isSaving={actionProcessing || statusUpdating}
                                align="start"
                                triggerVariant="compact"
                                placeholder="Assign members"
                                onCommit={async (nextIds) => {
                                    if (onAssigneesChange) {
                                        await onAssigneesChange(task, nextIds);
                                    } else if (onAssigneeChange) {
                                        await onAssigneeChange(task, nextIds[0] ?? null);
                                    }
                                }}
                                skillContext={
                                    skillDeliberationContext
                                        ? {
                                              ...skillDeliberationContext,
                                              taskId: task.id,
                                              taskTitle: task.title,
                                              taskDescription: task.description,
                                          }
                                        : undefined
                                }
                                ariaLabel={`Assign members for ${task.title}`}
                            />
                        ) : (
                            <span
                                data-testid="popup-readonly-assignee"
                                className="text-sm font-medium text-[color:var(--text)] truncate"
                            >
                                {resolvedAssignees.length > 0
                                    ? resolvedAssignees.map((u) => u.name).join(', ')
                                    : 'Unassigned'}
                                {isAssignedToViewer ? ' (You)' : ''}
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-3 min-h-[32px]">
                        <span className="w-28 shrink-0 inline-flex items-center gap-2 text-xs font-medium text-[color:var(--muted)]">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>Dates</span>
                        </span>
                        <span className="text-sm text-[color:var(--text)]">
                            {task.started_at_date ? `Started ${task.started_at_date}` : 'Not started'}
                            {' → '}
                            {task.due_date ? `Due ${task.due_date}` : 'No due date'}
                        </span>
                    </div>

                    <div className="flex items-center gap-3 min-h-[32px]">
                        <span className="w-28 shrink-0 inline-flex items-center gap-2 text-xs font-medium text-[color:var(--muted)]">
                            <Flag className="w-3.5 h-3.5" />
                            <span>Priority</span>
                        </span>
                        {onPriorityChange && canManageConfig ? (
                            <select
                                value={task.priority || 'Medium'}
                                onChange={(e) => onPriorityChange(task, e.target.value)}
                                disabled={actionProcessing || statusUpdating}
                                className="text-sm font-medium text-[color:var(--text)] bg-transparent border border-[color:var(--border)] rounded-md px-2 py-1 cursor-pointer focus:outline-none focus:ring-1 focus:ring-[color:var(--primary)]"
                            >
                                <option value="Urgent">Urgent</option>
                                <option value="High">High</option>
                                <option value="Medium">Medium</option>
                                <option value="Low">Low</option>
                            </select>
                        ) : (
                            <span
                                data-testid="popup-readonly-priority"
                                className="text-sm font-medium text-[color:var(--text)]"
                            >
                                {task.priority || 'Medium'}
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-3 min-h-[32px]">
                        <span className="w-28 shrink-0 inline-flex items-center gap-2 text-xs font-medium text-[color:var(--muted)]">
                            <Shield className="w-3.5 h-3.5" />
                            <span>Review</span>
                        </span>
                        {requiresReview ? (
                            <span className="text-xs font-semibold text-purple-700 dark:text-purple-300">
                                Committee Chair Review Required
                            </span>
                        ) : (
                            <span className="text-sm text-[color:var(--muted)]">Standard (No Review)</span>
                        )}
                    </div>

                    {eventLabel && onOpenEvent && (
                        <div className="flex items-center gap-3 min-h-[32px]">
                            <span className="w-28 shrink-0 inline-flex items-center gap-2 text-xs font-medium text-[color:var(--muted)]">
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Event</span>
                            </span>
                            <button
                                type="button"
                                onClick={onOpenEvent}
                                className="text-sm font-semibold text-[color:var(--primary)] hover:underline truncate cursor-pointer text-left"
                            >
                                {eventLabel}
                            </button>
                        </div>
                    )}
                </div>

                {/* Urgent Review / Revision Action Notices */}
                {isUnderReview && (
                    <div className="p-3.5 bg-amber-50 dark:bg-amber-950/20 rounded-xl border border-amber-200 dark:border-amber-900/40 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                            <div className="flex items-start gap-2.5">
                                <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                <div className="space-y-0.5">
                                    <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                                        Task is Under Committee Chair Review
                                    </p>
                                    <p className="text-[0.6875rem] text-amber-700 dark:text-amber-400">
                                        {canReview
                                            ? 'The assignee has submitted this task for verification.'
                                            : 'Awaiting review and approval by the Committee Chair.'}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap shrink-0">
                                {canWithdrawReview && onWithdrawReview && !confirmWithdrawReview && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={actionProcessing}
                                        className="text-xs border-amber-300 dark:border-amber-800 bg-[color:var(--card)] hover:bg-amber-100/60 dark:hover:bg-amber-900/30"
                                        onClick={() => setConfirmWithdrawReview(true)}
                                    >
                                        <RotateCcw className="w-3.5 h-3.5 mr-1" />
                                        <span>Cancel Submission</span>
                                    </Button>
                                )}
                                {canReview && !showInlineReturnBox && (
                                    <>
                                        {onReturnTask && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                disabled={actionProcessing}
                                                className="text-rose-700 dark:text-rose-400 border-rose-300 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs"
                                                onClick={() => {
                                                    if (useInlineReturnBox) {
                                                        setShowInlineReturnBox(true);
                                                    } else {
                                                        onReturnTask(task);
                                                    }
                                                }}
                                            >
                                                <AlertTriangle className="w-3.5 h-3.5 mr-1 text-rose-600 dark:text-rose-400" />
                                                <span>Return for Revision</span>
                                            </Button>
                                        )}
                                        {onApproveTask && (
                                            <Button
                                                type="button"
                                                variant="primary"
                                                size="sm"
                                                disabled={actionProcessing || hasIncompleteChecklist}
                                                isLoading={actionProcessing}
                                                title={
                                                    hasIncompleteChecklist
                                                        ? 'Complete all checklist items before approving this task'
                                                        : 'Approve and mark task Completed'
                                                }
                                                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs disabled:opacity-60 disabled:cursor-not-allowed"
                                                onClick={() => onApproveTask(task)}
                                            >
                                                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                                <span>Approve Task</span>
                                            </Button>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>

                        {canWithdrawReview && onWithdrawReview && confirmWithdrawReview && (
                            <div className="pt-2.5 border-t border-amber-200/80 dark:border-amber-800/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                                <span className="text-xs text-amber-900 dark:text-amber-200 font-medium">
                                    Cancel review submission and return this task to In Progress so you can make updates?
                                </span>
                                <div className="flex items-center gap-2 shrink-0">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setConfirmWithdrawReview(false)}
                                        disabled={actionProcessing}
                                    >
                                        Keep Under Review
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        isLoading={actionProcessing}
                                        disabled={actionProcessing}
                                        onClick={async () => {
                                            await onWithdrawReview(task);
                                            setConfirmWithdrawReview(false);
                                        }}
                                    >
                                        <RotateCcw className="w-3.5 h-3.5 mr-1" />
                                        <span>Yes, Cancel Submission</span>
                                    </Button>
                                </div>
                            </div>
                        )}

                        {useInlineReturnBox && showInlineReturnBox && onReturnTask && (
                            <div className="pt-2 border-t border-amber-200/70 dark:border-amber-800/50 space-y-2">
                                <textarea
                                    rows={2}
                                    value={inlineReturnFeedback}
                                    onChange={(e) => setInlineReturnFeedback(e.target.value)}
                                    placeholder="Explain what needs revision..."
                                    className="w-full px-3 py-2 text-xs rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)]"
                                />
                                <div className="flex justify-end gap-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setShowInlineReturnBox(false)}
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="danger"
                                        size="sm"
                                        disabled={!inlineReturnFeedback.trim() || actionProcessing}
                                        isLoading={actionProcessing}
                                        onClick={async () => {
                                            await onReturnTask(task, inlineReturnFeedback.trim());
                                            setShowInlineReturnBox(false);
                                            setInlineReturnFeedback('');
                                        }}
                                    >
                                        Confirm Return
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {isReturned && requiresReview && (
                    <div className="p-3.5 bg-rose-50 dark:bg-rose-950/20 rounded-xl border border-rose-200 dark:border-rose-900/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            <div className="space-y-0.5">
                                <p className="text-xs font-bold text-rose-900 dark:text-rose-200">
                                    Task Returned for Revision
                                </p>
                                <p className="text-[0.6875rem] text-rose-700 dark:text-rose-400">
                                    {task.review_feedback ||
                                        'Please review staff feedback, address the requested revisions, and continue work.'}
                                </p>
                            </div>
                        </div>
                        {canResubmit && onResubmitTask && (
                            <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={() => onResubmitTask(task)}
                                disabled={actionProcessing}
                                isLoading={actionProcessing}
                                className="shrink-0 text-xs"
                            >
                                <RotateCcw className="w-3.5 h-3.5 mr-1" />
                                <span>Continue Work (Resubmit)</span>
                            </Button>
                        )}
                    </div>
                )}

                {/* Task Description */}
                {task.description && (
                    <div className="space-y-1.5">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-[color:var(--muted)]">
                            Description
                        </h4>
                        <p className="text-sm text-[color:var(--text)] leading-relaxed whitespace-pre-line">
                            {task.description}
                        </p>
                    </div>
                )}

                {/* Checklist Section */}
                <div className="space-y-3 pt-4 border-t border-[color:var(--border)]">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <CheckSquare className="w-4 h-4 text-[color:var(--primary)] shrink-0" />
                            <h4 className="text-sm font-bold text-[color:var(--text)]">
                                Task Checklist
                            </h4>
                        </div>
                        <div className="text-left sm:text-right">
                            <motion.span
                                key={completedChecklistCount}
                                initial={{ scale: 1.15 }}
                                animate={{ scale: 1 }}
                                transition={{ type: 'spring', damping: 15 }}
                                className="text-xs font-bold text-[color:var(--text)]"
                            >
                                {completedChecklistCount} / {checklistItems.length} completed
                            </motion.span>
                            <div className="w-32 h-1.5 bg-[color:var(--soft-surface)] rounded-full mt-1 overflow-hidden">
                                <motion.div
                                    className="h-full bg-emerald-500 rounded-full"
                                    initial={{ width: 0 }}
                                    animate={{ width: `${checklistPercent}%` }}
                                    transition={{ type: 'spring', stiffness: 220, damping: 26 }}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="space-y-2">
                        {checklistItems.length > 0 ? (
                            <motion.div
                                variants={staggerContainer}
                                initial="hidden"
                                animate="visible"
                                className="divide-y divide-[color:var(--border)] border border-[color:var(--border)] rounded-lg overflow-hidden bg-[color:var(--card)]"
                            >
                                <AnimatePresence mode="popLayout">
                                    {checklistItems.map((item) => (
                                        <motion.div
                                            key={item.id}
                                            variants={rowVariant}
                                            layout
                                            className={`p-3 flex items-start justify-between gap-3 transition-colors ${
                                                item.is_completed
                                                    ? 'bg-[color:var(--soft-surface)]/60'
                                                    : 'hover:bg-[color:var(--soft-surface)]/40'
                                            }`}
                                        >
                                            <div className="flex items-start gap-2.5 flex-1 min-w-0">
                                                <button
                                                    type="button"
                                                    disabled={!canInteractChecklist || !onChecklistToggle || isChecklistBusy}
                                                    onClick={() => onChecklistToggle?.(task, item)}
                                                    className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center transition-colors shrink-0 ${
                                                        item.is_completed
                                                            ? 'bg-[color:var(--primary)] border-[color:var(--primary)] text-white'
                                                            : 'border-[color:var(--border)] hover:border-[color:var(--muted)] bg-[color:var(--card)]'
                                                    } ${
                                                        canInteractChecklist && onChecklistToggle
                                                            ? 'cursor-pointer'
                                                            : 'cursor-default opacity-75'
                                                    }`}
                                                    title={
                                                        canInteractChecklist
                                                            ? item.is_completed
                                                                ? 'Mark as incomplete'
                                                                : 'Mark as complete'
                                                            : 'View only'
                                                    }
                                                >
                                                    {item.is_completed && (
                                                        <motion.div
                                                            initial={{ scale: 0 }}
                                                            animate={{ scale: 1 }}
                                                            transition={{ type: 'spring', damping: 15 }}
                                                        >
                                                            <Check className="w-3 h-3 stroke-[3]" />
                                                        </motion.div>
                                                    )}
                                                </button>

                                                {editingChecklistId === item.id ? (
                                                    <div className="flex-1 space-y-2">
                                                        <input
                                                            type="text"
                                                            value={editingChecklistContent}
                                                            onChange={(e) => setEditingChecklistContent(e.target.value)}
                                                            className="w-full px-2.5 py-1 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md focus:outline-none focus:ring-1 focus:ring-[color:var(--primary)]"
                                                            autoFocus
                                                            maxLength={500}
                                                        />
                                                        <div className="flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleSaveEditSubmit(item)}
                                                                disabled={isChecklistBusy}
                                                                className="px-2 py-0.5 rounded text-[0.6875rem] font-semibold text-white bg-[color:var(--primary)] hover:opacity-90 transition-opacity cursor-pointer"
                                                            >
                                                                Save
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setEditingChecklistId(null)}
                                                                className="px-2 py-0.5 rounded text-[0.6875rem] text-[color:var(--muted)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                                                            >
                                                                Cancel
                                                            </button>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <span
                                                        className={`text-sm leading-relaxed break-words flex-1 ${
                                                            item.is_completed
                                                                ? 'line-through text-[color:var(--muted)]'
                                                                : 'text-[color:var(--text)] font-medium'
                                                        }`}
                                                    >
                                                        {item.content}
                                                    </span>
                                                )}
                                            </div>

                                            {canInteractChecklist && editingChecklistId !== item.id && (
                                                <div className="flex items-center gap-1 shrink-0">
                                                    {onChecklistEdit && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setEditingChecklistId(item.id);
                                                                setEditingChecklistContent(item.content);
                                                            }}
                                                            className="p-1 text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] rounded transition-colors cursor-pointer"
                                                            title="Edit item"
                                                        >
                                                            <Edit3 className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                    {onChecklistDelete && (
                                                        <button
                                                            type="button"
                                                            onClick={() => onChecklistDelete(task, item)}
                                                            disabled={isChecklistBusy}
                                                            className="p-1 text-[color:var(--muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded transition-colors cursor-pointer"
                                                            title="Delete item"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </motion.div>
                                    ))}
                                </AnimatePresence>
                            </motion.div>
                        ) : (
                            <p className="text-xs text-[color:var(--muted)] py-1">
                                No checklist items created for this task yet.
                            </p>
                        )}

                        <AnimatePresence>
                            {canInteractChecklist && onChecklistAdd && (
                                <motion.form
                                    initial={{ opacity: 0, height: 0, y: -4 }}
                                    animate={{ opacity: 1, height: 'auto', y: 0 }}
                                    exit={{ opacity: 0, height: 0, y: -4 }}
                                    transition={{ type: 'spring', damping: 25, stiffness: 350 }}
                                    onSubmit={handleAddChecklistSubmit}
                                    className="pt-1.5"
                                >
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="text"
                                            value={newChecklistContent}
                                            onChange={(e) => setNewChecklistContent(e.target.value)}
                                            placeholder="Add a new checklist item..."
                                            maxLength={500}
                                            className="flex-1 px-3 py-1.5 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-lg focus:outline-none focus:border-[color:var(--primary)] focus:ring-1 focus:ring-[color:var(--primary)] placeholder:text-[color:var(--muted)]"
                                        />
                                        <Button
                                            type="submit"
                                            variant="primary"
                                            size="sm"
                                            disabled={isChecklistBusy || !newChecklistContent.trim()}
                                            isLoading={isChecklistBusy}
                                        >
                                            <Plus className="w-3.5 h-3.5 mr-1" />
                                            <span>Add Item</span>
                                        </Button>
                                    </div>
                                    {displayedChecklistError && (
                                        <p className="text-[0.6875rem] text-rose-600 mt-1 font-medium">
                                            {displayedChecklistError}
                                        </p>
                                    )}
                                </motion.form>
                            )}
                        </AnimatePresence>
                    </div>
                </div>

                {/* Evidence / MOV Section (clean borderless layout) */}
                <div className="space-y-3 pt-4 border-t border-[color:var(--border)]">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <h4 className="text-xs font-bold text-[color:var(--text)] uppercase tracking-wider flex items-center gap-1.5 flex-wrap">
                                <Paperclip className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                <span>Evidence / MOV</span>
                                {requiresReview && (
                                    <>
                                        <span className="text-rose-500 font-bold">*</span>
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[0.625rem] font-semibold tracking-normal normal-case bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60">
                                            Required
                                        </span>
                                    </>
                                )}
                            </h4>
                            <p className="text-xs text-[color:var(--muted)] mt-0.5">
                                {requiresReview
                                    ? 'Supporting evidence (MOV) is required before submitting this task for staff review.'
                                    : 'Attach supporting evidence or MOV files for this task.'}
                            </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            {evidences.length > 0 && (
                                <span className="text-xs font-semibold text-[color:var(--muted)]">
                                    {evidences.length} {evidences.length === 1 ? 'file' : 'files'}
                                </span>
                            )}
                            {canUploadEvidence && onEvidenceUpload && !evidenceFile && (
                                <label
                                    htmlFor={`task-evidence-file-input-${task.id}`}
                                    title="Allowed formats: PDF, Word, Excel, PNG, JPG, TXT, ZIP (max 10MB)"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] hover:border-[color:var(--primary)] text-xs font-semibold text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors cursor-pointer"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Attach File</span>
                                </label>
                            )}
                        </div>
                    </div>

                    {canUploadEvidence && onEvidenceUpload && (
                        <>
                            <input
                                ref={fileInputRef}
                                id={`task-evidence-file-input-${task.id}`}
                                type="file"
                                onChange={(e) => {
                                    setEvidenceFile(e.target.files?.[0] ?? null);
                                    setLocalEvidenceError(null);
                                }}
                                className="sr-only"
                                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.txt,.xls,.xlsx,.zip"
                            />
                            {evidenceFile && (
                                <form onSubmit={handleUploadSubmit} className="space-y-1.5">
                                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                        <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-xs font-medium text-[color:var(--text)] max-w-[240px]">
                                            <FileText className="w-3.5 h-3.5 text-[color:var(--primary)] shrink-0" />
                                            <span className="truncate" title={evidenceFile.name}>
                                                {evidenceFile.name}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={clearSelectedEvidence}
                                                className="text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer shrink-0"
                                                title="Remove selected file"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                        <input
                                            type="text"
                                            value={evidenceRemarks}
                                            onChange={(e) => setEvidenceRemarks(e.target.value)}
                                            placeholder="Remarks (optional)..."
                                            maxLength={500}
                                            className="flex-1 px-3 py-1.5 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-lg focus:outline-none focus:border-[color:var(--primary)] focus:ring-1 focus:ring-[color:var(--primary)] placeholder:text-[color:var(--muted)]"
                                        />
                                        <Button
                                            type="submit"
                                            variant="primary"
                                            size="sm"
                                            disabled={isEvidenceBusy}
                                            isLoading={isEvidenceBusy}
                                            className="shrink-0"
                                        >
                                            <Upload className="w-3.5 h-3.5 mr-1" />
                                            <span>Upload</span>
                                        </Button>
                                    </div>
                                    <p className="text-[0.6875rem] text-[color:var(--muted)]">
                                        PDF, Word, Excel, PNG, JPG, TXT, ZIP (max 10MB).
                                    </p>
                                </form>
                            )}
                            {evidenceSuccess && (
                                <p className="text-xs text-emerald-600 font-medium">{evidenceSuccess}</p>
                            )}
                            {displayedEvidenceError && (
                                <p className="text-xs text-rose-600 font-medium">{displayedEvidenceError}</p>
                            )}
                        </>
                    )}

                    {evidences.length > 0 ? (
                        <div className="divide-y divide-[color:var(--border)] border border-[color:var(--border)] rounded-lg overflow-hidden bg-[color:var(--card)]">
                            {evidences.map((ev) => (
                                <div
                                    key={ev.id}
                                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[color:var(--soft-surface)]/40 transition-colors"
                                >
                                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                        <FileText className="w-4 h-4 text-[color:var(--primary)] shrink-0 mt-0.5" />
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <a
                                                    href={ev.download_url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-sm font-medium text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors truncate max-w-xs sm:max-w-md cursor-pointer"
                                                    title={ev.original_name}
                                                >
                                                    {ev.original_name}
                                                </a>
                                                {ev.file_size_formatted && (
                                                    <span className="text-[0.6875rem] text-[color:var(--muted)]">
                                                        {ev.file_size_formatted}
                                                    </span>
                                                )}
                                            </div>
                                            {ev.remarks && (
                                                <p className="text-xs text-[color:var(--muted)] italic mt-0.5">
                                                    "{ev.remarks}"
                                                </p>
                                            )}
                                            {(ev.uploader || ev.uploaded_at) && (
                                                <div className="flex items-center gap-2.5 text-[0.6875rem] text-[color:var(--muted)] mt-0.5 flex-wrap">
                                                    {ev.uploader && <span>{ev.uploader.name}</span>}
                                                    {ev.uploaded_at && <span>{ev.uploaded_at}</span>}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <a
                                            href={ev.download_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[color:var(--text)] bg-[color:var(--soft-surface)] hover:bg-[color:var(--border)]/50 rounded-md transition-colors cursor-pointer"
                                            title="Download / View evidence file"
                                        >
                                            <Download className="w-3.5 h-3.5" />
                                            <span>Download</span>
                                        </a>
                                        {ev.can?.delete && onEvidenceDelete && (
                                            <button
                                                type="button"
                                                onClick={() => onEvidenceDelete(task, ev)}
                                                className="p-1.5 text-[color:var(--muted)] hover:text-rose-600 rounded transition-colors cursor-pointer"
                                                title="Delete evidence"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-xs text-[color:var(--muted)]">No evidence uploaded yet.</p>
                    )}
                </div>

                {/* Bottom Reopen Completed Task Strip (placed at bottom so primary task details appear first) */}
                {isCompleted && !requiresReview && canUpdateStatus && isAssignedToViewer && onStatusChange && (
                    <div className="pt-3 border-t border-[color:var(--border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                        {confirmReopen ? (
                            <>
                                <div className="space-y-0.5">
                                    <p className="text-xs font-semibold text-[color:var(--text)]">
                                        Move this task back to In Progress?
                                    </p>
                                    <p className="text-xs text-[color:var(--muted)]">
                                        Confirm if you marked this task completed by mistake or still have work to finish.
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setConfirmReopen(false)}
                                        disabled={statusUpdating}
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        isLoading={statusUpdating}
                                        disabled={statusUpdating}
                                        onClick={handleConfirmReopen}
                                    >
                                        <RotateCcw className="w-3.5 h-3.5 mr-1" />
                                        <span>Yes, Move to In Progress</span>
                                    </Button>
                                </div>
                            </>
                        ) : (
                            <>
                                <span className="text-xs text-[color:var(--muted)]">
                                    Marked completed by mistake or need to continue working?
                                </span>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="shrink-0 text-xs"
                                    onClick={() => setConfirmReopen(true)}
                                >
                                    <RotateCcw className="w-3.5 h-3.5 mr-1" />
                                    <span>Reopen to In Progress</span>
                                </Button>
                            </>
                        )}
                    </div>
                )}

                {localActionError && (
                    <div
                        role="alert"
                        className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-300 flex items-start justify-between gap-2"
                    >
                        <div className="flex items-start gap-2 min-w-0">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{localActionError}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setLocalActionError(null)}
                            aria-label="Dismiss error"
                            className="text-rose-500 hover:text-rose-700 cursor-pointer shrink-0"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </div>
                )}

                {/* Modal Footer */}
                <div className="pt-3 border-t border-[color:var(--border)] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                        {task.can?.delete && onDeleteTask && (
                            <button
                                type="button"
                                onClick={() => onDeleteTask(task)}
                                className="inline-flex items-center gap-1 text-xs text-rose-600 hover:text-rose-700 cursor-pointer"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete Task</span>
                            </button>
                        )}
                        {deliverableHref && (
                            <Link
                                href={deliverableHref}
                                onClick={() => onNavigateDeliverable?.()}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[color:var(--muted)] hover:text-[color:var(--primary)] transition-colors"
                            >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Open Deliverable</span>
                            </Link>
                        )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap justify-end">
                        {task.can?.sendReminder && task.status !== 'Completed' && onSendReminder && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={reminderProcessing || actionProcessing}
                                isLoading={reminderProcessing}
                                onClick={() => onSendReminder(task)}
                                title="Send reminder notification to task assignees"
                            >
                                <Bell className="w-3.5 h-3.5 mr-1.5" />
                                <span>Send Reminder</span>
                            </Button>
                        )}
                        {task.can?.update && task.can?.delete && onEditTask && (
                            <Button type="button" variant="outline" size="sm" onClick={() => onEditTask(task)}>
                                <Edit3 className="w-3.5 h-3.5 mr-1" />
                                <span>Edit Task</span>
                            </Button>
                        )}

                        {(task.status === 'To Do' || task.status === 'In Progress') &&
                            !requiresReview &&
                            canUpdateStatus &&
                            isAssignedToViewer &&
                            onStatusChange && (
                                <Button
                                    type="button"
                                    variant="primary"
                                    size="sm"
                                    disabled={statusUpdating}
                                    isLoading={statusUpdating}
                                    title={
                                        hasIncompleteChecklist
                                            ? 'Complete all subtasks above before marking Completed'
                                            : 'Mark task as Completed'
                                    }
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 disabled:cursor-not-allowed"
                                    onClick={() => {
                                        if (hasIncompleteChecklist) {
                                            setLocalActionError('Complete all subtasks above before marking this task Completed.');
                                            return;
                                        }
                                        setLocalActionError(null);
                                        onStatusChange(task, 'Completed');
                                    }}
                                >
                                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                    <span>Mark as Completed</span>
                                </Button>
                            )}

                        {canSubmitReview && onSubmitForReview && (
                            <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={actionProcessing}
                                isLoading={actionProcessing}
                                title={
                                    hasIncompleteChecklist && evidences.length === 0
                                        ? 'Complete all subtasks and attach at least 1 Evidence / MOV file before submitting'
                                        : hasIncompleteChecklist
                                          ? 'Complete all subtasks above before submitting for review'
                                          : evidences.length === 0
                                            ? 'Attach at least 1 Evidence / MOV file above before submitting'
                                            : 'Submit task for Committee Chair review'
                                }
                                onClick={() => {
                                    if (hasIncompleteChecklist && evidences.length === 0) {
                                        setLocalActionError(
                                            'Complete all subtasks and attach at least 1 Evidence / MOV file before submitting for review.'
                                        );
                                        return;
                                    }
                                    if (hasIncompleteChecklist) {
                                        setLocalActionError('Complete all subtasks before submitting for review.');
                                        return;
                                    }
                                    if (evidences.length === 0) {
                                        setLocalActionError('Attach at least 1 Evidence / MOV file before submitting for review.');
                                        return;
                                    }
                                    setLocalActionError(null);
                                    onSubmitForReview(task);
                                }}
                            >
                                <Send className="w-3.5 h-3.5 mr-1.5" />
                                <span>Submit for Review</span>
                            </Button>
                        )}

                        <Button type="button" variant="secondary" size="sm" onClick={onClose}>
                            Close
                        </Button>
                    </div>
                </div>
            </div>
        </Modal>
    );
};

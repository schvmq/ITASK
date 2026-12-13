import React, { useState, useEffect, useMemo } from 'react';
import { Head, Link, useForm, router } from '@inertiajs/react';
import axios from 'axios';
import { motion, AnimatePresence } from 'motion/react';
import { staggerContainer, rowVariant } from '@/animations';
import { AppLayout } from '@/Layouts/AppLayout';
import { Badge } from '@/Components/Badge';
import { Card } from '@/Components/Card';
import { EmptyState } from '@/Components/EmptyState';
import { FilterPopover } from '@/Components/FilterPopover';
import { Modal } from '@/Components/Modal';
import { Pagination } from '@/Components/Pagination';
import { FormField } from '@/Components/FormField';
import { Label } from '@/Components/Label';
import { InputError } from '@/Components/InputError';
import { Button } from '@/Components/Button';
import { TaskDetailsModal, type TaskDetailsData } from '@/Components/Tasks/TaskDetailsModal';
import { InlineAssigneePopover } from '@/Components/Tasks/InlineAssigneePopover';
import { SkillRequirementPicker, type SkillCategoryOption } from '@/Components/Skills/SkillRequirementPicker';
import { getProgressBarGradient } from '@/lib/progress';
import { sortByStatusPriority } from '@/lib/filters';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/Components/ui/dropdown-menu';
import {
    Bell,
    Calendar,
    Check,
    CheckCircle2,
    CheckSquare,
    CircleDot,
    Clock,
    Download,
    Edit3,
    FileText,
    Flag,
    ListTodo,
    MoreHorizontal,
    Paperclip,
    Plus,
    RotateCcw,
    Search,
    Send,
    Shield,
    Trash2,
    Upload,
    User,
    UserPlus,
    AlertTriangle,
    X,
} from 'lucide-react';

interface AssigneeItem {
    id: number;
    name: string;
    email: string;
}

export interface ChecklistItemData {
    id: string;
    content: string;
    is_completed: boolean;
    order: number;
}

export type TaskStatus = 'To Do' | 'In Progress' | 'Under Review' | 'Completed' | 'Returned';

export interface TaskEvidenceData {
    id: string;
    original_name: string;
    file_size: number;
    file_size_formatted: string;
    mime_type: string;
    remarks: string | null;
    uploaded_at: string | null;
    uploader: {
        id: number;
        name: string;
    } | null;
    download_url: string;
    can: {
        delete: boolean;
    };
}

export interface TaskItem {
    id: string;
    title: string;
    description: string | null;
    status: TaskStatus;
    priority?: string;
    requires_review?: boolean;
    started_at?: string | null;
    started_at_date?: string | null;
    due_date: string | null;
    due_date_raw: string | null;
    assignee: AssigneeItem | null;
    assignees?: AssigneeItem[];
    is_assigned_to_me?: boolean;
    required_skill_ids?: number[];
    checklist_items: ChecklistItemData[];
    evidences?: TaskEvidenceData[];
    can: {
        update: boolean;
        editDetails?: boolean;
        delete: boolean;
        updateStatus?: boolean;
        manageChecklist?: boolean;
        submitReview?: boolean;
        withdrawReview?: boolean;
        review?: boolean;
        resubmit?: boolean;
        uploadEvidence?: boolean;
    };
}

export interface ActivityData {
    id: string;
    title: string;
    description: string | null;
    status: 'To Do' | 'In Progress' | 'Under Review' | 'Completed' | 'Returned' | 'Returned for Revision';
    progress?: number;
    start_date: string | null;
    start_date_raw: string | null;
    due_date: string | null;
    due_date_raw: string | null;
    submission_notes?: string | null;
    review_feedback?: string | null;
    reviewed_at?: string | null;
    reviewed_at_raw?: string | null;
    created_at: string | null;
    required_skill_ids?: number[];
    creator: {
        id: number;
        name: string;
        email: string;
    } | null;
    reviewer?: {
        id: number;
        name: string;
        email: string;
    } | null;
    can: {
        update: boolean;
        editDetails?: boolean;
        delete: boolean;
        createTask: boolean;
        submit?: boolean;
        review?: boolean;
        sendReminder?: boolean;
    };
    tasks: TaskItem[];
}

export interface EligibleAssignee {
    id: number;
    name: string;
    email: string;
    role: string;
}

export interface ActivityShowProps {
    project: {
        id: string;
        title: string;
        status: string;
    };
    committee: {
        id: string;
        name: string;
        head: AssigneeItem | null;
    };
    activity: ActivityData;
    eligibleAssignees: EligibleAssignee[];
    skillCatalog?: SkillCategoryOption[];
}

export default function ActivityShow({
    project,
    committee,
    activity,
    eligibleAssignees = [],
    skillCatalog = [],
}: ActivityShowProps) {
    // Inline Add Task + Modals state
    const [isInlineAddingTask, setIsInlineAddingTask] = useState(false);
    const [showInlineTaskExtras, setShowInlineTaskExtras] = useState(false);
    const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
    const [deletingTask, setDeletingTask] = useState<TaskItem | null>(null);
    const [viewingTask, setViewingTask] = useState<TaskItem | null>(null);
    const [isEditActivityModalOpen, setIsEditActivityModalOpen] = useState(false);
    const [isDeleteActivityModalOpen, setIsDeleteActivityModalOpen] = useState(false);
    const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
    const [isReviewCompleteModalOpen, setIsReviewCompleteModalOpen] = useState(false);
    const [isReviewReturnModalOpen, setIsReviewReturnModalOpen] = useState(false);
    const [actionProcessing, setActionProcessing] = useState(false);
    const [statusUpdatingTaskId, setStatusUpdatingTaskId] = useState<string | null>(null);

    // Task Review Modals state
    const [submittingTask, setSubmittingTask] = useState<TaskItem | null>(null);
    const [submittingTaskNotes, setSubmittingTaskNotes] = useState('');
    const [approvingTask, setApprovingTask] = useState<TaskItem | null>(null);
    const [returningTask, setReturningTask] = useState<TaskItem | null>(null);
    const [returningTaskFeedback, setReturningTaskFeedback] = useState('');
    const [taskActionProcessing, setTaskActionProcessing] = useState(false);
    const [taskActionError, setTaskActionError] = useState<string | null>(null);

    // Checklist & confirmation state
    const [checklistProcessing, setChecklistProcessing] = useState(false);
    const [checklistError, setChecklistError] = useState<string | null>(null);
    const [deletingChecklistItem, setDeletingChecklistItem] = useState<ChecklistItemData | null>(null);
    const [confirmingReopenTask, setConfirmingReopenTask] = useState<TaskItem | null>(null);

    // Evidence interaction state
    const [evidenceProcessing, setEvidenceProcessing] = useState(false);
    const [evidenceError, setEvidenceError] = useState<string | null>(null);
    const [evidenceSuccess, setEvidenceSuccess] = useState<string | null>(null);
    const [deletingEvidence, setDeletingEvidence] = useState<{ task: TaskItem; evidence: TaskEvidenceData } | null>(null);
    const [deletingEvidenceProcessing, setDeletingEvidenceProcessing] = useState(false);

    const [tasksList, setTasksList] = useState<TaskItem[]>(activity.tasks);

    // Sync tasksList and viewingTask with incoming activity props when tasks change
    useEffect(() => {
        setTasksList(activity.tasks);
        if (viewingTask) {
            const fresh = activity.tasks.find((t) => String(t.id) === String(viewingTask.id));
            if (fresh) {
                setViewingTask(fresh);
            }
        }
    }, [activity.tasks]);

    const updateTaskChecklistLocally = (
        taskId: string | number,
        updater: (items: ChecklistItemData[]) => ChecklistItemData[]
    ) => {
        setTasksList((prev) =>
            prev.map((t) =>
                String(t.id) === String(taskId)
                    ? { ...t, checklist_items: updater(t.checklist_items || []) }
                    : t
            )
        );
        setViewingTask((prev) =>
            prev && String(prev.id) === String(taskId)
                ? { ...prev, checklist_items: updater(prev.checklist_items || []) }
                : prev
        );
    };

    const syncTaskStatusLocally = (taskId: string | number, nextStatus: TaskStatus) => {
        setTasksList((prev) =>
            prev.map((t) =>
                String(t.id) === String(taskId)
                    ? { ...t, status: nextStatus, is_completed: nextStatus === 'Completed' }
                    : t
            )
        );
        setViewingTask((prev) =>
            prev && String(prev.id) === String(taskId)
                ? { ...prev, status: nextStatus, is_completed: nextStatus === 'Completed' }
                : prev
        );
    };

    // Reset evidence form state when switching tasks
    useEffect(() => {
        setEvidenceError(null);
        setEvidenceSuccess(null);
        setChecklistError(null);
    }, [viewingTask?.id]);

    // Create Task Form
    const {
        data: taskData,
        setData: setTaskData,
        post: submitCreateTask,
        processing: taskProcessing,
        errors: taskErrors,
        setError: setTaskErrors,
        reset: resetTaskForm,
        clearErrors: clearTaskErrors,
    } = useForm({
        title: '',
        description: '',
        due_date: '',
        status: 'To Do' as TaskStatus,
        priority: 'Medium' as 'Low' | 'Medium' | 'High',
        requires_review: false,
        assigned_to: '',
        assignee_ids: [] as number[],
        required_skill_ids: [] as number[],
    });

    // Edit Task Form
    const {
        data: editTaskData,
        setData: setEditTaskData,
        patch: submitEditTask,
        processing: editTaskProcessing,
        errors: editTaskErrors,
        setError: setEditTaskErrors,
        clearErrors: clearEditTaskErrors,
    } = useForm({
        title: '',
        description: '',
        due_date: '',
        status: 'To Do' as TaskStatus,
        priority: 'Medium' as 'Low' | 'Medium' | 'High',
        requires_review: false,
        assigned_to: '',
        assignee_ids: [] as number[],
        required_skill_ids: [] as number[],
    });

    // Edit Activity Form
    const {
        data: editActivityData,
        setData: setEditActivityData,
        patch: submitEditActivity,
        processing: editActivityProcessing,
        errors: editActivityErrors,
        clearErrors: clearEditActivityErrors,
    } = useForm({
        title: activity.title,
        description: activity.description ?? '',
        start_date: activity.start_date_raw ?? '',
        due_date: activity.due_date_raw ?? '',
        status: activity.status,
        required_skill_ids: (activity.required_skill_ids ?? []) as number[],
    });

    // Submit Activity Form
    const {
        data: submitData,
        setData: setSubmitData,
        post: postSubmitActivity,
        processing: submitProcessing,
        errors: submitErrors,
        clearErrors: clearSubmitErrors,
    } = useForm({
        submission_notes: activity.submission_notes ?? '',
    });

    // Review Activity Form
    const {
        data: reviewData,
        setData: setReviewData,
        post: postReviewActivity,
        processing: reviewProcessing,
        errors: reviewErrors,
        reset: resetReviewForm,
        clearErrors: clearReviewErrors,
    } = useForm({
        action: 'complete' as 'complete' | 'return_for_revision',
        review_feedback: '',
    });

    // Send Activity Reminder Form
    const [isReminderModalOpen, setIsReminderModalOpen] = useState(false);
    const [reminderServerError, setReminderServerError] = useState<string | null>(null);
    const {
        data: reminderData,
        setData: setReminderData,
        post: postReminder,
        processing: reminderProcessing,
        errors: reminderErrors,
        reset: resetReminderForm,
        clearErrors: clearReminderErrors,
    } = useForm({
        message: '',
    });

    const handleOpenReminderModal = () => {
        clearReminderErrors();
        setReminderServerError(null);
        resetReminderForm();
        setIsReminderModalOpen(true);
    };

    // Auto-open reminder modal if requested via URL query (?remind=1)
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            if (params.get('remind') === '1' && activity.can?.sendReminder) {
                handleOpenReminderModal();
            }
        }
    }, [activity.can?.sendReminder]);

    const handleSendReminderSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setReminderServerError(null);
        postReminder(
            `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/remind`,
            {
                preserveScroll: true,
                onSuccess: () => {
                    setIsReminderModalOpen(false);
                    resetReminderForm();
                    setReminderServerError(null);
                },
                onError: (errs) => {
                    if (errs && typeof errs === 'object' && 'error' in errs) {
                        setReminderServerError(String(errs.error));
                    }
                },
            }
        );
    };

    const handleOpenCreateTask = () => {
        resetTaskForm();
        clearTaskErrors();
        setTaskData({
            title: '',
            description: '',
            due_date: '',
            status: 'To Do',
            priority: 'Medium',
            requires_review: false,
            assigned_to: '',
            assignee_ids: [],
            required_skill_ids: [],
        });
        setShowInlineTaskExtras(false);
        setIsInlineAddingTask(true);
    };

    const handleCreateTaskSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        submitCreateTask(
            `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks`,
            {
                preserveScroll: true,
                onSuccess: () => {
                    setIsInlineAddingTask(false);
                    setShowInlineTaskExtras(false);
                    resetTaskForm();
                },
            }
        );
    };

    const handleOpenEditTask = (task: TaskItem) => {
        clearEditTaskErrors();
        setEditingTask(task);
        const currentIds =
            task.assignees && task.assignees.length > 0
                ? task.assignees.map((u) => u.id)
                : task.assignee
                    ? [task.assignee.id]
                    : [];
        setEditTaskData({
            title: task.title,
            description: task.description ?? '',
            due_date: task.due_date_raw ?? '',
            status: task.status,
            requires_review: task.requires_review ?? false,
            assigned_to: currentIds[0] ? String(currentIds[0]) : '',
            assignee_ids: currentIds,
            required_skill_ids: task.required_skill_ids ?? [],
        });
    };

    const handleEditTaskSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingTask) return;
        if (
            !editTaskData.assigned_to &&
            (!editTaskData.assignee_ids || editTaskData.assignee_ids.length === 0)
        ) {
            setEditTaskErrors('assigned_to', 'Please select at least one assigned member for this task.');
            return;
        }

        submitEditTask(
            `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${editingTask.id}`,
            {
                onSuccess: () => {
                    setEditingTask(null);
                },
            }
        );
    };

    const handleInlineTaskAssigneesChange = (task: TaskItem, nextIds: number[]): Promise<void> => {
        setStatusUpdatingTaskId(task.id);
        return new Promise((resolve) => {
            router.patch(
                `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${task.id}`,
                {
                    assigned_to: nextIds[0] ?? null,
                    assignee_ids: nextIds,
                },
                {
                    preserveScroll: true,
                    onFinish: () => {
                        setStatusUpdatingTaskId(null);
                        resolve();
                    },
                }
            );
        });
    };

    const handleDeleteTaskConfirm = () => {
        if (!deletingTask) return;

        setActionProcessing(true);
        router.delete(
            `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${deletingTask.id}`,
            {
                onFinish: () => setActionProcessing(false),
                onSuccess: () => {
                    setDeletingTask(null);
                },
            }
        );
    };

    const handleTaskStatusChange = (
        task: TaskItem,
        newStatus: TaskItem['status'],
        confirmedReopen = false
    ) => {
        if (task.status === newStatus) return;

        if (
            task.status === 'Completed' &&
            newStatus === 'In Progress' &&
            !task.requires_review &&
            !confirmedReopen
        ) {
            setConfirmingReopenTask(task);
            return;
        }

        if (viewingTask && viewingTask.id === task.id) {
            setViewingTask({ ...viewingTask, status: newStatus });
        }

        setStatusUpdatingTaskId(task.id);
        router.patch(
            `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${task.id}`,
            { status: newStatus },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setConfirmingReopenTask(null);
                },
                onFinish: () => setStatusUpdatingTaskId(null),
            }
        );
    };

    // Task Review Handlers
    const handleOpenSubmitTaskReview = (task: TaskItem) => {
        setSubmittingTask(task);
        setSubmittingTaskNotes('');
        setTaskActionError(null);
    };

    const handleSubmitTaskReview = (e: React.FormEvent) => {
        e.preventDefault();
        if (!submittingTask) return;

        setTaskActionProcessing(true);
        setTaskActionError(null);
        router.post(
            `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${submittingTask.id}/submit`,
            { submission_notes: submittingTaskNotes },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setSubmittingTask(null);
                    setSubmittingTaskNotes('');
                },
                onError: (errors) => {
                    const first = Object.values(errors)[0];
                    if (first) setTaskActionError(String(first));
                },
                onFinish: () => setTaskActionProcessing(false),
            }
        );
    };

    const handleOpenApproveTask = (task: TaskItem) => {
        setApprovingTask(task);
        setTaskActionError(null);
    };

    const handleApproveTask = (e: React.FormEvent) => {
        e.preventDefault();
        if (!approvingTask) return;

        setTaskActionProcessing(true);
        setTaskActionError(null);
        router.post(
            `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${approvingTask.id}/approve`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    setApprovingTask(null);
                },
                onError: (errors) => {
                    const first = Object.values(errors)[0];
                    if (first) setTaskActionError(String(first));
                },
                onFinish: () => setTaskActionProcessing(false),
            }
        );
    };

    const handleOpenReturnTask = (task: TaskItem) => {
        setReturningTask(task);
        setReturningTaskFeedback('');
        setTaskActionError(null);
    };

    const handleReturnTask = (e: React.FormEvent) => {
        e.preventDefault();
        if (!returningTask) return;

        setTaskActionProcessing(true);
        setTaskActionError(null);
        router.post(
            `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${returningTask.id}/return`,
            { review_feedback: returningTaskFeedback },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setReturningTask(null);
                    setReturningTaskFeedback('');
                },
                onError: (errors) => {
                    const first = Object.values(errors)[0];
                    if (first) setTaskActionError(String(first));
                },
                onFinish: () => setTaskActionProcessing(false),
            }
        );
    };

    const handleResubmitTask = (task: TaskItem) => {
        setTaskActionProcessing(true);
        router.post(
            `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${task.id}/resubmit`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setTaskActionProcessing(false),
            }
        );
    };

    const handleWithdrawTaskReview = (task: TaskItem) => {
        setTaskActionProcessing(true);
        setTaskActionError(null);
        router.post(
            `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${task.id}/withdraw-review`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    syncTaskStatusLocally(task.id, 'In Progress');
                },
                onError: (errors) => {
                    const first = Object.values(errors)[0];
                    if (first) setTaskActionError(String(first));
                },
                onFinish: () => setTaskActionProcessing(false),
            }
        );
    };

    const getAvailableStatusOptions = (task: TaskItem) => {
        // Staff or Leader with full update permissions:
        if (task.can.delete) {
            return ['To Do', 'In Progress', 'Under Review', 'Completed', 'Returned'] as TaskStatus[];
        }

        // Assigned Member:
        if (task.requires_review) {
            // Cannot directly mark completed or returned
            if (task.status === 'To Do' || task.status === 'In Progress') {
                return ['To Do', 'In Progress'] as TaskStatus[];
            }
            if (task.status === 'Returned') {
                return ['Returned', 'In Progress'] as TaskStatus[];
            }
            return [task.status];
        } else {
            // Normal task: can do To Do -> In Progress -> Completed, and reopen Completed -> In Progress
            if (task.status === 'Completed') {
                return ['Completed', 'In Progress'] as TaskStatus[];
            }
            return ['To Do', 'In Progress', 'Completed'] as TaskStatus[];
        }
    };

    const handleOpenEditActivity = () => {
        clearEditActivityErrors();
        setEditActivityData({
            title: activity.title,
            description: activity.description ?? '',
            start_date: activity.start_date_raw ?? '',
            due_date: activity.due_date_raw ?? '',
            status: activity.status,
            required_skill_ids: activity.required_skill_ids ?? [],
        });
        setIsEditActivityModalOpen(true);
    };

    const handleEditActivitySubmit = (e: React.FormEvent) => {
        e.preventDefault();
        submitEditActivity(
            `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}`,
            {
                onSuccess: () => {
                    setIsEditActivityModalOpen(false);
                },
            }
        );
    };

    const handleDeleteActivityConfirm = () => {
        setActionProcessing(true);
        router.delete(
            `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}`,
            {
                onFinish: () => setActionProcessing(false),
                onSuccess: () => {
                    setIsDeleteActivityModalOpen(false);
                },
            }
        );
    };

    // Checklist handlers (AJAX + optimistic updates to avoid full-page reloads)
    const handleToggleChecklist = async (task: TaskItem, item: ChecklistItemData) => {
        if (!task.can.manageChecklist) {
            setChecklistError('You do not have authorization to manage this checklist.');
            return;
        }

        const nextCompleted = !item.is_completed;
        updateTaskChecklistLocally(task.id, (items) =>
            items.map((ci) => (ci.id === item.id ? { ...ci, is_completed: nextCompleted } : ci))
        );

        setChecklistError(null);
        try {
            const res = await axios.patch(
                `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${task.id}/checklist/${item.id}`,
                { is_completed: nextCompleted }
            );
            const updatedTaskStatus = res.data?.task_status as TaskStatus | undefined;
            if (updatedTaskStatus && updatedTaskStatus !== task.status) {
                syncTaskStatusLocally(task.id, updatedTaskStatus);
                router.reload({ only: ['activity'] });
            }
        } catch (err: any) {
            updateTaskChecklistLocally(task.id, (items) =>
                items.map((ci) => (ci.id === item.id ? { ...ci, is_completed: item.is_completed } : ci))
            );
            setChecklistError(
                err?.response?.data?.message || 'Unable to update checklist item. Please check permissions.'
            );
        }
    };

    const handleAddChecklistItem = async (task: TaskItem, rawContent: string) => {
        const content = rawContent.trim();
        if (!content) {
            throw new Error('The checklist item content is required.');
        }
        if (content.length > 500) {
            throw new Error('Checklist item content cannot exceed 500 characters.');
        }

        const order = task.checklist_items ? task.checklist_items.length : 0;
        const tempId = `temp-${Date.now()}`;
        const optimisticItem: ChecklistItemData = {
            id: tempId,
            content,
            is_completed: false,
            order,
        };

        setChecklistError(null);
        setChecklistProcessing(true);
        updateTaskChecklistLocally(task.id, (items) => [...items, optimisticItem]);

        try {
            const res = await axios.post(
                `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${task.id}/checklist`,
                {
                    content,
                    is_completed: false,
                    order,
                }
            );
            const created: ChecklistItemData | undefined = res.data?.item;
            if (created) {
                updateTaskChecklistLocally(task.id, (items) =>
                    items.map((ci) => (ci.id === tempId ? created : ci))
                );
            }
            const updatedTaskStatus = res.data?.task_status as TaskStatus | undefined;
            if (updatedTaskStatus && updatedTaskStatus !== task.status) {
                syncTaskStatusLocally(task.id, updatedTaskStatus);
                router.reload({ only: ['activity'] });
            }
        } catch (err: any) {
            updateTaskChecklistLocally(task.id, (items) => items.filter((ci) => ci.id !== tempId));
            const contentErr = err?.response?.data?.errors?.content?.[0];
            const message = contentErr || err?.response?.data?.message || 'Failed to add checklist item.';
            setChecklistError(message);
            throw new Error(message);
        } finally {
            setChecklistProcessing(false);
        }
    };

    const handleSaveEditChecklist = async (task: TaskItem, item: ChecklistItemData, rawContent: string) => {
        const content = rawContent.trim();
        if (!content) {
            throw new Error('The checklist item content is required.');
        }
        if (content === item.content) {
            return;
        }

        const previousContent = item.content;
        setChecklistError(null);
        updateTaskChecklistLocally(task.id, (items) =>
            items.map((ci) => (ci.id === item.id ? { ...ci, content } : ci))
        );

        try {
            await axios.patch(
                `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${task.id}/checklist/${item.id}`,
                { content }
            );
        } catch (err: any) {
            updateTaskChecklistLocally(task.id, (items) =>
                items.map((ci) => (ci.id === item.id ? { ...ci, content: previousContent } : ci))
            );
            const contentErr = err?.response?.data?.errors?.content?.[0];
            const message = contentErr || err?.response?.data?.message || 'Failed to update checklist item.';
            setChecklistError(message);
            throw new Error(message);
        }
    };

    const handleDeleteChecklist = async (task: TaskItem, item: ChecklistItemData) => {
        const previousItems = viewingTask?.checklist_items || task.checklist_items || [];
        updateTaskChecklistLocally(task.id, (items) => items.filter((ci) => ci.id !== item.id));
        setDeletingChecklistItem(null);
        setChecklistError(null);

        try {
            await axios.delete(
                `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${task.id}/checklist/${item.id}`
            );
        } catch (err: any) {
            updateTaskChecklistLocally(task.id, () => previousItems);
            setChecklistError(err?.response?.data?.message || 'Failed to delete checklist item.');
        }
    };

    const handleUploadEvidence = (task: TaskItem, file: File, remarks: string): Promise<void> => {
        setEvidenceProcessing(true);
        setEvidenceError(null);
        setEvidenceSuccess(null);

        const formData = new FormData();
        formData.append('file', file);
        if (remarks.trim()) {
            formData.append('remarks', remarks.trim());
        }

        return new Promise((resolve, reject) => {
            router.post(
                `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${task.id}/evidence`,
                formData,
                {
                    preserveScroll: true,
                    forceFormData: true,
                    onSuccess: () => {
                        setEvidenceSuccess('Evidence uploaded successfully.');
                        resolve();
                    },
                    onError: (errs) => {
                        const message = String(
                            errs.file || errs.remarks || Object.values(errs)[0] || 'Failed to upload evidence.'
                        );
                        setEvidenceError(message);
                        reject(new Error(message));
                    },
                    onFinish: () => {
                        setEvidenceProcessing(false);
                    },
                }
            );
        });
    };

    const handleConfirmDeleteEvidence = () => {
        if (!deletingEvidence) return;
        const { task, evidence } = deletingEvidence;
        setDeletingEvidenceProcessing(true);

        router.delete(
            `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${task.id}/evidence/${evidence.id}`,
            {
                preserveScroll: true,
                onSuccess: () => {
                    setDeletingEvidence(null);
                },
                onError: (errs) => {
                    alert(Object.values(errs)[0] || 'Failed to delete evidence.');
                },
                onFinish: () => {
                    setDeletingEvidenceProcessing(false);
                },
            }
        );
    };

    const handleOpenSubmitModal = () => {
        setSubmitData('submission_notes', activity.submission_notes ?? '');
        clearSubmitErrors();
        setIsSubmitModalOpen(true);
    };

    const handleSubmitActivity = (e: React.FormEvent) => {
        e.preventDefault();
        postSubmitActivity(
            `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/submit`,
            {
                onSuccess: () => {
                    setIsSubmitModalOpen(false);
                },
            }
        );
    };

    const handleOpenReviewCompleteModal = () => {
        clearReviewErrors();
        setReviewData({
            action: 'complete',
            review_feedback: '',
        });
        setIsReviewCompleteModalOpen(true);
    };

    const handleOpenReviewReturnModal = () => {
        clearReviewErrors();
        setReviewData({
            action: 'return_for_revision',
            review_feedback: '',
        });
        setIsReviewReturnModalOpen(true);
    };

    const handleReviewSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        postReviewActivity(
            `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/review`,
            {
                onSuccess: () => {
                    setIsReviewCompleteModalOpen(false);
                    setIsReviewReturnModalOpen(false);
                    resetReviewForm();
                },
            }
        );
    };

    const getActivityStatusBadge = (status: ActivityData['status']) => {
        switch (status) {
            case 'Completed':
                return 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/40';
            case 'In Progress':
                return 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/40';
            case 'Under Review':
                return 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/40';
            case 'Returned':
            case 'Returned for Revision':
                return 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/40';
            case 'To Do':
            default:
                return 'bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
        }
    };

    const getTaskStatusBadge = (status: TaskItem['status']) => {
        switch (status) {
            case 'Completed':
                return 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/40';
            case 'In Progress':
                return 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/40';
            case 'Under Review':
                return 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/40';
            case 'Returned':
                return 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/40';
            case 'To Do':
            default:
                return 'bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
        }
    };

    const getStatusDot = (status: string) => {
        switch (status) {
            case 'Completed':
                return 'bg-emerald-500';
            case 'In Progress':
                return 'bg-blue-500';
            case 'Under Review':
                return 'bg-amber-500';
            case 'Returned':
            case 'Returned for Revision':
                return 'bg-rose-500';
            case 'To Do':
            default:
                return 'bg-slate-400';
        }
    };

    const getInitials = (name: string) =>
        name
            .split(' ')
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0].toUpperCase())
            .join('');

    const completedTasksCount = tasksList.filter((t) => t.status === 'Completed').length;
    const taskProgressPercent =
        activity.progress !== undefined
            ? Math.round(activity.progress)
            : tasksList.length > 0
            ? Math.round((completedTasksCount / tasksList.length) * 100)
            : 0;

    const deliverableDone = activity.status === 'Completed' || taskProgressPercent >= 100;
    const progressStyles = getProgressBarGradient(taskProgressPercent, deliverableDone, activity.status);

    const [taskSearchQuery, setTaskSearchQuery] = useState('');
    const [taskStatusFilter, setTaskStatusFilter] = useState<string[]>([]);
    const [taskAssigneeFilter, setTaskAssigneeFilter] = useState<string[]>([]);

    const tasksAwaitingReview = tasksList.filter((t) => t.status === 'Under Review');

    const taskFilterStatusOptions = useMemo(() => {
        const statuses: TaskStatus[] = ['Completed', 'Under Review', 'In Progress', 'Returned', 'To Do'];
        return [
            { key: 'all', label: 'All Status', count: tasksList.length },
            ...statuses.map((st) => ({
                key: st,
                label: st,
                count: tasksList.filter((t) => t.status === st).length,
            })),
        ];
    }, [tasksList]);

    const taskAssigneeOptions = useMemo(() => {
        const map = new Map<number, string>();
        eligibleAssignees.forEach((u) => map.set(u.id, u.name));
        tasksList.forEach((t) => {
            if (t.assignee) map.set(t.assignee.id, t.assignee.name);
            (t.assignees || []).forEach((u) => map.set(u.id, u.name));
        });
        return Array.from(map.entries()).map(([id, name]) => ({
            value: String(id),
            label: name,
        }));
    }, [eligibleAssignees, tasksList]);

    const filteredTasks = useMemo(() => {
        const q = taskSearchQuery.trim().toLowerCase();
        const list = tasksList.filter((task) => {
            if (taskStatusFilter.length > 0 && !taskStatusFilter.includes(task.status)) {
                return false;
            }
            if (taskAssigneeFilter.length > 0) {
                const matchesMe = taskAssigneeFilter.includes('me') && task.is_assigned_to_me;
                const isUnassigned = !task.assignee && (!task.assignees || task.assignees.length === 0);
                const matchesUnassigned = taskAssigneeFilter.includes('unassigned') && isUnassigned;
                const matchesSpecific =
                    (task.assignee !== null && taskAssigneeFilter.includes(String(task.assignee.id))) ||
                    (task.assignees || []).some((u) => taskAssigneeFilter.includes(String(u.id)));
                if (!matchesMe && !matchesUnassigned && !matchesSpecific) {
                    return false;
                }
            }
            if (q) {
                const assigneeNames =
                    task.assignees && task.assignees.length > 0
                        ? task.assignees.map((u) => u.name).join(' ')
                        : task.assignee?.name ?? '';
                const haystack = `${task.title} ${task.description ?? ''} ${assigneeNames}`.toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        });
        return sortByStatusPriority(list);
    }, [tasksList, taskStatusFilter, taskAssigneeFilter, taskSearchQuery]);

    const [tasksPage, setTasksPage] = useState(1);
    const [tasksPageSize, setTasksPageSize] = useState(5);

    useEffect(() => {
        setTasksPage(1);
    }, [taskStatusFilter, taskAssigneeFilter, taskSearchQuery]);

    const totalFilteredTasks = filteredTasks.length;
    const totalTasksPages = Math.max(1, Math.ceil(totalFilteredTasks / tasksPageSize));
    const safeTasksPage = Math.min(tasksPage, totalTasksPages);
    const paginatedTasks = useMemo(() => {
        const start = (safeTasksPage - 1) * tasksPageSize;
        return filteredTasks.slice(start, start + tasksPageSize);
    }, [filteredTasks, safeTasksPage, tasksPageSize]);

    const hasMyTasks = tasksList.some((t) => t.is_assigned_to_me);
    const hasReviewRequiredTasks = tasksList.some((t) => Boolean(t.requires_review));
    const showOverflowMenu = Boolean(
        activity.can.createTask ||
            activity.can.sendReminder ||
            activity.can.update ||
            activity.can.delete
    );

    const allTasksCompleted = tasksList.length > 0 && completedTasksCount === tasksList.length;
    const incompleteTasksCount = Math.max(0, tasksList.length - completedTasksCount);
    const deliverableCompletionBlockReason =
        tasksList.length === 0
            ? 'Add and complete at least one task before submitting or marking this deliverable Completed.'
            : incompleteTasksCount > 0
              ? `All tasks under this deliverable must be Completed first (${incompleteTasksCount} still incomplete).`
              : null;

    return (
        <AppLayout
            hidePageHeadingBanner={true}
            hideNavigationChrome={true}
            currentProject={{
                id: project.id,
                title: project.title,
                status: project.status,
            }}
            breadcrumbs={[
                { label: 'Events', href: '/projects' },
                { label: project.title, href: `/projects/${project.id}` },
                { label: committee.name, href: `/projects/${project.id}/committees/${committee.id}` },
                { label: activity.title },
            ]}
        >
            <Head title={`${activity.title} — ${committee.name}`} />

            <div className="-mx-4 sm:-mx-6 -mt-6">
                {/* ── Edge-to-Edge Workspace Header (consistent with Event & Committee views) ── */}
                <div className="bg-[color:var(--card)] border-b border-[color:var(--border)]">
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-3 space-y-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                            <div className="space-y-1.5 min-w-0 flex-1">
                                <div className="flex items-center gap-2.5 flex-wrap">
                                    <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-snug">
                                        {activity.title}
                                    </h1>
                                    {activity.status !== 'To Do' && (
                                        <span
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold border shrink-0 ${getActivityStatusBadge(
                                                activity.status
                                            )}`}
                                        >
                                            <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(activity.status)}`} />
                                            <span>{activity.status}</span>
                                        </span>
                                    )}
                                </div>

                                <div className="flex items-center gap-x-2.5 gap-y-1 text-sm text-slate-500 dark:text-slate-400 flex-wrap">
                                    {committee.head ? (
                                        <div className="flex items-center gap-1.5 font-medium text-[color:var(--text)]">
                                            <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-bold text-[0.625rem] flex items-center justify-center shrink-0">
                                                {getInitials(committee.head.name)}
                                            </span>
                                            <span>{committee.head.name}</span>
                                            <span className="text-slate-500 dark:text-slate-400 font-normal">(Committee Chair)</span>
                                        </div>
                                    ) : (
                                        <div>
                                            <span>Committee: </span>
                                            <span className="font-semibold text-[color:var(--text)]">{committee.name}</span>
                                        </div>
                                    )}
                                    <span className="text-slate-300 dark:text-slate-600">•</span>
                                    <div>
                                        <span>Tasks: </span>
                                        <span className="font-semibold text-[color:var(--text)]">{tasksList.length}</span>
                                    </div>
                                    {activity.start_date && (
                                        <>
                                            <span className="text-slate-300 dark:text-slate-600">•</span>
                                            <div>
                                                <span>Start: </span>
                                                <span className="font-semibold text-[color:var(--text)]">{activity.start_date}</span>
                                            </div>
                                        </>
                                    )}
                                    {activity.due_date && (
                                        <>
                                            <span className="text-slate-300 dark:text-slate-600">•</span>
                                            <div className="inline-flex items-center gap-1.5">
                                                <Clock className="w-4 h-4 shrink-0" />
                                                <span>Deadline: </span>
                                                <span className="font-semibold text-[color:var(--text)]">{activity.due_date}</span>
                                            </div>
                                        </>
                                    )}
                                </div>

                                {activity.description && (
                                    <p className="text-sm text-[color:var(--muted)] leading-relaxed max-w-3xl whitespace-pre-line pt-0.5">
                                        {activity.description}
                                    </p>
                                )}
                            </div>

                            {/* Contextual Overflow Menu (•••) */}
                            <div className="flex items-center gap-2 shrink-0 self-start">
                                {(showOverflowMenu || true) && (
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <button
                                                type="button"
                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-[color:var(--card)] text-slate-600 dark:text-slate-300 hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                                                aria-label="Deliverable actions"
                                            >
                                                <MoreHorizontal className="w-4 h-4" />
                                            </button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent
                                            align="end"
                                            className="w-56 bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] shadow-lg rounded-xl p-1 z-50"
                                        >
                                            {activity.can.createTask && (
                                                <DropdownMenuItem
                                                    onClick={handleOpenCreateTask}
                                                    className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2"
                                                >
                                                    <Plus className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                    <span>Add Task</span>
                                                </DropdownMenuItem>
                                            )}
                                            <DropdownMenuItem
                                                onClick={() => router.visit(`/projects/${project.id}/timeline`)}
                                                className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2"
                                            >
                                                <Calendar className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                <span>View in Gantt Timeline</span>
                                            </DropdownMenuItem>
                                            {activity.can.sendReminder && (
                                                <DropdownMenuItem
                                                    onClick={handleOpenReminderModal}
                                                    className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2"
                                                >
                                                    <Bell className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                    <span>Send Reminders</span>
                                                </DropdownMenuItem>
                                            )}
                                            {activity.can.update && (
                                                <DropdownMenuItem
                                                    onClick={handleOpenEditActivity}
                                                    className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2"
                                                >
                                                    <Edit3 className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                    <span>Edit Deliverable</span>
                                                </DropdownMenuItem>
                                            )}
                                            {activity.can.delete && (
                                                <>
                                                    <DropdownMenuSeparator className="my-1 border-t border-[color:var(--border)]" />
                                                    <DropdownMenuItem
                                                        onClick={() => setIsDeleteActivityModalOpen(true)}
                                                        className="cursor-pointer text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg px-2.5 py-2 flex items-center gap-2"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                                                        <span>Delete Deliverable</span>
                                                    </DropdownMenuItem>
                                                </>
                                            )}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                )}
                            </div>
                        </div>

                        {/* Compact Deliverable Progress Bar (matches Event & Committee headers) */}
                        <div className="flex items-center gap-3">
                            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                                Deliverable Progress
                            </span>
                            <div className="flex-1 max-w-sm h-1.5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden p-0">
                                <div
                                    className={`h-full rounded-full transition-all duration-300 ${progressStyles.barGradient}`}
                                    style={{ width: `${taskProgressPercent > 0 ? Math.max(3, taskProgressPercent) : 0}%` }}
                                />
                            </div>
                            <span className="text-xs font-bold text-[color:var(--text)] shrink-0">
                                {taskProgressPercent >= 100 ? '100%' : `${taskProgressPercent}%`}
                            </span>
                        </div>
                    </div>
                </div>

                {/* ── Workspace Body ── */}
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 pb-10 space-y-4">
                    {/* ── Workflow Status Banners ── */}
                    {(activity.status === 'Returned' || activity.status === 'Returned for Revision') && (
                        <div className="bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 rounded-[12px] p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                            <div className="flex items-start gap-3">
                                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200">Deliverable Returned for Revision</h3>
                                        {activity.reviewed_at && (
                                            <span className="text-xs text-rose-700 dark:text-rose-400">
                                                Reviewed on {activity.reviewed_at} {activity.reviewer ? `by ${activity.reviewer.name}` : ''}
                                            </span>
                                        )}
                                    </div>
                                    {activity.review_feedback && (
                                        <div className="mt-1 p-2.5 rounded-lg bg-[color:var(--card)] border border-rose-200 dark:border-rose-900/50 text-xs text-rose-800 dark:text-rose-300 leading-relaxed">
                                            <span className="font-semibold block mb-0.5 text-rose-900 dark:text-rose-200">Committee Chair Review Feedback:</span>
                                            {activity.review_feedback}
                                        </div>
                                    )}
                                    <p className="text-xs text-rose-700 dark:text-rose-400 pt-0.5">
                                        Revise your assigned tasks to address feedback, then resubmit when finished.
                                    </p>
                                </div>
                            </div>
                            {activity.can.submit && (
                                <Button
                                    type="button"
                                    variant="primary"
                                    size="sm"
                                    onClick={handleOpenSubmitModal}
                                    disabled={!allTasksCompleted}
                                    title={deliverableCompletionBlockReason ?? 'Resubmit Deliverable for Review'}
                                    className="shrink-0 self-start md:self-center cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                                >
                                    <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                                    <span>Resubmit Deliverable</span>
                                </Button>
                            )}
                        </div>
                    )}

                    {activity.status === 'Under Review' && (
                        <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-[12px] p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                            <div className="flex items-start gap-3">
                                <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                                <div className="space-y-1">
                                    <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">Deliverable is Under Review</h3>
                                    <p className="text-xs text-amber-700 dark:text-amber-400">
                                        This deliverable has been submitted and is awaiting verification by the Committee Chair.
                                    </p>
                                    {activity.submission_notes && (
                                        <div className="mt-1.5 p-2.5 rounded-lg bg-[color:var(--card)] border border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300">
                                            <span className="font-semibold text-amber-900 dark:text-amber-200">Submission Note: </span>
                                            {activity.submission_notes}
                                        </div>
                                    )}
                                </div>
                            </div>
                            {activity.can.review && (
                                <div className="flex items-center gap-2 shrink-0 self-start md:self-center flex-wrap">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="text-rose-700 border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                        onClick={handleOpenReviewReturnModal}
                                    >
                                        <AlertTriangle className="w-3.5 h-3.5 mr-1 text-rose-600" />
                                        <span>Return for Revision</span>
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        disabled={!allTasksCompleted}
                                        title={deliverableCompletionBlockReason ?? 'Approve and mark deliverable Completed'}
                                        className="bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                                        onClick={handleOpenReviewCompleteModal}
                                    >
                                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                        <span>Mark Completed</span>
                                    </Button>
                                </div>
                            )}
                        </div>
                    )}
                    {activity.status === 'Under Review' && activity.can.review && deliverableCompletionBlockReason && (
                        <div className="px-3 py-2 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 text-xs text-amber-800 dark:text-amber-300">
                            {deliverableCompletionBlockReason}
                        </div>
                    )}

                    {activity.status === 'Completed' && (
                        <div className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 rounded-[12px] p-4 flex items-start gap-3">
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                            <div className="space-y-0.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h3 className="text-sm font-bold text-emerald-900 dark:text-emerald-200">Deliverable Completed</h3>
                                    {activity.reviewed_at && (
                                        <span className="text-xs text-emerald-700 dark:text-emerald-400">
                                            Approved on {activity.reviewed_at} {activity.reviewer ? `by ${activity.reviewer.name}` : ''}
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-emerald-700 dark:text-emerald-400">
                                    This deliverable has been officially verified and approved as complete.
                                </p>
                                {activity.submission_notes && (
                                    <p className="text-xs text-emerald-800 dark:text-emerald-300 pt-0.5">
                                        <span className="font-semibold">Submission note: </span>
                                        {activity.submission_notes}
                                    </p>
                                )}
                            </div>
                        </div>
                    )}

                    {allTasksCompleted && activity.status === 'In Progress' && activity.can.submit && hasReviewRequiredTasks && (
                        <div className="p-4 rounded-[12px] bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                            <div className="flex items-start gap-2.5">
                                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                                <div className="space-y-0.5">
                                    <p className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                                        All {tasksList.length} Tasks Completed
                                    </p>
                                    <p className="text-xs text-emerald-800 dark:text-emerald-300">
                                        Submit this deliverable to your Committee Chair for verification and approval.
                                    </p>
                                </div>
                            </div>
                            <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={handleOpenSubmitModal}
                                className="shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                            >
                                <Send className="w-3.5 h-3.5 mr-1" />
                                <span>Submit Deliverable for Review</span>
                            </Button>
                        </div>
                    )}

                    {/* ── Committee Chair Review Queue ── */}
                    {tasksAwaitingReview.length > 0 && (
                        <div className="p-4 rounded-[12px] border border-amber-200 dark:border-amber-900/40 bg-amber-50/70 dark:bg-amber-950/20 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                                    <h4 className="text-xs font-bold text-amber-950 dark:text-amber-200 uppercase tracking-wider">
                                        Committee Chair Review Queue ({tasksAwaitingReview.length} awaiting review)
                                    </h4>
                                </div>
                                <span className="text-xs font-medium text-amber-800 dark:text-amber-300">
                                    {activity.can.review ? 'Review submitted tasks below' : 'Awaiting Committee Chair review'}
                                </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {tasksAwaitingReview.map((revTask) => {
                                    const count = revTask.checklist_items ? revTask.checklist_items.length : 0;
                                    const done = revTask.checklist_items ? revTask.checklist_items.filter((i) => i.is_completed).length : 0;

                                    return (
                                        <div
                                            key={revTask.id}
                                            className="p-3 bg-[color:var(--card)] rounded-[10px] border border-amber-200 dark:border-amber-900/40 flex flex-col justify-between space-y-2.5"
                                        >
                                            <div className="space-y-1">
                                                <div className="flex items-start justify-between gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => setViewingTask(revTask)}
                                                        className="text-xs font-bold text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors text-left line-clamp-1 cursor-pointer"
                                                    >
                                                        {revTask.title}
                                                    </button>
                                                    <Badge variant="soft">Review Required</Badge>
                                                </div>
                                                <div className="flex items-center gap-2 text-xs text-[color:var(--muted)] flex-wrap">
                                                    <span>{revTask.assignee ? revTask.assignee.name : 'Unassigned'}</span>
                                                    {revTask.due_date && (
                                                        <>
                                                            <span>•</span>
                                                            <span>Due {revTask.due_date}</span>
                                                        </>
                                                    )}
                                                    <span>•</span>
                                                    <span>Checklist {done}/{count}</span>
                                                    {revTask.evidences && revTask.evidences.length > 0 && (
                                                        <>
                                                            <span>•</span>
                                                            <span className="font-medium text-[color:var(--text)]">
                                                                {revTask.evidences.length} MOV{revTask.evidences.length === 1 ? '' : 's'}
                                                            </span>
                                                        </>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="pt-2 border-t border-[color:var(--border)] flex items-center justify-between gap-2 flex-wrap">
                                                <button
                                                    type="button"
                                                    onClick={() => setViewingTask(revTask)}
                                                    className="text-xs font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                                >
                                                    Open Details
                                                </button>

                                                {revTask.can.review && (
                                                    <div className="flex items-center gap-1.5">
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            className="text-rose-700 dark:text-rose-400 border-rose-300 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                                            onClick={() => handleOpenReturnTask(revTask)}
                                                            disabled={taskActionProcessing}
                                                        >
                                                            Return
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            variant="primary"
                                                            size="sm"
                                                            className="bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                                                            onClick={() => handleOpenApproveTask(revTask)}
                                                            disabled={taskActionProcessing}
                                                        >
                                                            Approve
                                                        </Button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* ── Clean Search + Filter Toolbar (consistent with Committee Workspace) ── */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-[200px]">
                            <h2 className="text-[0.9375rem] font-bold text-slate-900 dark:text-slate-100 shrink-0">
                                Tasks ({tasksList.length})
                            </h2>
                            {tasksList.length > 0 && (
                                <div className="relative flex-1 min-w-[180px] max-w-sm">
                                    <Search className="w-3.5 h-3.5 text-[color:var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                        type="text"
                                        value={taskSearchQuery}
                                        onChange={(e) => setTaskSearchQuery(e.target.value)}
                                        placeholder="Search tasks..."
                                        className="itask-borderless-input w-full pl-8 pr-8 py-1.5 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-full focus:border-[color:var(--primary)]"
                                    />
                                    {taskSearchQuery && (
                                        <button
                                            type="button"
                                            onClick={() => setTaskSearchQuery('')}
                                            aria-label="Clear task search"
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            {tasksList.length > 0 && (
                                <FilterPopover
                                    align="right"
                                    label="Filter"
                                    onReset={() => {
                                        setTaskStatusFilter([]);
                                        setTaskAssigneeFilter([]);
                                    }}
                                    groups={[
                                        {
                                            key: 'status',
                                            label: 'Task Status',
                                            values: taskStatusFilter,
                                            onMultiChange: setTaskStatusFilter,
                                            options: taskFilterStatusOptions.map((opt) => ({
                                                value: opt.key,
                                                label: opt.label,
                                                count: opt.count,
                                                dotClassName: opt.key !== 'all' ? getStatusDot(opt.key) : undefined,
                                            })),
                                        },
                                        {
                                            key: 'assignee',
                                            label: 'Assignee',
                                            values: taskAssigneeFilter,
                                            onMultiChange: setTaskAssigneeFilter,
                                            searchable: taskAssigneeOptions.length > 5,
                                            options: [
                                                { value: 'all', label: 'All Assignees' },
                                                ...(hasMyTasks ? [{ value: 'me', label: 'Assigned to Me' }] : []),
                                                { value: 'unassigned', label: 'Unassigned Only' },
                                                ...taskAssigneeOptions,
                                            ],
                                        },
                                    ]}
                                />
                            )}
                        </div>
                    </div>

                    {/* ── Tasks List / Empty States ── */}
                    {(() => {
                        const addTaskButton = (
                            <button
                                type="button"
                                onClick={handleOpenCreateTask}
                                className="w-full rounded-[12px] border border-dashed border-[color:var(--border-strong)] hover:border-[color:var(--primary)] bg-[color:var(--card)]/40 hover:bg-[color:var(--card)] px-4 py-3 flex items-center justify-center gap-2 text-sm font-semibold text-[color:var(--muted)] hover:text-[color:var(--primary)] transition-colors cursor-pointer"
                            >
                                <Plus className="w-4 h-4" />
                                <span>Add Task</span>
                            </button>
                        );

                        const inlineAddTaskForm = (
                            <form
                                onSubmit={handleCreateTaskSubmit}
                                className="rounded-[12px] border-2 border-slate-800 dark:border-slate-400 bg-[color:var(--card)] p-4 shadow-sm space-y-3"
                            >
                                {/* Title + Save ↵ + Cancel */}
                                <div className="flex items-center gap-2">
                                    <input
                                        type="text"
                                        value={taskData.title}
                                        onChange={(e) => setTaskData('title', e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Escape' && !taskProcessing) {
                                                setIsInlineAddingTask(false);
                                            }
                                        }}
                                        placeholder="Task Name..."
                                        autoFocus
                                        required
                                        className="itask-borderless-input flex-1 min-w-0 bg-transparent text-sm font-semibold text-[color:var(--text)] placeholder:text-[color:var(--muted)]"
                                    />
                                    <button
                                        type="submit"
                                        disabled={taskProcessing || !taskData.title.trim()}
                                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                                            taskData.title.trim() && !taskProcessing
                                                ? 'bg-[color:var(--primary)] text-white hover:opacity-90'
                                                : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)] cursor-not-allowed'
                                        }`}
                                    >
                                        <span>{taskProcessing ? 'Saving...' : 'Save ↵'}</span>
                                    </button>
                                    <button
                                        type="button"
                                        disabled={taskProcessing}
                                        onClick={() => {
                                            setIsInlineAddingTask(false);
                                            setShowInlineTaskExtras(false);
                                            clearTaskErrors();
                                        }}
                                        aria-label="Cancel adding task"
                                        className="p-1.5 rounded-lg text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] cursor-pointer shrink-0"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                                <InputError message={taskErrors.title} />

                                {/* Clean ClickUp-style attribute rows */}
                                <div className="space-y-2 pt-1 text-xs">
                                    {/* Add assignees */}
                                    <div className="flex flex-wrap items-center gap-2 text-[color:var(--muted)]">
                                        <UserPlus className="w-3.5 h-3.5 shrink-0" />
                                        <InlineAssigneePopover
                                            members={eligibleAssignees.map((a) => ({
                                                id: a.id,
                                                name: a.name,
                                                email: a.email,
                                                is_co_chair: a.role.toLowerCase().includes('co-chair'),
                                            }))}
                                            selectedIds={taskData.assignee_ids}
                                            onChange={(nextIds) =>
                                                setTaskData((prev) => ({
                                                    ...prev,
                                                    assignee_ids: nextIds,
                                                    assigned_to: nextIds[0] ? String(nextIds[0]) : '',
                                                }))
                                            }
                                            triggerVariant="compact"
                                            align="start"
                                            placeholder="Add assignees"
                                            skillContext={{
                                                projectId: project.id,
                                                committeeId: committee.id,
                                                activityId: activity.id,
                                                taskTitle: taskData.title,
                                                taskDescription: taskData.description,
                                                requiredSkillIds: taskData.required_skill_ids,
                                            }}
                                            ariaLabel="Select task assignees"
                                        />
                                    </div>
                                    <InputError message={taskErrors.assigned_to} />

                                    {/* Due Date */}
                                    <div className="flex items-center gap-2 text-[color:var(--muted)]">
                                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                                        <input
                                            type="date"
                                            aria-label="Target due date"
                                            value={taskData.due_date}
                                            onChange={(e) => setTaskData('due_date', e.target.value)}
                                            className="itask-borderless-input bg-transparent text-xs text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] rounded px-1.5 py-1 cursor-pointer"
                                        />
                                    </div>
                                    <InputError message={taskErrors.due_date} />

                                    {/* Priority with color */}
                                    <div className="flex items-center gap-2">
                                        <Flag
                                            className={`w-3.5 h-3.5 shrink-0 ${
                                                taskData.priority === 'High'
                                                    ? 'text-rose-600 dark:text-rose-400'
                                                    : taskData.priority === 'Low'
                                                        ? 'text-sky-600 dark:text-sky-400'
                                                        : 'text-amber-600 dark:text-amber-400'
                                            }`}
                                        />
                                        <select
                                            aria-label="Priority"
                                            value={taskData.priority}
                                            onChange={(e) => setTaskData('priority', e.target.value as 'Low' | 'Medium' | 'High')}
                                            className={`itask-borderless-input rounded-md px-2 py-0.5 text-xs font-semibold cursor-pointer border ${
                                                taskData.priority === 'High'
                                                    ? 'bg-rose-50 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/50'
                                                    : taskData.priority === 'Low'
                                                        ? 'bg-sky-50 dark:bg-sky-950/35 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/50'
                                                        : 'bg-amber-50 dark:bg-amber-950/35 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/50'
                                            }`}
                                        >
                                            <option value="Low" className="bg-[color:var(--card)] text-sky-700 dark:text-sky-300">Low priority</option>
                                            <option value="Medium" className="bg-[color:var(--card)] text-amber-700 dark:text-amber-300">Medium priority</option>
                                            <option value="High" className="bg-[color:var(--card)] text-rose-700 dark:text-rose-300">High priority</option>
                                        </select>
                                    </div>

                                    {/* Auto-expanding Description */}
                                    <div className="flex items-start gap-2 text-[color:var(--muted)] pt-0.5">
                                        <FileText className="w-3.5 h-3.5 shrink-0 mt-1" />
                                        <textarea
                                            rows={1}
                                            value={taskData.description}
                                            onChange={(e) => {
                                                setTaskData('description', e.target.value);
                                                e.currentTarget.style.height = 'auto';
                                                e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                                            }}
                                            placeholder="Add description..."
                                            className="itask-borderless-input w-full bg-transparent text-xs text-[color:var(--text)] placeholder:text-[color:var(--muted)] resize-none overflow-hidden leading-relaxed py-0.5"
                                        />
                                    </div>
                                </div>

                                {/* Progressive Disclosure for Competencies & Chair Review */}
                                <div className="pt-2 border-t border-[color:var(--border)]">
                                    <button
                                        type="button"
                                        onClick={() => setShowInlineTaskExtras((prev) => !prev)}
                                        className="text-[0.6875rem] font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                    >
                                        {showInlineTaskExtras ? '− Hide more options' : '+ Competencies & review setting'}
                                    </button>

                                    {showInlineTaskExtras && (
                                        <div className="mt-3 space-y-3">
                                            <SkillRequirementPicker
                                                skillCatalog={skillCatalog}
                                                selectedIds={taskData.required_skill_ids}
                                                onChange={(ids) => setTaskData('required_skill_ids', ids)}
                                                disabled={taskProcessing}
                                                label="Relevant Task Competencies"
                                            />

                                            <label className="flex items-center gap-2 text-xs text-[color:var(--text)] cursor-pointer select-none">
                                                <input
                                                    type="checkbox"
                                                    checked={taskData.requires_review}
                                                    onChange={(e) => setTaskData('requires_review', e.target.checked)}
                                                    className="rounded border-[color:var(--border)] text-[color:var(--primary)] cursor-pointer"
                                                />
                                                <span>Require MOV upload and Committee Chair review before completion</span>
                                            </label>
                                        </div>
                                    )}
                                </div>
                            </form>
                        );

                        if (tasksList.length > 0) {
                            return (
                                <Card padding="none" className="divide-y divide-[color:var(--border)] overflow-hidden">
                                    {activity.can.createTask && (
                                        <div className="p-3 bg-[color:var(--card)]">
                                            {isInlineAddingTask ? inlineAddTaskForm : addTaskButton}
                                        </div>
                                    )}
                                    {filteredTasks.length > 0 ? (
                                        <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="divide-y divide-[color:var(--border)]">
                                    <AnimatePresence mode="popLayout">
                                        {paginatedTasks.map((task) => {
                                            const checklistCount = task.checklist_items ? task.checklist_items.length : 0;
                                            const checklistCompleted = task.checklist_items
                                                ? task.checklist_items.filter((i) => i.is_completed).length
                                                : 0;
                                            const canInlineStatusDropdown =
                                                task.can.updateStatus &&
                                                getAvailableStatusOptions(task).length > 1 &&
                                                task.status !== 'Under Review' &&
                                                !(task.requires_review && task.status === 'Completed');

                                            return (
                                                <motion.div
                                                    key={task.id}
                                                    variants={rowVariant}
                                                    layout
                                                    className="px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5 hover:bg-[color:var(--soft-surface)]/60 transition-colors"
                                                >
                                                    <div className="min-w-0 space-y-1.5 flex-1">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <button
                                                                type="button"
                                                                onClick={() => setViewingTask(task)}
                                                                className="text-sm font-bold text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors text-left cursor-pointer"
                                                            >
                                                                {task.title}
                                                            </button>

                                                            {canInlineStatusDropdown ? (
                                                                <select
                                                                    value={task.status}
                                                                    onChange={(e) =>
                                                                        handleTaskStatusChange(task, e.target.value as TaskStatus)
                                                                    }
                                                                    disabled={statusUpdatingTaskId === task.id}
                                                                    className={`text-[0.6875rem] font-semibold px-2 py-0.5 rounded-full border cursor-pointer focus:outline-none focus:ring-1 focus:ring-orange-500 transition-colors ${getTaskStatusBadge(
                                                                        task.status
                                                                    )}`}
                                                                    title="Click to update task status"
                                                                >
                                                                    {getAvailableStatusOptions(task).map((opt) => (
                                                                        <option
                                                                            key={opt}
                                                                            value={opt}
                                                                            className="bg-[color:var(--card)] text-[color:var(--text)]"
                                                                        >
                                                                            {opt}
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            ) : task.status !== 'To Do' ? (
                                                                <span
                                                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold border ${getTaskStatusBadge(
                                                                        task.status
                                                                    )}`}
                                                                >
                                                                    <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(task.status)}`} />
                                                                    <span>{task.status}</span>
                                                                </span>
                                                            ) : null}

                                                            {task.requires_review && task.status !== 'Completed' && (
                                                                <Badge variant="soft">Review Required</Badge>
                                                            )}
                                                        </div>

                                                        {task.description && (
                                                            <p className="text-xs text-[color:var(--muted)] line-clamp-2 leading-relaxed">
                                                                {task.description}
                                                            </p>
                                                        )}

                                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[color:var(--muted)]">
                                                            <span>
                                                                {task.assignees && task.assignees.length > 1
                                                                    ? 'Assignees: '
                                                                    : 'Assignee: '}
                                                                <strong className="font-medium text-[color:var(--text)]">
                                                                    {task.assignees && task.assignees.length > 0
                                                                        ? task.assignees.map((u) => u.name).join(', ')
                                                                        : task.assignee
                                                                            ? task.assignee.name
                                                                            : 'Unassigned'}
                                                                    {task.is_assigned_to_me ? ' (You)' : ''}
                                                                </strong>
                                                            </span>
                                                            {task.due_date && (
                                                                <>
                                                                    <span>•</span>
                                                                    <span>Due {task.due_date}</span>
                                                                </>
                                                            )}
                                                            <span>•</span>
                                                            <button
                                                                type="button"
                                                                onClick={() => setViewingTask(task)}
                                                                className="hover:text-[color:var(--primary)] transition-colors cursor-pointer"
                                                            >
                                                                {checklistCompleted}/{checklistCount} checklist
                                                            </button>
                                                            {task.evidences && task.evidences.length > 0 && (
                                                                <>
                                                                    <span>•</span>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setViewingTask(task)}
                                                                        className="font-medium text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors cursor-pointer"
                                                                    >
                                                                        {task.evidences.length} file{task.evidences.length === 1 ? '' : 's'}
                                                                    </button>
                                                                </>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* Concise Row Actions */}
                                                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                                        {task.can.editDetails && task.status !== 'Completed' && (
                                                            <InlineAssigneePopover
                                                                members={eligibleAssignees.map((a) => ({
                                                                    id: a.id,
                                                                    name: a.name,
                                                                    email: a.email,
                                                                    is_co_chair: a.role.toLowerCase().includes('co-chair'),
                                                                }))}
                                                                selectedIds={
                                                                    task.assignees && task.assignees.length > 0
                                                                        ? task.assignees.map((u) => u.id)
                                                                        : task.assignee
                                                                            ? [task.assignee.id]
                                                                            : []
                                                                }
                                                                isSaving={statusUpdatingTaskId === task.id}
                                                                onCommit={(nextIds) =>
                                                                    handleInlineTaskAssigneesChange(task, nextIds)
                                                                }
                                                                skillContext={{
                                                                    projectId: project.id,
                                                                    committeeId: committee.id,
                                                                    activityId: activity.id,
                                                                    taskId: task.id,
                                                                    taskTitle: task.title,
                                                                    taskDescription: task.description,
                                                                    requiredSkillIds: task.required_skill_ids,
                                                                }}
                                                                placeholder="Assign"
                                                                ariaLabel={`Assign members to ${task.title}`}
                                                            />
                                                        )}
                                                        {task.requires_review &&
                                                            task.status === 'Returned' &&
                                                            (task.can.resubmit || task.is_assigned_to_me) && (
                                                                <Button
                                                                    type="button"
                                                                    variant="outline"
                                                                    size="sm"
                                                                    onClick={() => handleResubmitTask(task)}
                                                                    disabled={taskActionProcessing}
                                                                    className="text-rose-700 dark:text-rose-400 border-rose-300 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                                                >
                                                                    Continue Work
                                                                </Button>
                                                            )}

                                                        {task.status === 'Under Review' && !task.can.review && (
                                                            <span className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 px-2 py-1 rounded-md">
                                                                <Clock className="w-3 h-3 text-amber-500" />
                                                                <span>Awaiting Review</span>
                                                            </span>
                                                        )}

                                                        {!task.requires_review &&
                                                            (task.status === 'To Do' || task.status === 'In Progress') &&
                                                            (checklistCount === 0 || checklistCompleted === checklistCount) &&
                                                            task.can.updateStatus &&
                                                            task.is_assigned_to_me && (
                                                                <Button
                                                                    type="button"
                                                                    variant="outline"
                                                                    size="sm"
                                                                    onClick={() => handleTaskStatusChange(task, 'Completed')}
                                                                    disabled={statusUpdatingTaskId === task.id}
                                                                    className="text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/40 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                                                                >
                                                                    Mark Completed
                                                                </Button>
                                                            )}

                                                        {(task.status === 'To Do' || task.status === 'In Progress') &&
                                                            task.requires_review &&
                                                            (task.can.submitReview || task.is_assigned_to_me) && (
                                                                <Button
                                                                    type="button"
                                                                    variant="primary"
                                                                    size="sm"
                                                                    disabled={taskActionProcessing}
                                                                    onClick={() => {
                                                                        const hasIncompleteChecklist =
                                                                            checklistCount > 0 && checklistCompleted < checklistCount;
                                                                        const missingEvidence = (task.evidences?.length ?? 0) === 0;

                                                                        if (hasIncompleteChecklist && missingEvidence) {
                                                                            setTaskActionError(
                                                                                'Complete all subtasks and attach at least 1 Evidence / MOV file before submitting for review.'
                                                                            );
                                                                            setViewingTask(task);
                                                                            return;
                                                                        }
                                                                        if (hasIncompleteChecklist) {
                                                                            setTaskActionError(
                                                                                'Complete all subtasks before submitting for review.'
                                                                            );
                                                                            setViewingTask(task);
                                                                            return;
                                                                        }
                                                                        if (missingEvidence) {
                                                                            setTaskActionError(
                                                                                'Attach at least 1 Evidence / MOV file before submitting for review.'
                                                                            );
                                                                            setViewingTask(task);
                                                                            return;
                                                                        }
                                                                        setTaskActionError(null);
                                                                        handleOpenSubmitTaskReview(task);
                                                                    }}
                                                                    title={
                                                                        checklistCount > 0 && checklistCompleted < checklistCount
                                                                            ? 'Complete all checklist items before submitting for review'
                                                                            : (task.evidences?.length ?? 0) === 0
                                                                              ? 'Attach Evidence / MOV before submitting for review'
                                                                              : 'Submit task for Committee Chair review'
                                                                    }
                                                                    className="cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                                                                >
                                                                    <Send className="w-3.5 h-3.5 mr-1" />
                                                                    <span>Submit for Review</span>
                                                                </Button>
                                                            )}

                                                        {task.status === 'Under Review' && task.can.review ? (
                                                            <Button
                                                                type="button"
                                                                variant="primary"
                                                                size="sm"
                                                                onClick={() => setViewingTask(task)}
                                                                className="cursor-pointer"
                                                            >
                                                                Review
                                                            </Button>
                                                        ) : (
                                                            <Button
                                                                type="button"
                                                                variant="secondary"
                                                                size="sm"
                                                                onClick={() => setViewingTask(task)}
                                                                className="cursor-pointer"
                                                            >
                                                                Open
                                                            </Button>
                                                        )}

                                                        {task.can.editDetails && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenEditTask(task)}
                                                                className="p-1.5 text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] rounded-lg transition-colors cursor-pointer"
                                                                title="Edit Task"
                                                            >
                                                                <Edit3 className="w-4 h-4" />
                                                            </button>
                                                        )}
                                                        {task.can.delete && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setDeletingTask(task)}
                                                                className="p-1.5 text-[color:var(--muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
                                                                title="Delete Task"
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </button>
                                                        )}
                                                    </div>
                                                </motion.div>
                                            );
                                        })}
                                    </AnimatePresence>
                                </motion.div>
                                    ) : (
                                        <div className="p-8 text-center space-y-2">
                                            <ListTodo className="w-8 h-8 text-[color:var(--muted)] mx-auto opacity-60" />
                                            <p className="text-sm font-semibold text-[color:var(--text)]">No matching tasks</p>
                                            <p className="text-xs text-[color:var(--muted)]">
                                                No tasks match the selected status, assignee, or search filter.
                                            </p>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() => {
                                                    setTaskStatusFilter([]);
                                                    setTaskAssigneeFilter([]);
                                                    setTaskSearchQuery('');
                                                }}
                                                className="mt-2 cursor-pointer"
                                            >
                                                Reset filters
                                            </Button>
                                        </div>
                                    )}
                                    {totalFilteredTasks > 0 && (
                                        <div className="px-4 py-2 bg-[color:var(--soft-surface)]/25">
                                            <Pagination
                                                compact
                                                currentPage={safeTasksPage}
                                                totalPages={totalTasksPages}
                                                totalItems={totalFilteredTasks}
                                                pageSize={tasksPageSize}
                                                onPageChange={setTasksPage}
                                                onPageSizeChange={(newSize) => {
                                                    setTasksPageSize(newSize);
                                                    setTasksPage(1);
                                                }}
                                                pageSizeOptions={[5, 10, 25]}
                                            />
                                        </div>
                                    )}
                                </Card>
                            );
                        }

                        if (!isInlineAddingTask) {
                            return (
                                <EmptyState
                                    title="No tasks created yet"
                                    description="Break down this deliverable into actionable tasks and assign them to committee members."
                                    actionNode={activity.can.createTask ? addTaskButton : undefined}
                                />
                            );
                        }

                        return activity.can.createTask ? inlineAddTaskForm : null;
                    })()}

                {/* ── Task Details & Checklist Modal (Unified ClickUp-inspired Layout) ── */}
                <TaskDetailsModal
                    isOpen={viewingTask !== null}
                    onClose={() => {
                        setViewingTask(null);
                        setChecklistError(null);
                        setTaskActionError(null);
                    }}
                    task={viewingTask as unknown as TaskDetailsData | null}
                    contextLabel={`${activity.title} · ${committee.name}`}
                    assignableMembers={eligibleAssignees.map((a) => ({
                        id: a.id,
                        name: a.name,
                        email: a.email,
                        is_co_chair: a.role.toLowerCase().includes('co-chair'),
                    }))}
                    skillDeliberationContext={{
                        projectId: project.id,
                        committeeId: committee.id,
                        activityId: activity.id,
                    }}
                    onAssigneesChange={(_t, nextIds) =>
                        viewingTask
                            ? handleInlineTaskAssigneesChange(viewingTask, nextIds)
                            : Promise.resolve()
                    }
                    onStatusChange={(_t, nextStatus) => {
                        if (viewingTask) {
                            handleTaskStatusChange(viewingTask, nextStatus, true);
                        }
                    }}
                    onChecklistToggle={(_t, item) =>
                        viewingTask
                            ? handleToggleChecklist(viewingTask, item as ChecklistItemData)
                            : Promise.resolve()
                    }
                    onChecklistAdd={(_t, content) =>
                        viewingTask
                            ? handleAddChecklistItem(viewingTask, content)
                            : Promise.resolve()
                    }
                    onChecklistEdit={(_t, item, content) =>
                        viewingTask
                            ? handleSaveEditChecklist(viewingTask, item as ChecklistItemData, content)
                            : Promise.resolve()
                    }
                    onChecklistDelete={(_t, item) =>
                        viewingTask
                            ? handleDeleteChecklist(viewingTask, item as ChecklistItemData)
                            : Promise.resolve()
                    }
                    onEvidenceUpload={(_t, file, remarks) =>
                        viewingTask
                            ? handleUploadEvidence(viewingTask, file, remarks)
                            : Promise.resolve()
                    }
                    onEvidenceDelete={(_t, ev) => {
                        if (viewingTask) {
                            setDeletingEvidence({
                                task: viewingTask,
                                evidence: ev as TaskEvidenceData,
                            });
                        }
                    }}
                    onSubmitForReview={() => {
                        if (viewingTask) handleOpenSubmitTaskReview(viewingTask);
                    }}
                    onWithdrawReview={() => {
                        if (viewingTask) handleWithdrawTaskReview(viewingTask);
                    }}
                    onApproveTask={() => {
                        if (viewingTask) handleOpenApproveTask(viewingTask);
                    }}
                    onReturnTask={() => {
                        if (viewingTask) handleOpenReturnTask(viewingTask);
                    }}
                    onResubmitTask={() => {
                        if (viewingTask) handleResubmitTask(viewingTask);
                    }}
                    onEditTask={() => {
                        if (viewingTask) {
                            handleOpenEditTask(viewingTask);
                            setViewingTask(null);
                        }
                    }}
                    onDeleteTask={() => {
                        if (viewingTask) {
                            setDeletingTask(viewingTask);
                            setViewingTask(null);
                        }
                    }}
                    statusUpdating={viewingTask ? statusUpdatingTaskId === viewingTask.id : false}
                    actionProcessing={taskActionProcessing}
                    checklistProcessing={checklistProcessing}
                    checklistError={checklistError}
                    evidenceProcessing={evidenceProcessing}
                    evidenceError={evidenceError}
                    evidenceSuccess={evidenceSuccess}
                    errorMessage={taskActionError}
                />

                {/* ── Submit for Review Modal ── */}
                <Modal
                    isOpen={isSubmitModalOpen}
                    onClose={() => !submitProcessing && setIsSubmitModalOpen(false)}
                    title={activity.status === 'Returned for Revision' || activity.status === 'Returned' ? 'Resubmit Deliverable for Review' : 'Submit Deliverable for Review'}
                    description={`Submit "${activity.title}" to the Committee Chair for verification and approval.`}
                    maxWidth="md"
                >
                    <form onSubmit={handleSubmitActivity} className="space-y-4 pt-1">
                        <div className="space-y-1">
                            <Label htmlFor="submit-notes">Submission Notes (Optional)</Label>
                            <textarea
                                id="submit-notes"
                                name="submission_notes"
                                rows={4}
                                value={submitData.submission_notes}
                                onChange={(e) => setSubmitData('submission_notes', e.target.value)}
                                className="w-full px-3 py-2 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)] transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-500"
                                placeholder="Explain completed work, relevant links, or notes for the reviewer..."
                            />
                            <InputError message={submitErrors.submission_notes} />
                        </div>

                        <div className="p-3 bg-[color:var(--soft-surface)] rounded-lg border border-[color:var(--border)] text-xs text-slate-600 dark:text-slate-400">
                            <p>
                                Submitting will change the deliverable status to <span className="font-semibold text-amber-700 dark:text-amber-400">Under Review</span>. Your Committee Chair will be notified to review the completed tasks.
                            </p>
                        </div>

                        {deliverableCompletionBlockReason && (
                            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300">
                                {deliverableCompletionBlockReason}
                            </div>
                        )}
                        <InputError message={(submitErrors as any).tasks || (submitErrors as any).status} />

                        <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIsSubmitModalOpen(false)}
                                disabled={submitProcessing}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="primary"
                                isLoading={submitProcessing}
                                disabled={submitProcessing || !allTasksCompleted}
                            >
                                <Send className="w-3.5 h-3.5 mr-1" />
                                <span>Submit for Review</span>
                            </Button>
                        </div>
                    </form>
                </Modal>

                {/* ── Staff Mark Completed Modal ── */}
                <Modal
                    isOpen={isReviewCompleteModalOpen}
                    onClose={() => !reviewProcessing && setIsReviewCompleteModalOpen(false)}
                    title="Mark Deliverable Completed"
                    description={`Approve and complete "${activity.title}".`}
                    maxWidth="md"
                >
                    <form onSubmit={handleReviewSubmit} className="space-y-4 pt-1">
                        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/20 rounded-lg border border-emerald-200 dark:border-emerald-900/40 text-xs text-emerald-800 dark:text-emerald-300 space-y-1">
                            <p className="font-semibold">Confirm Deliverable Completion</p>
                            <p>
                                Marking this deliverable as Completed verifies that all required tasks have been reviewed. Task completion states will remain preserved.
                            </p>
                        </div>

                        {deliverableCompletionBlockReason && (
                            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300">
                                {deliverableCompletionBlockReason}
                            </div>
                        )}
                        <InputError message={(reviewErrors as any).tasks || (reviewErrors as any).status} />

                        <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIsReviewCompleteModalOpen(false)}
                                disabled={reviewProcessing}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="primary"
                                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                                isLoading={reviewProcessing}
                                disabled={reviewProcessing || !allTasksCompleted}
                            >
                                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                <span>Confirm Complete</span>
                            </Button>
                        </div>
                    </form>
                </Modal>

                {/* ── Staff Return for Revision Modal ── */}
                <Modal
                    isOpen={isReviewReturnModalOpen}
                    onClose={() => !reviewProcessing && setIsReviewReturnModalOpen(false)}
                    title="Return Deliverable for Revision"
                    description={`Provide feedback to committee members for revising "${activity.title}".`}
                    maxWidth="md"
                >
                    <form onSubmit={handleReviewSubmit} className="space-y-4 pt-1">
                        <div className="space-y-1">
                            <Label htmlFor="review-feedback" required>
                                Review Feedback
                            </Label>
                            <textarea
                                id="review-feedback"
                                name="review_feedback"
                                rows={4}
                                value={reviewData.review_feedback}
                                onChange={(e) => setReviewData('review_feedback', e.target.value)}
                                className="w-full px-3 py-2 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)] transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-500"
                                placeholder="Specify what adjustments or missing items need to be resolved..."
                                required
                            />
                            <InputError message={reviewErrors.review_feedback} />
                        </div>

                        <div className="p-3 bg-rose-50 dark:bg-rose-950/20 rounded-lg border border-rose-200 dark:border-rose-900/40 text-xs text-rose-800 dark:text-rose-300">
                            <p>
                                This activity will be returned to committee members with status <span className="font-semibold text-rose-700 dark:text-rose-400">Returned for Revision</span> so they can update their work and resubmit.
                            </p>
                        </div>

                        <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIsReviewReturnModalOpen(false)}
                                disabled={reviewProcessing}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="danger"
                                isLoading={reviewProcessing}
                                disabled={reviewProcessing}
                            >
                                <AlertTriangle className="w-3.5 h-3.5 mr-1" />
                                <span>Return for Revision</span>
                            </Button>
                        </div>
                    </form>
                </Modal>

                {/* ── Edit Task Modal ── */}
                <Modal
                    isOpen={editingTask !== null}
                    onClose={() => !editTaskProcessing && setEditingTask(null)}
                    title="Edit Task"
                    description={`Update task details.`}
                    maxWidth="md"
                >
                    <form onSubmit={handleEditTaskSubmit} className="space-y-4 pt-1">
                        <FormField
                            label="Task Title"
                            id="edit-task-title"
                            name="title"
                            value={editTaskData.title}
                            onChange={(e) => setEditTaskData('title', e.target.value)}
                            error={editTaskErrors.title}
                            required
                        />

                        <div className="space-y-1">
                            <Label htmlFor="edit-task-description">Description (Optional)</Label>
                            <textarea
                                id="edit-task-description"
                                name="description"
                                rows={3}
                                value={editTaskData.description}
                                onChange={(e) => setEditTaskData('description', e.target.value)}
                                className="w-full px-3 py-2 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)] transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-500"
                            />
                            <InputError message={editTaskErrors.description} />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <FormField
                                label="Target Due Date"
                                id="edit-task-due-date"
                                type="date"
                                value={editTaskData.due_date}
                                onChange={(e) => setEditTaskData('due_date', e.target.value)}
                                error={editTaskErrors.due_date}
                            />

                            <div className="space-y-1">
                                <Label htmlFor="edit-task-status">Status</Label>
                                <select
                                    id="edit-task-status"
                                    name="status"
                                    value={editTaskData.status}
                                    onChange={(e) =>
                                        setEditTaskData(
                                            'status',
                                            e.target.value as TaskStatus
                                        )
                                    }
                                    className="w-full px-3 py-2 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)] transition-colors cursor-pointer"
                                >
                                    <option value="To Do">To Do</option>
                                    <option value="In Progress">In Progress</option>
                                    <option value="Under Review">Under Review</option>
                                    <option
                                        value="Completed"
                                        disabled={Boolean(editingTask?.checklist_items?.some((c) => !c.is_completed))}
                                    >
                                        Completed
                                    </option>
                                    <option value="Returned">Returned</option>
                                </select>
                                <InputError message={editTaskErrors.status} />
                            </div>
                        </div>

                        <SkillRequirementPicker
                            skillCatalog={skillCatalog}
                            selectedIds={editTaskData.required_skill_ids}
                            onChange={(ids) => setEditTaskData('required_skill_ids', ids)}
                            disabled={editTaskProcessing}
                            label="Relevant Task Competencies (Optional)"
                        />

                        <div className="space-y-1.5">
                            <Label>Assignees *</Label>
                            <InlineAssigneePopover
                                members={eligibleAssignees.map((assignee) => ({
                                    id: assignee.id,
                                    name: assignee.name,
                                    email: assignee.email,
                                    is_co_chair: assignee.role.toLowerCase().includes('co-chair'),
                                }))}
                                selectedIds={editTaskData.assignee_ids}
                                onChange={(nextIds) =>
                                    setEditTaskData((prev) => ({
                                        ...prev,
                                        assignee_ids: nextIds,
                                        assigned_to: nextIds[0] ? String(nextIds[0]) : '',
                                    }))
                                }
                                triggerVariant="field"
                                align="start"
                                placeholder="Select task assignees..."
                                skillContext={{
                                    projectId: project.id,
                                    committeeId: committee.id,
                                    activityId: activity.id,
                                    taskId: editingTask?.id,
                                    taskTitle: editTaskData.title,
                                    taskDescription: editTaskData.description,
                                    requiredSkillIds: editTaskData.required_skill_ids,
                                }}
                                ariaLabel="Select task assignees"
                            />
                            <InputError message={editTaskErrors.assigned_to || editTaskErrors.assignee_ids} />
                        </div>

                        {/* Requires Staff Review (Staff / Leader only) */}
                        {editingTask?.can.delete && (
                            <div className="flex items-start gap-2.5 p-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)]/40">
                                <input
                                    id="edit-task-requires-review"
                                    name="requires_review"
                                    type="checkbox"
                                    checked={editTaskData.requires_review}
                                    onChange={(e) => setEditTaskData('requires_review', e.target.checked)}
                                    className="mt-0.5 h-4 w-4 rounded border-[color:var(--border)] text-[color:var(--primary)] focus:ring-[color:var(--primary)] cursor-pointer"
                                />
                                <div className="space-y-0.5">
                                    <Label htmlFor="edit-task-requires-review" className="cursor-pointer font-medium text-slate-900 dark:text-slate-100">
                                        Requires Committee Chair Review
                                    </Label>
                                    <p className="text-[0.6875rem] text-slate-500 dark:text-slate-400 leading-normal">
                                        When enabled, this task must be submitted to the Committee Chair for review before it can be completed.
                                    </p>
                                </div>
                            </div>
                        )}

                        <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setEditingTask(null)}
                                disabled={editTaskProcessing}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="primary"
                                isLoading={editTaskProcessing}
                                disabled={editTaskProcessing}
                            >
                                Save Changes
                            </Button>
                        </div>
                    </form>
                </Modal>

                {/* ── Delete Task Confirmation Modal ── */}
                <Modal
                    isOpen={deletingTask !== null}
                    onClose={() => !actionProcessing && setDeletingTask(null)}
                    title="Remove Task"
                    description={`Are you sure you want to remove "${deletingTask?.title}"?`}
                    maxWidth="md"
                >
                    <div className="space-y-4 pt-1">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            This task will be permanently removed from this activity. This action cannot be undone.
                        </p>
                        <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setDeletingTask(null)}
                                disabled={actionProcessing}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                variant="danger"
                                onClick={handleDeleteTaskConfirm}
                                isLoading={actionProcessing}
                                disabled={actionProcessing}
                            >
                                Delete Task
                            </Button>
                        </div>
                    </div>
                </Modal>

                {/* ── Reopen Completed Task Confirmation Modal ── */}
                <Modal
                    isOpen={confirmingReopenTask !== null}
                    onClose={() => !statusUpdatingTaskId && setConfirmingReopenTask(null)}
                    title="Reopen Completed Task?"
                    description={`Are you sure you want to move "${confirmingReopenTask?.title}" back to In Progress?`}
                    maxWidth="md"
                >
                    <div className="space-y-4 pt-1">
                        <p className="text-sm text-[color:var(--muted)]">
                            Confirm this if you marked the task as completed by mistake or still have work remaining.
                        </p>
                        <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setConfirmingReopenTask(null)}
                                disabled={Boolean(statusUpdatingTaskId)}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                variant="primary"
                                isLoading={Boolean(statusUpdatingTaskId)}
                                disabled={Boolean(statusUpdatingTaskId)}
                                onClick={() => {
                                    if (confirmingReopenTask) {
                                        handleTaskStatusChange(confirmingReopenTask, 'In Progress', true);
                                    }
                                }}
                            >
                                <RotateCcw className="w-3.5 h-3.5 mr-1" />
                                <span>Yes, Move to In Progress</span>
                            </Button>
                        </div>
                    </div>
                </Modal>

                {/* ── Edit Activity Modal ── */}
                <Modal
                    isOpen={isEditActivityModalOpen}
                    onClose={() => !editActivityProcessing && setIsEditActivityModalOpen(false)}
                    title="Edit Deliverable"
                    description={`Update details for "${activity.title}".`}
                    maxWidth="md"
                >
                    <form onSubmit={handleEditActivitySubmit} className="space-y-4 pt-1">
                        <FormField
                            label="Deliverable Title"
                            id="edit-activity-title"
                            name="title"
                            value={editActivityData.title}
                            onChange={(e) => setEditActivityData('title', e.target.value)}
                            error={editActivityErrors.title}
                            required
                        />

                        <div className="space-y-1">
                            <Label htmlFor="edit-activity-description">Description (Optional)</Label>
                            <textarea
                                id="edit-activity-description"
                                name="description"
                                rows={3}
                                value={editActivityData.description}
                                onChange={(e) => setEditActivityData('description', e.target.value)}
                                className="w-full px-3 py-2 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)] transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-500"
                            />
                            <InputError message={editActivityErrors.description} />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <FormField
                                label="Start Date (Optional)"
                                id="edit-activity-start-date"
                                type="date"
                                value={editActivityData.start_date}
                                onChange={(e) => setEditActivityData('start_date', e.target.value)}
                                error={editActivityErrors.start_date}
                            />

                            <FormField
                                label="Target Due Date (Optional)"
                                id="edit-activity-due-date"
                                type="date"
                                value={editActivityData.due_date}
                                onChange={(e) => setEditActivityData('due_date', e.target.value)}
                                error={editActivityErrors.due_date}
                            />
                        </div>

                        <div className="space-y-1">
                            <Label htmlFor="edit-activity-status">Status</Label>
                            <select
                                id="edit-activity-status"
                                name="status"
                                value={editActivityData.status}
                                onChange={(e) =>
                                    setEditActivityData(
                                        'status',
                                        e.target.value as ActivityData['status']
                                    )
                                }
                                className="w-full px-3 py-2 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)] transition-colors cursor-pointer"
                            >
                                <option value="To Do">To Do</option>
                                <option value="In Progress">In Progress</option>
                                <option value="Under Review" disabled={!allTasksCompleted}>
                                    Under Review
                                </option>
                                <option value="Completed" disabled={!allTasksCompleted}>
                                    Completed
                                </option>
                                <option value="Returned">Returned</option>
                            </select>
                            {deliverableCompletionBlockReason && (
                                <p className="text-[0.6875rem] text-amber-700 dark:text-amber-400">
                                    {deliverableCompletionBlockReason}
                                </p>
                            )}
                            <InputError message={editActivityErrors.status} />
                        </div>

                        <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIsEditActivityModalOpen(false)}
                                disabled={editActivityProcessing}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="primary"
                                isLoading={editActivityProcessing}
                                disabled={editActivityProcessing}
                            >
                                Save Changes
                            </Button>
                        </div>
                    </form>
                </Modal>

                {/* ── Delete Activity Confirmation Modal ── */}
                <Modal
                    isOpen={isDeleteActivityModalOpen}
                    onClose={() => !actionProcessing && setIsDeleteActivityModalOpen(false)}
                    title="Delete Deliverable"
                    description={`Are you sure you want to remove "${activity.title}"?`}
                    maxWidth="md"
                >
                    <div className="space-y-4 pt-1">
                        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 text-xs text-rose-800 dark:text-rose-300 flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                            <p>
                                Deleting this deliverable will permanently remove all associated tasks ({activity.tasks.length}). This action cannot be undone.
                            </p>
                        </div>
                        <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIsDeleteActivityModalOpen(false)}
                                disabled={actionProcessing}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                variant="danger"
                                onClick={handleDeleteActivityConfirm}
                                isLoading={actionProcessing}
                                disabled={actionProcessing}
                            >
                                Confirm Delete
                            </Button>
                        </div>
                    </div>
                </Modal>

                {/* ── Submit Task for Review Modal ── */}
                <Modal
                    isOpen={submittingTask !== null}
                    onClose={() => !taskActionProcessing && setSubmittingTask(null)}
                    title="Submit Task for Review"
                    description={`Submit "${submittingTask?.title}" to the Committee Chair for verification and approval.`}
                    maxWidth="md"
                >
                    <form onSubmit={handleSubmitTaskReview} className="space-y-4 pt-1">
                        <div className="space-y-1">
                            <Label htmlFor="task-submit-notes">Submission Notes (Optional)</Label>
                            <textarea
                                id="task-submit-notes"
                                name="submission_notes"
                                rows={4}
                                value={submittingTaskNotes}
                                onChange={(e) => setSubmittingTaskNotes(e.target.value)}
                                className="w-full px-3 py-2 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)] transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-500"
                                placeholder="Explain completed work, deliverables, or notes for the reviewer..."
                            />
                            {taskActionError && (
                                <p className="text-xs text-rose-600 mt-1 font-medium">{taskActionError}</p>
                            )}
                        </div>

                        <div className="p-3 bg-purple-50 dark:bg-purple-950/20 rounded-lg border border-purple-200 dark:border-purple-900/40 text-xs text-purple-800 dark:text-purple-300">
                            <p>
                                Submitting will transition this task to <span className="font-semibold text-purple-900 dark:text-purple-200">Under Review</span>. The Committee Chair will review your submission and either approve it or return it for revision.
                            </p>
                        </div>

                        <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setSubmittingTask(null)}
                                disabled={taskActionProcessing}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="primary"
                                isLoading={taskActionProcessing}
                                disabled={taskActionProcessing}
                            >
                                <Send className="w-3.5 h-3.5 mr-1" />
                                <span>Submit Task for Review</span>
                            </Button>
                        </div>
                    </form>
                </Modal>

                {/* ── Approve Task Modal ── */}
                <Modal
                    isOpen={approvingTask !== null}
                    onClose={() => !taskActionProcessing && setApprovingTask(null)}
                    title="Approve Task"
                    description={`Approve and complete "${approvingTask?.title}".`}
                    maxWidth="md"
                >
                    <form onSubmit={handleApproveTask} className="space-y-4 pt-1">
                        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/20 rounded-lg border border-emerald-200 dark:border-emerald-900/40 text-xs text-emerald-800 dark:text-emerald-300 space-y-1">
                            <p className="font-semibold">Confirm Task Approval</p>
                            <p>
                                Approving this task confirms that all deliverables and checklist items have been verified. The task status will transition to <span className="font-semibold text-emerald-900 dark:text-emerald-200">Completed</span>.
                            </p>
                        </div>

                        {taskActionError && (
                            <p className="text-xs text-rose-600 font-medium">{taskActionError}</p>
                        )}

                        <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setApprovingTask(null)}
                                disabled={taskActionProcessing}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="primary"
                                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                                isLoading={taskActionProcessing}
                                disabled={taskActionProcessing}
                            >
                                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                <span>Approve Task</span>
                            </Button>
                        </div>
                    </form>
                </Modal>

                {/* ── Return Task for Revision Modal ── */}
                <Modal
                    isOpen={returningTask !== null}
                    onClose={() => !taskActionProcessing && setReturningTask(null)}
                    title="Return Task for Revision"
                    description={`Provide feedback to the assignee for revising "${returningTask?.title}".`}
                    maxWidth="md"
                >
                    <form onSubmit={handleReturnTask} className="space-y-4 pt-1">
                        <div className="space-y-1">
                            <Label htmlFor="task-review-feedback" required>
                                Revision Feedback
                            </Label>
                            <textarea
                                id="task-review-feedback"
                                name="review_feedback"
                                rows={4}
                                value={returningTaskFeedback}
                                onChange={(e) => setReturningTaskFeedback(e.target.value)}
                                className="w-full px-3 py-2 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--color-brand-action-orange)] transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-500"
                                placeholder="Specify what adjustments, corrections, or missing items need to be resolved..."
                                required
                            />
                            {taskActionError && (
                                <p className="text-xs text-rose-600 mt-1 font-medium">{taskActionError}</p>
                            )}
                        </div>

                        <div className="p-3 bg-rose-50 dark:bg-rose-950/20 rounded-lg border border-rose-200 dark:border-rose-900/40 text-xs text-rose-800 dark:text-rose-300">
                            <p>
                                This task will be returned to the assignee with status <span className="font-semibold text-rose-700 dark:text-rose-400">Returned</span>. They can continue work, make changes, and resubmit for review.
                            </p>
                        </div>

                        <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setReturningTask(null)}
                                disabled={taskActionProcessing}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="danger"
                                isLoading={taskActionProcessing}
                                disabled={taskActionProcessing || !returningTaskFeedback.trim()}
                            >
                                <AlertTriangle className="w-3.5 h-3.5 mr-1" />
                                <span>Return Task</span>
                            </Button>
                        </div>
                    </form>
                </Modal>

                {/* Delete Evidence Confirmation Modal */}
                <Modal
                    isOpen={deletingEvidence !== null}
                    onClose={() => !deletingEvidenceProcessing && setDeletingEvidence(null)}
                    title="Delete Supporting Evidence"
                    description={`Are you sure you want to delete the file "${deletingEvidence?.evidence.original_name}"? This action cannot be undone.`}
                    maxWidth="sm"
                >
                    <div className="space-y-4 pt-1">
                        <div className="p-3 bg-rose-50 dark:bg-rose-950/20 rounded-lg border border-rose-200 dark:border-rose-900/40 text-xs text-rose-800 dark:text-rose-300">
                            <p>
                                Deleting this file will permanently remove the uploaded evidence from this task.
                            </p>
                        </div>

                        <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setDeletingEvidence(null)}
                                disabled={deletingEvidenceProcessing}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                variant="danger"
                                isLoading={deletingEvidenceProcessing}
                                onClick={handleConfirmDeleteEvidence}
                            >
                                <Trash2 className="w-3.5 h-3.5 mr-1" />
                                <span>Delete File</span>
                            </Button>
                        </div>
                    </div>
                </Modal>
                {/* ── Send Activity Reminder Modal ── */}
                <Modal
                    isOpen={isReminderModalOpen}
                    onClose={() => !reminderProcessing && setIsReminderModalOpen(false)}
                    title="Send Reminder"
                    maxWidth="md"
                >
                    <form onSubmit={handleSendReminderSubmit} className="space-y-4 pt-1">
                        {/* Activity Context Card */}
                        <div className="p-3.5 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800">
                            <span className="text-[0.6875rem] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                                Deliverable
                            </span>
                            <p className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-1">
                                {activity.title}
                            </p>
                        </div>

                        {/* Recipient Scope Explanation */}
                        <div className="p-3.5 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800">
                            <span className="text-[0.6875rem] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                                Recipients
                            </span>
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                                This reminder will be sent to personnel assigned to tasks under this deliverable.
                            </p>
                        </div>

                        {/* Optional Message Field */}
                        <div className="space-y-1.5">
                            <Label htmlFor="activity-reminder-message" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                Optional Message
                            </Label>
                            <textarea
                                id="activity-reminder-message"
                                name="message"
                                rows={3}
                                value={reminderData.message}
                                onChange={(e) => setReminderData('message', e.target.value)}
                                disabled={reminderProcessing}
                                maxLength={2000}
                                className="w-full px-3 py-2.5 text-sm bg-white dark:bg-[#14181F] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--color-brand-action-orange)] transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-500 disabled:opacity-60 disabled:bg-slate-50 dark:disabled:bg-slate-900/40 resize-y"
                                placeholder="Add a message for the assigned personnel (optional)"
                            />
                            {reminderErrors.message && (
                                <p className="text-xs text-rose-600 font-medium mt-1">
                                    {reminderErrors.message}
                                </p>
                            )}
                            {reminderServerError && (
                                <p className="text-xs text-rose-600 font-medium mt-1">
                                    {reminderServerError}
                                </p>
                            )}
                        </div>

                        {/* Footer Action Buttons */}
                        <div className="grid grid-cols-2 gap-3 pt-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIsReminderModalOpen(false)}
                                disabled={reminderProcessing}
                                className="rounded-xl py-2.5 font-semibold"
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="primary"
                                isLoading={reminderProcessing}
                                disabled={reminderProcessing}
                                className="rounded-xl py-2.5 font-semibold"
                            >
                                Send Reminder
                            </Button>
                        </div>
                    </form>
                </Modal>
                </div>
            </div>
        </AppLayout>
    );
}

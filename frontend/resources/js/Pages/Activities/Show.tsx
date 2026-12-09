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
import { FormField } from '@/Components/FormField';
import { Label } from '@/Components/Label';
import { InputError } from '@/Components/InputError';
import { Button } from '@/Components/Button';
import { TaskAssigneeDeliberationPanel } from '@/Components/TaskAssigneeDeliberationPanel';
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

    // Checklist interaction state
    const [newChecklistContent, setNewChecklistContent] = useState('');
    const [checklistProcessing, setChecklistProcessing] = useState(false);
    const [checklistError, setChecklistError] = useState<string | null>(null);
    const [editingChecklistId, setEditingChecklistId] = useState<string | null>(null);
    const [editingChecklistContent, setEditingChecklistContent] = useState('');
    const [deletingChecklistItem, setDeletingChecklistItem] = useState<ChecklistItemData | null>(null);
    const [confirmReopenInModal, setConfirmReopenInModal] = useState(false);
    const [confirmingReopenTask, setConfirmingReopenTask] = useState<TaskItem | null>(null);

    // Evidence interaction state
    const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
    const [evidenceRemarks, setEvidenceRemarks] = useState('');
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

    // Reset evidence form state when switching or closing tasks
    useEffect(() => {
        setConfirmReopenInModal(false);
        setEvidenceFile(null);
        setEvidenceRemarks('');
        setEvidenceError(null);
        setEvidenceSuccess(null);
        const fileInput = document.getElementById('task-evidence-file-input') as HTMLInputElement | null;
        if (fileInput) {
            fileInput.value = '';
        }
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
        requires_review: false,
        assigned_to: '',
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
        requires_review: false,
        assigned_to: '',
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
            requires_review: false,
            assigned_to: eligibleAssignees[0] ? String(eligibleAssignees[0].id) : '',
            required_skill_ids: [],
        });
        setShowInlineTaskExtras(false);
        setIsInlineAddingTask(true);
    };

    const handleCreateTaskSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!taskData.assigned_to) {
            setTaskErrors('assigned_to', 'Please select an assigned member for this task.');
            return;
        }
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
        setEditTaskData({
            title: task.title,
            description: task.description ?? '',
            due_date: task.due_date_raw ?? '',
            status: task.status,
            requires_review: task.requires_review ?? false,
            assigned_to: task.assignee ? String(task.assignee.id) : '',
            required_skill_ids: task.required_skill_ids ?? [],
        });
    };

    const handleEditTaskSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingTask) return;
        if (!editTaskData.assigned_to) {
            setEditTaskErrors('assigned_to', 'Please select an assigned member for this task.');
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
            if (viewingTask && String(viewingTask.id) === String(task.id)) {
                setConfirmReopenInModal(true);
            } else {
                setConfirmingReopenTask(task);
            }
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
                    setConfirmReopenInModal(false);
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

    const handleAddChecklistItem = async (e: React.FormEvent, task: TaskItem) => {
        e.preventDefault();
        const content = newChecklistContent.trim();
        if (!content) {
            setChecklistError('The checklist item content is required.');
            return;
        }
        if (content.length > 500) {
            setChecklistError('Checklist item content cannot exceed 500 characters.');
            return;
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
        setNewChecklistContent('');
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
            setNewChecklistContent(content);
            const contentErr = err?.response?.data?.errors?.content?.[0];
            setChecklistError(contentErr || err?.response?.data?.message || 'Failed to add checklist item.');
        } finally {
            setChecklistProcessing(false);
        }
    };

    const handleSaveEditChecklist = async (task: TaskItem, item: ChecklistItemData) => {
        const content = editingChecklistContent.trim();
        if (!content) {
            setChecklistError('The checklist item content is required.');
            return;
        }
        if (content === item.content) {
            setEditingChecklistId(null);
            return;
        }

        const previousContent = item.content;
        setChecklistError(null);
        setEditingChecklistId(null);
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
            setChecklistError(contentErr || err?.response?.data?.message || 'Failed to update checklist item.');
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

    const handleUploadEvidence = (e: React.FormEvent, task: TaskItem) => {
        e.preventDefault();
        if (!evidenceFile) {
            setEvidenceError('Please select an evidence file to upload.');
            return;
        }

        setEvidenceProcessing(true);
        setEvidenceError(null);
        setEvidenceSuccess(null);

        const formData = new FormData();
        formData.append('file', evidenceFile);
        if (evidenceRemarks.trim()) {
            formData.append('remarks', evidenceRemarks.trim());
        }

        router.post(
            `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${task.id}/evidence`,
            formData,
            {
                preserveScroll: true,
                forceFormData: true,
                onSuccess: () => {
                    setEvidenceFile(null);
                    setEvidenceRemarks('');
                    setEvidenceSuccess('Evidence uploaded successfully.');
                    const fileInput = document.getElementById('task-evidence-file-input') as HTMLInputElement | null;
                    if (fileInput) {
                        fileInput.value = '';
                    }
                },
                onError: (errs) => {
                    const message = errs.file || errs.remarks || Object.values(errs)[0] || 'Failed to upload evidence.';
                    setEvidenceError(message);
                },
                onFinish: () => {
                    setEvidenceProcessing(false);
                },
            }
        );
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
                const matchesUnassigned = taskAssigneeFilter.includes('unassigned') && task.assignee === null;
                const matchesSpecific =
                    task.assignee !== null && taskAssigneeFilter.includes(String(task.assignee.id));
                if (!matchesMe && !matchesUnassigned && !matchesSpecific) {
                    return false;
                }
            }
            if (q) {
                const haystack = `${task.title} ${task.description ?? ''} ${task.assignee?.name ?? ''}`.toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        });
        return sortByStatusPriority(list);
    }, [tasksList, taskStatusFilter, taskAssigneeFilter, taskSearchQuery]);

    const hasMyTasks = tasksList.some((t) => t.is_assigned_to_me);
    const hasReviewRequiredTasks = tasksList.some((t) => Boolean(t.requires_review));
    const showOverflowMenu = Boolean(
        activity.can.createTask ||
            activity.can.sendReminder ||
            activity.can.update ||
            activity.can.delete
    );

    const allTasksCompleted = tasksList.length > 0 && completedTasksCount === tasksList.length;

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
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${getActivityStatusBadge(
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
                                            <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-bold text-[10px] flex items-center justify-center shrink-0">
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
                                    className="shrink-0 self-start md:self-center cursor-pointer"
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
                                        className="bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                                        onClick={handleOpenReviewCompleteModal}
                                    >
                                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                        <span>Mark Completed</span>
                                    </Button>
                                </div>
                            )}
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
                            <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-100 shrink-0">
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
                    {tasksList.length > 0 ? (
                        filteredTasks.length > 0 ? (
                            <Card padding="none" className="divide-y divide-[color:var(--border)] overflow-hidden">
                                <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="divide-y divide-[color:var(--border)]">
                                    <AnimatePresence mode="popLayout">
                                        {filteredTasks.map((task) => {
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
                                                                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border cursor-pointer focus:outline-none focus:ring-1 focus:ring-orange-500 transition-colors ${getTaskStatusBadge(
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
                                                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getTaskStatusBadge(
                                                                        task.status
                                                                    )}`}
                                                                >
                                                                    <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(task.status)}`} />
                                                                    <span>{task.status}</span>
                                                                </span>
                                                            ) : null}

                                                            {task.requires_review && (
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
                                                                Assignee:{' '}
                                                                <strong className="font-medium text-[color:var(--text)]">
                                                                    {task.assignee ? task.assignee.name : 'Unassigned'}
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

                                                        {task.status === 'Under Review' && task.can.review && (
                                                            <>
                                                                <Button
                                                                    type="button"
                                                                    variant="outline"
                                                                    size="sm"
                                                                    onClick={() => handleOpenReturnTask(task)}
                                                                    className="text-rose-700 dark:text-rose-400 border-rose-300 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                                                >
                                                                    Return
                                                                </Button>
                                                                <Button
                                                                    type="button"
                                                                    variant="primary"
                                                                    size="sm"
                                                                    onClick={() => handleOpenApproveTask(task)}
                                                                    className="bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                                                                >
                                                                    Approve
                                                                </Button>
                                                            </>
                                                        )}

                                                        {task.status === 'Under Review' && !task.can.review && (
                                                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 px-2 py-1 rounded-md">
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
                                                                    onClick={() => {
                                                                        if ((task.evidences?.length ?? 0) === 0) {
                                                                            setViewingTask(task);
                                                                        } else {
                                                                            handleOpenSubmitTaskReview(task);
                                                                        }
                                                                    }}
                                                                    title={
                                                                        (task.evidences?.length ?? 0) === 0
                                                                            ? 'Open task to attach Evidence / MOV before submitting'
                                                                            : 'Submit task for Committee Chair review'
                                                                    }
                                                                    className="cursor-pointer"
                                                                >
                                                                    <Send className="w-3.5 h-3.5 mr-1" />
                                                                    <span>Submit for Review</span>
                                                                </Button>
                                                            )}

                                                        <Button
                                                            type="button"
                                                            variant="secondary"
                                                            size="sm"
                                                            onClick={() => setViewingTask(task)}
                                                            className="cursor-pointer"
                                                        >
                                                            Open
                                                        </Button>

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
                            </Card>
                        ) : (
                            <Card className="p-8 text-center space-y-2">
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
                            </Card>
                        )
                    ) : !isInlineAddingTask ? (
                        <EmptyState
                            title="No tasks created yet"
                            description="Break down this deliverable into actionable tasks and assign them to committee members."
                        />
                    ) : null}

                    {/* ClickUp-style Inline Task Creation Card (consistent with Add Committee) */}
                    {activity.can.createTask && (
                        isInlineAddingTask ? (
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

                                {/* Inline Metadata Row */}
                                <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
                                    <div className="inline-flex items-center gap-1.5 text-[color:var(--muted)]">
                                        <User className="w-3.5 h-3.5 shrink-0" />
                                        <select
                                            aria-label="Assignee"
                                            value={taskData.assigned_to}
                                            onChange={(e) => setTaskData('assigned_to', e.target.value)}
                                            required
                                            className="itask-borderless-input bg-transparent text-xs font-medium text-[color:var(--text)] cursor-pointer"
                                        >
                                            <option value="" disabled>Select assignee...</option>
                                            {eligibleAssignees.map((a) => (
                                                <option key={a.id} value={a.id}>
                                                    {a.name} ({a.role})
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="inline-flex items-center gap-1.5 text-[color:var(--muted)]">
                                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                                        <input
                                            type="date"
                                            aria-label="Target due date"
                                            value={taskData.due_date}
                                            onChange={(e) => setTaskData('due_date', e.target.value)}
                                            className="itask-borderless-input bg-transparent text-xs text-[color:var(--text)]"
                                        />
                                    </div>

                                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[color:var(--text)] cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={taskData.requires_review}
                                            onChange={(e) => setTaskData('requires_review', e.target.checked)}
                                            className="h-3.5 w-3.5 rounded border-[color:var(--border)] text-[color:var(--primary)] cursor-pointer"
                                        />
                                        <span>Requires Chair Review</span>
                                    </label>

                                    <button
                                        type="button"
                                        onClick={() => setShowInlineTaskExtras((prev) => !prev)}
                                        className="text-xs font-semibold text-[color:var(--primary)] hover:underline cursor-pointer ml-auto"
                                    >
                                        {showInlineTaskExtras ? 'Hide details' : '+ Description & Skills'}
                                    </button>
                                </div>
                                <InputError message={taskErrors.assigned_to} />
                                <InputError message={taskErrors.due_date} />

                                {showInlineTaskExtras && (
                                    <div className="pt-2 border-t border-[color:var(--border)] space-y-3">
                                        <textarea
                                            rows={2}
                                            value={taskData.description}
                                            onChange={(e) => setTaskData('description', e.target.value)}
                                            placeholder="Add description or instructions (optional)..."
                                            className="itask-borderless-input w-full bg-transparent text-xs text-[color:var(--text)] placeholder:text-[color:var(--muted)] resize-none"
                                        />
                                        <SkillRequirementPicker
                                            skillCatalog={skillCatalog}
                                            selectedIds={taskData.required_skill_ids}
                                            onChange={(ids) => setTaskData('required_skill_ids', ids)}
                                            disabled={taskProcessing}
                                            label="Relevant Task Competencies (Optional)"
                                        />
                                        <TaskAssigneeDeliberationPanel
                                            projectId={project.id}
                                            committeeId={committee.id}
                                            activityId={activity.id}
                                            taskTitle={taskData.title}
                                            taskDescription={taskData.description}
                                            requiredSkillIds={taskData.required_skill_ids}
                                            selectedUserId={taskData.assigned_to}
                                            onSelectAssignee={(userId) => {
                                                setTaskData('assigned_to', userId);
                                            }}
                                        />
                                    </div>
                                )}
                            </form>
                        ) : (
                            <button
                                type="button"
                                onClick={handleOpenCreateTask}
                                className="w-full rounded-[12px] border border-dashed border-[color:var(--border-strong)] hover:border-[color:var(--primary)] bg-[color:var(--card)]/40 hover:bg-[color:var(--card)] px-4 py-3 flex items-center justify-center gap-2 text-sm font-semibold text-[color:var(--muted)] hover:text-[color:var(--primary)] transition-colors cursor-pointer"
                            >
                                <Plus className="w-4 h-4" />
                                <span>Add Task</span>
                            </button>
                        )
                    )}

                {/* ── Task Details & Checklist Modal (Wide ClickUp-inspired Clean Layout) ── */}
                <Modal
                    isOpen={viewingTask !== null}
                    onClose={() => {
                        setViewingTask(null);
                        setConfirmReopenInModal(false);
                        setEditingChecklistId(null);
                        setChecklistError(null);
                    }}
                    title={viewingTask?.title ?? 'Task Details'}
                    description={`${activity.title} · ${committee.name}`}
                    maxWidth="4xl"
                >
                    {viewingTask && (() => {
                        const isAssignedToAnotherMember =
                            Boolean(viewingTask.assignee) && !viewingTask.is_assigned_to_me;
                        const isChecklistLockedForReview =
                            viewingTask.status === 'Under Review' ||
                            (viewingTask.requires_review && viewingTask.status === 'Completed');
                        const canInteractChecklist =
                            Boolean(viewingTask.can.manageChecklist) &&
                            !isAssignedToAnotherMember &&
                            !isChecklistLockedForReview;

                        return (
                        <div className="space-y-5 pt-1">
                            {/* ClickUp-style Borderless 2-Column Property Grid */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3 py-3 border-y border-[color:var(--border)] text-sm">
                                <div className="flex items-center gap-3 min-h-[32px]">
                                    <span className="w-28 shrink-0 inline-flex items-center gap-2 text-xs font-medium text-[color:var(--muted)]">
                                        <CircleDot className="w-3.5 h-3.5" />
                                        <span>Status</span>
                                    </span>
                                    {viewingTask.can.updateStatus &&
                                    getAvailableStatusOptions(viewingTask).length > 1 &&
                                    viewingTask.status !== 'Under Review' &&
                                    !(viewingTask.requires_review && viewingTask.status === 'Completed') ? (
                                        <select
                                            value={viewingTask.status}
                                            onChange={(e) =>
                                                handleTaskStatusChange(viewingTask, e.target.value as TaskStatus)
                                            }
                                            disabled={statusUpdatingTaskId === viewingTask.id}
                                            className={`text-xs font-semibold px-2.5 py-1 rounded-md border cursor-pointer focus:outline-none focus:ring-1 focus:ring-[color:var(--primary)] transition-colors ${getTaskStatusBadge(
                                                viewingTask.status
                                            )}`}
                                        >
                                            {getAvailableStatusOptions(viewingTask).map((opt) => (
                                                <option key={opt} value={opt} className="bg-[color:var(--card)] text-[color:var(--text)]">
                                                    {opt}
                                                </option>
                                            ))}
                                        </select>
                                    ) : (
                                        <span
                                            className={`inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-md border ${getTaskStatusBadge(
                                                viewingTask.status
                                            )}`}
                                        >
                                            {viewingTask.status}
                                        </span>
                                    )}
                                </div>

                                <div className="flex items-center gap-3 min-h-[32px]">
                                    <span className="w-28 shrink-0 inline-flex items-center gap-2 text-xs font-medium text-[color:var(--muted)]">
                                        <User className="w-3.5 h-3.5" />
                                        <span>Assignee</span>
                                    </span>
                                    <span className="text-sm font-medium text-[color:var(--text)] truncate">
                                        {viewingTask.assignee ? viewingTask.assignee.name : 'Unassigned'}
                                        {viewingTask.is_assigned_to_me ? ' (You)' : ''}
                                    </span>
                                </div>

                                <div className="flex items-center gap-3 min-h-[32px]">
                                    <span className="w-28 shrink-0 inline-flex items-center gap-2 text-xs font-medium text-[color:var(--muted)]">
                                        <Calendar className="w-3.5 h-3.5" />
                                        <span>Dates</span>
                                    </span>
                                    <span className="text-sm text-[color:var(--text)]">
                                        {viewingTask.started_at_date
                                            ? `Started ${viewingTask.started_at_date}`
                                            : 'Not started'}
                                        {' → '}
                                        {viewingTask.due_date ? `Due ${viewingTask.due_date}` : 'No due date'}
                                    </span>
                                </div>

                                <div className="flex items-center gap-3 min-h-[32px]">
                                    <span className="w-28 shrink-0 inline-flex items-center gap-2 text-xs font-medium text-[color:var(--muted)]">
                                        <Flag className="w-3.5 h-3.5" />
                                        <span>Priority</span>
                                    </span>
                                    <span className="text-sm font-medium text-[color:var(--text)]">
                                        {viewingTask.priority || 'Medium'}
                                    </span>
                                </div>

                                <div className="flex items-center gap-3 min-h-[32px] md:col-span-2">
                                    <span className="w-28 shrink-0 inline-flex items-center gap-2 text-xs font-medium text-[color:var(--muted)]">
                                        <Shield className="w-3.5 h-3.5" />
                                        <span>Review</span>
                                    </span>
                                    {viewingTask.requires_review ? (
                                        <span className="text-xs font-semibold text-purple-700 dark:text-purple-300">
                                            Committee Chair Review Required
                                        </span>
                                    ) : (
                                        <span className="text-sm text-[color:var(--muted)]">
                                            Standard (No Review)
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Contextual Workflow Action Banners */}
                            {viewingTask.status === 'Under Review' && (
                                <div className="p-3.5 bg-amber-50 dark:bg-amber-950/20 rounded-xl border border-amber-200 dark:border-amber-900/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                    <div className="flex items-start gap-2.5">
                                        <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                        <div className="space-y-0.5">
                                            <p className="text-xs font-bold text-amber-900 dark:text-amber-200">Task is Under Committee Chair Review</p>
                                            <p className="text-[11px] text-amber-700 dark:text-amber-400">
                                                {viewingTask.can.review
                                                    ? 'The assignee has submitted this task for verification.'
                                                    : 'Awaiting review and approval by the Committee Chair.'}
                                            </p>
                                        </div>
                                    </div>
                                    {viewingTask.can.review && (
                                        <div className="flex items-center gap-2 shrink-0">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                className="text-rose-700 dark:text-rose-400 border-rose-300 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs"
                                                onClick={() => handleOpenReturnTask(viewingTask)}
                                            >
                                                <AlertTriangle className="w-3.5 h-3.5 mr-1 text-rose-600 dark:text-rose-400" />
                                                <span>Return for Revision</span>
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="primary"
                                                size="sm"
                                                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                                                onClick={() => handleOpenApproveTask(viewingTask)}
                                            >
                                                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                                <span>Approve Task</span>
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            )}

                            {viewingTask.status === 'Returned' && viewingTask.requires_review && (
                                <div className="p-3.5 bg-rose-50 dark:bg-rose-950/20 rounded-xl border border-rose-200 dark:border-rose-900/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                    <div className="flex items-start gap-2.5">
                                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                                        <div className="space-y-0.5">
                                            <p className="text-xs font-bold text-rose-900 dark:text-rose-200">Task Returned for Revision</p>
                                            <p className="text-[11px] text-rose-700 dark:text-rose-400">
                                                Please review staff feedback, address the requested revisions, and continue work.
                                            </p>
                                        </div>
                                    </div>
                                    {(viewingTask.can.resubmit || viewingTask.is_assigned_to_me) && (
                                        <Button
                                            type="button"
                                            variant="primary"
                                            size="sm"
                                            onClick={() => handleResubmitTask(viewingTask)}
                                            disabled={taskActionProcessing}
                                            className="shrink-0 text-xs"
                                        >
                                            <RotateCcw className="w-3.5 h-3.5 mr-1" />
                                            <span>Continue Work (Resubmit)</span>
                                        </Button>
                                    )}
                                </div>
                            )}

                            {viewingTask.status === 'In Progress' && !viewingTask.requires_review && (viewingTask.can.updateStatus && viewingTask.is_assigned_to_me) && (
                                <div className="p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                                    <p className="text-xs text-[color:var(--muted)]">Standard task with normal completion workflow.</p>
                                    <Button
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                                        onClick={() => handleTaskStatusChange(viewingTask, 'Completed')}
                                    >
                                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                        <span>Mark as Completed</span>
                                    </Button>
                                </div>
                            )}

                            {viewingTask.status === 'Completed' &&
                                !viewingTask.requires_review &&
                                viewingTask.can.updateStatus &&
                                viewingTask.is_assigned_to_me && (
                                    <div className="p-3.5 bg-[color:var(--soft-surface)]/70 rounded-xl border border-[color:var(--border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                        {confirmReopenInModal ? (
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
                                                        onClick={() => setConfirmReopenInModal(false)}
                                                        disabled={statusUpdatingTaskId === viewingTask.id}
                                                    >
                                                        Cancel
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        variant="primary"
                                                        size="sm"
                                                        isLoading={statusUpdatingTaskId === viewingTask.id}
                                                        disabled={statusUpdatingTaskId === viewingTask.id}
                                                        onClick={() =>
                                                            handleTaskStatusChange(viewingTask, 'In Progress', true)
                                                        }
                                                    >
                                                        <RotateCcw className="w-3.5 h-3.5 mr-1" />
                                                        <span>Yes, Move to In Progress</span>
                                                    </Button>
                                                </div>
                                            </>
                                        ) : (
                                            <>
                                                <p className="text-xs text-[color:var(--muted)]">
                                                    Marked completed by mistake or need to continue working?
                                                </p>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    className="shrink-0 text-xs"
                                                    onClick={() => setConfirmReopenInModal(true)}
                                                >
                                                    <RotateCcw className="w-3.5 h-3.5 mr-1" />
                                                    <span>Reopen to In Progress</span>
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                )}

                            {/* Task Description */}
                            {viewingTask.description && (
                                <div className="space-y-1.5">
                                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[color:var(--muted)]">Description</h4>
                                    <p className="text-sm text-[color:var(--text)] leading-relaxed whitespace-pre-line">
                                        {viewingTask.description}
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
                                    {/* Progress indicator */}
                                    <div className="text-left sm:text-right">
                                        <motion.span
                                            key={viewingTask.checklist_items?.filter((i) => i.is_completed).length ?? 0}
                                            initial={{ scale: 1.15 }}
                                            animate={{ scale: 1 }}
                                            transition={{ type: 'spring', damping: 15 }}
                                            className="text-xs font-bold text-slate-700 dark:text-slate-200"
                                        >
                                            {viewingTask.checklist_items?.filter((i) => i.is_completed).length ?? 0} /{' '}
                                            {viewingTask.checklist_items?.length ?? 0} completed
                                        </motion.span>
                                        <div className="w-32 h-1.5 bg-[color:var(--soft-surface)] rounded-full mt-1 overflow-hidden">
                                            <motion.div
                                                className="h-full bg-emerald-500 rounded-full"
                                                initial={{ width: 0 }}
                                                animate={{
                                                    width: `${
                                                        viewingTask.checklist_items &&
                                                        viewingTask.checklist_items.length > 0
                                                            ? Math.round(
                                                                  (viewingTask.checklist_items.filter(
                                                                      (i) => i.is_completed
                                                                  ).length /
                                                                      viewingTask.checklist_items.length) *
                                                                      100
                                                              )
                                                            : 0
                                                    }%`,
                                                }}
                                                transition={{ type: 'spring', stiffness: 220, damping: 26 }}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Items List */}
                                <div className="space-y-2">
                                    {viewingTask.checklist_items && viewingTask.checklist_items.length > 0 ? (
                                        <motion.div
                                            variants={staggerContainer}
                                            initial="hidden"
                                            animate="visible"
                                            className="divide-y divide-[color:var(--border)] border border-[color:var(--border)] rounded-lg overflow-hidden bg-[color:var(--card)]"
                                        >
                                            <AnimatePresence mode="popLayout">
                                                {viewingTask.checklist_items.map((item) => (
                                                    <motion.div
                                                        key={item.id}
                                                        variants={rowVariant}
                                                        layout
                                                        whileHover={{ x: 2 }}
                                                        className={`p-3 flex items-start justify-between gap-3 transition-colors ${
                                                            item.is_completed ? 'bg-[color:var(--soft-surface)]/60' : 'hover:bg-[color:var(--soft-surface)]/40'
                                                        }`}
                                                    >
                                                        <div className="flex items-start gap-2.5 flex-1 min-w-0">
                                                            <button
                                                                type="button"
                                                                disabled={
                                                                    !canInteractChecklist || checklistProcessing
                                                                }
                                                                onClick={() => handleToggleChecklist(viewingTask, item)}
                                                                className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center transition-colors shrink-0 ${
                                                                    item.is_completed
                                                                        ? 'bg-[color:var(--primary)] border-[color:var(--primary)] text-white'
                                                                        : 'border-[color:var(--border)] hover:border-[color:var(--muted)] bg-[color:var(--card)]'
                                                                } ${
                                                                    canInteractChecklist
                                                                        ? 'cursor-pointer'
                                                                        : 'cursor-default opacity-75'
                                                                }`}
                                                                title={
                                                                    canInteractChecklist
                                                                        ? (item.is_completed ? 'Mark as incomplete' : 'Mark as complete')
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
                                                                        onChange={(e) =>
                                                                            setEditingChecklistContent(e.target.value)
                                                                        }
                                                                        className="w-full px-2.5 py-1 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md focus:outline-none focus:ring-1 focus:ring-orange-500"
                                                                        autoFocus
                                                                        maxLength={500}
                                                                    />
                                                                    <div className="flex items-center gap-1.5">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                handleSaveEditChecklist(viewingTask, item)
                                                                            }
                                                                            disabled={checklistProcessing}
                                                                            className="px-2 py-0.5 rounded text-[11px] font-semibold text-white bg-[color:var(--primary)] hover:opacity-90 transition-opacity"
                                                                        >
                                                                            Save
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setEditingChecklistId(null)}
                                                                            className="px-2 py-0.5 rounded text-[11px] text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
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

                                                        {canInteractChecklist &&
                                                            editingChecklistId !== item.id && (
                                                                <div className="flex items-center gap-1 shrink-0">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            setEditingChecklistId(item.id);
                                                                            setEditingChecklistContent(item.content);
                                                                        }}
                                                                        className="p-1 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer"
                                                                        title="Edit item"
                                                                    >
                                                                        <Edit3 className="w-3.5 h-3.5" />
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            handleDeleteChecklist(viewingTask, item)
                                                                        }
                                                                        disabled={checklistProcessing}
                                                                        className="p-1 text-slate-400 dark:text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded transition-colors cursor-pointer"
                                                                        title="Delete item"
                                                                    >
                                                                        <Trash2 className="w-3.5 h-3.5" />
                                                                    </button>
                                                                </div>
                                                            )}
                                                    </motion.div>
                                                ))}
                                            </AnimatePresence>
                                        </motion.div>
                                    ) : (
                                        <div className="p-4 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-center bg-slate-50/50 dark:bg-slate-900/30 text-xs text-slate-500 dark:text-slate-400">
                                            No checklist items created for this task yet.
                                        </div>
                                    )}

                                    {/* Add Checklist Item Form */}
                                    <AnimatePresence>
                                        {canInteractChecklist && (
                                            <motion.form
                                                initial={{ opacity: 0, height: 0, y: -4 }}
                                                animate={{ opacity: 1, height: 'auto', y: 0 }}
                                                exit={{ opacity: 0, height: 0, y: -4 }}
                                                transition={{ type: 'spring', damping: 25, stiffness: 350 }}
                                                onSubmit={(e) => handleAddChecklistItem(e, viewingTask)}
                                                className="pt-2"
                                            >
                                                <div className="flex items-center gap-2 p-0.5">
                                                    <input
                                                        type="text"
                                                        value={newChecklistContent}
                                                        onChange={(e) => setNewChecklistContent(e.target.value)}
                                                        placeholder="Add a new checklist item..."
                                                        maxLength={500}
                                                        className="flex-1 px-3 py-1.5 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-lg shadow-2xs focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 placeholder:text-[color:var(--muted)]"
                                                    />
                                                    <Button
                                                        type="submit"
                                                        variant="primary"
                                                        size="sm"
                                                        disabled={checklistProcessing || !newChecklistContent.trim()}
                                                        isLoading={checklistProcessing}
                                                    >
                                                        <Plus className="w-3.5 h-3.5 mr-1" />
                                                        <span>Add Item</span>
                                                    </Button>
                                                </div>
                                                {checklistError && (
                                                    <p className="text-[11px] text-rose-600 mt-1 font-medium">
                                                        {checklistError}
                                                    </p>
                                                )}
                                            </motion.form>
                                        )}
                                    </AnimatePresence>
                                </div>
                            </div>

                            {/* Evidence / MOV Section */}
                            <div className="space-y-3 pt-3 border-t border-[color:var(--border)]">
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5 flex-wrap">
                                            <Paperclip className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                                            <span>Evidence / MOV</span>
                                            {viewingTask.requires_review && (
                                                <>
                                                    <span className="text-rose-500 font-bold">*</span>
                                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-normal normal-case bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60">
                                                        Required
                                                    </span>
                                                </>
                                            )}
                                        </h4>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                            {viewingTask.requires_review
                                                ? 'Supporting evidence (MOV) is required before submitting this task for staff review.'
                                                : 'Attach supporting evidence or MOV files for this task.'}
                                        </p>
                                    </div>
                                    {viewingTask.evidences && viewingTask.evidences.length > 0 && (
                                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 shrink-0">
                                            {viewingTask.evidences.length} {viewingTask.evidences.length === 1 ? 'file' : 'files'}
                                        </span>
                                    )}
                                </div>

                                {/* Upload Evidence Form (placed above uploaded files for clear UX) */}
                                {viewingTask.can.uploadEvidence && (
                                    <form
                                        onSubmit={(e) => handleUploadEvidence(e, viewingTask)}
                                        className={`p-3.5 rounded-xl border space-y-2.5 ${
                                            viewingTask.requires_review && (viewingTask.evidences?.length ?? 0) === 0
                                                ? 'border-2 border-dashed border-orange-300 dark:border-orange-800/70 bg-orange-50/40 dark:bg-orange-950/15'
                                                : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40'
                                        }`}
                                    >
                                        <div className="space-y-1.5">
                                            <label className="block text-xs font-semibold text-[color:var(--text)]">
                                                Upload Supporting Evidence
                                                {viewingTask.requires_review && (
                                                    <span className="text-rose-500 font-bold ml-1">*</span>
                                                )}
                                            </label>
                                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                                <input
                                                    id="task-evidence-file-input"
                                                    type="file"
                                                    onChange={(e) => {
                                                        setEvidenceFile(e.target.files?.[0] ?? null);
                                                        setEvidenceError(null);
                                                    }}
                                                    className="sr-only"
                                                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.txt,.xls,.xlsx,.zip"
                                                />
                                                <label
                                                    htmlFor="task-evidence-file-input"
                                                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] hover:border-[color:var(--primary)] text-xs font-semibold text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors cursor-pointer shrink-0"
                                                >
                                                    <Plus className="w-3.5 h-3.5" />
                                                    <span>{evidenceFile ? 'Change File' : 'Add Evidence'}</span>
                                                </label>
                                                {evidenceFile && (
                                                    <span
                                                        className="text-xs font-medium text-[color:var(--text)] truncate max-w-[180px]"
                                                        title={evidenceFile.name}
                                                    >
                                                        {evidenceFile.name}
                                                    </span>
                                                )}
                                                <input
                                                    type="text"
                                                    value={evidenceRemarks}
                                                    onChange={(e) => setEvidenceRemarks(e.target.value)}
                                                    placeholder="Remarks or notes (optional)"
                                                    maxLength={500}
                                                    className="flex-1 px-3 py-1.5 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-lg shadow-2xs focus:outline-none focus:ring-1 focus:ring-orange-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                                                />
                                                <Button
                                                    type="submit"
                                                    variant="primary"
                                                    size="sm"
                                                    disabled={evidenceProcessing || !evidenceFile}
                                                    isLoading={evidenceProcessing}
                                                    className="shrink-0"
                                                >
                                                    <Upload className="w-3.5 h-3.5 mr-1" />
                                                    <span>Upload</span>
                                                </Button>
                                            </div>
                                        </div>
                                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                            Allowed formats: PDF, Word, Excel, PNG, JPG, TXT, ZIP (max 10MB).
                                        </p>
                                        {evidenceSuccess && (
                                            <p className="text-[11px] text-emerald-600 font-medium">
                                                {evidenceSuccess}
                                            </p>
                                        )}
                                        {evidenceError && (
                                            <p className="text-[11px] text-rose-600 font-medium">
                                                {evidenceError}
                                            </p>
                                        )}
                                    </form>
                                )}

                                {/* Evidence List */}
                                {viewingTask.evidences && viewingTask.evidences.length > 0 ? (
                                    <div className="space-y-2">
                                        {viewingTask.evidences.map((ev) => (
                                            <div
                                                key={ev.id}
                                                className="p-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] hover:border-slate-400 dark:hover:border-slate-600 transition-colors flex items-start justify-between gap-3"
                                            >
                                                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                                    <div className="p-2 rounded-md bg-orange-50 dark:bg-orange-950/30 text-[color:var(--primary)] shrink-0 mt-0.5">
                                                        <FileText className="w-4 h-4" />
                                                    </div>
                                                    <div className="min-w-0 flex-1 space-y-1">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <a
                                                                href={ev.download_url}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-[color:var(--primary)] transition-colors truncate max-w-xs sm:max-w-md cursor-pointer"
                                                                title={ev.original_name}
                                                            >
                                                                {ev.original_name}
                                                            </a>
                                                            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded">
                                                                {ev.file_size_formatted}
                                                            </span>
                                                        </div>
                                                        {ev.remarks && (
                                                            <p className="text-[11px] text-slate-600 dark:text-slate-300 italic">
                                                                "{ev.remarks}"
                                                            </p>
                                                        )}
                                                        <div className="flex items-center gap-3 text-[10px] text-slate-400 dark:text-slate-500 flex-wrap">
                                                            {ev.uploader && (
                                                                <span className="flex items-center gap-1">
                                                                    <User className="w-3 h-3" />
                                                                    <span>{ev.uploader.name}</span>
                                                                </span>
                                                            )}
                                                            {ev.uploaded_at && (
                                                                <span className="flex items-center gap-1">
                                                                    <Clock className="w-3 h-3" />
                                                                    <span>{ev.uploaded_at}</span>
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                                                    <a
                                                        href={ev.download_url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer"
                                                        title="Download / View evidence file"
                                                    >
                                                        <Download className="w-3 h-3" />
                                                        <span>Download</span>
                                                    </a>
                                                    {ev.can.delete && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setDeletingEvidence({ task: viewingTask, evidence: ev })}
                                                            className="p-1 text-slate-400 dark:text-slate-500 hover:text-rose-600 rounded transition-colors cursor-pointer"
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
                                    <div className="p-4 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-center bg-slate-50/50 dark:bg-slate-900/30 text-xs text-slate-500 dark:text-slate-400">
                                        No evidence uploaded yet.
                                    </div>
                                )}
                            </div>

                            {/* Modal Footer */}
                            <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-between">
                                <div>
                                    {viewingTask.can.delete && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setDeletingTask(viewingTask);
                                                setViewingTask(null);
                                            }}
                                            className="inline-flex items-center gap-1 text-xs text-rose-600 hover:text-rose-700 cursor-pointer"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                            <span>Delete Task</span>
                                        </button>
                                    )}
                                </div>
                                <div className="flex items-center gap-2 flex-wrap justify-end">
                                    {viewingTask.can.update && viewingTask.can.delete && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => {
                                                handleOpenEditTask(viewingTask);
                                                setViewingTask(null);
                                            }}
                                        >
                                            <Edit3 className="w-3.5 h-3.5 mr-1" />
                                            <span>Edit Task</span>
                                        </Button>
                                    )}
                                    {(viewingTask.status === 'To Do' || viewingTask.status === 'In Progress') &&
                                        viewingTask.requires_review &&
                                        (viewingTask.can.submitReview || viewingTask.is_assigned_to_me) && (
                                            <Button
                                                type="button"
                                                variant="primary"
                                                disabled={(viewingTask.evidences?.length ?? 0) === 0}
                                                title={
                                                    (viewingTask.evidences?.length ?? 0) === 0
                                                        ? 'Attach at least 1 Evidence / MOV file above before submitting'
                                                        : 'Submit task for staff review'
                                                }
                                                onClick={() => handleOpenSubmitTaskReview(viewingTask)}
                                            >
                                                <Send className="w-3.5 h-3.5 mr-1.5" />
                                                <span>Submit for Review</span>
                                            </Button>
                                        )}
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        onClick={() => setViewingTask(null)}
                                    >
                                        Close
                                    </Button>
                                </div>
                            </div>
                        </div>
                        );
                    })()}
                </Modal>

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
                                disabled={submitProcessing}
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
                                disabled={reviewProcessing}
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
                                    <option value="Completed">Completed</option>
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
                            <Label htmlFor="edit-task-assignee">Assignee *</Label>
                            <select
                                id="edit-task-assignee"
                                name="assigned_to"
                                value={editTaskData.assigned_to}
                                onChange={(e) => setEditTaskData('assigned_to', e.target.value)}
                                required
                                className="w-full px-3 py-2 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)] transition-colors cursor-pointer"
                            >
                                <option value="" disabled>-- Select an Assignee --</option>
                                {editingTask?.assignee && !eligibleAssignees.some((a) => String(a.id) === String(editingTask.assignee?.id)) && (
                                    <option value={editingTask.assignee.id}>
                                        {editingTask.assignee.name}
                                    </option>
                                )}
                                {eligibleAssignees.map((assignee) => (
                                    <option key={assignee.id} value={assignee.id}>
                                        {assignee.name} ({assignee.role})
                                    </option>
                                ))}
                            </select>
                            <InputError message={editTaskErrors.assigned_to} />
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
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-normal">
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
                                <option value="Under Review">Under Review</option>
                                <option value="Completed">Completed</option>
                                <option value="Returned">Returned</option>
                            </select>
                            <InputError message={editActivityErrors.status} />
                        </div>

                        <SkillRequirementPicker
                            skillCatalog={skillCatalog}
                            selectedIds={editActivityData.required_skill_ids}
                            onChange={(ids) => setEditActivityData('required_skill_ids', ids)}
                            disabled={editActivityProcessing}
                            label="Relevant Deliverable Competencies (Optional)"
                        />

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
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                                Deliverable
                            </span>
                            <p className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-1">
                                {activity.title}
                            </p>
                        </div>

                        {/* Recipient Scope Explanation */}
                        <div className="p-3.5 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800">
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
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

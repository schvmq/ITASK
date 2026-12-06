import React, { useState, useEffect } from 'react';
import { Head, Link, useForm, router } from '@inertiajs/react';
import axios from 'axios';
import { motion, AnimatePresence } from 'motion/react';
import { staggerContainer, cardVariant, rowVariant } from '@/animations';
import { AppLayout } from '@/Layouts/AppLayout';
import { Modal } from '@/Components/Modal';
import { FormField } from '@/Components/FormField';
import { Label } from '@/Components/Label';
import { InputError } from '@/Components/InputError';
import { Button } from '@/Components/Button';
import { TaskAssigneeDeliberationPanel, type DeliberationRecommendation } from '@/Components/TaskAssigneeDeliberationPanel';
import {
    ArrowLeft,
    Bell,
    Calendar,
    Check,
    CheckCircle2,
    CheckSquare,
    ChevronRight,
    Clock,
    Download,
    Edit3,
    FileText,
    Layers,
    ListTodo,
    Paperclip,
    Plus,
    RotateCcw,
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
    requires_review?: boolean;
    due_date: string | null;
    due_date_raw: string | null;
    assignee: AssigneeItem | null;
    is_assigned_to_me?: boolean;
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
}

export default function ActivityShow({
    project,
    committee,
    activity,
    eligibleAssignees = [],
}: ActivityShowProps) {
    // Modals state
    const [isCreateTaskModalOpen, setIsCreateTaskModalOpen] = useState(false);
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

    // Evidence interaction state
    const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
    const [evidenceRemarks, setEvidenceRemarks] = useState('');
    const [evidenceProcessing, setEvidenceProcessing] = useState(false);
    const [evidenceError, setEvidenceError] = useState<string | null>(null);
    const [evidenceSuccess, setEvidenceSuccess] = useState<string | null>(null);
    const [deletingEvidence, setDeletingEvidence] = useState<{ task: TaskItem; evidence: TaskEvidenceData } | null>(null);
    const [deletingEvidenceProcessing, setDeletingEvidenceProcessing] = useState(false);
    const [deliberatedCandidate, setDeliberatedCandidate] = useState<{ id: number; name: string; email: string } | null>(null);
    const [deliberationScores, setDeliberationScores] = useState<Record<number, number>>({});
    const [bestFitId, setBestFitId] = useState<number | null>(null);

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

    // Reset evidence form state when switching or closing tasks
    useEffect(() => {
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
        from_deliberation: false,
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
        from_deliberation: false,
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
        setDeliberatedCandidate(null);
        setTaskData({
            title: '',
            description: '',
            due_date: '',
            status: 'To Do',
            requires_review: false,
            assigned_to: '',
        });
        setIsCreateTaskModalOpen(true);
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
                onSuccess: () => {
                    setIsCreateTaskModalOpen(false);
                    resetTaskForm();
                    setDeliberatedCandidate(null);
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

    const handleTaskStatusChange = (task: TaskItem, newStatus: TaskItem['status']) => {
        if (task.status === newStatus) return;

        if (viewingTask && viewingTask.id === task.id) {
            setViewingTask({ ...viewingTask, status: newStatus });
        }

        setStatusUpdatingTaskId(task.id);
        router.patch(
            `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${task.id}`,
            { status: newStatus },
            {
                preserveScroll: true,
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
            // Normal task: can do To Do -> In Progress -> Completed
            if (task.status === 'Completed') {
                return ['Completed'] as TaskStatus[];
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
            await axios.patch(
                `/projects/${project.id}/committees/${committee.id}/activities/${activity.id}/tasks/${task.id}/checklist/${item.id}`,
                { is_completed: nextCompleted }
            );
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

    const completedTasksCount = tasksList.filter((t) => t.status === 'Completed').length;
    const taskProgressPercent =
        activity.progress !== undefined
            ? Math.round(activity.progress)
            : (tasksList.length > 0 ? Math.round((completedTasksCount / tasksList.length) * 100) : 0);

    const [taskFilter, setTaskFilter] = useState<'all' | 'to_do' | 'under_review' | 'in_progress' | 'returned' | 'completed' | 'my_tasks'>('all');

    const toDoTasks = tasksList.filter((t) => t.status === 'To Do');
    const tasksAwaitingReview = tasksList.filter((t) => t.status === 'Under Review');
    const inProgressTasks = tasksList.filter((t) => t.status === 'In Progress');
    const returnedTasks = tasksList.filter((t) => t.status === 'Returned');
    const completedTasks = tasksList.filter((t) => t.status === 'Completed');
    const myTasks = tasksList.filter((t) => t.is_assigned_to_me);

    const filteredTasks = tasksList.filter((task) => {
        if (taskFilter === 'to_do') return task.status === 'To Do';
        if (taskFilter === 'under_review') return task.status === 'Under Review';
        if (taskFilter === 'in_progress') return task.status === 'In Progress';
        if (taskFilter === 'returned') return task.status === 'Returned';
        if (taskFilter === 'completed') return task.status === 'Completed';
        if (taskFilter === 'my_tasks') return Boolean(task.is_assigned_to_me);
        return true;
    });

    const allTasksCompleted = tasksList.length > 0 && completedTasksCount === tasksList.length;

    return (
        <AppLayout>
            <Head title={`${activity.title} — ${committee.name}`} />

            <div className="max-w-6xl mx-auto space-y-6">
                {/* ── Breadcrumb Navigation ── */}
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                    <Link
                        href="/projects"
                        className="hover:text-[color:var(--primary)] transition-colors"
                    >
                        Events
                    </Link>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                    <Link
                        href={`/projects/${project.id}`}
                        className="hover:text-[color:var(--primary)] transition-colors truncate max-w-[180px]"
                    >
                        {project.title}
                    </Link>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                    <Link
                        href={`/projects/${project.id}/committees/${committee.id}`}
                        className="hover:text-[color:var(--primary)] transition-colors truncate max-w-[180px]"
                    >
                        {committee.name}
                    </Link>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                    <span className="font-semibold text-slate-700 dark:text-slate-200 truncate max-w-[200px]">
                        {activity.title}
                    </span>
                </div>

                {/* ── Workflow Status Banners ── */}

                {/* 1. Returned for Revision Banner */}
                {(activity.status === 'Returned' || activity.status === 'Returned for Revision') && (
                    <div className="bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 rounded-xl p-5 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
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
                                    <div className="mt-1 p-3 rounded-lg bg-[color:var(--card)] border border-rose-200 dark:border-rose-900/50 text-xs text-rose-800 dark:text-rose-300 leading-relaxed">
                                        <span className="font-semibold block mb-0.5 text-rose-900 dark:text-rose-200">Committee Chair Review Feedback:</span>
                                        {activity.review_feedback}
                                    </div>
                                )}
                                <p className="text-xs text-rose-700 dark:text-rose-400 pt-0.5">
                                    Please revise your assigned tasks to address the reviewer feedback. You may resubmit the deliverable when finished.
                                </p>
                            </div>
                        </div>
                        {activity.can.submit && (
                            <Button
                                type="button"
                                variant="primary"
                                onClick={handleOpenSubmitModal}
                                className="shrink-0 self-start md:self-center"
                            >
                                <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                                <span>Resubmit Deliverable</span>
                            </Button>
                        )}
                    </div>
                )}

                {/* 2. Under Review Banner */}
                {activity.status === 'Under Review' && (
                    <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-xl p-5 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                        <div className="flex items-start gap-3">
                            <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                            <div className="space-y-1">
                                <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">Deliverable is Under Review</h3>
                                <p className="text-xs text-amber-700 dark:text-amber-400">
                                    This deliverable has been submitted and is currently awaiting verification by the Committee Chair.
                                </p>
                                {activity.submission_notes && (
                                    <div className="mt-2 p-2.5 rounded-lg bg-[color:var(--card)] border border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300">
                                        <span className="font-semibold text-amber-900 dark:text-amber-200">Member Submission Note: </span>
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
                                    className="text-rose-700 border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                                    onClick={handleOpenReviewReturnModal}
                                >
                                    <AlertTriangle className="w-3.5 h-3.5 mr-1 text-rose-600" />
                                    <span>Return for Revision</span>
                                </Button>
                                <Button
                                    type="button"
                                    variant="primary"
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                                    onClick={handleOpenReviewCompleteModal}
                                >
                                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                    <span>Mark Completed</span>
                                </Button>
                            </div>
                        )}
                    </div>
                )}

                {/* 3. Completed Banner */}
                {activity.status === 'Completed' && (
                    <div className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 rounded-xl p-5 shadow-xs flex items-start gap-3">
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
                                <p className="text-[11px] text-emerald-800 dark:text-emerald-300 pt-1">
                                    <span className="font-semibold">Submission note: </span>
                                    {activity.submission_notes}
                                </p>
                            )}
                        </div>
                    </div>
                )}

                {/* ── Deliverable Header (aligned with Committee header style) ── */}
                <div className="space-y-4 pb-5 border-b border-[color:var(--border)]">
                    <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                            <div className="flex items-center gap-2.5 flex-wrap">
                                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                                    {activity.title}
                                </h1>
                                <span
                                    className={`inline-flex items-center text-xs font-semibold px-2.5 py-0.5 rounded-full border ${getActivityStatusBadge(
                                        activity.status
                                    )}`}
                                >
                                    {activity.status}
                                </span>
                            </div>

                            <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                                {activity.start_date && (
                                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                                        <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                                        <span>Start: {activity.start_date}</span>
                                    </span>
                                )}
                                {activity.start_date && activity.due_date && (
                                    <span className="text-slate-300 dark:text-slate-600">•</span>
                                )}
                                {activity.due_date && (
                                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                                        <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                                        <span>Target Due: {activity.due_date}</span>
                                    </span>
                                )}
                                {activity.creator && (
                                    <>
                                        <span className="text-slate-300 dark:text-slate-600">•</span>
                                        <span className="inline-flex items-center gap-1.5">
                                            <User className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                                            <span>Created by {activity.creator.name}</span>
                                        </span>
                                    </>
                                )}
                            </div>

                            {activity.description && (
                                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line pt-1">
                                    {activity.description}
                                </p>
                            )}
                        </div>

                        {/* Action Controls */}
                        <div className="flex items-center gap-2 self-start shrink-0 flex-wrap">
                            <Link
                                href={`/projects/${project.id}/timeline`}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors shadow-2xs"
                            >
                                <Calendar className="w-3.5 h-3.5 text-white" />
                                <span>View in Timeline</span>
                            </Link>

                            {/* Send Reminder Action (Authorized Project Leader & Staff only) */}
                            {activity.can.sendReminder && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="primary"
                                    onClick={handleOpenReminderModal}
                                    leftIcon={<Bell className="w-3.5 h-3.5 text-white" />}
                                    className="font-semibold shadow-2xs"
                                >
                                    <span>Send Reminders</span>
                                </Button>
                            )}

                            {/* Member Submit for Review button */}
                            {activity.can.submit && activity.status !== 'Returned for Revision' && (
                                <Button
                                    type="button"
                                    variant="primary"
                                    size="sm"
                                    onClick={handleOpenSubmitModal}
                                >
                                    <Send className="w-3.5 h-3.5 mr-1" />
                                    <span>Submit Deliverable for Review</span>
                                </Button>
                            )}

                            {/* Staff Edit Activity */}
                            {activity.can.update && (
                                <button
                                    type="button"
                                    onClick={handleOpenEditActivity}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-[color:var(--card)] border border-[color:var(--border)] hover:bg-[color:var(--soft-surface)] transition-colors shadow-2xs cursor-pointer"
                                >
                                    <Edit3 className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                                    <span>Edit</span>
                                </button>
                            )}

                            {/* Staff Delete Activity */}
                            {activity.can.delete && (
                                <button
                                    type="button"
                                    onClick={() => setIsDeleteActivityModalOpen(true)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 bg-[color:var(--card)] border border-rose-200 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors shadow-2xs cursor-pointer"
                                >
                                    <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                                    <span>Delete</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Deliverable Progress Bar */}
                    <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-500 dark:text-slate-400">
                                Deliverable Progress ({completedTasksCount} / {activity.tasks.length} tasks)
                            </span>
                            <span className="px-2 py-0.5 rounded-full font-bold tabular-nums text-[10px] border bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
                                {taskProgressPercent >= 100 ? 'Complete (100%)' : `${taskProgressPercent}%`}
                            </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden p-[0.5px]">
                            <motion.div
                                className="h-full rounded-full bg-emerald-500"
                                initial={{ width: 0 }}
                                animate={{ width: `${taskProgressPercent > 0 ? Math.max(3, taskProgressPercent) : 0}%` }}
                                transition={{ type: 'spring', stiffness: 220, damping: 26 }}
                            />
                        </div>
                    </div>
                </div>

                {/* ── Ready for Review Submission Callout (for Members) ── */}
                {allTasksCompleted && activity.status === 'In Progress' && activity.can.submit && (
                    <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-2xs">
                        <div className="flex items-start gap-2.5">
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                            <div className="space-y-0.5">
                                <p className="text-xs font-bold text-emerald-950">
                                    All {activity.tasks.length} Tasks Completed!
                                </p>
                                <p className="text-[11px] text-emerald-800">
                                    This deliverable is ready for submission. Submit it to your Committee Chair for verification and approval.
                                </p>
                            </div>
                        </div>
                        <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={handleOpenSubmitModal}
                            className="shrink-0 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                            <Send className="w-3.5 h-3.5 mr-1" />
                            <span>Submit Deliverable for Review</span>
                        </Button>
                    </div>
                )}

                {/* ── Tasks Section ── */}
                <div className="bg-[color:var(--card)] rounded-xl border border-[color:var(--border)] p-6 shadow-xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[color:var(--border)]">
                        <div>
                            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                                Deliverable Tasks ({activity.tasks.length})
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                Actionable work items executed by committee members
                            </p>
                        </div>
                        {activity.can.createTask && (
                            <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={handleOpenCreateTask}
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add Task</span>
                            </Button>
                        )}
                    </div>

                    {/* ── Staff Review Queue (Tasks Awaiting Review) ── */}
                    {/* ── Staff Review Queue (Tasks Awaiting Review) ── */}
                    {tasksAwaitingReview.length > 0 && (
                        <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50/70 dark:bg-amber-950/20 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                                    <h4 className="text-xs font-bold text-amber-950 dark:text-amber-200 uppercase tracking-wider">
                                        Committee Chair Review Queue ({tasksAwaitingReview.length} awaiting review)
                                    </h4>
                                </div>
                                <span className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                                    {activity.can.review ? 'Action required: Review task deliverables below' : 'Awaiting Committee Chair review'}
                                </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {tasksAwaitingReview.map((revTask) => {
                                    const count = revTask.checklist_items ? revTask.checklist_items.length : 0;
                                    const done = revTask.checklist_items ? revTask.checklist_items.filter((i) => i.is_completed).length : 0;

                                    return (
                                        <div
                                            key={revTask.id}
                                            className="p-3 bg-white dark:bg-[#181D24] rounded-lg border border-amber-200 dark:border-amber-900/40 shadow-2xs flex flex-col justify-between space-y-2.5"
                                        >
                                            <div className="space-y-1">
                                                <div className="flex items-start justify-between gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => setViewingTask(revTask)}
                                                        className="text-xs font-bold text-slate-900 dark:text-slate-100 hover:text-[color:var(--primary)] transition-colors text-left line-clamp-1 cursor-pointer"
                                                    >
                                                        {revTask.title}
                                                    </button>
                                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border border-purple-200 dark:border-purple-900/50 bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 shrink-0">
                                                        <Shield className="w-2.5 h-2.5 text-purple-600 dark:text-purple-400" />
                                                        <span>Review Required</span>
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                                                    <span className="flex items-center gap-1">
                                                        <User className="w-3 h-3 text-slate-400" />
                                                        <span>{revTask.assignee ? revTask.assignee.name : 'Unassigned'}</span>
                                                    </span>
                                                    {revTask.due_date && (
                                                        <span className="flex items-center gap-1">
                                                            <Calendar className="w-3 h-3 text-slate-400" />
                                                            <span>Due: {revTask.due_date}</span>
                                                        </span>
                                                    )}
                                                    <span className="flex items-center gap-1">
                                                        <CheckSquare className="w-3 h-3 text-slate-400" />
                                                        <span>Checklist: {done}/{count}</span>
                                                    </span>
                                                    {revTask.evidences && revTask.evidences.length > 0 && (
                                                        <span className="flex items-center gap-1 font-semibold text-orange-700 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/30 px-1.5 py-0.5 rounded border border-orange-200 dark:border-orange-900/50">
                                                            <Paperclip className="w-2.5 h-2.5 text-orange-600 dark:text-orange-400" />
                                                            <span>MOV: {revTask.evidences.length}</span>
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="pt-2 border-t border-amber-100 dark:border-amber-900/40 flex items-center justify-between gap-2 flex-wrap">
                                                <button
                                                    type="button"
                                                    onClick={() => setViewingTask(revTask)}
                                                    className="text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                                                >
                                                    View Details
                                                </button>

                                                {revTask.can.review && (
                                                    <div className="flex items-center gap-1.5">
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            className="text-rose-700 dark:text-rose-400 border-rose-300 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-[11px] h-7 px-2"
                                                            onClick={() => handleOpenReturnTask(revTask)}
                                                            disabled={taskActionProcessing}
                                                        >
                                                            <AlertTriangle className="w-3 h-3 mr-1 text-rose-600 dark:text-rose-400" />
                                                            <span>Return</span>
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            variant="primary"
                                                            size="sm"
                                                            className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] h-7 px-2"
                                                            onClick={() => handleOpenApproveTask(revTask)}
                                                            disabled={taskActionProcessing}
                                                        >
                                                            <CheckCircle2 className="w-3 h-3 mr-1" />
                                                            <span>Approve</span>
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

                    {/* ── Task Filter Tabs ── */}
                    {activity.tasks.length > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap pt-1 pb-1 border-b border-slate-100 dark:border-slate-800 text-xs">
                            <button
                                type="button"
                                onClick={() => setTaskFilter('all')}
                                className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                                    taskFilter === 'all'
                                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-2xs'
                                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                                }`}
                            >
                                All ({activity.tasks.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setTaskFilter('to_do')}
                                className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                                    taskFilter === 'to_do'
                                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-2xs'
                                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                                }`}
                            >
                                To Do ({toDoTasks.length})
                            </button>

                            <button
                                type="button"
                                onClick={() => setTaskFilter('under_review')}
                                className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                                    taskFilter === 'under_review'
                                        ? 'bg-amber-600 text-white shadow-2xs'
                                        : tasksAwaitingReview.length > 0
                                        ? 'text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 dark:text-amber-300 dark:bg-amber-950/40 dark:border-amber-900/50 dark:hover:bg-amber-900/40'
                                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                                }`}
                            >
                                <span>Needs Review</span>
                                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                                    taskFilter === 'under_review' ? 'bg-amber-700 text-white' : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                                }`}>
                                    {tasksAwaitingReview.length}
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setTaskFilter('in_progress')}
                                className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                                    taskFilter === 'in_progress'
                                        ? 'bg-blue-600 text-white shadow-2xs'
                                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                                }`}
                            >
                                In Progress ({inProgressTasks.length})
                            </button>

                            <button
                                type="button"
                                onClick={() => setTaskFilter('returned')}
                                className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                                    taskFilter === 'returned'
                                        ? 'bg-rose-600 text-white shadow-2xs'
                                        : returnedTasks.length > 0
                                        ? 'text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 dark:text-rose-300 dark:bg-rose-950/40 dark:border-rose-900/50 dark:hover:bg-rose-900/40'
                                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                                }`}
                            >
                                <span>Returned</span>
                                {returnedTasks.length > 0 && (
                                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                                        taskFilter === 'returned' ? 'bg-rose-700 text-white' : 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-300'
                                    }`}>
                                        {returnedTasks.length}
                                    </span>
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={() => setTaskFilter('completed')}
                                className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                                    taskFilter === 'completed'
                                        ? 'bg-emerald-600 text-white shadow-2xs'
                                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                                }`}
                            >
                                Completed ({completedTasks.length})
                            </button>

                            {myTasks.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setTaskFilter('my_tasks')}
                                    className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                                        taskFilter === 'my_tasks'
                                            ? 'bg-slate-800 dark:bg-slate-200 dark:text-slate-900 text-white shadow-2xs'
                                            : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                                    }`}
                                >
                                    My Tasks ({myTasks.length})
                                </button>
                            )}
                        </div>
                    )}

                    {activity.tasks.length > 0 ? (
                        filteredTasks.length > 0 ? (
                            <motion.div
                                variants={staggerContainer}
                                initial="hidden"
                                animate="visible"
                                className="divide-y divide-[color:var(--border)] border border-[color:var(--border)] rounded-xl overflow-hidden"
                            >
                                <AnimatePresence mode="popLayout">
                                    {filteredTasks.map((task) => {
                                        const checklistCount = task.checklist_items ? task.checklist_items.length : 0;
                                        const checklistCompleted = task.checklist_items
                                            ? task.checklist_items.filter((i) => i.is_completed).length
                                            : 0;

                                        return (
                                            <motion.div
                                                key={task.id}
                                                variants={rowVariant}
                                                layout
                                                whileHover={{ x: 2 }}
                                                className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-[color:var(--soft-surface)]/70 transition-colors"
                                            >
                                        <div className="space-y-2 max-w-2xl">
                                            {/* 1. Title */}
                                            <button
                                                type="button"
                                                onClick={() => setViewingTask(task)}
                                                className="text-sm font-bold text-slate-900 dark:text-slate-100 hover:text-[color:var(--primary)] transition-colors text-left cursor-pointer block"
                                            >
                                                {task.title}
                                            </button>

                                            {/* 2. Tags (Status & Review Required) */}
                                            <div className="flex items-center gap-2 flex-wrap">
                                                {/* Status Badge or Member Status Dropdown */}
                                                {task.can.updateStatus &&
                                                getAvailableStatusOptions(task).length > 1 &&
                                                task.status !== 'Under Review' &&
                                                task.status !== 'Completed' ? (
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
                                                            <option key={opt} value={opt} className="bg-white dark:bg-[#14181F] text-slate-900 dark:text-slate-100">
                                                                {opt}
                                                            </option>
                                                        ))}
                                                    </select>
                                                ) : (
                                                    <span
                                                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${getTaskStatusBadge(
                                                            task.status
                                                        )}`}
                                                    >
                                                        {task.status}
                                                    </span>
                                                )}

                                                {/* Review Required Badge */}
                                                {task.requires_review && (
                                                    <span
                                                        className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border border-purple-200 dark:border-purple-900/50 bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300"
                                                        title="Requires Staff Review before completion"
                                                    >
                                                        <Shield className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                                                        <span>Review Required</span>
                                                    </span>
                                                )}
                                            </div>

                                            {/* 3. Description */}
                                            {task.description && (
                                                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                                                    {task.description}
                                                </p>
                                            )}

                                            {/* 4. Metadata (Due Date, Assignee, Checklist, Evidence) */}
                                            <div className="flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5 flex-wrap">
                                                {task.due_date && (
                                                    <span className="flex items-center gap-1">
                                                        <Calendar className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                                                        <span>Due: {task.due_date}</span>
                                                    </span>
                                                )}
                                                <span className="flex items-center gap-1">
                                                    <User className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                                                    <span>
                                                        {task.assignee ? task.assignee.name : 'Unassigned'}
                                                        {task.is_assigned_to_me ? ' (You)' : ''}
                                                    </span>
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => setViewingTask(task)}
                                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-[color:var(--primary)] transition-colors cursor-pointer"
                                                >
                                                    <CheckSquare className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                                                    <span>
                                                        Checklist ({checklistCompleted}/{checklistCount})
                                                    </span>
                                                </button>
                                                {task.evidences && task.evidences.length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setViewingTask(task)}
                                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-700 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-900/50 px-1.5 py-0.5 rounded hover:bg-orange-100 dark:hover:bg-orange-900/50 transition-colors cursor-pointer"
                                                        title="Supporting Evidence / MOV uploaded"
                                                    >
                                                        <Paperclip className="w-3 h-3 text-orange-600 dark:text-orange-400" />
                                                        <span>
                                                            Evidence ({task.evidences.length})
                                                        </span>
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        {/* Task Management Actions */}
                                        <div className="flex items-center gap-2 self-start sm:self-center shrink-0 flex-wrap">
                                            {/* Member Resubmit button */}
                                            {task.requires_review &&
                                                task.status === 'Returned' &&
                                                (task.can.resubmit || task.is_assigned_to_me) && (
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => handleResubmitTask(task)}
                                                        disabled={taskActionProcessing}
                                                        className="text-[11px] h-7 px-2.5 text-rose-700 dark:text-rose-400 border-rose-300 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                                                    >
                                                        <RotateCcw className="w-3 h-3 mr-1" />
                                                        <span>Continue Work</span>
                                                    </Button>
                                                )}

                                            {/* Staff Review buttons (Under Review) */}
                                            {task.status === 'Under Review' && task.can.review && (
                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenReturnTask(task)}
                                                        className="px-2 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/40 border border-rose-200 dark:border-rose-900/40 rounded-md transition-colors cursor-pointer"
                                                    >
                                                        Return
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenApproveTask(task)}
                                                        className="px-2 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors cursor-pointer"
                                                    >
                                                        Approve
                                                    </button>
                                                </div>
                                            )}

                                            {/* Awaiting Review notice for non-reviewers */}
                                            {task.status === 'Under Review' && !task.can.review && (
                                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 px-2 py-1 rounded-md">
                                                    <Clock className="w-3 h-3 text-amber-500" />
                                                    <span>Awaiting Staff Review</span>
                                                </span>
                                            )}

                                            {/* Member normal task quick complete button */}
                                            {!task.requires_review &&
                                                (task.status === 'To Do' || task.status === 'In Progress') &&
                                                (checklistCount === 0 || checklistCompleted === checklistCount) &&
                                                (task.can.updateStatus && task.is_assigned_to_me) && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleTaskStatusChange(task, 'Completed')}
                                                        disabled={statusUpdatingTaskId === task.id}
                                                        className="px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 border border-emerald-200 dark:border-emerald-900/40 rounded-md transition-colors cursor-pointer"
                                                    >
                                                        <CheckCircle2 className="w-3 h-3 inline mr-1 text-emerald-600 dark:text-emerald-400" />
                                                        <span>Mark Completed</span>
                                                    </button>
                                                )}

                                            <button
                                                type="button"
                                                onClick={() => setViewingTask(task)}
                                                className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors cursor-pointer shadow-2xs"
                                            >
                                                Details & Checklist
                                            </button>
                                            {task.can.editDetails && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenEditTask(task)}
                                                    className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                                                    title="Edit Task"
                                                >
                                                    <Edit3 className="w-4 h-4" />
                                                </button>
                                            )}
                                            {task.can.delete && (
                                                <button
                                                    type="button"
                                                    onClick={() => setDeletingTask(task)}
                                                    className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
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
                            <div className="py-8 px-4 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30">
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    No tasks found matching the &ldquo;{taskFilter.replace('_', ' ')}&rdquo; filter.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => setTaskFilter('all')}
                                    className="mt-2 text-xs font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                                >
                                    Clear filter
                                </button>
                            </div>
                        )
                    ) : (
                        <div className="p-8 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center bg-slate-50/50 dark:bg-slate-900/30">
                            <ListTodo className="w-10 h-10 text-slate-400 dark:text-slate-500 mx-auto mb-2" />
                            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">No Tasks Created Yet</h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1 leading-relaxed">
                                Break down this activity into actionable tasks and assign them to committee members.
                            </p>
                        </div>
                    )}
                </div>

                {/* ── Task Details & Checklist Modal ── */}
                <Modal
                    isOpen={viewingTask !== null}
                    onClose={() => {
                        setViewingTask(null);
                        setEditingChecklistId(null);
                        setChecklistError(null);
                    }}
                    title={viewingTask?.title ?? 'Task Details'}
                    description={`Deliverable: ${activity.title} • Committee: ${committee.name}`}
                    maxWidth="2xl"
                >
                    {viewingTask && (
                        <div className="space-y-6 pt-2">
                            {/* Meta Grid */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 sm:p-5 bg-[color:var(--soft-surface)]/55 rounded-xl border border-[color:var(--border)]">
                                <div className="space-y-1">
                                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                                        Status
                                    </span>
                                    {viewingTask.can.updateStatus &&
                                    getAvailableStatusOptions(viewingTask).length > 1 &&
                                    viewingTask.status !== 'Under Review' &&
                                    viewingTask.status !== 'Completed' ? (
                                        <select
                                            value={viewingTask.status}
                                            onChange={(e) =>
                                                handleTaskStatusChange(viewingTask, e.target.value as TaskStatus)
                                            }
                                            disabled={statusUpdatingTaskId === viewingTask.id}
                                            className={`text-xs font-semibold px-2.5 py-1 rounded-md border cursor-pointer focus:outline-none focus:ring-1 focus:ring-orange-500 transition-colors ${getTaskStatusBadge(
                                                viewingTask.status
                                            )}`}
                                        >
                                            {getAvailableStatusOptions(viewingTask).map((opt) => (
                                                <option key={opt} value={opt} className="bg-white dark:bg-[#14181F] text-slate-900 dark:text-slate-100">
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

                                <div className="space-y-1">
                                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                                        Review Requirement
                                    </span>
                                    {viewingTask.requires_review ? (
                                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900/50 px-2.5 py-1 rounded-md">
                                            <Shield className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                                            <span>Staff Review Required</span>
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center text-xs font-medium text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-md">
                                            <span>Standard (No Review)</span>
                                        </span>
                                    )}
                                </div>

                                <div className="space-y-1">
                                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                                        Assignee
                                    </span>
                                    <span className="text-xs font-medium text-slate-900 dark:text-slate-100 flex items-center gap-1.5 py-1">
                                        <User className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                                        <span className="truncate">
                                            {viewingTask.assignee ? viewingTask.assignee.name : 'Unassigned'}
                                            {viewingTask.is_assigned_to_me ? ' (You)' : ''}
                                        </span>
                                    </span>
                                </div>

                                <div className="space-y-1">
                                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                                        Target Due Date
                                    </span>
                                    <span className="text-xs font-medium text-slate-900 dark:text-slate-100 flex items-center gap-1.5 py-1">
                                        <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                                        <span>{viewingTask.due_date ?? 'No deadline set'}</span>
                                    </span>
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
                                    <p className="text-xs text-slate-500 dark:text-slate-400">Standard task with normal completion workflow.</p>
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

                            {/* Task Description */}
                            {viewingTask.description && (
                                <div className="space-y-1">
                                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Description</span>
                                    <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/50 p-3 rounded-lg border border-slate-200 dark:border-slate-800 leading-relaxed whitespace-pre-line">
                                        {viewingTask.description}
                                    </p>
                                </div>
                            )}

                            {/* Checklist Section */}
                            <div className="space-y-3 pt-3 border-t border-[color:var(--border)]">
                                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                                    <div>
                                        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                                            <CheckSquare className="w-4 h-4 text-[color:var(--primary)]" />
                                            <span>Task Checklist</span>
                                        </h4>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Actionable items and deliverables to complete for this task
                                        </p>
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
                                                                    !viewingTask.can.manageChecklist || checklistProcessing
                                                                }
                                                                onClick={() => handleToggleChecklist(viewingTask, item)}
                                                                className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center transition-colors shrink-0 ${
                                                                    item.is_completed
                                                                        ? 'bg-[color:var(--primary)] border-[color:var(--primary)] text-white'
                                                                        : 'border-[color:var(--border)] hover:border-[color:var(--muted)] bg-[color:var(--card)]'
                                                                } ${
                                                                    viewingTask.can.manageChecklist
                                                                        ? 'cursor-pointer'
                                                                        : 'cursor-not-allowed opacity-75'
                                                                }`}
                                                                title={
                                                                    viewingTask.can.manageChecklist
                                                                        ? (item.is_completed ? 'Mark as incomplete' : 'Mark as complete')
                                                                        : 'Only assigned personnel or the Committee Chair can toggle checklist items'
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
                                                                    className={`text-xs leading-relaxed break-words flex-1 ${
                                                                        item.is_completed
                                                                            ? 'line-through text-slate-400 dark:text-slate-500'
                                                                            : 'text-slate-800 dark:text-slate-200'
                                                                    }`}
                                                                >
                                                                    {item.content}
                                                                </span>
                                                            )}
                                                        </div>

                                                        {viewingTask.can.manageChecklist &&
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
                                        {viewingTask.can.manageChecklist && (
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
                                            {viewingTask.requires_review ? (
                                                <>
                                                    <span className="text-rose-500 font-bold">*</span>
                                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-normal normal-case bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60">
                                                        Required
                                                    </span>
                                                </>
                                            ) : (
                                                <span>(Optional)</span>
                                            )}
                                        </h4>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                            {viewingTask.requires_review
                                                ? 'Supporting evidence (MOV) is required before submitting this task for staff review.'
                                                : 'Optional supporting evidence for this task.'}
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
                                                Upload Supporting Evidence{' '}
                                                {viewingTask.requires_review ? (
                                                    <span className="text-rose-500 font-bold">*</span>
                                                ) : (
                                                    <span className="text-slate-500 dark:text-slate-400 font-medium">(Optional)</span>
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
                                                    className="text-xs file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-orange-100 dark:file:bg-orange-950/50 file:text-[color:var(--primary)] hover:file:bg-orange-200/80 text-slate-600 dark:text-slate-300 cursor-pointer"
                                                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.txt,.xls,.xlsx,.zip"
                                                />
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
                    )}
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

                {/* ── Create Task Modal ── */}
                <Modal
                    isOpen={isCreateTaskModalOpen}
                    onClose={() => !taskProcessing && setIsCreateTaskModalOpen(false)}
                    title="Add Task"
                    description={`Create a new task under "${activity.title}".`}
                    maxWidth="xl"
                >
                    <form onSubmit={handleCreateTaskSubmit} className="space-y-4 pt-1">
                        <FormField
                            label="Task Title"
                            id="create-task-title"
                            name="title"
                            value={taskData.title}
                            onChange={(e) => setTaskData('title', e.target.value)}
                            error={taskErrors.title}
                            required
                            placeholder="e.g., Draft event schedule"
                            autoFocus
                        />

                        <div className="space-y-1">
                            <Label htmlFor="create-task-description">Description (Optional)</Label>
                            <textarea
                                id="create-task-description"
                                name="description"
                                rows={3}
                                value={taskData.description}
                                onChange={(e) => setTaskData('description', e.target.value)}
                                className="w-full px-3 py-2 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)] transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-500"
                                placeholder="Details or instructions for the assignee..."
                            />
                            <InputError message={taskErrors.description} />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <FormField
                                label="Target Due Date"
                                id="create-task-due-date"
                                type="date"
                                value={taskData.due_date}
                                onChange={(e) => setTaskData('due_date', e.target.value)}
                                error={taskErrors.due_date}
                            />

                            <div className="space-y-1">
                                <Label htmlFor="create-task-status">Status</Label>
                                <select
                                    id="create-task-status"
                                    name="status"
                                    value={taskData.status}
                                    onChange={(e) =>
                                        setTaskData(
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
                                <InputError message={taskErrors.status} />
                            </div>
                        </div>

                        <TaskAssigneeDeliberationPanel
                            projectId={project.id}
                            committeeId={committee.id}
                            activityId={activity.id}
                            taskTitle={taskData.title}
                            taskDescription={taskData.description}
                            selectedUserId={taskData.assigned_to}
                            eligibleUserIds={eligibleAssignees.map((a) => a.id)}
                            onSelectAssignee={(userId, candidate) => {
                                setTaskData('assigned_to', userId);
                                setTaskData('from_deliberation', Boolean(candidate));
                                if (candidate) {
                                    setDeliberatedCandidate(candidate);
                                }
                            }}
                            onRecommendationsLoaded={(recs: DeliberationRecommendation[]) => {
                                const map: Record<number, number> = {};
                                recs.forEach((r) => {
                                    map[r.user_id] = r.score;
                                });
                                setDeliberationScores(map);
                                setBestFitId(recs.length > 0 ? recs[0].user_id : null);
                            }}
                        />

                        <div className="space-y-1.5">
                            <Label htmlFor="create-task-assignee">Assignee *</Label>
                            <select
                                id="create-task-assignee"
                                name="assigned_to"
                                value={taskData.assigned_to}
                                onChange={(e) => setTaskData('assigned_to', e.target.value)}
                                required
                                className="w-full px-3 py-2 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)] transition-colors cursor-pointer"
                            >
                                <option value="" disabled>-- Select an Assignee --</option>
                                {deliberatedCandidate && !eligibleAssignees.some((a) => String(a.id) === String(deliberatedCandidate.id)) && (
                                    <option value={deliberatedCandidate.id}>
                                        {deliberatedCandidate.name} (Deliberated Match)
                                    </option>
                                )}
                                {[...eligibleAssignees]
                                    .sort((a, b) => (deliberationScores[b.id] ?? -1) - (deliberationScores[a.id] ?? -1))
                                    .map((assignee) => {
                                        const score = deliberationScores[assignee.id];
                                        const isBest = bestFitId === assignee.id && score !== undefined;
                                        return (
                                            <option key={assignee.id} value={assignee.id}>
                                                {isBest ? '★ ' : ''}
                                                {assignee.name} ({assignee.role})
                                                {score !== undefined ? ` — ${score}% Match${isBest ? ' (Best Fit)' : ''}` : ''}
                                            </option>
                                        );
                                    })}
                            </select>
                            <InputError message={taskErrors.assigned_to} />
                        </div>

                        {/* Requires Staff Review */}
                        <div className="flex items-start gap-2.5 p-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)]/40">
                            <input
                                id="create-task-requires-review"
                                name="requires_review"
                                type="checkbox"
                                checked={taskData.requires_review}
                                onChange={(e) => setTaskData('requires_review', e.target.checked)}
                                className="mt-0.5 h-4 w-4 rounded border-[color:var(--border)] text-[color:var(--primary)] focus:ring-[color:var(--primary)] cursor-pointer"
                            />
                            <div className="space-y-0.5">
                                <Label htmlFor="create-task-requires-review" className="cursor-pointer font-medium text-slate-900 dark:text-slate-100">
                                    Requires Committee Chair Review
                                </Label>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-normal">
                                    When enabled, this task must be submitted to the Committee Chair for review before it can be completed.
                                </p>
                            </div>
                        </div>

                        <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIsCreateTaskModalOpen(false)}
                                disabled={taskProcessing}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="primary"
                                isLoading={taskProcessing}
                                disabled={taskProcessing}
                            >
                                Add Task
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
        </AppLayout>
    );
}

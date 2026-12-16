import { useEffect, useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import type { CreateTaskFormData } from './InlineCreateActivityTaskForm';
import type { EditActivityFormData } from './modals/EditAndDeleteActivityModals';
import type { EditTaskFormData } from './modals/EditTaskModal';
import type { ActivityData, TaskItem } from './types';

interface UseActivityDeliverableFormsArgs {
    projectId: string;
    committeeId: string;
    activity: ActivityData;
}

export function useActivityDeliverableForms({
    projectId,
    committeeId,
    activity,
}: UseActivityDeliverableFormsArgs) {
    const [isInlineAddingTask, setIsInlineAddingTask] = useState(false);
    const [showInlineTaskExtras, setShowInlineTaskExtras] = useState(false);
    const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
    const [isEditActivityModalOpen, setIsEditActivityModalOpen] = useState(false);
    const [isDeleteActivityModalOpen, setIsDeleteActivityModalOpen] = useState(false);
    const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
    const [isReviewCompleteModalOpen, setIsReviewCompleteModalOpen] = useState(false);
    const [isReviewReturnModalOpen, setIsReviewReturnModalOpen] = useState(false);
    const [isReminderModalOpen, setIsReminderModalOpen] = useState(false);
    const [reminderServerError, setReminderServerError] = useState<string | null>(null);
    const [actionProcessing, setActionProcessing] = useState(false);

    const createTaskForm = useForm<CreateTaskFormData>({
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

    const editTaskForm = useForm<EditTaskFormData>({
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

    const editActivityForm = useForm<EditActivityFormData>({
        title: activity.title,
        description: activity.description ?? '',
        start_date: activity.start_date_raw ?? '',
        due_date: activity.due_date_raw ?? '',
        status: activity.status,
        required_skill_ids: (activity.required_skill_ids ?? []) as number[],
    });

    const submitForm = useForm({ submission_notes: activity.submission_notes ?? '' });
    const reviewForm = useForm({ action: 'complete' as 'complete' | 'return_for_revision', review_feedback: '' });
    const reminderForm = useForm({ message: '' });

    const baseActivityUrl = `/projects/${projectId}/committees/${committeeId}/activities/${activity.id}`;

    const handleOpenReminderModal = () => {
        reminderForm.clearErrors();
        setReminderServerError(null);
        reminderForm.reset();
        setIsReminderModalOpen(true);
    };

    useEffect(() => {
        if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('remind') === '1' && activity.can?.sendReminder) {
            handleOpenReminderModal();
        }
    }, [activity.can?.sendReminder]);

    const handleOpenCreateTask = () => {
        createTaskForm.reset();
        createTaskForm.clearErrors();
        createTaskForm.setData({
            title: '', description: '', due_date: '', status: 'To Do', priority: 'Medium',
            requires_review: false, assigned_to: '', assignee_ids: [], required_skill_ids: [],
        });
        setShowInlineTaskExtras(false);
        setIsInlineAddingTask(true);
    };

    const handleOpenEditTask = (task: TaskItem) => {
        editTaskForm.clearErrors();
        setEditingTask(task);
        const ids = task.assignees && task.assignees.length > 0 ? task.assignees.map((u) => u.id) : task.assignee ? [task.assignee.id] : [];
        editTaskForm.setData({
            title: task.title,
            description: task.description ?? '',
            due_date: task.due_date_raw ?? '',
            status: task.status,
            priority: (task.priority as 'Low' | 'Medium' | 'High') || 'Medium',
            requires_review: task.requires_review ?? false,
            assigned_to: ids[0] ? String(ids[0]) : '',
            assignee_ids: ids,
            required_skill_ids: task.required_skill_ids ?? [],
        });
    };

    const handleEditTaskSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingTask) return;
        if (!editTaskForm.data.assigned_to && (!editTaskForm.data.assignee_ids || editTaskForm.data.assignee_ids.length === 0)) {
            editTaskForm.setError('assigned_to', 'Please select at least one assigned member for this task.');
            return;
        }
        editTaskForm.patch(`${baseActivityUrl}/tasks/${editingTask.id}`, { onSuccess: () => setEditingTask(null) });
    };

    const handleOpenEditActivity = () => {
        editActivityForm.clearErrors();
        editActivityForm.setData({
            title: activity.title,
            description: activity.description ?? '',
            start_date: activity.start_date_raw ?? '',
            due_date: activity.due_date_raw ?? '',
            status: activity.status,
            required_skill_ids: activity.required_skill_ids ?? [],
        });
        setIsEditActivityModalOpen(true);
    };

    const handleDeleteActivityConfirm = () => {
        setActionProcessing(true);
        router.delete(baseActivityUrl, {
            onFinish: () => setActionProcessing(false),
            onSuccess: () => setIsDeleteActivityModalOpen(false),
        });
    };

    return {
        baseActivityUrl,
        isInlineAddingTask, setIsInlineAddingTask,
        showInlineTaskExtras, setShowInlineTaskExtras,
        editingTask, setEditingTask,
        isEditActivityModalOpen, setIsEditActivityModalOpen,
        isDeleteActivityModalOpen, setIsDeleteActivityModalOpen,
        isSubmitModalOpen, setIsSubmitModalOpen,
        isReviewCompleteModalOpen, setIsReviewCompleteModalOpen,
        isReviewReturnModalOpen, setIsReviewReturnModalOpen,
        isReminderModalOpen, setIsReminderModalOpen,
        reminderServerError, setReminderServerError,
        actionProcessing, setActionProcessing,
        createTaskForm, editTaskForm, editActivityForm, submitForm, reviewForm, reminderForm,
        handleOpenReminderModal, handleOpenCreateTask, handleOpenEditTask,
        handleEditTaskSubmit, handleOpenEditActivity, handleDeleteActivityConfirm,
    };
}

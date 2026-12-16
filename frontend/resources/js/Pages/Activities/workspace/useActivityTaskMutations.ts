import { useState } from 'react';
import { router } from '@inertiajs/react';
import axios from 'axios';
import type { TaskItem, TaskStatus } from './types';

interface UseActivityTaskMutationsArgs {
    projectId: string;
    committeeId: string;
    activityId: string;
    viewingTask: TaskItem | null;
    setViewingTask: React.Dispatch<React.SetStateAction<TaskItem | null>>;
    syncTaskStatusLocally: (taskId: string | number, nextStatus: TaskStatus) => void;
}

export function useActivityTaskMutations({
    projectId,
    committeeId,
    activityId,
    viewingTask,
    setViewingTask,
    syncTaskStatusLocally,
}: UseActivityTaskMutationsArgs) {
    const [statusUpdatingTaskId, setStatusUpdatingTaskId] = useState<string | null>(null);
    const [savingTaskKey, setSavingTaskKey] = useState<string | null>(null);
    const [deletingTask, setDeletingTask] = useState<TaskItem | null>(null);
    const [confirmingReopenTask, setConfirmingReopenTask] = useState<TaskItem | null>(null);
    const [submittingTask, setSubmittingTask] = useState<TaskItem | null>(null);
    const [submittingTaskNotes, setSubmittingTaskNotes] = useState('');
    const [approvingTask, setApprovingTask] = useState<TaskItem | null>(null);
    const [returningTask, setReturningTask] = useState<TaskItem | null>(null);
    const [returningTaskFeedback, setReturningTaskFeedback] = useState('');
    const [taskActionProcessing, setTaskActionProcessing] = useState(false);
    const [taskReminderProcessing, setTaskReminderProcessing] = useState(false);
    const [taskActionError, setTaskActionError] = useState<string | null>(null);
    const [taskActionSuccess, setTaskActionSuccess] = useState<string | null>(null);

    const taskUrl = (taskId: string) =>
        `/projects/${projectId}/committees/${committeeId}/activities/${activityId}/tasks/${taskId}`;

    const handleSendTaskReminder = async (target: TaskItem) => {
        if (taskReminderProcessing) return;
        setTaskReminderProcessing(true);
        setTaskActionError(null);
        setTaskActionSuccess(null);
        try {
            const res = await axios.post(
                `${taskUrl(target.id)}/remind`,
                {},
                { headers: { Accept: 'application/json' } }
            );
            setTaskActionSuccess(res.data?.message || 'Reminder sent to task assignees.');
        } catch (err: any) {
            setTaskActionError(err?.response?.data?.message || 'Unable to send task reminder.');
        } finally {
            setTaskReminderProcessing(false);
        }
    };

    const handleInlineTaskAssigneesChange = (task: TaskItem, nextIds: number[]): Promise<void> => {
        setStatusUpdatingTaskId(task.id);
        return new Promise((resolve) => {
            router.patch(
                taskUrl(task.id),
                { assigned_to: nextIds[0] ?? null, assignee_ids: nextIds },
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

    const handleInlinePatchTask = (
        task: TaskItem,
        field: 'title' | 'due_date' | 'priority',
        payload: Record<string, string | null>
    ): Promise<void> => {
        const busyKey = `${task.id}:${field}`;
        setSavingTaskKey(busyKey);
        return new Promise((resolve) => {
            router.patch(taskUrl(task.id), payload, {
                preserveScroll: true,
                onFinish: () => {
                    setSavingTaskKey((prev) => (prev === busyKey ? null : prev));
                    resolve();
                },
            });
        });
    };

    const handleTaskStatusChange = (task: TaskItem, newStatus: TaskStatus, confirmedReopen = false) => {
        if (task.status === newStatus) return;
        if (task.status === 'Completed' && newStatus === 'In Progress' && !task.requires_review && !confirmedReopen) {
            setConfirmingReopenTask(task);
            return;
        }
        if (viewingTask && viewingTask.id === task.id) {
            setViewingTask({ ...viewingTask, status: newStatus });
        }
        setStatusUpdatingTaskId(task.id);
        router.patch(
            taskUrl(task.id),
            { status: newStatus },
            {
                preserveScroll: true,
                onSuccess: () => setConfirmingReopenTask(null),
                onFinish: () => setStatusUpdatingTaskId(null),
            }
        );
    };

    const handleDeleteTaskConfirm = (onProcessing: (v: boolean) => void) => {
        if (!deletingTask) return;
        onProcessing(true);
        router.delete(taskUrl(deletingTask.id), {
            onFinish: () => onProcessing(false),
            onSuccess: () => setDeletingTask(null),
        });
    };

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
            `${taskUrl(submittingTask.id)}/submit`,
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
            `${taskUrl(approvingTask.id)}/approve`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => setApprovingTask(null),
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
            `${taskUrl(returningTask.id)}/return`,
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
        router.post(`${taskUrl(task.id)}/resubmit`, {}, {
            preserveScroll: true,
            onFinish: () => setTaskActionProcessing(false),
        });
    };

    const handleWithdrawTaskReview = (task: TaskItem) => {
        setTaskActionProcessing(true);
        setTaskActionError(null);
        router.post(
            `${taskUrl(task.id)}/withdraw-review`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => syncTaskStatusLocally(task.id, 'In Progress'),
                onError: (errors) => {
                    const first = Object.values(errors)[0];
                    if (first) setTaskActionError(String(first));
                },
                onFinish: () => setTaskActionProcessing(false),
            }
        );
    };

    return {
        statusUpdatingTaskId,
        savingTaskKey,
        deletingTask,
        setDeletingTask,
        confirmingReopenTask,
        setConfirmingReopenTask,
        submittingTask,
        setSubmittingTask,
        submittingTaskNotes,
        setSubmittingTaskNotes,
        approvingTask,
        setApprovingTask,
        returningTask,
        setReturningTask,
        returningTaskFeedback,
        setReturningTaskFeedback,
        taskActionProcessing,
        taskReminderProcessing,
        taskActionError,
        setTaskActionError,
        taskActionSuccess,
        setTaskActionSuccess,
        handleSendTaskReminder,
        handleInlineTaskAssigneesChange,
        handleInlinePatchTask,
        handleTaskStatusChange,
        handleDeleteTaskConfirm,
        handleOpenSubmitTaskReview,
        handleSubmitTaskReview,
        handleOpenApproveTask,
        handleApproveTask,
        handleOpenReturnTask,
        handleReturnTask,
        handleResubmitTask,
        handleWithdrawTaskReview,
    };
}

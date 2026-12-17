import { useState } from 'react';
import { router } from '@inertiajs/react';
import axios from 'axios';
import type { ChecklistItemData, TaskEvidenceData, TaskItem, TaskStatus } from './types';

interface UseTaskChecklistAndEvidenceArgs {
    projectId: string;
    committeeId: string;
    activityId: string;
    viewingTask: TaskItem | null;
    updateTaskChecklistLocally: (
        taskId: string | number,
        updater: (items: ChecklistItemData[]) => ChecklistItemData[]
    ) => void;
    syncTaskStatusLocally: (taskId: string | number, nextStatus: TaskStatus) => void;
}

export function useTaskChecklistAndEvidence({
    projectId,
    committeeId,
    activityId,
    viewingTask,
    updateTaskChecklistLocally,
    syncTaskStatusLocally,
}: UseTaskChecklistAndEvidenceArgs) {
    const [checklistProcessing, setChecklistProcessing] = useState(false);
    const [checklistError, setChecklistError] = useState<string | null>(null);
    const [evidenceProcessing, setEvidenceProcessing] = useState(false);
    const [evidenceError, setEvidenceError] = useState<string | null>(null);
    const [evidenceSuccess, setEvidenceSuccess] = useState<string | null>(null);
    const [deletingEvidence, setDeletingEvidence] = useState<{ task: TaskItem; evidence: TaskEvidenceData } | null>(null);
    const [deletingEvidenceProcessing, setDeletingEvidenceProcessing] = useState(false);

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
                `/projects/${projectId}/committees/${committeeId}/activities/${activityId}/tasks/${task.id}/checklist/${item.id}`,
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
            setChecklistError(err?.response?.data?.message || 'Unable to update checklist item.');
        }
    };

    const handleAddChecklistItem = async (task: TaskItem, rawContent: string) => {
        const content = rawContent.trim();
        if (!content) throw new Error('The checklist item content is required.');
        if (content.length > 500) throw new Error('Checklist item content cannot exceed 500 characters.');

        const order = task.checklist_items ? task.checklist_items.length : 0;
        const tempId = `temp-${Date.now()}`;
        const optimisticItem: ChecklistItemData = { id: tempId, content, is_completed: false, order };

        setChecklistError(null);
        setChecklistProcessing(true);
        updateTaskChecklistLocally(task.id, (items) => [...items, optimisticItem]);
        try {
            const res = await axios.post(
                `/projects/${projectId}/committees/${committeeId}/activities/${activityId}/tasks/${task.id}/checklist`,
                { content, is_completed: false, order }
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
            const msg = err?.response?.data?.errors?.content?.[0] || err?.response?.data?.message || 'Failed to add checklist item.';
            setChecklistError(msg);
            throw new Error(msg);
        } finally {
            setChecklistProcessing(false);
        }
    };

    const handleSaveEditChecklist = async (task: TaskItem, item: ChecklistItemData, rawContent: string) => {
        const content = rawContent.trim();
        if (!content) throw new Error('The checklist item content is required.');
        if (content === item.content) return;

        const previousContent = item.content;
        setChecklistError(null);
        updateTaskChecklistLocally(task.id, (items) =>
            items.map((ci) => (ci.id === item.id ? { ...ci, content } : ci))
        );
        try {
            await axios.patch(
                `/projects/${projectId}/committees/${committeeId}/activities/${activityId}/tasks/${task.id}/checklist/${item.id}`,
                { content }
            );
        } catch (err: any) {
            updateTaskChecklistLocally(task.id, (items) =>
                items.map((ci) => (ci.id === item.id ? { ...ci, content: previousContent } : ci))
            );
            const msg = err?.response?.data?.errors?.content?.[0] || err?.response?.data?.message || 'Failed to update checklist item.';
            setChecklistError(msg);
            throw new Error(msg);
        }
    };

    const handleDeleteChecklist = async (task: TaskItem, item: ChecklistItemData) => {
        const previousItems = viewingTask?.checklist_items || task.checklist_items || [];
        updateTaskChecklistLocally(task.id, (items) => items.filter((ci) => ci.id !== item.id));
        setChecklistError(null);
        try {
            await axios.delete(
                `/projects/${projectId}/committees/${committeeId}/activities/${activityId}/tasks/${task.id}/checklist/${item.id}`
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
        if (remarks.trim()) formData.append('remarks', remarks.trim());

        return new Promise((resolve, reject) => {
            router.post(
                `/projects/${projectId}/committees/${committeeId}/activities/${activityId}/tasks/${task.id}/evidence`,
                formData,
                {
                    preserveScroll: true,
                    forceFormData: true,
                    onSuccess: () => {
                        setEvidenceSuccess('Evidence uploaded successfully.');
                        resolve();
                    },
                    onError: (errs) => {
                        const msg = String(errs.file || errs.remarks || Object.values(errs)[0] || 'Failed to upload evidence.');
                        setEvidenceError(msg);
                        reject(new Error(msg));
                    },
                    onFinish: () => setEvidenceProcessing(false),
                }
            );
        });
    };

    const handleConfirmDeleteEvidence = () => {
        if (!deletingEvidence) return;
        const { task, evidence } = deletingEvidence;
        setDeletingEvidenceProcessing(true);
        router.delete(
            `/projects/${projectId}/committees/${committeeId}/activities/${activityId}/tasks/${task.id}/evidence/${evidence.id}`,
            {
                preserveScroll: true,
                onSuccess: () => setDeletingEvidence(null),
                onError: (errs) => alert(Object.values(errs)[0] || 'Failed to delete evidence.'),
                onFinish: () => setDeletingEvidenceProcessing(false),
            }
        );
    };

    return {
        checklistProcessing,
        checklistError,
        setChecklistError,
        evidenceProcessing,
        evidenceError,
        setEvidenceError,
        evidenceSuccess,
        setEvidenceSuccess,
        deletingEvidence,
        setDeletingEvidence,
        deletingEvidenceProcessing,
        handleToggleChecklist,
        handleAddChecklistItem,
        handleSaveEditChecklist,
        handleDeleteChecklist,
        handleUploadEvidence,
        handleConfirmDeleteEvidence,
    };
}

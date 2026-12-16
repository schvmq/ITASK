import React, { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import axios from 'axios';
import {
    TaskDetailsModal,
    type TaskChecklistItemData,
    type TaskDetailsData,
    type TaskEvidenceItemData,
    type TaskStatus,
} from '@/Components/Tasks/TaskDetailsModal';
import type { CommitteeTaskItem } from '../types';

interface CommitteeTaskModalProps {
    projectId: string;
    committeeId: string;
    committeeName: string;
    task: CommitteeTaskItem | null;
    tasks: CommitteeTaskItem[];
    eligibleAssignees: Array<{ id: number; name: string; email: string; is_co_chair?: boolean }>;
    onClose: () => void;
    onAssigneesChange: (task: CommitteeTaskItem, nextIds: number[]) => Promise<void>;
}

/**
 * Isolated TaskDetailsModal wrapper owning checklist, status, evidence,
 * submission, withdraw, approval, and return mutations for committee tasks.
 */
export default function CommitteeTaskModal({
    projectId,
    committeeId,
    committeeName,
    task,
    tasks,
    eligibleAssignees,
    onClose,
    onAssigneesChange,
}: CommitteeTaskModalProps) {
    const [viewingTask, setViewingTask] = useState<CommitteeTaskItem | null>(task);
    const [statusUpdating, setStatusUpdating] = useState(false);
    const [actionProcessing, setActionProcessing] = useState(false);
    const [reminderProcessing, setReminderProcessing] = useState(false);
    const [checklistError, setChecklistError] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);

    useEffect(() => {
        setViewingTask(task);
        setErrorMessage(null);
        setSuccessMessage(null);
        setChecklistError(null);
    }, [task?.id]);

    useEffect(() => {
        if (!viewingTask) return;
        const fresh = tasks.find((t) => String(t.id) === String(viewingTask.id));
        if (fresh) setViewingTask(fresh);
    }, [tasks]);

    const reloadCommitteeTasks = () => {
        router.reload({ only: ['tasks', 'committee', 'committeeFiles'] });
    };

    const handleStatusChange = (target: CommitteeTaskItem, nextStatus: TaskStatus) => {
        setStatusUpdating(true);
        setErrorMessage(null);
        setSuccessMessage(null);
        router.patch(
            `/projects/${projectId}/committees/${committeeId}/activities/${target.activity.id}/tasks/${target.id}`,
            { status: nextStatus },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setViewingTask((prev) => (prev && prev.id === target.id ? { ...prev, status: nextStatus } : prev));
                    setSuccessMessage(`Status updated to ${nextStatus}.`);
                },
                onError: (errs) => {
                    setErrorMessage(String(Object.values(errs)[0] || 'Unable to update task status.'));
                },
                onFinish: () => setStatusUpdating(false),
            }
        );
    };

    const handleChecklistToggle = async (target: CommitteeTaskItem, item: TaskChecklistItemData) => {
        const nextVal = !item.is_completed;
        setChecklistError(null);
        setViewingTask((prev) =>
            prev && prev.id === target.id
                ? {
                      ...prev,
                      checklist_items: (prev.checklist_items ?? []).map((ci) =>
                          ci.id === item.id ? { ...ci, is_completed: nextVal } : ci
                      ),
                  }
                : prev
        );
        try {
            const res = await axios.patch(
                `/projects/${projectId}/committees/${committeeId}/activities/${target.activity.id}/tasks/${target.id}/checklist/${item.id}`,
                { is_completed: nextVal }
            );
            if (res.data?.task_status && res.data.task_status !== target.status) {
                setViewingTask((prev) =>
                    prev && prev.id === target.id ? { ...prev, status: res.data.task_status } : prev
                );
            }
            reloadCommitteeTasks();
        } catch (err: any) {
            setViewingTask((prev) =>
                prev && prev.id === target.id
                    ? {
                          ...prev,
                          checklist_items: (prev.checklist_items ?? []).map((ci) =>
                              ci.id === item.id ? { ...ci, is_completed: item.is_completed } : ci
                          ),
                      }
                    : prev
            );
            setChecklistError(err?.response?.data?.message || 'Failed to update checklist item.');
        }
    };

    const handleChecklistAdd = async (target: CommitteeTaskItem, content: string) => {
        setChecklistError(null);
        const res = await axios.post(
            `/projects/${projectId}/committees/${committeeId}/activities/${target.activity.id}/tasks/${target.id}/checklist`,
            { content, is_completed: false, order: (target.checklist_items ?? []).length }
        );
        const created = res.data?.item;
        if (created) {
            setViewingTask((prev) =>
                prev && prev.id === target.id
                    ? {
                          ...prev,
                          status: res.data?.task_status ?? prev.status,
                          checklist_items: [...(prev.checklist_items ?? []), created],
                      }
                    : prev
            );
        }
        reloadCommitteeTasks();
    };

    const handleChecklistEdit = async (target: CommitteeTaskItem, item: TaskChecklistItemData, content: string) => {
        setChecklistError(null);
        await axios.patch(
            `/projects/${projectId}/committees/${committeeId}/activities/${target.activity.id}/tasks/${target.id}/checklist/${item.id}`,
            { content }
        );
        setViewingTask((prev) =>
            prev && prev.id === target.id
                ? {
                      ...prev,
                      checklist_items: (prev.checklist_items ?? []).map((ci) =>
                          ci.id === item.id ? { ...ci, content } : ci
                      ),
                  }
                : prev
        );
        reloadCommitteeTasks();
    };

    const handleChecklistDelete = async (target: CommitteeTaskItem, item: TaskChecklistItemData) => {
        setChecklistError(null);
        await axios.delete(
            `/projects/${projectId}/committees/${committeeId}/activities/${target.activity.id}/tasks/${target.id}/checklist/${item.id}`
        );
        setViewingTask((prev) =>
            prev && prev.id === target.id
                ? { ...prev, checklist_items: (prev.checklist_items ?? []).filter((ci) => ci.id !== item.id) }
                : prev
        );
        reloadCommitteeTasks();
    };

    const handleEvidenceUpload = (target: CommitteeTaskItem, file: File, remarks: string): Promise<void> => {
        setErrorMessage(null);
        setSuccessMessage(null);
        const formData = new FormData();
        formData.append('file', file);
        if (remarks.trim()) formData.append('remarks', remarks.trim());

        return new Promise((resolve, reject) => {
            router.post(
                `/projects/${projectId}/committees/${committeeId}/activities/${target.activity.id}/tasks/${target.id}/evidence`,
                formData,
                {
                    preserveScroll: true,
                    forceFormData: true,
                    onSuccess: () => {
                        setSuccessMessage('Evidence uploaded successfully.');
                        resolve();
                    },
                    onError: (errs) => {
                        const msg = String(errs.file || errs.remarks || Object.values(errs)[0] || 'Failed to upload evidence.');
                        setErrorMessage(msg);
                        reject(new Error(msg));
                    },
                }
            );
        });
    };

    const handleEvidenceDelete = (target: CommitteeTaskItem, ev: TaskEvidenceItemData) => {
        router.delete(
            `/projects/${projectId}/committees/${committeeId}/activities/${target.activity.id}/tasks/${target.id}/evidence/${ev.id}`,
            {
                preserveScroll: true,
                onError: (errs) => setErrorMessage(String(Object.values(errs)[0] || 'Failed to delete evidence.')),
            }
        );
    };

    const runPostAction = (target: CommitteeTaskItem, actionPath: string, data: Record<string, string>, successMsg: string, fallbackErr: string, optimisticStatus?: TaskStatus) => {
        setActionProcessing(true);
        setErrorMessage(null);
        router.post(
            `/projects/${projectId}/committees/${committeeId}/activities/${target.activity.id}/tasks/${target.id}/${actionPath}`,
            data,
            {
                preserveScroll: true,
                onSuccess: () => {
                    if (optimisticStatus) {
                        setViewingTask((prev) => (prev && prev.id === target.id ? { ...prev, status: optimisticStatus } : prev));
                    }
                    setSuccessMessage(successMsg);
                },
                onError: (errs) => setErrorMessage(String(Object.values(errs)[0] || fallbackErr)),
                onFinish: () => setActionProcessing(false),
            }
        );
    };

    const handleSendReminder = async (target: CommitteeTaskItem) => {
        if (reminderProcessing) return;
        setReminderProcessing(true);
        setErrorMessage(null);
        setSuccessMessage(null);
        try {
            const res = await axios.post(
                `/projects/${projectId}/committees/${committeeId}/activities/${target.activity.id}/tasks/${target.id}/remind`,
                {},
                { headers: { Accept: 'application/json' } }
            );
            setSuccessMessage(res.data?.message || 'Reminder sent to task assignees.');
        } catch (err: any) {
            setErrorMessage(err?.response?.data?.message || 'Unable to send task reminder.');
        } finally {
            setReminderProcessing(false);
        }
    };

    return (
        <TaskDetailsModal
            isOpen={viewingTask !== null}
            onClose={onClose}
            task={viewingTask as unknown as TaskDetailsData | null}
            contextLabel={viewingTask ? `${viewingTask.activity.title} · ${committeeName}` : committeeName}
            deliverableHref={
                viewingTask ? `/projects/${projectId}/committees/${committeeId}/activities/${viewingTask.activity.id}` : undefined
            }
            onNavigateDeliverable={onClose}
            assignableMembers={eligibleAssignees}
            skillDeliberationContext={
                viewingTask
                    ? { projectId, committeeId, activityId: viewingTask.activity.id }
                    : undefined
            }
            onAssigneesChange={(_t, nextIds) => (viewingTask ? onAssigneesChange(viewingTask, nextIds) : Promise.resolve())}
            onStatusChange={(_t, nextStatus) => {
                if (viewingTask) handleStatusChange(viewingTask, nextStatus);
            }}
            onChecklistToggle={(_t, item) => (viewingTask ? handleChecklistToggle(viewingTask, item) : Promise.resolve())}
            onChecklistAdd={(_t, content) => (viewingTask ? handleChecklistAdd(viewingTask, content) : Promise.resolve())}
            onChecklistEdit={(_t, item, content) => (viewingTask ? handleChecklistEdit(viewingTask, item, content) : Promise.resolve())}
            onChecklistDelete={(_t, item) => (viewingTask ? handleChecklistDelete(viewingTask, item) : Promise.resolve())}
            onEvidenceUpload={(_t, file, remarks) => (viewingTask ? handleEvidenceUpload(viewingTask, file, remarks) : Promise.resolve())}
            onEvidenceDelete={(_t, ev) => {
                if (viewingTask) handleEvidenceDelete(viewingTask, ev);
            }}
            onSubmitForReview={() => {
                if (viewingTask) runPostAction(viewingTask, 'submit', {}, 'Task submitted for review.', 'Unable to submit for review.');
            }}
            onWithdrawReview={() => {
                if (viewingTask) {
                    runPostAction(viewingTask, 'withdraw-review', {}, 'Review submission canceled. Task moved back to In Progress.', 'Unable to cancel review submission.', 'In Progress');
                }
            }}
            onApproveTask={() => {
                if (viewingTask) runPostAction(viewingTask, 'approve', {}, 'Task approved and marked Completed.', 'Unable to approve task.');
            }}
            onReturnTask={(_t, feedback) => {
                if (!viewingTask || !feedback?.trim()) return Promise.resolve();
                runPostAction(viewingTask, 'return', { review_feedback: feedback.trim() }, 'Task returned for revision.', 'Unable to return task.');
                return Promise.resolve();
            }}
            useInlineReturnBox
            onResubmitTask={() => {
                if (!viewingTask) return Promise.resolve();
                runPostAction(viewingTask, 'resubmit', {}, 'Task resubmitted to In Progress.', 'Unable to resubmit task.');
                return Promise.resolve();
            }}
            onSendReminder={() => (viewingTask ? handleSendReminder(viewingTask) : Promise.resolve())}
            statusUpdating={statusUpdating}
            actionProcessing={actionProcessing}
            reminderProcessing={reminderProcessing}
            checklistError={checklistError}
            errorMessage={errorMessage}
            successMessage={successMessage}
        />
    );
}

import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { router } from '@inertiajs/react';
import { clearEventPopupCache, getCachedEventPopup } from '@/lib/popupCache';
import {
    TaskDetailsModal,
    type TaskChecklistItemData,
    type TaskDetailsData,
    type TaskEvidenceItemData,
    type TaskStatus,
} from '@/Components/Tasks/TaskDetailsModal';

export interface TaskPopupChecklistItem {
    id: string | number;
    content: string;
    is_completed: boolean;
    order?: number;
}

export interface TaskPopupEvidenceItem {
    id: string | number;
    original_name: string;
    file_size?: number;
    file_size_formatted?: string;
    mime_type?: string | null;
    remarks?: string | null;
    uploaded_at?: string | null;
    uploader?: { id: number; name: string } | null;
    download_url?: string;
    can?: { delete?: boolean };
}

export interface TaskPopupInput {
    id: string | number;
    title: string;
    description?: string | null;
    status: string;
    priority?: string | null;
    started_at?: string | null;
    started_at_date?: string | null;
    due_date?: string | null;
    due_date_raw?: string | null;
    due_date_formatted?: string | null;
    requires_review?: boolean;
    review_feedback?: string | null;
    is_assigned_to_me?: boolean;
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
    assignees?: Array<{ id: number; name: string; email?: string }>;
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
        withdrawReview?: boolean;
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
    const [detail, setDetail] = useState<TaskPopupInput | null>(null);
    const [teamOptions, setTeamOptions] = useState<Array<{ id: number; name: string }>>([]);

    const [status, setStatus] = useState('To Do');
    const [priority, setPriority] = useState('Medium');
    const [assigneeObj, setAssigneeObj] = useState<{ id: number; name: string; email?: string } | null>(null);
    const [assigneesList, setAssigneesList] = useState<Array<{ id: number; name: string; email?: string }>>([]);
    const [checklist, setChecklist] = useState<TaskChecklistItemData[]>([]);
    const [evidences, setEvidences] = useState<TaskEvidenceItemData[]>([]);

    const [isSaving, setIsSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);

    const projectId = detail?.project?.id ?? detail?.project_id ?? task?.project?.id ?? task?.project_id;
    const committeeId = detail?.committee?.id ?? detail?.committee_id ?? task?.committee?.id ?? task?.committee_id;
    const activityId = detail?.activity?.id ?? detail?.activity_id ?? task?.activity?.id ?? task?.activity_id;

    const projectTitle =
        detail?.project?.title ?? detail?.project_title ?? task?.project?.title ?? task?.project_title ?? 'Event';
    const committeeTitle =
        detail?.committee?.name ?? detail?.committee_name ?? task?.committee?.name ?? task?.committee_name ?? 'Committee';
    const activityTitle =
        detail?.activity?.title ?? detail?.activity_title ?? task?.activity?.title ?? task?.activity_title;

    const syncFromTask = useCallback((src: TaskPopupInput) => {
        setDetail(src);
        setStatus(src.status || 'To Do');
        setPriority(src.priority || 'Medium');
        setAssigneeObj(src.assignee || src.assigned_user || null);
        setAssigneesList(
            Array.isArray(src.assignees) && src.assignees.length > 0
                ? src.assignees
                : src.assignee || src.assigned_user
                    ? [src.assignee || src.assigned_user!]
                    : []
        );
        setChecklist(
            (Array.isArray(src.checklist_items) ? src.checklist_items : []).map((c) => ({
                id: String(c.id),
                content: c.content,
                is_completed: Boolean(c.is_completed),
                order: c.order,
            }))
        );
        const pId = src.project?.id ?? src.project_id;
        const cId = src.committee?.id ?? src.committee_id;
        const aId = src.activity?.id ?? src.activity_id;
        setEvidences(
            (Array.isArray(src.evidences) ? src.evidences : []).map((ev) => ({
                id: String(ev.id),
                original_name: ev.original_name,
                file_size: ev.file_size,
                file_size_formatted: ev.file_size_formatted,
                mime_type: ev.mime_type,
                remarks: ev.remarks,
                uploaded_at: ev.uploaded_at,
                uploader: ev.uploader,
                download_url:
                    ev.download_url ||
                    (pId && cId && aId
                        ? `/projects/${pId}/committees/${cId}/activities/${aId}/tasks/${src.id}/evidence/${ev.id}/download`
                        : '#'),
                can: ev.can,
            }))
        );
    }, []);

    useEffect(() => {
        if (!isOpen || !task) {
            setDetail(null);
            setErrorMsg(null);
            setSuccessMsg(null);
            return;
        }

        syncFromTask(task);
        setErrorMsg(null);
        setSuccessMsg(null);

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

    const reloadPopupCaches = () => {
        clearEventPopupCache(projectId);
        onMutated?.();
        router.reload({ only: ['assignedTasks', 'tasks', 'projects', 'stats'] });
    };

    const handlePatchTask = async (patch: Record<string, any>, label: string) => {
        if (!baseTaskUrl || isSaving) return;
        setIsSaving(true);
        setErrorMsg(null);
        setSuccessMsg(null);
        try {
            await axios.patch(baseTaskUrl, patch);
            if (patch.status) setStatus(patch.status);
            if (patch.priority) setPriority(patch.priority);
            if ('assignee_ids' in patch && Array.isArray(patch.assignee_ids)) {
                const nextList = patch.assignee_ids
                    .map((id: number) => teamOptions.find((m) => Number(m.id) === Number(id)))
                    .filter((m): m is { id: number; name: string } => Boolean(m))
                    .map((m) => ({ id: m.id, name: m.name }));
                setAssigneesList(nextList);
                setAssigneeObj(nextList[0] ?? null);
            } else if ('assigned_to' in patch) {
                const matched = teamOptions.find((m) => Number(m.id) === Number(patch.assigned_to));
                setAssigneeObj(matched ? { id: matched.id, name: matched.name } : null);
                setAssigneesList(matched ? [{ id: matched.id, name: matched.name }] : []);
            }
            setSuccessMsg(label);
            reloadPopupCaches();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Permission denied or invalid update.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleChecklistToggle = async (_t: TaskDetailsData, item: TaskChecklistItemData) => {
        if (!baseTaskUrl || isSaving) return;
        const nextVal = !item.is_completed;
        setChecklist((prev) => prev.map((c) => (c.id === item.id ? { ...c, is_completed: nextVal } : c)));
        try {
            const res = await axios.patch(`${baseTaskUrl}/checklist/${item.id}`, { is_completed: nextVal });
            if (res.data?.task_status && res.data.task_status !== status) {
                setStatus(res.data.task_status);
            }
            reloadPopupCaches();
        } catch (err: any) {
            setChecklist((prev) => prev.map((c) => (c.id === item.id ? { ...c, is_completed: item.is_completed } : c)));
            setErrorMsg(err?.response?.data?.message || 'Unable to update checklist item.');
        }
    };

    const handleChecklistAdd = async (_t: TaskDetailsData, content: string) => {
        if (!baseTaskUrl) return;
        const res = await axios.post(`${baseTaskUrl}/checklist`, { content });
        if (res.data?.item) {
            setChecklist((prev) => [
                ...prev,
                {
                    id: String(res.data.item.id),
                    content: res.data.item.content,
                    is_completed: Boolean(res.data.item.is_completed),
                    order: res.data.item.order,
                },
            ]);
        }
        if (res.data?.task_status && res.data.task_status !== status) {
            setStatus(res.data.task_status);
        }
        reloadPopupCaches();
    };

    const handleChecklistEdit = async (_t: TaskDetailsData, item: TaskChecklistItemData, content: string) => {
        if (!baseTaskUrl) return;
        const previousContent = item.content;
        setChecklist((prev) => prev.map((c) => (c.id === item.id ? { ...c, content } : c)));
        try {
            await axios.patch(`${baseTaskUrl}/checklist/${item.id}`, { content });
            reloadPopupCaches();
        } catch (err: any) {
            setChecklist((prev) => prev.map((c) => (c.id === item.id ? { ...c, content: previousContent } : c)));
            throw new Error(err?.response?.data?.message || 'Unable to update checklist item.');
        }
    };

    const handleChecklistDelete = async (_t: TaskDetailsData, item: TaskChecklistItemData) => {
        if (!baseTaskUrl) return;
        const prev = checklist;
        setChecklist((curr) => curr.filter((c) => c.id !== item.id));
        try {
            await axios.delete(`${baseTaskUrl}/checklist/${item.id}`);
            reloadPopupCaches();
        } catch (err: any) {
            setChecklist(prev);
            setErrorMsg(err?.response?.data?.message || 'Unable to delete checklist item.');
        }
    };

    const handleEvidenceUpload = async (_t: TaskDetailsData, file: File, remarks: string) => {
        if (!baseTaskUrl) return;
        const formData = new FormData();
        formData.append('file', file);
        if (remarks) {
            formData.append('remarks', remarks);
        }

        try {
            const res = await axios.post(`${baseTaskUrl}/evidence`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            if (res.data?.evidence) {
                const ev = res.data.evidence;
                setEvidences((prev) => [
                    ...prev,
                    {
                        id: String(ev.id),
                        original_name: ev.original_name,
                        file_size: ev.file_size,
                        file_size_formatted: ev.file_size_formatted,
                        remarks: ev.remarks,
                        uploaded_at: ev.uploaded_at,
                        uploader: ev.uploader,
                        download_url: `/projects/${projectId}/committees/${committeeId}/activities/${activityId}/tasks/${activeTask.id}/evidence/${ev.id}/download`,
                        can: { delete: true },
                    },
                ]);
            }
            setSuccessMsg('Evidence file uploaded.');
            reloadPopupCaches();
        } catch (err: any) {
            const msg =
                err?.response?.data?.errors?.file?.[0] ||
                err?.response?.data?.message ||
                'Failed to upload evidence file.';
            throw new Error(msg);
        }
    };

    const handleEvidenceDelete = async (_t: TaskDetailsData, ev: TaskEvidenceItemData) => {
        if (!baseTaskUrl) return;
        try {
            await axios.delete(`${baseTaskUrl}/evidence/${ev.id}`);
            setEvidences((prev) => prev.filter((item) => item.id !== ev.id));
            reloadPopupCaches();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Unable to delete evidence file.');
        }
    };

    const handleSubmitForReview = async () => {
        if (!baseTaskUrl || isSaving) return;
        const hasIncompleteChecklist = checklist.some((item) => !item.is_completed);
        const missingEvidence = Boolean(activeTask.requires_review) && evidences.length === 0;
        if (Boolean(activeTask.requires_review) && hasIncompleteChecklist && missingEvidence) {
            setErrorMsg('Complete all subtasks and attach at least 1 Evidence / MOV file before submitting for review.');
            return;
        }
        if (hasIncompleteChecklist) {
            setErrorMsg('Complete all subtasks before submitting for review.');
            return;
        }
        if (missingEvidence) {
            setErrorMsg('Attach at least 1 Evidence / MOV file before submitting for review.');
            return;
        }
        setIsSaving(true);
        setErrorMsg(null);
        try {
            await axios.post(`${baseTaskUrl}/submit`, {});
            setStatus('Under Review');
            setSuccessMsg('Task submitted for review.');
            reloadPopupCaches();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Unable to submit for review.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleWithdrawReview = async () => {
        if (!baseTaskUrl || isSaving) return;
        setIsSaving(true);
        setErrorMsg(null);
        try {
            await axios.post(`${baseTaskUrl}/withdraw-review`, {});
            setStatus('In Progress');
            setSuccessMsg('Review submission canceled. Task moved back to In Progress.');
            reloadPopupCaches();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Unable to cancel review submission.');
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
            reloadPopupCaches();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Only the Committee Chair can approve this task.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleSendReminder = async () => {
        if (!baseTaskUrl || isSaving) return;
        setIsSaving(true);
        setErrorMsg(null);
        setSuccessMsg(null);
        try {
            const res = await axios.post(`${baseTaskUrl}/remind`, {}, { headers: { Accept: 'application/json' } });
            setSuccessMsg(res.data?.message || 'Reminder sent to task assignees.');
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Unable to send task reminder.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleReturnTask = async (_t: TaskDetailsData, feedback?: string) => {
        if (!baseTaskUrl || isSaving || !feedback?.trim()) return;
        setIsSaving(true);
        setErrorMsg(null);
        try {
            await axios.post(`${baseTaskUrl}/return`, { review_feedback: feedback.trim() });
            setStatus('Returned');
            setSuccessMsg('Task returned for revision.');
            reloadPopupCaches();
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
            reloadPopupCaches();
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.message || 'Unable to resubmit task.');
        } finally {
            setIsSaving(false);
        }
    };

    const displayDueDate =
        activeTask.due_date_formatted || activeTask.due_date || activeTask.due_date_raw || null;

    const modalTask: TaskDetailsData = {
        id: String(activeTask.id),
        title: activeTask.title,
        description: activeTask.description,
        status,
        priority,
        requires_review: activeTask.requires_review,
        review_feedback: activeTask.review_feedback,
        started_at: activeTask.started_at,
        started_at_date: activeTask.started_at_date,
        due_date: displayDueDate,
        due_date_raw: activeTask.due_date_raw,
        is_assigned_to_me: activeTask.is_assigned_to_me,
        assignee: assigneeObj,
        assignees: assigneesList,
        checklist_items: checklist,
        evidences,
        can: activeTask.can,
    };

    const contextLabel = activityTitle
        ? `${activityTitle} · ${committeeTitle}`
        : `${projectTitle} · ${committeeTitle}`;

    const deliverableHref =
        projectId && committeeId && activityId
            ? `/projects/${projectId}/committees/${committeeId}/activities/${activityId}`
            : undefined;

    return (
        <TaskDetailsModal
            isOpen={isOpen}
            onClose={onClose}
            task={modalTask}
            contextLabel={contextLabel}
            deliverableHref={deliverableHref}
            onNavigateDeliverable={onClose}
            eventLabel={projectTitle}
            onOpenEvent={
                projectId
                    ? () => {
                          if (onOpenEventPopup) {
                              onOpenEventPopup(projectId);
                          } else {
                              onClose();
                              router.visit(`/projects/${projectId}`);
                          }
                      }
                    : undefined
            }
            assignableMembers={teamOptions}
            skillDeliberationContext={
                projectId
                    ? {
                          projectId,
                          committeeId,
                          activityId,
                      }
                    : undefined
            }
            onStatusChange={(_t, nextStatus: TaskStatus) =>
                handlePatchTask(
                    { status: nextStatus },
                    nextStatus === 'In Progress' && status === 'Completed'
                        ? 'Task reopened to In Progress.'
                        : `Status set to ${nextStatus}.`
                )
            }
            onAssigneeChange={(_t, userId) =>
                handlePatchTask(
                    { assigned_to: userId, assignee_ids: userId ? [userId] : [] },
                    'Assignee updated.'
                )
            }
            onAssigneesChange={(_t, userIds) =>
                handlePatchTask(
                    { assigned_to: userIds[0] ?? null, assignee_ids: userIds },
                    'Assignees updated.'
                )
            }
            onPriorityChange={(_t, nextPriority) =>
                handlePatchTask({ priority: nextPriority }, `Priority set to ${nextPriority}.`)
            }
            onChecklistToggle={handleChecklistToggle}
            onChecklistAdd={handleChecklistAdd}
            onChecklistEdit={handleChecklistEdit}
            onChecklistDelete={handleChecklistDelete}
            onEvidenceUpload={handleEvidenceUpload}
            onEvidenceDelete={handleEvidenceDelete}
            onSubmitForReview={handleSubmitForReview}
            onWithdrawReview={handleWithdrawReview}
            onApproveTask={handleApprove}
            onReturnTask={handleReturnTask}
            useInlineReturnBox
            onResubmitTask={handleResubmitTask}
            onSendReminder={handleSendReminder}
            statusUpdating={isSaving}
            actionProcessing={isSaving}
            reminderProcessing={isSaving}
            errorMessage={errorMsg}
            successMessage={successMsg}
        />
    );
};

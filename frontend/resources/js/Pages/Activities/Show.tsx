import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Head } from '@inertiajs/react';
import { AppLayout } from '@/Layouts/AppLayout';
import { TaskDetailsModal, type TaskDetailsData } from '@/Components/Tasks/TaskDetailsModal';
import type { SkillCategoryOption } from '@/Components/Skills/SkillRequirementPicker';
import { sortTasksActiveFirst } from '@/lib/filters';
import ActivityHeader from './workspace/ActivityHeader';
import { ActivityWorkflowBanners } from './workspace/ActivityWorkflowBanners';
import ActivityTasksSection from './workspace/ActivityTasksSection';
import { useActivityDeliverableForms } from './workspace/useActivityDeliverableForms';
import { useTaskChecklistAndEvidence } from './workspace/useTaskChecklistAndEvidence';
import { useActivityTaskMutations } from './workspace/useActivityTaskMutations';
import type { ActivityData, ActivityShowProps, ChecklistItemData, TaskEvidenceData, TaskItem, TaskStatus } from './workspace/types';

export type { AssigneeItem, ChecklistItemData, TaskStatus, TaskEvidenceData, TaskItem, ActivityData, EligibleAssignee, ActivityShowProps } from './workspace/types';

const DeliverableReviewModals = lazy(() => import('./workspace/modals/DeliverableReviewModals'));
const EditAndDeleteActivityModals = lazy(() => import('./workspace/modals/EditAndDeleteActivityModals'));
const EditTaskModal = lazy(() => import('./workspace/modals/EditTaskModal'));
const TaskWorkflowModals = lazy(() => import('./workspace/modals/TaskWorkflowModals'));

export default function ActivityShow({
    project,
    committee,
    activity,
    eligibleAssignees = [],
    skillCatalog = [],
}: ActivityShowProps) {
    const [viewingTask, setViewingTask] = useState<TaskItem | null>(null);
    const [tasksList, setTasksList] = useState<TaskItem[]>(activity.tasks);
    const [taskSearchQuery, setTaskSearchQuery] = useState('');
    const [taskStatusFilter, setTaskStatusFilter] = useState<string[]>([]);
    const [taskAssigneeFilter, setTaskAssigneeFilter] = useState<string[]>([]);
    const [tasksPage, setTasksPage] = useState(1);
    const [tasksPageSize, setTasksPageSize] = useState(10);

    useEffect(() => {
        setTasksList(activity.tasks);
        if (viewingTask) {
            const fresh = activity.tasks.find((t) => String(t.id) === String(viewingTask.id));
            if (fresh) setViewingTask(fresh);
        }
    }, [activity.tasks]);

    const updateTaskChecklistLocally = (taskId: string | number, updater: (items: ChecklistItemData[]) => ChecklistItemData[]) => {
        setTasksList((prev) => prev.map((t) => (String(t.id) === String(taskId) ? { ...t, checklist_items: updater(t.checklist_items || []) } : t)));
        setViewingTask((prev) => (prev && String(prev.id) === String(taskId) ? { ...prev, checklist_items: updater(prev.checklist_items || []) } : prev));
    };

    const syncTaskStatusLocally = (taskId: string | number, nextStatus: TaskStatus) => {
        setTasksList((prev) => prev.map((t) => (String(t.id) === String(taskId) ? { ...t, status: nextStatus, is_completed: nextStatus === 'Completed' } : t)));
        setViewingTask((prev) => (prev && String(prev.id) === String(taskId) ? { ...prev, status: nextStatus, is_completed: nextStatus === 'Completed' } : prev));
    };

    const forms = useActivityDeliverableForms({ projectId: project.id, committeeId: committee.id, activity });
    const checklistEvidence = useTaskChecklistAndEvidence({ projectId: project.id, committeeId: committee.id, activityId: activity.id, viewingTask, updateTaskChecklistLocally, syncTaskStatusLocally });
    const mutations = useActivityTaskMutations({ projectId: project.id, committeeId: committee.id, activityId: activity.id, viewingTask, setViewingTask, syncTaskStatusLocally });

    useEffect(() => {
        checklistEvidence.setEvidenceError(null);
        checklistEvidence.setEvidenceSuccess(null);
        checklistEvidence.setChecklistError(null);
    }, [viewingTask?.id]);

    const completedTasksCount = tasksList.filter((t) => t.status === 'Completed').length;
    const taskProgressPercent = activity.progress !== undefined ? Math.round(activity.progress) : tasksList.length > 0 ? Math.round((completedTasksCount / tasksList.length) * 100) : 0;

    const taskAssigneeOptions = useMemo(() => {
        const map = new Map<number, string>();
        eligibleAssignees.forEach((u) => map.set(u.id, u.name));
        tasksList.forEach((t) => {
            if (t.assignee) map.set(t.assignee.id, t.assignee.name);
            (t.assignees || []).forEach((u) => map.set(u.id, u.name));
        });
        return Array.from(map.entries()).map(([id, name]) => ({ value: String(id), label: name }));
    }, [eligibleAssignees, tasksList]);

    const filteredTasks = useMemo(() => {
        const q = taskSearchQuery.trim().toLowerCase();
        const list = tasksList.filter((task) => {
            if (taskStatusFilter.length > 0 && !taskStatusFilter.includes(task.status)) return false;
            if (taskAssigneeFilter.length > 0) {
                const matchesMe = taskAssigneeFilter.includes('me') && task.is_assigned_to_me;
                const isUnassigned = !task.assignee && (!task.assignees || task.assignees.length === 0);
                const matchesSpecific = (task.assignee !== null && taskAssigneeFilter.includes(String(task.assignee.id))) || (task.assignees || []).some((u) => taskAssigneeFilter.includes(String(u.id)));
                if (!matchesMe && !(taskAssigneeFilter.includes('unassigned') && isUnassigned) && !matchesSpecific) return false;
            }
            if (q) {
                const names = task.assignees && task.assignees.length > 0 ? task.assignees.map((u) => u.name).join(' ') : task.assignee?.name ?? '';
                if (!`${task.title} ${task.description ?? ''} ${names}`.toLowerCase().includes(q)) return false;
            }
            return true;
        });
        return sortTasksActiveFirst(list);
    }, [tasksList, taskStatusFilter, taskAssigneeFilter, taskSearchQuery]);

    useEffect(() => { setTasksPage(1); }, [taskStatusFilter, taskAssigneeFilter, taskSearchQuery]);

    const totalFilteredTasks = filteredTasks.length;
    const totalTasksPages = Math.max(1, Math.ceil(totalFilteredTasks / tasksPageSize));
    const safeTasksPage = Math.min(tasksPage, totalTasksPages);
    const paginatedTasks = useMemo(() => filteredTasks.slice((safeTasksPage - 1) * tasksPageSize, (safeTasksPage - 1) * tasksPageSize + tasksPageSize), [filteredTasks, safeTasksPage, tasksPageSize]);

    const allTasksCompleted = tasksList.length > 0 && completedTasksCount === tasksList.length;
    const incompleteTasksCount = Math.max(0, tasksList.length - completedTasksCount);
    const deliverableCompletionBlockReason = tasksList.length === 0 ? 'Add and complete at least one task before submitting or marking this deliverable Completed.' : incompleteTasksCount > 0 ? `All tasks under this deliverable must be Completed first (${incompleteTasksCount} still incomplete).` : null;

    const mappedModalAssignees = useMemo(() => eligibleAssignees.map((a) => ({ id: a.id, name: a.name, email: a.email, is_co_chair: a.role.toLowerCase().includes('co-chair') })), [eligibleAssignees]);
    const hasDeliverableModal = forms.isSubmitModalOpen || forms.isReviewCompleteModalOpen || forms.isReviewReturnModalOpen || forms.isReminderModalOpen;
    const hasEditDeleteActivityModal = forms.isEditActivityModalOpen || forms.isDeleteActivityModalOpen;
    const hasTaskWorkflowModal = Boolean(mutations.deletingTask || mutations.confirmingReopenTask || mutations.submittingTask || mutations.approvingTask || mutations.returningTask || checklistEvidence.deletingEvidence);

    return (
        <AppLayout
            hidePageHeadingBanner={true}
            hideNavigationChrome={true}
            currentProject={{ id: project.id, title: project.title, status: project.status }}
            breadcrumbs={[
                { label: 'Events', href: '/projects' },
                { label: project.title, href: `/projects/${project.id}` },
                { label: committee.name, href: `/projects/${project.id}/committees/${committee.id}` },
                { label: activity.title },
            ]}
        >
            <Head title={`${activity.title} — ${committee.name}`} />

            <div className="-mx-4 sm:-mx-6 -mt-6">
                <ActivityHeader
                    projectId={project.id}
                    committee={committee}
                    activity={activity}
                    tasksList={tasksList}
                    taskProgressPercent={taskProgressPercent}
                    onOpenCreateTask={forms.handleOpenCreateTask}
                    onOpenReminderModal={forms.handleOpenReminderModal}
                    onOpenEditActivity={forms.handleOpenEditActivity}
                    onOpenDeleteActivity={() => forms.setIsDeleteActivityModalOpen(true)}
                />

                <div className="w-full px-4 sm:px-6 py-4 pb-10 space-y-4">
                    <ActivityWorkflowBanners
                        activity={activity}
                        tasksCount={tasksList.length}
                        allTasksCompleted={allTasksCompleted}
                        hasReviewRequiredTasks={tasksList.some((t) => Boolean(t.requires_review))}
                        deliverableCompletionBlockReason={deliverableCompletionBlockReason}
                        onOpenSubmitModal={() => { forms.submitForm.setData('submission_notes', activity.submission_notes ?? ''); forms.submitForm.clearErrors(); forms.setIsSubmitModalOpen(true); }}
                        onOpenReviewReturnModal={() => { forms.reviewForm.clearErrors(); forms.reviewForm.setData({ action: 'return_for_revision', review_feedback: '' }); forms.setIsReviewReturnModalOpen(true); }}
                        onOpenReviewCompleteModal={() => { forms.reviewForm.clearErrors(); forms.reviewForm.setData({ action: 'complete', review_feedback: '' }); forms.setIsReviewCompleteModalOpen(true); }}
                    />

                    <ActivityTasksSection
                        projectId={project.id}
                        committeeId={committee.id}
                        activity={activity}
                        tasksList={tasksList}
                        filteredTasks={filteredTasks}
                        paginatedTasks={paginatedTasks}
                        eligibleAssignees={eligibleAssignees}
                        skillCatalog={skillCatalog as SkillCategoryOption[]}
                        taskSearchQuery={taskSearchQuery}
                        setTaskSearchQuery={setTaskSearchQuery}
                        taskStatusFilter={taskStatusFilter}
                        setTaskStatusFilter={setTaskStatusFilter}
                        taskAssigneeFilter={taskAssigneeFilter}
                        setTaskAssigneeFilter={setTaskAssigneeFilter}
                        hasMyTasks={tasksList.some((t) => t.is_assigned_to_me)}
                        taskAssigneeOptions={taskAssigneeOptions}
                        tasksPage={safeTasksPage}
                        setTasksPage={setTasksPage}
                        totalTasksPages={totalTasksPages}
                        totalFilteredTasks={totalFilteredTasks}
                        tasksPageSize={tasksPageSize}
                        setTasksPageSize={setTasksPageSize}
                        isInlineAddingTask={forms.isInlineAddingTask}
                        onOpenCreateTask={forms.handleOpenCreateTask}
                        onCancelCreateTask={() => { forms.setIsInlineAddingTask(false); forms.setShowInlineTaskExtras(false); forms.createTaskForm.clearErrors(); }}
                        taskData={forms.createTaskForm.data}
                        setTaskData={forms.createTaskForm.setData}
                        taskErrors={forms.createTaskForm.errors}
                        taskProcessing={forms.createTaskForm.processing}
                        showInlineTaskExtras={forms.showInlineTaskExtras}
                        setShowInlineTaskExtras={forms.setShowInlineTaskExtras}
                        onCreateTaskSubmit={(e) => { e.preventDefault(); forms.createTaskForm.post(`${forms.baseActivityUrl}/tasks`, { preserveScroll: true, onSuccess: () => { forms.setIsInlineAddingTask(false); forms.setShowInlineTaskExtras(false); forms.createTaskForm.reset(); } }); }}
                        statusUpdatingTaskId={mutations.statusUpdatingTaskId}
                        savingTaskKey={mutations.savingTaskKey}
                        onInlineAssignTask={mutations.handleInlineTaskAssigneesChange}
                        onInlinePatchTask={mutations.handleInlinePatchTask}
                        onOpenTaskModal={(task) => { mutations.setTaskActionError(null); mutations.setTaskActionSuccess(null); setViewingTask(task); }}
                    />
                </div>

                <TaskDetailsModal
                    isOpen={viewingTask !== null}
                    onClose={() => { setViewingTask(null); checklistEvidence.setChecklistError(null); mutations.setTaskActionError(null); mutations.setTaskActionSuccess(null); }}
                    task={viewingTask as unknown as TaskDetailsData | null}
                    contextLabel={`${activity.title} · ${committee.name}`}
                    assignableMembers={mappedModalAssignees}
                    skillDeliberationContext={{ projectId: project.id, committeeId: committee.id, activityId: activity.id }}
                    onAssigneesChange={(_t, nextIds) => (viewingTask ? mutations.handleInlineTaskAssigneesChange(viewingTask, nextIds) : Promise.resolve())}
                    onStatusChange={(_t, nextStatus) => { if (viewingTask) mutations.handleTaskStatusChange(viewingTask, nextStatus, true); }}
                    onChecklistToggle={(_t, item) => (viewingTask ? checklistEvidence.handleToggleChecklist(viewingTask, item as ChecklistItemData) : Promise.resolve())}
                    onChecklistAdd={(_t, content) => (viewingTask ? checklistEvidence.handleAddChecklistItem(viewingTask, content) : Promise.resolve())}
                    onChecklistEdit={(_t, item, content) => (viewingTask ? checklistEvidence.handleSaveEditChecklist(viewingTask, item as ChecklistItemData, content) : Promise.resolve())}
                    onChecklistDelete={(_t, item) => (viewingTask ? checklistEvidence.handleDeleteChecklist(viewingTask, item as ChecklistItemData) : Promise.resolve())}
                    onEvidenceUpload={(_t, file, remarks) => (viewingTask ? checklistEvidence.handleUploadEvidence(viewingTask, file, remarks) : Promise.resolve())}
                    onEvidenceDelete={(_t, ev) => { if (viewingTask) checklistEvidence.setDeletingEvidence({ task: viewingTask, evidence: ev as TaskEvidenceData }); }}
                    onSubmitForReview={() => { if (viewingTask) mutations.handleOpenSubmitTaskReview(viewingTask); }}
                    onWithdrawReview={() => { if (viewingTask) mutations.handleWithdrawTaskReview(viewingTask); }}
                    onApproveTask={() => { if (viewingTask) mutations.handleOpenApproveTask(viewingTask); }}
                    onReturnTask={() => { if (viewingTask) mutations.handleOpenReturnTask(viewingTask); }}
                    onResubmitTask={() => { if (viewingTask) mutations.handleResubmitTask(viewingTask); }}
                    onSendReminder={() => (viewingTask ? mutations.handleSendTaskReminder(viewingTask) : Promise.resolve())}
                    onEditTask={() => { if (viewingTask) { forms.handleOpenEditTask(viewingTask); setViewingTask(null); } }}
                    onDeleteTask={() => { if (viewingTask) { mutations.setDeletingTask(viewingTask); setViewingTask(null); } }}
                    statusUpdating={viewingTask ? mutations.statusUpdatingTaskId === viewingTask.id : false}
                    actionProcessing={mutations.taskActionProcessing}
                    reminderProcessing={mutations.taskReminderProcessing}
                    checklistProcessing={checklistEvidence.checklistProcessing}
                    checklistError={checklistEvidence.checklistError}
                    evidenceProcessing={checklistEvidence.evidenceProcessing}
                    evidenceError={checklistEvidence.evidenceError}
                    evidenceSuccess={checklistEvidence.evidenceSuccess}
                    errorMessage={mutations.taskActionError}
                    successMessage={mutations.taskActionSuccess}
                />

                {hasDeliverableModal && (
                    <Suspense fallback={null}>
                        <DeliverableReviewModals
                            activity={activity}
                            allTasksCompleted={allTasksCompleted}
                            deliverableCompletionBlockReason={deliverableCompletionBlockReason}
                            isSubmitModalOpen={forms.isSubmitModalOpen}
                            onCloseSubmitModal={() => forms.setIsSubmitModalOpen(false)}
                            submitData={forms.submitForm.data}
                            setSubmitData={forms.submitForm.setData}
                            submitProcessing={forms.submitForm.processing}
                            submitErrors={forms.submitForm.errors}
                            onSubmitActivity={(e) => { e.preventDefault(); forms.submitForm.post(`${forms.baseActivityUrl}/submit`, { onSuccess: () => forms.setIsSubmitModalOpen(false) }); }}
                            isReviewCompleteModalOpen={forms.isReviewCompleteModalOpen}
                            onCloseReviewCompleteModal={() => forms.setIsReviewCompleteModalOpen(false)}
                            isReviewReturnModalOpen={forms.isReviewReturnModalOpen}
                            onCloseReviewReturnModal={() => forms.setIsReviewReturnModalOpen(false)}
                            reviewData={forms.reviewForm.data}
                            setReviewData={forms.reviewForm.setData}
                            reviewProcessing={forms.reviewForm.processing}
                            reviewErrors={forms.reviewForm.errors}
                            onReviewSubmit={(e) => { e.preventDefault(); forms.reviewForm.post(`${forms.baseActivityUrl}/review`, { onSuccess: () => { forms.setIsReviewCompleteModalOpen(false); forms.setIsReviewReturnModalOpen(false); forms.reviewForm.reset(); } }); }}
                            isReminderModalOpen={forms.isReminderModalOpen}
                            onCloseReminderModal={() => forms.setIsReminderModalOpen(false)}
                            reminderData={forms.reminderForm.data}
                            setReminderData={forms.reminderForm.setData}
                            reminderProcessing={forms.reminderForm.processing}
                            reminderErrors={forms.reminderForm.errors}
                            reminderServerError={forms.reminderServerError}
                            onSendReminderSubmit={(e) => { e.preventDefault(); forms.setReminderServerError(null); forms.reminderForm.post(`${forms.baseActivityUrl}/remind`, { preserveScroll: true, onSuccess: () => { forms.setIsReminderModalOpen(false); forms.reminderForm.reset(); forms.setReminderServerError(null); }, onError: (errs) => { if (errs && typeof errs === 'object' && 'error' in errs) forms.setReminderServerError(String(errs.error)); } }); }}
                        />
                    </Suspense>
                )}

                {hasEditDeleteActivityModal && (
                    <Suspense fallback={null}>
                        <EditAndDeleteActivityModals
                            activity={activity}
                            allTasksCompleted={allTasksCompleted}
                            deliverableCompletionBlockReason={deliverableCompletionBlockReason}
                            isEditActivityModalOpen={forms.isEditActivityModalOpen}
                            onCloseEditModal={() => forms.setIsEditActivityModalOpen(false)}
                            editActivityData={forms.editActivityForm.data}
                            setEditActivityData={forms.editActivityForm.setData}
                            editActivityProcessing={forms.editActivityForm.processing}
                            editActivityErrors={forms.editActivityForm.errors}
                            onEditActivitySubmit={(e) => { e.preventDefault(); forms.editActivityForm.patch(forms.baseActivityUrl, { onSuccess: () => forms.setIsEditActivityModalOpen(false) }); }}
                            isDeleteActivityModalOpen={forms.isDeleteActivityModalOpen}
                            onCloseDeleteModal={() => forms.setIsDeleteActivityModalOpen(false)}
                            actionProcessing={forms.actionProcessing}
                            onDeleteActivityConfirm={forms.handleDeleteActivityConfirm}
                        />
                    </Suspense>
                )}

                {forms.editingTask && (
                    <Suspense fallback={null}>
                        <EditTaskModal
                            projectId={project.id}
                            committeeId={committee.id}
                            activityId={activity.id}
                            editingTask={forms.editingTask}
                            onClose={() => forms.setEditingTask(null)}
                            eligibleAssignees={eligibleAssignees}
                            skillCatalog={skillCatalog as SkillCategoryOption[]}
                            editTaskData={forms.editTaskForm.data}
                            setEditTaskData={forms.editTaskForm.setData}
                            editTaskProcessing={forms.editTaskForm.processing}
                            editTaskErrors={forms.editTaskForm.errors}
                            onSubmit={forms.handleEditTaskSubmit}
                        />
                    </Suspense>
                )}

                {hasTaskWorkflowModal && (
                    <Suspense fallback={null}>
                        <TaskWorkflowModals
                            deletingTask={mutations.deletingTask}
                            onCloseDeletingTask={() => mutations.setDeletingTask(null)}
                            actionProcessing={forms.actionProcessing}
                            onConfirmDeleteTask={() => mutations.handleDeleteTaskConfirm(forms.setActionProcessing)}
                            confirmingReopenTask={mutations.confirmingReopenTask}
                            onCloseReopenTask={() => mutations.setConfirmingReopenTask(null)}
                            statusUpdatingTaskId={mutations.statusUpdatingTaskId}
                            onConfirmReopenTask={(t) => mutations.handleTaskStatusChange(t, 'In Progress', true)}
                            submittingTask={mutations.submittingTask}
                            onCloseSubmittingTask={() => mutations.setSubmittingTask(null)}
                            submittingTaskNotes={mutations.submittingTaskNotes}
                            setSubmittingTaskNotes={mutations.setSubmittingTaskNotes}
                            onSubmitTaskReview={mutations.handleSubmitTaskReview}
                            approvingTask={mutations.approvingTask}
                            onCloseApprovingTask={() => mutations.setApprovingTask(null)}
                            onApproveTask={mutations.handleApproveTask}
                            returningTask={mutations.returningTask}
                            onCloseReturningTask={() => mutations.setReturningTask(null)}
                            returningTaskFeedback={mutations.returningTaskFeedback}
                            setReturningTaskFeedback={mutations.setReturningTaskFeedback}
                            onReturnTask={mutations.handleReturnTask}
                            taskActionProcessing={mutations.taskActionProcessing}
                            taskActionError={mutations.taskActionError}
                            deletingEvidence={checklistEvidence.deletingEvidence}
                            onCloseDeletingEvidence={() => checklistEvidence.setDeletingEvidence(null)}
                            deletingEvidenceProcessing={checklistEvidence.deletingEvidenceProcessing}
                            onConfirmDeleteEvidence={checklistEvidence.handleConfirmDeleteEvidence}
                        />
                    </Suspense>
                )}
            </div>
        </AppLayout>
    );
}

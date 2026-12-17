import React, { Suspense, lazy } from 'react';
import type { SkillCategoryOption } from '@/Components/Skills/SkillRequirementPicker';
import type { CommitteeData, CommitteeTaskItem, MemberItem, StaffItem } from '../types';

const AssignMembersModal = lazy(() => import('./AssignMembersModal'));
const CoChairModal = lazy(() => import('./CoChairModal'));
const RemindTasksModal = lazy(() => import('./RemindTasksModal'));
const CommitteeTaskModal = lazy(() => import('./CommitteeTaskModal'));
const EditCommitteeModal = lazy(() =>
    import('./EditAndDeleteCommitteeModals').then((m) => ({ default: m.EditCommitteeModal }))
);
const DeleteCommitteeModal = lazy(() =>
    import('./EditAndDeleteCommitteeModals').then((m) => ({ default: m.DeleteCommitteeModal }))
);
const StaffAssignmentModal = lazy(() =>
    import('./StaffAndRemoveModals').then((m) => ({ default: m.StaffAssignmentModal }))
);
const UnassignStaffModal = lazy(() =>
    import('./StaffAndRemoveModals').then((m) => ({ default: m.UnassignStaffModal }))
);
const RemoveMemberModal = lazy(() =>
    import('./StaffAndRemoveModals').then((m) => ({ default: m.RemoveMemberModal }))
);

interface CommitteeModalsProps {
    project: { id: string; title: string };
    committee: CommitteeData;
    tasks: CommitteeTaskItem[];
    eligibleAssignees: Array<{ id: number; name: string; email: string; is_co_chair?: boolean }>;
    availableMembers: MemberItem[];
    availableStaff: StaffItem[];
    skillCatalog: SkillCategoryOption[];
    currentUserId?: number;
    remindableTasks: CommitteeTaskItem[];
    isAssignModalOpen: boolean;
    onCloseAssignModal: () => void;
    memberToRemove: MemberItem | null;
    onCloseRemoveMember: () => void;
    isStaffModalOpen: boolean;
    onCloseStaffModal: () => void;
    onOpenUnassignStaffModal: () => void;
    isUnassignStaffModalOpen: boolean;
    onCloseUnassignStaffModal: () => void;
    isEditModalOpen: boolean;
    onCloseEditModal: () => void;
    isDeleteModalOpen: boolean;
    onCloseDeleteModal: () => void;
    isCoChairModalOpen: boolean;
    onCloseCoChairModal: () => void;
    coChairProcessing: boolean;
    coChairError: string | null;
    onDesignateCoChair: (userId: number) => void;
    onRemoveCoChair: (userId: number) => void;
    isRemindModalOpen: boolean;
    onCloseRemindModal: () => void;
    bulkRemindProcessing: boolean;
    setBulkRemindProcessing: (loading: boolean) => void;
    onRemindFeedback: (feedback: { type: 'success' | 'info' | 'error'; message: string }) => void;
    viewingTask: CommitteeTaskItem | null;
    onCloseTaskModal: () => void;
    onInlineAssignTask: (task: CommitteeTaskItem, nextIds: number[]) => Promise<void>;
}

export default function CommitteeModals({
    project,
    committee,
    tasks,
    eligibleAssignees,
    availableMembers,
    availableStaff,
    skillCatalog,
    currentUserId,
    remindableTasks,
    isAssignModalOpen,
    onCloseAssignModal,
    memberToRemove,
    onCloseRemoveMember,
    isStaffModalOpen,
    onCloseStaffModal,
    onOpenUnassignStaffModal,
    isUnassignStaffModalOpen,
    onCloseUnassignStaffModal,
    isEditModalOpen,
    onCloseEditModal,
    isDeleteModalOpen,
    onCloseDeleteModal,
    isCoChairModalOpen,
    onCloseCoChairModal,
    coChairProcessing,
    coChairError,
    onDesignateCoChair,
    onRemoveCoChair,
    isRemindModalOpen,
    onCloseRemindModal,
    bulkRemindProcessing,
    setBulkRemindProcessing,
    onRemindFeedback,
    viewingTask,
    onCloseTaskModal,
    onInlineAssignTask,
}: CommitteeModalsProps) {
    return (
        <>
            {isAssignModalOpen && (
                <Suspense fallback={null}>
                    <AssignMembersModal
                        isOpen={isAssignModalOpen}
                        onClose={onCloseAssignModal}
                        projectId={project.id}
                        committee={committee}
                        availableMembers={availableMembers}
                        skillCatalog={skillCatalog}
                    />
                </Suspense>
            )}

            {memberToRemove && (
                <Suspense fallback={null}>
                    <RemoveMemberModal
                        member={memberToRemove}
                        onClose={onCloseRemoveMember}
                        projectId={project.id}
                        committee={committee}
                    />
                </Suspense>
            )}

            {isStaffModalOpen && (
                <Suspense fallback={null}>
                    <StaffAssignmentModal
                        isOpen={isStaffModalOpen}
                        onClose={onCloseStaffModal}
                        onOpenUnassign={onOpenUnassignStaffModal}
                        projectId={project.id}
                        committee={committee}
                        availableStaff={availableStaff}
                    />
                </Suspense>
            )}

            {isUnassignStaffModalOpen && (
                <Suspense fallback={null}>
                    <UnassignStaffModal
                        isOpen={isUnassignStaffModalOpen}
                        onClose={onCloseUnassignStaffModal}
                        projectId={project.id}
                        committee={committee}
                    />
                </Suspense>
            )}

            {isEditModalOpen && (
                <Suspense fallback={null}>
                    <EditCommitteeModal
                        isOpen={isEditModalOpen}
                        onClose={onCloseEditModal}
                        projectId={project.id}
                        committee={committee}
                        availableStaff={availableStaff}
                    />
                </Suspense>
            )}

            {isDeleteModalOpen && (
                <Suspense fallback={null}>
                    <DeleteCommitteeModal
                        isOpen={isDeleteModalOpen}
                        onClose={onCloseDeleteModal}
                        projectId={project.id}
                        projectTitle={project.title}
                        committee={committee}
                    />
                </Suspense>
            )}

            {isCoChairModalOpen && (
                <Suspense fallback={null}>
                    <CoChairModal
                        isOpen={isCoChairModalOpen}
                        onClose={onCloseCoChairModal}
                        committee={committee}
                        coChairProcessing={coChairProcessing}
                        coChairError={coChairError}
                        onDesignate={onDesignateCoChair}
                        onRemove={onRemoveCoChair}
                    />
                </Suspense>
            )}

            {isRemindModalOpen && (
                <Suspense fallback={null}>
                    <RemindTasksModal
                        isOpen={isRemindModalOpen}
                        onClose={onCloseRemindModal}
                        projectId={project.id}
                        committeeId={committee.id}
                        currentUserId={currentUserId}
                        remindableTasks={remindableTasks}
                        bulkRemindProcessing={bulkRemindProcessing}
                        setBulkRemindProcessing={setBulkRemindProcessing}
                        onSuccessFeedback={onRemindFeedback}
                    />
                </Suspense>
            )}

            {viewingTask && (
                <Suspense fallback={null}>
                    <CommitteeTaskModal
                        projectId={project.id}
                        committeeId={committee.id}
                        committeeName={committee.name}
                        task={viewingTask}
                        tasks={tasks}
                        eligibleAssignees={eligibleAssignees}
                        onClose={onCloseTaskModal}
                        onAssigneesChange={onInlineAssignTask}
                    />
                </Suspense>
            )}
        </>
    );
}

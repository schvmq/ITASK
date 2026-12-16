import React, { Suspense, lazy } from 'react';
import type { EventParticipantItem, ProjectData } from '../types';

const EditProjectModal = lazy(() =>
    import('./EditProjectModal').then((m) => ({ default: m.EditProjectModal }))
);
const ArchiveProjectModal = lazy(() =>
    import('./EditProjectModal').then((m) => ({ default: m.ArchiveProjectModal }))
);
const DeleteEventModal = lazy(() =>
    import('@/Components/DeleteEventModal').then((m) => ({ default: m.DeleteEventModal }))
);
const TransferChairModal = lazy(() => import('./TransferChairModal'));
const ManageMembersModal = lazy(() => import('./ManageMembersModal'));

interface ProjectModalsProps {
    project: ProjectData;
    isLeader: boolean;
    allEventParticipants: EventParticipantItem[];
    isEditModalOpen: boolean;
    onCloseEditModal: () => void;
    isArchiveModalOpen: boolean;
    onCloseArchiveModal: () => void;
    isDeleteModalOpen: boolean;
    onCloseDeleteModal: () => void;
    isTransferModalOpen: boolean;
    onCloseTransferModal: () => void;
    isMembersModalOpen: boolean;
    onCloseMembersModal: () => void;
}

export default function ProjectModals({
    project,
    isLeader,
    allEventParticipants,
    isEditModalOpen,
    onCloseEditModal,
    isArchiveModalOpen,
    onCloseArchiveModal,
    isDeleteModalOpen,
    onCloseDeleteModal,
    isTransferModalOpen,
    onCloseTransferModal,
    isMembersModalOpen,
    onCloseMembersModal,
}: ProjectModalsProps) {
    return (
        <>
            {isEditModalOpen && (
                <Suspense fallback={null}>
                    <EditProjectModal isOpen={isEditModalOpen} onClose={onCloseEditModal} project={project} />
                </Suspense>
            )}

            {isArchiveModalOpen && (
                <Suspense fallback={null}>
                    <ArchiveProjectModal isOpen={isArchiveModalOpen} onClose={onCloseArchiveModal} project={project} />
                </Suspense>
            )}

            {isDeleteModalOpen && (
                <Suspense fallback={null}>
                    <DeleteEventModal isOpen={isDeleteModalOpen} onClose={onCloseDeleteModal} event={project} />
                </Suspense>
            )}

            {isTransferModalOpen && (
                <Suspense fallback={null}>
                    <TransferChairModal
                        isOpen={isTransferModalOpen}
                        onClose={onCloseTransferModal}
                        projectId={project.id}
                        transferCandidates={project.transferCandidates || []}
                    />
                </Suspense>
            )}

            {isMembersModalOpen && (
                <Suspense fallback={null}>
                    <ManageMembersModal
                        isOpen={isMembersModalOpen}
                        onClose={onCloseMembersModal}
                        project={project}
                        isLeader={isLeader}
                        allEventParticipants={allEventParticipants}
                    />
                </Suspense>
            )}
        </>
    );
}

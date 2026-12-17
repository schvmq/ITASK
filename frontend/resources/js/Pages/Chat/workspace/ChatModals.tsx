import React from 'react';
import { router } from '@inertiajs/react';
import { MessageSquare, Shield } from 'lucide-react';
import { Button } from '@/Components/Button';
import { CreateTaskModal } from '@/Components/Chat/CreateTaskModal';
import { DeleteMessageModal } from '@/Components/Chat/DeleteMessageModal';
import { DirectPersonnelPickerModal } from '@/Components/Chat/DirectPersonnelPickerModal';
import { UndoToast } from '@/Components/Chat/UndoToast';
import { EligibleDirectUser } from '@/lib/api';
import { ActiveChat, MessageItem, Participant } from './types';

export function ChatAccessRevokedState({ revocationNotice }: { revocationNotice: string | null }) {
    return (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4 bg-[color:var(--card)] animate-backdrop-in">
            <div className="w-14 h-14 rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center">
                <Shield className="w-7 h-7" />
            </div>
            <div className="space-y-1.5 max-w-sm">
                <h2 className="text-lg font-black text-[color:var(--text)]">
                    This chat isn't available
                </h2>
                <p className="text-xs text-[color:var(--muted)] leading-relaxed">
                    {revocationNotice || 'You may have been removed from the event, or your committee designation changed.'}
                </p>
            </div>
            <Button
                variant="primary"
                onClick={() => router.visit('/messages')}
                className="px-4 py-2 rounded-xl font-bold bg-[color:var(--primary-btn)] hover:bg-[color:var(--primary-btn-hover)] text-white shadow-xs msg-interactive"
            >
                Back to Messages
            </Button>
        </div>
    );
}

export function ChatEmptySelectionState() {
    return (
        <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-3 text-[color:var(--muted)]">
            <div className="w-14 h-14 rounded-2xl bg-[color:var(--status-primary-bg)] text-[color:var(--primary)] flex items-center justify-center shadow-xs">
                <MessageSquare className="w-7 h-7" />
            </div>
            <div className="space-y-1 max-w-sm">
                <h2 className="text-base font-bold text-[color:var(--text)]">Select an event chat</h2>
                <p className="text-xs text-[color:var(--muted)] leading-relaxed">
                    Choose an existing event chat from the left pane to collaborate with your team.
                </p>
            </div>
        </div>
    );
}

interface ChatModalsProps {
    activeChat: ActiveChat | null;
    participants: Participant[];
    currentUserId: number | null;
    currentProject: { id: number | string; title: string } | null;
    isCreateTaskModalOpen: boolean;
    taskPrefillText: string;
    messagePendingDelete: MessageItem | null;
    isDeletingMessage: boolean;
    undoMessageId: number | null;
    isDirectModalOpen: boolean;
    triggerMenuButtonRef: React.RefObject<HTMLButtonElement | null>;
    onCloseCreateTask: () => void;
    onTaskCreated: () => void;
    onCloseDeleteModal: () => void;
    onConfirmDeleteMessage: () => void;
    onUndoDelete: (messageId: number) => void;
    onDismissUndo: () => void;
    onCloseDirectModal: () => void;
    onSelectDirectUser: (user: EligibleDirectUser) => Promise<void>;
}

export function ChatModals({
    activeChat,
    participants,
    currentUserId,
    currentProject,
    isCreateTaskModalOpen,
    taskPrefillText,
    messagePendingDelete,
    isDeletingMessage,
    undoMessageId,
    isDirectModalOpen,
    triggerMenuButtonRef,
    onCloseCreateTask,
    onTaskCreated,
    onCloseDeleteModal,
    onConfirmDeleteMessage,
    onUndoDelete,
    onDismissUndo,
    onCloseDirectModal,
    onSelectDirectUser,
}: ChatModalsProps) {
    return (
        <>
            {activeChat && (
                <CreateTaskModal
                    isOpen={isCreateTaskModalOpen}
                    onClose={onCloseCreateTask}
                    conversationId={activeChat.id}
                    conversationProjectId={activeChat.project_id}
                    conversationProjectTitle={activeChat.title}
                    availableMembers={participants}
                    userProjects={[]}
                    currentUserId={currentUserId ?? 0}
                    prefilledText={taskPrefillText}
                    onTaskCreated={onTaskCreated}
                />
            )}

            <DeleteMessageModal
                isOpen={Boolean(messagePendingDelete)}
                onClose={onCloseDeleteModal}
                onConfirm={onConfirmDeleteMessage}
                isDeleting={isDeletingMessage}
                hasTaskCard={Boolean(messagePendingDelete?.task_id || messagePendingDelete?.task)}
                triggerButtonRef={triggerMenuButtonRef}
            />

            {undoMessageId !== null && (
                <UndoToast
                    messageId={undoMessageId}
                    onUndo={onUndoDelete}
                    onDismiss={onDismissUndo}
                    durationMs={5000}
                />
            )}

            {currentProject && (
                <DirectPersonnelPickerModal
                    isOpen={isDirectModalOpen}
                    onClose={onCloseDirectModal}
                    projectId={currentProject.id}
                    onSelectUser={onSelectDirectUser}
                />
            )}
        </>
    );
}

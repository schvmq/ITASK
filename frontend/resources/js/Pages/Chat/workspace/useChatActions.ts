import { useEffect, useState } from 'react';
import axios from 'axios';
import { router } from '@inertiajs/react';
import { ActiveChat, ChatItem, MessageItem } from './types';
import { getCsrfHeader } from './chatUtils';

interface UseChatActionsParams {
    activeChat: ActiveChat | null;
    setActiveChat: React.Dispatch<React.SetStateAction<ActiveChat | null>>;
    setMessages: React.Dispatch<React.SetStateAction<MessageItem[]>>;
    setChats: React.Dispatch<React.SetStateAction<ChatItem[]>>;
    setIsPinned: React.Dispatch<React.SetStateAction<boolean>>;
    setIsMuted: React.Dispatch<React.SetStateAction<boolean>>;
    setExternalComposerError: React.Dispatch<React.SetStateAction<string | null>>;
}

export function useChatActions({
    activeChat,
    setActiveChat,
    setMessages,
    setChats,
    setIsPinned,
    setIsMuted,
    setExternalComposerError,
}: UseChatActionsParams) {
    const [openMenuMessageId, setOpenMenuMessageId] = useState<number | null>(null);
    const [messagePendingDelete, setMessagePendingDelete] = useState<MessageItem | null>(null);
    const [isDeletingMessage, setIsDeletingMessage] = useState(false);
    const [undoMessageId, setUndoMessageId] = useState<number | null>(null);

    const [isEditingGroupName, setIsEditingGroupName] = useState(false);
    const [groupNameInput, setGroupNameInput] = useState(activeChat?.title || '');
    const [isSavingGroupSettings, setIsSavingGroupSettings] = useState(false);
    const [isUploadingChatAvatar, setIsUploadingChatAvatar] = useState(false);

    useEffect(() => {
        setIsEditingGroupName(false);
        setGroupNameInput(activeChat?.title || '');
    }, [activeChat?.id, activeChat?.title]);

    useEffect(() => {
        if (openMenuMessageId === null) return;
        const handleOutsideClick = (e: MouseEvent) => {
            const target = e.target as HTMLElement | null;
            if (target && !target.closest('.msg-action-menu-container')) {
                setOpenMenuMessageId(null);
            }
        };
        document.addEventListener('mousedown', handleOutsideClick);
        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, [openMenuMessageId]);

    useEffect(() => {
        const originalOverflow = document.body.style.overflow;
        const originalHeight = document.body.style.height;
        document.body.style.overflow = 'hidden';
        document.body.style.height = '100vh';
        return () => {
            document.body.style.overflow = originalOverflow;
            document.body.style.height = originalHeight;
        };
    }, []);

    const handleSaveGroupName = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeChat || isSavingGroupSettings) return;
        setIsSavingGroupSettings(true);
        try {
            await axios.patch(`/chat/${activeChat.id}/settings`, {
                name: groupNameInput.trim() || null,
            });
            setIsEditingGroupName(false);
            router.reload({
                only: ['activeChat', 'activeConversation', 'eventConversations', 'allEventConversations'],
            });
        } catch (err) {
            console.error('Failed to update group chat name:', err);
        } finally {
            setIsSavingGroupSettings(false);
        }
    };

    const handleUploadChatAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !activeChat || isUploadingChatAvatar) return;
        setIsUploadingChatAvatar(true);
        const formData = new FormData();
        formData.append('avatar', file);
        try {
            const res = await axios.post(`/chat/${activeChat.id}/avatar`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            if (res.data?.avatar_url) {
                setActiveChat((prev) => (prev ? { ...prev, avatar_url: res.data.avatar_url } : prev));
            }
            router.reload({
                only: ['activeChat', 'activeConversation', 'eventConversations', 'allEventConversations'],
            });
        } catch (err: any) {
            setExternalComposerError(err?.response?.data?.message || 'Failed to upload group chat photo.');
        } finally {
            setIsUploadingChatAvatar(false);
            e.target.value = '';
        }
    };

    const handleRemoveChatAvatar = async () => {
        if (!activeChat || isUploadingChatAvatar) return;
        setIsUploadingChatAvatar(true);
        try {
            await axios.delete(`/chat/${activeChat.id}/avatar`);
            setActiveChat((prev) => (prev ? { ...prev, avatar_url: null } : prev));
            router.reload({
                only: ['activeChat', 'activeConversation', 'eventConversations', 'allEventConversations'],
            });
        } catch (err: any) {
            setExternalComposerError(err?.response?.data?.message || 'Failed to remove group chat photo.');
        } finally {
            setIsUploadingChatAvatar(false);
        }
    };

    const handleTogglePin = async () => {
        if (!activeChat) return;
        try {
            const res = await axios.post(`/chat/${activeChat.id}/pin`, {}, { headers: getCsrfHeader() });
            if (res.data?.success) {
                setIsPinned(res.data.is_pinned);
                setChats((prev) =>
                    prev.map((c) => (c.id === activeChat.id ? { ...c, is_pinned: res.data.is_pinned } : c))
                );
            }
        } catch (e) {
            console.error('Failed to toggle pin:', e);
        }
    };

    const handleToggleMute = async () => {
        if (!activeChat) return;
        try {
            const res = await axios.post(`/chat/${activeChat.id}/mute`, {}, { headers: getCsrfHeader() });
            if (res.data?.success) {
                setIsMuted(res.data.is_muted);
                setChats((prev) =>
                    prev.map((c) => (c.id === activeChat.id ? { ...c, is_muted: res.data.is_muted } : c))
                );
            }
        } catch (e) {
            console.error('Failed to toggle mute:', e);
        }
    };

    const handleConfirmDeleteMessage = async () => {
        if (!messagePendingDelete || !activeChat) return;
        const msgId = messagePendingDelete.id;
        setIsDeletingMessage(true);
        try {
            const res = await axios.post(
                `/chat/${activeChat.id}/messages/${msgId}/delete`,
                {},
                { headers: getCsrfHeader() }
            );
            if (res.data?.success) {
                setMessages((prev) =>
                    prev.map((m) => (m.id === msgId ? { ...m, is_deleted: true, body: '' } : m))
                );
                setMessagePendingDelete(null);
                setIsDeletingMessage(false);
                setUndoMessageId(msgId);
            }
        } catch (err: any) {
            console.error('Failed to delete message:', err);
            setIsDeletingMessage(false);
            alert(err.response?.data?.message || 'Failed to delete message. Please try again.');
        }
    };

    const handleUndoDelete = async (msgId: number) => {
        if (!activeChat) return;
        try {
            const res = await axios.post(
                `/chat/${activeChat.id}/messages/${msgId}/restore`,
                {},
                { headers: getCsrfHeader() }
            );
            if (res.data?.success) {
                setUndoMessageId(null);
                setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, is_deleted: false } : m)));
                router.reload({ only: ['messages', 'activeChat', 'activeConversation'] });
            }
        } catch (err: any) {
            console.error('Failed to restore message:', err);
            alert(err.response?.data?.message || 'Failed to restore message.');
        }
    };

    const detailsPanelGroupProps = {
        isEditingGroupName,
        groupNameInput,
        isSavingGroupSettings,
        isUploadingChatAvatar,
        onToggleMute: handleToggleMute,
        onStartEditingGroupName: () => setIsEditingGroupName(true),
        onCancelEditingGroupName: () => {
            setIsEditingGroupName(false);
            setGroupNameInput(activeChat?.title || '');
        },
        onGroupNameInputChange: setGroupNameInput,
        onSaveGroupName: handleSaveGroupName,
        onUploadChatAvatar: handleUploadChatAvatar,
        onRemoveChatAvatar: handleRemoveChatAvatar,
    };

    const modalActionProps = {
        messagePendingDelete,
        isDeletingMessage,
        undoMessageId,
        onCloseDeleteModal: () => setMessagePendingDelete(null),
        onConfirmDeleteMessage: handleConfirmDeleteMessage,
        onUndoDelete: handleUndoDelete,
        onDismissUndo: () => setUndoMessageId(null),
    };

    return {
        openMenuMessageId,
        setOpenMenuMessageId,
        setMessagePendingDelete,
        setUndoMessageId,
        handleUploadChatAvatar,
        handleTogglePin,
        detailsPanelGroupProps,
        modalActionProps,
    };
}

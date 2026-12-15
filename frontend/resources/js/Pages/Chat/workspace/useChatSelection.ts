import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { router } from '@inertiajs/react';
import { EventConversationsEntry } from '@/Components/Chat/ConversationSidebar';
import { api, EligibleDirectUser, EventConversationsGroup } from '@/lib/api';
import { ActiveChat, CachedThread, ChatItem, MessageItem, Participant } from './types';
import { getCsrfHeader } from './chatUtils';
import { useReadReceipts } from './useReadReceipts';

interface UseChatSelectionParams {
    propActiveChat?: ActiveChat | null;
    propActiveConversation?: ActiveChat | null;
    initialMessages: MessageItem[];
    propProjectMembers: Array<{ id: number; name: string; email: string }>;
    currentUserId: number | null;
    currentProject: { id: number | string; title: string } | null;
    userProjects: Array<{ id: number | string; title: string }>;
    allEventConversations: EventConversationsEntry[];
    setCurrentProject: React.Dispatch<React.SetStateAction<{ id: number | string; title: string } | null>>;
    setEventConversations: React.Dispatch<React.SetStateAction<EventConversationsGroup | null>>;
    setAllEventConversations: React.Dispatch<React.SetStateAction<EventConversationsEntry[]>>;
    setChats: React.Dispatch<React.SetStateAction<ChatItem[]>>;
    setIsDirectModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
    onResetComposerDrafts: () => void;
    onClearChatAccessError: () => void;
    onSyncHistoryNotice: (chatId: number) => void;
}

export function useChatSelection({
    propActiveChat,
    propActiveConversation,
    initialMessages,
    propProjectMembers,
    currentUserId,
    currentProject,
    userProjects,
    allEventConversations,
    setCurrentProject,
    setEventConversations,
    setAllEventConversations,
    setChats,
    setIsDirectModalOpen,
    onResetComposerDrafts,
    onClearChatAccessError,
    onSyncHistoryNotice,
}: UseChatSelectionParams) {
    const initialActiveChat = propActiveChat ?? propActiveConversation ?? null;

    const [activeChat, setActiveChat] = useState<ActiveChat | null>(initialActiveChat);
    const [messages, setMessages] = useState<MessageItem[]>(initialMessages);
    const [participants, setParticipants] = useState<Participant[]>(initialActiveChat?.participants ?? []);
    const [projectMembers, setProjectMembers] = useState<Array<{ id: number; name: string; email: string }>>(propProjectMembers);
    const [isPinned, setIsPinned] = useState(initialActiveChat?.is_pinned ?? false);
    const [isMuted, setIsMuted] = useState(initialActiveChat?.is_muted ?? false);
    const [showMobileThread, setShowMobileThread] = useState(Boolean(initialActiveChat));
    const [isSwitchingChat, setIsSwitchingChat] = useState(false);

    const activeChatIdRef = useRef<number | null>(initialActiveChat ? Number(initialActiveChat.id) : null);
    const switchingProjectIdRef = useRef<number | null>(null);
    const isInitialMessagesMountRef = useRef(true);
    const isInitialActiveChatMountRef = useRef(true);

    const { lastConfirmedReadMapRef, seedReadBaseline, markMessageAsRead } = useReadReceipts({
        activeChat,
        activeChatIdRef,
        currentUserId,
        isSwitchingChat,
        messages,
        setChats,
        setAllEventConversations,
        setParticipants,
    });

    const chatThreadCacheRef = useRef<Map<number, CachedThread>>(
        (() => {
            const map = new Map<number, CachedThread>();
            if (initialActiveChat) {
                map.set(Number(initialActiveChat.id), {
                    activeChat: initialActiveChat,
                    messages: initialMessages,
                    participants: initialActiveChat.participants ?? [],
                    projectMembers: propProjectMembers,
                });
            }
            return map;
        })()
    );

    // Sync projectMembers when Inertia updates props
    useEffect(() => {
        setProjectMembers(propProjectMembers);
    }, [propProjectMembers]);

    // Sync incoming Inertia `activeChat` props ONLY when Inertia delivers them (never on sidebar clicks)
    useEffect(() => {
        if (isInitialActiveChatMountRef.current) {
            isInitialActiveChatMountRef.current = false;
            return;
        }
        if (propActiveChat === undefined && propActiveConversation === undefined) {
            return;
        }
        const serverChat = propActiveChat ?? propActiveConversation ?? null;
        if (!serverChat) {
            if (activeChatIdRef.current === null) {
                setActiveChat(null);
                setParticipants([]);
            }
            return;
        }

        const serverChatId = Number(serverChat.id);
        if (activeChatIdRef.current !== null && activeChatIdRef.current !== serverChatId) {
            return;
        }

        setActiveChat(serverChat);
        setParticipants(serverChat.participants ?? []);
        setIsPinned(Boolean(serverChat.is_pinned));
        setIsMuted(Boolean(serverChat.is_muted));
        setShowMobileThread(true);
        onClearChatAccessError();
        onSyncHistoryNotice(serverChatId);
    }, [propActiveChat, propActiveConversation]);

    // Sync `initialMessages` ONLY when Inertia delivers new `messages` props matching the active chat
    useEffect(() => {
        if (isInitialMessagesMountRef.current) {
            isInitialMessagesMountRef.current = false;
            return;
        }

        const serverChat = propActiveChat ?? propActiveConversation ?? null;
        const serverChatId = serverChat ? Number(serverChat.id) : null;
        const msgChatId = initialMessages.length > 0
            ? Number(initialMessages[0].conversation_id ?? initialMessages[0].chat_id)
            : serverChatId;

        if (activeChatIdRef.current !== null && msgChatId !== null && msgChatId !== activeChatIdRef.current) {
            return;
        }

        setMessages(initialMessages);
    }, [initialMessages]);

    // Keep ref & local history notice / read baseline in sync with activeChat?.id (never touches setMessages!)
    useEffect(() => {
        const chatId = activeChat?.id ? Number(activeChat.id) : null;
        activeChatIdRef.current = chatId;

        if (chatId !== null) {
            onClearChatAccessError();
            onSyncHistoryNotice(chatId);
            seedReadBaseline(chatId, activeChat?.participants);
        }
    }, [activeChat?.id, activeChat?.participants, seedReadBaseline]);

    // Guarded cache writer: never store stale or foreign-chat messages under a newly selected ID
    useEffect(() => {
        if (!activeChat || isSwitchingChat) return;
        const chatId = Number(activeChat.id);
        if (switchingProjectIdRef.current !== null && switchingProjectIdRef.current !== chatId) {
            return;
        }
        const hasForeignMessages = messages.some(
            (m) => Number(m.conversation_id ?? m.chat_id) !== chatId
        );
        if (hasForeignMessages) return;

        chatThreadCacheRef.current.set(chatId, {
            activeChat,
            messages,
            participants,
            projectMembers,
        });
    }, [activeChat, messages, participants, projectMembers, isSwitchingChat]);

    // Silently prefetch other conversations into cache for instant switching
    useEffect(() => {
        if (!allEventConversations || allEventConversations.length === 0) return;

        const candidateIds: number[] = [];
        allEventConversations.forEach((entry) => {
            const g = entry.conversations;
            if (g?.event_chat?.id) candidateIds.push(Number(g.event_chat.id));
            (g?.committee_chats || []).forEach((c: any) => c?.id && candidateIds.push(Number(c.id)));
            (g?.direct_chats || []).forEach((c: any) => c?.id && candidateIds.push(Number(c.id)));
        });

        const toPrefetch = Array.from(new Set(candidateIds))
            .filter((id) => id !== Number(activeChatIdRef.current) && !chatThreadCacheRef.current.has(id))
            .slice(0, 8);

        if (toPrefetch.length === 0) return;

        let cancelled = false;
        const timer = setTimeout(async () => {
            for (const chatId of toPrefetch) {
                if (cancelled || chatThreadCacheRef.current.has(chatId)) continue;
                try {
                    const res = await axios.get('/messages', {
                        params: { conversation: chatId, slim: 1 },
                        headers: { Accept: 'application/json', ...getCsrfHeader() },
                    });
                    if (cancelled) break;
                    const data = res.data;
                    if (data?.active_chat && Array.isArray(data?.messages)) {
                        chatThreadCacheRef.current.set(chatId, {
                            activeChat: data.active_chat,
                            messages: data.messages,
                            participants: data.active_chat.participants ?? [],
                            projectMembers: data.project_members,
                        });
                    }
                } catch {
                    // Ignore background prefetch errors
                }
            }
        }, 350);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [allEventConversations]);

    const handleSelectEvent = async (projectId: number | string) => {
        const pid = Number(projectId);
        const selected = userProjects.find((p) => Number(p.id) === pid);
        if (selected) {
            setCurrentProject(selected);
        }
        setIsSwitchingChat(true);

        try {
            const group = await api.chat.getConversations(pid);
            setEventConversations(group);
            setAllEventConversations((prev) =>
                prev.map((entry) =>
                    Number(entry.project.id) === pid ? { ...entry, conversations: group } : entry
                )
            );

            const first = group.event_chat ?? group.committee_chats[0] ?? group.direct_chats[0] ?? null;
            if (first) {
                const firstId = Number(first.id);
                switchingProjectIdRef.current = firstId;
                activeChatIdRef.current = firstId;

                router.visit(`/messages?conversation=${first.id}`, {
                    only: [
                        'activeChat',
                        'activeConversation',
                        'messages',
                        'projectMembers',
                        'eventConversations',
                        'allEventConversations',
                        'currentProject',
                    ],
                    preserveState: true,
                    preserveScroll: true,
                    onSuccess: () => {
                        setShowMobileThread(true);
                    },
                    onFinish: () => {
                        if (switchingProjectIdRef.current === firstId) {
                            switchingProjectIdRef.current = null;
                            setIsSwitchingChat(false);
                        }
                    },
                });
            } else {
                activeChatIdRef.current = null;
                setActiveChat(null);
                setMessages([]);
                setParticipants([]);
                setIsSwitchingChat(false);
            }
        } catch (err) {
            console.error('Failed to load conversations for event:', err);
            setIsSwitchingChat(false);
        }
    };

    const handleSelectChatFromSidebar = async (chat: any) => {
        const targetId = Number(chat.id);
        if (Number(activeChat?.id) === targetId) {
            setShowMobileThread(true);
            return;
        }

        switchingProjectIdRef.current = targetId;
        activeChatIdRef.current = targetId;

        if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', `/messages?conversation=${targetId}`);
        }

        onResetComposerDrafts();
        onClearChatAccessError();

        const cachedThread = chatThreadCacheRef.current.get(targetId);

        if (cachedThread) {
            setActiveChat(cachedThread.activeChat);
            setMessages(cachedThread.messages);
            setParticipants(cachedThread.participants);
            if (cachedThread.projectMembers) {
                setProjectMembers(cachedThread.projectMembers);
            }
            setIsPinned(Boolean(cachedThread.activeChat.is_pinned));
            setIsMuted(Boolean(cachedThread.activeChat.is_muted));
            setShowMobileThread(true);
            setIsSwitchingChat(false);
        } else {
            setActiveChat({
                id: targetId,
                project_id: Number(chat.project_id ?? activeChat?.project_id ?? 0),
                title: chat.title || chat.name || 'Conversation',
                name: chat.name,
                avatar_url: chat.avatar_url ?? null,
                type: chat.type,
                is_pinned: Boolean(chat.is_pinned),
                is_muted: Boolean(chat.is_muted),
                participants: [],
            });
            setMessages([]);
            setParticipants([]);
            setIsPinned(Boolean(chat.is_pinned));
            setIsMuted(Boolean(chat.is_muted));
            setShowMobileThread(true);
            setIsSwitchingChat(true);
        }

        try {
            const res = await axios.get('/messages', {
                params: { conversation: targetId, slim: 1 },
                headers: { Accept: 'application/json', ...getCsrfHeader() },
            });
            const data = res.data;
            if (data?.active_chat && Array.isArray(data?.messages)) {
                const nextCache: CachedThread = {
                    activeChat: data.active_chat,
                    messages: data.messages,
                    participants: data.active_chat.participants ?? [],
                    projectMembers: data.project_members,
                };
                chatThreadCacheRef.current.set(targetId, nextCache);

                if (Number(activeChatIdRef.current) === targetId) {
                    setActiveChat(data.active_chat);
                    setMessages(data.messages);
                    setParticipants(data.active_chat.participants ?? []);
                    if (Array.isArray(data.project_members)) {
                        setProjectMembers(data.project_members);
                    }
                    setIsPinned(Boolean(data.active_chat.is_pinned));
                    setIsMuted(Boolean(data.active_chat.is_muted));
                }
            }
        } catch (err) {
            console.error('Failed to load conversation:', err);
        } finally {
            if (switchingProjectIdRef.current === targetId) {
                switchingProjectIdRef.current = null;
                setIsSwitchingChat(false);
            }
        }
    };

    const handleDirectUserSelect = async (user: EligibleDirectUser) => {
        if (!currentProject) return;
        try {
            const res = await api.chat.provisionDirectChat(currentProject.id, user.id);
            const newChat = res.chat;
            setIsDirectModalOpen(false);

            const group = await api.chat.getConversations(Number(currentProject.id));
            setEventConversations(group);
            setAllEventConversations((prev) =>
                prev.map((entry) =>
                    Number(entry.project.id) === Number(currentProject.id)
                        ? { ...entry, conversations: group }
                        : entry
                )
            );

            if (newChat?.id) {
                handleSelectChatFromSidebar({
                    id: newChat.id,
                    chat_id: newChat.id,
                    project_id: Number(currentProject.id),
                    title: user.name,
                    name: user.name,
                    type: 'project',
                    is_archived: false,
                    is_pinned: false,
                    is_muted: false,
                    member_count: 2,
                    unread_count: 0,
                    preview: 'Direct message created.',
                    updated_at: new Date().toISOString(),
                });
            }
        } catch (err: any) {
            console.error('Failed to start direct message:', err);
        }
    };

    return {
        activeChat,
        setActiveChat,
        messages,
        setMessages,
        participants,
        setParticipants,
        projectMembers,
        isPinned,
        setIsPinned,
        isMuted,
        setIsMuted,
        showMobileThread,
        setShowMobileThread,
        isSwitchingChat,
        activeChatIdRef,
        lastConfirmedReadMapRef,
        markMessageAsRead,
        handleSelectEvent,
        handleSelectChatFromSidebar,
        handleDirectUserSelect,
    };
}

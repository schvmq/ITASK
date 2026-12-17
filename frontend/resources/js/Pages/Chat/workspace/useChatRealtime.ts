import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useConnectionStatus, echo } from '@laravel/echo-react';
import { EventConversationsEntry } from '@/Components/Chat/ConversationSidebar';
import { EventConversationsGroup } from '@/lib/api';
import {
    ActiveChat,
    CHAT_FALLBACK_POLL_INTERVAL_MS,
    ChatItem,
    MessageItem,
    Participant,
} from './types';
import { getCsrfHeader } from './chatUtils';

interface UseChatRealtimeParams {
    activeChat: ActiveChat | null;
    activeChatIdRef: React.MutableRefObject<number | null>;
    currentUserId: number | null;
    messagesContainerRef: React.RefObject<HTMLDivElement | null>;
    setMessages: React.Dispatch<React.SetStateAction<MessageItem[]>>;
    setParticipants: React.Dispatch<React.SetStateAction<Participant[]>>;
    setChats: React.Dispatch<React.SetStateAction<ChatItem[]>>;
    setEventConversations: React.Dispatch<React.SetStateAction<EventConversationsGroup | null>>;
    setAllEventConversations: React.Dispatch<React.SetStateAction<EventConversationsEntry[]>>;
    setHasUnreadBelow: React.Dispatch<React.SetStateAction<boolean>>;
    setIsAccessRevoked: React.Dispatch<React.SetStateAction<boolean>>;
    setRevocationNotice: React.Dispatch<React.SetStateAction<string | null>>;
    scrollToBottom: (behavior?: ScrollBehavior) => void;
    markMessageAsRead: (messageId: number, targetChatId?: number) => void;
}

export function useChatRealtime({
    activeChat,
    activeChatIdRef,
    currentUserId,
    messagesContainerRef,
    setMessages,
    setParticipants,
    setChats,
    setEventConversations,
    setAllEventConversations,
    setHasUnreadBelow,
    setIsAccessRevoked,
    setRevocationNotice,
    scrollToBottom,
    markMessageAsRead,
}: UseChatRealtimeParams) {
    const connectionStatus = useConnectionStatus();
    const isWsConnected = connectionStatus === 'connected';

    const [typingUsers, setTypingUsers] = useState<
        Record<number, { name: string; timeout: ReturnType<typeof setTimeout> }>
    >({});

    const [onlineUserIds, setOnlineUserIds] = useState<Set<number>>(() => {
        const ids = new Set<number>();
        if (currentUserId) ids.add(Number(currentUserId));
        (activeChat?.participants || []).forEach((p) => {
            if (p.is_online) ids.add(Number(p.id));
        });
        return ids;
    });

    useEffect(() => {
        setOnlineUserIds((prev) => {
            const next = new Set<number>();
            if (currentUserId) next.add(Number(currentUserId));
            (activeChat?.participants || []).forEach((p) => {
                if (p.is_online || prev.has(Number(p.id))) {
                    next.add(Number(p.id));
                }
            });
            return next;
        });
    }, [activeChat?.id, activeChat?.participants, currentUserId]);

    useEffect(() => {
        setTypingUsers({});
    }, [activeChat?.id]);

    const sendTypingWhisper = useCallback(
        (isTyping: boolean) => {
            if (!activeChat) return;
            axios
                .post(
                    `/chat/${activeChat.id}/typing`,
                    { is_typing: isTyping },
                    { headers: getCsrfHeader() }
                )
                .catch(() => {});
        },
        [activeChat?.id]
    );

    const typingNames = useMemo(() => Object.values(typingUsers).map((u) => u.name), [typingUsers]);
    const typingLabel = useMemo(() => {
        if (typingNames.length === 0) return '';
        if (typingNames.length === 1) return `${typingNames[0]} is typing...`;
        if (typingNames.length === 2) return `${typingNames[0]} and ${typingNames[1]} are typing...`;
        return `${typingNames[0]} and ${typingNames.length - 1} others are typing...`;
    }, [typingNames]);

    // User-specific private channel subscription for multi-event updates & access revocation
    useEffect(() => {
        if (!currentUserId) return;
        const userCh = echo().private(`user.${currentUserId}`);

        userCh.listen('.MessageSent', (data: any) => {
            const incomingChatId = Number(data.chat_id ?? data.conversation_id);
            const isMine = (data.sender_id || data.sender?.id) === currentUserId;

            if (incomingChatId === activeChatIdRef.current) {
                setMessages((prev) => {
                    if (prev.some((m) => m.id === data.id)) return prev;
                    const newMsg: MessageItem = {
                        id: data.id,
                        chat_id: incomingChatId,
                        conversation_id: incomingChatId,
                        sender_id: data.sender_id ?? data.sender?.id ?? null,
                        type: data.type || (data.sender_id === null ? 'system' : 'text'),
                        body: data.body || '',
                        task_id: data.task_id,
                        task: data.task,
                        attachment_path: data.attachment_path,
                        attachment_name: data.attachment_name,
                        attachment_type: data.attachment_type,
                        attachment_size: data.attachment_size,
                        created_at: data.created_at,
                        sender: data.sender,
                        is_deleted: false,
                    };
                    return [...prev, newMsg];
                });

                if (isMine) {
                    setTimeout(() => scrollToBottom('smooth'), 50);
                } else if (messagesContainerRef.current) {
                    const { scrollTop, scrollHeight, clientHeight } = messagesContainerRef.current;
                    if (scrollHeight - scrollTop - clientHeight > 120) {
                        setHasUnreadBelow(true);
                    } else {
                        setTimeout(() => scrollToBottom('smooth'), 50);
                        markMessageAsRead(data.id);
                    }
                }

                const incomingSenderId = Number(data.sender_id || data.sender?.id);
                if (incomingSenderId) {
                    setTypingUsers((prev) => {
                        if (!prev[incomingSenderId]) return prev;
                        clearTimeout(prev[incomingSenderId].timeout);
                        const updated = { ...prev };
                        delete updated[incomingSenderId];
                        return updated;
                    });
                }
            }

            const applyMessageToGroup = (group: EventConversationsGroup): EventConversationsGroup => {
                const previewText =
                    data.body || (data.attachment_name ? `Shared file: ${data.attachment_name}` : 'New message');
                const updateChatList = (list: any[]) =>
                    list.map((c) =>
                        c.id === incomingChatId
                            ? {
                                  ...c,
                                  unread_count:
                                      incomingChatId === activeChatIdRef.current || isMine
                                          ? 0
                                          : (c.unread_count || 0) + 1,
                                  preview: previewText,
                                  preview_time: data.created_at,
                                  updated_at: data.created_at,
                              }
                            : c
                    );

                return {
                    ...group,
                    event_chat:
                        group.event_chat && group.event_chat.id === incomingChatId
                            ? {
                                  ...group.event_chat,
                                  unread_count:
                                      incomingChatId === activeChatIdRef.current || isMine
                                          ? 0
                                          : (group.event_chat.unread_count || 0) + 1,
                                  preview: previewText,
                                  preview_time: data.created_at,
                                  updated_at: data.created_at,
                              }
                            : group.event_chat,
                    committee_chats: updateChatList(group.committee_chats || []),
                    direct_chats: updateChatList(group.direct_chats || []),
                };
            };

            setEventConversations((prev) => (prev ? applyMessageToGroup(prev) : prev));
            setAllEventConversations((prev) =>
                prev.map((entry) => ({
                    ...entry,
                    conversations: applyMessageToGroup(entry.conversations),
                }))
            );
        });

        userCh.listen('.ConversationAccessRevoked', (data: any) => {
            const revokedChatId = Number(data.chat_id ?? data.conversation_id);
            if (!revokedChatId) return;

            if (activeChatIdRef.current === revokedChatId) {
                setIsAccessRevoked(true);
                setRevocationNotice(
                    data.reason === 'designation_revoked'
                        ? 'Your role or committee designation for this conversation has ended.'
                        : data.reason || 'Your access to this conversation was revoked.'
                );
                setMessages([]);
            }

            const revokeFromGroup = (group: EventConversationsGroup): EventConversationsGroup => ({
                ...group,
                event_chat: group.event_chat?.id === revokedChatId ? null : group.event_chat,
                committee_chats: (group.committee_chats || []).filter((c) => c.id !== revokedChatId),
                direct_chats: (group.direct_chats || []).filter((c) => c.id !== revokedChatId),
            });

            setEventConversations((prev) => (prev ? revokeFromGroup(prev) : prev));
            setAllEventConversations((prev) =>
                prev.map((entry) => ({
                    ...entry,
                    conversations: revokeFromGroup(entry.conversations),
                }))
            );
        });

        userCh.listen('.MessageDeleted', (data: any) => {
            const targetChatId = Number(data.chat_id ?? data.conversation_id);
            if (targetChatId === activeChatIdRef.current) {
                setMessages((prev) =>
                    prev.map((m) => (m.id === data.message_id ? { ...m, is_deleted: true, body: '' } : m))
                );
            }
        });

        userCh.listen('.MessageRestored', (data: any) => {
            const targetChatId = Number(data.chat_id ?? data.conversation_id);
            if (targetChatId === activeChatIdRef.current) {
                setMessages((prev) =>
                    prev.map((m) =>
                        m.id === data.id
                            ? { ...m, is_deleted: false, body: data.body, sender: data.sender || m.sender }
                            : m
                    )
                );
            }
        });

        userCh.listen('.UserTyping', (data: any) => {
            if (!data) return;
            const targetChatId = Number(data.chat_id ?? data.conversation_id);
            if (targetChatId !== activeChatIdRef.current) return;

            const senderId = Number(data.id ?? data.user_id);
            if (!senderId || senderId === currentUserId) return;

            const isTyping = data.is_typing !== false;
            const senderName = data.name || data.userName || 'Someone';

            setTypingUsers((prev) => {
                const next = { ...prev };
                if (next[senderId]?.timeout) clearTimeout(next[senderId].timeout);

                if (isTyping) {
                    const timeout = setTimeout(() => {
                        setTypingUsers((curr) => {
                            const updated = { ...curr };
                            delete updated[senderId];
                            return updated;
                        });
                    }, 3500);
                    next[senderId] = { name: senderName, timeout };
                } else {
                    delete next[senderId];
                }
                return next;
            });
        });

        userCh.listen('.MessagesRead', (data: any) => {
            const targetChatId = Number(data.chat_id ?? data.conversation_id);
            if (targetChatId === activeChatIdRef.current) {
                setParticipants((prev) =>
                    prev.map((p) => {
                        if (p.id === data.user_id) {
                            const currentLastRead = p.last_read_message_id ?? 0;
                            const newLastRead = data.last_read_message_id ?? currentLastRead;
                            return {
                                ...p,
                                last_read_message_id: Math.max(currentLastRead, newLastRead),
                                last_read_at: data.read_at,
                            };
                        }
                        return p;
                    })
                );
            }
        });

        return () => {
            try {
                userCh.stopListening('.MessageSent');
                userCh.stopListening('.ConversationAccessRevoked');
                userCh.stopListening('.MessageDeleted');
                userCh.stopListening('.MessageRestored');
                userCh.stopListening('.UserTyping');
                userCh.stopListening('.MessagesRead');
                echo().leave(`user.${currentUserId}`);
            } catch {}
        };
    }, [currentUserId]);

    // Resilient fallback polling if websocket disconnected or reconnecting
    useEffect(() => {
        if (!activeChat || isWsConnected) return;

        const activeChatId = activeChat.id;
        const targetProjectId = activeChat.project_id || activeChat.id;
        let isMounted = true;
        let timeoutId: ReturnType<typeof setTimeout> | null = null;
        let abortController: AbortController | null = null;
        let isPolling = false;

        const scheduleNextPoll = (delayMs: number = CHAT_FALLBACK_POLL_INTERVAL_MS) => {
            if (!isMounted || timeoutId !== null) return;
            timeoutId = setTimeout(pollOnce, delayMs);
        };

        const pollOnce = async () => {
            timeoutId = null;
            if (!isMounted || isPolling || activeChatIdRef.current !== Number(activeChatId)) return;
            if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;

            isPolling = true;
            abortController = new AbortController();

            try {
                const res = await axios.get(`/chat/${targetProjectId}`, {
                    params: { conversation: activeChatId },
                    signal: abortController.signal,
                    headers: { Accept: 'application/json', ...getCsrfHeader() },
                });

                if (!isMounted || activeChatIdRef.current !== Number(activeChatId)) return;

                const data = res.data;
                if (data?.active_chat?.id && Number(data.active_chat.id) !== Number(activeChatId)) return;
                if (data?.messages && Array.isArray(data.messages)) setMessages(data.messages);
                if (data?.active_chat?.participants) setParticipants(data.active_chat.participants);
                if (data?.chats) setChats(data.chats);
            } catch (e: any) {
                if (axios.isCancel(e) || e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED' || !isMounted) {
                    return;
                }
                console.debug('[Chat Fallback Poll] Poll request failed:', e?.message || e);
            } finally {
                isPolling = false;
                abortController = null;
                if (isMounted && activeChatIdRef.current === Number(activeChatId) && !isWsConnected) {
                    if (typeof document === 'undefined' || document.visibilityState === 'visible') {
                        scheduleNextPoll(CHAT_FALLBACK_POLL_INTERVAL_MS);
                    }
                }
            }
        };

        const handleVisibilityChange = () => {
            if (!isMounted || isWsConnected) return;
            if (document.visibilityState === 'visible') {
                if (!isPolling && timeoutId === null) scheduleNextPoll(500);
            } else if (timeoutId !== null) {
                clearTimeout(timeoutId);
                timeoutId = null;
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        scheduleNextPoll(1500);

        return () => {
            isMounted = false;
            if (timeoutId !== null) clearTimeout(timeoutId);
            if (abortController) abortController.abort();
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [activeChat?.id, activeChat?.project_id, isWsConnected]);

    return {
        onlineUserIds,
        typingLabel,
        sendTypingWhisper,
    };
}

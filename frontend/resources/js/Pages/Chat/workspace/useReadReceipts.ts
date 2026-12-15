import { useCallback, useEffect, useRef } from 'react';
import axios from 'axios';
import { EventConversationsEntry } from '@/Components/Chat/ConversationSidebar';
import { ActiveChat, ChatItem, MessageItem, Participant } from './types';
import { getCsrfHeader } from './chatUtils';

interface UseReadReceiptsParams {
    activeChat: ActiveChat | null;
    activeChatIdRef: React.MutableRefObject<number | null>;
    currentUserId: number | null;
    isSwitchingChat: boolean;
    messages: MessageItem[];
    setChats: React.Dispatch<React.SetStateAction<ChatItem[]>>;
    setAllEventConversations: React.Dispatch<React.SetStateAction<EventConversationsEntry[]>>;
    setParticipants: React.Dispatch<React.SetStateAction<Participant[]>>;
}

export function useReadReceipts({
    activeChat,
    activeChatIdRef,
    currentUserId,
    isSwitchingChat,
    messages,
    setChats,
    setAllEventConversations,
    setParticipants,
}: UseReadReceiptsParams) {
    const inFlightChatIdsRef = useRef<Set<number>>(new Set());
    const lastConfirmedReadMapRef = useRef<Map<number, number>>(new Map());
    const pendingReadMapRef = useRef<Map<number, number>>(new Map());

    const seedReadBaseline = useCallback(
        (chatId: number, chatParticipants?: Participant[]) => {
            if (!chatParticipants || currentUserId === null) return;
            const me = chatParticipants.find((p) => Number(p.id) === currentUserId);
            if (me?.last_read_message_id != null) {
                const prev = lastConfirmedReadMapRef.current.get(chatId) ?? 0;
                if (me.last_read_message_id > prev) {
                    lastConfirmedReadMapRef.current.set(chatId, me.last_read_message_id);
                }
            }
        },
        [currentUserId]
    );

    const markMessageAsRead = useCallback(
        (messageId: number, targetChatIdParam?: number) => {
            const targetChatId = targetChatIdParam ?? activeChat?.id;
            if (!targetChatId || document.visibilityState !== 'visible') return;

            const lastConfirmed = lastConfirmedReadMapRef.current.get(targetChatId);
            if (lastConfirmed !== undefined && lastConfirmed >= messageId) return;

            if (inFlightChatIdsRef.current.has(targetChatId)) {
                const currentPending = pendingReadMapRef.current.get(targetChatId) ?? 0;
                if (messageId > currentPending) {
                    pendingReadMapRef.current.set(targetChatId, messageId);
                }
                return;
            }

            inFlightChatIdsRef.current.add(targetChatId);

            axios
                .post(
                    `/chat/${targetChatId}/read`,
                    { last_read_message_id: messageId },
                    { headers: getCsrfHeader() }
                )
                .then((res) => {
                    const data = res.data;
                    if (data?.success) {
                        const savedId =
                            typeof data.last_read_message_id === 'number' ? data.last_read_message_id : messageId;
                        lastConfirmedReadMapRef.current.set(targetChatId, savedId);

                        setChats((prev) =>
                            prev.map((c) => (c.id === targetChatId ? { ...c, unread_count: 0 } : c))
                        );
                        setAllEventConversations((prev) =>
                            prev.map((entry) => ({
                                ...entry,
                                conversations: {
                                    ...entry.conversations,
                                    event_chat:
                                        entry.conversations.event_chat?.id === targetChatId
                                            ? { ...entry.conversations.event_chat, unread_count: 0 }
                                            : entry.conversations.event_chat,
                                    committee_chats: (entry.conversations.committee_chats || []).map((c) =>
                                        c.id === targetChatId ? { ...c, unread_count: 0 } : c
                                    ),
                                    direct_chats: (entry.conversations.direct_chats || []).map((c) =>
                                        c.id === targetChatId ? { ...c, unread_count: 0 } : c
                                    ),
                                },
                            }))
                        );

                        if (activeChatIdRef.current === targetChatId) {
                            setParticipants((prev) =>
                                prev.map((p) =>
                                    Number(p.id) === currentUserId
                                        ? { ...p, last_read_message_id: savedId, last_read_at: data.read_at }
                                        : p
                                )
                            );
                        }
                    }
                })
                .catch(() => {})
                .finally(() => {
                    inFlightChatIdsRef.current.delete(targetChatId);
                    const pendingId = pendingReadMapRef.current.get(targetChatId);
                    if (pendingId !== undefined) {
                        pendingReadMapRef.current.delete(targetChatId);
                        const confirmed = lastConfirmedReadMapRef.current.get(targetChatId) ?? 0;
                        if (pendingId > confirmed && activeChatIdRef.current === targetChatId) {
                            markMessageAsRead(pendingId, targetChatId);
                        }
                    }
                });
        },
        [activeChat?.id, activeChatIdRef, currentUserId, setChats, setAllEventConversations, setParticipants]
    );

    useEffect(() => {
        if (!activeChat || isSwitchingChat || messages.length === 0) return;
        const latestMsg = messages[messages.length - 1];
        if (latestMsg && !latestMsg.is_deleted) {
            markMessageAsRead(latestMsg.id);
        }
    }, [activeChat?.id, isSwitchingChat, messages, markMessageAsRead]);

    useEffect(() => {
        const handleFocusOrVisible = () => {
            if (!activeChat || isSwitchingChat || messages.length === 0) return;
            if (document.visibilityState === 'visible') {
                const latestMsg = messages[messages.length - 1];
                if (latestMsg && !latestMsg.is_deleted) {
                    markMessageAsRead(latestMsg.id);
                }
            }
        };

        window.addEventListener('focus', handleFocusOrVisible);
        document.addEventListener('visibilitychange', handleFocusOrVisible);
        return () => {
            window.removeEventListener('focus', handleFocusOrVisible);
            document.removeEventListener('visibilitychange', handleFocusOrVisible);
        };
    }, [activeChat?.id, isSwitchingChat, messages, markMessageAsRead]);

    return {
        lastConfirmedReadMapRef,
        seedReadBaseline,
        markMessageAsRead,
    };
}

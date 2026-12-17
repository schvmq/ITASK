import React, { useEffect, useRef } from 'react';
import { ArrowDown, Loader2, MessageSquare } from 'lucide-react';
import { ActiveChat, MessageGroup, MessageItem, Participant } from './types';
import { getInitials } from './chatUtils';
import { MessageBubble } from './MessageBubble';

interface MessageThreadProps {
    activeChat: ActiveChat;
    messages: MessageItem[];
    messageGroups: MessageGroup[];
    participants: Participant[];
    currentUserIdNum: number | null;
    authUserId?: number;
    isSwitchingChat: boolean;
    typingLabel: string;
    hasUnreadBelow: boolean;
    openMenuMessageId: number | null;
    messagesContainerRef: React.RefObject<HTMLDivElement | null>;
    messagesEndRef: React.RefObject<HTMLDivElement | null>;
    lastConfirmedReadMapRef: React.MutableRefObject<Map<number, number>>;
    onScroll: () => void;
    onScrollToBottom: (behavior?: ScrollBehavior) => void;
    onToggleMenu: (msgId: number | null) => void;
    onCreateTaskFromMessage: (body: string) => void;
    onRequestDeleteMessage: (msg: MessageItem) => void;
}

export function MessageThread({
    activeChat,
    messages,
    messageGroups,
    participants,
    currentUserIdNum,
    authUserId,
    isSwitchingChat,
    typingLabel,
    hasUnreadBelow,
    openMenuMessageId,
    messagesContainerRef,
    messagesEndRef,
    lastConfirmedReadMapRef,
    onScroll,
    onScrollToBottom,
    onToggleMenu,
    onCreateTaskFromMessage,
    onRequestDeleteMessage,
}: MessageThreadProps) {
    const scrolledInitialChatRef = useRef<number | null>(null);

    useEffect(() => {
        if (!activeChat?.id || isSwitchingChat) return;
        const chatId = Number(activeChat.id);
        if (messages.length === 0) return;
        if (scrolledInitialChatRef.current === chatId) return;

        scrolledInitialChatRef.current = chatId;

        const myParticipant = participants.find((p) => Number(p.id) === Number(authUserId ?? currentUserIdNum));
        const myLastReadId =
            myParticipant?.last_read_message_id ?? lastConfirmedReadMapRef.current.get(chatId) ?? null;

        const firstUnread = myLastReadId
            ? messages.find(
                  (m) =>
                      Number(m.id) > Number(myLastReadId) &&
                      Number(m.sender_id) !== Number(authUserId ?? currentUserIdNum)
              )
            : null;

        requestAnimationFrame(() => {
            const container = messagesContainerRef.current;
            if (!container) return;

            if (firstUnread) {
                const unreadEl = container.querySelector<HTMLElement>(
                    `[data-message-id="${firstUnread.id}"]`
                );
                if (unreadEl) {
                    unreadEl.scrollIntoView({ block: 'start', behavior: 'auto' });
                    return;
                }
            }

            container.scrollTo({
                top: container.scrollHeight,
                behavior: 'auto',
            });
            onScrollToBottom('auto');
        });
    }, [activeChat?.id, isSwitchingChat, messages.length, participants, authUserId, currentUserIdNum]);

    return (
        <>
            <div
                ref={messagesContainerRef}
                onScroll={onScroll}
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#F6F7F9]/75 dark:bg-[color:var(--bg)]/50 px-4 sm:px-6 py-4 space-y-3"
                style={{ paddingBottom: '20px' }}
            >
                {isSwitchingChat ? (
                    <div className="h-full flex flex-col items-center justify-center text-center space-y-3 p-6 text-[color:var(--muted)]">
                        <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-[color:var(--surface)] border border-[color:var(--border)] shadow-xs text-xs font-semibold text-[color:var(--text)]">
                            <Loader2 className="w-4 h-4 animate-spin text-[color:var(--primary)]" />
                            <span>Loading conversation...</span>
                        </div>
                    </div>
                ) : messages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center space-y-3 p-6 text-[color:var(--muted)]">
                        <div className="w-12 h-12 rounded-2xl bg-[color:var(--status-primary-bg)] text-[color:var(--primary)] flex items-center justify-center">
                            <MessageSquare className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                            <p className="text-sm font-bold text-[color:var(--text)]">No messages yet</p>
                            <p className="text-xs text-[color:var(--muted)]">
                                Say hello to your team and collaborate.
                            </p>
                        </div>
                    </div>
                ) : (
                    messageGroups.map((group) => (
                        <React.Fragment key={group.id}>
                            {group.dateDivider && (
                                <div className="flex items-center justify-center my-6">
                                    <span className="px-3.5 py-1 rounded-full text-[0.6875rem] font-bold bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)] shadow-xs select-none">
                                        {group.dateDivider}
                                    </span>
                                </div>
                            )}

                            {group.isSystem ? (
                                <div className="flex justify-center my-2 animate-modal-in">
                                    <div className="max-w-md px-3.5 py-1 rounded-full text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--muted)] text-center font-medium shadow-xs">
                                        {group.items[0]?.body?.includes('Project chat created')
                                            ? 'Group chat created. Everyone in this event can message here.'
                                            : group.items[0]?.body?.replace('joined the project', 'joined the event')}
                                    </div>
                                </div>
                            ) : (
                                (() => {
                                    const isGroupMine =
                                        group.senderId !== null && Number(group.senderId) === currentUserIdNum;
                                    return (
                                        <div
                                            className={`flex w-full gap-2.5 ${
                                                isGroupMine ? 'justify-end' : 'justify-start'
                                            }`}
                                        >
                                            {!isGroupMine && (
                                                <div className="w-8 h-8 rounded-xl bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] font-extrabold flex items-center justify-center text-xs shrink-0 select-none shadow-xs mt-1">
                                                    {getInitials(group.sender?.name ?? 'Member')}
                                                </div>
                                            )}

                                            <div
                                                className={`flex flex-col space-y-1 max-w-[70%] max-[640px]:max-w-[88%] ${
                                                    isGroupMine ? 'items-end' : 'items-start'
                                                }`}
                                            >
                                                {!isGroupMine && (
                                                    <span className="text-[0.6875rem] font-bold text-[color:var(--muted)] px-1">
                                                        {group.sender?.name ?? 'Teammate'}
                                                    </span>
                                                )}

                                                {group.items.map((msg, itemIdx) => (
                                                    <MessageBubble
                                                        key={msg.id}
                                                        msg={msg}
                                                        activeChat={activeChat}
                                                        participants={participants}
                                                        currentUserIdNum={currentUserIdNum}
                                                        isFirstInGroup={itemIdx === 0}
                                                        isLastInGroup={itemIdx === group.items.length - 1}
                                                        openMenuMessageId={openMenuMessageId}
                                                        onToggleMenu={onToggleMenu}
                                                        onCreateTaskFromMessage={onCreateTaskFromMessage}
                                                        onRequestDeleteMessage={onRequestDeleteMessage}
                                                    />
                                                ))}
                                            </div>
                                        </div>
                                    );
                                })()
                            )}
                        </React.Fragment>
                    ))
                )}

                {typingLabel && !isSwitchingChat && (
                    <div className="flex items-center gap-2 text-xs text-[color:var(--muted)] italic pt-1 animate-modal-in">
                        <div className="flex items-center gap-1.5 py-1 px-3 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] shadow-xs">
                            <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--primary)] msg-typing-dot-1" />
                            <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--primary)] msg-typing-dot-2" />
                            <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--primary)] msg-typing-dot-3" />
                            <span className="ml-1 text-[0.6875rem] font-medium text-[color:var(--text)]">
                                {typingLabel}
                            </span>
                        </div>
                    </div>
                )}

                <div ref={messagesEndRef} />
            </div>

            {hasUnreadBelow && (
                <button
                    type="button"
                    onClick={() => onScrollToBottom('smooth')}
                    className="msg-float-pill absolute bottom-24 right-8 z-20 px-3.5 py-1.5 rounded-full bg-[color:var(--primary)] text-white text-xs font-extrabold shadow-lg flex items-center gap-1.5 cursor-pointer hover:scale-105 transition-transform msg-interactive"
                >
                    <span>New messages</span>
                    <ArrowDown className="w-3.5 h-3.5" />
                </button>
            )}
        </>
    );
}

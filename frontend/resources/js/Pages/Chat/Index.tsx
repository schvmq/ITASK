import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { AppLayout } from '@/Layouts/AppLayout';
import {
    INBOX_BUBBLE_MORPH_STORAGE_KEY,
    INBOX_RETURN_URL_STORAGE_KEY,
} from '@/Components/FloatingInboxBubble';
import { SPRING_UI } from '@/animations';
import { ChatDetailsPanel } from '@/Components/Chat/ChatDetailsPanel';
import { ConversationSidebar, EventConversationsEntry } from '@/Components/Chat/ConversationSidebar';
import { EventConversationsGroup } from '@/lib/api';
import {
    CHAT_FALLBACK_POLL_INTERVAL_MS,
    ChatItem,
    ChatPageProps,
} from './workspace/types';
import {
    computeTotalUnreadCount,
    getCleanRole,
    getInitials,
    getMemberRoleBadge,
    groupMessages,
    renderMessageTextWithMentions,
} from './workspace/chatUtils';
import { useChatSelection } from './workspace/useChatSelection';
import { useChatRealtime } from './workspace/useChatRealtime';
import { useChatActions } from './workspace/useChatActions';
import { ChatHeader } from './workspace/ChatHeader';
import { MessageThread } from './workspace/MessageThread';
import { MessageComposer } from './workspace/MessageComposer';
import { ChatAccessRevokedState, ChatEmptySelectionState, ChatModals } from './workspace/ChatModals';
import './messaging.css';

export {
    CHAT_FALLBACK_POLL_INTERVAL_MS,
    getCleanRole,
    getMemberRoleBadge,
    renderMessageTextWithMentions,
};

export default function ChatIndex({
    chats: propChats,
    conversations: propConversations,
    activeChat: propActiveChat,
    activeConversation: propActiveConversation,
    messages: initialMessages = [],
    projectMembers: propProjectMembers = [],
    authUserId,
    totalUnreadCount: propTotalUnread = 0,
    currentProject: propCurrentProject,
    userProjects: propUserProjects,
    eventConversations: propEventConversations,
    allEventConversations: propAllEventConversations,
}: ChatPageProps) {
    const page = usePage<any>();
    const currentUserId = authUserId ?? page.props.auth?.user?.id;
    const currentUserIdNum = currentUserId !== undefined && currentUserId !== null ? Number(currentUserId) : null;
    const currentUserName = page.props.auth?.user?.name ?? 'Someone';
    const currentUserEmail = page.props.auth?.user?.email ?? '';

    const initialActiveChat = propActiveChat ?? propActiveConversation ?? null;
    const initialChats =
        propChats && propChats.length > 0
            ? propChats
            : propConversations && propConversations.length > 0
            ? propConversations
            : propChats ?? propConversations ?? [];

    const [currentProject, setCurrentProject] = useState(
        propCurrentProject ??
            (initialActiveChat ? { id: initialActiveChat.project_id, title: initialActiveChat.title } : null)
    );
    const [userProjects, setUserProjects] = useState<Array<{ id: number | string; title: string }>>(
        propUserProjects ?? (currentProject ? [currentProject] : [])
    );
    const [eventConversations, setEventConversations] = useState<EventConversationsGroup | null>(
        propEventConversations ?? null
    );
    const [allEventConversations, setAllEventConversations] = useState<EventConversationsEntry[]>(
        propAllEventConversations ?? []
    );
    const [, setChats] = useState<ChatItem[]>(initialChats);

    const [searchQuery, setSearchQuery] = useState('');
    const [filterTab, setFilterTab] = useState<'all' | 'unread' | 'pinned'>('all');
    const [isDirectModalOpen, setIsDirectModalOpen] = useState(false);
    const [isCreateTaskModalOpen, setIsCreateTaskModalOpen] = useState(false);
    const [taskPrefillText, setTaskPrefillText] = useState('');
    const [composerResetTrigger, setComposerResetTrigger] = useState(0);
    const [externalComposerError, setExternalComposerError] = useState<string | null>(null);
    const [showChatDetails, setShowChatDetails] = useState(() =>
        typeof window === 'undefined' ? true : window.innerWidth >= 1024
    );

    const [isAccessRevoked, setIsAccessRevoked] = useState(false);
    const [revocationNotice, setRevocationNotice] = useState<string | null>(null);
    const [hasUnreadBelow, setHasUnreadBelow] = useState(false);

    const [isChatSearchOpen, setIsChatSearchOpen] = useState(false);
    const [chatSearchTerm, setChatSearchTerm] = useState('');
    const [openSections, setOpenSections] = useState<Record<string, boolean>>({
        info: false, customize: false, members: true, files: false, tasks: false, privacy: false,
    });

    const triggerMenuButtonRef = useRef<HTMLButtonElement | null>(null);
    const chatAvatarInputRef = useRef<HTMLInputElement | null>(null);
    const messagesEndRef = useRef<HTMLDivElement | null>(null);
    const messagesContainerRef = useRef<HTMLDivElement | null>(null);
    const resetActionsRef = useRef<() => void>(() => {});

    const {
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
    } = useChatSelection({
        propActiveChat,
        propActiveConversation,
        initialMessages,
        propProjectMembers,
        currentUserId: currentUserIdNum,
        currentProject,
        userProjects,
        allEventConversations,
        setCurrentProject,
        setEventConversations,
        setAllEventConversations,
        setChats,
        setIsDirectModalOpen,
        onResetComposerDrafts: () => {
            resetActionsRef.current();
            setExternalComposerError(null);
            setComposerResetTrigger((prev) => prev + 1);
        },
        onClearChatAccessError: () => {
            setIsAccessRevoked(false);
            setRevocationNotice(null);
        },
        onSyncHistoryNotice: (chatId) => {
            try {
                localStorage.getItem(`itask_chat_history_seen_${chatId}`);
            } catch {}
        },
    });

    const {
        openMenuMessageId,
        setOpenMenuMessageId,
        setMessagePendingDelete,
        setUndoMessageId,
        handleUploadChatAvatar,
        handleTogglePin,
        detailsPanelGroupProps,
        modalActionProps,
    } = useChatActions({
        activeChat,
        setActiveChat,
        setMessages,
        setChats,
        setIsPinned,
        setIsMuted,
        setExternalComposerError,
    });

    resetActionsRef.current = () => {
        setUndoMessageId(null);
        setOpenMenuMessageId(null);
    };

    const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
        if (messagesContainerRef.current) {
            messagesContainerRef.current.scrollTo({
                top: messagesContainerRef.current.scrollHeight,
                behavior,
            });
        }
        setHasUnreadBelow(false);
    };

    const { onlineUserIds, typingLabel, sendTypingWhisper } = useChatRealtime({
        activeChat,
        activeChatIdRef,
        currentUserId: currentUserIdNum,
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
    });

    // Sync sidebar / project metadata when Inertia delivers updated props
    useEffect(() => {
        if (propChats !== undefined) setChats(propChats);
        else if (propConversations !== undefined) setChats(propConversations);
        if (propCurrentProject !== undefined) setCurrentProject(propCurrentProject);
        if (propUserProjects !== undefined) setUserProjects(propUserProjects);
        if (propEventConversations !== undefined) setEventConversations(propEventConversations);
        if (propAllEventConversations !== undefined) setAllEventConversations(propAllEventConversations);
    }, [propChats, propConversations, propCurrentProject, propUserProjects, propEventConversations, propAllEventConversations]);

    const handleScroll = () => {
        if (!messagesContainerRef.current) return;
        const { scrollTop, scrollHeight, clientHeight } = messagesContainerRef.current;
        if (scrollHeight - scrollTop - clientHeight <= 120) {
            setHasUnreadBelow(false);
        }
    };

    const totalUnreadCount = useMemo(
        () => computeTotalUnreadCount(allEventConversations, eventConversations, propTotalUnread),
        [allEventConversations, eventConversations, propTotalUnread]
    );

    const filteredMessages = useMemo(() => {
        if (!chatSearchTerm.trim()) return messages;
        const term = chatSearchTerm.toLowerCase();
        return messages.filter(
            (m) =>
                (m.body || '').toLowerCase().includes(term) ||
                (m.sender?.name || '').toLowerCase().includes(term) ||
                (m.attachment_name || '').toLowerCase().includes(term)
        );
    }, [messages, chatSearchTerm]);

    const messageGroups = useMemo(() => groupMessages(filteredMessages), [filteredMessages]);

    const prefersReducedMotion = useReducedMotion();
    const [isClosingInbox, setIsClosingInbox] = useState(false);
    const arrivedFromBubble = useMemo(() => {
        if (typeof window === 'undefined') return false;
        try {
            const raw = window.sessionStorage.getItem(INBOX_BUBBLE_MORPH_STORAGE_KEY);
            window.sessionStorage.removeItem(INBOX_BUBBLE_MORPH_STORAGE_KEY);
            if (!raw) return false;
            const ts = Number(raw);
            return Number.isFinite(ts) && Date.now() - ts < 4000;
        } catch {
            return false;
        }
    }, []);

    const handleCloseInbox = useCallback(() => {
        if (isClosingInbox) return;
        let returnUrl = '/dashboard';
        if (typeof window !== 'undefined') {
            try {
                const saved = window.sessionStorage.getItem(INBOX_RETURN_URL_STORAGE_KEY);
                if (saved && !saved.startsWith('/messages') && !saved.startsWith('/chat')) {
                    returnUrl = saved;
                }
            } catch {
                // Fallback to /dashboard
            }
        }
        if (prefersReducedMotion) {
            router.visit(returnUrl);
            return;
        }
        setIsClosingInbox(true);
        window.setTimeout(() => {
            router.visit(returnUrl);
        }, 180);
    }, [isClosingInbox, prefersReducedMotion]);

    return (
        <AppLayout hidePageHeadingBanner={true} pageKey="inbox">
            <Head title={activeChat ? `${activeChat.title} — Messages` : 'Messages'} />

            <input
                ref={chatAvatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleUploadChatAvatar}
                className="hidden"
            />

            <motion.div
                initial={
                    prefersReducedMotion
                        ? false
                        : arrivedFromBubble
                          ? { opacity: 0, scale: 0.9, y: 28, borderRadius: 32 }
                          : { opacity: 0, y: 10 }
                }
                animate={
                    isClosingInbox
                        ? { opacity: 0, scale: 0.92, y: 24, borderRadius: 28 }
                        : { opacity: 1, scale: 1, y: 0, borderRadius: 20 }
                }
                transition={
                    isClosingInbox
                        ? { duration: 0.18, ease: 'easeIn' }
                        : arrivedFromBubble
                          ? { ...SPRING_UI, opacity: { duration: 0.24, ease: 'easeOut' } }
                          : { duration: 0.2, ease: 'easeOut' }
                }
                style={{
                    transformOrigin:
                        arrivedFromBubble || isClosingInbox ? 'bottom right' : 'center top',
                }}
                className="relative flex flex-col overflow-hidden h-[calc(100vh-5.75rem)] min-h-[560px] bg-[color:var(--surface)] border border-[color:var(--border)] rounded-[20px] shadow-[var(--glass-shadow)]"
            >
                {/* Top-Level Inbox Window Bar — Prominent Top-Right Exit Button */}
                <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-2.5 border-b border-[color:var(--border)] bg-[color:var(--surface)]">
                    <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-[color:var(--accent)] shrink-0" aria-hidden="true" />
                        <span className="font-heading text-sm font-bold tracking-[-0.015em] text-[color:var(--text)]">
                            Inbox
                        </span>
                        {totalUnreadCount > 0 && (
                            <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-[color:var(--accent)] text-white font-mono text-[0.625rem] font-bold leading-none tabular-nums">
                                {totalUnreadCount > 99 ? '99+' : totalUnreadCount} unread
                            </span>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={handleCloseInbox}
                        aria-label="Exit Inbox"
                        title="Exit Inbox"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[color:var(--border-strong)] bg-[color:var(--soft-surface)] text-xs font-semibold text-[color:var(--text)] hover:bg-[#0F171E] hover:text-white hover:border-[#0F171E] dark:hover:bg-[#F3F4F6] dark:hover:text-[#0F171E] dark:hover:border-[#F3F4F6] transition-colors cursor-pointer shrink-0"
                    >
                        <span>Exit</span>
                        <X className="w-3.5 h-3.5 stroke-[2.4]" />
                    </button>
                </div>

                {/* 3-Pane Messaging Workspace */}
                <div className="flex-1 min-h-0 messaging-root messaging-shell">
                <ConversationSidebar
                    currentProject={currentProject}
                    userProjects={userProjects}
                    onSelectProject={handleSelectEvent}
                    eventConversations={eventConversations}
                    allEventConversations={allEventConversations}
                    activeChatId={activeChat?.id ?? null}
                    onSelectChat={handleSelectChatFromSidebar}
                    onOpenNewDirectModal={() => setIsDirectModalOpen(true)}
                    searchQuery={searchQuery}
                    setSearchQuery={setSearchQuery}
                    filterTab={filterTab}
                    setFilterTab={setFilterTab}
                    totalUnreadCount={totalUnreadCount}
                    showMobileThread={showMobileThread}
                    isLoading={false}
                />

                <div
                    className={`msg-pane-thread min-w-0 flex flex-col h-full bg-[color:var(--card)] relative overflow-hidden ${
                        showMobileThread ? 'flex' : 'hidden md:flex'
                    }`}
                    aria-label="Chat thread"
                >
                    {isAccessRevoked ? (
                        <ChatAccessRevokedState revocationNotice={revocationNotice} />
                    ) : activeChat ? (
                        <>
                            <ChatHeader
                                activeChat={activeChat}
                                participants={participants}
                                currentUserId={currentUserIdNum}
                                onlineUserIds={onlineUserIds}
                                allEventConversations={allEventConversations}
                                currentProject={currentProject}
                                typingLabel={typingLabel}
                                isPinned={isPinned}
                                showChatDetails={showChatDetails}
                                isChatSearchOpen={isChatSearchOpen}
                                chatSearchTerm={chatSearchTerm}
                                filteredMatchCount={filteredMessages.length}
                                onMobileBack={() => setShowMobileThread(false)}
                                onToggleChatDetails={() => setShowChatDetails((prev) => !prev)}
                                onTogglePin={handleTogglePin}
                                onChatSearchTermChange={setChatSearchTerm}
                                onCloseChatSearch={() => {
                                    setIsChatSearchOpen(false);
                                    setChatSearchTerm('');
                                }}
                            />

                            <MessageThread
                                activeChat={activeChat}
                                messages={messages}
                                messageGroups={messageGroups}
                                participants={participants}
                                currentUserIdNum={currentUserIdNum}
                                authUserId={authUserId}
                                isSwitchingChat={isSwitchingChat}
                                typingLabel={typingLabel}
                                hasUnreadBelow={hasUnreadBelow}
                                openMenuMessageId={openMenuMessageId}
                                messagesContainerRef={messagesContainerRef}
                                messagesEndRef={messagesEndRef}
                                lastConfirmedReadMapRef={lastConfirmedReadMapRef}
                                onScroll={handleScroll}
                                onScrollToBottom={scrollToBottom}
                                onToggleMenu={setOpenMenuMessageId}
                                onCreateTaskFromMessage={(body) => {
                                    setTaskPrefillText(body);
                                    setIsCreateTaskModalOpen(true);
                                }}
                                onRequestDeleteMessage={setMessagePendingDelete}
                            />

                            <MessageComposer
                                activeChat={activeChat}
                                currentUserId={currentUserIdNum}
                                currentUserName={currentUserName}
                                currentUserEmail={currentUserEmail}
                                projectMembers={projectMembers}
                                typingLabel={typingLabel}
                                resetTrigger={composerResetTrigger}
                                externalError={externalComposerError}
                                onClearExternalError={() => setExternalComposerError(null)}
                                onSendTypingWhisper={sendTypingWhisper}
                                onScrollToBottom={scrollToBottom}
                                onOpenCreateTask={(prefill) => {
                                    setTaskPrefillText(prefill);
                                    setIsCreateTaskModalOpen(true);
                                }}
                                setMessages={setMessages}
                                setChats={setChats}
                            />
                        </>
                    ) : (
                        <ChatEmptySelectionState />
                    )}
                </div>

                {activeChat && showChatDetails && (
                    <ChatDetailsPanel
                        activeChat={activeChat}
                        participants={participants}
                        onlineUserIds={onlineUserIds}
                        isSwitchingChat={isSwitchingChat}
                        isMuted={isMuted}
                        isChatSearchOpen={isChatSearchOpen}
                        openSections={openSections}
                        chatAvatarInputRef={chatAvatarInputRef}
                        onToggleChatSearch={() => setIsChatSearchOpen((prev) => !prev)}
                        onToggleSection={(section) =>
                            setOpenSections((prev) => ({ ...prev, [section]: !prev[section] }))
                        }
                        getInitials={getInitials}
                        getCleanRole={getCleanRole}
                        {...detailsPanelGroupProps}
                    />
                )}
                </div>
            </motion.div>

            <ChatModals
                activeChat={activeChat}
                participants={participants}
                currentUserId={currentUserIdNum}
                currentProject={currentProject}
                isCreateTaskModalOpen={isCreateTaskModalOpen}
                taskPrefillText={taskPrefillText}
                isDirectModalOpen={isDirectModalOpen}
                triggerMenuButtonRef={triggerMenuButtonRef}
                onCloseCreateTask={() => {
                    setIsCreateTaskModalOpen(false);
                    setTaskPrefillText('');
                }}
                onTaskCreated={() => {
                    setIsCreateTaskModalOpen(false);
                    setTaskPrefillText('');
                    setComposerResetTrigger((prev) => prev + 1);
                    router.reload({ only: ['messages', 'chats', 'activeChat', 'activeConversation'] });
                }}
                onCloseDirectModal={() => setIsDirectModalOpen(false)}
                onSelectDirectUser={handleDirectUserSelect}
                {...modalActionProps}
            />
        </AppLayout>
    );
}

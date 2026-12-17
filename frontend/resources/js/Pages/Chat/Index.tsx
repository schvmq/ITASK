import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { AppLayout } from '@/Layouts/AppLayout';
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

            <div className="messaging-root messaging-shell h-[calc(100vh-5.25rem)] min-h-[540px] bg-[color:var(--surface)] border border-[color:var(--border)] rounded-[12px]">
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

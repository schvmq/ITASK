import React from 'react';
import { Link } from '@inertiajs/react';
import { ArrowLeft, Lock, Pin, Search, X } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/Components/ui/avatar';
import { EventConversationsEntry } from '@/Components/Chat/ConversationSidebar';
import { ActiveChat, Participant } from './types';
import { getInitials } from './chatUtils';

interface ChatHeaderProps {
    activeChat: ActiveChat;
    participants: Participant[];
    currentUserId: number | null;
    onlineUserIds: Set<number>;
    allEventConversations: EventConversationsEntry[];
    currentProject: { id: number | string; title: string } | null;
    typingLabel: string;
    isPinned: boolean;
    showChatDetails: boolean;
    isChatSearchOpen: boolean;
    chatSearchTerm: string;
    filteredMatchCount: number;
    onMobileBack: () => void;
    onToggleChatDetails: () => void;
    onTogglePin: () => void;
    onChatSearchTermChange: (value: string) => void;
    onCloseChatSearch: () => void;
}

export function ChatHeader({
    activeChat,
    participants,
    currentUserId,
    onlineUserIds,
    allEventConversations,
    currentProject,
    typingLabel,
    isPinned,
    showChatDetails,
    isChatSearchOpen,
    chatSearchTerm,
    filteredMatchCount,
    onMobileBack,
    onToggleChatDetails,
    onTogglePin,
    onChatSearchTermChange,
    onCloseChatSearch,
}: ChatHeaderProps) {
    const directUser =
        activeChat.type === 'direct'
            ? activeChat.direct_user ?? participants.find((p) => p.id !== currentUserId)
            : null;
    const isDirectOnline = directUser ? onlineUserIds.has(Number(directUser.id)) : false;

    const activeEventTitle =
        activeChat.project?.title ||
        allEventConversations.find((entry) => Number(entry.project.id) === Number(activeChat.project_id))?.project
            .title ||
        (currentProject && Number(currentProject.id) === Number(activeChat.project_id)
            ? currentProject.title
            : '') ||
        '';

    const resolvedTitle =
        activeChat.type === 'event'
            ? activeEventTitle
                ? `${activeEventTitle} — Event Chat`
                : 'Event Chat'
            : activeChat.type === 'direct' && directUser?.name
            ? directUser.name
            : activeChat.title;

    return (
        <>
            <div className="h-14 px-4 border-b border-[color:var(--border)] flex items-center justify-between gap-3 shrink-0 bg-[color:var(--card)] z-10">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                    <button
                        type="button"
                        onClick={onMobileBack}
                        className="msg-mobile-back-btn md:hidden msg-touch-target p-1.5 rounded-xl hover:bg-[color:var(--soft-surface)] text-[color:var(--text)] cursor-pointer msg-interactive"
                        aria-label="Back to conversations"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>

                    {activeChat.type === 'event' || activeChat.type === 'committee' ? (
                        <div className="w-9 h-9 rounded-full shrink-0 overflow-hidden border border-[color:var(--border)] bg-[color:var(--soft-surface)] flex items-center justify-center">
                            {activeChat.avatar_url ? (
                                <img
                                    src={activeChat.avatar_url}
                                    alt={activeChat.title}
                                    className="w-full h-full object-cover"
                                />
                            ) : (
                                <span className="text-xs font-bold text-[color:var(--text)] select-none">
                                    {getInitials(activeChat.title)}
                                </span>
                            )}
                        </div>
                    ) : activeChat.type === 'direct' ? (
                        <div className="relative w-9 h-9 shrink-0">
                            {directUser?.avatar_url ? (
                                <img
                                    src={directUser.avatar_url}
                                    alt={directUser.name}
                                    className="w-9 h-9 rounded-full object-cover border border-[color:var(--border)]"
                                />
                            ) : (
                                <Avatar className="w-9 h-9 rounded-full">
                                    <AvatarFallback className="rounded-full bg-[color:var(--soft-surface)] text-[color:var(--text)] font-semibold text-xs border border-[color:var(--border)]">
                                        {getInitials(directUser?.name || activeChat.title)}
                                    </AvatarFallback>
                                </Avatar>
                            )}
                            {isDirectOnline && (
                                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#126B46] ring-2 ring-[color:var(--card)]" />
                            )}
                        </div>
                    ) : (
                        <div className="w-9 h-9 rounded-full bg-[color:var(--soft-surface)] text-[color:var(--text)] font-semibold flex items-center justify-center text-xs shrink-0 border border-[color:var(--border)]">
                            {getInitials(activeChat.title)}
                        </div>
                    )}

                    <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                            <h2
                                className="text-sm font-semibold text-[color:var(--text)] truncate"
                                style={{ fontFamily: 'Archivo, sans-serif' }}
                            >
                                {resolvedTitle}
                            </h2>
                            {activeChat.is_archived && (
                                <span className="px-2 py-0.5 rounded-full text-[0.6875rem] font-medium bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)] flex items-center gap-1 shrink-0">
                                    <Lock className="w-2.5 h-2.5" />
                                    Archived
                                </span>
                            )}
                        </div>

                        {activeChat.type === 'direct' ? (
                            <div className="flex items-center gap-2 text-xs text-[color:var(--muted)]">
                                <span
                                    className={
                                        isDirectOnline
                                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                            : 'text-[color:var(--muted)]'
                                    }
                                >
                                    {isDirectOnline ? 'Active now' : 'Offline'}
                                </span>
                                {directUser?.role && <span>· {directUser.role}</span>}
                                {typingLabel && (
                                    <span className="text-[0.6875rem] font-bold text-[color:var(--primary)] italic flex items-center gap-1.5 animate-modal-in">
                                        <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--primary)] animate-pulse shrink-0" />
                                        <span className="truncate max-w-[200px]">{typingLabel}</span>
                                    </span>
                                )}
                            </div>
                        ) : typingLabel ? (
                            <div className="flex items-center gap-1.5 text-[0.6875rem] font-bold text-[color:var(--primary)] italic animate-modal-in mt-0.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--primary)] animate-pulse shrink-0" />
                                <span className="truncate max-w-[240px]">{typingLabel}</span>
                            </div>
                        ) : null}
                    </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <Link
                        href={`/projects/${activeChat.project_id}`}
                        className="hidden sm:inline-flex items-center px-3 min-h-[34px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--surface)] hover:bg-[color:var(--soft-surface)] text-[0.78125rem] font-medium text-[color:var(--text)] transition-colors"
                        aria-label="Open event page"
                    >
                        Open event
                    </Link>

                    <button
                        type="button"
                        onClick={onToggleChatDetails}
                        aria-label={showChatDetails ? 'Hide chat info' : 'Chat info'}
                        aria-pressed={showChatDetails}
                        className={`inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-[8px] border text-[0.78125rem] font-medium transition-colors cursor-pointer ${
                            showChatDetails
                                ? 'bg-[color:var(--status-primary-bg)] border-[color:var(--accent)] text-[color:var(--accent)]'
                                : 'border-[color:var(--border)] bg-[color:var(--surface)] text-[color:var(--text)] hover:bg-[color:var(--soft-surface)]'
                        }`}
                    >
                        <span>{showChatDetails ? 'Hide info' : 'Chat info'}</span>
                    </button>

                    <button
                        type="button"
                        onClick={onTogglePin}
                        aria-label={isPinned ? 'Unpin chat' : 'Pin chat'}
                        className={`hidden md:inline-flex items-center justify-center min-h-[34px] min-w-[34px] rounded-[8px] transition-colors cursor-pointer ${
                            isPinned
                                ? 'bg-[color:var(--status-primary-bg)] text-[color:var(--accent)]'
                                : 'text-[color:var(--muted)] hover:bg-[color:var(--soft-surface)] hover:text-[color:var(--text)]'
                        }`}
                        title={isPinned ? 'Unpin chat' : 'Pin chat'}
                    >
                        <Pin className="w-3.5 h-3.5" />
                    </button>
                </div>
            </div>

            {isChatSearchOpen && (
                <div className="px-4 py-2 bg-[color:var(--soft-surface)]/80 border-b border-[color:var(--border)] flex items-center justify-between gap-3 shrink-0 animate-modal-in">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                        <Search className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                        <input
                            type="text"
                            value={chatSearchTerm}
                            onChange={(e) => onChatSearchTermChange(e.target.value)}
                            placeholder="Search in conversation..."
                            className="w-full text-xs bg-transparent text-[color:var(--text)] outline-none placeholder:text-[color:var(--muted)]"
                            autoFocus
                        />
                        {chatSearchTerm && (
                            <button
                                type="button"
                                onClick={() => onChatSearchTermChange('')}
                                className="p-1 rounded-md text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        {chatSearchTerm && (
                            <span className="text-[0.6875rem] text-[color:var(--muted)] font-medium tabular-nums">
                                {filteredMatchCount} {filteredMatchCount === 1 ? 'match' : 'matches'}
                            </span>
                        )}
                        <button
                            type="button"
                            onClick={onCloseChatSearch}
                            className="text-[0.6875rem] font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                        >
                            Done
                        </button>
                    </div>
                </div>
            )}

            {activeChat.is_archived && (
                <div className="bg-[color:var(--status-neutral-bg)] border-b border-[color:var(--status-neutral-border)] px-4 py-2 text-xs font-bold text-[color:var(--status-neutral-text)] flex items-center justify-center gap-2">
                    <Lock className="w-3.5 h-3.5" />
                    <span>This event is archived. Messages are read-only.</span>
                </div>
            )}
        </>
    );
}

import React, { useState, useMemo } from 'react';
import {
    Search,
    X,
    ChevronDown,
    ChevronRight,
    Shield,
    Users,
    MessageSquare,
    Plus,
    Pin,
    VolumeX,
    FolderOpen,
} from 'lucide-react';
import { Avatar, AvatarFallback } from '@/Components/ui/avatar';
import { formatConversationTime } from '@/Components/Chat/formatters';
import { ChatItem, EventConversationsGroup } from '@/lib/api';

export interface EventConversationsEntry {
    project: { id: number | string; title: string };
    conversations: EventConversationsGroup;
}

interface ConversationSidebarProps {
    currentProject: { id: number | string; title: string } | null;
    userProjects: Array<{ id: number | string; title: string }>;
    onSelectProject: (projectId: number | string) => void;
    eventConversations: EventConversationsGroup | null;
    allEventConversations?: EventConversationsEntry[];
    activeChatId: number | null;
    onSelectChat: (chat: ChatItem) => void;
    onOpenNewDirectModal: () => void;
    searchQuery: string;
    setSearchQuery: (query: string) => void;
    filterTab: 'all' | 'unread' | 'pinned';
    setFilterTab: (tab: 'all' | 'unread' | 'pinned') => void;
    totalUnreadCount: number;
    showMobileThread: boolean;
    isLoading?: boolean;
}

const EVENT_DOT_COLORS = [
    'bg-[#3B82F6]',
    'bg-[#10B981]',
    'bg-[#EC4899]',
    'bg-[#D97706]',
    'bg-[#8B5CF6]',
];

function getEventDot(projectId: number | string): string {
    const str = String(projectId);
    let hash = 0;
    for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) | 0;
    return EVENT_DOT_COLORS[Math.abs(hash) % EVENT_DOT_COLORS.length];
}

export function ConversationSidebar({
    currentProject,
    eventConversations,
    allEventConversations,
    activeChatId,
    onSelectChat,
    onOpenNewDirectModal,
    searchQuery,
    setSearchQuery,
    filterTab,
    setFilterTab,
    totalUnreadCount,
    showMobileThread,
    isLoading = false,
}: ConversationSidebarProps) {
    const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({});
    const [isDirectsExpanded, setIsDirectsExpanded] = useState(true);

    const toggleProjectExpanded = (projectId: number | string, currentlyExpanded: boolean) => {
        const key = String(projectId);
        setExpandedOverrides((prev) => ({ ...prev, [key]: !currentlyExpanded }));
    };

    const getInitials = (name?: string | null) => {
        if (!name) return 'IT';
        return name
            .split(' ')
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0].toUpperCase())
            .join('');
    };

    const matchesFilter = (chat: ChatItem, projectTitle?: string) => {
        if (filterTab === 'unread' && chat.unread_count <= 0) return false;
        if (filterTab === 'pinned' && !chat.is_pinned) return false;

        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        const titleMatch = (chat.name || chat.title || '').toLowerCase().includes(q);
        const eventMatch = Boolean(projectTitle && projectTitle.toLowerCase().includes(q));
        const previewMatch = Boolean(chat.preview && chat.preview.toLowerCase().includes(q));
        return titleMatch || eventMatch || previewMatch;
    };

    const eventGroups = useMemo(() => {
        const source: EventConversationsEntry[] =
            allEventConversations && allEventConversations.length > 0
                ? allEventConversations
                : currentProject && eventConversations
                ? [{ project: currentProject, conversations: eventConversations }]
                : [];

        return source
            .map((entry) => {
                const projectTitle = entry.project?.title || 'Event';
                const ec = entry.conversations?.event_chat;
                const filteredEventChat = ec && matchesFilter(ec, projectTitle) ? ec : null;
                const filteredCommitteeChats = (entry.conversations?.committee_chats || []).filter((c) =>
                    matchesFilter(c, projectTitle)
                );
                const groupUnread =
                    (filteredEventChat?.unread_count || 0) +
                    filteredCommitteeChats.reduce((sum, c) => sum + (c.unread_count || 0), 0);
                const containsActive =
                    (filteredEventChat && filteredEventChat.id === activeChatId) ||
                    filteredCommitteeChats.some((c) => c.id === activeChatId);

                return {
                    project: entry.project,
                    eventChat: filteredEventChat,
                    committeeChats: filteredCommitteeChats,
                    groupUnread,
                    containsActive,
                };
            })
            .filter((g) => Boolean(g.eventChat || g.committeeChats.length > 0));
    }, [allEventConversations, currentProject, eventConversations, filterTab, searchQuery, activeChatId]);

    const directChats = useMemo(() => {
        if (allEventConversations && allEventConversations.length > 0) {
            const seen = new Set<number>();
            const list: ChatItem[] = [];
            allEventConversations.forEach((entry) => {
                (entry.conversations?.direct_chats || []).forEach((dc) => {
                    if (!seen.has(dc.id) && matchesFilter(dc)) {
                        seen.add(dc.id);
                        list.push(dc);
                    }
                });
            });
            return list;
        }
        return (eventConversations?.direct_chats || []).filter((dc) => matchesFilter(dc));
    }, [allEventConversations, eventConversations?.direct_chats, filterTab, searchQuery]);

    const hasAnyConversations = eventGroups.length > 0 || directChats.length > 0;

    return (
        <div
            className={`msg-pane-conversations shrink-0 border-r border-[color:var(--border)] flex flex-col h-full bg-[color:var(--card)] overflow-hidden transition-colors duration-150 ${
                showMobileThread ? 'hidden md:flex' : 'flex'
            }`}
            style={{ width: '320px' }}
            aria-label="Event conversation navigation"
        >
            {/* 1. Header: Search & Filter Segmented Controls */}
            <div className="p-3.5 border-b border-[color:var(--border)] space-y-2.5 shrink-0">
                <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[color:var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search event or chat"
                        className="w-full min-h-[38px] pl-8 pr-7 py-1.5 rounded-[8px] text-[13px] bg-[color:var(--surface)] border border-[color:var(--border)] focus:border-[color:var(--accent)] text-[color:var(--text)] outline-none placeholder:text-[color:var(--muted)] transition-colors"
                        aria-label="Search conversations"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                            aria-label="Clear search"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>

                <div className="inline-flex w-full p-0.5 rounded-[8px] bg-[color:var(--soft-surface)] border border-[color:var(--border)]">
                    {(
                        [
                            { key: 'all', label: 'All' },
                            {
                                key: 'unread',
                                label: `Unread${totalUnreadCount > 0 ? ` (${totalUnreadCount})` : ''}`,
                            },
                            { key: 'pinned', label: 'Pinned' },
                        ] as const
                    ).map((tab) => {
                        const isActive = filterTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setFilterTab(tab.key)}
                                className={`flex-1 px-2 min-h-[32px] rounded-[6px] text-[12px] font-medium transition-colors cursor-pointer select-none truncate ${
                                    isActive
                                        ? 'bg-[color:var(--surface)] text-[color:var(--text)] font-semibold border border-[color:var(--border)]'
                                        : 'text-[color:var(--muted)] hover:text-[color:var(--text)] border border-transparent'
                                }`}
                            >
                                {tab.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* 2. Organized Event Groups & Direct Messages */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2.5 space-y-3">
                {isLoading ? (
                    <div className="py-12 text-center text-xs text-[color:var(--muted)] space-y-2">
                        <div className="w-5 h-5 mx-auto border-2 border-[color:var(--accent)] border-t-transparent rounded-full animate-spin" />
                        <p>Loading conversations</p>
                    </div>
                ) : !currentProject && eventGroups.length === 0 ? (
                    <div className="py-12 text-center space-y-2 text-[color:var(--muted)] p-4">
                        <FolderOpen className="w-7 h-7 mx-auto opacity-50 text-[color:var(--accent)]" />
                        <p className="text-[13px] font-semibold text-[color:var(--text)]">No active event</p>
                        <p className="text-[12px] leading-relaxed">
                            Create or join an event to access committee channels.
                        </p>
                    </div>
                ) : !hasAnyConversations ? (
                    <div className="py-10 text-center space-y-2 text-[color:var(--muted)] p-4">
                        <MessageSquare className="w-7 h-7 mx-auto opacity-50 text-[color:var(--accent)]" />
                        <p className="text-[13px] font-semibold text-[color:var(--text)]">
                            {searchQuery ? 'No matching chats' : 'No accessible chats'}
                        </p>
                        <p className="text-[12px] leading-relaxed">
                            {searchQuery
                                ? 'Try searching with a different event or member name.'
                                : 'Conversations matching this filter will appear here.'}
                        </p>
                    </div>
                ) : (
                    <>
                        {eventGroups.map(
                            ({ project: groupProject, eventChat: groupEventChat, committeeChats: groupCommitteeChats, groupUnread, containsActive }, idx) => {
                                const key = String(groupProject.id);
                                const defaultExpanded =
                                    Boolean(searchQuery.trim()) ||
                                    filterTab !== 'all' ||
                                    containsActive ||
                                    idx === 0 ||
                                    groupUnread > 0;
                                const isExpanded =
                                    expandedOverrides[key] !== undefined ? expandedOverrides[key] : defaultExpanded;
                                const dotColor = getEventDot(groupProject.id);

                                return (
                                    <div
                                        key={groupProject.id}
                                        className="rounded-[10px] border border-[color:var(--border)] bg-[color:var(--surface)] overflow-hidden"
                                    >
                                        {/* Clear Event Header Bar */}
                                        <button
                                            type="button"
                                            onClick={() => toggleProjectExpanded(groupProject.id, isExpanded)}
                                            aria-expanded={isExpanded}
                                            className="w-full px-3 min-h-[40px] flex items-center justify-between gap-2 bg-[color:var(--soft-surface)]/55 hover:bg-[color:var(--soft-surface)] transition-colors text-left cursor-pointer"
                                        >
                                            <span className="flex items-center gap-2 min-w-0">
                                                <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} aria-hidden="true" />
                                                <span className="text-[12.5px] font-semibold text-[color:var(--text)] truncate">
                                                    {groupProject.title}
                                                </span>
                                            </span>
                                            <span className="flex items-center gap-1.5 shrink-0">
                                                {groupUnread > 0 && (
                                                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[color:var(--accent)] text-white tabular-nums">
                                                        {groupUnread}
                                                    </span>
                                                )}
                                                {isExpanded ? (
                                                    <ChevronDown className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                ) : (
                                                    <ChevronRight className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                )}
                                            </span>
                                        </button>

                                        {isExpanded && (
                                            <div className="p-1.5 space-y-1 border-t border-[color:var(--border)]">
                                                {groupEventChat && (
                                                    <button
                                                        type="button"
                                                        onClick={() => onSelectChat(groupEventChat)}
                                                        className={`w-full px-2.5 py-2 min-h-[44px] rounded-[8px] flex items-center gap-2.5 transition-colors text-left cursor-pointer border ${
                                                            activeChatId === groupEventChat.id
                                                                ? 'bg-[color:var(--status-primary-bg)] border-[color:var(--accent)]/35'
                                                                : 'border-transparent hover:bg-[color:var(--soft-surface)]'
                                                        }`}
                                                    >
                                                        <div
                                                            className={`w-7 h-7 rounded-[7px] flex items-center justify-center shrink-0 ${
                                                                activeChatId === groupEventChat.id
                                                                    ? 'bg-[color:var(--accent)] text-white'
                                                                    : 'bg-[color:var(--soft-surface)] text-[color:var(--accent)] border border-[color:var(--border)]'
                                                            }`}
                                                        >
                                                            <Shield className="w-3.5 h-3.5 stroke-[2]" />
                                                        </div>

                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-center justify-between gap-1.5">
                                                                <span className="text-[12.5px] font-semibold text-[color:var(--text)] truncate">
                                                                    Event Chat
                                                                </span>
                                                                <span className="flex items-center gap-1 shrink-0">
                                                                    {groupEventChat.is_pinned && (
                                                                        <Pin className="w-3 h-3 text-[color:var(--accent)] fill-current" />
                                                                    )}
                                                                    {groupEventChat.is_muted && (
                                                                        <VolumeX className="w-3 h-3 text-[color:var(--muted)]" />
                                                                    )}
                                                                    {groupEventChat.preview_time && (
                                                                        <span className="font-mono text-[10px] text-[color:var(--muted)] tabular-nums">
                                                                            {formatConversationTime(groupEventChat.preview_time)}
                                                                        </span>
                                                                    )}
                                                                </span>
                                                            </div>
                                                            <div className="flex items-center justify-between gap-2 mt-0.5">
                                                                <p
                                                                    className={`text-[11.5px] truncate ${
                                                                        groupEventChat.unread_count > 0
                                                                            ? 'font-semibold text-[color:var(--text)]'
                                                                            : 'text-[color:var(--muted)]'
                                                                    }`}
                                                                >
                                                                    {groupEventChat.preview || 'Leadership channel'}
                                                                </p>
                                                                {groupEventChat.unread_count > 0 && (
                                                                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-semibold bg-[color:var(--accent)] text-white shrink-0 tabular-nums">
                                                                        {groupEventChat.unread_count}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </button>
                                                )}

                                                {groupCommitteeChats.map((chat) => {
                                                    const isSelected = activeChatId === chat.id;
                                                    const hasUnread = chat.unread_count > 0;
                                                    const displayLabel = chat.sidebar_name || chat.name;
                                                    return (
                                                        <button
                                                            key={chat.id}
                                                            type="button"
                                                            onClick={() => onSelectChat(chat)}
                                                            className={`w-full px-2.5 py-2 min-h-[44px] rounded-[8px] flex items-center gap-2.5 transition-colors text-left cursor-pointer border ${
                                                                isSelected
                                                                    ? 'bg-[color:var(--status-primary-bg)] border-[color:var(--accent)]/35'
                                                                    : 'border-transparent hover:bg-[color:var(--soft-surface)]'
                                                            }`}
                                                        >
                                                            <div
                                                                className={`w-7 h-7 rounded-[7px] flex items-center justify-center shrink-0 ${
                                                                    isSelected
                                                                        ? 'bg-[color:var(--accent)] text-white'
                                                                        : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)]'
                                                                }`}
                                                            >
                                                                <Users className="w-3.5 h-3.5 stroke-[2]" />
                                                            </div>

                                                            <div className="min-w-0 flex-1">
                                                                <div className="flex items-center justify-between gap-1.5">
                                                                    <span
                                                                        className={`text-[12.5px] truncate ${
                                                                            hasUnread || isSelected
                                                                                ? 'font-semibold text-[color:var(--text)]'
                                                                                : 'font-medium text-[color:var(--text)]'
                                                                        }`}
                                                                    >
                                                                        {displayLabel}
                                                                    </span>
                                                                    <span className="flex items-center gap-1 shrink-0">
                                                                        {chat.is_pinned && (
                                                                            <Pin className="w-3 h-3 text-[color:var(--accent)] fill-current" />
                                                                        )}
                                                                        {chat.is_muted && (
                                                                            <VolumeX className="w-3 h-3 text-[color:var(--muted)]" />
                                                                        )}
                                                                        {chat.preview_time && (
                                                                            <span className="font-mono text-[10px] text-[color:var(--muted)] tabular-nums">
                                                                                {formatConversationTime(chat.preview_time)}
                                                                            </span>
                                                                        )}
                                                                    </span>
                                                                </div>
                                                                <div className="flex items-center justify-between gap-2 mt-0.5">
                                                                    <p
                                                                        className={`text-[11.5px] truncate ${
                                                                            hasUnread
                                                                                ? 'font-semibold text-[color:var(--text)]'
                                                                                : 'text-[color:var(--muted)]'
                                                                        }`}
                                                                    >
                                                                        {chat.preview || 'Committee channel'}
                                                                    </p>
                                                                    {hasUnread && (
                                                                        <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-semibold bg-[color:var(--accent)] text-white shrink-0 tabular-nums">
                                                                            {chat.unread_count}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                );
                            }
                        )}

                        {/* Direct Messages Section */}
                        <div className="pt-2 border-t border-[color:var(--border)] space-y-1.5">
                            <div className="px-1.5 flex items-center justify-between">
                                <button
                                    type="button"
                                    onClick={() => setIsDirectsExpanded((prev) => !prev)}
                                    className="flex items-center gap-1.5 text-[12px] font-semibold text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors cursor-pointer min-h-[32px]"
                                >
                                    <MessageSquare className="w-3.5 h-3.5 text-[#126B46]" />
                                    <span>Direct messages</span>
                                    <span className="font-mono text-[11px] tabular-nums">({directChats.length})</span>
                                    {isDirectsExpanded ? (
                                        <ChevronDown className="w-3.5 h-3.5" />
                                    ) : (
                                        <ChevronRight className="w-3.5 h-3.5" />
                                    )}
                                </button>

                                <button
                                    type="button"
                                    onClick={onOpenNewDirectModal}
                                    className="inline-flex items-center gap-1 px-2.5 min-h-[30px] rounded-[6px] text-[11.5px] font-semibold text-[color:var(--accent)] bg-[color:var(--status-primary-bg)] hover:bg-[color:var(--accent)] hover:text-white transition-colors cursor-pointer"
                                    title="Start a direct message"
                                >
                                    <Plus className="w-3 h-3" />
                                    <span>New</span>
                                </button>
                            </div>

                            {isDirectsExpanded && (
                                <div className="space-y-1">
                                    {directChats.length === 0 ? (
                                        <div className="p-3 text-center space-y-1 text-[color:var(--muted)] bg-[color:var(--soft-surface)]/50 rounded-[8px]">
                                            <p className="text-[11.5px]">No direct messages yet</p>
                                            <button
                                                type="button"
                                                onClick={onOpenNewDirectModal}
                                                className="text-[11.5px] font-semibold text-[color:var(--accent)] hover:underline cursor-pointer"
                                            >
                                                Start a conversation
                                            </button>
                                        </div>
                                    ) : (
                                        directChats.map((chat) => {
                                            const isSelected = activeChatId === chat.id;
                                            const hasUnread = chat.unread_count > 0;
                                            return (
                                                <button
                                                    key={chat.id}
                                                    type="button"
                                                    onClick={() => onSelectChat(chat)}
                                                    className={`w-full px-2.5 py-2 min-h-[44px] rounded-[8px] flex items-center gap-2.5 transition-colors text-left cursor-pointer border ${
                                                        isSelected
                                                            ? 'bg-[color:var(--status-primary-bg)] border-[color:var(--accent)]/35'
                                                            : 'border-transparent hover:bg-[color:var(--soft-surface)]'
                                                    }`}
                                                >
                                                    <Avatar className="w-7 h-7 shrink-0 border border-[color:var(--border)]">
                                                        <AvatarFallback className="bg-[color:var(--status-success-bg)] text-[color:var(--status-success-text)] font-bold text-[10px]">
                                                            {getInitials(chat.name)}
                                                        </AvatarFallback>
                                                    </Avatar>

                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center justify-between gap-1.5">
                                                            <span className="text-[12.5px] font-semibold text-[color:var(--text)] truncate">
                                                                {chat.name}
                                                            </span>
                                                            {chat.preview_time && (
                                                                <span className="font-mono text-[10px] text-[color:var(--muted)] tabular-nums shrink-0">
                                                                    {formatConversationTime(chat.preview_time)}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center justify-between gap-2 mt-0.5">
                                                            <p
                                                                className={`text-[11.5px] truncate ${
                                                                    hasUnread
                                                                        ? 'font-semibold text-[color:var(--text)]'
                                                                        : 'text-[color:var(--muted)]'
                                                                }`}
                                                            >
                                                                {chat.preview || 'No messages yet'}
                                                            </p>
                                                            {hasUnread && (
                                                                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-semibold bg-[color:var(--accent)] text-white shrink-0 tabular-nums">
                                                                    {chat.unread_count}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </button>
                                            );
                                        })
                                    )}
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}

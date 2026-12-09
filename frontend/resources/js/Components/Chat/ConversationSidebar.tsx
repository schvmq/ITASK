import React, { useState, useMemo } from 'react';
import {
    Search,
    X,
    ChevronDown,
    ChevronRight,
    Hash,
    MessageSquare,
    Plus,
    Pin,
    VolumeX,
    FolderOpen,
} from 'lucide-react';
import { Avatar, AvatarFallback } from '@/Components/ui/avatar';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/Components/ui/tooltip';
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
        <TooltipProvider delayDuration={200}>
        <div
            className={`msg-pane-conversations shrink-0 border-r border-[color:var(--border)] flex flex-col h-full bg-[color:var(--card)] overflow-hidden transition-colors duration-150 ${
                showMobileThread ? 'hidden md:flex' : 'flex'
            }`}
            style={{ width: '288px' }}
            aria-label="Event conversation navigation"
        >
            {/* 1. Header: Search & Compact Filter Controls */}
            <div className="px-3 py-2.5 border-b border-[color:var(--border)] space-y-2 shrink-0">
                <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[color:var(--muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search channels or events"
                        className="w-full min-h-[34px] pl-8 pr-7 py-1 rounded-md text-xs bg-[color:var(--soft-surface)]/65 border border-transparent focus:border-[color:var(--accent)] focus:bg-[color:var(--surface)] text-[color:var(--text)] outline-none placeholder:text-[color:var(--muted)] transition-colors"
                        aria-label="Search conversations"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                            aria-label="Clear search"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-1">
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
                                className={`flex-1 px-2 py-1 rounded-md text-[0.71875rem] font-medium transition-colors cursor-pointer select-none truncate ${
                                    isActive
                                        ? 'bg-[color:var(--soft-surface)] text-[color:var(--text)] font-semibold'
                                        : 'text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)]/50'
                                }`}
                            >
                                {tab.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* 2. Discord-Style Collapsible Event Categories & Direct Messages */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 py-2.5 space-y-3">
                {isLoading ? (
                    <div className="py-12 text-center text-xs text-[color:var(--muted)] space-y-2">
                        <div className="w-5 h-5 mx-auto border-2 border-[color:var(--accent)] border-t-transparent rounded-full animate-spin" />
                        <p>Loading conversations</p>
                    </div>
                ) : !currentProject && eventGroups.length === 0 ? (
                    <div className="py-12 text-center space-y-2 text-[color:var(--muted)] p-4">
                        <FolderOpen className="w-7 h-7 mx-auto opacity-50 text-[color:var(--accent)]" />
                        <p className="text-[0.8125rem] font-semibold text-[color:var(--text)]">No active event</p>
                        <p className="text-xs leading-relaxed">
                            Create or join an event to access committee channels.
                        </p>
                    </div>
                ) : !hasAnyConversations ? (
                    <div className="py-10 text-center space-y-2 text-[color:var(--muted)] p-4">
                        <MessageSquare className="w-7 h-7 mx-auto opacity-50 text-[color:var(--accent)]" />
                        <p className="text-[0.8125rem] font-semibold text-[color:var(--text)]">
                            {searchQuery ? 'No matching chats' : 'No accessible chats'}
                        </p>
                        <p className="text-xs leading-relaxed">
                            {searchQuery
                                ? 'Try searching with a different event or member name.'
                                : 'Conversations matching this filter will appear here.'}
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="space-y-2.5">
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

                                    const groupChannels: Array<{ chat: ChatItem; label: string }> = [
                                        ...(groupEventChat
                                            ? [{ chat: groupEventChat, label: 'Event Chat' }]
                                            : []),
                                        ...groupCommitteeChats.map((c) => ({
                                            chat: c,
                                            label: c.sidebar_name || c.name,
                                        })),
                                    ];

                                    return (
                                        <div key={groupProject.id} className="space-y-0.5">
                                            {/* Discord-style Category Dropdown Header */}
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleProjectExpanded(groupProject.id, isExpanded)}
                                                        aria-expanded={isExpanded}
                                                        title={groupProject.title}
                                                        className="group w-full px-1.5 py-1 flex items-center justify-between gap-1.5 rounded-md hover:bg-[color:var(--soft-surface)]/50 transition-colors text-left cursor-pointer"
                                                    >
                                                        <span className="flex items-center gap-1.5 min-w-0">
                                                            {isExpanded ? (
                                                                <ChevronDown className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                                            ) : (
                                                                <ChevronRight className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                                            )}
                                                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} aria-hidden="true" />
                                                            <span className="text-xs font-bold text-[color:var(--muted)] group-hover:text-[color:var(--text)] truncate transition-colors">
                                                                {groupProject.title}
                                                            </span>
                                                        </span>
                                                        {!isExpanded && groupUnread > 0 && (
                                                            <span className="px-1.5 py-0.5 rounded-full text-[0.625rem] font-mono font-bold bg-[color:var(--accent)] text-white tabular-nums shrink-0">
                                                                {groupUnread}
                                                            </span>
                                                        )}
                                                    </button>
                                                </TooltipTrigger>
                                                <TooltipContent side="right" sideOffset={8} className="max-w-[280px]">
                                                    <p className="font-semibold text-xs">{groupProject.title}</p>
                                                    <p className="text-[0.6875rem] text-[color:var(--muted)] mt-0.5">
                                                        {groupChannels.length} channel{groupChannels.length === 1 ? '' : 's'}
                                                        {groupUnread > 0 ? ` · ${groupUnread} unread` : ''}
                                                    </p>
                                                </TooltipContent>
                                            </Tooltip>

                                            {/* Channel List Rows (# channel style + custom group photo when uploaded) */}
                                            {isExpanded && (
                                                <div className="pl-2 space-y-0.5">
                                                    {groupChannels.map(({ chat, label }) => {
                                                        const isSelected = activeChatId === chat.id;
                                                        const hasUnread = chat.unread_count > 0;
                                                        return (
                                                            <Tooltip key={chat.id}>
                                                                <TooltipTrigger asChild>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => onSelectChat(chat)}
                                                                        title={`${groupProject.title} — ${label}`}
                                                                        className={`group w-full px-2.5 py-1.5 min-h-[34px] rounded-md flex items-center gap-2 transition-colors text-left cursor-pointer ${
                                                                            isSelected
                                                                                ? 'bg-[color:var(--soft-surface)] text-[color:var(--text)] font-semibold'
                                                                                : hasUnread
                                                                                    ? 'text-[color:var(--text)] font-semibold hover:bg-[color:var(--soft-surface)]/65'
                                                                                    : 'text-[color:var(--muted)] font-medium hover:bg-[color:var(--soft-surface)]/65 hover:text-[color:var(--text)]'
                                                                        }`}
                                                                    >
                                                                        {chat.avatar_url ? (
                                                                            <img
                                                                                src={chat.avatar_url}
                                                                                alt={label}
                                                                                className="w-5 h-5 rounded-full object-cover shrink-0 border border-[color:var(--border)]"
                                                                            />
                                                                        ) : (
                                                                            <Hash
                                                                                className={`w-4 h-4 shrink-0 ${
                                                                                    isSelected
                                                                                        ? 'text-[color:var(--accent)]'
                                                                                        : 'text-[color:var(--muted)] group-hover:text-[color:var(--text)]'
                                                                                }`}
                                                                            />
                                                                        )}

                                                                        <span className="text-[0.8125rem] truncate flex-1">
                                                                            {label}
                                                                        </span>

                                                                        <span className="flex items-center gap-1 shrink-0">
                                                                            {chat.is_pinned && (
                                                                                <Pin className="w-3 h-3 text-[color:var(--accent)] fill-current" />
                                                                            )}
                                                                            {chat.is_muted && (
                                                                                <VolumeX className="w-3 h-3 text-[color:var(--muted)]" />
                                                                            )}
                                                                            {hasUnread && (
                                                                                <span className="px-1.5 py-0.2 rounded-full text-[0.625rem] font-mono font-bold bg-[color:var(--accent)] text-white tabular-nums">
                                                                                    {chat.unread_count}
                                                                                </span>
                                                                            )}
                                                                        </span>
                                                                    </button>
                                                                </TooltipTrigger>
                                                                <TooltipContent side="right" sideOffset={8} className="max-w-[280px]">
                                                                    <p className="font-semibold text-xs">{label}</p>
                                                                    <p className="text-[0.6875rem] text-[color:var(--muted)]">{groupProject.title}</p>
                                                                    {chat.preview && (
                                                                        <p className="text-[0.6875rem] text-[color:var(--text)]/80 mt-1 line-clamp-2">
                                                                            {chat.preview}
                                                                        </p>
                                                                    )}
                                                                </TooltipContent>
                                                            </Tooltip>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    );
                                }
                            )}
                        </div>

                        {/* Direct Messages Section */}
                        <div className="pt-2.5 border-t border-[color:var(--border)]/70 space-y-1">
                            <div className="px-1.5 flex items-center justify-between">
                                <button
                                    type="button"
                                    onClick={() => setIsDirectsExpanded((prev) => !prev)}
                                    className="flex items-center gap-1.5 text-xs font-bold text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors cursor-pointer min-h-[28px]"
                                >
                                    {isDirectsExpanded ? (
                                        <ChevronDown className="w-3.5 h-3.5" />
                                    ) : (
                                        <ChevronRight className="w-3.5 h-3.5" />
                                    )}
                                    <span>Direct messages</span>
                                    {directChats.length > 0 && (
                                        <span className="font-mono text-[0.6875rem] tabular-nums">({directChats.length})</span>
                                    )}
                                </button>

                                <button
                                    type="button"
                                    onClick={onOpenNewDirectModal}
                                    className="inline-flex items-center justify-center w-6 h-6 rounded-md text-[color:var(--muted)] hover:text-[color:var(--accent)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                                    title="Start a direct message"
                                    aria-label="Start a direct message"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                </button>
                            </div>

                            {isDirectsExpanded && (
                                <div className="pl-1 space-y-0.5">
                                    {directChats.length === 0 ? (
                                        <div className="px-2 py-2.5 text-center space-y-1 text-[color:var(--muted)]">
                                            <p className="text-[0.71875rem]">No direct messages yet</p>
                                            <button
                                                type="button"
                                                onClick={onOpenNewDirectModal}
                                                className="text-[0.71875rem] font-semibold text-[color:var(--accent)] hover:underline cursor-pointer"
                                            >
                                                Start a conversation
                                            </button>
                                        </div>
                                    ) : (
                                        directChats.map((chat) => {
                                            const isSelected = activeChatId === chat.id;
                                            const hasUnread = chat.unread_count > 0;
                                            return (
                                                <Tooltip key={chat.id}>
                                                    <TooltipTrigger asChild>
                                                        <button
                                                            type="button"
                                                            onClick={() => onSelectChat(chat)}
                                                            title={chat.name}
                                                            className={`w-full px-2 py-1.5 min-h-[38px] rounded-md flex items-center gap-2.5 transition-colors text-left cursor-pointer ${
                                                                isSelected
                                                                    ? 'bg-[color:var(--soft-surface)] text-[color:var(--text)]'
                                                                    : 'hover:bg-[color:var(--soft-surface)]/65'
                                                            }`}
                                                        >
                                                    {chat.avatar_url ? (
                                                        <img
                                                            src={chat.avatar_url}
                                                            alt={chat.name}
                                                            className="w-6 h-6 rounded-full object-cover shrink-0 border border-[color:var(--border)]"
                                                        />
                                                    ) : (
                                                        <Avatar className="w-6 h-6 shrink-0 border border-[color:var(--border)]">
                                                            <AvatarFallback className="bg-[color:var(--status-success-bg)] text-[color:var(--status-success-text)] font-bold text-[0.625rem]">
                                                                {getInitials(chat.name)}
                                                            </AvatarFallback>
                                                        </Avatar>
                                                    )}

                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center justify-between gap-1.5">
                                                            <span
                                                                className={`text-[0.78125rem] truncate ${
                                                                    isSelected || hasUnread
                                                                        ? 'font-semibold text-[color:var(--text)]'
                                                                        : 'font-medium text-[color:var(--text)]'
                                                                }`}
                                                            >
                                                                {chat.name}
                                                            </span>
                                                            {chat.preview_time && (
                                                                <span className="font-mono text-[0.625rem] text-[color:var(--muted)] tabular-nums shrink-0">
                                                                    {formatConversationTime(chat.preview_time)}
                                                                </span>
                                                            )}
                                                        </div>
                                                        {chat.preview && chat.preview !== 'No messages yet' && (
                                                            <div className="flex items-center justify-between gap-2">
                                                                <p
                                                                    className={`text-[0.6875rem] truncate ${
                                                                        hasUnread
                                                                            ? 'font-semibold text-[color:var(--text)]'
                                                                            : 'text-[color:var(--muted)]'
                                                                    }`}
                                                                >
                                                                    {chat.preview}
                                                                </p>
                                                                {hasUnread && (
                                                                    <span className="px-1.5 py-0.2 rounded-full text-[0.625rem] font-mono font-bold bg-[color:var(--accent)] text-white shrink-0 tabular-nums">
                                                                        {chat.unread_count}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                        </button>
                                                    </TooltipTrigger>
                                                    <TooltipContent side="right" sideOffset={8} className="max-w-[260px]">
                                                        <p className="font-semibold text-xs">{chat.name}</p>
                                                        {chat.preview && (
                                                            <p className="text-[0.6875rem] text-[color:var(--muted)] mt-0.5 line-clamp-2">
                                                                {chat.preview}
                                                            </p>
                                                        )}
                                                    </TooltipContent>
                                                </Tooltip>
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
        </TooltipProvider>
    );
}

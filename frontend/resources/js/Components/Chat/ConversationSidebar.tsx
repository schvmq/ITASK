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
    ArrowUpDown,
    Check,
} from 'lucide-react';
import { Avatar, AvatarFallback } from '@/Components/ui/avatar';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/Components/ui/dropdown-menu';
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

export function ConversationSidebar({
    currentProject,
    userProjects,
    onSelectProject,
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
    const [collapsedProjects, setCollapsedProjects] = useState<Record<string, boolean>>({});
    const [isDirectsExpanded, setIsDirectsExpanded] = useState(true);

    const toggleProjectExpanded = (projectId: number | string) => {
        const key = String(projectId);
        setCollapsedProjects((prev) => ({ ...prev, [key]: !prev[key] }));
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

    // Filter helper
    const matchesFilter = (chat: ChatItem) => {
        if (filterTab === 'unread' && chat.unread_count <= 0) return false;
        if (filterTab === 'pinned' && !chat.is_pinned) return false;

        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        const titleMatch = (chat.name || chat.title || '').toLowerCase().includes(q);
        const previewMatch = Boolean(chat.preview && chat.preview.toLowerCase().includes(q));
        return titleMatch || previewMatch;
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
                const ec = entry.conversations?.event_chat;
                const filteredEventChat = ec && matchesFilter(ec) ? ec : null;
                const filteredCommitteeChats = (entry.conversations?.committee_chats || []).filter(matchesFilter);
                return {
                    project: entry.project,
                    eventChat: filteredEventChat,
                    committeeChats: filteredCommitteeChats,
                };
            })
            .filter((g) => Boolean(g.eventChat || g.committeeChats.length > 0));
    }, [allEventConversations, currentProject, eventConversations, filterTab, searchQuery]);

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
        return (eventConversations?.direct_chats || []).filter(matchesFilter);
    }, [allEventConversations, eventConversations?.direct_chats, filterTab, searchQuery]);

    const hasAnyConversations = eventGroups.length > 0 || directChats.length > 0;

    return (
        <div
            className={`msg-pane-conversations shrink-0 border-r border-[color:var(--border)] flex flex-col h-full bg-[color:var(--card)] overflow-hidden transition-all duration-200 ${
                showMobileThread ? 'hidden md:flex' : 'flex'
            }`}
            style={{ width: '320px' }}
            aria-label="Event conversation navigation"
        >
            {/* 1. Header: Search Bar & Filter Tabs */}
            <div className="p-3.5 pb-2.5 border-b border-[color:var(--border)] space-y-2.5 shrink-0">
                {/* Search Bar */}
                <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[color:var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search conversations..."
                        className="w-full pl-8 pr-7 py-1.5 rounded-xl text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] focus:border-orange-500 text-[color:var(--text)] outline-none placeholder:text-[color:var(--muted)] transition-all"
                        aria-label="Search conversations"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                            aria-label="Clear search"
                        >
                            <X className="w-3 h-3" />
                        </button>
                    )}
                </div>

                {/* Filter Tabs: All, Unread, Pinned */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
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
                                className={`px-2.5 py-1 rounded-full text-xs font-bold tracking-tight transition-all cursor-pointer select-none shrink-0 ${
                                    isActive
                                        ? 'bg-orange-500 text-white shadow-xs'
                                        : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                }`}
                            >
                                {tab.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* 2. Conversations Scrollable Container */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 space-y-4">
                {isLoading ? (
                    <div className="py-12 text-center text-xs text-[color:var(--muted)] space-y-2">
                        <div className="w-5 h-5 mx-auto border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
                        <p>Loading conversations...</p>
                    </div>
                ) : !currentProject ? (
                    <div className="py-12 text-center space-y-2 text-[color:var(--muted)] p-4">
                        <FolderOpen className="w-8 h-8 mx-auto opacity-40 text-orange-500" />
                        <p className="text-xs font-bold text-[color:var(--text)]">No Active Event</p>
                        <p className="text-[11px] leading-relaxed">
                            You are not currently designated in any active events.
                        </p>
                    </div>
                ) : !hasAnyConversations ? (
                    <div className="py-10 text-center space-y-2 text-[color:var(--muted)] p-4">
                        <MessageSquare className="w-8 h-8 mx-auto opacity-40 text-orange-500" />
                        <p className="text-xs font-bold text-[color:var(--text)]">
                            {searchQuery ? 'No matching conversations' : 'No accessible conversations'}
                        </p>
                        <p className="text-[11px] leading-relaxed">
                            {searchQuery
                                ? 'Try searching with different keywords.'
                                : 'You do not have access to conversations in this event yet.'}
                        </p>
                    </div>
                ) : (
                    <>
                        {/* ────────────────────────────────────────────────────────
                            SECTION 1: EVENT GROUP CHATS (All Events the User Belongs To)
                           ──────────────────────────────────────────────────────── */}
                        {eventGroups.map(({ project: groupProject, eventChat: groupEventChat, committeeChats: groupCommitteeChats }) => {
                            const isExpanded = !collapsedProjects[String(groupProject.id)];
                            return (
                                <div key={groupProject.id} className="space-y-1">
                                    <button
                                        type="button"
                                        onClick={() => toggleProjectExpanded(groupProject.id)}
                                        className="w-full px-2 py-1 flex items-center justify-between text-left cursor-pointer group hover:text-[color:var(--text)]"
                                    >
                                        <span className="text-[10px] font-black uppercase tracking-wider text-[color:var(--muted)] flex items-center gap-1.5 group-hover:text-[color:var(--text)] transition-colors min-w-0">
                                            <FolderOpen className="w-3.5 h-3.5 text-[color:var(--primary)] shrink-0" />
                                            <span className="truncate">{groupProject.title}</span>
                                        </span>
                                        {isExpanded ? (
                                            <ChevronDown className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                        ) : (
                                            <ChevronRight className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                        )}
                                    </button>

                                    {isExpanded && (
                                        <div className="space-y-1">
                                            {groupEventChat && (
                                                <button
                                                    type="button"
                                                    onClick={() => onSelectChat(groupEventChat)}
                                                    className={`w-full p-2.5 rounded-xl flex items-start gap-3 transition-all text-left cursor-pointer group relative ${
                                                        activeChatId === groupEventChat.id
                                                            ? 'bg-[color:var(--status-primary-bg)] border-l-4 border-[color:var(--primary)] shadow-xs'
                                                            : 'hover:bg-[color:var(--soft-surface)]/80'
                                                    }`}
                                                >
                                                    {groupEventChat.avatar_url ? (
                                                        <img
                                                            src={groupEventChat.avatar_url}
                                                            alt={groupEventChat.sidebar_name || groupEventChat.name}
                                                            className="w-9 h-9 rounded-xl object-cover border border-[color:var(--border)] shrink-0 shadow-xs"
                                                        />
                                                    ) : (
                                                        <div className="w-9 h-9 rounded-xl bg-[color:var(--primary)] text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
                                                            <Shield className="w-4 h-4" />
                                                        </div>
                                                    )}

                                                    <div className="min-w-0 flex-1 space-y-0.5">
                                                        <div className="flex items-center justify-between gap-1">
                                                            <div className="flex items-center gap-1.5 min-w-0">
                                                                <span
                                                                    className={`text-xs truncate ${
                                                                        groupEventChat.unread_count > 0
                                                                            ? 'font-black text-[color:var(--text)]'
                                                                            : 'font-bold text-[color:var(--text)]'
                                                                    }`}
                                                                >
                                                                    {groupEventChat.sidebar_name || 'Event Leadership'}
                                                                </span>
                                                                {groupEventChat.is_pinned && (
                                                                    <Pin className="w-3 h-3 text-orange-500 shrink-0 fill-current" />
                                                                )}
                                                                {groupEventChat.is_muted && (
                                                                    <VolumeX className="w-3 h-3 text-[color:var(--muted)] shrink-0" />
                                                                )}
                                                            </div>
                                                            {groupEventChat.preview_time && (
                                                                <span className="text-[10px] text-[color:var(--muted)] shrink-0 font-medium">
                                                                    {formatConversationTime(groupEventChat.preview_time)}
                                                                </span>
                                                            )}
                                                        </div>

                                                        <div className="flex items-center justify-between gap-2">
                                                            <p
                                                                className={`text-[11px] truncate leading-snug ${
                                                                    groupEventChat.unread_count > 0
                                                                        ? 'font-bold text-[color:var(--text)]'
                                                                        : 'text-[color:var(--muted)]'
                                                                }`}
                                                            >
                                                                {groupEventChat.preview || 'No messages yet'}
                                                            </p>
                                                            {groupEventChat.unread_count > 0 && (
                                                                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-orange-500 text-white shrink-0">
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
                                                        className={`w-full p-2.5 rounded-xl flex items-start gap-3 transition-all text-left cursor-pointer group relative ${
                                                            isSelected
                                                                ? 'bg-[color:var(--status-primary-bg)] border-l-4 border-[color:var(--primary)] shadow-xs'
                                                                : 'hover:bg-[color:var(--soft-surface)]/80'
                                                        }`}
                                                    >
                                                        {chat.avatar_url ? (
                                                            <img
                                                                src={chat.avatar_url}
                                                                alt={displayLabel}
                                                                className="w-9 h-9 rounded-xl object-cover border border-[color:var(--border)] shrink-0 shadow-xs"
                                                            />
                                                        ) : (
                                                            <div className="w-9 h-9 rounded-xl bg-[color:var(--status-primary-bg)] text-[color:var(--primary)] border border-[color:var(--status-primary-border)] flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
                                                                {getInitials(displayLabel)}
                                                            </div>
                                                        )}

                                                        <div className="min-w-0 flex-1 space-y-0.5">
                                                            <div className="flex items-center justify-between gap-1">
                                                                <div className="flex items-center gap-1.5 min-w-0">
                                                                    <span
                                                                        className={`text-xs truncate ${
                                                                            hasUnread
                                                                                ? 'font-black text-[color:var(--text)]'
                                                                                : 'font-bold text-[color:var(--text)]'
                                                                        }`}
                                                                    >
                                                                        {displayLabel}
                                                                    </span>
                                                                    {chat.is_pinned && (
                                                                        <Pin className="w-3 h-3 text-orange-500 shrink-0 fill-current" />
                                                                    )}
                                                                    {chat.is_muted && (
                                                                        <VolumeX className="w-3 h-3 text-[color:var(--muted)] shrink-0" />
                                                                    )}
                                                                </div>
                                                                {chat.preview_time && (
                                                                    <span className="text-[10px] text-[color:var(--muted)] shrink-0 font-medium">
                                                                        {formatConversationTime(chat.preview_time)}
                                                                    </span>
                                                                )}
                                                            </div>

                                                            <div className="flex items-center justify-between gap-2">
                                                                <p
                                                                    className={`text-[11px] truncate leading-snug ${
                                                                        hasUnread
                                                                            ? 'font-bold text-[color:var(--text)]'
                                                                            : 'text-[color:var(--muted)]'
                                                                    }`}
                                                                >
                                                                    {chat.preview || 'No messages yet'}
                                                                </p>
                                                                {hasUnread && (
                                                                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-orange-500 text-white shrink-0">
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
                        })}

                        {/* ────────────────────────────────────────────────────────
                            SECTION 3: PRIVATE MESSAGES (Direct 1-on-1 Chats)
                           ──────────────────────────────────────────────────────── */}
                        <div className="space-y-1">
                            <div className="px-2 py-1 flex items-center justify-between">
                                <button
                                    type="button"
                                    onClick={() => setIsDirectsExpanded((prev) => !prev)}
                                    className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors cursor-pointer"
                                >
                                    <MessageSquare className="w-3.5 h-3.5 text-emerald-500" />
                                    <span>Private Messages</span>
                                    <span className="text-[10px] font-bold text-[color:var(--muted)]">
                                        ({directChats.length})
                                    </span>
                                    {isDirectsExpanded ? (
                                        <ChevronDown className="w-3 h-3" />
                                    ) : (
                                        <ChevronRight className="w-3 h-3" />
                                    )}
                                </button>

                                <button
                                    type="button"
                                    onClick={onOpenNewDirectModal}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold text-[color:var(--primary)] bg-[color:var(--status-primary-bg)] hover:bg-[color:var(--primary)] hover:text-white transition-all cursor-pointer"
                                    title="Start a new private message"
                                >
                                    <Plus className="w-3 h-3" />
                                    <span>New</span>
                                </button>
                            </div>

                            {isDirectsExpanded && (
                                <div className="space-y-1">
                                    {directChats.length === 0 ? (
                                        <div className="p-3 text-center space-y-1.5 text-[color:var(--muted)] bg-[color:var(--soft-surface)]/50 rounded-xl">
                                            <p className="text-[11px] font-medium">No private conversations yet</p>
                                            <button
                                                type="button"
                                                onClick={onOpenNewDirectModal}
                                                className="text-[10px] font-bold text-[color:var(--primary)] hover:underline cursor-pointer"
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
                                                    className={`w-full p-2.5 rounded-xl flex items-start gap-3 transition-all text-left cursor-pointer group relative ${
                                                        isSelected
                                                            ? 'bg-[color:var(--status-primary-bg)] border-l-4 border-[color:var(--primary)] shadow-xs'
                                                            : 'hover:bg-[color:var(--soft-surface)]/80'
                                                    }`}
                                                >
                                                    <Avatar className="w-9 h-9 shrink-0 border border-[color:var(--border)]">
                                                        <AvatarFallback className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-xs">
                                                            {getInitials(chat.name)}
                                                        </AvatarFallback>
                                                    </Avatar>

                                                    <div className="min-w-0 flex-1 space-y-0.5">
                                                        <div className="flex items-center justify-between gap-1">
                                                            <div className="flex items-center gap-1.5 min-w-0">
                                                                <span
                                                                    className={`text-xs truncate ${
                                                                        hasUnread
                                                                            ? 'font-black text-[color:var(--text)]'
                                                                            : 'font-bold text-[color:var(--text)]'
                                                                    }`}
                                                                >
                                                                    {chat.name}
                                                                </span>
                                                                {chat.is_pinned && (
                                                                    <Pin className="w-3 h-3 text-orange-500 shrink-0 fill-current" />
                                                                )}
                                                                {chat.is_muted && (
                                                                    <VolumeX className="w-3 h-3 text-[color:var(--muted)] shrink-0" />
                                                                )}
                                                            </div>
                                                            {chat.preview_time && (
                                                                <span className="text-[10px] text-[color:var(--muted)] shrink-0 font-medium">
                                                                    {formatConversationTime(chat.preview_time)}
                                                                </span>
                                                            )}
                                                        </div>

                                                        <div className="flex items-center justify-between gap-2">
                                                            <p
                                                                className={`text-[11px] truncate leading-snug ${
                                                                    hasUnread
                                                                        ? 'font-bold text-[color:var(--text)]'
                                                                        : 'text-[color:var(--muted)]'
                                                                }`}
                                                            >
                                                                {chat.preview || 'No messages yet'}
                                                            </p>
                                                            {hasUnread && (
                                                                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-orange-500 text-white shrink-0">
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

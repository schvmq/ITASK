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

interface ConversationSidebarProps {
    currentProject: { id: number | string; title: string } | null;
    userProjects: Array<{ id: number | string; title: string }>;
    onSelectProject: (projectId: number | string) => void;
    eventConversations: EventConversationsGroup | null;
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
    const [isCommitteesExpanded, setIsCommitteesExpanded] = useState(true);
    const [isDirectsExpanded, setIsDirectsExpanded] = useState(true);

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

    const eventChat = useMemo(() => {
        const ec = eventConversations?.event_chat;
        return ec && matchesFilter(ec) ? ec : null;
    }, [eventConversations?.event_chat, filterTab, searchQuery]);

    const committeeChats = useMemo(() => {
        return (eventConversations?.committee_chats || []).filter(matchesFilter);
    }, [eventConversations?.committee_chats, filterTab, searchQuery]);

    const directChats = useMemo(() => {
        return (eventConversations?.direct_chats || []).filter(matchesFilter);
    }, [eventConversations?.direct_chats, filterTab, searchQuery]);

    const hasAnyConversations = Boolean(
        eventChat || committeeChats.length > 0 || directChats.length > 0
    );

    return (
        <div
            className={`msg-pane-conversations shrink-0 border-r border-[color:var(--border)] flex flex-col h-full bg-[color:var(--card)] overflow-hidden transition-all duration-200 ${
                showMobileThread ? 'hidden md:flex' : 'flex'
            }`}
            style={{ width: '320px' }}
            aria-label="Event conversation navigation"
        >
            {/* 1. Header: Event Switcher & Unread Count */}
            <div className="p-3.5 pb-2.5 border-b border-[color:var(--border)] space-y-3 shrink-0">
                <div className="flex items-center justify-between gap-2">
                    {/* Event Switcher Dropdown */}
                    <div className="min-w-0 flex-1">
                        {userProjects && userProjects.length > 1 ? (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button
                                        type="button"
                                        className="w-full flex items-center justify-between gap-2 p-1.5 -ml-1.5 rounded-xl hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer text-left group"
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <div className="w-7 h-7 rounded-lg bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                                                <FolderOpen className="w-4 h-4" />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-[10px] font-bold uppercase tracking-wider text-[color:var(--muted)] leading-none">
                                                    Current Event
                                                </p>
                                                <p className="text-sm font-extrabold text-[color:var(--text)] truncate leading-tight group-hover:text-orange-500 transition-colors">
                                                    {currentProject?.title || 'Select Event'}
                                                </p>
                                            </div>
                                        </div>
                                        <ArrowUpDown className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0 group-hover:text-[color:var(--text)] transition-colors" />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="start" className="w-64 max-h-72 overflow-y-auto">
                                    <DropdownMenuLabel className="text-xs">Switch Event</DropdownMenuLabel>
                                    <DropdownMenuSeparator />
                                    {userProjects.map((p) => {
                                        const isSelected = String(p.id) === String(currentProject?.id);
                                        return (
                                            <DropdownMenuItem
                                                key={p.id}
                                                onClick={() => onSelectProject(p.id)}
                                                className="flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer"
                                            >
                                                <span className="truncate">{p.title}</span>
                                                {isSelected && (
                                                    <Check className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                                                )}
                                            </DropdownMenuItem>
                                        );
                                    })}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        ) : (
                            <div className="flex items-center gap-2 min-w-0">
                                <div className="w-7 h-7 rounded-lg bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                                    <FolderOpen className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-[color:var(--muted)] leading-none">
                                        Event Chats
                                    </p>
                                    <p className="text-sm font-extrabold text-[color:var(--text)] truncate leading-tight">
                                        {currentProject?.title || 'Event Chats'}
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>

                    {totalUnreadCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-orange-500 text-white shrink-0 shadow-xs">
                            {totalUnreadCount}
                        </span>
                    )}
                </div>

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
                            SECTION 1: EVENT COORDINATION (Singleton Event Chat)
                           ──────────────────────────────────────────────────────── */}
                        {eventChat && (
                            <div className="space-y-1">
                                <div className="px-2 py-1 flex items-center justify-between">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-[color:var(--muted)] flex items-center gap-1.5">
                                        <Shield className="w-3.5 h-3.5 text-[color:var(--primary)]" />
                                        <span>Event Coordination</span>
                                    </span>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => onSelectChat(eventChat)}
                                    className={`w-full p-2.5 rounded-xl flex items-start gap-3 transition-all text-left cursor-pointer group relative ${
                                        activeChatId === eventChat.id
                                            ? 'bg-[color:var(--status-primary-bg)] border-l-4 border-[color:var(--primary)] shadow-xs'
                                            : 'hover:bg-[color:var(--soft-surface)]/80'
                                    }`}
                                >
                                    <div className="w-9 h-9 rounded-xl bg-[color:var(--primary)] text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
                                        <Shield className="w-4 h-4" />
                                    </div>

                                    <div className="min-w-0 flex-1 space-y-0.5">
                                        <div className="flex items-center justify-between gap-1">
                                            <div className="flex items-center gap-1.5 min-w-0">
                                                <span
                                                    className={`text-xs truncate ${
                                                        eventChat.unread_count > 0
                                                            ? 'font-black text-[color:var(--text)]'
                                                            : 'font-bold text-[color:var(--text)]'
                                                    }`}
                                                >
                                                    {eventChat.name || 'Event Coordination'}
                                                </span>
                                                {eventChat.is_pinned && (
                                                    <Pin className="w-3 h-3 text-orange-500 shrink-0 fill-current" />
                                                )}
                                                {eventChat.is_muted && (
                                                    <VolumeX className="w-3 h-3 text-[color:var(--muted)] shrink-0" />
                                                )}
                                            </div>
                                            {eventChat.preview_time && (
                                                <span className="text-[10px] text-[color:var(--muted)] shrink-0 font-medium">
                                                    {formatConversationTime(eventChat.preview_time)}
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex items-center justify-between gap-2">
                                            <p
                                                className={`text-[11px] truncate leading-snug ${
                                                    eventChat.unread_count > 0
                                                        ? 'font-bold text-[color:var(--text)]'
                                                        : 'text-[color:var(--muted)]'
                                                }`}
                                            >
                                                {eventChat.preview || 'No messages yet'}
                                            </p>
                                            {eventChat.unread_count > 0 && (
                                                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-orange-500 text-white shrink-0">
                                                    {eventChat.unread_count}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </button>
                            </div>
                        )}

                        {/* ────────────────────────────────────────────────────────
                            SECTION 2: COMMITTEE CHATS (Collapsible)
                           ──────────────────────────────────────────────────────── */}
                        {(eventConversations?.committee_chats?.length || 0) > 0 && (
                            <div className="space-y-1">
                                <button
                                    type="button"
                                    onClick={() => setIsCommitteesExpanded((prev) => !prev)}
                                    className="w-full px-2 py-1 flex items-center justify-between text-left cursor-pointer group hover:text-[color:var(--text)]"
                                >
                                    <span className="text-[10px] font-black uppercase tracking-wider text-[color:var(--muted)] flex items-center gap-1.5 group-hover:text-[color:var(--text)] transition-colors">
                                        <Users className="w-3.5 h-3.5 text-[color:var(--primary)]" />
                                        <span>Committee Chats</span>
                                        <span className="text-[10px] font-bold text-[color:var(--muted)]">
                                            ({committeeChats.length})
                                        </span>
                                    </span>
                                    {isCommitteesExpanded ? (
                                        <ChevronDown className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                    ) : (
                                        <ChevronRight className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                    )}
                                </button>

                                {isCommitteesExpanded && (
                                    <div className="space-y-1">
                                        {committeeChats.length === 0 ? (
                                            <p className="px-3 py-2 text-[11px] text-[color:var(--muted)] italic">
                                                No matching committee chats
                                            </p>
                                        ) : (
                                            committeeChats.map((chat) => {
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
                                                        <div className="w-9 h-9 rounded-xl bg-[color:var(--status-primary-bg)] text-[color:var(--primary)] border border-[color:var(--status-primary-border)] flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
                                                            {getInitials(chat.name)}
                                                        </div>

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
                        )}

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

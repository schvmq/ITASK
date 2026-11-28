import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import axios from 'axios';
import { Head, router, usePage, Link } from '@inertiajs/react';
import { AppLayout } from '@/Layouts/AppLayout';
import { useEcho, useConnectionStatus, echo } from '@laravel/echo-react';
import {
    MessageSquare,
    Search,
    Send,
    Paperclip,
    Smile,
    X,
    FileText,
    Download,
    Users,
    FolderOpen,
    Check,
    Pin,
    ArrowLeft,
    CheckSquare,
    Calendar,
    ChevronDown,
    ChevronRight,
    AlertCircle,
    ArrowDown,
    MoreVertical,
    Trash2,
    RotateCcw,
    ExternalLink,
    Sparkles,
    VolumeX,
    Volume2,
    Shield,
    Archive,
    Lock,
    UserCheck,
    Plus,
    Loader2,
    Camera,
    Pencil,
    Bell,
    BellOff,
} from 'lucide-react';
import { Avatar, AvatarFallback } from '@/Components/ui/avatar';
import { Button } from '@/Components/Button';
import { Badge } from '@/Components/Badge';
import {
    formatConversationTime,
    formatReadReceiptTime,
    formatFullTooltipDateTime,
} from '@/Components/Chat/formatters';
import { ReadReceiptPopover } from '@/Components/Chat/ReadReceiptPopover';
import { DeleteMessageModal } from '@/Components/Chat/DeleteMessageModal';
import { UndoToast } from '@/Components/Chat/UndoToast';
import { CreateTaskModal } from '@/Components/Chat/CreateTaskModal';
import { ConversationSidebar, EventConversationsEntry } from '@/Components/Chat/ConversationSidebar';
import { DirectPersonnelPickerModal } from '@/Components/Chat/DirectPersonnelPickerModal';
import { api, EventConversationsGroup, EligibleDirectUser } from '@/lib/api';
import './messaging.css';

// Centralized configuration for Chat polling fallback
export const CHAT_FALLBACK_POLL_INTERVAL_MS = 8000;

// ─── Interfaces ─────────────────────────────────────────────────────────────

interface Participant {
    id: number;
    name: string;
    email: string;
    avatar_url?: string | null;
    role?: string;
    role_label?: string;
    role_type?: string;
    committee_name?: string | null;
    is_online?: boolean;
    last_read_message_id?: number | null;
    last_read_at?: string | null;
}

export const getMemberRoleBadge = (role?: string) => {
    const raw = (role || 'Member').toLowerCase();
    if (raw.includes('leader') || raw.includes('overall chair')) {
        return {
            label: 'Overall Chair',
            style: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
        };
    }
    if (raw.includes('event co-chair') || (raw.includes('co-chair') && !raw.includes('committee'))) {
        return {
            label: 'Event Co-Chair',
            style: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
        };
    }
    if (raw.includes('committee co-chair')) {
        return {
            label: role || 'Committee Co-Chair',
            style: 'bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/20',
        };
    }
    if (raw.includes('chairperson') || raw.includes('staff')) {
        return {
            label: role?.replace('Project Staff', 'Chairperson') || 'Chairperson',
            style: 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20',
        };
    }
    return {
        label: role?.replace('Project Member', 'Member') || 'Member',
        style: 'bg-slate-500/10 text-slate-700 dark:text-slate-400 border-slate-500/20',
    };
};

export const getCleanRole = (role?: string | null): string => {
    if (!role) return 'Member';
    const firstPart = role.split('·')[0].trim();
    const raw = firstPart.toLowerCase();
    if (raw.includes('leader') || raw.includes('overall chair')) {
        return 'Overall Chair';
    }
    if (raw.includes('co-chair')) {
        return firstPart.includes('Event') ? 'Event Co-Chair' : 'Co-Chairperson';
    }
    if (raw.includes('chairperson') || raw.includes('staff')) {
        return 'Chairperson';
    }
    if (raw.includes('member')) {
        return 'Member';
    }
    return firstPart;
};

export const renderMessageTextWithMentions = (text: string) => {
    if (!text) return null;

    if (text.includes('Project chat created. Everyone in this project can message here.')) {
        return 'Group chat created. Everyone in this event can message here.';
    }

    const mentionRegex = /(@[A-Za-z0-9_.\-]+(?:\s+[A-Za-z0-9_.\-]+)*)/g;
    const parts = text.split(mentionRegex);

    return parts.map((part, index) => {
        if (part.startsWith('@')) {
            const rawTag = part.slice(1).toLowerCase();
            let badgeClass = 'bg-[color:var(--primary)]/10 text-[color:var(--primary)] font-bold';

            if (rawTag.includes('overall chair')) {
                badgeClass = 'bg-blue-500/15 text-blue-700 dark:text-blue-400 font-bold border border-blue-500/20';
            } else if (rawTag.includes('event co-chair') || (rawTag.includes('co-chair') && !rawTag.includes('committee'))) {
                badgeClass = 'bg-amber-500/15 text-amber-700 dark:text-amber-400 font-bold border border-amber-500/20';
            } else if (rawTag.includes('committee co-chair')) {
                badgeClass = 'bg-orange-500/15 text-orange-700 dark:text-orange-400 font-bold border border-orange-500/20';
            } else if (rawTag.includes('chairperson')) {
                badgeClass = 'bg-purple-500/15 text-purple-700 dark:text-purple-400 font-bold border border-purple-500/20';
            } else if (rawTag.includes('member')) {
                badgeClass = 'bg-slate-500/15 text-slate-700 dark:text-slate-400 font-bold border border-slate-500/20';
            }

            return (
                <span
                    key={index}
                    className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px] mx-0.5 select-text ${badgeClass}`}
                >
                    {part}
                </span>
            );
        }
        return part;
    });
};

interface MessageSender {
    id: number;
    name: string;
    email: string;
}

interface TaskAssignee {
    id: number;
    name: string;
}

interface SharedTaskData {
    id?: number;
    title: string;
    description?: string | null;
    due_date?: string | null;
    priority?: string;
    status: string;
    assignees?: TaskAssignee[];
    action_url?: string | null;
    is_unavailable?: boolean;
}

interface MessageItem {
    id: number;
    chat_id: number;
    conversation_id?: number;
    sender_id?: number | null;
    type?: 'text' | 'task' | 'system' | 'file';
    body: string;
    is_deleted?: boolean;
    task_id?: number | null;
    task?: SharedTaskData | null;
    attachment_path?: string | null;
    attachment_name?: string | null;
    attachment_type?: string | null;
    attachment_size?: number | null;
    created_at: string;
    sender?: MessageSender | null;
    isJustCreatedTask?: boolean;
}

interface ChatItem {
    id: number;
    chat_id?: number;
    conversation_id?: number;
    project_id: number;
    title: string;
    name: string;
    type: 'project' | 'event' | 'committee' | 'direct';
    is_archived: boolean;
    is_pinned: boolean;
    is_muted: boolean;
    member_count: number;
    unread_count: number;
    preview: string;
    preview_time?: string | null;
    updated_at: string;
}

interface ProjectInfo {
    id: string;
    title: string;
    progress: number;
    total_tasks?: number;
    completed_tasks?: number;
}

interface SharedFileItem {
    id: number;
    name: string;
    type?: string | null;
    size?: number | null;
    download_url: string;
    created_at: string;
}

interface PinnedTaskItem {
    id: string;
    title: string;
    status: string;
    priority?: string;
    due_date_formatted: string;
    assignee_name: string;
    action_url: string;
}

interface ActiveChat {
    id: number;
    chat_id?: number;
    conversation_id?: number;
    project_id: number;
    title: string;
    name?: string;
    custom_name?: string | null;
    avatar_url?: string | null;
    type?: 'event' | 'committee' | 'direct' | 'project';
    committee_id?: number | null;
    is_archived?: boolean;
    is_pinned?: boolean;
    is_muted?: boolean;
    is_leader?: boolean;
    can_moderate?: boolean;
    direct_user?: { id: number; name: string; email?: string; role?: string } | null;
    project?: ProjectInfo | null;
    participants: Participant[];
    shared_files?: SharedFileItem[];
    pinned_tasks?: PinnedTaskItem[];
}

interface ChatPageProps {
    chats?: ChatItem[];
    archivedChats?: ChatItem[];
    conversations?: ChatItem[];
    activeChat?: ActiveChat | null;
    activeConversation?: ActiveChat | null;
    messages?: MessageItem[];
    projectMembers?: Array<{ id: number; name: string; email: string }>;
    authUserId?: number;
    totalUnreadCount?: number;
    currentProject?: { id: number | string; title: string } | null;
    userProjects?: Array<{ id: number | string; title: string }>;
    eventConversations?: EventConversationsGroup | null;
    allEventConversations?: EventConversationsEntry[];
}

function getInitials(name?: string | null): string {
    if (!name) return 'IT';
    return name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('');
}

function getCsrfHeader(): Record<string, string> {
    const metaToken = typeof document !== 'undefined'
        ? (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content
        : null;
    const match = typeof document !== 'undefined'
        ? document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/)
        : null;
    const xsrfCookie = match ? decodeURIComponent(match[1]) : '';

    const headers: Record<string, string> = {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
    };
    if (metaToken) headers['X-CSRF-TOKEN'] = metaToken;
    if (xsrfCookie) headers['X-XSRF-TOKEN'] = xsrfCookie;
    return headers;
}

// ─── Main Chat Component ────────────────────────────────────────────────────

export default function ChatIndex({
    chats: propChats,
    archivedChats: propArchivedChats,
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

    // Normalize active chat and chat lists
    const initialActiveChat = propActiveChat ?? propActiveConversation ?? null;
    const [activeChat, setActiveChat] = useState<ActiveChat | null>(initialActiveChat);
    const [currentProject, setCurrentProject] = useState(
        propCurrentProject ?? (initialActiveChat ? { id: initialActiveChat.project_id, title: initialActiveChat.title } : null)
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
    const [isDirectModalOpen, setIsDirectModalOpen] = useState(false);
    const [revocationNotice, setRevocationNotice] = useState<string | null>(null);

    const initialChats = (propChats && propChats.length > 0)
        ? propChats
        : ((propConversations && propConversations.length > 0) ? propConversations : (propChats ?? propConversations ?? []));

    const [chats, setChats] = useState<ChatItem[]>(initialChats);
    const [archivedChats, setArchivedChats] = useState<ChatItem[]>(propArchivedChats ?? []);
    const [messages, setMessages] = useState<MessageItem[]>(initialMessages);
    const [participants, setParticipants] = useState<Participant[]>(activeChat?.participants ?? []);

    // Conversation switching in progress (prevents flickering and preserves UI)
    const [isSwitchingChat, setIsSwitchingChat] = useState(false);
    const switchingProjectIdRef = useRef<number | null>(null);

    // Composer State
    const [messageText, setMessageText] = useState('');
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [isSending, setIsSending] = useState(false);
    const [sendError, setSendError] = useState<string | null>(null);
    const [failedMessageText, setFailedMessageText] = useState<string>('');

    // Filters and Search
    const [searchQuery, setSearchQuery] = useState('');
    const [filterTab, setFilterTab] = useState<'all' | 'unread' | 'pinned'>('all');
    const [isArchivedSectionOpen, setIsArchivedSectionOpen] = useState(false);

    // Modals & Popups
    const [isCreateTaskModalOpen, setIsCreateTaskModalOpen] = useState(false);
    const [taskPrefillText, setTaskPrefillText] = useState<string>('');
    const [isPinned, setIsPinned] = useState(activeChat?.is_pinned ?? false);
    const [isMuted, setIsMuted] = useState(activeChat?.is_muted ?? false);

    // Mentions (@ autocomplete)
    const [mentionFilter, setMentionFilter] = useState<string | null>(null);
    const [mentionCursorIndex, setMentionCursorIndex] = useState<number>(-1);
    const [selectedMentionIndex, setSelectedMentionIndex] = useState<number>(0);

    // Delete Message Modal & Undo Toast State
    const [messagePendingDelete, setMessagePendingDelete] = useState<MessageItem | null>(null);
    const [isDeletingMessage, setIsDeletingMessage] = useState(false);
    const [undoMessageId, setUndoMessageId] = useState<number | null>(null);
    const [openMenuMessageId, setOpenMenuMessageId] = useState<number | null>(null);
    const triggerMenuButtonRef = useRef<HTMLButtonElement | null>(null);

    // Close message action popup when clicking outside
    useEffect(() => {
        if (openMenuMessageId === null) return;
        const handleOutsideClick = (e: MouseEvent) => {
            const target = e.target as HTMLElement | null;
            if (target && !target.closest('.msg-action-menu-container')) {
                setOpenMenuMessageId(null);
            }
        };
        document.addEventListener('mousedown', handleOutsideClick);
        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, [openMenuMessageId]);

    // Removed from project graceful state
    const [isAccessRevoked, setIsAccessRevoked] = useState(false);

    // One-time history notice for members
    const [showHistoryNotice, setShowHistoryNotice] = useState<boolean>(() => {
        if (!activeChat) return false;
        try {
            const dismissed = localStorage.getItem(`itask_chat_history_seen_${activeChat.id}`);
            return !dismissed;
        } catch {
            return false;
        }
    });

    // Mobile view state: show thread or list (< 820px)
    const [showMobileThread, setShowMobileThread] = useState(Boolean(activeChat));

    // Group chat name & photo customization
    const [isEditingGroupName, setIsEditingGroupName] = useState(false);
    const [groupNameInput, setGroupNameInput] = useState(activeChat?.title || '');
    const [isSavingGroupSettings, setIsSavingGroupSettings] = useState(false);
    const [isUploadingChatAvatar, setIsUploadingChatAvatar] = useState(false);
    const chatAvatarInputRef = useRef<HTMLInputElement | null>(null);

    // Messenger-style Accordion sections state for Pane 3 (Details Panel)
    const [openSections, setOpenSections] = useState<Record<string, boolean>>({
        info: false,
        customize: false,
        members: true,
        files: false,
        tasks: false,
        privacy: false,
    });

    const toggleSection = (section: string) => {
        setOpenSections((prev) => ({
            ...prev,
            [section]: !prev[section],
        }));
    };

    // In-chat search state
    const [isChatSearchOpen, setIsChatSearchOpen] = useState(false);
    const [chatSearchTerm, setChatSearchTerm] = useState('');

    useEffect(() => {
        setIsEditingGroupName(false);
        setGroupNameInput(activeChat?.title || '');
    }, [activeChat?.id, activeChat?.title]);

    const handleSaveGroupName = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeChat || isSavingGroupSettings) return;
        setIsSavingGroupSettings(true);
        try {
            await axios.patch(`/chat/${activeChat.id}/settings`, {
                name: groupNameInput.trim() || null,
            });
            setIsEditingGroupName(false);
            router.reload({
                only: ['activeChat', 'activeConversation', 'eventConversations', 'allEventConversations'],
            });
        } catch (err) {
            console.error('Failed to update group chat name:', err);
        } finally {
            setIsSavingGroupSettings(false);
        }
    };

    const handleUploadChatAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !activeChat || isUploadingChatAvatar) return;
        setIsUploadingChatAvatar(true);
        const formData = new FormData();
        formData.append('avatar', file);
        try {
            const res = await axios.post(`/chat/${activeChat.id}/avatar`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            if (res.data?.avatar_url) {
                setActiveChat((prev) =>
                    prev ? { ...prev, avatar_url: res.data.avatar_url } : prev
                );
            }
            router.reload({
                only: ['activeChat', 'activeConversation', 'eventConversations', 'allEventConversations'],
            });
        } catch (err) {
            console.error('Failed to upload group chat photo:', err);
        } finally {
            setIsUploadingChatAvatar(false);
            e.target.value = '';
        }
    };

    const handleRemoveChatAvatar = async () => {
        if (!activeChat || isUploadingChatAvatar) return;
        setIsUploadingChatAvatar(true);
        try {
            await axios.delete(`/chat/${activeChat.id}/avatar`);
            setActiveChat((prev) => (prev ? { ...prev, avatar_url: null } : prev));
            router.reload({
                only: ['activeChat', 'activeConversation', 'eventConversations', 'allEventConversations'],
            });
        } catch (err) {
            console.error('Failed to remove group chat photo:', err);
        } finally {
            setIsUploadingChatAvatar(false);
        }
    };

    // Scroll state for "New messages" pill
    const [hasUnreadBelow, setHasUnreadBelow] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement | null>(null);
    const messagesContainerRef = useRef<HTMLDivElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);

    // Track read receipts per conversation to prevent duplicate / concurrent requests
    const inFlightChatIdsRef = useRef<Set<number>>(new Set());
    const lastConfirmedReadMapRef = useRef<Map<number, number>>(new Map());
    const pendingReadMapRef = useRef<Map<number, number>>(new Map());
    const activeChatIdRef = useRef<number | null>(activeChat?.id ?? null);

    // Real-time typing indicators state
    const [typingUsers, setTypingUsers] = useState<Record<number, { name: string; timeout: ReturnType<typeof setTimeout> }>>({});
    const lastTypingWhisperRef = useRef<number>(0);
    const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Online presence tracking state (tracks real-time online members)
    const [onlineUserIds, setOnlineUserIds] = useState<Set<number>>(() => {
        const ids = new Set<number>();
        if (currentUserId) {
            ids.add(Number(currentUserId));
        }
        (activeChat?.participants || []).forEach((p) => {
            if (p.is_online) {
                ids.add(Number(p.id));
            }
        });
        return ids;
    });

    useEffect(() => {
        setOnlineUserIds((prev) => {
            const next = new Set<number>();
            if (currentUserId) {
                next.add(Number(currentUserId));
            }
            (activeChat?.participants || []).forEach((p) => {
                if (p.is_online || prev.has(Number(p.id))) {
                    next.add(Number(p.id));
                }
            });
            return next;
        });
    }, [activeChat?.id, activeChat?.participants, currentUserId]);

    const currentUserName = page.props.auth?.user?.name ?? 'Someone';

    // Broadcast typing state via secure authenticated HTTP endpoint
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

    const connectionStatus = useConnectionStatus();
    const isWsConnected = connectionStatus === 'connected';

    // Sync incoming props (only update lists when server explicitly delivers them)
    useEffect(() => {
        if (propChats !== undefined) {
            setChats(propChats);
        } else if (propConversations !== undefined) {
            setChats(propConversations);
        }
    }, [propChats, propConversations]);

    useEffect(() => {
        if (propArchivedChats !== undefined) {
            setArchivedChats(propArchivedChats);
        }
    }, [propArchivedChats]);

    useEffect(() => {
        if (propCurrentProject !== undefined) {
            setCurrentProject(propCurrentProject);
        }
    }, [propCurrentProject]);

    useEffect(() => {
        if (propUserProjects !== undefined) {
            setUserProjects(propUserProjects);
        }
    }, [propUserProjects]);

    useEffect(() => {
        if (propEventConversations !== undefined) {
            setEventConversations(propEventConversations);
        }
    }, [propEventConversations]);

    useEffect(() => {
        if (propAllEventConversations !== undefined) {
            setAllEventConversations(propAllEventConversations);
        }
    }, [propAllEventConversations]);

    useEffect(() => {
        if (propActiveChat !== undefined || propActiveConversation !== undefined) {
            setActiveChat(propActiveChat ?? propActiveConversation ?? null);
        }
    }, [propActiveChat, propActiveConversation]);

    // Computed total unread count across all events & three tiers
    const totalUnreadCount = useMemo(() => {
        if (allEventConversations && allEventConversations.length > 0) {
            let count = 0;
            const seenDirectIds = new Set<number>();
            allEventConversations.forEach((entry) => {
                const group = entry.conversations;
                if (group?.event_chat) {
                    count += group.event_chat.unread_count || 0;
                }
                (group?.committee_chats || []).forEach((c) => {
                    count += c.unread_count || 0;
                });
                (group?.direct_chats || []).forEach((c) => {
                    if (!seenDirectIds.has(c.id)) {
                        seenDirectIds.add(c.id);
                        count += c.unread_count || 0;
                    }
                });
            });
            return count;
        }
        if (!eventConversations) return propTotalUnread;
        let count = 0;
        if (eventConversations.event_chat) {
            count += eventConversations.event_chat.unread_count || 0;
        }
        (eventConversations.committee_chats || []).forEach((c) => {
            count += c.unread_count || 0;
        });
        (eventConversations.direct_chats || []).forEach((c) => {
            count += c.unread_count || 0;
        });
        return count;
    }, [allEventConversations, eventConversations, propTotalUnread]);

    useEffect(() => {
        setMessages(initialMessages);
        if (activeChat) {
            setParticipants(activeChat.participants ?? []);
            setIsPinned(activeChat.is_pinned ?? false);
            setIsMuted(activeChat.is_muted ?? false);
            setShowMobileThread(true);
            setIsAccessRevoked(false);

            try {
                const dismissed = localStorage.getItem(`itask_chat_history_seen_${activeChat.id}`);
                setShowHistoryNotice(!dismissed);
            } catch {
                setShowHistoryNotice(false);
            }
        }
    }, [initialMessages, activeChat?.id]);

    // Lock page scroll so only internal panes scroll
    useEffect(() => {
        const originalOverflow = document.body.style.overflow;
        const originalHeight = document.body.style.height;
        document.body.style.overflow = 'hidden';
        document.body.style.height = '100vh';

        return () => {
            document.body.style.overflow = originalOverflow;
            document.body.style.height = originalHeight;
        };
    }, []);

    // Dismiss history notice
    const handleDismissHistoryNotice = () => {
        if (!activeChat) return;
        try {
            localStorage.setItem(`itask_chat_history_seen_${activeChat.id}`, 'true');
        } catch {}
        setShowHistoryNotice(false);
    };

    // Scroll to bottom on initial load or chat switch (scoped to messages container only)
    useEffect(() => {
        if (messagesContainerRef.current) {
            messagesContainerRef.current.scrollTo({
                top: messagesContainerRef.current.scrollHeight,
                behavior: 'auto',
            });
            setHasUnreadBelow(false);
        }
    }, [activeChat?.id]);

    // Handle scroll in chat thread
    const handleScroll = () => {
        if (!messagesContainerRef.current) return;
        const { scrollTop, scrollHeight, clientHeight } = messagesContainerRef.current;
        const distanceToBottom = scrollHeight - scrollTop - clientHeight;
        if (distanceToBottom > 120) {
            // User scrolled up
        } else {
            setHasUnreadBelow(false);
        }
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

    // Mark messages as read in real-time with per-conversation coordination
    const markMessageAsRead = useCallback(
        (messageId: number, targetChatIdParam?: number) => {
            const targetChatId = targetChatIdParam ?? activeChat?.id;
            if (!targetChatId) return;
            if (document.visibilityState !== 'visible') return;

            // Value tracking: do not dispatch if already confirmed as read
            const lastConfirmed = lastConfirmedReadMapRef.current.get(targetChatId);
            if (lastConfirmed !== undefined && lastConfirmed >= messageId) return;

            // In-flight request tracking: do not dispatch duplicate concurrent request for this conversation
            if (inFlightChatIdsRef.current.has(targetChatId)) {
                const currentPending = pendingReadMapRef.current.get(targetChatId) ?? 0;
                if (messageId > currentPending) {
                    pendingReadMapRef.current.set(targetChatId, messageId);
                }
                return;
            }

            inFlightChatIdsRef.current.add(targetChatId);

            axios.post(`/chat/${targetChatId}/read`, {
                last_read_message_id: messageId,
            }, {
                headers: getCsrfHeader(),
            })
                .then((res) => {
                    const data = res.data;
                    if (data?.success) {
                        const savedId = (typeof data.last_read_message_id === 'number')
                            ? data.last_read_message_id
                            : messageId;
                        lastConfirmedReadMapRef.current.set(targetChatId, savedId);

                        // Decrement unread count locally for this specific chat
                        setChats((prev) =>
                            prev.map((c) =>
                                c.id === targetChatId ? { ...c, unread_count: 0 } : c
                            )
                        );
                        setAllEventConversations((prev) =>
                            prev.map((entry) => ({
                                ...entry,
                                conversations: {
                                    ...entry.conversations,
                                    event_chat: entry.conversations.event_chat?.id === targetChatId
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

                        // Only update active participants if this chat is STILL the active chat
                        if (activeChatIdRef.current === targetChatId) {
                            setParticipants((prev) =>
                                prev.map((p) =>
                                    p.id === currentUserId
                                        ? {
                                              ...p,
                                              last_read_message_id: savedId,
                                              last_read_at: data.read_at,
                                          }
                                        : p
                                )
                            );
                        }
                    }
                })
                .catch(() => {
                    // Do not mark as confirmed on failure so subsequent interactions can retry
                })
                .finally(() => {
                    inFlightChatIdsRef.current.delete(targetChatId);

                    // If a newer message arrived while this request was in flight, dispatch it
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
        [activeChat?.id, currentUserId]
    );

    // Synchronize active chat ID ref and seed confirmed read map from active chat participants
    useEffect(() => {
        activeChatIdRef.current = activeChat?.id ?? null;
        if (activeChat?.id && activeChat.participants) {
            const currentUserPart = activeChat.participants.find((p) => p.id === currentUserId);
            if (currentUserPart?.last_read_message_id != null) {
                const prev = lastConfirmedReadMapRef.current.get(activeChat.id) ?? 0;
                if (currentUserPart.last_read_message_id > prev) {
                    lastConfirmedReadMapRef.current.set(activeChat.id, currentUserPart.last_read_message_id);
                }
            }
        }
    }, [activeChat?.id, activeChat?.participants, currentUserId]);

    // Auto-mark latest message as read when active chat is mounted or updated
    useEffect(() => {
        if (!activeChat || messages.length === 0) return;
        const latestMsg = messages[messages.length - 1];
        if (latestMsg && !latestMsg.is_deleted) {
            markMessageAsRead(latestMsg.id);
        }
    }, [activeChat?.id, messages, markMessageAsRead]);

    // Re-verify and send read receipt when tab is focused or returns to visible
    useEffect(() => {
        const handleFocusOrVisible = () => {
            if (!activeChat || messages.length === 0) return;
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
    }, [activeChat?.id, messages, markMessageAsRead]);

    // Reset typing state on chat change
    useEffect(() => {
        setTypingUsers({});
    }, [activeChat?.id]);

    // Typing label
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

        // 1. Message Sent (Appends to active thread and updates sidebar preview)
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
                } else {
                    if (messagesContainerRef.current) {
                        const { scrollTop, scrollHeight, clientHeight } = messagesContainerRef.current;
                        const distanceToBottom = scrollHeight - scrollTop - clientHeight;
                        if (distanceToBottom > 120) {
                            setHasUnreadBelow(true);
                        } else {
                            setTimeout(() => scrollToBottom('smooth'), 50);
                            markMessageAsRead(data.id);
                        }
                    }
                }

                // Clear typing indicator for the message author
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

            // Update conversation list preview & unread count
            const applyMessageToGroup = (group: EventConversationsGroup): EventConversationsGroup => {
                const previewText = data.body || (data.attachment_name ? `Shared file: ${data.attachment_name}` : 'New message');
                const updateChatList = (list: any[]) =>
                    list.map((c) =>
                        c.id === incomingChatId
                            ? {
                                  ...c,
                                  unread_count: incomingChatId === activeChatIdRef.current || isMine ? 0 : (c.unread_count || 0) + 1,
                                  preview: previewText,
                                  preview_time: data.created_at,
                                  updated_at: data.created_at,
                              }
                            : c
                    );

                return {
                    ...group,
                    event_chat: group.event_chat && group.event_chat.id === incomingChatId
                        ? {
                              ...group.event_chat,
                              unread_count: incomingChatId === activeChatIdRef.current || isMine ? 0 : (group.event_chat.unread_count || 0) + 1,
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

        // 2. Dynamic Access Revocation broadcast on user channel
        userCh.listen('.ConversationAccessRevoked', (data: any) => {
            const revokedChatId = Number(data.chat_id ?? data.conversation_id);
            if (!revokedChatId) return;

            if (activeChatIdRef.current === revokedChatId) {
                setIsAccessRevoked(true);
                setRevocationNotice(data.reason === 'designation_revoked'
                    ? 'Your role or committee designation for this conversation has ended.'
                    : (data.reason || 'Your access to this conversation was revoked.'));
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

        // 3. Message Moderation: Deleted
        userCh.listen('.MessageDeleted', (data: any) => {
            const targetChatId = Number(data.chat_id ?? data.conversation_id);
            if (targetChatId === activeChatIdRef.current) {
                setMessages((prev) =>
                    prev.map((m) =>
                        m.id === data.message_id
                            ? { ...m, is_deleted: true, body: '' }
                            : m
                    )
                );
            }
        });

        // 4. Message Moderation: Restored
        userCh.listen('.MessageRestored', (data: any) => {
            const targetChatId = Number(data.chat_id ?? data.conversation_id);
            if (targetChatId === activeChatIdRef.current) {
                setMessages((prev) =>
                    prev.map((m) =>
                        m.id === data.id
                            ? {
                                  ...m,
                                  is_deleted: false,
                                  body: data.body,
                                  sender: data.sender || m.sender,
                              }
                            : m
                    )
                );
            }
        });

        // 5. Typing Indicator via User Channel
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
                if (next[senderId]?.timeout) {
                    clearTimeout(next[senderId].timeout);
                }

                if (isTyping) {
                    const timeout = setTimeout(() => {
                        setTypingUsers((curr) => {
                            const updated = { ...curr };
                            delete updated[senderId];
                            return updated;
                        });
                    }, 3500);

                    next[senderId] = {
                        name: senderName,
                        timeout,
                    };
                } else {
                    delete next[senderId];
                }

                return next;
            });
        });

        // 6. Read Receipts via User Channel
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

    // Resilient fallback sync if websocket disconnected or reconnecting
    useEffect(() => {
        if (!activeChat || isWsConnected) {
            return;
        }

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

            // Guard against stale triggers, concurrent polling, chat switch, or hidden tab
            if (!isMounted || isPolling || activeChat.id !== activeChatId) return;
            if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
                return;
            }

            isPolling = true;
            abortController = new AbortController();

            try {
                const res = await axios.get(`/chat/${targetProjectId}`, {
                    signal: abortController.signal,
                    headers: {
                        Accept: 'application/json',
                        ...getCsrfHeader(),
                    },
                });

                // Ignore response if unmounted or conversation switched while request was in-flight
                if (!isMounted || activeChat.id !== activeChatId) {
                    return;
                }

                const data = res.data;
                if (data?.messages && Array.isArray(data.messages)) {
                    setMessages(data.messages);
                }
                if (data?.active_chat?.participants) {
                    setParticipants(data.active_chat.participants);
                }
                if (data?.chats) {
                    setChats(data.chats);
                }
            } catch (e: any) {
                // If request was canceled (chat switch, unmount, or navigation), ignore quietly
                if (axios.isCancel(e) || e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED' || !isMounted) {
                    return;
                }
                // Handle genuine polling errors without full-page reloads or user disruption
                console.debug('[Chat Fallback Poll] Poll request failed:', e?.message || e);
            } finally {
                isPolling = false;
                abortController = null;

                // Schedule next poll strictly after this one settles, if conditions still hold
                if (isMounted && activeChat.id === activeChatId && !isWsConnected) {
                    if (typeof document === 'undefined' || document.visibilityState === 'visible') {
                        scheduleNextPoll(CHAT_FALLBACK_POLL_INTERVAL_MS);
                    }
                }
            }
        };

        // Visibility listener: pause polling when tab is hidden, resume when visible
        const handleVisibilityChange = () => {
            if (!isMounted || isWsConnected) return;

            if (document.visibilityState === 'visible') {
                if (!isPolling && timeoutId === null) {
                    scheduleNextPoll(500);
                }
            } else {
                if (timeoutId !== null) {
                    clearTimeout(timeoutId);
                    timeoutId = null;
                }
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);

        // Schedule initial fallback request (1.5s initial check if disconnected, then regular interval)
        scheduleNextPoll(1500);

        return () => {
            isMounted = false;
            if (timeoutId !== null) {
                clearTimeout(timeoutId);
                timeoutId = null;
            }
            if (abortController) {
                abortController.abort();
                abortController = null;
            }
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [activeChat?.id, activeChat?.project_id, isWsConnected]);

    // Filter conversations list for backwards compatibility
    const filteredChats = useMemo(() => {
        return chats.filter((chat) => {
            const matchesSearch =
                (chat.title || '').toLowerCase().includes((searchQuery || '').toLowerCase()) ||
                Boolean(chat.preview && chat.preview.toLowerCase().includes((searchQuery || '').toLowerCase()));

            if (!matchesSearch) return false;

            if (filterTab === 'unread') return chat.unread_count > 0;
            if (filterTab === 'pinned') return chat.is_pinned;
            return true;
        });
    }, [chats, searchQuery, filterTab]);

    // Switch event from sidebar dropdown
    const handleSelectEvent = async (projectId: number | string) => {
        const pid = Number(projectId);
        const selected = userProjects.find((p) => Number(p.id) === pid);
        if (selected) {
            setCurrentProject(selected);
        }
        setIsSwitchingChat(true);

        try {
            const group = await api.chat.getConversations(pid);
            setEventConversations(group);
            setAllEventConversations((prev) =>
                prev.map((entry) =>
                    Number(entry.project.id) === pid
                        ? { ...entry, conversations: group }
                        : entry
                )
            );

            const first = group.event_chat ?? group.committee_chats[0] ?? group.direct_chats[0] ?? null;
            if (first) {
                router.visit(`/messages/${first.id}`, {
                    only: ['activeChat', 'activeConversation', 'messages', 'projectMembers', 'eventConversations', 'allEventConversations', 'currentProject'],
                    preserveState: true,
                    preserveScroll: true,
                    onSuccess: () => {
                        setShowMobileThread(true);
                    },
                    onFinish: () => {
                        setIsSwitchingChat(false);
                    },
                });
            } else {
                setActiveChat(null);
                setMessages([]);
                setIsSwitchingChat(false);
            }
        } catch (err) {
            console.error('Failed to load conversations for event:', err);
            setIsSwitchingChat(false);
        }
    };

    // Switch conversation from three-tier sidebar item
    const handleSelectChatFromSidebar = (chat: any) => {
        if (activeChat?.id === chat.id) {
            setShowMobileThread(true);
            return;
        }

        switchingProjectIdRef.current = chat.id;
        setIsSwitchingChat(true);

        // Reset conversation-specific drafts & transient UI states
        setMessageText('');
        if (textareaRef.current) {
            textareaRef.current.style.height = '36px';
            textareaRef.current.style.overflowY = 'hidden';
        }
        setSelectedFile(null);
        setSendError(null);
        setMentionFilter(null);
        setMentionCursorIndex(-1);
        setUndoMessageId(null);
        setOpenMenuMessageId(null);
        setIsAccessRevoked(false);
        setRevocationNotice(null);

        router.visit(`/messages/${chat.id}`, {
            only: ['activeChat', 'activeConversation', 'messages', 'projectMembers', 'eventConversations', 'allEventConversations', 'currentProject'],
            preserveState: true,
            preserveScroll: true,
            onSuccess: () => {
                setShowMobileThread(true);
            },
            onFinish: () => {
                setIsSwitchingChat(false);
                switchingProjectIdRef.current = null;
            },
        });
    };

    // Provision new direct message from modal
    const handleDirectUserSelect = async (user: EligibleDirectUser) => {
        if (!currentProject) return;
        try {
            const res = await api.chat.provisionDirectChat(currentProject.id, user.id);
            const newChat = res.chat;
            setIsDirectModalOpen(false);

            const group = await api.chat.getConversations(Number(currentProject.id));
            setEventConversations(group);
            setAllEventConversations((prev) =>
                prev.map((entry) =>
                    Number(entry.project.id) === Number(currentProject.id)
                        ? { ...entry, conversations: group }
                        : entry
                )
            );

            if (newChat?.id) {
                handleSelectChatFromSidebar({
                    id: newChat.id,
                    chat_id: newChat.id,
                    project_id: Number(currentProject.id),
                    title: user.name,
                    name: user.name,
                    type: 'project',
                    is_archived: false,
                    is_pinned: false,
                    is_muted: false,
                    member_count: 2,
                    unread_count: 0,
                    preview: 'Direct message created.',
                    updated_at: new Date().toISOString(),
                });
            }
        } catch (err: any) {
            console.error('Failed to start direct message:', err);
        }
    };

    // Backward-compat handleSelectChat
    const handleSelectChat = (projectId: number) => {
        handleSelectEvent(projectId);
    };

    // Send message (Instant optimistic dispatch without loading screen)
    const handleSendMessage = async (customBody?: string) => {
        if (!activeChat || activeChat.is_archived) return;
        const bodyToSend = customBody ?? messageText;
        if (!bodyToSend.trim() && !selectedFile) return;

        if (typingTimeoutRef.current) {
            clearTimeout(typingTimeoutRef.current);
        }
        sendTypingWhisper(false);

        const currentFile = selectedFile;
        const tempId = -Date.now();

        // 1. Instantly append message to local UI state (0ms latency feel)
        const optimisticMsg: MessageItem = {
            id: tempId,
            chat_id: activeChat.id,
            conversation_id: activeChat.id,
            sender_id: currentUserId,
            type: currentFile ? 'file' : 'text',
            body: bodyToSend.trim(),
            attachment_name: currentFile?.name,
            attachment_size: currentFile?.size,
            attachment_type: currentFile?.type,
            created_at: new Date().toISOString(),
            sender: {
                id: currentUserId,
                name: currentUserName,
                email: page.props.auth?.user?.email ?? '',
            },
            is_deleted: false,
        };

        setMessages((prev) => [...prev, optimisticMsg]);

        // 2. Instantly update chat list preview
        setChats((prev) =>
            prev.map((c) =>
                c.id === activeChat.id
                    ? {
                          ...c,
                          preview: bodyToSend.trim() || (currentFile ? `Shared file: ${currentFile.name}` : 'New message'),
                          preview_time: new Date().toISOString(),
                          updated_at: new Date().toISOString(),
                      }
                    : c
            )
        );

        // 3. Instantly clear composer inputs and anchor scroll to bottom
        setMessageText('');
        if (textareaRef.current) {
            textareaRef.current.style.height = '36px';
            textareaRef.current.style.overflowY = 'hidden';
        }
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        setTimeout(() => scrollToBottom('smooth'), 10);
        setSendError(null);

        // 4. Send in background via axios (automatic XSRF cookie handling, multipart boundary, resilient credentials)
        const formData = new FormData();
        if (bodyToSend.trim()) {
            formData.append('body', bodyToSend.trim());
        }
        if (currentFile) {
            formData.append('file', currentFile);
        }

        try {
            const res = await axios.post(`/chat/${activeChat.id}/messages`, formData, {
                headers: getCsrfHeader(),
            });
            const data = res.data;

            // Reconcile optimistic message with real server ID
            setMessages((prev) =>
                prev.map((m) =>
                    m.id === tempId
                        ? {
                              ...m,
                              id: data.id,
                              chat_id: data.chat_id || m.chat_id,
                              created_at: data.created_at || m.created_at,
                              attachment_path: data.attachment_path || m.attachment_path,
                              attachment_name: data.attachment_name || m.attachment_name,
                              attachment_type: data.attachment_type || m.attachment_type,
                              attachment_size: data.attachment_size || m.attachment_size,
                          }
                        : m
                )
            );
            setFailedMessageText('');
            setSendError(null);
        } catch (err: any) {
            console.error('Failed to send message:', err);
            const serverMessage =
                err.response?.data?.message ||
                (err.response?.data?.errors ? Object.values(err.response.data.errors).flat().join(' ') : null) ||
                err.message;
            setSendError(
                serverMessage && typeof serverMessage === 'string'
                    ? serverMessage
                    : 'Failed to send message. Please check your connection and try again.'
            );
            setFailedMessageText(bodyToSend);
            // Remove optimistic message so phantom messages don't confuse user
            setMessages((prev) => prev.filter((m) => m.id !== tempId));
            // Restore text and file to composer so nothing is lost
            setMessageText(bodyToSend);
            if (currentFile) setSelectedFile(currentFile);
        }
    };

    // Auto-adjust composer textarea height to fit content (expanding dynamically like Messenger)
    const adjustTextareaHeight = useCallback(() => {
        const textarea = textareaRef.current;
        if (!textarea) return;

        // Reset to auto first so scrollHeight accurately recalculates when text shrinks
        textarea.style.height = 'auto';

        const minHeight = 36;
        const maxHeight = 180;
        const scrollHeight = textarea.scrollHeight;

        if (scrollHeight > maxHeight) {
            textarea.style.height = `${maxHeight}px`;
            textarea.style.overflowY = 'auto';
        } else {
            textarea.style.height = `${Math.max(scrollHeight, minHeight)}px`;
            textarea.style.overflowY = 'hidden';
        }
    }, []);

    // Sync textarea height whenever messageText changes
    useEffect(() => {
        adjustTextareaHeight();
    }, [messageText, adjustTextareaHeight]);

    // Typing whisper trigger
    const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const val = e.target.value;
        setMessageText(val);

        // Immediate synchronous resize on every keystroke
        const textarea = e.target;
        textarea.style.height = 'auto';
        const minHeight = 36;
        const maxHeight = 180;
        const scrollHeight = textarea.scrollHeight;
        if (scrollHeight > maxHeight) {
            textarea.style.height = `${maxHeight}px`;
            textarea.style.overflowY = 'auto';
        } else {
            textarea.style.height = `${Math.max(scrollHeight, minHeight)}px`;
            textarea.style.overflowY = 'hidden';
        }

        // Check for @ mention trigger
        const cursorPos = e.target.selectionStart;
        const textBeforeCursor = val.slice(0, cursorPos);
        const lastAt = textBeforeCursor.lastIndexOf('@');

        if (lastAt !== -1 && (lastAt === 0 || /\s/.test(textBeforeCursor[lastAt - 1]))) {
            const query = textBeforeCursor.slice(lastAt + 1);
            if (!/\s/.test(query)) {
                setMentionFilter(query.toLowerCase());
                setMentionCursorIndex(lastAt);
                setSelectedMentionIndex(0);
            } else {
                setMentionFilter(null);
            }
        } else {
            setMentionFilter(null);
        }

        // Throttle typing whispers
        const now = Date.now();
        if (val.trim() === '') {
            if (typingTimeoutRef.current) {
                clearTimeout(typingTimeoutRef.current);
            }
            sendTypingWhisper(false);
        } else {
            if (now - lastTypingWhisperRef.current > 1200) {
                lastTypingWhisperRef.current = now;
                sendTypingWhisper(true);
            }

            if (typingTimeoutRef.current) {
                clearTimeout(typingTimeoutRef.current);
            }
            typingTimeoutRef.current = setTimeout(() => {
                sendTypingWhisper(false);
            }, 2500);
        }
    };

    // Filter members and role tags for @mentions (current event participants)
    const mentionSuggestions = useMemo(() => {
        if (mentionFilter === null) return [];
        const query = mentionFilter.toLowerCase();

        return (propProjectMembers || []).filter((m: any) =>
            (m.name && m.name.toLowerCase().includes(query)) ||
            (m.role && m.role.toLowerCase().includes(query)) ||
            (m.role_label && m.role_label.toLowerCase().includes(query)) ||
            (m.committee_name && m.committee_name.toLowerCase().includes(query))
        );
    }, [mentionFilter, propProjectMembers]);

    const handleSelectMention = (tagString: string) => {
        if (mentionCursorIndex === -1) return;
        const before = messageText.slice(0, mentionCursorIndex);
        const after = messageText.slice(mentionCursorIndex + (mentionFilter?.length ?? 0) + 1);
        const newText = `${before}@${tagString} ${after}`;
        setMessageText(newText);
        setMentionFilter(null);
        textareaRef.current?.focus();
    };

    // Toggle Pin
    const handleTogglePin = async () => {
        if (!activeChat) return;
        try {
            const res = await axios.post(`/chat/${activeChat.id}/pin`, {}, {
                headers: getCsrfHeader(),
            });
            const data = res.data;
            if (data?.success) {
                setIsPinned(data.is_pinned);
                setChats((prev) =>
                    prev.map((c) =>
                        c.id === activeChat.id ? { ...c, is_pinned: data.is_pinned } : c
                    )
                );
            }
        } catch (e) {
            console.error('Failed to toggle pin:', e);
        }
    };

    // Toggle Mute
    const handleToggleMute = async () => {
        if (!activeChat) return;
        try {
            const res = await axios.post(`/chat/${activeChat.id}/mute`, {}, {
                headers: getCsrfHeader(),
            });
            const data = res.data;
            if (data?.success) {
                setIsMuted(data.is_muted);
                setChats((prev) =>
                    prev.map((c) =>
                        c.id === activeChat.id ? { ...c, is_muted: data.is_muted } : c
                    )
                );
            }
        } catch (e) {
            console.error('Failed to toggle mute:', e);
        }
    };

    // Soft delete message
    const handleConfirmDeleteMessage = async () => {
        if (!messagePendingDelete || !activeChat) return;
        const msgId = messagePendingDelete.id;
        setIsDeletingMessage(true);

        try {
            const res = await axios.post(`/chat/${activeChat.id}/messages/${msgId}/delete`, {}, {
                headers: getCsrfHeader(),
            });

            if (res.data?.success) {
                // Replace message with tombstone locally
                setMessages((prev) =>
                    prev.map((m) =>
                        m.id === msgId ? { ...m, is_deleted: true, body: '' } : m
                    )
                );

                setMessagePendingDelete(null);
                setIsDeletingMessage(false);
                setUndoMessageId(msgId);
            }
        } catch (err: any) {
            console.error('Failed to delete message:', err);
            setIsDeletingMessage(false);
            const msg = err.response?.data?.message || 'Failed to delete message. Please try again.';
            alert(msg);
        }
    };

    // Undo delete flow (5 seconds)
    const handleUndoDelete = async (msgId: number) => {
        if (!activeChat) return;
        try {
            const res = await axios.post(`/chat/${activeChat.id}/messages/${msgId}/restore`, {}, {
                headers: getCsrfHeader(),
            });

            if (res.data?.success) {
                setUndoMessageId(null);
                setMessages((prev) =>
                    prev.map((m) =>
                        m.id === msgId ? { ...m, is_deleted: false } : m
                    )
                );
                router.reload({ only: ['messages'] });
            }
        } catch (err: any) {
            console.error('Failed to restore message:', err);
            const msg = err.response?.data?.message || 'Failed to restore message.';
            alert(msg);
        }
    };

    // Filter messages if in-chat search is active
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

    // Grouping logic: consecutive messages within 5 minutes (Section 3 Spacing Scale)
    const messageGroups = useMemo(() => {
        const groups: Array<{
            id: string;
            dateDivider?: string;
            isSystem: boolean;
            senderId?: number | null;
            sender?: MessageSender | null;
            items: MessageItem[];
        }> = [];

        let lastDateStr = '';

        filteredMessages.forEach((msg, idx) => {
            const msgDate = new Date(msg.created_at);
            const dateStr = msgDate.toLocaleDateString([], {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
            });

            // Date divider check
            let dateDivider: string | undefined = undefined;
            if (dateStr !== lastDateStr) {
                const now = new Date();
                const isToday = now.toDateString() === msgDate.toDateString();
                const yesterday = new Date(now);
                yesterday.setDate(now.getDate() - 1);
                const isYesterday = yesterday.toDateString() === msgDate.toDateString();

                dateDivider = isToday ? 'Today' : isYesterday ? 'Yesterday' : dateStr;
                lastDateStr = dateStr;
            }

            const isSystem = msg.type === 'system' || msg.sender_id === null || !msg.sender_id;

            // If system message, always standalone centered group
            if (isSystem) {
                groups.push({
                    id: `sys-${msg.id}`,
                    dateDivider,
                    isSystem: true,
                    senderId: null,
                    sender: null,
                    items: [msg],
                });
                return;
            }

            const prevGroup = groups.length > 0 ? groups[groups.length - 1] : null;
            const canGroup =
                prevGroup &&
                !prevGroup.isSystem &&
                prevGroup.senderId !== null &&
                msg.sender_id !== null &&
                Number(prevGroup.senderId) === Number(msg.sender_id) &&
                !dateDivider;

            if (canGroup) {
                const prevLastMsg = prevGroup.items[prevGroup.items.length - 1];
                const diffMs =
                    new Date(msg.created_at).getTime() - new Date(prevLastMsg.created_at).getTime();
                // 5-minute threshold
                if (diffMs <= 5 * 60 * 1000) {
                    prevGroup.items.push(msg);
                    return;
                }
            }

            groups.push({
                id: `group-${msg.id}`,
                dateDivider,
                isSystem: false,
                senderId: msg.sender_id,
                sender: msg.sender,
                items: [msg],
            });
        });

        return groups;
    }, [filteredMessages]);

    // Find the very latest message sent by current user to display read receipts
    const myLatestMessageId = useMemo(() => {
        if (currentUserIdNum === null) return null;
        for (let i = messages.length - 1; i >= 0; i--) {
            if (messages[i].sender_id !== null && Number(messages[i].sender_id) === currentUserIdNum && !messages[i].is_deleted) {
                return messages[i].id;
            }
        }
        return null;
    }, [messages, currentUserIdNum]);

    return (
        <AppLayout hidePageHeadingBanner={true} pageKey="messages">
            <Head title={activeChat ? `${activeChat.title} — Chat` : 'Messages — ITASK'} />

            {/* ══ Full-Width Unified Messages Layout (Scoped under .messaging-root) ════ */}
            <div className="messaging-root messaging-shell w-full h-full min-h-0 flex overflow-hidden bg-[color:var(--card)]">

                {/* ─────────────────────────────────────────────────────────────
                   PANE 1: CONVERSATION SIDEBAR (Three-Tier FR13 Navigation)
                   ───────────────────────────────────────────────────────────── */}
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
                    isLoading={isSwitchingChat}
                />

                    {/* ─────────────────────────────────────────────────────────────
                       PANE 2: CHAT THREAD (flexible, scrollable)
                       ───────────────────────────────────────────────────────────── */}
                    <div
                        className={`msg-pane-thread min-w-0 flex flex-col h-full bg-[color:var(--card)] relative overflow-hidden ${
                            showMobileThread ? 'flex' : 'hidden md:flex'
                        }`}
                        aria-label="Chat thread"
                    >
                        {/* Conversation Switching Loading Overlay */}
                        {isSwitchingChat && (
                            <div className="absolute inset-0 bg-[color:var(--card)]/60 backdrop-blur-[1px] flex items-center justify-center z-30 pointer-events-none transition-opacity duration-150">
                                <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-[color:var(--surface)] border border-[color:var(--border)] shadow-md text-xs font-semibold text-[color:var(--text)]">
                                    <Loader2 className="w-4 h-4 animate-spin text-[color:var(--primary)]" />
                                    <span>Loading conversation...</span>
                                </div>
                            </div>
                        )}
                        {/* Access Revoked Overlay State (Requirement 1.2) */}
                        {isAccessRevoked ? (
                            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4 bg-[color:var(--card)] animate-backdrop-in">
                                <div className="w-14 h-14 rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center">
                                    <Shield className="w-7 h-7" />
                                </div>
                                <div className="space-y-1.5 max-w-sm">
                                    <h2 className="text-lg font-black text-[color:var(--text)]">
                                        This chat isn't available
                                    </h2>
                                    <p className="text-xs text-[color:var(--muted)] leading-relaxed">
                                        {revocationNotice || 'You may have been removed from the event, or your committee designation changed.'}
                                    </p>
                                </div>
                                <Button
                                    variant="primary"
                                    onClick={() => router.visit('/messages')}
                                    className="px-4 py-2 rounded-xl font-bold bg-[color:var(--primary-btn)] hover:bg-[color:var(--primary-btn-hover)] text-white shadow-xs msg-interactive"
                                >
                                    Back to Messages
                                </Button>
                            </div>
                        ) : activeChat ? (
                            <>
                                {/* ── Group Thread Header ── */}
                                <div className="h-16 px-4 border-b border-[color:var(--border)] flex items-center justify-between gap-3 shrink-0 bg-[color:var(--card)] z-10">
                                    <div className="flex items-center gap-3 min-w-0">
                                        {/* Mobile Back Button (≥40px touch target) */}
                                        <button
                                            type="button"
                                            onClick={() => setShowMobileThread(false)}
                                            className="msg-mobile-back-btn md:hidden msg-touch-target p-1.5 rounded-xl hover:bg-[color:var(--soft-surface)] text-[color:var(--text)] cursor-pointer msg-interactive"
                                            aria-label="Back to conversations"
                                        >
                                            <ArrowLeft className="w-5 h-5" />
                                        </button>

                                        {/* Type-Aware Avatar */}
                                        {activeChat.type === 'event' ? (
                                            <div className="w-10 h-10 rounded-xl bg-[color:var(--status-primary-bg)] text-[color:var(--primary)] font-extrabold flex items-center justify-center text-sm shrink-0 shadow-xs border border-[color:var(--status-primary-border)]">
                                                <Shield className="w-5 h-5" />
                                            </div>
                                        ) : activeChat.type === 'committee' ? (
                                            <div className="w-10 h-10 rounded-xl bg-[color:var(--status-primary-bg)] text-[color:var(--primary)] font-extrabold flex items-center justify-center text-sm shrink-0 shadow-xs border border-[color:var(--status-primary-border)]">
                                                <Users className="w-5 h-5" />
                                            </div>
                                        ) : activeChat.type === 'direct' ? (
                                            (() => {
                                                const directUser = activeChat.direct_user ?? participants.find((p) => p.id !== currentUserId);
                                                const isDirectOnline = directUser ? onlineUserIds.has(Number(directUser.id)) : false;
                                                return (
                                                    <div className="relative w-10 h-10 shrink-0">
                                                        <Avatar className="w-10 h-10 rounded-xl">
                                                            <AvatarFallback className="rounded-xl bg-[color:var(--soft-surface)] text-[color:var(--text)] font-extrabold text-sm border border-[color:var(--border)]">
                                                                {getInitials(directUser?.name || activeChat.title)}
                                                            </AvatarFallback>
                                                        </Avatar>
                                                        {isDirectOnline && (
                                                            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-[color:var(--card)]" />
                                                        )}
                                                    </div>
                                                );
                                            })()
                                        ) : (
                                            <div className="w-10 h-10 rounded-xl bg-[color:var(--primary)] text-white font-extrabold flex items-center justify-center text-sm shrink-0 shadow-xs">
                                                {getInitials(activeChat.title)}
                                            </div>
                                        )}

                                        {/* Type-Aware Title & Subtitle */}
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <h2 className="text-sm font-extrabold text-[color:var(--text)] truncate">
                                                    {activeChat.type === 'event'
                                                        ? 'Event Coordination'
                                                        : (activeChat.type === 'direct' && (activeChat.direct_user?.name || participants.find((p) => p.id !== currentUserId)?.name))
                                                        ? (activeChat.direct_user?.name || participants.find((p) => p.id !== currentUserId)?.name)
                                                        : activeChat.title}
                                                </h2>
                                                {activeChat.type === 'event' && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[color:var(--status-primary-bg)] text-[color:var(--primary)] border border-[color:var(--status-primary-border)] shrink-0">
                                                        Event
                                                    </span>
                                                )}
                                                {activeChat.type === 'committee' && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] shrink-0">
                                                        Committee
                                                    </span>
                                                )}
                                                {activeChat.type === 'direct' && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-500/10 text-neutral-700 dark:text-neutral-300 border border-neutral-500/20 shrink-0">
                                                        Direct
                                                    </span>
                                                )}
                                                {activeChat.is_archived && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[color:var(--status-neutral-bg)] text-[color:var(--status-neutral-text)] border border-[color:var(--status-neutral-border)] flex items-center gap-1 shrink-0">
                                                        <Lock className="w-2.5 h-2.5" />
                                                        Archived
                                                    </span>
                                                )}
                                            </div>

                                            {/* Subtitle */}
                                            {activeChat.type === 'direct' ? (
                                                (() => {
                                                    const directUser = activeChat.direct_user ?? participants.find((p) => p.id !== currentUserId);
                                                    const isDirectOnline = directUser ? onlineUserIds.has(Number(directUser.id)) : false;
                                                    return (
                                                        <div className="flex items-center gap-2 text-xs text-[color:var(--muted)]">
                                                            <span className={isDirectOnline ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-[color:var(--muted)]'}>
                                                                {isDirectOnline ? 'Active now' : 'Offline'}
                                                            </span>
                                                            {directUser?.role && <span>· {directUser.role}</span>}
                                                            {typingLabel && (
                                                                <span className="text-[11px] font-bold text-[color:var(--primary)] italic flex items-center gap-1.5 animate-modal-in">
                                                                    <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--primary)] animate-pulse shrink-0" />
                                                                    <span className="truncate max-w-[200px]">{typingLabel}</span>
                                                                </span>
                                                            )}
                                                        </div>
                                                    );
                                                })()
                                            ) : (
                                                <div className="flex items-center gap-2 text-xs text-[color:var(--muted)]">
                                                    <div className="flex -space-x-1.5 overflow-hidden items-center">
                                                        {participants.slice(0, 4).map((m) => (
                                                            <div
                                                                key={m.id}
                                                                title={m.name}
                                                                className="inline-block w-5 h-5 rounded-full ring-2 ring-[color:var(--card)] bg-[color:var(--soft-surface)] text-[color:var(--text)] text-[9px] font-black text-center leading-5 select-none shrink-0"
                                                            >
                                                                {getInitials(m.name)}
                                                            </div>
                                                        ))}
                                                        {participants.length > 4 && (
                                                            <span className="w-5 h-5 rounded-full ring-2 ring-[color:var(--card)] bg-[color:var(--soft-surface)] text-[color:var(--muted)] text-[9px] font-bold flex items-center justify-center shrink-0">
                                                                +{participants.length - 4}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {typingLabel ? (
                                                        <span className="text-[11px] font-bold text-[color:var(--primary)] italic flex items-center gap-1.5 animate-modal-in">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--primary)] animate-pulse shrink-0" />
                                                            <span className="truncate max-w-[200px]">{typingLabel}</span>
                                                        </span>
                                                    ) : (
                                                        <span>{participants.length} {activeChat.type === 'event' ? 'leaders' : 'members'}</span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Action buttons: Pin, Mute, Open Project */}
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                            type="button"
                                            onClick={handleTogglePin}
                                            aria-label={isPinned ? 'Unpin chat' : 'Pin chat'}
                                            className={`msg-touch-target p-2 rounded-xl transition-colors cursor-pointer msg-interactive ${
                                                isPinned
                                                    ? 'bg-[color:var(--status-primary-bg)] text-[color:var(--primary)]'
                                                    : 'text-[color:var(--muted)] hover:bg-[color:var(--soft-surface)] hover:text-[color:var(--text)]'
                                            }`}
                                            title={isPinned ? 'Unpin chat' : 'Pin chat'}
                                        >
                                            <Pin className="w-4 h-4" />
                                        </button>

                                        <button
                                            type="button"
                                            onClick={handleToggleMute}
                                            aria-label={isMuted ? 'Unmute chat' : 'Mute chat'}
                                            className={`msg-touch-target p-2 rounded-xl transition-colors cursor-pointer msg-interactive ${
                                                isMuted
                                                    ? 'bg-[color:var(--status-primary-bg)] text-[color:var(--primary)]'
                                                    : 'text-[color:var(--muted)] hover:bg-[color:var(--soft-surface)] hover:text-[color:var(--text)]'
                                            }`}
                                            title={isMuted ? 'Unmute notifications' : 'Mute notifications'}
                                        >
                                            {isMuted ? (
                                                <VolumeX className="w-4 h-4 text-[color:var(--primary)]" />
                                            ) : (
                                                <Volume2 className="w-4 h-4" />
                                            )}
                                        </button>

                                        <Link
                                            href={`/projects/${activeChat.project_id}`}
                                            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[color:var(--border)] text-xs font-bold text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors msg-interactive"
                                            aria-label="Open event page"
                                        >
                                            <span>Open event</span>
                                            <ExternalLink className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                        </Link>
                                    </div>
                                </div>

                                {/* In-Conversation Messenger Search Bar */}
                                {isChatSearchOpen && (
                                    <div className="px-4 py-2 bg-[color:var(--soft-surface)]/80 border-b border-[color:var(--border)] flex items-center justify-between gap-3 shrink-0 animate-modal-in">
                                        <div className="flex items-center gap-2 flex-1 min-w-0">
                                            <Search className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                                            <input
                                                type="text"
                                                value={chatSearchTerm}
                                                onChange={(e) => setChatSearchTerm(e.target.value)}
                                                placeholder="Search in conversation..."
                                                className="w-full text-xs bg-transparent text-[color:var(--text)] outline-none placeholder:text-[color:var(--muted)]"
                                                autoFocus
                                            />
                                            {chatSearchTerm && (
                                                <button
                                                    type="button"
                                                    onClick={() => setChatSearchTerm('')}
                                                    className="p-1 rounded-md text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                                >
                                                    <X className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            {chatSearchTerm && (
                                                <span className="text-[11px] text-[color:var(--muted)] font-medium tabular-nums">
                                                    {filteredMessages.length} {filteredMessages.length === 1 ? 'match' : 'matches'}
                                                </span>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsChatSearchOpen(false);
                                                    setChatSearchTerm('');
                                                }}
                                                className="text-[11px] font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                                            >
                                                Done
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Archived Read-Only Banner */}
                                {activeChat.is_archived && (
                                    <div className="bg-[color:var(--status-neutral-bg)] border-b border-[color:var(--status-neutral-border)] px-4 py-2 text-xs font-bold text-[color:var(--status-neutral-text)] flex items-center justify-center gap-2">
                                        <Lock className="w-3.5 h-3.5" />
                                        <span>This event is archived. Messages are read-only.</span>
                                    </div>
                                )}

                                {/* One-Time History Notice (Requirement 1.3) */}
                                {showHistoryNotice && (
                                    <div className="bg-[color:var(--status-primary-bg)] border-b border-[color:var(--status-primary-border)] px-4 py-2 text-xs text-[color:var(--text)] flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-2">
                                            <Sparkles className="w-3.5 h-3.5 text-[color:var(--primary)]" />
                                            <span>You can see earlier messages in this chat.</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleDismissHistoryNotice}
                                            className="text-[color:var(--muted)] hover:text-[color:var(--text)] text-[11px] font-bold underline cursor-pointer"
                                        >
                                            Dismiss
                                        </button>
                                    </div>
                                )}

                                {/* ── Thread Messages Body (4px Spacing Scale) ── */}
                                <div
                                    ref={messagesContainerRef}
                                    onScroll={handleScroll}
                                    className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4"
                                    style={{ paddingBottom: '24px' }}
                                >
                                    {messages.length === 0 ? (
                                        <div className="h-full flex flex-col items-center justify-center text-center space-y-3 p-6 text-[color:var(--muted)]">
                                            <div className="w-12 h-12 rounded-2xl bg-[color:var(--status-primary-bg)] text-[color:var(--primary)] flex items-center justify-center">
                                                <MessageSquare className="w-6 h-6" />
                                            </div>
                                            <div className="space-y-1">
                                                <p className="text-sm font-bold text-[color:var(--text)]">
                                                    No messages yet
                                                </p>
                                                <p className="text-xs text-[color:var(--muted)]">
                                                    Say hello to your team and collaborate.
                                                </p>
                                            </div>
                                        </div>
                                    ) : (
                                        messageGroups.map((group) => (
                                            <React.Fragment key={group.id}>
                                                {/* Date Divider (24px margin scale) */}
                                                {group.dateDivider && (
                                                    <div className="flex items-center justify-center my-6">
                                                        <span className="px-3.5 py-1 rounded-full text-[11px] font-bold bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)] shadow-xs select-none">
                                                            {group.dateDivider}
                                                        </span>
                                                    </div>
                                                )}

                                                {/* System Message Pill */}
                                                {group.isSystem ? (
                                                    <div className="flex justify-center my-2 animate-modal-in">
                                                        <div className="max-w-md px-3.5 py-1 rounded-full text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--muted)] text-center font-medium shadow-xs">
                                                            {group.items[0]?.body?.includes('Project chat created')
                                                                ? 'Group chat created. Everyone in this event can message here.'
                                                                : group.items[0]?.body?.replace('joined the project', 'joined the event')}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    /* User Message Group (Grouped consecutive bubbles) */
                                                    (() => {
                                                        const isGroupMine = group.senderId !== null && Number(group.senderId) === currentUserIdNum;
                                                        return (
                                                    <div
                                                        className={`flex w-full gap-2.5 ${
                                                            isGroupMine ? 'justify-end' : 'justify-start'
                                                        }`}
                                                    >
                                                        {/* Avatar for other senders (Aligned to first bubble) */}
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
                                                            {/* Sender Name on first bubble for others */}
                                                            {!isGroupMine && (
                                                                <span className="text-[11px] font-bold text-[color:var(--muted)] px-1">
                                                                    {group.sender?.name ?? 'Teammate'}
                                                                </span>
                                                            )}

                                                            {/* Message Bubbles (4px spacing scale) */}
                                                            {group.items.map((msg, itemIdx) => {
                                                                const isMine = msg.sender_id !== null && Number(msg.sender_id) === currentUserIdNum;
                                                                const isLastInGroup = itemIdx === group.items.length - 1;
                                                                const isFirstInGroup = itemIdx === 0;

                                                                // Permission to delete: sender OR event/committee leader (direct messages: sender only)
                                                                const canDelete = isMine || (activeChat.type !== 'direct' && Boolean(activeChat.can_moderate ?? activeChat.is_leader));

                                                                return (
                                                                    <div
                                                                        key={msg.id}
                                                                        className={`relative group/msg flex flex-col msg-bubble-anim ${
                                                                            isMine ? 'items-end self-end' : 'items-start self-start'
                                                                        }`}
                                                                        style={{ marginTop: isFirstInGroup ? 0 : '4px' }}
                                                                    >
                                                                        <div
                                                                            className={`relative flex items-center ${
                                                                                isMine ? 'justify-end flex-row' : 'justify-start flex-row'
                                                                            }`}
                                                                        >
                                                                            {/* Message action buttons for current user (left of bubble, absolute, 0 reserved space) */}
                                                                            {isMine && !msg.is_deleted && (
                                                                                <div
                                                                                    className={`msg-action-menu-container absolute right-full mr-1.5 flex items-center gap-1 transition-opacity shrink-0 select-none z-10 ${
                                                                                        openMenuMessageId === msg.id
                                                                                            ? 'opacity-100 pointer-events-auto'
                                                                                            : 'opacity-0 group-hover/msg:opacity-100 pointer-events-none group-hover/msg:pointer-events-auto'
                                                                                    }`}
                                                                                >
                                                                                    {/* Quick direct create task button */}
                                                                                    {msg.body && !msg.task_id && (
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={() => {
                                                                                                setTaskPrefillText(msg.body || '');
                                                                                                setIsCreateTaskModalOpen(true);
                                                                                            }}
                                                                                            className="p-1 rounded-lg hover:bg-[color:var(--soft-surface)] text-[color:var(--muted)] hover:text-[color:var(--primary)] cursor-pointer msg-interactive"
                                                                                            aria-label="Create task from message"
                                                                                            title="Create task from message"
                                                                                        >
                                                                                            <CheckSquare className="w-3.5 h-3.5" />
                                                                                        </button>
                                                                                    )}

                                                                                    {/* Three dots menu button for current user */}
                                                                                    {(canDelete || (msg.body && !msg.task_id)) && (
                                                                                        <div className="relative">
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={() => {
                                                                                                    setOpenMenuMessageId(
                                                                                                        openMenuMessageId === msg.id ? null : msg.id
                                                                                                    );
                                                                                                }}
                                                                                                className="p-1 rounded-lg hover:bg-[color:var(--soft-surface)] text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer msg-interactive"
                                                                                                aria-label="Message actions"
                                                                                            >
                                                                                                <MoreVertical className="w-3.5 h-3.5" />
                                                                                            </button>

                                                                                            {openMenuMessageId === msg.id && (
                                                                                                <div className="absolute right-0 bottom-full mb-1 w-44 bg-[color:var(--card)] border border-[color:var(--border)] rounded-xl shadow-xl p-1 z-30 animate-modal-in select-none">
                                                                                                    {msg.body && !msg.task_id && (
                                                                                                        <button
                                                                                                            type="button"
                                                                                                            onClick={() => {
                                                                                                                setOpenMenuMessageId(null);
                                                                                                                setTaskPrefillText(msg.body || '');
                                                                                                                setIsCreateTaskModalOpen(true);
                                                                                                            }}
                                                                                                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] cursor-pointer"
                                                                                                        >
                                                                                                            <CheckSquare className="w-3.5 h-3.5 text-[color:var(--primary)]" />
                                                                                                            <span>Create task</span>
                                                                                                        </button>
                                                                                                    )}
                                                                                                    {canDelete && (
                                                                                                        <button
                                                                                                            type="button"
                                                                                                            onClick={() => {
                                                                                                                setOpenMenuMessageId(null);
                                                                                                                setMessagePendingDelete(msg);
                                                                                                            }}
                                                                                                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                                                                                                        >
                                                                                                            <Trash2 className="w-3.5 h-3.5" />
                                                                                                            <span>Delete message</span>
                                                                                                        </button>
                                                                                                    )}
                                                                                                </div>
                                                                                            )}
                                                                                        </div>
                                                                                    )}
                                                                                </div>
                                                                            )}

                                                                            {/* Message Bubble */}
                                                                            <div
                                                                                className={`px-4 py-2.5 rounded-2xl text-[14px] leading-relaxed shadow-2xs break-words [overflow-wrap:anywhere] select-text ${
                                                                                    msg.is_deleted
                                                                                        ? 'italic bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)]'
                                                                                        : isMine
                                                                                        ? 'msg-bubble-sent bg-[color:var(--primary)] text-white font-normal rounded-tr-xs shadow-xs'
                                                                                        : 'msg-bubble-received bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-tl-xs'
                                                                                }`}
                                                                            >
                                                                                {msg.is_deleted ? (
                                                                                    <span>This message was deleted</span>
                                                                                ) : (
                                                                                    <>
                                                                                        {/* Text Body */}
                                                                                        {msg.body && !msg.task_id && (
                                                                                            <p className="whitespace-pre-wrap select-text cursor-text">
                                                                                                {renderMessageTextWithMentions(msg.body)}
                                                                                            </p>
                                                                                        )}

                                                                                        {/* Task Card in Chat (Section 1 & 6) */}
                                                                                        {msg.task && (
                                                                                            <div
                                                                                                className={`border-l-4 border-[color:var(--primary)] p-3 rounded-xl min-w-[280px] max-w-full space-y-2 mt-1.5 ${
                                                                                                    isMine
                                                                                                        ? 'bg-black/10 dark:bg-white/10 text-white'
                                                                                                        : 'bg-[color:var(--soft-surface)]/60 text-[color:var(--text)]'
                                                                                                } ${msg.isJustCreatedTask ? 'animate-task-highlight' : ''}`}
                                                                                            >
                                                                                                <div className="flex items-center justify-between gap-2">
                                                                                                    <div className="flex items-center gap-1.5 font-bold text-xs">
                                                                                                        <CheckSquare className={`w-4 h-4 ${isMine ? 'text-white' : 'text-[color:var(--primary)]'}`} />
                                                                                                        <span className="truncate">
                                                                                                            {msg.task.title}
                                                                                                        </span>
                                                                                                    </div>

                                                                                                    {/* Live status pill */}
                                                                                                    <span
                                                                                                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider shrink-0 ${
                                                                                                            msg.task.status === 'Completed' || msg.task.status === 'Done'
                                                                                                                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                                                                                                                : msg.task.status === 'Under Review' || msg.task.status === 'In review'
                                                                                                                ? 'bg-blue-500/20 text-blue-700 dark:text-blue-400'
                                                                                                                : 'bg-amber-500/20 text-amber-700 dark:text-amber-400'
                                                                                                        }`}
                                                                                                    >
                                                                                                        {msg.task.status}
                                                                                                    </span>
                                                                                                </div>

                                                                                                {msg.task.description && (
                                                                                                    <p className="text-xs opacity-90 line-clamp-2">
                                                                                                        {msg.task.description}
                                                                                                    </p>
                                                                                                )}

                                                                                                <div className="flex items-center justify-between gap-2 pt-1 text-[11px] opacity-80 border-t border-black/10 dark:border-white/10">
                                                                                                    <span>
                                                                                                        Due {msg.task.due_date || 'No date'}
                                                                                                    </span>
                                                                                                    {msg.task.assignees && msg.task.assignees.length > 0 && (
                                                                                                        <span className="font-semibold">
                                                                                                            Assigned to {msg.task.assignees.map((a) => a.name).join(', ')}
                                                                                                        </span>
                                                                                                    )}
                                                                                                </div>

                                                                                                {msg.task.action_url && (
                                                                                                    <Link
                                                                                                        href={msg.task.action_url}
                                                                                                        className={`inline-flex items-center gap-1 text-[11px] font-bold hover:underline pt-1 ${
                                                                                                            isMine ? 'text-white/90 underline' : 'text-[color:var(--primary)]'
                                                                                                        }`}
                                                                                                    >
                                                                                                        <span>View task</span>
                                                                                                        <ExternalLink className="w-3 h-3" />
                                                                                                    </Link>
                                                                                                )}
                                                                                            </div>
                                                                                        )}

                                                                                        {/* File Attachment */}
                                                                                        {msg.attachment_name && (
                                                                                            <a
                                                                                                href={`/chat/attachments/${msg.id}`}
                                                                                                target="_blank"
                                                                                                rel="noopener noreferrer"
                                                                                                className={`mt-1.5 flex items-center gap-2 p-2 rounded-xl transition-colors ${
                                                                                                    isMine
                                                                                                        ? 'bg-black/10 dark:bg-white/10 text-white hover:bg-black/20'
                                                                                                        : 'bg-[color:var(--soft-surface)] text-[color:var(--text)] hover:bg-[color:var(--border)]/50'
                                                                                                }`}
                                                                                            >
                                                                                                <FileText className={`w-4 h-4 shrink-0 ${isMine ? 'text-white' : 'text-[color:var(--primary)]'}`} />
                                                                                                <span className="text-xs font-semibold truncate underline">
                                                                                                    {msg.attachment_name}
                                                                                                </span>
                                                                                                <Download className="w-3.5 h-3.5 shrink-0 opacity-70 ml-auto" />
                                                                                            </a>
                                                                                        )}
                                                                                    </>
                                                                                )}
                                                                            </div>

                                                                            {/* Message action buttons for other senders (right of bubble, absolute, 0 reserved space) */}
                                                                            {!isMine && !msg.is_deleted && (
                                                                                <div
                                                                                    className={`msg-action-menu-container absolute left-full ml-1.5 flex items-center gap-1 transition-opacity shrink-0 select-none z-10 ${
                                                                                        openMenuMessageId === msg.id
                                                                                            ? 'opacity-100 pointer-events-auto'
                                                                                            : 'opacity-0 group-hover/msg:opacity-100 pointer-events-none group-hover/msg:pointer-events-auto'
                                                                                    }`}
                                                                                >
                                                                                    {/* Quick direct create task button */}
                                                                                    {msg.body && !msg.task_id && (
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={() => {
                                                                                                setTaskPrefillText(msg.body || '');
                                                                                                setIsCreateTaskModalOpen(true);
                                                                                            }}
                                                                                            className="p-1 rounded-lg hover:bg-[color:var(--soft-surface)] text-[color:var(--muted)] hover:text-[color:var(--primary)] cursor-pointer msg-interactive"
                                                                                            aria-label="Create task from message"
                                                                                            title="Create task from message"
                                                                                        >
                                                                                            <CheckSquare className="w-3.5 h-3.5" />
                                                                                        </button>
                                                                                    )}

                                                                                    {/* Three dots menu for other senders */}
                                                                                    {(canDelete || (msg.body && !msg.task_id)) && (
                                                                                        <div className="relative">
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={() => {
                                                                                                    setOpenMenuMessageId(
                                                                                                        openMenuMessageId === msg.id ? null : msg.id
                                                                                                    );
                                                                                                }}
                                                                                                className="p-1 rounded-lg hover:bg-[color:var(--soft-surface)] text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer msg-interactive"
                                                                                                aria-label="Message actions"
                                                                                            >
                                                                                                <MoreVertical className="w-3.5 h-3.5" />
                                                                                            </button>

                                                                                            {openMenuMessageId === msg.id && (
                                                                                                <div className="absolute left-0 bottom-full mb-1 w-44 bg-[color:var(--card)] border border-[color:var(--border)] rounded-xl shadow-xl p-1 z-30 animate-modal-in select-none">
                                                                                                    {msg.body && !msg.task_id && (
                                                                                                        <button
                                                                                                            type="button"
                                                                                                            onClick={() => {
                                                                                                                setOpenMenuMessageId(null);
                                                                                                                setTaskPrefillText(msg.body || '');
                                                                                                                setIsCreateTaskModalOpen(true);
                                                                                                            }}
                                                                                                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] cursor-pointer"
                                                                                                        >
                                                                                                            <CheckSquare className="w-3.5 h-3.5 text-[color:var(--primary)]" />
                                                                                                            <span>Create task</span>
                                                                                                        </button>
                                                                                                    )}
                                                                                                    {canDelete && (
                                                                                                        <button
                                                                                                            type="button"
                                                                                                            onClick={() => {
                                                                                                                setOpenMenuMessageId(null);
                                                                                                                setMessagePendingDelete(msg);
                                                                                                            }}
                                                                                                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                                                                                                        >
                                                                                                            <Trash2 className="w-3.5 h-3.5" />
                                                                                                            <span>Delete message</span>
                                                                                                        </button>
                                                                                                    )}
                                                                                                </div>
                                                                                            )}
                                                                                        </div>
                                                                                    )}
                                                                                </div>
                                                                            )}
                                                                        </div>

                                                                        {/* Timestamp and Read Receipts (4px below bubble) */}
                                                                        {isLastInGroup && (
                                                                            <div
                                                                                className={`flex items-center gap-2 mt-1 text-[11px] text-[color:var(--muted)] px-1 ${
                                                                                    isMine ? 'justify-end' : 'justify-start'
                                                                                }`}
                                                                            >
                                                                                <span>
                                                                                    {new Date(msg.created_at).toLocaleTimeString([], {
                                                                                        hour: '2-digit',
                                                                                        minute: '2-digit',
                                                                                    })}
                                                                                </span>

                                                                                {/* Read Receipts reflecting whoever has seen it */}
                                                                                {!msg.is_deleted && (
                                                                                    <ReadReceiptPopover
                                                                                        messageId={msg.id}
                                                                                        senderId={msg.sender_id}
                                                                                        isMine={isMine}
                                                                                        isDirect={participants.length <= 2}
                                                                                        participants={participants}
                                                                                        currentUserId={currentUserIdNum ?? 0}
                                                                                    />
                                                                                )}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                        );
                                                    })()
                                                )}
                                            </React.Fragment>
                                        ))
                                    )}

                                    {/* Typing Indicator */}
                                    {typingLabel && (
                                        <div className="flex items-center gap-2 text-xs text-[color:var(--muted)] italic pt-1 animate-modal-in">
                                            <div className="flex items-center gap-1.5 py-1 px-3 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] shadow-xs">
                                                <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--primary)] msg-typing-dot-1" />
                                                <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--primary)] msg-typing-dot-2" />
                                                <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--primary)] msg-typing-dot-3" />
                                                <span className="ml-1 text-[11px] font-medium text-[color:var(--text)]">
                                                    {typingLabel}
                                                </span>
                                            </div>
                                        </div>
                                    )}

                                    <div ref={messagesEndRef} />
                                </div>

                                {/* Floating "New messages" pill when scrolled up */}
                                {hasUnreadBelow && (
                                    <button
                                        type="button"
                                        onClick={() => scrollToBottom('smooth')}
                                        className="msg-float-pill absolute bottom-24 right-8 z-20 px-3.5 py-1.5 rounded-full bg-[color:var(--primary)] text-white text-xs font-extrabold shadow-lg flex items-center gap-1.5 cursor-pointer hover:scale-105 transition-transform msg-interactive"
                                    >
                                        <span>New messages</span>
                                        <ArrowDown className="w-3.5 h-3.5" />
                                    </button>
                                )}

                                {/* ── Composer Area (Requirement 2 & 6) ── */}
                                <div className="relative p-3 sm:p-4 border-t border-[color:var(--border)] bg-[color:var(--card)] shrink-0 space-y-2.5">
                                    {/* Send Error / Retry Banner */}
                                    {sendError && (
                                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs animate-modal-in">
                                            <div className="flex items-center gap-1.5 min-w-0">
                                                <AlertCircle className="w-4 h-4 shrink-0" />
                                                <span className="truncate">{sendError}</span>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const retryText = failedMessageText || messageText;
                                                        handleSendMessage(retryText);
                                                    }}
                                                    className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-[11px] cursor-pointer msg-interactive"
                                                >
                                                    Retry
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setSendError(null)}
                                                    className="p-1 hover:opacity-70 cursor-pointer"
                                                    aria-label="Dismiss error"
                                                >
                                                    <X className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {/* Dashed pill quick actions */}
                                    {!activeChat.is_archived && (
                                        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setTaskPrefillText(messageText);
                                                    setIsCreateTaskModalOpen(true);
                                                }}
                                                className="px-3 py-1 rounded-full border border-dashed border-[color:var(--primary)] text-[color:var(--primary)] bg-[color:var(--status-primary-bg)] hover:opacity-90 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 msg-interactive"
                                            >
                                                <CheckSquare className="w-3.5 h-3.5" />
                                                <span>Create task from message</span>
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => fileInputRef.current?.click()}
                                                className="px-3 py-1 rounded-full border border-dashed border-[color:var(--border)] text-[color:var(--muted)] hover:text-[color:var(--text)] hover:border-[color:var(--text)] bg-[color:var(--soft-surface)]/40 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 msg-interactive"
                                            >
                                                <Paperclip className="w-3.5 h-3.5" />
                                                <span>Share file</span>
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setMessageText((prev) =>
                                                        prev ? `${prev}\nTeam meeting schedule:` : 'Team meeting schedule:'
                                                    );
                                                    textareaRef.current?.focus();
                                                }}
                                                className="px-3 py-1 rounded-full border border-dashed border-[color:var(--border)] text-[color:var(--muted)] hover:text-[color:var(--text)] hover:border-[color:var(--text)] bg-[color:var(--soft-surface)]/40 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 msg-interactive"
                                            >
                                                <Calendar className="w-3.5 h-3.5" />
                                                <span>Schedule meeting</span>
                                            </button>
                                        </div>
                                    )}

                                    {/* Selected file preview pill */}
                                    {selectedFile && (
                                        <div className="flex items-center gap-2 p-2 rounded-xl bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-xs font-semibold text-[color:var(--text)]">
                                            <FileText className="w-4 h-4 text-[color:var(--primary)]" />
                                            <span className="truncate flex-1">{selectedFile.name}</span>
                                            <span className="text-[10px] text-[color:var(--muted)]">
                                                {(selectedFile.size / 1024).toFixed(0)} KB
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedFile(null);
                                                    if (fileInputRef.current) fileInputRef.current.value = '';
                                                }}
                                                className="p-1 text-[color:var(--muted)] hover:text-red-500 cursor-pointer msg-interactive"
                                                aria-label="Remove attachment"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    )}

                                    {/* @ Mentions suggestions popover (floating cleanly above composer) */}
                                    {mentionFilter !== null && mentionSuggestions.length > 0 && (
                                        <div className="absolute bottom-full left-3 right-3 sm:left-4 sm:right-4 mb-2 p-1.5 rounded-2xl bg-[color:var(--card)] border border-[color:var(--border)] shadow-2xl max-h-56 overflow-y-auto z-40 space-y-0.5 animate-modal-in">
                                            <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[color:var(--muted)] flex items-center justify-between">
                                                <span>Mention by name or role</span>
                                                <span className="text-[9px] font-normal lowercase">{mentionSuggestions.length} found</span>
                                            </p>
                                            {mentionSuggestions.map((m: any, idx) => {
                                                const roleBadge = getMemberRoleBadge(m.role || m.role_label);
                                                return (
                                                    <button
                                                        key={m.id}
                                                        type="button"
                                                        onClick={() => handleSelectMention(m.name)}
                                                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left cursor-pointer transition-colors msg-interactive ${
                                                            idx === selectedMentionIndex
                                                                ? 'bg-[color:var(--primary)] text-white font-bold'
                                                                : 'hover:bg-[color:var(--soft-surface)] text-[color:var(--text)]'
                                                        }`}
                                                    >
                                                        <div className="flex items-center gap-2 min-w-0">
                                                            <Avatar className="w-5 h-5 text-[9px] font-black shrink-0">
                                                                <AvatarFallback>{getInitials(m.name)}</AvatarFallback>
                                                            </Avatar>
                                                            <span className="truncate font-semibold">{m.name}</span>
                                                        </div>
                                                        <span
                                                            className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                                                idx === selectedMentionIndex
                                                                    ? 'bg-white/20 text-white border-white/30'
                                                                    : roleBadge.style
                                                            }`}
                                                        >
                                                            {roleBadge.label}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {/* Live Typing Status Pill above Input */}
                                    {typingLabel && (
                                        <div className="flex items-center gap-2 px-1 text-xs animate-modal-in select-none">
                                            <div className="flex items-center gap-1">
                                                <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--primary)] msg-typing-dot-1" />
                                                <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--primary)] msg-typing-dot-2" />
                                                <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--primary)] msg-typing-dot-3" />
                                            </div>
                                            <span className="italic text-[11px] font-bold text-[color:var(--primary)]">
                                                {typingLabel}
                                            </span>
                                        </div>
                                    )}

                                    {/* Input Row: Attach, Textarea, Emoji, Send */}
                                    <div className="flex items-end gap-2">
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.gif,.webp,.zip,.csv,.txt"
                                            className="hidden"
                                            onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                if (!file) return;

                                                const maxBytes = 20 * 1024 * 1024; // 20MB
                                                if (file.size > maxBytes) {
                                                    setSendError('File exceeds 20MB size limit.');
                                                    if (fileInputRef.current) fileInputRef.current.value = '';
                                                    return;
                                                }

                                                const allowedExts = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'jpg', 'jpeg', 'png', 'gif', 'webp', 'zip', 'csv', 'txt'];
                                                const ext = file.name.split('.').pop()?.toLowerCase() || '';
                                                if (!allowedExts.includes(ext)) {
                                                    setSendError('Unsupported file format. Allowed: PDF, Word, Excel, PowerPoint, images, ZIP, CSV, TXT.');
                                                    if (fileInputRef.current) fileInputRef.current.value = '';
                                                    return;
                                                }

                                                setSendError(null);
                                                setSelectedFile(file);
                                            }}
                                            disabled={activeChat.is_archived}
                                        />

                                        <button
                                            type="button"
                                            onClick={() => fileInputRef.current?.click()}
                                            disabled={activeChat.is_archived}
                                            className="msg-touch-target p-2.5 rounded-xl border border-[color:var(--border)] bg-[color:var(--soft-surface)] hover:bg-[color:var(--card)] text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors cursor-pointer disabled:opacity-50 shrink-0 msg-interactive"
                                            aria-label="Attach file"
                                            title="Attach file"
                                        >
                                            <Paperclip className="w-4 h-4" />
                                        </button>

                                        <div className="flex-1 relative rounded-xl border border-[color:var(--border)] bg-[color:var(--soft-surface)]/50 focus-within:border-[color:var(--primary)] focus-within:bg-[color:var(--card)] transition-colors">
                                            <textarea
                                                ref={textareaRef}
                                                rows={1}
                                                value={messageText}
                                                onChange={handleTextareaChange}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' && !e.shiftKey) {
                                                        e.preventDefault();
                                                        handleSendMessage();
                                                    }
                                                }}
                                                disabled={activeChat.is_archived}
                                                placeholder={
                                                    activeChat.is_archived
                                                        ? 'This event is archived. Messages are read-only.'
                                                        : 'Write a message. Use @ to mention someone'
                                                }
                                                className="w-full px-3.5 py-2 text-xs bg-transparent text-[color:var(--text)] outline-none resize-none leading-relaxed placeholder:text-[color:var(--muted)] disabled:opacity-50 block"
                                                style={{ minHeight: '36px', maxHeight: '180px', height: '36px', overflowY: 'hidden' }}
                                                aria-label="Message input"
                                            />
                                        </div>

                                        {/* Quick Emoji shortcut */}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setMessageText((prev) => `${prev} 👍`);
                                                textareaRef.current?.focus();
                                            }}
                                            disabled={activeChat.is_archived}
                                            className="msg-touch-target p-2.5 rounded-xl border border-[color:var(--border)] bg-[color:var(--soft-surface)] hover:bg-[color:var(--card)] text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors cursor-pointer disabled:opacity-50 shrink-0 msg-interactive"
                                            aria-label="Insert thumbs up emoji"
                                            title="Quick emoji"
                                        >
                                            <Smile className="w-4 h-4" />
                                        </button>

                                        {/* Send Button */}
                                        <button
                                            type="button"
                                            onClick={() => handleSendMessage()}
                                            disabled={
                                                activeChat.is_archived ||
                                                isSending ||
                                                (!messageText.trim() && !selectedFile)
                                            }
                                            className="msg-touch-target p-2.5 rounded-xl bg-[color:var(--primary)] hover:opacity-90 active:scale-95 text-white font-extrabold shadow-sm transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0 msg-interactive"
                                            aria-label="Send message"
                                            title="Send message (Enter)"
                                        >
                                            <Send className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            </>
                        ) : (
                            /* Empty Selection State */
                            <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-3 text-[color:var(--muted)]">
                                <div className="w-14 h-14 rounded-2xl bg-[color:var(--status-primary-bg)] text-[color:var(--primary)] flex items-center justify-center shadow-xs">
                                    <MessageSquare className="w-7 h-7" />
                                </div>
                                <div className="space-y-1 max-w-sm">
                                    <h2 className="text-base font-bold text-[color:var(--text)]">
                                        Select an event chat
                                    </h2>
                                    <p className="text-xs text-[color:var(--muted)] leading-relaxed">
                                        Choose an existing event chat from the left pane to collaborate with your team.
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* ─────────────────────────────────────────────────────────────
                       PANE 3: DETAILS PANEL (Messenger style, 320px)
                       ───────────────────────────────────────────────────────────── */}
                    {activeChat && (
                        <div
                            className="msg-pane-details shrink-0 border-l border-[color:var(--border)] flex flex-col h-full bg-[color:var(--card)] overflow-hidden select-none relative"
                            aria-label="Conversation details"
                        >
                            {/* Details Switching Loading Overlay */}
                            {isSwitchingChat && (
                                <div className="absolute inset-0 bg-[color:var(--card)]/60 backdrop-blur-[1px] flex items-center justify-center z-30 pointer-events-none transition-opacity duration-150">
                                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[color:var(--surface)] border border-[color:var(--border)] shadow-sm text-xs font-semibold text-[color:var(--muted)]">
                                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[color:var(--primary)]" />
                                        <span>Updating...</span>
                                    </div>
                                </div>
                            )}

                            {/* Hidden file input for Group Photo */}
                            <input
                                ref={chatAvatarInputRef}
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={handleUploadChatAvatar}
                                className="hidden"
                            />

                            {/* Scrollable Messenger Details Body */}
                            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-4 space-y-4">
                                {/* ── Header Profile: Centered Large Avatar + Title + Messenger Actions ── */}
                                <div className="flex flex-col items-center pt-2 pb-2">
                                    {/* Large Circular Avatar */}
                                    <div className="relative group w-20 h-20 shrink-0">
                                        {activeChat.avatar_url ? (
                                            <img
                                                src={activeChat.avatar_url}
                                                alt={activeChat.title}
                                                className="w-20 h-20 rounded-full object-cover border-2 border-[color:var(--border)] shadow-sm"
                                            />
                                        ) : (
                                            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[color:var(--soft-surface)] to-[color:var(--border)] border-2 border-[color:var(--border)] text-[color:var(--text)] font-extrabold text-2xl flex items-center justify-center shadow-sm">
                                                {getInitials(activeChat.title)}
                                            </div>
                                        )}

                                        {/* Camera button badge on avatar for leaders */}
                                        {(activeChat.type === 'event' || activeChat.type === 'committee') && (
                                            <button
                                                type="button"
                                                onClick={() => chatAvatarInputRef.current?.click()}
                                                disabled={isUploadingChatAvatar}
                                                title={activeChat.avatar_url ? 'Change Photo' : 'Set Group Photo'}
                                                className="absolute bottom-0 right-0 p-1.5 rounded-full bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--muted)] hover:text-[color:var(--primary)] hover:scale-105 shadow-sm transition-all cursor-pointer"
                                            >
                                                <Camera className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>

                                    {/* Group Title / Rename Input */}
                                    {isEditingGroupName ? (
                                        <form onSubmit={handleSaveGroupName} className="mt-3 space-y-1.5 w-full px-2">
                                            <input
                                                type="text"
                                                value={groupNameInput}
                                                onChange={(e) => setGroupNameInput(e.target.value)}
                                                maxLength={120}
                                                placeholder="Group chat name..."
                                                className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)] focus:outline-none focus:border-[color:var(--primary)] text-center font-bold"
                                                autoFocus
                                            />
                                            <div className="flex items-center justify-center gap-1.5">
                                                <button
                                                    type="submit"
                                                    disabled={isSavingGroupSettings}
                                                    className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[color:var(--primary)] text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
                                                >
                                                    {isSavingGroupSettings ? 'Saving...' : 'Save'}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setIsEditingGroupName(false);
                                                        setGroupNameInput(activeChat.title);
                                                    }}
                                                    className="px-2.5 py-1 rounded-md text-[11px] font-medium text-[color:var(--muted)] hover:bg-[color:var(--soft-surface)] cursor-pointer"
                                                >
                                                    Cancel
                                                </button>
                                            </div>
                                        </form>
                                    ) : (
                                        <div className="mt-2.5 text-center px-2">
                                            <div className="flex items-center justify-center gap-1.5">
                                                <h3 className="text-[15px] font-bold text-[color:var(--text)] leading-snug break-words max-w-[220px]">
                                                    {activeChat.title}
                                                </h3>
                                                {(activeChat.type === 'event' || activeChat.type === 'committee') && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsEditingGroupName(true)}
                                                        title="Edit group name"
                                                        className="p-1 rounded-md text-[color:var(--muted)] hover:text-[color:var(--primary)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer shrink-0"
                                                    >
                                                        <Pencil className="w-3 h-3" />
                                                    </button>
                                                )}
                                            </div>
                                            <p className="text-[11px] text-[color:var(--muted)] mt-0.5">
                                                {activeChat.type === 'direct'
                                                    ? 'Direct Message'
                                                    : activeChat.type === 'committee'
                                                    ? 'Committee Chat'
                                                    : 'Event Chat'}
                                            </p>
                                        </div>
                                    )}

                                    {/* Centered Quick Action Buttons (Messenger style) */}
                                    <div className="flex items-center justify-center gap-6 mt-4">
                                        {/* Mute button */}
                                        <button
                                            type="button"
                                            onClick={handleToggleMute}
                                            className="flex flex-col items-center gap-1 group cursor-pointer"
                                            title={isMuted ? 'Unmute notifications' : 'Mute notifications'}
                                        >
                                            <div className="w-9 h-9 rounded-full bg-[color:var(--soft-surface)] group-hover:bg-[color:var(--border)] flex items-center justify-center text-[color:var(--text)] transition-colors shadow-2xs">
                                                {isMuted ? (
                                                    <BellOff className="w-4 h-4 text-[color:var(--primary)]" />
                                                ) : (
                                                    <Bell className="w-4 h-4" />
                                                )}
                                            </div>
                                            <span className="text-[11px] font-medium text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-colors">
                                                {isMuted ? 'Unmute' : 'Mute'}
                                            </span>
                                        </button>

                                        {/* Search button */}
                                        <button
                                            type="button"
                                            onClick={() => setIsChatSearchOpen((prev) => !prev)}
                                            className="flex flex-col items-center gap-1 group cursor-pointer"
                                            title="Search in conversation"
                                        >
                                            <div className={`w-9 h-9 rounded-full ${isChatSearchOpen ? 'bg-[color:var(--primary)] text-white' : 'bg-[color:var(--soft-surface)] group-hover:bg-[color:var(--border)] text-[color:var(--text)]'} flex items-center justify-center transition-colors shadow-2xs`}>
                                                <Search className="w-4 h-4" />
                                            </div>
                                            <span className="text-[11px] font-medium text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-colors">
                                                Search
                                            </span>
                                        </button>

                                        {/* Workspace / Event button */}
                                        <Link
                                            href={`/projects/${activeChat.project_id}`}
                                            className="flex flex-col items-center gap-1 group cursor-pointer"
                                            title="Open event in workspace"
                                        >
                                            <div className="w-9 h-9 rounded-full bg-[color:var(--soft-surface)] group-hover:bg-[color:var(--border)] flex items-center justify-center text-[color:var(--text)] transition-colors shadow-2xs">
                                                <FolderOpen className="w-4 h-4" />
                                            </div>
                                            <span className="text-[11px] font-medium text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-colors">
                                                Event
                                            </span>
                                        </Link>
                                    </div>
                                </div>

                                {/* ── Accordion Sections (Messenger style) ── */}
                                <div className="space-y-1 pt-2 border-t border-[color:var(--border)]/60 text-xs">
                                    {/* 1. Chat info */}
                                    <div>
                                        <button
                                            type="button"
                                            onClick={() => toggleSection('info')}
                                            className="w-full flex items-center justify-between py-2.5 px-2.5 rounded-lg hover:bg-[color:var(--soft-surface)] text-left transition-colors cursor-pointer group"
                                        >
                                            <span className="font-semibold text-[13px] text-[color:var(--text)]">
                                                Chat info
                                            </span>
                                            <ChevronDown
                                                className={`w-4 h-4 text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-transform duration-200 ${
                                                    openSections.info ? 'rotate-0' : '-rotate-90'
                                                }`}
                                            />
                                        </button>

                                        {openSections.info && (
                                            <div className="px-2.5 py-2 space-y-3 animate-fade-in">
                                                {activeChat.project && (
                                                    <div className="space-y-1.5 p-2.5 rounded-xl bg-[color:var(--soft-surface)]/50 border border-[color:var(--border)]">
                                                        <div className="flex items-center justify-between text-xs">
                                                            <span className="font-medium text-[color:var(--muted)]">Event Progress</span>
                                                            <span className="font-bold text-[color:var(--primary)]">
                                                                {activeChat.project.progress}%
                                                            </span>
                                                        </div>
                                                        <div className="h-1.5 w-full rounded-full bg-[color:var(--card)] overflow-hidden">
                                                            <div
                                                                className="h-full bg-[color:var(--primary)] rounded-full transition-all duration-300"
                                                                style={{ width: `${activeChat.project.progress}%` }}
                                                            />
                                                        </div>
                                                        <p className="text-[10px] text-[color:var(--muted)]">
                                                            {activeChat.project.completed_tasks ?? 0} of {activeChat.project.total_tasks ?? 0} tasks completed
                                                        </p>
                                                    </div>
                                                )}
                                                {activeChat.title && (
                                                    <div className="text-[11px] text-[color:var(--muted)] px-1">
                                                        <span className="font-semibold text-[color:var(--text)]">Event: </span>
                                                        <span>{activeChat.project?.title || activeChat.title}</span>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {/* 2. Customize chat */}
                                    {(activeChat.type === 'event' || activeChat.type === 'committee') && (
                                        <div>
                                            <button
                                                type="button"
                                                onClick={() => toggleSection('customize')}
                                                className="w-full flex items-center justify-between py-2.5 px-2.5 rounded-lg hover:bg-[color:var(--soft-surface)] text-left transition-colors cursor-pointer group"
                                            >
                                                <span className="font-semibold text-[13px] text-[color:var(--text)]">
                                                    Customize chat
                                                </span>
                                                <ChevronDown
                                                    className={`w-4 h-4 text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-transform duration-200 ${
                                                        openSections.customize ? 'rotate-0' : '-rotate-90'
                                                    }`}
                                                />
                                            </button>

                                            {openSections.customize && (
                                                <div className="px-1 py-1 space-y-1 animate-fade-in">
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsEditingGroupName(true)}
                                                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[12px] font-medium text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                                                    >
                                                        <Pencil className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                                                        <span>Change chat name</span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => chatAvatarInputRef.current?.click()}
                                                        disabled={isUploadingChatAvatar}
                                                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[12px] font-medium text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer disabled:opacity-50"
                                                    >
                                                        <Camera className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                                                        <span>{isUploadingChatAvatar ? 'Uploading...' : 'Change chat photo'}</span>
                                                    </button>

                                                    {activeChat.avatar_url && (
                                                        <button
                                                            type="button"
                                                            onClick={handleRemoveChatAvatar}
                                                            disabled={isUploadingChatAvatar}
                                                            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[12px] font-medium text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                                        >
                                                            <Trash2 className="w-4 h-4 text-rose-500 shrink-0" />
                                                            <span>Remove photo</span>
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* 3. Chat members */}
                                    <div>
                                        <button
                                            type="button"
                                            onClick={() => toggleSection('members')}
                                            className="w-full flex items-center justify-between py-2.5 px-2.5 rounded-lg hover:bg-[color:var(--soft-surface)] text-left transition-colors cursor-pointer group"
                                        >
                                            <span className="font-semibold text-[13px] text-[color:var(--text)]">
                                                Chat members {participants.length > 0 && `(${participants.length})`}
                                            </span>
                                            <ChevronDown
                                                className={`w-4 h-4 text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-transform duration-200 ${
                                                    openSections.members ? 'rotate-0' : '-rotate-90'
                                                }`}
                                            />
                                        </button>

                                        {openSections.members && (
                                            <div className="pt-1 pb-2 space-y-1 animate-fade-in">
                                                {activeChat.is_leader && (
                                                    <div className="flex justify-end px-2.5 mb-1.5">
                                                        <Link
                                                            href={`/projects/${activeChat.project_id}?tab=personnel`}
                                                            className="text-[11px] font-semibold text-[color:var(--primary)] hover:underline"
                                                        >
                                                            Manage members
                                                        </Link>
                                                    </div>
                                                )}

                                                <div className="space-y-1">
                                                    {participants.map((member) => {
                                                        const isOnline = onlineUserIds.has(Number(member.id));
                                                        const cleanRole = getCleanRole(member.role || member.role_label);
                                                        const isLeaderOrChair = cleanRole.toLowerCase().includes('chair') || cleanRole.toLowerCase().includes('leader');

                                                        return (
                                                            <div
                                                                key={member.id}
                                                                className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[color:var(--soft-surface)] transition-colors"
                                                            >
                                                                <div className="flex items-center gap-2.5 min-w-0">
                                                                    <div className="relative shrink-0">
                                                                        {member.avatar_url ? (
                                                                            <img
                                                                                src={member.avatar_url}
                                                                                alt={member.name}
                                                                                className="w-8 h-8 rounded-full object-cover border border-[color:var(--border)] shrink-0"
                                                                            />
                                                                        ) : (
                                                                            <div className="w-8 h-8 rounded-full bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] font-bold flex items-center justify-center text-xs shrink-0">
                                                                                {getInitials(member.name)}
                                                                            </div>
                                                                        )}
                                                                        <span
                                                                            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[color:var(--card)] ${
                                                                                isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                                                                            }`}
                                                                            title={isOnline ? 'Online' : 'Offline'}
                                                                        />
                                                                    </div>
                                                                    <div className="min-w-0">
                                                                        <Link
                                                                            href={`/users/${member.id}`}
                                                                            className="block font-semibold text-[13px] text-[color:var(--text)] hover:text-[color:var(--primary)] truncate leading-tight"
                                                                        >
                                                                            {member.name}
                                                                        </Link>
                                                                        <p className={`text-[11px] font-medium leading-tight mt-0.5 ${
                                                                            isLeaderOrChair ? 'text-[color:var(--primary)]' : 'text-[color:var(--muted)]'
                                                                        }`}>
                                                                            {cleanRole}
                                                                        </p>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* 4. Media, files and links */}
                                    <div>
                                        <button
                                            type="button"
                                            onClick={() => toggleSection('files')}
                                            className="w-full flex items-center justify-between py-2.5 px-2.5 rounded-lg hover:bg-[color:var(--soft-surface)] text-left transition-colors cursor-pointer group"
                                        >
                                            <span className="font-semibold text-[13px] text-[color:var(--text)]">
                                                Media, files and links {Boolean(activeChat.shared_files?.length) && `(${activeChat.shared_files?.length})`}
                                            </span>
                                            <ChevronDown
                                                className={`w-4 h-4 text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-transform duration-200 ${
                                                    openSections.files ? 'rotate-0' : '-rotate-90'
                                                }`}
                                            />
                                        </button>

                                        {openSections.files && (
                                            <div className="px-2 py-1.5 space-y-1.5 animate-fade-in">
                                                {activeChat.shared_files && activeChat.shared_files.length > 0 ? (
                                                    <div className="space-y-1">
                                                        {activeChat.shared_files.map((file) => (
                                                            <a
                                                                key={file.id}
                                                                href={file.download_url}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[color:var(--soft-surface)]/50 hover:bg-[color:var(--soft-surface)] text-[color:var(--text)] transition-colors"
                                                            >
                                                                <div className="flex items-center gap-2 min-w-0">
                                                                    <FileText className="w-3.5 h-3.5 text-[color:var(--primary)] shrink-0" />
                                                                    <span className="truncate font-medium text-xs">
                                                                        {file.name}
                                                                    </span>
                                                                </div>
                                                                <Download className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                                            </a>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <p className="text-[11px] text-[color:var(--muted)] italic px-1 py-1">
                                                        No files or links shared yet.
                                                    </p>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {/* 5. Pinned tasks */}
                                    {activeChat.pinned_tasks && activeChat.pinned_tasks.length > 0 && (
                                        <div>
                                            <button
                                                type="button"
                                                onClick={() => toggleSection('tasks')}
                                                className="w-full flex items-center justify-between py-2.5 px-2.5 rounded-lg hover:bg-[color:var(--soft-surface)] text-left transition-colors cursor-pointer group"
                                            >
                                                <span className="font-semibold text-[13px] text-[color:var(--text)]">
                                                    Pinned tasks ({activeChat.pinned_tasks.length})
                                                </span>
                                                <ChevronDown
                                                    className={`w-4 h-4 text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-transform duration-200 ${
                                                        openSections.tasks ? 'rotate-0' : '-rotate-90'
                                                    }`}
                                                />
                                            </button>

                                            {openSections.tasks && (
                                                <div className="px-2 py-1.5 space-y-2 animate-fade-in">
                                                    {activeChat.pinned_tasks.map((task) => (
                                                        <Link
                                                            key={task.id}
                                                            href={task.action_url}
                                                            className="block p-2.5 rounded-xl border border-[color:var(--border)] bg-[color:var(--soft-surface)]/30 hover:bg-[color:var(--soft-surface)]/60 transition-colors space-y-1"
                                                        >
                                                            <p className="font-bold text-[color:var(--text)] truncate">
                                                                {task.title}
                                                            </p>
                                                            <div className="flex items-center justify-between text-[10px] text-[color:var(--muted)]">
                                                                <span>Due {task.due_date_formatted}</span>
                                                                <span className="font-semibold text-[color:var(--primary)]">
                                                                    {task.status}
                                                                </span>
                                                            </div>
                                                        </Link>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* 6. Privacy & support */}
                                    <div>
                                        <button
                                            type="button"
                                            onClick={() => toggleSection('privacy')}
                                            className="w-full flex items-center justify-between py-2.5 px-2.5 rounded-lg hover:bg-[color:var(--soft-surface)] text-left transition-colors cursor-pointer group"
                                        >
                                            <span className="font-semibold text-[13px] text-[color:var(--text)]">
                                                Privacy & support
                                            </span>
                                            <ChevronDown
                                                className={`w-4 h-4 text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-transform duration-200 ${
                                                    openSections.privacy ? 'rotate-0' : '-rotate-90'
                                                }`}
                                            />
                                        </button>

                                        {openSections.privacy && (
                                            <div className="px-1 py-1 space-y-1 animate-fade-in">
                                                <button
                                                    type="button"
                                                    onClick={handleToggleMute}
                                                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-[12px] font-medium text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                                                >
                                                    <div className="flex items-center gap-2.5">
                                                        {isMuted ? (
                                                            <BellOff className="w-4 h-4 text-[color:var(--primary)] shrink-0" />
                                                        ) : (
                                                            <Bell className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                                                        )}
                                                        <span>Mute notifications</span>
                                                    </div>
                                                    <span className="text-[11px] text-[color:var(--muted)]">
                                                        {isMuted ? 'Muted' : 'Off'}
                                                    </span>
                                                </button>

                                                <Link
                                                    href={`/projects/${activeChat.project_id}`}
                                                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-[12px] font-medium text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors"
                                                >
                                                    <div className="flex items-center gap-2.5">
                                                        <ExternalLink className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                                                        <span>Event details & workspace</span>
                                                    </div>
                                                </Link>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

            {/* ══ Modals & Overlays ════════════════════════════════════════════ */}

            {/* 1. Create Task Modal (Popup First -> Fill -> Submit Atomic Transaction) */}
            {activeChat && (
                <CreateTaskModal
                    isOpen={isCreateTaskModalOpen}
                    onClose={() => {
                        setIsCreateTaskModalOpen(false);
                        setTaskPrefillText('');
                    }}
                    conversationId={activeChat.id}
                    conversationProjectId={activeChat.project_id}
                    conversationProjectTitle={activeChat.title}
                    availableMembers={participants}
                    userProjects={[]}
                    currentUserId={currentUserId}
                    prefilledText={taskPrefillText || messageText}
                    onTaskCreated={(created) => {
                        setIsCreateTaskModalOpen(false);
                        setTaskPrefillText('');
                        setMessageText('');
                        router.reload({ only: ['messages', 'chats'] });
                    }}
                />
            )}

            {/* 2. Delete Message Modal (with Focus Trap, Undo warning, Task preservation note) */}
            <DeleteMessageModal
                isOpen={Boolean(messagePendingDelete)}
                onClose={() => setMessagePendingDelete(null)}
                onConfirm={handleConfirmDeleteMessage}
                isDeleting={isDeletingMessage}
                hasTaskCard={Boolean(messagePendingDelete?.task_id || messagePendingDelete?.task)}
                triggerButtonRef={triggerMenuButtonRef}
            />

            {/* 3. Undo Toast (5-Second shrinking progress line) */}
            {undoMessageId !== null && (
                <UndoToast
                    messageId={undoMessageId}
                    onUndo={handleUndoDelete}
                    onDismiss={() => setUndoMessageId(null)}
                    durationMs={5000}
                />
            )}

            {/* 4. Direct Message Personnel Picker Modal */}
            {currentProject && (
                <DirectPersonnelPickerModal
                    isOpen={isDirectModalOpen}
                    onClose={() => setIsDirectModalOpen(false)}
                    projectId={currentProject.id}
                    onSelectUser={handleDirectUserSelect}
                />
            )}
        </AppLayout>
    );
}

import React, { useState, useRef, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Link, router } from '@inertiajs/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { MessageSquare, ArrowUpRight, Hash, Users, User } from 'lucide-react';
import { LoaderGooeyBlobs } from '@/Components/ui/loaders-gooey-blobs';
import { SPRING_UI } from '@/animations';

interface BubbleChatItem {
    id: number;
    project_id: number;
    title: string;
    subtitle: string;
    preview: string;
    updated_at: string | null;
    unread_count: number;
    type: 'event' | 'committee' | 'direct' | 'project';
}

interface FloatingInboxBubbleProps {
    unreadCount: number;
    currentPath: string;
    userId?: number | string;
}

// Lightweight module cache (30s TTL) so repeated hovers open instantly
let cachedBubbleChats: {
    userId: string;
    fetchedAt: number;
    items: BubbleChatItem[];
} | null = null;

function formatRelativeTime(iso?: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
    if (diffSec < 60) return 'Now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 7) return `${diffDay}d`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getInitials(label: string): string {
    return (label || 'CH')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join('');
}

function extractChatItems(payload: any): BubbleChatItem[] {
    const byId = new Map<number, BubbleChatItem>();

    // Prefer rich multi-conversation payload (event, committee, direct chats)
    const eventGroups = Array.isArray(payload?.all_event_conversations)
        ? payload.all_event_conversations
        : [];

    for (const group of eventGroups) {
        const projectTitle = group?.project?.title || 'Event';
        const projectId = Number(group?.project?.id || 0);
        const conv = group?.conversations;
        if (!conv) continue;

        const pushConv = (
            raw: any,
            kind: 'event' | 'committee' | 'direct',
            fallbackTitle: string
        ) => {
            if (!raw) return;
            const chatId = Number(raw.chat_id ?? raw.conversation_id ?? raw.id);
            if (!chatId || byId.has(chatId)) return;
            byId.set(chatId, {
                id: chatId,
                project_id: Number(raw.project_id ?? projectId),
                title: raw.name || raw.title || fallbackTitle,
                subtitle:
                    kind === 'event'
                        ? 'Event chat'
                        : kind === 'committee'
                          ? `${projectTitle} · Committee`
                          : `${projectTitle} · Direct`,
                preview:
                    raw.preview ||
                    raw.last_message_preview ||
                    raw.latest_message?.body ||
                    'Open conversation',
                updated_at: raw.updated_at || raw.preview_time || null,
                unread_count: Number(raw.unread_count || 0),
                type: kind,
            });
        };

        if (conv.event_chat) {
            pushConv(conv.event_chat, 'event', projectTitle);
        }
        if (Array.isArray(conv.committee_chats)) {
            conv.committee_chats.forEach((c: any) =>
                pushConv(c, 'committee', c.committee_name || 'Committee chat')
            );
        }
        if (Array.isArray(conv.direct_chats)) {
            conv.direct_chats.forEach((c: any) =>
                pushConv(c, 'direct', c.other_user?.name || 'Direct message')
            );
        }
    }

    // Merge top-level event chats (always carries latest preview text)
    const topChats = Array.isArray(payload?.chats) ? payload.chats : [];
    for (const c of topChats) {
        const chatId = Number(c.chat_id ?? c.conversation_id ?? c.id);
        if (!chatId) continue;
        const existing = byId.get(chatId);
        byId.set(chatId, {
            id: chatId,
            project_id: Number(c.project_id ?? existing?.project_id ?? 0),
            title: c.title || c.name || existing?.title || 'Event Chat',
            subtitle: existing?.subtitle || 'Event chat',
            preview: c.preview || existing?.preview || 'No messages yet',
            updated_at: c.updated_at || c.preview_time || existing?.updated_at || null,
            unread_count: Math.max(Number(c.unread_count || 0), existing?.unread_count || 0),
            type: existing?.type || 'event',
        });
    }

    return Array.from(byId.values()).sort((a, b) => {
        if ((b.unread_count > 0) !== (a.unread_count > 0)) {
            return b.unread_count > 0 ? 1 : -1;
        }
        return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
    });
}

export function FloatingInboxBubble({
    unreadCount,
    currentPath,
    userId,
}: FloatingInboxBubbleProps) {
    const prefersReducedMotion = useReducedMotion();
    const [isOpen, setIsOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [chats, setChats] = useState<BubbleChatItem[]>([]);
    const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
    const closeTimerRef = useRef<number | null>(null);

    // Hide on Inbox / Chat pages so it never overlaps the composer
    const isOnInboxPage =
        currentPath === '/messages' ||
        currentPath.startsWith('/messages/') ||
        currentPath === '/chat' ||
        currentPath.startsWith('/chat/');

    const fetchChats = useCallback(async () => {
        const uid = String(userId ?? 'anon');
        const now = Date.now();
        if (
            cachedBubbleChats &&
            cachedBubbleChats.userId === uid &&
            now - cachedBubbleChats.fetchedAt < 30_000
        ) {
            setChats(cachedBubbleChats.items);
            setHasLoadedOnce(true);
            return;
        }

        setLoading(true);
        try {
            const res = await axios.get('/api/chat', {
                headers: { Accept: 'application/json' },
            });
            const items = extractChatItems(res.data);
            cachedBubbleChats = {
                userId: uid,
                fetchedAt: Date.now(),
                items,
            };
            setChats(items);
        } catch {
            // Leave existing state gracefully on network failure
        } finally {
            setLoading(false);
            setHasLoadedOnce(true);
        }
    }, [userId]);

    const clearCloseTimer = useCallback(() => {
        if (closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
    }, []);

    const handleEnter = useCallback(() => {
        clearCloseTimer();
        setIsOpen(true);
        fetchChats();
    }, [clearCloseTimer, fetchChats]);

    const handleLeave = useCallback(() => {
        clearCloseTimer();
        closeTimerRef.current = window.setTimeout(() => {
            setIsOpen(false);
        }, 190);
    }, [clearCloseTimer]);

    useEffect(() => {
        return () => clearCloseTimer();
    }, [clearCloseTimer]);

    if (isOnInboxPage) return null;

    return (
        <div
            onMouseEnter={handleEnter}
            onMouseLeave={handleLeave}
            className="fixed bottom-[5.25rem] md:bottom-6 right-4 md:right-6 z-40 flex flex-col items-end"
        >
            {/* ── Hover-Expanded Existing Chats Preview Card ── */}
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        key="floating-inbox-popover"
                        initial={
                            prefersReducedMotion
                                ? { opacity: 0 }
                                : { opacity: 0, y: 12, scale: 0.94 }
                        }
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={
                            prefersReducedMotion
                                ? { opacity: 0 }
                                : { opacity: 0, y: 10, scale: 0.94 }
                        }
                        transition={SPRING_UI}
                        style={{ transformOrigin: 'bottom right' }}
                        role="dialog"
                        aria-label="Recent inbox conversations"
                        className="mb-3 w-[min(22rem,calc(100vw-2rem))] rounded-[20px] bg-[color:var(--surface)] border border-[color:var(--border)] shadow-[0_24px_60px_-14px_rgba(15,23,30,0.22)] dark:shadow-[0_24px_60px_-14px_rgba(0,0,0,0.68)] overflow-hidden"
                    >
                        {/* Header */}
                        <div className="px-4 py-3 border-b border-[color:var(--border)] flex items-center justify-between gap-2 bg-[color:var(--surface)]">
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="w-2 h-2 rounded-full bg-[color:var(--accent)] shrink-0" />
                                <span className="font-heading text-sm font-bold text-[color:var(--text)] tracking-[-0.02em]">
                                    Inbox
                                </span>
                                {unreadCount > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-[color:var(--accent)] text-white font-mono text-[0.625rem] font-bold tabular-nums">
                                        {unreadCount > 99 ? '99+' : unreadCount} unread
                                    </span>
                                )}
                            </div>
                            <Link
                                href="/messages"
                                prefetch
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[color:var(--accent-text)] hover:underline shrink-0"
                            >
                                <span>Open all</span>
                                <ArrowUpRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>

                        {/* Conversation List */}
                        <div className="max-h-[19rem] overflow-y-auto divide-y divide-[color:var(--border)]">
                            {loading && !hasLoadedOnce ? (
                                <div className="py-8 px-4 flex flex-col items-center justify-center gap-2.5">
                                    <LoaderGooeyBlobs size={8} color="var(--accent)" />
                                    <span className="text-xs text-[color:var(--muted)]">
                                        Loading conversations...
                                    </span>
                                </div>
                            ) : chats.length === 0 ? (
                                <div className="py-7 px-4 text-center space-y-1">
                                    <p className="text-xs font-semibold text-[color:var(--text)]">
                                        No conversations yet
                                    </p>
                                    <p className="text-[0.71875rem] text-[color:var(--muted)]">
                                        Join or create an event to start messaging your team.
                                    </p>
                                </div>
                            ) : (
                                chats.slice(0, 6).map((chat, idx) => {
                                    const href =
                                        chat.project_id > 0
                                            ? `/messages/${chat.project_id}?conversation=${chat.id}`
                                            : `/messages?conversation=${chat.id}`;
                                    const KindIcon =
                                        chat.type === 'committee'
                                            ? Hash
                                            : chat.type === 'direct'
                                              ? User
                                              : Users;

                                    return (
                                        <motion.button
                                            key={chat.id}
                                            type="button"
                                            initial={
                                                prefersReducedMotion
                                                    ? false
                                                    : { opacity: 0, x: 8 }
                                            }
                                            animate={{ opacity: 1, x: 0 }}
                                            transition={{
                                                duration: 0.2,
                                                delay: Math.min(idx * 0.035, 0.18),
                                            }}
                                            onClick={() => {
                                                setIsOpen(false);
                                                router.visit(href);
                                            }}
                                            className="w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-[color:var(--soft-surface)]/80 transition-colors cursor-pointer group"
                                        >
                                            <span
                                                className={`w-9 h-9 rounded-full flex items-center justify-center font-mono text-[0.6875rem] font-bold shrink-0 ${
                                                    chat.unread_count > 0
                                                        ? 'bg-[#C94A0C] text-white'
                                                        : 'bg-[#0F171E] dark:bg-[#F3F4F6] text-white dark:text-[#0F171E]'
                                                }`}
                                            >
                                                {getInitials(chat.title)}
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center justify-between gap-2">
                                                    <p className="text-[0.8125rem] font-semibold text-[color:var(--text)] group-hover:text-[color:var(--accent)] truncate transition-colors">
                                                        {chat.title}
                                                    </p>
                                                    {chat.updated_at && (
                                                        <span className="font-mono text-[0.625rem] text-[color:var(--muted)] shrink-0 tabular-nums">
                                                            {formatRelativeTime(chat.updated_at)}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-1 mt-0.5 text-[0.6875rem] text-[color:var(--muted)]">
                                                    <KindIcon className="w-3 h-3 shrink-0 opacity-75" />
                                                    <span className="truncate">{chat.subtitle}</span>
                                                </div>
                                                <div className="flex items-center justify-between gap-2 mt-1">
                                                    <p
                                                        className={`text-xs truncate ${
                                                            chat.unread_count > 0
                                                                ? 'font-semibold text-[color:var(--text)]'
                                                                : 'text-[color:var(--muted)]'
                                                        }`}
                                                    >
                                                        {chat.preview}
                                                    </p>
                                                    {chat.unread_count > 0 && (
                                                        <span className="px-1.5 py-0.5 min-w-[1.25rem] text-center rounded-full bg-[color:var(--accent)] text-white font-mono text-[0.625rem] font-bold leading-none shrink-0 tabular-nums">
                                                            {chat.unread_count > 99
                                                                ? '99+'
                                                                : chat.unread_count}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </motion.button>
                                    );
                                })
                            )}
                        </div>

                        {/* Footer */}
                        <div className="px-4 py-2.5 border-t border-[color:var(--border)] bg-[color:var(--card-surface)] flex items-center justify-between">
                            <span className="font-mono text-[0.65625rem] text-[color:var(--muted)]">
                                {chats.length > 0
                                    ? `${chats.length} ${chats.length === 1 ? 'chat' : 'chats'}`
                                    : 'Event messaging'}
                            </span>
                            <Link
                                href="/messages"
                                prefetch
                                className="text-xs font-semibold text-[color:var(--text)] hover:text-[color:var(--accent)] transition-colors"
                            >
                                Go to Inbox →
                            </Link>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ── Clickable Floating Bubble Button ── */}
            <motion.button
                type="button"
                onClick={() => router.visit('/messages')}
                onFocus={handleEnter}
                whileHover={prefersReducedMotion ? undefined : { scale: 1.08, y: -2 }}
                whileTap={{ scale: 0.94 }}
                transition={SPRING_UI}
                aria-label={
                    unreadCount > 0
                        ? `Open Inbox (${unreadCount} unread messages)`
                        : 'Open Inbox'
                }
                title="Inbox — Hover for chats, click to open"
                className="relative w-14 h-14 rounded-full bg-[#0F171E] dark:bg-[#F3F4F6] text-white dark:text-[#0F171E] shadow-[0_14px_34px_rgba(15,23,30,0.28)] border border-[color:var(--border-strong)]/40 flex items-center justify-center cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-4 group"
            >
                {/* Animated concentric hover/unread accent ring */}
                {(isOpen || unreadCount > 0) && (
                    <span
                        aria-hidden="true"
                        className="itask-bubble-ring pointer-events-none absolute -inset-1.5 rounded-full border-2 border-[color:var(--accent)]/60"
                    />
                )}

                <motion.span
                    animate={
                        isOpen && !prefersReducedMotion
                            ? { rotate: [0, -10, 8, 0], scale: 1.06 }
                            : { rotate: 0, scale: 1 }
                    }
                    transition={{ duration: 0.45, ease: 'easeInOut' }}
                    className="relative z-10 flex items-center justify-center"
                >
                    <MessageSquare className="w-6 h-6 stroke-[2px] text-[color:var(--accent)]" />
                </motion.span>

                {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 z-20 px-1.5 min-w-[1.35rem] h-[1.35rem] rounded-full bg-[#C94A0C] text-white font-mono text-[0.65625rem] font-bold flex items-center justify-center shadow-[var(--shadow-xs)] border-2 border-[color:var(--canvas)] tabular-nums">
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                )}
            </motion.button>
        </div>
    );
}

export default FloatingInboxBubble;

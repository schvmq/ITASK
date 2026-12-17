import React from 'react';
import { EventConversationsEntry } from '@/Components/Chat/ConversationSidebar';
import { EventConversationsGroup } from '@/lib/api';
import { MessageGroup, MessageItem } from './types';

export const getMemberRoleBadge = (role?: string) => {
    const raw = (role || 'Member').toLowerCase();
    if (raw === 'chairperson' || raw.includes('leader') || raw.includes('overall chair')) {
        return {
            label: 'Chairperson',
            style: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
        };
    }
    if (raw.includes('event co-chair') || (raw.includes('co-chair') && !raw.includes('committee'))) {
        return {
            label: 'Co-Chair',
            style: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
        };
    }
    if (raw.includes('committee co-chair')) {
        return {
            label: role || 'Co-Chair',
            style: 'bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/20',
        };
    }
    if (raw.includes('committee chair') || raw.includes('chairperson') || raw.includes('staff')) {
        return {
            label: role?.replace('Project Staff', 'Committee Chair') || 'Committee Chair',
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
    if (raw === 'chairperson' || raw.includes('leader') || raw.includes('overall chair')) {
        return 'Chairperson';
    }
    if (raw.includes('co-chair')) {
        return 'Co-Chair';
    }
    if (raw.includes('committee chair') || raw.includes('chairperson') || raw.includes('staff')) {
        return 'Committee Chair';
    }
    if (raw.includes('member')) {
        return 'Member';
    }
    return firstPart;
};

export const renderMessageTextWithMentions = (text: string, isMine: boolean = false) => {
    if (!text) return null;

    if (text.includes('Project chat created. Everyone in this project can message here.')) {
        return 'Group chat created. Everyone in this event can message here.';
    }

    const mentionRegex = /(@[A-Za-z0-9_.\-]+(?:\s+[A-Za-z0-9_.\-]+)*)/g;
    const parts = text.split(mentionRegex);

    return parts.map((part, index) => {
        if (part.startsWith('@')) {
            const rawTag = part.slice(1).toLowerCase();
            let badgeClass = isMine
                ? 'bg-white/20 text-white font-bold border border-white/30'
                : 'bg-[color:var(--primary)]/10 text-[color:var(--primary)] font-bold';

            if (!isMine) {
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
            }

            return (
                <span
                    key={index}
                    className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[0.6875rem] mx-0.5 select-text ${badgeClass}`}
                >
                    {part}
                </span>
            );
        }
        return part;
    });
};

export function getInitials(name?: string | null): string {
    if (!name) return 'IT';
    return name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('');
}

export function getCsrfHeader(): Record<string, string> {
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

export function groupMessages(filteredMessages: MessageItem[]): MessageGroup[] {
    const groups: MessageGroup[] = [];
    let lastDateStr = '';

    filteredMessages.forEach((msg) => {
        const msgDate = new Date(msg.created_at);
        const dateStr = msgDate.toLocaleDateString([], {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });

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
            const diffMs = new Date(msg.created_at).getTime() - new Date(prevLastMsg.created_at).getTime();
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
}

export function computeTotalUnreadCount(
    allEventConversations: EventConversationsEntry[],
    eventConversations: EventConversationsGroup | null,
    propTotalUnread: number
): number {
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
}

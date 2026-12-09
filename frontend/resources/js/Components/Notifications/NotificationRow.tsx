import React from 'react';
import { NotificationItem } from '@/types';
import {
    AlertCircle,
    Bell,
    CheckCircle2,
    CheckSquare,
    ClipboardCheck,
    Clock,
    ExternalLink,
    MessageSquare,
    Send,
} from 'lucide-react';
import { Badge } from '@/Components/Badge';

export const NOTIFICATION_CATEGORIES = [
    'All',
    'Assignment',
    'Deadline',
    'Submission',
    'Review',
    'Completion',
    'Messages',
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export function getNotificationCategory(
    item: NotificationItem
): Exclude<NotificationCategory, 'All'> {
    const dataType = item.data.type || '';
    const type = item.data.notification_type || '';
    const status = (item.data.status || '').toLowerCase();
    const title = (item.data.title || '').toLowerCase();

    if (dataType === 'chat_message' || item.type.includes('NewChatMessageNotification')) {
        return 'Messages';
    }
    if (status === 'completed' || title.includes('approved') || title.includes('completed')) {
        return 'Completion';
    }
    if (type === 'task_deadline_approaching' || type === 'activity_reminder' || title.includes('deadline') || title.includes('due')) {
        return 'Deadline';
    }
    if (type === 'task_assigned' || type === 'activity_assigned' || title.includes('assigned')) {
        return 'Assignment';
    }
    if (type.includes('submitted') || title.includes('submission')) {
        return 'Submission';
    }
    if (type.includes('reviewed') || title.includes('returned') || title.includes('review')) {
        return 'Review';
    }
    return 'Assignment';
}

function getCategoryIcon(category: Exclude<NotificationCategory, 'All'>, status?: string) {
    switch (category) {
        case 'Messages':
            return <MessageSquare className="w-3.5 h-3.5 text-[color:var(--primary)] stroke-[2]" />;
        case 'Assignment':
            return <CheckSquare className="w-3.5 h-3.5 text-[color:var(--accent)] stroke-[2]" />;
        case 'Deadline':
            return <Clock className="w-3.5 h-3.5 text-[color:var(--primary)] stroke-[2]" />;
        case 'Submission':
            return <Send className="w-3.5 h-3.5 text-[color:var(--secondary)] stroke-[2]" />;
        case 'Completion':
            return <CheckCircle2 className="w-3.5 h-3.5 text-[color:var(--accent)] stroke-[2]" />;
        case 'Review':
            return status === 'Completed' ? (
                <ClipboardCheck className="w-3.5 h-3.5 text-[color:var(--accent)] stroke-[2]" />
            ) : (
                <AlertCircle className="w-3.5 h-3.5 text-[color:var(--primary)] stroke-[2]" />
            );
        default:
            return <Bell className="w-3.5 h-3.5 text-[color:var(--primary)] stroke-[2]" />;
    }
}

function formatExactTimestamp(isoString: string): string {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return date.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}

function formatCompactTime(item: NotificationItem): string {
    if (item.created_at_human) return item.created_at_human;
    const date = new Date(item.created_at);
    if (Number.isNaN(date.getTime())) return item.created_at;
    return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

interface NotificationRowProps {
    item: NotificationItem;
    onMarkAsRead: (id: string, actionUrl?: string) => void;
}

export const NotificationRow: React.FC<NotificationRowProps> = React.memo(
    ({ item, onMarkAsRead }) => {
        const isUnread = !item.read_at;
        const category = getNotificationCategory(item);
        const messageText = item.data.message || item.data.body || '';
        const actionUrl = item.data.action_url || item.data.url;
        const badgeVariant =
            category === 'Completion'
                ? 'accent'
                : category === 'Deadline'
                ? 'danger'
                : 'secondary';

        return (
            <div
                className={`px-3.5 py-2.5 flex items-start gap-3 transition-colors ${
                    isUnread
                        ? 'bg-[color:color-mix(in_srgb,var(--primary)_5%,var(--card))] border-l-[3px] border-l-[color:var(--primary)]'
                        : 'hover:bg-[color:var(--soft-surface)]/50'
                }`}
            >
                <div className="w-7 h-7 rounded-[6px] bg-[color:var(--card)] border border-[color:var(--border)] flex items-center justify-center shrink-0 mt-0.5">
                    {getCategoryIcon(category, item.data.status)}
                </div>

                <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                            <h3
                                className={`text-[0.84375rem] truncate ${
                                    isUnread ? 'font-bold' : 'font-semibold'
                                } text-[color:var(--text)]`}
                            >
                                {item.data.title || 'Notification'}
                            </h3>
                            <Badge variant={badgeVariant} className="shrink-0 text-[0.6875rem] px-1.5 py-0">
                                {category}
                            </Badge>
                        </div>

                        <span
                            className="text-[0.71875rem] text-[color:var(--muted)] tabular-nums shrink-0"
                            title={formatExactTimestamp(item.created_at)}
                        >
                            {formatCompactTime(item)}
                        </span>
                    </div>

                    {(messageText || item.data.sender_name) && (
                        <p className="text-[0.78125rem] text-[color:var(--muted)] mt-0.5 leading-snug line-clamp-2">
                            {category === 'Messages' && item.data.sender_name ? (
                                <>
                                    <span className="font-medium text-[color:var(--text)]">
                                        {item.data.sender_name}:
                                    </span>{' '}
                                    {messageText}
                                </>
                            ) : (
                                messageText
                            )}
                        </p>
                    )}

                    {(item.data.project?.title || actionUrl || isUnread) && (
                        <div className="flex items-center gap-3 mt-1.5 text-[0.71875rem]">
                            {item.data.project?.title && (
                                <span className="font-medium text-[color:var(--text)] truncate max-w-[260px]">
                                    {item.data.project.title}
                                </span>
                            )}

                            {actionUrl && (
                                <button
                                    type="button"
                                    onClick={() => onMarkAsRead(item.id, actionUrl)}
                                    className="font-semibold text-[color:var(--primary)] hover:underline cursor-pointer inline-flex items-center gap-1"
                                >
                                    <span>View details</span>
                                    <ExternalLink className="w-3 h-3" />
                                </button>
                            )}

                            {isUnread && (
                                <button
                                    type="button"
                                    onClick={() => onMarkAsRead(item.id)}
                                    className="font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer ml-auto"
                                >
                                    Mark as read
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </div>
        );
    }
);

NotificationRow.displayName = 'NotificationRow';

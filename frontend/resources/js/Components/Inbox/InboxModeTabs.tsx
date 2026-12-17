import React from 'react';
import { Link, usePage } from '@inertiajs/react';
import { PageProps } from '@/types';

interface InboxModeTabsProps {
    activeMode: 'messages' | 'notifications';
    messagesUnreadOverride?: number;
    notificationsUnreadOverride?: number;
    rightSlot?: React.ReactNode;
}

export const InboxModeTabs: React.FC<InboxModeTabsProps> = ({
    activeMode,
    messagesUnreadOverride,
    notificationsUnreadOverride,
    rightSlot,
}) => {
    const pageProps = usePage<PageProps>().props as any;
    const unreadMessages =
        messagesUnreadOverride !== undefined
            ? messagesUnreadOverride
            : pageProps.unread_messages_count ?? 0;
    const unreadNotifications =
        notificationsUnreadOverride !== undefined
            ? notificationsUnreadOverride
            : pageProps.notifications?.unread_count ?? 0;

    return (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
                <h1 className="font-heading text-[1.625rem] font-bold text-[color:var(--text)] tracking-tight leading-tight">
                    Inbox
                </h1>
                <p className="text-[0.84375rem] text-[color:var(--muted)] mt-1">
                    Committee messages and assignment alerts.
                </p>
            </div>

            <div className="flex items-center gap-3 flex-wrap shrink-0">
                <div
                    className="inline-flex items-center p-1 rounded-[8px] bg-[color:var(--soft-surface)] border border-[color:var(--border)]"
                    role="tablist"
                    aria-label="Inbox sections"
                >
                    <Link
                        href="/messages"
                        prefetch="click"
                        role="tab"
                        aria-selected={activeMode === 'messages'}
                        className={`px-3.5 min-h-[34px] inline-flex items-center rounded-[6px] text-[0.8125rem] font-medium transition-colors ${
                            activeMode === 'messages'
                                ? 'bg-[color:var(--surface)] text-[color:var(--text)] font-semibold border border-[color:var(--border)]'
                                : 'text-[color:var(--muted)] hover:text-[color:var(--text)] border border-transparent'
                        }`}
                    >
                        Messages{unreadMessages > 0 ? ` (${unreadMessages})` : ''}
                    </Link>

                    <Link
                        href="/notifications"
                        prefetch="click"
                        role="tab"
                        aria-selected={activeMode === 'notifications'}
                        className={`px-3.5 min-h-[34px] inline-flex items-center rounded-[6px] text-[0.8125rem] font-medium transition-colors ${
                            activeMode === 'notifications'
                                ? 'bg-[color:var(--surface)] text-[color:var(--text)] font-semibold border border-[color:var(--border)]'
                                : 'text-[color:var(--muted)] hover:text-[color:var(--text)] border border-transparent'
                        }`}
                    >
                        Notifications{unreadNotifications > 0 ? ` (${unreadNotifications})` : ''}
                    </Link>
                </div>

                {rightSlot && <div className="shrink-0">{rightSlot}</div>}
            </div>
        </div>
    );
};

import React, { useState, useMemo, useCallback } from 'react';
import { Head, router } from '@inertiajs/react';
import { AppLayout } from '@/Layouts/AppLayout';
import { NotificationItem } from '@/types';
import { Check } from 'lucide-react';
import { Button } from '@/Components/Button';
import { EmptyState } from '@/Components/EmptyState';
import { Pagination } from '@/Components/Pagination';
import {
    getNotificationCategory,
    NOTIFICATION_CATEGORIES,
    NotificationCategory,
    NotificationRow,
} from '@/Components/Notifications/NotificationRow';

interface NotificationsPageProps {
    notifications: {
        data: NotificationItem[];
        current_page: number;
        last_page: number;
        next_page_url: string | null;
        prev_page_url: string | null;
        total: number;
        per_page?: number;
    };
    unreadCount: number;
    filters?: {
        category?: string;
        unread_only?: boolean;
    };
}

function getDayGroup(
    createdDateStr: string
): 'Today' | 'Yesterday' | 'Earlier this week' | 'Older' {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);

    const oneWeekAgo = new Date(today);
    oneWeekAgo.setDate(today.getDate() - 7);

    const itemDate = new Date(createdDateStr);
    const itemDateDay = new Date(itemDate);
    itemDateDay.setHours(0, 0, 0, 0);

    if (itemDateDay.getTime() === today.getTime()) return 'Today';
    if (itemDateDay.getTime() === yesterday.getTime()) return 'Yesterday';
    if (itemDateDay > oneWeekAgo) return 'Earlier this week';
    return 'Older';
}

const NOTIFICATIONS_PER_PAGE = 3;

export default function NotificationsIndex({
    notifications,
    unreadCount,
    filters,
}: NotificationsPageProps) {
    const initialCategory = NOTIFICATION_CATEGORIES.includes(
        filters?.category as NotificationCategory
    )
        ? (filters?.category as NotificationCategory)
        : 'All';

    const [selectedCategory, setSelectedCategory] =
        useState<NotificationCategory>(initialCategory);
    const [unreadOnly, setUnreadOnly] = useState<boolean>(Boolean(filters?.unread_only));
    const [markingAll, setMarkingAll] = useState(false);
    const [clientPage, setClientPage] = useState(1);

    const items = notifications.data || [];

    const filteredItems = useMemo(() => {
        return items.filter((item) => {
            if (unreadOnly && item.read_at) return false;
            if (selectedCategory !== 'All' && getNotificationCategory(item) !== selectedCategory) {
                return false;
            }
            return true;
        });
    }, [items, selectedCategory, unreadOnly]);

    const totalItems = filteredItems.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / NOTIFICATIONS_PER_PAGE));
    const safePage = Math.min(Math.max(1, clientPage), totalPages);

    const paginatedItems = useMemo(() => {
        const start = (safePage - 1) * NOTIFICATIONS_PER_PAGE;
        return filteredItems.slice(start, start + NOTIFICATIONS_PER_PAGE);
    }, [filteredItems, safePage]);

    const handleCategoryChange = (cat: NotificationCategory) => {
        setSelectedCategory(cat);
        setClientPage(1);
    };

    const handleUnreadToggle = () => {
        setUnreadOnly((prev) => !prev);
        setClientPage(1);
    };

    const handleMarkAsRead = useCallback((id: string, actionUrl?: string) => {
        router.post(
            `/notifications/${id}/read`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    if (actionUrl) {
                        router.visit(actionUrl);
                    }
                },
            }
        );
    }, []);

    const handleMarkAllRead = () => {
        if (unreadCount === 0 || markingAll) return;
        setMarkingAll(true);
        router.post(
            '/notifications/mark-all-read',
            {},
            {
                preserveScroll: true,
                onFinish: () => setMarkingAll(false),
            }
        );
    };

    const groupedNotifications = useMemo(() => {
        const groups: Record<
            'Today' | 'Yesterday' | 'Earlier this week' | 'Older',
            NotificationItem[]
        > = {
            Today: [],
            Yesterday: [],
            'Earlier this week': [],
            Older: [],
        };

        paginatedItems.forEach((item) => {
            const groupKey = getDayGroup(item.created_at);
            groups[groupKey].push(item);
        });

        return (['Today', 'Yesterday', 'Earlier this week', 'Older'] as const)
            .map((key) => ({
                title: key,
                items: groups[key],
            }))
            .filter((g) => g.items.length > 0);
    }, [paginatedItems]);

    const handleServerBatchPage = (page: number) => {
        setClientPage(1);
        router.get('/notifications', { page }, { preserveState: true, preserveScroll: true });
    };

    return (
        <AppLayout hidePageHeadingBanner={true} pageKey="notifications">
            <Head title="Notifications" />

            <div className="space-y-4">
                {/* Clean Flat Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h1 className="font-heading text-2xl font-bold text-[color:var(--text)] tracking-tight leading-tight">
                            Notifications
                        </h1>
                        <p className="text-sm text-[color:var(--muted)] mt-0.5">
                            Task updates, review decisions, and alerts across your events.
                        </p>
                    </div>

                    <Button
                        variant="secondary"
                        size="sm"
                        disabled={unreadCount === 0 || markingAll}
                        onClick={handleMarkAllRead}
                        className="self-start sm:self-auto"
                    >
                        <Check className="w-3.5 h-3.5 mr-1.5" strokeWidth={2} />
                        <span>Mark all as read</span>
                    </Button>
                </div>

                {/* Borderless Category Filter Strip */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[color:var(--border)]">
                    <div className="flex flex-wrap items-center gap-1">
                        {NOTIFICATION_CATEGORIES.map((cat) => {
                            const isActive = selectedCategory === cat;
                            return (
                                <button
                                    key={cat}
                                    type="button"
                                    onClick={() => handleCategoryChange(cat)}
                                    className={`px-3 min-h-[34px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                                        isActive
                                            ? 'bg-[color:var(--accent)] text-white'
                                            : 'text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)]'
                                    }`}
                                >
                                    {cat}
                                </button>
                            );
                        })}
                    </div>

                    <button
                        type="button"
                        onClick={handleUnreadToggle}
                        className={`self-start sm:self-auto px-3 min-h-[34px] rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            unreadOnly
                                ? 'bg-[color:var(--accent)] text-white border-[color:var(--accent)]'
                                : 'border-[color:var(--border)] text-[color:var(--muted)] hover:text-[color:var(--text)] bg-[color:var(--surface)]'
                        }`}
                    >
                        Unread only{unreadCount > 0 ? ` (${unreadCount})` : ''}
                    </button>
                </div>

                {/* Single Clean Divided Notification Container */}
                {filteredItems.length === 0 ? (
                    <EmptyState
                        title="No notifications"
                        description={
                            unreadOnly
                                ? 'You have read all your notifications.'
                                : selectedCategory !== 'All'
                                  ? `No ${selectedCategory.toLowerCase()} notifications found.`
                                  : 'No alerts have been logged for your account yet.'
                        }
                        actionLabel={
                            unreadOnly || selectedCategory !== 'All'
                                ? 'Show all notifications'
                                : undefined
                        }
                        onAction={
                            unreadOnly || selectedCategory !== 'All'
                                ? () => {
                                      setSelectedCategory('All');
                                      setUnreadOnly(false);
                                      setClientPage(1);
                                  }
                                : undefined
                        }
                    />
                ) : (
                    <div className="space-y-3">
                        <div className="rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] divide-y divide-[color:var(--border)] overflow-hidden">
                            {groupedNotifications.map((group) => (
                                <React.Fragment key={group.title}>
                                    <div className="px-4 py-1.5 bg-[color:var(--soft-surface)]/55 text-[11px] font-mono font-semibold uppercase tracking-wider text-[color:var(--muted)]">
                                        {group.title}
                                    </div>
                                    {group.items.map((item) => (
                                        <NotificationRow
                                            key={item.id}
                                            item={item}
                                            onMarkAsRead={handleMarkAsRead}
                                        />
                                    ))}
                                </React.Fragment>
                            ))}
                        </div>

                        {/* Borderless Pagination */}
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1">
                            <Pagination
                                currentPage={safePage}
                                totalPages={totalPages}
                                totalItems={totalItems}
                                pageSize={NOTIFICATIONS_PER_PAGE}
                                onPageChange={setClientPage}
                            />

                            {notifications.last_page > 1 && (
                                <div className="flex items-center gap-2 text-xs font-mono text-[color:var(--muted)]">
                                    <span>
                                        Batch {notifications.current_page}/{notifications.last_page}
                                    </span>
                                    {notifications.prev_page_url && (
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            onClick={() =>
                                                handleServerBatchPage(notifications.current_page - 1)
                                            }
                                        >
                                            Newer
                                        </Button>
                                    )}
                                    {notifications.next_page_url && (
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            onClick={() =>
                                                handleServerBatchPage(notifications.current_page + 1)
                                            }
                                        >
                                            Older
                                        </Button>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </AppLayout>
    );
}

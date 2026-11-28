import React, { useState, useMemo, useCallback } from 'react';
import { Head, router } from '@inertiajs/react';
import { AppLayout } from '@/Layouts/AppLayout';
import { NotificationItem } from '@/types';
import { Check } from 'lucide-react';
import { Button } from '@/Components/Button';
import { Card } from '@/Components/Card';
import { EmptyState } from '@/Components/EmptyState';
import { Pagination } from '@/Components/Pagination';
import {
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

function getDayGroup(createdDateStr: string): 'Today' | 'Yesterday' | 'Earlier this week' | 'Older' {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);

    const oneWeekAgo = new Date(today);
    oneWeekAgo.setDate(today.getDate() - 7);

    const itemDate = new Date(createdDateStr);
    const itemDateDay = new Date(itemDate);
    itemDateDay.setHours(0, 0, 0, 0);

    if (itemDateDay.getTime() === today.getTime()) {
        return 'Today';
    }
    if (itemDateDay.getTime() === yesterday.getTime()) {
        return 'Yesterday';
    }
    if (itemDateDay > oneWeekAgo) {
        return 'Earlier this week';
    }
    return 'Older';
}

export default function NotificationsIndex({
    notifications,
    unreadCount,
    filters,
}: NotificationsPageProps) {
    const initialCategory = NOTIFICATION_CATEGORIES.includes(filters?.category as NotificationCategory)
        ? (filters?.category as NotificationCategory)
        : 'All';

    const [selectedCategory, setSelectedCategory] = useState<NotificationCategory>(initialCategory);
    const [unreadOnly, setUnreadOnly] = useState<boolean>(Boolean(filters?.unread_only));
    const [markingAll, setMarkingAll] = useState(false);

    const items = notifications.data || [];

    const visitWithFilters = useCallback(
        (category: NotificationCategory, unread: boolean, page = 1) => {
            const params: Record<string, string | number | boolean> = {};
            if (category !== 'All') params.category = category;
            if (unread) params.unread_only = 1;
            if (page > 1) params.page = page;

            router.get('/notifications', params, {
                preserveState: true,
                preserveScroll: true,
                replace: true,
            });
        },
        []
    );

    const handleCategoryChange = (cat: NotificationCategory) => {
        setSelectedCategory(cat);
        visitWithFilters(cat, unreadOnly, 1);
    };

    const handleUnreadToggle = () => {
        const next = !unreadOnly;
        setUnreadOnly(next);
        visitWithFilters(selectedCategory, next, 1);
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
        const groups: Record<'Today' | 'Yesterday' | 'Earlier this week' | 'Older', NotificationItem[]> = {
            Today: [],
            Yesterday: [],
            'Earlier this week': [],
            Older: [],
        };

        items.forEach((item) => {
            const groupKey = getDayGroup(item.created_at);
            groups[groupKey].push(item);
        });

        return (['Today', 'Yesterday', 'Earlier this week', 'Older'] as const)
            .map((key) => ({
                title: key,
                items: groups[key],
            }))
            .filter((g) => g.items.length > 0);
    }, [items]);

    const handlePageChange = (page: number) => {
        visitWithFilters(selectedCategory, unreadOnly, page);
    };

    return (
        <AppLayout hidePageHeadingBanner={true}>
            <Head title="Notifications" />

            <div className="space-y-4">
                {/* ══ 1. Page Header ══ */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[color:var(--border)]">
                    <div>
                        <h1 className="text-[24px] font-bold text-[color:var(--text)] tracking-tight">
                            Notifications
                        </h1>
                        <p className="text-[14px] text-[color:var(--muted)] mt-0.5">
                            {unreadCount > 0
                                ? `You have ${unreadCount} unread ${unreadCount === 1 ? 'notification' : 'notifications'}.`
                                : 'All notifications have been reviewed.'}
                        </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <Button
                            variant="secondary"
                            size="sm"
                            disabled={unreadCount === 0 || markingAll}
                            onClick={handleMarkAllRead}
                        >
                            <Check className="w-3.5 h-3.5 mr-1.5" strokeWidth={2} />
                            <span>Mark all as read</span>
                        </Button>
                    </div>
                </div>

                {/* ══ 2. Compact Category & Filter Bar ══ */}
                <Card padding="none" className="px-3 py-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                            {NOTIFICATION_CATEGORIES.map((cat) => {
                                const isActive = selectedCategory === cat;
                                return (
                                    <button
                                        key={cat}
                                        type="button"
                                        onClick={() => handleCategoryChange(cat)}
                                        className={`px-2.5 py-1 rounded-[6px] text-[12.5px] font-medium transition-colors cursor-pointer ${
                                            isActive
                                                ? 'bg-[color:var(--primary)] text-white'
                                                : 'text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)]'
                                        }`}
                                    >
                                        {cat}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex items-center shrink-0 self-end sm:self-auto">
                            <button
                                type="button"
                                onClick={handleUnreadToggle}
                                className={`px-2.5 py-1 rounded-[6px] text-[12.5px] font-medium border transition-colors cursor-pointer ${
                                    unreadOnly
                                        ? 'bg-[color:var(--primary)] text-white border-[color:var(--primary)]'
                                        : 'border-[color:var(--border)] text-[color:var(--muted)] hover:text-[color:var(--text)] bg-[color:var(--card)]'
                                }`}
                            >
                                Unread only {unreadCount > 0 && `(${unreadCount})`}
                            </button>
                        </div>
                    </div>
                </Card>

                {/* ══ 3. Notifications Grouped by Day ══ */}
                {items.length === 0 ? (
                    <EmptyState
                        title="No notifications"
                        description={
                            unreadOnly
                                ? 'You have read all your notifications.'
                                : selectedCategory !== 'All'
                                ? `No ${selectedCategory.toLowerCase()} notifications found.`
                                : 'No alerts have been logged for your account yet.'
                        }
                        actionLabel={unreadOnly || selectedCategory !== 'All' ? 'Show all notifications' : undefined}
                        onAction={
                            unreadOnly || selectedCategory !== 'All'
                                ? () => {
                                      setSelectedCategory('All');
                                      setUnreadOnly(false);
                                      visitWithFilters('All', false, 1);
                                  }
                                : undefined
                        }
                    />
                ) : (
                    <div className="space-y-4">
                        {groupedNotifications.map((group) => (
                            <div key={group.title} className="space-y-1.5">
                                <h2 className="text-[12px] font-bold uppercase tracking-wider text-[color:var(--muted)] px-1">
                                    {group.title}
                                </h2>

                                <Card padding="none" className="divide-y divide-[color:var(--border)] overflow-hidden">
                                    {group.items.map((item) => (
                                        <NotificationRow
                                            key={item.id}
                                            item={item}
                                            onMarkAsRead={handleMarkAsRead}
                                        />
                                    ))}
                                </Card>
                            </div>
                        ))}

                        {/* Server-side Pagination */}
                        {notifications.last_page > 1 && (
                            <Card padding="none" className="px-3 py-2 flex justify-center w-full">
                                <Pagination
                                    currentPage={notifications.current_page}
                                    totalPages={notifications.last_page}
                                    totalItems={notifications.total}
                                    pageSize={notifications.per_page || 15}
                                    onPageChange={handlePageChange}
                                />
                            </Card>
                        )}
                    </div>
                )}
            </div>
        </AppLayout>
    );
}

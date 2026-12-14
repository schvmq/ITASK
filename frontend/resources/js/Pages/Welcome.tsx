import React, { useMemo, useState, useCallback } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { motion, useReducedMotion } from 'motion/react';
import {
    AppLayout,
    openCreateProjectModal,
    openJoinProjectModal,
    openTaskPopup,
} from '@/Layouts/AppLayout';
import { NumberCounter } from '@/Components/NumberCounter';
import { staggerContainer, surfaceRiseVariant, SPRING_UI } from '@/animations';
import { can } from '@/lib/permissions';
import {
    PageProps,
    DashboardProject,
    DashboardCommittee,
    DashboardTask,
    PendingReviewItem,
    UpcomingDeliverableItem,
    DashboardStats,
    NotificationItem,
} from '@/types';
import {
    CheckCircle2,
    Plus,
    Sparkles,
    FileText,
    Users,
    BookOpen,
    CalendarDays,
    ShieldCheck,
    ChevronRight,
} from 'lucide-react';
import { Button } from '@/Components/Button';
import { Badge } from '@/Components/Badge';
import { Card } from '@/Components/Card';
import { Checkbox } from '@/Components/Checkbox';
import { StatusProgressBar } from '@/Components/StatusProgressBar';
import { calculateProgressPercentage, calculateTaskCompletionPercentage } from '@/lib/progress';

export interface PendingLeadershipInvitation {
    id: number;
    project_id: number;
    project_title?: string;
    initiator_name?: string;
    reason?: string;
    created_at?: string;
}

interface DashboardPageProps {
    primaryRole?: string;
    stats?: DashboardStats;
    projects?: DashboardProject[];
    committees?: DashboardCommittee[];
    assignedTasks?: DashboardTask[];
    pendingReviews?: PendingReviewItem[];
    upcomingDeliverables?: UpcomingDeliverableItem[];
    recentNotifications?: NotificationItem[];
    pendingLeadershipInvitations?: PendingLeadershipInvitation[];
    unreadNotificationsCount?: number;
}

function getTimeGreeting(): string {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
}

function formatDueRelativeChip(dueDate?: string | null, isOverdue?: boolean): string {
    if (!dueDate) return 'No due date';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(`${dueDate.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(due.getTime())) return dueDate;
    const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < -1) return `${Math.abs(diffDays)} days ago`;
    if (diffDays === -1) return 'Yesterday';
    if (isOverdue && diffDays <= 0) return 'Today';
    if (diffDays === 0) return 'Due today';
    if (diffDays === 1) return 'Tomorrow';
    return `in ${diffDays} days`;
}

export default function Welcome({
    primaryRole = 'Project Member',
    stats,
    projects = [],
    assignedTasks = [],
    pendingReviews = [],
    upcomingDeliverables = [],
    pendingLeadershipInvitations = [],
    unreadNotificationsCount = 0,
}: DashboardPageProps) {
    const page = usePage<PageProps>();
    const { auth } = page.props;
    const [completingTaskIds, setCompletingTaskIds] = useState<Set<string>>(new Set());

    const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
    const todayFormatted = useMemo(
        () =>
            new Date().toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
            }),
        []
    );

    const overdueTasks = useMemo(
        () => assignedTasks.filter((t) => t.is_overdue && t.status !== 'Completed'),
        [assignedTasks]
    );

    const overdueEventsCount = useMemo(
        () =>
            projects.filter(
                (p) =>
                    Boolean((p as any).is_overdue) ||
                    (Boolean(p.end_date) && p.end_date! < todayStr && p.status !== 'Completed')
            ).length,
        [projects, todayStr]
    );

    const [locallyCompletedTaskIds, setLocallyCompletedTaskIds] = useState<Set<string>>(new Set());
    const [locallyUncompletedTaskIds, setLocallyUncompletedTaskIds] = useState<Set<string>>(
        new Set()
    );

    const isTaskCompleted = useCallback(
        (taskId: string, initialStatus: string) => {
            const idStr = String(taskId);
            if (locallyCompletedTaskIds.has(idStr)) return true;
            if (locallyUncompletedTaskIds.has(idStr)) return false;
            return initialStatus === 'Completed';
        },
        [locallyCompletedTaskIds, locallyUncompletedTaskIds]
    );

    const handleToggleAssignedTask = useCallback(
        (task: DashboardTask) => {
            const taskIdStr = String(task.id);
            const isDone = isTaskCompleted(taskIdStr, task.status);

            if (isDone) {
                setLocallyCompletedTaskIds((prev) => {
                    const next = new Set(prev);
                    next.delete(taskIdStr);
                    return next;
                });
                setLocallyUncompletedTaskIds((prev) => new Set(prev).add(taskIdStr));
            } else {
                setLocallyUncompletedTaskIds((prev) => {
                    const next = new Set(prev);
                    next.delete(taskIdStr);
                    return next;
                });
                setLocallyCompletedTaskIds((prev) => new Set(prev).add(taskIdStr));
            }

            setCompletingTaskIds((prev) => new Set(prev).add(`task-${taskIdStr}`));

            if (!isDone && task.requires_review) {
                router.post(
                    `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}/tasks/${task.id}/submit`,
                    {},
                    {
                        preserveScroll: true,
                        onFinish: () => {
                            setCompletingTaskIds((prev) => {
                                const updated = new Set(prev);
                                updated.delete(`task-${taskIdStr}`);
                                return updated;
                            });
                        },
                    }
                );
            } else {
                const nextStatus = isDone ? 'In Progress' : 'Completed';
                router.patch(
                    `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}/tasks/${task.id}`,
                    { status: nextStatus },
                    {
                        preserveScroll: true,
                        onFinish: () => {
                            setCompletingTaskIds((prev) => {
                                const updated = new Set(prev);
                                updated.delete(`task-${taskIdStr}`);
                                return updated;
                            });
                        },
                    }
                );
            }
        },
        [isTaskCompleted]
    );

    // Hierarchy ordered tasks for "Do this next"
    const hierarchyOrderedTasks = useMemo(() => {
        return [...assignedTasks].sort((a, b) => {
            const aDone = isTaskCompleted(String(a.id), a.status);
            const bDone = isTaskCompleted(String(b.id), b.status);
            if (aDone !== bDone) return aDone ? 1 : -1;

            const getHierarchyRank = (t: DashboardTask) => {
                if (t.is_overdue) return 1;
                if (t.status === 'Returned') return 2;
                if (t.due_date === todayStr) return 3;
                if (t.status === 'Under Review') return 4;
                if (t.is_approaching) return 5;
                if (t.status === 'In Progress') return 6;
                return 7;
            };

            const rankDiff = getHierarchyRank(a) - getHierarchyRank(b);
            if (rankDiff !== 0) return rankDiff;
            return (a.due_date || '9999-99-99').localeCompare(b.due_date || '9999-99-99');
        });
    }, [assignedTasks, isTaskCompleted, todayStr]);

    const openAssignedTasks = useMemo(
        () => hierarchyOrderedTasks.filter((t) => !isTaskCompleted(String(t.id), t.status)),
        [hierarchyOrderedTasks, isTaskCompleted]
    );
    const topPriorityTask = openAssignedTasks[0] || null;

    // Approaching tasks (due today through 3 days before deadline)
    const approachingTasks = useMemo(() => {
        return assignedTasks
            .filter((t) => {
                if (t.is_overdue || t.status === 'Completed') return false;
                if (t.is_approaching) return true;
                if (typeof t.days_until_due === 'number') {
                    return t.days_until_due >= 0 && t.days_until_due <= 3;
                }
                return t.due_date === todayStr;
            })
            .sort((a, b) => (a.due_date || '9999-99-99').localeCompare(b.due_date || '9999-99-99'));
    }, [assignedTasks, todayStr]);

    // Compact attention items (overdue, returned, 3-day closing deadlines, reviews, alerts)
    const attentionItems = useMemo(() => {
        const items: Array<{
            id: string;
            title: string;
            subtitle: string;
            actionLabel: string;
            actionUrl: string;
            urgency: 'overdue' | 'approaching' | 'review' | 'info';
            rawTask?: DashboardTask;
            projectId?: string;
        }> = [];

        const describeClosingDeadline = (dueDate?: string | null, daysUntilDue?: number | null) => {
            if (typeof daysUntilDue === 'number') {
                if (daysUntilDue === 0) return 'is due today';
                if (daysUntilDue === 1) return 'is due tomorrow';
                return `is due in ${daysUntilDue} days`;
            }
            if (dueDate === todayStr) return 'is due today';
            return 'deadline is within 3 days';
        };

        overdueTasks.forEach((task) => {
            items.push({
                id: `task-${task.id}`,
                title: `${task.title} is past its deadline`,
                subtitle: `${task.project.title} · ${task.committee.name}`,
                actionLabel: 'Open',
                actionUrl: task.action_url,
                urgency: 'overdue',
                rawTask: task,
            });
        });

        assignedTasks
            .filter((t) => t.status === 'Returned' && !overdueTasks.some((o) => o.id === t.id))
            .forEach((task) => {
                items.push({
                    id: `ret-${task.id}`,
                    title: `${task.title} was returned for revision`,
                    subtitle: `${task.project.title} · ${task.committee.name}`,
                    actionLabel: 'Revise',
                    actionUrl: task.action_url,
                    urgency: 'overdue',
                    rawTask: task,
                });
            });

        approachingTasks
            .filter((t) => !items.some((i) => i.rawTask?.id === t.id))
            .forEach((task) => {
                items.push({
                    id: `closing-task-${task.id}`,
                    title: `${task.title} ${describeClosingDeadline(task.due_date, task.days_until_due)}`,
                    subtitle: `${task.project.title} · ${task.committee.name}`,
                    actionLabel: 'Open',
                    actionUrl: task.action_url,
                    urgency: 'approaching',
                    rawTask: task,
                });
            });

        upcomingDeliverables.forEach((deliv) => {
            if (deliv.is_overdue) {
                items.push({
                    id: `deliv-overdue-${deliv.id}`,
                    title: `Deliverable: ${deliv.title} is past its deadline`,
                    subtitle: `${deliv.project.title} · ${deliv.committee.name}`,
                    actionLabel: 'Open',
                    actionUrl: deliv.action_url,
                    urgency: 'overdue',
                });
            } else if (deliv.is_approaching) {
                items.push({
                    id: `deliv-closing-${deliv.id}`,
                    title: `Deliverable: ${deliv.title} ${describeClosingDeadline(deliv.due_date, deliv.days_until_due)}`,
                    subtitle: `${deliv.project.title} · ${deliv.committee.name}`,
                    actionLabel: 'Open',
                    actionUrl: deliv.action_url,
                    urgency: 'approaching',
                });
            }
        });

        pendingReviews.forEach((review) => {
            items.push({
                id: `rev-${review.type}-${review.id}`,
                title: `${review.title} awaiting review`,
                subtitle: `${review.project.title} · ${review.committee.name}`,
                actionLabel: 'Review',
                actionUrl: review.action_url,
                urgency: 'review',
            });
        });

        if (unreadNotificationsCount > 0 && items.length < 5) {
            items.push({
                id: 'notif-unread',
                title: `${unreadNotificationsCount} unread ${unreadNotificationsCount === 1 ? 'notification' : 'notifications'}`,
                subtitle: 'Task, deliverable, and committee updates in your inbox.',
                actionLabel: 'View all',
                actionUrl: '/notifications',
                urgency: 'info',
            });
        }

        return items.slice(0, 5);
    }, [overdueTasks, assignedTasks, approachingTasks, upcomingDeliverables, pendingReviews, unreadNotificationsCount, todayStr]);

    const createProjectPerm = useMemo(() => {
        return can(
            {
                id: auth?.user?.id,
                name: auth?.user?.name,
                is_admin: auth?.user?.is_admin,
                primaryRole,
                userRoles: (page.props as any).userRoles,
            },
            'create_project'
        );
    }, [auth?.user, primaryRole, page.props]);

    const handleTemplateClick = (title: string, description: string) => {
        if (!createProjectPerm.allowed) return;
        openCreateProjectModal({ title, description });
    };

    // Unified 7-day strip (Sun-Sat starting today)
    const weekStripDays = useMemo(() => {
        const start = new Date();
        start.setHours(0, 0, 0, 0);

        return Array.from({ length: 7 }, (_, idx) => {
            const d = new Date(start);
            d.setDate(start.getDate() + idx);
            const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
            const dayNum = d.getDate();

            const dayTasks = assignedTasks.filter(
                (t) => t.status !== 'Completed' && t.due_date === iso
            );
            const dayEvents = projects.filter((p) => p.end_date === iso && p.status !== 'Completed');

            return {
                iso,
                label: `${dayName} ${dayNum}`,
                isToday: idx === 0,
                tasks: dayTasks,
                events: dayEvents,
            };
        });
    }, [assignedTasks, projects]);

    const hasUpcomingWeekItems = useMemo(
        () => weekStripDays.some((day) => day.tasks.length > 0 || day.events.length > 0),
        [weekStripDays]
    );

    const handleOpenTaskInPopup = useCallback((task: DashboardTask) => {
        openTaskPopup({
            id: task.id,
            title: task.title,
            description: (task as any).description ?? null,
            status: task.status,
            priority: (task as any).priority ?? 'Medium',
            started_at: (task as any).started_at ?? null,
            started_at_date: (task as any).started_at_date ?? null,
            due_date: task.due_date,
            due_date_raw: task.due_date ? task.due_date.slice(0, 10) : null,
            due_date_formatted: task.due_date_formatted,
            requires_review: task.requires_review,
            review_feedback: (task as any).review_feedback ?? null,
            is_assigned_to_me: true,
            assignee: (task as any).assignee ?? null,
            assignees: (task as any).assignees ?? undefined,
            checklist_items: (task as any).checklist_items ?? [],
            evidences: (task as any).evidences ?? [],
            project: task.project,
            committee: task.committee,
            activity: task.activity,
            can: (task as any).can,
        });
    }, []);

    const isFirstLogin = projects.length === 0;
    const isAdmin = Boolean(auth?.user?.is_admin);
    const needsSkillOnboarding = Boolean((auth?.user as any)?.needs_skill_onboarding) && !isAdmin;
    const firstName = auth?.user?.name ? auth.user.name.split(' ')[0] : 'there';

    const subtitleText = useMemo(() => {
        const taskPart = `${openAssignedTasks.length} ${openAssignedTasks.length === 1 ? 'task' : 'tasks'} assigned to you`;
        if (overdueEventsCount > 0) {
            return `${todayFormatted} · ${taskPart}, ${overdueEventsCount} overdue ${overdueEventsCount === 1 ? 'event' : 'events'} requiring review.`;
        }
        if (overdueTasks.length > 0) {
            return `${todayFormatted} · ${taskPart}, ${overdueTasks.length} overdue.`;
        }
        return `${todayFormatted} · ${taskPart}.`;
    }, [todayFormatted, openAssignedTasks.length, overdueEventsCount, overdueTasks.length]);

    const workspaceProgressPct = useMemo(() => {
        const totalTasks = assignedTasks.length || (stats?.assignedTasksCount ?? 0);
        const doneTasks =
            assignedTasks.filter((t) => isTaskCompleted(String(t.id), t.status)).length ||
            (stats?.completedTasksCount ?? 0);
        if (totalTasks > 0) {
            return calculateProgressPercentage(doneTasks, totalTasks);
        }
        if (projects.length > 0) {
            return Math.round(
                projects.reduce((sum, p) => sum + (p.progressPercentage || 0), 0) / projects.length
            );
        }
        return 0;
    }, [assignedTasks, stats, isTaskCompleted, projects]);

    const overdueDeliverablesCount = useMemo(() => {
        const overdueDeliv = upcomingDeliverables.filter((d) => d.is_overdue).length;
        return overdueDeliv || overdueTasks.length || overdueEventsCount;
    }, [upcomingDeliverables, overdueTasks.length, overdueEventsCount]);

    const activeEventsCount = useMemo(
        () => stats?.activeProjectsCount ?? projects.filter((p) => p.status !== 'Archived').length,
        [stats, projects]
    );

    const dueTodayItems = useMemo(() => {
        const items: Array<{ id: string; title: string; meta: string; onClick: () => void }> = [];
        assignedTasks
            .filter((t) => t.status !== 'Completed' && t.due_date === todayStr)
            .forEach((t) =>
                items.push({
                    id: `today-t-${t.id}`,
                    title: t.title,
                    meta: `Task · today`,
                    onClick: () => handleOpenTaskInPopup(t),
                })
            );
        upcomingDeliverables
            .filter((d) => d.due_date === todayStr || d.days_until_due === 0)
            .forEach((d) =>
                items.push({
                    id: `today-d-${d.id}`,
                    title: d.title,
                    meta: `Deliverable · today`,
                    onClick: () => router.visit(d.action_url),
                })
            );
        return items;
    }, [assignedTasks, upcomingDeliverables, todayStr, handleOpenTaskInPopup]);

    const centerOrbitItems = useMemo(() => {
        const list = [...dueTodayItems];
        if (list.length < 4) {
            upcomingDeliverables
                .filter((d) => !list.some((x) => x.id === `today-d-${d.id}`))
                .slice(0, 4 - list.length)
                .forEach((d) =>
                    list.push({
                        id: `up-d-${d.id}`,
                        title: d.title,
                        meta: `Deliverable · ${d.due_date_formatted || formatDueRelativeChip(d.due_date, d.is_overdue)}`,
                        onClick: () => router.visit(d.action_url),
                    })
                );
        }
        if (list.length < 4) {
            openAssignedTasks
                .filter((t) => !list.some((x) => x.id === `today-t-${t.id}`))
                .slice(0, 4 - list.length)
                .forEach((t) =>
                    list.push({
                        id: `up-t-${t.id}`,
                        title: t.title,
                        meta: `Task · ${formatDueRelativeChip(t.due_date, t.is_overdue)}`,
                        onClick: () => handleOpenTaskInPopup(t),
                    })
                );
        }
        return list.slice(0, 4);
    }, [dueTodayItems, upcomingDeliverables, openAssignedTasks, handleOpenTaskInPopup]);

    const prefersReducedMotion = useReducedMotion();

    const floatingCardSpecs = [
        { offsetClass: 'sm:self-start sm:ml-6 lg:ml-8', duration: 4.4, delay: 0 },
        { offsetClass: 'sm:self-end sm:mr-2 lg:mr-4', duration: 5.1, delay: 0.6 },
        { offsetClass: 'sm:self-center sm:ml-10 lg:ml-14', duration: 4.7, delay: 1.1 },
        { offsetClass: 'sm:self-start sm:ml-2 lg:ml-4', duration: 5.4, delay: 0.35 },
    ] as const;

    return (
        <AppLayout hidePageHeadingBanner={true}>
            <Head title={`${getTimeGreeting()}, ${firstName} — ITASK`} />

            {/* Subtle Animated Plain-White Architectural Dot-Matrix Backdrop (Zero Gradients) */}
            <div className="itask-home-dotfield" aria-hidden="true" />

            <motion.div
                variants={staggerContainer}
                initial="hidden"
                animate="visible"
                className="relative z-10 space-y-5 pt-1"
            >
                {/* ══ Pending Leadership Invitations (Chairperson Transfer FR15) ══ */}
                {pendingLeadershipInvitations.length > 0 && (
                    <motion.div variants={surfaceRiseVariant} className="space-y-3">
                        {pendingLeadershipInvitations.map((inv) => (
                            <div
                                key={inv.id}
                                className="p-4 sm:p-5 rounded-[16px] border border-[color:var(--status-info-border)] bg-[color:var(--status-info-bg)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                            >
                                <div className="flex items-start gap-3">
                                    <div className="p-2 rounded-[10px] bg-[color:var(--status-info)] text-white shrink-0">
                                        <Users className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-sm font-bold text-[color:var(--text)]">
                                                Event Chairperson Leadership Invitation
                                            </span>
                                            <Badge variant="accent">Response Required</Badge>
                                        </div>
                                        <p className="text-[0.8125rem] text-[color:var(--muted)] mt-1">
                                            <strong className="text-[color:var(--text)]">{inv.initiator_name}</strong> invited you to take over as{' '}
                                            <strong className="text-[color:var(--text)]">Chairperson</strong> for <strong className="text-[color:var(--text)]">"{inv.project_title}"</strong>.
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <Button
                                        size="sm"
                                        variant="primary"
                                        onClick={() =>
                                            router.post(`/projects/${inv.project_id}/transfers/${inv.id}/accept`)
                                        }
                                    >
                                        Accept
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        onClick={() =>
                                            router.post(`/projects/${inv.project_id}/transfers/${inv.id}/decline`)
                                        }
                                    >
                                        Decline
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </motion.div>
                )}

                {/* ══ Skill Onboarding Banner ══ */}
                {needsSkillOnboarding && (
                    <motion.div
                        variants={surfaceRiseVariant}
                        className="px-4 py-3 rounded-[14px] border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-2xs)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                        <div className="flex items-center gap-2.5 min-w-0">
                            <Sparkles className="w-4 h-4 text-[color:var(--accent)] shrink-0" />
                            <p className="text-[0.8125rem] text-[color:var(--text)] truncate">
                                Complete your <strong>18-skill profile</strong> for committee assignment suggestions.
                            </p>
                        </div>
                        <Link href="/profile?tab=skills" className="shrink-0">
                            <Button variant="secondary" size="sm">
                                Complete Profile
                            </Button>
                        </Link>
                    </motion.div>
                )}

                {/* Admin Console Shortcut Header */}
                {isAdmin && (
                    <motion.div
                        variants={surfaceRiseVariant}
                        className="flex flex-col sm:flex-row sm:items-end justify-between gap-3"
                    >
                        <div>
                            <h1 className="font-heading text-3xl font-bold text-[color:var(--text)] tracking-[-0.03em] leading-tight">
                                {getTimeGreeting()}, {firstName}
                            </h1>
                            <p className="text-sm text-[color:var(--muted)] mt-1">{subtitleText}</p>
                        </div>
                        <Link href="/admin/dashboard" className="shrink-0">
                            <Button
                                variant="primary"
                                size="md"
                                leftIcon={<ShieldCheck className="w-4 h-4 shrink-0" />}
                            >
                                Open Admin Console
                            </Button>
                        </Link>
                    </motion.div>
                )}

                {/* First Login Onboarding */}
                {isFirstLogin && !isAdmin && (
                    <motion.div variants={surfaceRiseVariant}>
                        <Card className="p-5 sm:p-6 space-y-4">
                            <div className="flex items-start justify-between gap-4 flex-wrap">
                                <div>
                                    <h2 className="font-heading text-lg font-bold text-[color:var(--text)]">
                                        Get started with ITASK
                                    </h2>
                                    <p className="text-[0.8125rem] text-[color:var(--muted)] mt-1">
                                        Create an event directly, import an official Special Order, or join with an invitation code.
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    {createProjectPerm.allowed && (
                                        <Button
                                            variant="primary"
                                            size="sm"
                                            onClick={() => openCreateProjectModal()}
                                            leftIcon={<Plus className="w-4 h-4" />}
                                        >
                                            Create event
                                        </Button>
                                    )}
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => openJoinProjectModal()}
                                    >
                                        Join with code
                                    </Button>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-[color:var(--border)]">
                                <button
                                    type="button"
                                    onClick={() =>
                                        handleTemplateClick(
                                            'CCIS Accreditation Visit Task Force',
                                            'Institutional accreditation self-survey tasks, documents, and exhibit preparations.'
                                        )
                                    }
                                    className="p-3 min-h-[44px] text-left rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] hover:border-[color:var(--accent)] transition-colors cursor-pointer text-[0.8125rem] font-medium"
                                >
                                    <BookOpen className="w-4 h-4 text-[color:var(--accent)] mb-1" />
                                    Accreditation Visit
                                </button>
                                <button
                                    type="button"
                                    onClick={() =>
                                        handleTemplateClick(
                                            'Curriculum Revision Technical Working Group',
                                            'Program curricular redesign, syllabus updates, and stakeholder consultations.'
                                        )
                                    }
                                    className="p-3 min-h-[44px] text-left rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] hover:border-[color:var(--accent)] transition-colors cursor-pointer text-[0.8125rem] font-medium"
                                >
                                    <Users className="w-4 h-4 text-[color:var(--accent)] mb-1" />
                                    Curriculum Revision TWG
                                </button>
                                <button
                                    type="button"
                                    onClick={() =>
                                        handleTemplateClick(
                                            'College Days & IT Congress Coordination',
                                            'Event logistics, committees, symposium coordination, and registration.'
                                        )
                                    }
                                    className="p-3 min-h-[44px] text-left rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] hover:border-[color:var(--accent)] transition-colors cursor-pointer text-[0.8125rem] font-medium"
                                >
                                    <CalendarDays className="w-4 h-4 text-[color:var(--accent)] mb-1" />
                                    College Days / Congress
                                </button>
                                <button
                                    type="button"
                                    onClick={() =>
                                        handleTemplateClick(
                                            'Faculty Research Colloquium Committee',
                                            'Research presentation scheduling, peer reviews, and proceedings documentation.'
                                        )
                                    }
                                    className="p-3 min-h-[44px] text-left rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] hover:border-[color:var(--accent)] transition-colors cursor-pointer text-[0.8125rem] font-medium"
                                >
                                    <FileText className="w-4 h-4 text-[color:var(--accent)] mb-1" />
                                    Research Colloquium
                                </button>
                            </div>
                        </Card>
                    </motion.div>
                )}

                {/* ══ Main 3-Column Editorial Bento (Fluid rem Tracks for Accessibility Font Scaling) ══ */}
                {!isAdmin && (
                    <div className="grid grid-cols-1 lg:grid-cols-[minmax(14rem,16.5rem)_minmax(0,1fr)_minmax(15.5rem,18.5rem)] gap-5 items-start">
                        {/* ── LEFT COLUMN: Greeting, Progress, Stat Tiles, Your Events ── */}
                        <motion.div variants={surfaceRiseVariant} className="space-y-4">
                            <div className="pt-1">
                                <h1 className="font-heading text-[2rem] sm:text-[2.25rem] font-bold text-[color:var(--text)] tracking-[-0.035em] leading-[1.08]">
                                    {getTimeGreeting()},
                                    <br />
                                    {firstName}
                                </h1>
                            </div>

                            {/* Workspace Progress Card */}
                            <Card padding="sm" className="space-y-3">
                                <p className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                    WORKSPACE PROGRESS
                                </p>
                                <div className="flex items-baseline gap-1.5">
                                    <NumberCounter
                                        value={workspaceProgressPct}
                                        className="text-[2rem] font-bold leading-none text-[color:var(--text)] tracking-[-0.03em]"
                                    />
                                    <span className="font-mono text-xs text-[color:var(--muted)]">
                                        % complete
                                    </span>
                                </div>
                                <div className="grid grid-cols-7 gap-1 pt-1">
                                    {weekStripDays.map((d) => {
                                        const hasLoad = d.tasks.length > 0 || d.events.length > 0;
                                        return (
                                            <div key={`dot-${d.iso}`} className="flex flex-col items-center gap-1">
                                                <span className="font-mono text-[0.625rem] text-[color:var(--muted)]">
                                                    {d.label.slice(0, 1)}
                                                </span>
                                                <span
                                                    className={`w-1.5 h-1.5 rounded-full ${
                                                        d.isToday
                                                            ? 'bg-[color:var(--accent)]'
                                                            : hasLoad
                                                              ? 'bg-[color:var(--text)]'
                                                              : 'bg-[color:var(--border-strong)]'
                                                    }`}
                                                />
                                            </div>
                                        );
                                    })}
                                </div>
                            </Card>

                            {/* 2-Up Metric Tiles (Warm Ember + Deep Slate Teal) */}
                            <div className="grid grid-cols-2 gap-3">
                                <Link
                                    href="/my-tasks?due=OVERDUE"
                                    prefetch
                                    className="rounded-[18px] bg-[#C94A0C] text-white p-4 flex flex-col justify-between min-h-[108px] shadow-[var(--glass-shadow)] hover:-translate-y-[2px] transition-transform"
                                >
                                    <NumberCounter
                                        value={overdueDeliverablesCount}
                                        className="text-[1.75rem] font-bold leading-none text-white"
                                    />
                                    <span className="text-[0.75rem] font-medium text-white/90 leading-snug mt-3">
                                        Overdue items
                                    </span>
                                </Link>

                                <Link
                                    href="/projects"
                                    prefetch
                                    className="rounded-[18px] bg-[#0F4C64] text-white p-4 flex flex-col justify-between min-h-[108px] shadow-[var(--glass-shadow)] hover:-translate-y-[2px] transition-transform"
                                >
                                    <NumberCounter
                                        value={activeEventsCount}
                                        className="text-[1.75rem] font-bold leading-none text-white"
                                    />
                                    <span className="text-[0.75rem] font-medium text-white/90 leading-snug mt-3">
                                        Active events
                                    </span>
                                </Link>
                            </div>

                            {/* Your Events Compact Card */}
                            <Card padding="none" className="overflow-hidden">
                                <div className="px-4 py-3 flex items-center justify-between border-b border-[color:var(--border)]">
                                    <span className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                        YOUR EVENTS
                                    </span>
                                    <Link
                                        href="/projects"
                                        prefetch
                                        className="text-xs font-semibold text-[color:var(--accent-text)] hover:underline"
                                    >
                                        View all
                                    </Link>
                                </div>
                                {projects.length === 0 ? (
                                    <p className="p-4 text-xs text-[color:var(--muted)]">
                                        No active events yet.
                                    </p>
                                ) : (
                                    <div className="divide-y divide-[color:var(--border)]">
                                        {projects.slice(0, 4).map((p) => {
                                            const initials = p.title
                                                .split(/\s+/)
                                                .slice(0, 2)
                                                .map((w) => w[0]?.toUpperCase() ?? '')
                                                .join('');
                                            const prog = Math.round(p.progressPercentage || 0);
                                            return (
                                                <Link
                                                    key={p.id}
                                                    href={`/projects/${p.id}`}
                                                    prefetch
                                                    className="px-4 py-2.5 flex items-center justify-between gap-2.5 hover:bg-[color:var(--soft-surface)]/70 transition-colors group"
                                                >
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <span className="w-7 h-7 rounded-full bg-[#0F171E] dark:bg-[#F3F4F6] text-white dark:text-[#0F171E] font-mono text-[0.625rem] font-bold flex items-center justify-center shrink-0">
                                                            {initials || 'EV'}
                                                        </span>
                                                        <div className="min-w-0">
                                                            <p className="text-xs font-semibold text-[color:var(--text)] group-hover:text-[color:var(--accent)] truncate transition-colors">
                                                                {p.title}
                                                            </p>
                                                            <p className="text-[0.6875rem] text-[color:var(--muted)] truncate">
                                                                {p.role || 'Member'}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <span className="px-2 py-0.5 rounded-[6px] bg-[color:var(--soft-surface)] font-mono text-[0.6875rem] font-semibold text-[color:var(--text)] shrink-0 tabular-nums">
                                                        {prog}%
                                                    </span>
                                                </Link>
                                            );
                                        })}
                                    </div>
                                )}
                            </Card>
                        </motion.div>

                        {/* ── CENTER COLUMN: Animated Orbital Due-Today Stage + Staggered Floating Cards ── */}
                        <motion.div
                            variants={surfaceRiseVariant}
                            className="relative flex flex-col items-center justify-center py-4 lg:py-6 px-1 sm:px-2 space-y-5 min-w-0"
                        >
                            {/* Subtle Rotating Concentric Hairline Orbits Behind Center Stage */}
                            <div
                                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
                                aria-hidden="true"
                            >
                                <svg
                                    viewBox="0 0 420 420"
                                    className="w-[22rem] h-[22rem] sm:w-[25rem] sm:h-[25rem] max-w-full opacity-90"
                                    fill="none"
                                >
                                    <g className="itask-orbit-cw">
                                        <circle
                                            cx="210"
                                            cy="210"
                                            r="186"
                                            stroke="var(--border-strong)"
                                            strokeOpacity="0.45"
                                            strokeWidth="1"
                                            strokeDasharray="4 6"
                                        />
                                        <circle cx="210" cy="24" r="3.5" fill="var(--accent)" />
                                    </g>
                                    <g className="itask-orbit-ccw">
                                        <circle
                                            cx="210"
                                            cy="210"
                                            r="132"
                                            stroke="var(--border-strong)"
                                            strokeOpacity="0.38"
                                            strokeWidth="1"
                                        />
                                        <circle cx="342" cy="210" r="3" fill="var(--accent-2)" />
                                    </g>
                                </svg>
                            </div>

                            {/* Top Scattered Floating Card (above focal ring — breaks straight column) */}
                            {centerOrbitItems[0] && (
                                <motion.button
                                    key={centerOrbitItems[0].id}
                                    type="button"
                                    onClick={centerOrbitItems[0].onClick}
                                    animate={prefersReducedMotion ? undefined : { y: [0, -6, 0] }}
                                    transition={{
                                        duration: floatingCardSpecs[0].duration,
                                        repeat: Infinity,
                                        ease: 'easeInOut',
                                        delay: floatingCardSpecs[0].delay,
                                    }}
                                    whileHover={prefersReducedMotion ? undefined : { y: -8, scale: 1.03 }}
                                    whileTap={{ scale: 0.98 }}
                                    className={`relative z-10 w-full sm:w-auto sm:min-w-[12.5rem] sm:max-w-[17rem] text-left bg-[color:var(--surface)] border border-[color:var(--border)] hover:border-[color:var(--accent)] rounded-[14px] shadow-[var(--glass-shadow)] hover:shadow-[var(--glass-shadow-hover)] transition-[border-color,box-shadow] px-4 py-3 cursor-pointer group ${floatingCardSpecs[0].offsetClass}`}
                                >
                                    <p className="text-[0.8125rem] font-semibold text-[color:var(--text)] group-hover:text-[color:var(--accent)] leading-snug break-words transition-colors">
                                        {centerOrbitItems[0].title}
                                    </p>
                                    <p className="font-mono text-[0.6875rem] text-[color:var(--muted)] mt-1 leading-snug break-words">
                                        {centerOrbitItems[0].meta}
                                    </p>
                                </motion.button>
                            )}

                            {/* Middle Row: Animated Due-Today Focal Ring + Organically Staggered Floating Cards */}
                            <div className="relative z-10 flex flex-col sm:flex-row items-center justify-center gap-5 sm:gap-6 w-full max-w-[34rem]">
                                <Link
                                    href="/calendar"
                                    prefetch
                                    className="relative w-[10.5rem] h-[10.5rem] rounded-full flex items-center justify-center shrink-0 group cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-4"
                                    aria-label={`${dueTodayItems.length} due today — open schedule`}
                                >
                                    {/* Animated Breathing Outer Dashed Ring */}
                                    <motion.span
                                        aria-hidden="true"
                                        animate={
                                            prefersReducedMotion
                                                ? undefined
                                                : { rotate: 360, scale: [1, 1.035, 1] }
                                        }
                                        transition={{
                                            rotate: { duration: 40, repeat: Infinity, ease: 'linear' },
                                            scale: { duration: 4.5, repeat: Infinity, ease: 'easeInOut' },
                                        }}
                                        className="absolute inset-0 rounded-full border border-dashed border-[color:var(--border-strong)] pointer-events-none"
                                    />

                                    {/* Interactive Warm Ember Core */}
                                    <motion.span
                                        animate={prefersReducedMotion ? undefined : { scale: [1, 1.025, 1] }}
                                        transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
                                        whileHover={prefersReducedMotion ? undefined : { scale: 1.07 }}
                                        whileTap={{ scale: 0.96 }}
                                        className="relative w-[7rem] h-[7rem] rounded-full bg-[#C94A0C] text-white flex flex-col items-center justify-center shadow-[0_12px_28px_rgba(201,74,12,0.28)] px-2 text-center"
                                    >
                                        <NumberCounter
                                            value={dueTodayItems.length}
                                            className="text-[1.875rem] font-bold leading-none text-white"
                                        />
                                        <span className="text-[0.71875rem] font-medium text-white/95 mt-1 leading-tight">
                                            due today
                                        </span>
                                    </motion.span>
                                </Link>

                                {/* Remaining Organically Staggered Floating Cards (Non-Aligned) */}
                                <div className="w-full flex-1 flex flex-col gap-3 min-w-0">
                                    {centerOrbitItems.length === 0 ? (
                                        <motion.div
                                            animate={prefersReducedMotion ? undefined : { y: [0, -4, 0] }}
                                            transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
                                            className="bg-[color:var(--surface)] border border-[color:var(--border)] rounded-[14px] shadow-[var(--glass-shadow)] px-4 py-3.5 text-center sm:text-left"
                                        >
                                            <p className="text-sm font-semibold text-[color:var(--text)]">
                                                You are all caught up
                                            </p>
                                            <p className="text-xs text-[color:var(--muted)] mt-0.5 leading-relaxed">
                                                No upcoming deadlines scheduled right now.
                                            </p>
                                        </motion.div>
                                    ) : (
                                        centerOrbitItems.slice(1).map((item, idx) => {
                                            const spec = floatingCardSpecs[(idx + 1) % floatingCardSpecs.length];
                                            return (
                                                <motion.button
                                                    key={item.id}
                                                    type="button"
                                                    onClick={item.onClick}
                                                    animate={prefersReducedMotion ? undefined : { y: [0, -6, 0] }}
                                                    transition={{
                                                        duration: spec.duration,
                                                        repeat: Infinity,
                                                        ease: 'easeInOut',
                                                        delay: spec.delay,
                                                    }}
                                                    whileHover={
                                                        prefersReducedMotion ? undefined : { y: -8, scale: 1.03 }
                                                    }
                                                    whileTap={{ scale: 0.98 }}
                                                    className={`w-full sm:w-auto sm:min-w-[12rem] sm:max-w-[16.5rem] text-left bg-[color:var(--surface)] border border-[color:var(--border)] hover:border-[color:var(--accent)] rounded-[14px] shadow-[var(--glass-shadow)] hover:shadow-[var(--glass-shadow-hover)] transition-[border-color,box-shadow] px-4 py-3 cursor-pointer group ${spec.offsetClass}`}
                                                >
                                                    <p className="text-[0.8125rem] font-semibold text-[color:var(--text)] group-hover:text-[color:var(--accent)] leading-snug break-words transition-colors">
                                                        {item.title}
                                                    </p>
                                                    <p className="font-mono text-[0.6875rem] text-[color:var(--muted)] mt-1 leading-snug break-words">
                                                        {item.meta}
                                                    </p>
                                                </motion.button>
                                            );
                                        })
                                    )}
                                </div>
                            </div>

                            {/* Top Priority Quick-Complete Card (Preserves Checkbox Flow & rem Scaling) */}
                            {topPriorityTask && (
                                <motion.div
                                    whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                                    transition={SPRING_UI}
                                    className="relative z-10 w-full max-w-[32rem]"
                                >
                                    <Card padding="sm" className="w-full space-y-3">
                                        <div className="flex items-center justify-between gap-2 flex-wrap">
                                            <span className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                                UP NEXT TO COMPLETE
                                            </span>
                                            <span className="text-[0.71875rem] font-mono text-[color:var(--muted)] truncate max-w-full">
                                                {topPriorityTask.project.title}
                                            </span>
                                        </div>
                                        <div className="flex items-start gap-2.5 flex-wrap sm:flex-nowrap">
                                            <div className="pt-0.5 shrink-0">
                                                <Checkbox
                                                    checked={isTaskCompleted(String(topPriorityTask.id), topPriorityTask.status)}
                                                    disabled={completingTaskIds.has(`task-${topPriorityTask.id}`)}
                                                    onChange={() => handleToggleAssignedTask(topPriorityTask)}
                                                    aria-label={`Toggle completion for ${topPriorityTask.title}`}
                                                />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenTaskInPopup(topPriorityTask)}
                                                    className="text-left text-sm font-semibold text-[color:var(--text)] hover:text-[color:var(--accent)] transition-colors cursor-pointer break-words"
                                                >
                                                    {topPriorityTask.title}
                                                </button>
                                                <p className="text-xs text-[color:var(--muted)] mt-0.5 break-words">
                                                    {formatDueRelativeChip(topPriorityTask.due_date, topPriorityTask.is_overdue)} · {topPriorityTask.committee.name}
                                                </p>
                                            </div>
                                            <Button
                                                variant="primary"
                                                size="sm"
                                                className="!min-h-0 h-8 px-3 text-xs shrink-0"
                                                isLoading={completingTaskIds.has(`task-${topPriorityTask.id}`)}
                                                onClick={() => handleToggleAssignedTask(topPriorityTask)}
                                            >
                                                {topPriorityTask.requires_review ? 'Submit' : 'Done'}
                                            </Button>
                                        </div>
                                    </Card>
                                </motion.div>
                            )}
                        </motion.div>

                        {/* ── RIGHT COLUMN: Quick Actions + Needs Attention ── */}
                        <motion.div variants={surfaceRiseVariant} className="space-y-4">
                            {/* Quick Actions Card */}
                            <Card padding="sm" className="space-y-3">
                                <p className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                    QUICK ACTIONS
                                </p>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => openCreateProjectModal()}
                                        className="p-3 text-left rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] hover:bg-[color:var(--surface)] hover:border-[color:var(--border-strong)] transition-colors cursor-pointer"
                                    >
                                        <p className="text-xs font-semibold text-[color:var(--text)]">Create event</p>
                                        <p className="text-[0.6875rem] text-[color:var(--muted)] mt-0.5">Start a new event</p>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => openJoinProjectModal()}
                                        className="p-3 text-left rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] hover:bg-[color:var(--surface)] hover:border-[color:var(--border-strong)] transition-colors cursor-pointer"
                                    >
                                        <p className="text-xs font-semibold text-[color:var(--text)]">Join code</p>
                                        <p className="text-[0.6875rem] text-[color:var(--muted)] mt-0.5">Enter an invite</p>
                                    </button>
                                    <Link
                                        href="/projects/smart-import"
                                        prefetch
                                        className="p-3 text-left rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] hover:bg-[color:var(--surface)] hover:border-[color:var(--border-strong)] transition-colors"
                                    >
                                        <p className="text-xs font-semibold text-[color:var(--text)]">Smart S.O. Import</p>
                                        <p className="text-[0.6875rem] text-[color:var(--muted)] mt-0.5">Parse an order</p>
                                    </Link>
                                    <Link
                                        href="/my-tasks"
                                        prefetch
                                        className="p-3 text-left rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] hover:bg-[color:var(--surface)] hover:border-[color:var(--border-strong)] transition-colors"
                                    >
                                        <p className="text-xs font-semibold text-[color:var(--text)]">My tasks</p>
                                        <p className="text-[0.6875rem] text-[color:var(--muted)] mt-0.5">
                                            {openAssignedTasks.length === 0
                                                ? 'Nothing assigned'
                                                : `${openAssignedTasks.length} open`}
                                        </p>
                                    </Link>
                                </div>
                            </Card>

                            {/* Needs Attention Card */}
                            <Card padding="none" className="overflow-hidden">
                                <div className="px-4 py-3 border-b border-[color:var(--border)] flex items-center justify-between gap-2">
                                    <span className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                        NEEDS ATTENTION
                                    </span>
                                    {attentionItems.length > 0 && (
                                        <span className="px-2 py-0.5 rounded-[6px] bg-[#B42318] text-white font-mono text-[0.6875rem] font-bold tabular-nums">
                                            {attentionItems.length}
                                        </span>
                                    )}
                                </div>

                                {attentionItems.length === 0 ? (
                                    <p className="p-4 text-xs text-[color:var(--muted)] text-center">
                                        Nothing urgent flagged right now.
                                    </p>
                                ) : (
                                    <div className="divide-y divide-[color:var(--border)]">
                                        {attentionItems.map((item) => (
                                            <button
                                                key={item.id}
                                                type="button"
                                                onClick={() => {
                                                    if (item.rawTask) {
                                                        handleOpenTaskInPopup(item.rawTask);
                                                    } else {
                                                        router.visit(item.actionUrl);
                                                    }
                                                }}
                                                className="w-full text-left px-4 py-2.5 flex items-center gap-2.5 hover:bg-[color:var(--soft-surface)]/70 transition-colors cursor-pointer group min-w-0"
                                            >
                                                <span
                                                    className={`px-2 py-1 rounded-[6px] font-mono text-[0.625rem] font-bold uppercase shrink-0 ${
                                                        item.urgency === 'overdue'
                                                            ? 'bg-[#B42318] text-white'
                                                            : item.urgency === 'review'
                                                              ? 'bg-[color:var(--status-neutral-bg)] text-[color:var(--status-neutral-text)]'
                                                              : 'bg-[color:var(--status-primary-bg)] text-[color:var(--accent-text)]'
                                                    }`}
                                                >
                                                    {item.urgency === 'overdue'
                                                        ? 'Due'
                                                        : item.urgency === 'review'
                                                          ? 'Rev'
                                                          : 'Soon'}
                                                </span>
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-xs font-semibold text-[color:var(--text)] group-hover:text-[color:var(--accent)] truncate transition-colors">
                                                        {item.title}
                                                    </p>
                                                    <p className="text-[0.6875rem] text-[color:var(--muted)] truncate mt-0.5">
                                                        {item.subtitle}
                                                    </p>
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </Card>
                        </motion.div>
                    </div>
                )}

                {/* ══ Bottom Bar: NEXT 7 DAYS Editorial Strip ══ */}
                {!isAdmin && (
                    <motion.div variants={surfaceRiseVariant}>
                        <Card padding="sm" className="space-y-3">
                            <div className="flex items-center justify-between gap-3">
                                <span className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                    NEXT 7 DAYS
                                </span>
                                <Link href="/calendar" prefetch>
                                    <Button variant="primary" size="sm" className="!min-h-0 h-8 px-3.5 text-xs">
                                        Full schedule →
                                    </Button>
                                </Link>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                                {weekStripDays.map((day) => {
                                    const firstTask = day.tasks[0];
                                    const firstEvent = day.events[0];
                                    const primaryTitle = firstTask?.title || firstEvent?.title || 'Nothing due';
                                    const isEmpty = !firstTask && !firstEvent;

                                    return (
                                        <button
                                            key={day.iso}
                                            type="button"
                                            onClick={() => {
                                                if (firstTask) {
                                                    handleOpenTaskInPopup(firstTask);
                                                } else if (firstEvent) {
                                                    router.visit(`/projects/${firstEvent.id}`);
                                                } else {
                                                    router.visit('/calendar');
                                                }
                                            }}
                                            className={`p-3 rounded-[12px] text-left flex flex-col justify-between min-h-[76px] transition-all cursor-pointer border ${
                                                day.isToday
                                                    ? 'bg-[#0F171E] dark:bg-[#F3F4F6] text-white dark:text-[#0F171E] border-transparent shadow-[var(--shadow-xs)]'
                                                    : 'bg-[color:var(--card-surface)] hover:bg-[color:var(--surface)] border-[color:var(--border)] hover:border-[color:var(--border-strong)] text-[color:var(--text)]'
                                            }`}
                                        >
                                            <span
                                                className={`font-mono text-[0.6875rem] font-semibold ${
                                                    day.isToday
                                                        ? 'text-white/75 dark:text-[#0F171E]/70'
                                                        : 'text-[color:var(--muted)]'
                                                }`}
                                            >
                                                {day.label}
                                            </span>
                                            <span
                                                className={`text-xs font-medium mt-1.5 line-clamp-2 leading-snug ${
                                                    day.isToday
                                                        ? 'text-white dark:text-[#0F171E]'
                                                        : isEmpty
                                                          ? 'text-[color:var(--muted)]'
                                                          : 'text-[color:var(--text)]'
                                                }`}
                                            >
                                                {primaryTitle}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </Card>
                    </motion.div>
                )}
            </motion.div>
        </AppLayout>
    );
}

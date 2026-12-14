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

function truncateTitle(text: string, maxChars = 32): string {
    const clean = (text || '').trim();
    if (clean.length <= maxChars) return clean;
    return `${clean.slice(0, maxChars - 1).trimEnd()}…`;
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

    const cornerFloatSpecs = [
        { posClass: 'sm:col-start-1 sm:row-start-1 sm:justify-self-start sm:self-start', fromX: 28, fromY: 22, duration: 4.4, delay: 0 },
        { posClass: 'sm:col-start-2 sm:row-start-1 sm:justify-self-end sm:self-start', fromX: -28, fromY: 22, duration: 5.0, delay: 0.45 },
        { posClass: 'sm:col-start-1 sm:row-start-2 sm:justify-self-start sm:self-end', fromX: 28, fromY: -22, duration: 4.7, delay: 0.9 },
        { posClass: 'sm:col-start-2 sm:row-start-2 sm:justify-self-end sm:self-end', fromX: -28, fromY: -22, duration: 5.3, delay: 0.25 },
    ] as const;

    const progressArcRadius = 22;
    const progressArcCircumference = 2 * Math.PI * progressArcRadius;
    const progressArcOffset =
        progressArcCircumference * (1 - Math.max(0, Math.min(100, workspaceProgressPct)) / 100);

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

                {/* ══ Main 3-Column Editorial Bento (Activates 3-col at xl so 4-corner orbital stage always has room) ══ */}
                {!isAdmin && (
                    <div className="grid grid-cols-1 xl:grid-cols-[minmax(14rem,16rem)_minmax(0,1fr)_minmax(15.5rem,17.5rem)] gap-5 items-stretch">
                        {/* ── LEFT COLUMN: Greeting, Progress, Stat Tiles, Your Events ── */}
                        <motion.div variants={surfaceRiseVariant} className="space-y-4">
                            <div className="pt-1">
                                <h1 className="font-heading text-[2rem] sm:text-[2.25rem] font-bold text-[color:var(--text)] tracking-[-0.035em] leading-[1.08]">
                                    {getTimeGreeting()},
                                    <br />
                                    {firstName}
                                </h1>
                            </div>

                            {/* Workspace Progress Card with Animated Spin-In Progress Ring */}
                            <Card padding="sm" interactive className="space-y-3">
                                <p className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                    WORKSPACE PROGRESS
                                </p>
                                <div className="flex items-center justify-between gap-3">
                                    <div className="flex items-baseline gap-1.5">
                                        <NumberCounter
                                            value={workspaceProgressPct}
                                            className="text-[2rem] font-bold leading-none text-[color:var(--text)] tracking-[-0.03em]"
                                        />
                                        <span className="font-mono text-xs text-[color:var(--muted)]">
                                            % complete
                                        </span>
                                    </div>
                                    <svg
                                        width="52"
                                        height="52"
                                        viewBox="0 0 52 52"
                                        className="shrink-0 -rotate-90"
                                        aria-hidden="true"
                                    >
                                        <circle
                                            cx="26"
                                            cy="26"
                                            r={progressArcRadius}
                                            fill="none"
                                            stroke="var(--border)"
                                            strokeWidth="4"
                                        />
                                        <motion.circle
                                            cx="26"
                                            cy="26"
                                            r={progressArcRadius}
                                            fill="none"
                                            stroke="var(--accent)"
                                            strokeWidth="4"
                                            strokeLinecap="round"
                                            strokeDasharray={progressArcCircumference}
                                            initial={
                                                prefersReducedMotion
                                                    ? { strokeDashoffset: progressArcOffset }
                                                    : { strokeDashoffset: progressArcCircumference }
                                            }
                                            animate={{ strokeDashoffset: progressArcOffset }}
                                            transition={{ duration: 1.05, ease: [0.16, 1, 0.3, 1] }}
                                        />
                                    </svg>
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
                                    className="rounded-[18px] bg-[#C94A0C] text-white p-4 flex flex-col justify-between min-h-[6.5rem] shadow-[var(--glass-shadow)] hover:-translate-y-[3px] hover:shadow-[var(--glass-shadow-hover)] transition-[transform,box-shadow] duration-200"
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
                                    className="rounded-[18px] bg-[#0F4C64] text-white p-4 flex flex-col justify-between min-h-[6.5rem] shadow-[var(--glass-shadow)] hover:-translate-y-[3px] hover:shadow-[var(--glass-shadow-hover)] transition-[transform,box-shadow] duration-200"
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

                            {/* Your Events Compact Card (Shortened Uniform Titles + Full Hover Tooltip) */}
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
                                                    title={p.title}
                                                    className="px-4 py-2.5 flex items-center justify-between gap-2.5 hover:bg-[color:var(--soft-surface)]/75 transition-colors group"
                                                >
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <span className="w-7 h-7 rounded-full bg-[#0F171E] dark:bg-[#F3F4F6] text-white dark:text-[#0F171E] font-mono text-[0.625rem] font-bold flex items-center justify-center shrink-0">
                                                            {initials || 'EV'}
                                                        </span>
                                                        <div className="min-w-0">
                                                            <p className="text-xs font-semibold text-[color:var(--text)] group-hover:text-[color:var(--accent)] truncate transition-colors">
                                                                {truncateTitle(p.title, 26)}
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

                        {/* ── CENTER COLUMN: True-Center Spin-to-Settle Focal Circle + 4 Uniform Corner Floating Cards ── */}
                        <motion.div
                            variants={surfaceRiseVariant}
                            className="relative flex flex-col items-center justify-center self-stretch py-6 xl:py-0 px-1 sm:px-2 space-y-6 min-w-0 min-h-[26rem]"
                        >
                            {/* Symmetric 4-Corner Orbital Stage (Exact 50%/50% Center Circle) */}
                            <div className="relative w-full max-w-[35rem] sm:h-[26rem] flex flex-col items-center justify-center">
                                {/* Animated Concentric Orbital SVG with Spin-to-Settle Entrance */}
                                <motion.div
                                    aria-hidden="true"
                                    initial={
                                        prefersReducedMotion
                                            ? { opacity: 1, scale: 1, rotate: 0 }
                                            : { opacity: 0, scale: 0.72, rotate: -210 }
                                    }
                                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                                    transition={{ duration: 1.15, ease: [0.16, 1, 0.3, 1] }}
                                    className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
                                >
                                    <svg
                                        viewBox="0 0 420 420"
                                        className="w-[21rem] h-[21rem] sm:w-[23.5rem] sm:h-[23.5rem] max-w-full"
                                        fill="none"
                                    >
                                        <g className="itask-orbit-cw">
                                            <circle
                                                cx="210"
                                                cy="210"
                                                r="176"
                                                stroke="var(--border-strong)"
                                                strokeOpacity="0.5"
                                                strokeWidth="1"
                                                strokeDasharray="4 6"
                                            />
                                            <circle cx="210" cy="34" r="3.5" fill="var(--accent)" />
                                            <circle cx="210" cy="386" r="2.5" fill="var(--border-strong)" />
                                        </g>
                                        <g className="itask-orbit-ccw">
                                            <circle
                                                cx="210"
                                                cy="210"
                                                r="122"
                                                stroke="var(--border-strong)"
                                                strokeOpacity="0.4"
                                                strokeWidth="1"
                                            />
                                            <circle cx="332" cy="210" r="3" fill="var(--accent-2)" />
                                        </g>
                                    </svg>
                                </motion.div>

                                {/* Dead-Center Focal Circle (Sm+ absolutely centered between the 4 corners; mobile sits cleanly on top) */}
                                <div className="relative z-20 sm:absolute sm:inset-0 sm:pointer-events-none flex items-center justify-center mb-5 sm:mb-0">
                                    <Link
                                        href="/calendar"
                                        prefetch
                                        className="pointer-events-auto relative w-[9.5rem] h-[9.5rem] rounded-full flex items-center justify-center shrink-0 group cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-4"
                                        aria-label={`${dueTodayItems.length} due today — open schedule`}
                                    >
                                        {/* Spin-to-Settle Outer Dashed Ring */}
                                        <motion.span
                                            aria-hidden="true"
                                            initial={
                                                prefersReducedMotion
                                                    ? { rotate: 0, scale: 1 }
                                                    : { rotate: 180, scale: 0.78 }
                                            }
                                            animate={{ rotate: 0, scale: 1 }}
                                            transition={{ duration: 1.0, ease: [0.16, 1, 0.3, 1] }}
                                            className="absolute inset-0 rounded-full border border-dashed border-[color:var(--accent)]/55 pointer-events-none"
                                        />

                                        {/* Warm Ember Core (Stays upright for legibility while rings spin smoothly into place) */}
                                        <motion.span
                                            initial={
                                                prefersReducedMotion
                                                    ? { scale: 1, opacity: 1 }
                                                    : { scale: 0.8, opacity: 0 }
                                            }
                                            animate={{ scale: 1, opacity: 1 }}
                                            transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                                            whileHover={prefersReducedMotion ? undefined : { scale: 1.07 }}
                                            whileTap={{ scale: 0.96 }}
                                            className="relative w-[6.75rem] h-[6.75rem] rounded-full bg-[#C94A0C] text-white flex flex-col items-center justify-center shadow-[0_14px_30px_rgba(201,74,12,0.28)] px-2 text-center"
                                        >
                                            <NumberCounter
                                                value={dueTodayItems.length}
                                                className="text-[1.875rem] font-bold leading-none text-white"
                                            />
                                            <span className="text-[0.6875rem] font-medium text-white/95 mt-1 leading-tight">
                                                due today
                                            </span>
                                        </motion.span>
                                    </Link>
                                </div>

                                {/* 4 Uniform Corner Floating Deliverable / Task Cards */}
                                {centerOrbitItems.length === 0 ? (
                                    <motion.div
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: 0.3, duration: 0.4, ease: 'easeOut' }}
                                        className="relative z-10 sm:mt-[14rem] bg-[color:var(--surface)] border border-[color:var(--border)] rounded-[14px] shadow-[var(--glass-shadow)] px-4 py-3 text-center"
                                    >
                                        <p className="text-sm font-semibold text-[color:var(--text)]">
                                            You are all caught up
                                        </p>
                                        <p className="text-xs text-[color:var(--muted)] mt-0.5">
                                            No upcoming deadlines scheduled right now.
                                        </p>
                                    </motion.div>
                                ) : (
                                    <div className="relative z-10 w-full sm:h-full grid grid-cols-1 sm:grid-cols-2 sm:grid-rows-2 gap-3 sm:gap-x-[9.5rem] sm:gap-y-0 p-1">
                                        {centerOrbitItems.slice(0, 4).map((item, idx) => {
                                            const spec = cornerFloatSpecs[idx % cornerFloatSpecs.length];
                                            return (
                                                <motion.div
                                                    key={item.id}
                                                    initial={
                                                        prefersReducedMotion
                                                            ? { opacity: 1, x: 0, y: 0, scale: 1 }
                                                            : { opacity: 0, x: spec.fromX, y: spec.fromY, scale: 0.9 }
                                                    }
                                                    animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                                                    transition={{
                                                        duration: 0.7,
                                                        delay: 0.16 + idx * 0.08,
                                                        ease: [0.16, 1, 0.3, 1],
                                                    }}
                                                    className={`w-full sm:w-[11.75rem] ${spec.posClass}`}
                                                >
                                                    <motion.button
                                                        type="button"
                                                        onClick={item.onClick}
                                                        title={item.title}
                                                        animate={
                                                            prefersReducedMotion
                                                                ? undefined
                                                                : { y: [0, -5, 0] }
                                                        }
                                                        transition={{
                                                            duration: spec.duration,
                                                            repeat: Infinity,
                                                            ease: 'easeInOut',
                                                            delay: spec.delay,
                                                        }}
                                                        whileHover={
                                                            prefersReducedMotion
                                                                ? undefined
                                                                : { y: -7, scale: 1.04 }
                                                        }
                                                        whileTap={{ scale: 0.98 }}
                                                        className="w-full min-h-[4.5rem] text-left bg-[color:var(--surface)] border border-[color:var(--border)] hover:border-[color:var(--accent)] rounded-[14px] shadow-[var(--glass-shadow)] hover:shadow-[var(--glass-shadow-hover)] transition-[border-color,box-shadow] px-3.5 py-2.5 flex flex-col justify-center cursor-pointer group"
                                                    >
                                                        <p className="text-[0.8125rem] font-semibold text-[color:var(--text)] group-hover:text-[color:var(--accent)] leading-snug line-clamp-1 transition-colors">
                                                            {truncateTitle(item.title, 28)}
                                                        </p>
                                                        <p className="font-mono text-[0.6875rem] text-[color:var(--muted)] mt-1 leading-none truncate">
                                                            {item.meta}
                                                        </p>
                                                    </motion.button>
                                                </motion.div>
                                            );
                                        })}
                                    </div>
                                )}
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
                                            <span
                                                title={topPriorityTask.project.title}
                                                className="text-[0.71875rem] font-mono text-[color:var(--muted)] truncate max-w-[16rem]"
                                            >
                                                {truncateTitle(topPriorityTask.project.title, 30)}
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
                                                    title={topPriorityTask.title}
                                                    className="text-left text-sm font-semibold text-[color:var(--text)] hover:text-[color:var(--accent)] transition-colors cursor-pointer break-words"
                                                >
                                                    {truncateTitle(topPriorityTask.title, 48)}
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
                                        className="p-3 text-left rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] hover:bg-[color:var(--surface)] hover:border-[color:var(--accent)]/50 hover:-translate-y-[2px] hover:shadow-[var(--shadow-xs)] transition-all duration-150 cursor-pointer"
                                    >
                                        <p className="text-xs font-semibold text-[color:var(--text)]">Create event</p>
                                        <p className="text-[0.6875rem] text-[color:var(--muted)] mt-0.5">Start a new event</p>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => openJoinProjectModal()}
                                        className="p-3 text-left rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] hover:bg-[color:var(--surface)] hover:border-[color:var(--accent)]/50 hover:-translate-y-[2px] hover:shadow-[var(--shadow-xs)] transition-all duration-150 cursor-pointer"
                                    >
                                        <p className="text-xs font-semibold text-[color:var(--text)]">Join code</p>
                                        <p className="text-[0.6875rem] text-[color:var(--muted)] mt-0.5">Enter an invite</p>
                                    </button>
                                    <Link
                                        href="/projects/smart-import"
                                        prefetch
                                        className="p-3 text-left rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] hover:bg-[color:var(--surface)] hover:border-[color:var(--accent)]/50 hover:-translate-y-[2px] hover:shadow-[var(--shadow-xs)] transition-all duration-150"
                                    >
                                        <p className="text-xs font-semibold text-[color:var(--text)]">Smart S.O. Import</p>
                                        <p className="text-[0.6875rem] text-[color:var(--muted)] mt-0.5">Parse an order</p>
                                    </Link>
                                    <Link
                                        href="/my-tasks"
                                        prefetch
                                        className="p-3 text-left rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] hover:bg-[color:var(--surface)] hover:border-[color:var(--accent)]/50 hover:-translate-y-[2px] hover:shadow-[var(--shadow-xs)] transition-all duration-150"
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
                                                title={`${item.title} — ${item.subtitle}`}
                                                onClick={() => {
                                                    if (item.rawTask) {
                                                        handleOpenTaskInPopup(item.rawTask);
                                                    } else {
                                                        router.visit(item.actionUrl);
                                                    }
                                                }}
                                                className="w-full text-left px-4 py-2.5 flex items-center gap-2.5 hover:bg-[color:var(--soft-surface)]/75 transition-colors cursor-pointer group min-w-0"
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
                                                        {truncateTitle(item.title, 34)}
                                                    </p>
                                                    <p className="text-[0.6875rem] text-[color:var(--muted)] truncate mt-0.5">
                                                        {truncateTitle(item.subtitle, 36)}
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
                                    const rawTitle = firstTask?.title || firstEvent?.title || 'Nothing due';
                                    const isEmpty = !firstTask && !firstEvent;

                                    return (
                                        <motion.button
                                            key={day.iso}
                                            type="button"
                                            title={rawTitle}
                                            whileHover={prefersReducedMotion ? undefined : { y: -3 }}
                                            whileTap={{ scale: 0.98 }}
                                            transition={SPRING_UI}
                                            onClick={() => {
                                                if (firstTask) {
                                                    handleOpenTaskInPopup(firstTask);
                                                } else if (firstEvent) {
                                                    router.visit(`/projects/${firstEvent.id}`);
                                                } else {
                                                    router.visit('/calendar');
                                                }
                                            }}
                                            className={`p-3 rounded-[12px] text-left flex flex-col justify-between min-h-[4.75rem] transition-colors cursor-pointer border ${
                                                day.isToday
                                                    ? 'bg-[#0F171E] dark:bg-[#F3F4F6] text-white dark:text-[#0F171E] border-transparent shadow-[var(--shadow-xs)]'
                                                    : 'bg-[color:var(--card-surface)] hover:bg-[color:var(--surface)] border-[color:var(--border)] hover:border-[color:var(--accent)]/50 text-[color:var(--text)]'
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
                                                {isEmpty ? rawTitle : truncateTitle(rawTitle, 28)}
                                            </span>
                                        </motion.button>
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

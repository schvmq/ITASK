import React, { useMemo, useState, useCallback } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    motion,
    useMotionTemplate,
    useMotionValue,
    useReducedMotion,
    useSpring,
} from 'motion/react';
import {
    AppLayout,
    openCreateProjectModal,
    openJoinProjectModal,
    openTaskPopup,
} from '@/Layouts/AppLayout';
import { NumberCounter } from '@/Components/NumberCounter';
import {
    OrbitalDeliverablesStage,
    type OrbitalDeliverableItem,
} from '@/Components/OrbitalDeliverablesStage';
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

interface CursorGlowTileProps {
    href: string;
    value: number;
    label: string;
    tone: 'ember' | 'teal';
}

function CursorGlowTile({ href, value, label, tone }: CursorGlowTileProps) {
    const prefersReducedMotion = useReducedMotion();
    const [isHovered, setIsHovered] = useState(false);
    const pointerX = useMotionValue(50);
    const pointerY = useMotionValue(50);
    const smoothX = useSpring(pointerX, { stiffness: 260, damping: 26, mass: 0.4 });
    const smoothY = useSpring(pointerY, { stiffness: 260, damping: 26, mass: 0.4 });

    const emberGlow = useMotionTemplate`radial-gradient(circle 160px at ${smoothX}% ${smoothY}%, rgba(255, 245, 228, 0.85) 0%, rgba(255, 174, 96, 0.56) 34%, rgba(255, 108, 42, 0.26) 60%, rgba(201, 74, 12, 0) 80%)`;
    const tealGlow = useMotionTemplate`radial-gradient(circle 160px at ${smoothX}% ${smoothY}%, rgba(226, 251, 255, 0.82) 0%, rgba(92, 214, 245, 0.52) 34%, rgba(34, 152, 196, 0.24) 60%, rgba(15, 76, 100, 0) 80%)`;

    const handleMove = useCallback(
        (e: React.MouseEvent<HTMLElement>) => {
            if (prefersReducedMotion) return;
            const rect = e.currentTarget.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            pointerX.set(Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)));
            pointerY.set(Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)));
        },
        [prefersReducedMotion, pointerX, pointerY]
    );

    const handleLeave = useCallback(() => {
        setIsHovered(false);
        pointerX.set(50);
        pointerY.set(50);
    }, [pointerX, pointerY]);

    return (
        <Link
            href={href}
            prefetch
            onMouseEnter={(e) => {
                setIsHovered(true);
                handleMove(e);
            }}
            onMouseMove={handleMove}
            onMouseLeave={handleLeave}
            className={`relative overflow-hidden rounded-[18px] ${
                tone === 'ember' ? 'bg-[#C94A0C]' : 'bg-[#0F4C64]'
            } text-white p-4 flex flex-col justify-between min-h-[6.5rem] shadow-[var(--glass-shadow),inset_0_1px_1px_rgba(255,255,255,0.28)] hover:-translate-y-[3px] ${
                tone === 'ember'
                    ? 'hover:shadow-[0_14px_34px_rgba(201,74,12,0.34),inset_0_1px_2px_rgba(255,255,255,0.4)]'
                    : 'hover:shadow-[0_14px_34px_rgba(15,76,100,0.34),inset_0_1px_2px_rgba(255,255,255,0.38)]'
            } transition-[transform,box-shadow] duration-200`}
        >
            {!prefersReducedMotion && (
                <motion.span
                    aria-hidden="true"
                    style={{ background: tone === 'ember' ? emberGlow : tealGlow }}
                    animate={{ opacity: isHovered ? 1 : 0.34 }}
                    transition={{ duration: 0.22, ease: 'easeOut' }}
                    className="pointer-events-none absolute inset-0 rounded-[18px]"
                />
            )}
            <NumberCounter
                value={value}
                className="relative z-10 text-[1.75rem] font-bold leading-none text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.18)]"
            />
            <span className="relative z-10 text-[0.75rem] font-medium text-white/95 leading-snug mt-3 drop-shadow-[0_1px_2px_rgba(0,0,0,0.18)]">
                {label}
            </span>
        </Link>
    );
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

    const allOrbitDeliverables = useMemo<OrbitalDeliverableItem[]>(() => {
        const seen = new Set<string>();
        const list: Array<OrbitalDeliverableItem & { sortRank: number; sortDate: string }> = [];

        // 1. All upcoming & overdue project deliverables
        upcomingDeliverables.forEach((d) => {
            const key = `deliv-${d.id}`;
            if (seen.has(key)) return;
            seen.add(key);
            const isToday = d.due_date === todayStr || d.days_until_due === 0;
            const isOverdue = Boolean(d.is_overdue);
            list.push({
                id: key,
                title: d.title,
                projectTitle: d.project?.title || 'Event',
                meta: isToday
                    ? 'Today'
                    : d.due_date_formatted || formatDueRelativeChip(d.due_date, isOverdue),
                kind: 'deliverable',
                isOverdue,
                isToday,
                onClick: () => router.visit(d.action_url),
                sortRank: isToday ? 1 : isOverdue ? 2 : 3,
                sortDate: d.due_date || '9999-99-99',
            });
        });

        // 2. All open assigned tasks
        openAssignedTasks.forEach((t) => {
            const key = `task-${t.id}`;
            if (seen.has(key)) return;
            seen.add(key);
            const isToday = t.due_date === todayStr;
            const isOverdue = Boolean(t.is_overdue);
            list.push({
                id: key,
                title: t.title,
                projectTitle: t.project?.title || 'Event',
                meta: isToday ? 'Today' : formatDueRelativeChip(t.due_date, isOverdue),
                kind: 'task',
                isOverdue,
                isToday,
                onClick: () => handleOpenTaskInPopup(t),
                sortRank: isToday ? 1 : isOverdue ? 2 : 4,
                sortDate: t.due_date || '9999-99-99',
            });
        });

        // 3. Active events with target deadlines (so projects with no tasks yet still appear)
        projects
            .filter((p) => p.status !== 'Archived' && p.status !== 'Completed')
            .forEach((p) => {
                const key = `event-${p.id}`;
                if (seen.has(key)) return;
                seen.add(key);
                const isToday = p.end_date === todayStr;
                const isOverdue = Boolean(p.end_date && p.end_date < todayStr);
                list.push({
                    id: key,
                    title: p.title,
                    projectTitle: p.role || 'Event',
                    meta: p.end_date
                        ? isToday
                            ? 'Deadline today'
                            : formatDueRelativeChip(p.end_date, isOverdue)
                        : `${Math.round(p.progressPercentage || 0)}% done`,
                    kind: 'event',
                    isOverdue,
                    isToday,
                    onClick: () => router.visit(`/projects/${p.id}`),
                    sortRank: isToday ? 1 : isOverdue ? 5 : 6,
                    sortDate: p.end_date || '9999-99-99',
                });
            });

        return list
            .sort((a, b) => {
                if (a.sortRank !== b.sortRank) return a.sortRank - b.sortRank;
                return a.sortDate.localeCompare(b.sortDate);
            })
            .map(({ sortRank: _sr, sortDate: _sd, ...rest }) => rest);
    }, [upcomingDeliverables, openAssignedTasks, projects, todayStr, handleOpenTaskInPopup]);

    const prefersReducedMotion = useReducedMotion();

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

                {/* ══ Main Full-Width Accessibility-Adaptive Bento ══ */}
                {!isAdmin && (
                    <div className="itask-home-bento">
                        {/* ── LEFT COLUMN: Greeting, Progress, Stat Tiles, Your Events ── */}
                        <motion.div variants={surfaceRiseVariant} className="space-y-4">
                            <div className="pt-0.5 min-w-0">
                                <h1
                                    title={`${getTimeGreeting()}, ${firstName}`}
                                    className="font-heading text-[1.25rem] sm:text-[1.375rem] font-bold text-[color:var(--text)] tracking-[-0.025em] leading-snug whitespace-nowrap truncate"
                                >
                                    {getTimeGreeting()}, {firstName}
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

                            {/* 2-Up Metric Tiles (Warm Ember + Deep Slate Teal with Cursor-Follow Gradient) */}
                            <div className="grid grid-cols-2 gap-3">
                                <CursorGlowTile
                                    href="/my-tasks?due=OVERDUE"
                                    value={overdueDeliverablesCount}
                                    label="Overdue items"
                                    tone="ember"
                                />
                                <CursorGlowTile
                                    href="/projects"
                                    value={activeEventsCount}
                                    label="Active events"
                                    tone="teal"
                                />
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

                        {/* ── CENTER COLUMN: Hover-Expanding Orbital Circle + Curved Scrollable Deliverables ── */}
                        <motion.div
                            variants={surfaceRiseVariant}
                            className="itask-home-center relative flex flex-col items-center justify-center self-stretch py-4 xl:py-0 px-1 sm:px-2 space-y-5 min-w-0"
                        >
                            <OrbitalDeliverablesStage
                                dueTodayCount={dueTodayItems.length}
                                items={allOrbitDeliverables}
                            />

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

                            <div className="itask-week-strip grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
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

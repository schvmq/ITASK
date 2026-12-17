import React, { useMemo, useState, useCallback } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AppLayout,
    openCreateProjectModal,
    openEventPopup,
    openTaskPopup,
} from '@/Layouts/AppLayout';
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
    AlertTriangle,
    RotateCcw,
    X,
} from 'lucide-react';
import { Button } from '@/Components/Button';
import { Badge } from '@/Components/Badge';
import { Card } from '@/Components/Card';
import { JoinProjectModal } from '@/Components/JoinProjectModal';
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
    primaryRole = 'Member',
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
    const [isJoinCodeOpen, setIsJoinCodeOpen] = useState(false);
    const [completingTaskIds, setCompletingTaskIds] = useState<Set<string>>(new Set());
    const [taskActionError, setTaskActionError] = useState<{ taskId: string; message: string } | null>(null);
    const [confirmWithdrawTaskId, setConfirmWithdrawTaskId] = useState<string | null>(null);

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
            setTaskActionError(null);

            if (task.status === 'Under Review') {
                setConfirmWithdrawTaskId(taskIdStr);
                return;
            }

            if (task.status === 'Returned' && task.requires_review) {
                setCompletingTaskIds((prev) => new Set(prev).add(`task-${taskIdStr}`));
                router.post(
                    `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}/tasks/${task.id}/resubmit`,
                    {},
                    {
                        preserveScroll: true,
                        onError: (errs) => {
                            setTaskActionError({
                                taskId: taskIdStr,
                                message: String(Object.values(errs)[0] || 'Unable to continue work on returned task.'),
                            });
                        },
                        onFinish: () => {
                            setCompletingTaskIds((prev) => {
                                const updated = new Set(prev);
                                updated.delete(`task-${taskIdStr}`);
                                return updated;
                            });
                        },
                    }
                );
                return;
            }

            if (!isDone) {
                const hasIncompleteChecklist = (task.checklist_items ?? []).some((i) => !i.is_completed);
                const missingEvidence = Boolean(task.requires_review) && (task.evidences?.length ?? 0) === 0;

                if (task.requires_review && hasIncompleteChecklist && missingEvidence) {
                    setTaskActionError({
                        taskId: taskIdStr,
                        message: 'Complete all subtasks and attach at least 1 Evidence / MOV file before submitting for review.',
                    });
                    return;
                }
                if (hasIncompleteChecklist) {
                    setTaskActionError({
                        taskId: taskIdStr,
                        message: task.requires_review
                            ? 'Complete all subtasks before submitting for review.'
                            : 'Complete all subtasks before marking this task complete.',
                    });
                    return;
                }
                if (missingEvidence) {
                    setTaskActionError({
                        taskId: taskIdStr,
                        message: 'Attach at least 1 Evidence / MOV file before submitting for review.',
                    });
                    return;
                }
            }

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

            const revertOptimistic = () => {
                if (isDone) {
                    setLocallyUncompletedTaskIds((prev) => {
                        const next = new Set(prev);
                        next.delete(taskIdStr);
                        return next;
                    });
                } else {
                    setLocallyCompletedTaskIds((prev) => {
                        const next = new Set(prev);
                        next.delete(taskIdStr);
                        return next;
                    });
                }
            };

            if (!isDone && task.requires_review) {
                router.post(
                    `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}/tasks/${task.id}/submit`,
                    {},
                    {
                        preserveScroll: true,
                        onError: (errs) => {
                            revertOptimistic();
                            setTaskActionError({
                                taskId: taskIdStr,
                                message: String(
                                    Object.values(errs)[0] ||
                                        'Complete all subtasks and attach required Evidence / MOV before submitting for review.'
                                ),
                            });
                        },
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
                        onError: (errs) => {
                            revertOptimistic();
                            setTaskActionError({
                                taskId: taskIdStr,
                                message: String(Object.values(errs)[0] || 'Unable to update task status.'),
                            });
                        },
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

    const handleWithdrawTaskReview = useCallback((task: DashboardTask) => {
        const taskIdStr = String(task.id);
        setTaskActionError(null);
        setCompletingTaskIds((prev) => new Set(prev).add(`task-${taskIdStr}`));
        router.post(
            `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}/tasks/${task.id}/withdraw-review`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    setConfirmWithdrawTaskId(null);
                },
                onError: (errs) => {
                    setTaskActionError({
                        taskId: taskIdStr,
                        message: String(Object.values(errs)[0] || 'Unable to cancel review submission.'),
                    });
                },
                onFinish: () => {
                    setCompletingTaskIds((prev) => {
                        const updated = new Set(prev);
                        updated.delete(`task-${taskIdStr}`);
                        return updated;
                    });
                },
            }
        );
    }, []);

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

    // Needs attention divided cleanly into: (1) Due in 3 days, (2) Needs review
    const { dueIn3DaysItems, needsReviewItems } = useMemo(() => {
        const describeClosingDeadline = (dueDate?: string | null, daysUntilDue?: number | null) => {
            if (typeof daysUntilDue === 'number') {
                if (daysUntilDue === 0) return 'is due today';
                if (daysUntilDue === 1) return 'is due tomorrow';
                return `is due in ${daysUntilDue} days`;
            }
            if (dueDate === todayStr) return 'is due today';
            return 'deadline is within 3 days';
        };

        const dueSoon: Array<{
            id: string;
            title: string;
            subtitle: string;
            actionLabel: string;
            actionUrl: string;
            sortDate: string;
            rawTask?: DashboardTask;
        }> = [];

        approachingTasks.forEach((task) => {
            dueSoon.push({
                id: `closing-task-${task.id}`,
                title: `${task.title} ${describeClosingDeadline(task.due_date, task.days_until_due)}`,
                subtitle: `${task.project.title} · ${task.committee.name}`,
                actionLabel: 'Open',
                actionUrl: task.action_url,
                sortDate: task.due_date || '9999-99-99',
                rawTask: task,
            });
        });

        upcomingDeliverables.forEach((deliv) => {
            if (!deliv.is_overdue && deliv.is_approaching) {
                dueSoon.push({
                    id: `deliv-closing-${deliv.id}`,
                    title: `Deliverable: ${deliv.title} ${describeClosingDeadline(deliv.due_date, deliv.days_until_due)}`,
                    subtitle: `${deliv.project.title} · ${deliv.committee.name}`,
                    actionLabel: 'Open',
                    actionUrl: deliv.action_url,
                    sortDate: deliv.due_date || '9999-99-99',
                });
            }
        });

        dueSoon.sort((a, b) => a.sortDate.localeCompare(b.sortDate));

        const reviews = pendingReviews.map((review) => ({
            id: `rev-${review.type}-${review.id}`,
            title: review.title,
            subtitle: `${review.project.title} · ${review.committee.name}`,
            actionLabel: 'Review',
            actionUrl: review.action_url,
        }));

        return {
            dueIn3DaysItems: dueSoon,
            needsReviewItems: reviews,
        };
    }, [approachingTasks, upcomingDeliverables, pendingReviews, todayStr]);

    const totalAttentionCount = dueIn3DaysItems.length + needsReviewItems.length;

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

    return (
        <AppLayout hidePageHeadingBanner={true}>
            <Head title={`${getTimeGreeting()}, ${firstName} — ITASK`} />

            <div className="space-y-4 sm:space-y-5">
                {/* ══ Pending Leadership Invitations (Chairperson Transfer FR15) ══ */}
                {pendingLeadershipInvitations.length > 0 && (
                    <div className="space-y-3">
                        {pendingLeadershipInvitations.map((inv) => (
                            <div
                                key={inv.id}
                                className="p-4 sm:p-5 rounded-[12px] border border-blue-500/30 bg-blue-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                            >
                                <div className="flex items-start gap-3">
                                    <div className="p-2 rounded-[8px] bg-blue-600 text-white shrink-0">
                                        <Users className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-sm font-bold text-blue-950 dark:text-blue-100">
                                                Event Chairperson Leadership Invitation
                                            </span>
                                            <Badge variant="accent">Response Required</Badge>
                                        </div>
                                        <p className="text-[0.8125rem] text-blue-900/80 dark:text-blue-200 mt-1">
                                            <strong>{inv.initiator_name}</strong> invited you to take over as{' '}
                                            <strong>Chairperson</strong> for <strong>"{inv.project_title}"</strong>.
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
                    </div>
                )}

                {/* ══ Skill Onboarding Banner ══ */}
                {needsSkillOnboarding && (
                    <div className="px-4 py-3 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                    </div>
                )}

                {/* ══ 1. Greeting Header ══ */}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                        <h1 className="font-heading text-2xl sm:text-[1.625rem] font-bold text-[color:var(--text)] tracking-tight leading-tight">
                            {getTimeGreeting()}, {firstName}
                        </h1>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                            {subtitleText}
                        </p>
                    </div>

                    {isAdmin && (
                        <Link href="/admin/dashboard" className="shrink-0">
                            <Button
                                variant="primary"
                                size="md"
                                leftIcon={<ShieldCheck className="w-4 h-4 shrink-0" />}
                            >
                                Open Admin Console
                            </Button>
                        </Link>
                    )}
                </div>

                {/* ══ Enterprise Quick-Navigation & Completion Strip ══ */}
                {!isAdmin && (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <Link
                            href="/my-tasks"
                            prefetch
                            className="p-3.5 sm:p-4 rounded-[12px] bg-[color:var(--card)] border border-[color:var(--border)] hover:border-[color:var(--accent)] transition-[border-color,background-color] flex flex-col justify-between"
                        >
                            <p className="text-[0.8125rem] font-semibold text-slate-600 dark:text-slate-300">
                                Open tasks
                            </p>
                            <p className="font-heading text-2xl font-bold text-[color:var(--text)] mt-1 leading-tight">
                                {openAssignedTasks.length}
                            </p>
                        </Link>

                        <Link
                            href="/projects"
                            prefetch
                            className="p-3.5 sm:p-4 rounded-[12px] bg-[color:var(--card)] border border-[color:var(--border)] hover:border-[color:var(--accent)] transition-[border-color,background-color] flex flex-col justify-between"
                        >
                            <p className="text-[0.8125rem] font-semibold text-slate-600 dark:text-slate-300">
                                Active events
                            </p>
                            <p className="font-heading text-2xl font-bold text-[color:var(--text)] mt-1 leading-tight">
                                {stats?.activeProjectsCount ?? projects.filter((p) => p.status !== 'Archived').length}
                            </p>
                        </Link>

                        <Link
                            href="/my-tasks?status=Under+Review"
                            prefetch
                            className="p-3.5 sm:p-4 rounded-[12px] bg-[color:var(--card)] border border-[color:var(--border)] hover:border-[color:var(--accent)] transition-[border-color,background-color] flex flex-col justify-between"
                        >
                            <p className="text-[0.8125rem] font-semibold text-slate-600 dark:text-slate-300">
                                Awaiting review
                            </p>
                            <p className="font-heading text-2xl font-bold text-[color:var(--text)] mt-1 leading-tight">
                                {pendingReviews.length}
                            </p>
                        </Link>

                        <div className="p-3.5 sm:p-4 rounded-[12px] bg-[color:var(--card)] border border-[color:var(--border)] flex flex-col justify-center">
                            {(() => {
                                const totalTasks = assignedTasks.length || (stats?.assignedTasksCount ?? 0);
                                const doneTasks =
                                    assignedTasks.filter((t) => isTaskCompleted(String(t.id), t.status)).length ||
                                    (stats?.completedTasksCount ?? 0);
                                const pct =
                                    totalTasks > 0
                                        ? calculateProgressPercentage(doneTasks, totalTasks)
                                        : projects.length > 0
                                            ? Math.round(
                                                  projects.reduce((sum, p) => sum + (p.progressPercentage || 0), 0) /
                                                      projects.length
                                              )
                                            : 0;
                                return (
                                    <StatusProgressBar
                                        progress={pct}
                                        isCompleted={totalTasks > 0 && doneTasks >= totalTasks}
                                        size="sm"
                                        showLabel
                                        showBadge
                                        labelText={
                                            totalTasks > 0
                                                ? `${doneTasks}/${totalTasks} tasks done`
                                                : 'Workspace progress'
                                        }
                                        ariaLabel="Overall task completion progress"
                                    />
                                );
                            })()}
                        </div>
                    </div>
                )}

                {/* First Login Onboarding */}
                {isFirstLogin && !isAdmin && (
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
                                    onClick={() => setIsJoinCodeOpen(true)}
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
                                className="p-3 min-h-[44px] text-left rounded-[8px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] hover:border-[color:var(--accent)] transition-colors cursor-pointer text-[0.8125rem] font-medium"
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
                                className="p-3 min-h-[44px] text-left rounded-[8px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] hover:border-[color:var(--accent)] transition-colors cursor-pointer text-[0.8125rem] font-medium"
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
                                className="p-3 min-h-[44px] text-left rounded-[8px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] hover:border-[color:var(--accent)] transition-colors cursor-pointer text-[0.8125rem] font-medium"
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
                                className="p-3 min-h-[44px] text-left rounded-[8px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] hover:border-[color:var(--accent)] transition-colors cursor-pointer text-[0.8125rem] font-medium"
                            >
                                <FileText className="w-4 h-4 text-[color:var(--accent)] mb-1" />
                                Research Colloquium
                            </button>
                        </div>
                    </Card>
                )}

                {/* ══ 2. Priority Triage Row: Do this next (Left) + Needs attention (Right) ══ */}
                {!isAdmin && (
                    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-4 items-start">
                        {/* Left: Do this next */}
                        <Card
                            isAttention={Boolean(topPriorityTask)}
                            padding="none"
                            className="min-w-0 overflow-hidden"
                        >
                            <div className="px-4 py-2.5 border-b border-[color:var(--border)] flex items-center justify-between gap-3">
                                <h2 className="text-sm font-bold text-[color:var(--text)] whitespace-nowrap shrink-0">
                                    Do this next
                                </h2>
                                {topPriorityTask && (
                                    <button
                                        type="button"
                                        onClick={() => openEventPopup(topPriorityTask.project.id)}
                                        title={`${topPriorityTask.project.title} · ${topPriorityTask.committee.name}`}
                                        className="text-xs font-medium text-[color:var(--muted)] hover:text-[color:var(--accent)] truncate min-w-0 cursor-pointer transition-colors"
                                    >
                                        {topPriorityTask.project.title} · {topPriorityTask.committee.name}
                                    </button>
                                )}
                            </div>

                            {!topPriorityTask ? (
                                <div className="p-5 py-6 text-center space-y-3">
                                    <div className="w-10 h-10 rounded-full bg-[color:var(--status-success-bg)] text-[color:var(--status-success-text)] flex items-center justify-center mx-auto">
                                        <CheckCircle2 className="w-5 h-5 stroke-[2]" />
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[0.9375rem] font-semibold text-[color:var(--text)]">
                                            You are all caught up
                                        </p>
                                        <p className="text-sm text-slate-600 dark:text-slate-300">
                                            No pending tasks assigned to you right now.
                                        </p>
                                    </div>
                                    <div className="pt-1 flex items-center justify-center gap-2.5 flex-wrap">
                                        {createProjectPerm.allowed && (
                                            <Button
                                                variant="primary"
                                                size="sm"
                                                className="!min-h-0 h-8 px-3 text-xs cursor-pointer"
                                                onClick={() => openCreateProjectModal()}
                                                leftIcon={<Plus className="w-3.5 h-3.5" />}
                                            >
                                                Create Event
                                            </Button>
                                        )}
                                        <Link href="/my-tasks" prefetch>
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                className="!min-h-0 h-8 px-3 text-xs cursor-pointer"
                                            >
                                                View My Tasks
                                            </Button>
                                        </Link>
                                    </div>
                                </div>
                            ) : (
                                <div className="p-4 space-y-3">
                                    <div className="space-y-2 min-w-0">
                                        <button
                                            type="button"
                                            onClick={() => handleOpenTaskInPopup(topPriorityTask)}
                                            className="w-full text-left cursor-pointer group block"
                                        >
                                            <h3 className="font-heading text-base sm:text-[1.0625rem] font-bold text-[color:var(--text)] group-hover:text-[color:var(--accent)] transition-colors leading-snug break-words">
                                                {topPriorityTask.title}
                                            </h3>
                                        </button>

                                        <div className="flex items-center gap-2 flex-wrap text-xs">
                                            <span
                                                className={`px-2 py-0.5 rounded-[6px] text-[0.6875rem] font-semibold shrink-0 ${
                                                    topPriorityTask.is_overdue
                                                        ? 'bg-[color:var(--status-danger-bg)] text-[color:var(--status-danger-text)]'
                                                        : 'bg-[color:var(--soft-surface)] text-slate-700 dark:text-slate-200'
                                                }`}
                                            >
                                                {formatDueRelativeChip(topPriorityTask.due_date, topPriorityTask.is_overdue)}
                                            </span>
                                            <Link
                                                href={topPriorityTask.action_url}
                                                className="text-[color:var(--muted)] hover:text-[color:var(--accent)] font-medium truncate transition-colors"
                                            >
                                                {topPriorityTask.status === 'Returned'
                                                    ? 'Returned for revision'
                                                    : topPriorityTask.activity.title}
                                            </Link>
                                        </div>

                                        <div className="pt-0.5">
                                            <StatusProgressBar
                                                progress={calculateTaskCompletionPercentage({
                                                    status: isTaskCompleted(String(topPriorityTask.id), topPriorityTask.status)
                                                        ? 'Completed'
                                                        : completingTaskIds.has(`task-${topPriorityTask.id}`) && topPriorityTask.requires_review
                                                            ? 'Under Review'
                                                            : topPriorityTask.status,
                                                })}
                                                status={topPriorityTask.status}
                                                isCompleted={isTaskCompleted(String(topPriorityTask.id), topPriorityTask.status)}
                                                size="sm"
                                                showLabel
                                                showBadge
                                                labelText={`Stage: ${topPriorityTask.status}`}
                                                ariaLabel="Top priority task progress"
                                            />
                                        </div>
                                    </div>

                                    {taskActionError && taskActionError.taskId === String(topPriorityTask.id) && (
                                        <div
                                            role="alert"
                                            className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-300 flex items-start justify-between gap-2"
                                        >
                                            <div className="flex items-start gap-2 min-w-0">
                                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                                <span>{taskActionError.message}</span>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setTaskActionError(null)}
                                                aria-label="Dismiss error"
                                                className="text-rose-500 hover:text-rose-700 cursor-pointer shrink-0"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    )}

                                    <div className="pt-2.5 border-t border-[color:var(--border)] flex items-center gap-2 flex-wrap">
                                        {topPriorityTask.status === 'Under Review' ? (
                                            confirmWithdrawTaskId === String(topPriorityTask.id) ? (
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="text-xs text-[color:var(--muted)]">
                                                        Cancel review submission &amp; move back to In Progress?
                                                    </span>
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="!min-h-0 h-8 px-2.5 text-xs cursor-pointer"
                                                        onClick={() => setConfirmWithdrawTaskId(null)}
                                                        disabled={completingTaskIds.has(`task-${topPriorityTask.id}`)}
                                                    >
                                                        Keep
                                                    </Button>
                                                    <Button
                                                        variant="primary"
                                                        size="sm"
                                                        className="!min-h-0 h-8 px-3 text-xs cursor-pointer"
                                                        isLoading={completingTaskIds.has(`task-${topPriorityTask.id}`)}
                                                        onClick={() => handleWithdrawTaskReview(topPriorityTask)}
                                                    >
                                                        Yes, Cancel Submission
                                                    </Button>
                                                </div>
                                            ) : (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="!min-h-0 h-8 px-3 text-xs cursor-pointer"
                                                    onClick={() => setConfirmWithdrawTaskId(String(topPriorityTask.id))}
                                                >
                                                    <RotateCcw className="w-3.5 h-3.5 mr-1" />
                                                    <span>Cancel submission</span>
                                                </Button>
                                            )
                                        ) : topPriorityTask.status === 'Returned' && topPriorityTask.requires_review ? (
                                            <Button
                                                variant="primary"
                                                size="sm"
                                                className="!min-h-0 h-8 px-3 text-xs cursor-pointer"
                                                isLoading={completingTaskIds.has(`task-${topPriorityTask.id}`)}
                                                onClick={() => handleToggleAssignedTask(topPriorityTask)}
                                            >
                                                <RotateCcw className="w-3.5 h-3.5 mr-1" />
                                                <span>Continue work</span>
                                            </Button>
                                        ) : topPriorityTask.requires_review ? (
                                            <Button
                                                variant="primary"
                                                size="sm"
                                                className="!min-h-0 h-8 px-3 text-xs cursor-pointer"
                                                isLoading={completingTaskIds.has(`task-${topPriorityTask.id}`)}
                                                onClick={() => handleToggleAssignedTask(topPriorityTask)}
                                            >
                                                Submit for review
                                            </Button>
                                        ) : null}
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            className="!min-h-0 h-8 px-3 text-xs cursor-pointer"
                                            onClick={() => handleOpenTaskInPopup(topPriorityTask)}
                                        >
                                            Open details
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </Card>

                        {/* Right: Needs attention divided into Due in 3 days + Needs review */}
                        <Card padding="none" className="min-w-0 overflow-hidden">
                            <div className="px-4 py-2.5 border-b border-[color:var(--border)] flex items-center justify-between gap-2">
                                <h2 className="text-sm font-bold text-[color:var(--text)]">
                                    Needs attention
                                </h2>
                                {totalAttentionCount > 0 && (
                                    <span className="px-2 py-0.5 text-xs font-semibold rounded-[6px] bg-[color:var(--status-danger-bg)] text-[color:var(--status-danger-text)]">
                                        {totalAttentionCount}
                                    </span>
                                )}
                            </div>

                            {totalAttentionCount === 0 ? (
                                <div className="p-4 text-center text-[0.8125rem] text-slate-600 dark:text-slate-300">
                                    Nothing urgent flagged right now.
                                </div>
                            ) : (
                                <div className="divide-y divide-[color:var(--border)]">
                                    {/* Section 1: Due in 3 days */}
                                    <div>
                                        <div className="px-4 py-1.5 bg-[color:var(--soft-surface)]/55 border-b border-[color:var(--border)] flex items-center justify-between gap-2">
                                            <span className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                                                Due in 3 days
                                            </span>
                                            <span className="text-[0.6875rem] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                                                {dueIn3DaysItems.length}
                                            </span>
                                        </div>
                                        {dueIn3DaysItems.length === 0 ? (
                                            <p className="px-4 py-2.5 text-xs text-[color:var(--muted)]">
                                                No tasks or deliverables due in the next 3 days.
                                            </p>
                                        ) : (
                                            <div className="divide-y divide-[color:var(--border)] max-h-48 overflow-y-auto">
                                                {dueIn3DaysItems.map((item) => (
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
                                                        title={`${item.title} — ${item.subtitle}`}
                                                        className="w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[color:var(--soft-surface)]/55 transition-colors cursor-pointer group min-w-0"
                                                    >
                                                        <div className="min-w-0 flex-1 flex items-start gap-2.5 overflow-hidden">
                                                            <span
                                                                aria-hidden="true"
                                                                className="mt-1.5 w-2 h-2 rounded-full shrink-0 bg-orange-500"
                                                            />
                                                            <div className="min-w-0 flex-1 overflow-hidden">
                                                                <p className="text-[0.8125rem] font-semibold text-[color:var(--text)] group-hover:text-[color:var(--accent)] transition-colors truncate">
                                                                    {item.title}
                                                                </p>
                                                                <p className="text-xs text-[color:var(--muted)] truncate mt-0.5">
                                                                    {item.subtitle}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--muted)] group-hover:text-[color:var(--accent)] shrink-0 transition-colors">
                                                            <span>{item.actionLabel}</span>
                                                            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                                                        </span>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Section 2: Needs review */}
                                    <div>
                                        <div className="px-4 py-1.5 bg-[color:var(--soft-surface)]/55 border-b border-[color:var(--border)] flex items-center justify-between gap-2">
                                            <span className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                                                Needs review
                                            </span>
                                            <span className="text-[0.6875rem] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                                                {needsReviewItems.length}
                                            </span>
                                        </div>
                                        {needsReviewItems.length === 0 ? (
                                            <p className="px-4 py-2.5 text-xs text-[color:var(--muted)]">
                                                No submissions awaiting review.
                                            </p>
                                        ) : (
                                            <div className="divide-y divide-[color:var(--border)] max-h-48 overflow-y-auto">
                                                {needsReviewItems.map((item) => (
                                                    <button
                                                        key={item.id}
                                                        type="button"
                                                        onClick={() => router.visit(item.actionUrl)}
                                                        title={`${item.title} — ${item.subtitle}`}
                                                        className="w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[color:var(--soft-surface)]/55 transition-colors cursor-pointer group min-w-0"
                                                    >
                                                        <div className="min-w-0 flex-1 flex items-start gap-2.5 overflow-hidden">
                                                            <span
                                                                aria-hidden="true"
                                                                className="mt-1.5 w-2 h-2 rounded-full shrink-0 bg-amber-500"
                                                            />
                                                            <div className="min-w-0 flex-1 overflow-hidden">
                                                                <p className="text-[0.8125rem] font-semibold text-[color:var(--text)] group-hover:text-[color:var(--accent)] transition-colors truncate">
                                                                    {item.title}
                                                                </p>
                                                                <p className="text-xs text-[color:var(--muted)] truncate mt-0.5">
                                                                    {item.subtitle}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--muted)] group-hover:text-[color:var(--accent)] shrink-0 transition-colors">
                                                            <span>{item.actionLabel}</span>
                                                            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                                                        </span>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </Card>
                    </div>
                )}

                {/* ══ 3. Unified Next 7 Days Strip Card ══ */}
                {!isAdmin && (
                    <Card padding="none" className="overflow-hidden">
                        <div className="px-4 py-3 border-b border-[color:var(--border)] flex items-center justify-between">
                            <h2 className="text-sm font-bold text-[color:var(--text)]">
                                Next 7 days
                            </h2>
                            <Link
                                href="/calendar"
                                className="text-[0.8125rem] font-semibold text-[color:var(--text)] hover:text-[color:var(--accent)] transition-colors"
                            >
                                Full schedule →
                            </Link>
                        </div>

                        {!hasUpcomingWeekItems ? (
                            <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[color:var(--card)]">
                                <p className="text-[0.8125rem] text-slate-600 dark:text-slate-300">
                                    No tasks or event deadlines scheduled for the next 7 days.
                                </p>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    {weekStripDays.map((day) => (
                                        <span
                                            key={day.iso}
                                            className={`px-2 py-0.5 rounded-md text-xs font-medium border ${
                                                day.isToday
                                                    ? 'border-[color:var(--accent)]/40 bg-[#FFF3EC] dark:bg-orange-950/30 text-[color:var(--accent)] font-semibold'
                                                    : 'border-[color:var(--border)] bg-[color:var(--soft-surface)]/50 text-slate-600 dark:text-slate-300'
                                            }`}
                                        >
                                            {day.isToday ? `Today · ${day.label}` : day.label}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-[color:var(--border)]">
                                {weekStripDays.map((day) => (
                                    <div
                                        key={day.iso}
                                        className={`p-2.5 flex flex-col gap-1.5 ${
                                            day.isToday ? 'bg-[color:var(--soft-surface)]/45' : 'bg-[color:var(--card)]'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-1">
                                            <span
                                                className={`text-xs font-semibold ${
                                                    day.isToday ? 'text-[color:var(--accent)]' : 'text-slate-700 dark:text-slate-200'
                                                }`}
                                            >
                                                {day.label}
                                            </span>
                                            {day.isToday && (
                                                <span className="px-1.5 py-0.5 rounded bg-[#FFF3EC] dark:bg-orange-950/40 text-[#C94A0C] dark:text-orange-300 text-xs font-semibold">
                                                    Today
                                                </span>
                                            )}
                                        </div>

                                        <div className="space-y-1">
                                            {day.tasks.slice(0, 2).map((t) => (
                                                <button
                                                    key={`wtask-${t.id}`}
                                                    type="button"
                                                    onClick={() => handleOpenTaskInPopup(t)}
                                                    className="w-full text-left px-2 py-1 rounded-[6px] bg-[color:var(--soft-surface)]/70 hover:bg-[color:var(--soft-surface)] text-xs font-medium text-[color:var(--text)] truncate cursor-pointer transition-colors"
                                                >
                                                    {t.title}
                                                </button>
                                            ))}
                                            {day.events.slice(0, 1).map((ev) => (
                                                <button
                                                    key={`wev-${ev.id}`}
                                                    type="button"
                                                    onClick={() => openEventPopup(ev.id)}
                                                    className="w-full text-left px-2 py-1 rounded-[6px] bg-emerald-500/10 hover:bg-emerald-500/15 text-xs font-medium text-emerald-800 dark:text-emerald-300 truncate cursor-pointer transition-colors"
                                                >
                                                    {ev.title}
                                                </button>
                                            ))}
                                            {day.tasks.length === 0 && day.events.length === 0 && (
                                                <span className="text-xs text-slate-400 dark:text-slate-500">—</span>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </Card>
                )}
            </div>

            <JoinProjectModal
                isOpen={isJoinCodeOpen}
                onClose={() => setIsJoinCodeOpen(false)}
            />
        </AppLayout>
    );
}

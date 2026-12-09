import React, { useMemo } from 'react';
import { Head, Link } from '@inertiajs/react';
import {
    ArrowUpRight,
    Calendar,
    CheckCircle2,
    CircleDot,
    FolderOpen,
    Lock,
    Pencil,
    Phone,
} from 'lucide-react';
import { AppLayout } from '@/Layouts/AppLayout';
import { Badge } from '@/Components/Badge';
import { Button } from '@/Components/Button';
import { Card } from '@/Components/Card';
import { EmptyState } from '@/Components/EmptyState';
import { BadgeVariant } from '@/types';

interface MemberInfo {
    id: number;
    name: string;
    avatar_url?: string | null;
    position_title?: string | null;
    department?: string | null;
    phone?: string | null;
    bio?: string | null;
    created_at?: string | null;
    is_self: boolean;
}

interface ScopedTask {
    id: number;
    title: string;
    status: string;
    priority?: string | null;
    due_date?: string | null;
    deliverable_title?: string | null;
    deliverable_status?: string | null;
    committee_name?: string | null;
    action_url?: string | null;
}

interface ScopedEvent {
    id: number | null;
    title: string;
    is_shared: boolean;
    roles: string[];
    tasks: ScopedTask[];
}

interface MemberProfileProps {
    member: MemberInfo;
    events: ScopedEvent[];
}

function getInitials(name: string): string {
    return name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('');
}

function getStatusVariant(status: string): BadgeVariant {
    switch (status) {
        case 'Completed':
            return 'success';
        case 'Under Review':
            return 'warning';
        case 'Returned':
            return 'danger';
        case 'In Progress':
            return 'primary';
        default:
            return 'neutral';
    }
}

export default function MemberProfileShow({ member, events = [] }: MemberProfileProps) {
    const stats = useMemo(() => {
        const sharedEvents = events.filter((e) => e.is_shared);
        const totalTasks = sharedEvents.reduce((sum, e) => sum + e.tasks.length, 0);
        const completedTasks = sharedEvents.reduce(
            (sum, e) => sum + e.tasks.filter((t) => t.status === 'Completed').length,
            0
        );
        return {
            eventCount: events.length,
            totalTasks,
            completedTasks,
        };
    }, [events]);

    return (
        <AppLayout
            hidePageHeadingBanner={true}
            breadcrumbs={[{ label: member.name }]}
        >
            <Head title={member.name} />

            <div className="max-w-5xl py-2 space-y-5">
                {/* Identity & Summary Card */}
                <Card padding="none" className="overflow-hidden">
                    <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="flex items-center gap-4 min-w-0">
                            {member.avatar_url ? (
                                <img
                                    src={member.avatar_url}
                                    alt={member.name}
                                    className="w-14 h-14 rounded-full object-cover border border-[color:var(--border)] shrink-0"
                                />
                            ) : (
                                <div className="w-14 h-14 rounded-full bg-[color:var(--primary)]/12 text-[color:var(--primary)] border border-[color:var(--primary)]/25 flex items-center justify-center text-base font-bold shrink-0">
                                    {getInitials(member.name)}
                                </div>
                            )}

                            <div className="space-y-1 min-w-0">
                                <h1 className="text-xl font-bold text-[color:var(--text)] tracking-tight truncate leading-snug">
                                    {member.name}
                                </h1>

                                {(member.position_title || member.department) && (
                                    <p className="text-sm text-[color:var(--muted)] leading-snug">
                                        {[member.position_title, member.department]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </p>
                                )}

                                {member.phone && (
                                    <p className="text-sm text-[color:var(--muted)] inline-flex items-center gap-1.5">
                                        <Phone className="w-3.5 h-3.5 shrink-0" />
                                        <span>{member.phone}</span>
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="flex items-center gap-4 flex-wrap lg:justify-end">
                            <div className="flex items-center divide-x divide-[color:var(--border)] text-center">
                                <div className="pr-4">
                                    <p className="text-xs font-semibold uppercase tracking-wider text-[color:var(--muted)]">
                                        Events
                                    </p>
                                    <p className="text-lg font-bold text-[color:var(--text)] mt-0.5">
                                        {stats.eventCount}
                                    </p>
                                </div>
                                <div className="px-4">
                                    <p className="text-xs font-semibold uppercase tracking-wider text-[color:var(--muted)]">
                                        Tasks
                                    </p>
                                    <p className="text-lg font-bold text-[color:var(--text)] mt-0.5">
                                        {stats.totalTasks}
                                    </p>
                                </div>
                                <div className="pl-4">
                                    <p className="text-xs font-semibold uppercase tracking-wider text-[color:var(--muted)]">
                                        Done
                                    </p>
                                    <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                                        {stats.completedTasks}
                                    </p>
                                </div>
                            </div>

                            {member.is_self && (
                                <Link href="/profile">
                                    <Button variant="secondary" size="sm" className="shrink-0">
                                        <Pencil className="w-3.5 h-3.5 mr-1.5" />
                                        Edit Profile
                                    </Button>
                                </Link>
                            )}
                        </div>
                    </div>

                    {member.bio && (
                        <div className="px-5 py-3.5 border-t border-[color:var(--border)] bg-[color:var(--soft-surface)]/30">
                            <p className="text-sm text-[color:var(--text)]/85 leading-relaxed">
                                {member.bio}
                            </p>
                        </div>
                    )}
                </Card>

                {/* Single Unified Container for Assigned Events & Scoped Tasks */}
                <Card padding="none" className="overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[color:var(--border)] flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                        <h2 className="text-base font-bold text-[color:var(--text)]">
                            Events &amp; Assigned Tasks
                        </h2>
                        <p className="text-xs text-[color:var(--muted)]">
                            Task details visible only for shared events
                        </p>
                    </div>

                    {events.length === 0 ? (
                        <div className="p-6">
                            <EmptyState
                                icon={<FolderOpen className="w-6 h-6" />}
                                title="No active events"
                                description="This member is not currently assigned to any active events."
                            />
                        </div>
                    ) : (
                        <div className="divide-y divide-[color:var(--border)]">
                            {events.map((event, idx) =>
                                event.is_shared ? (
                                    <div key={event.id ?? idx} className="px-5 py-4 space-y-2.5">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                            <div className="min-w-0 space-y-0.5">
                                                <Link
                                                    href={`/projects/${event.id}`}
                                                    className="text-[15px] font-semibold text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors block truncate"
                                                >
                                                    {event.title}
                                                </Link>
                                                {event.roles.length > 0 && (
                                                    <p className="text-xs text-[color:var(--muted)] truncate">
                                                        {event.roles.join(' · ')}
                                                    </p>
                                                )}
                                            </div>

                                            <span className="text-sm font-medium text-[color:var(--muted)] shrink-0">
                                                {event.tasks.length}{' '}
                                                {event.tasks.length === 1 ? 'task' : 'tasks'}
                                            </span>
                                        </div>

                                        {event.tasks.length === 0 ? (
                                            <p className="text-sm text-[color:var(--muted)]">
                                                No tasks assigned in this event yet.
                                            </p>
                                        ) : (
                                            <div className="divide-y divide-[color:var(--border)] pl-3 border-l-2 border-[color:var(--border)]">
                                                {event.tasks.map((task) => {
                                                    const isDone = task.status === 'Completed';
                                                    return (
                                                        <div
                                                            key={task.id}
                                                            className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                                        >
                                                            <div className="flex items-start gap-2.5 min-w-0">
                                                                {isDone ? (
                                                                    <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                                                                ) : (
                                                                    <CircleDot className="w-4 h-4 text-[color:var(--muted)] mt-0.5 shrink-0" />
                                                                )}
                                                                <div className="space-y-0.5 min-w-0">
                                                                    <div className="flex items-center gap-2 flex-wrap">
                                                                        <span className="text-sm font-semibold text-[color:var(--text)]">
                                                                            {task.title}
                                                                        </span>
                                                                        {task.status && task.status !== 'To Do' && (
                                                                            <Badge variant={getStatusVariant(task.status)}>
                                                                                {task.status}
                                                                            </Badge>
                                                                        )}
                                                                    </div>
                                                                    <div className="flex items-center gap-2 flex-wrap text-xs text-[color:var(--muted)]">
                                                                        {task.deliverable_title && (
                                                                            <span>
                                                                                Deliverable:{' '}
                                                                                <span className="font-medium text-[color:var(--text)]/80">
                                                                                    {task.deliverable_title}
                                                                                </span>
                                                                            </span>
                                                                        )}
                                                                        {task.committee_name && (
                                                                            <span>· {task.committee_name}</span>
                                                                        )}
                                                                        {task.due_date && (
                                                                            <span className="inline-flex items-center gap-1">
                                                                                · <Calendar className="w-3.5 h-3.5" />
                                                                                Due {task.due_date}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            {task.action_url && (
                                                                <Link
                                                                    href={task.action_url}
                                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-xs font-semibold text-[color:var(--primary)] hover:bg-[color:var(--primary)]/10 transition-colors shrink-0 self-start sm:self-center"
                                                                >
                                                                    <span>View</span>
                                                                    <ArrowUpRight className="w-3.5 h-3.5" />
                                                                </Link>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div
                                        key={`private-${idx}`}
                                        className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[color:var(--soft-surface)]/25"
                                    >
                                        <span className="text-sm font-medium text-[color:var(--text)] truncate">
                                            {event.title}
                                        </span>
                                        <span className="inline-flex items-center gap-1.5 text-xs text-[color:var(--muted)] shrink-0">
                                            <Lock className="w-3.5 h-3.5" />
                                            Not in this event · Details hidden
                                        </span>
                                    </div>
                                )
                            )}
                        </div>
                    )}
                </Card>
            </div>
        </AppLayout>
    );
}

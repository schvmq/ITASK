import React, { useMemo } from 'react';
import { Head, Link } from '@inertiajs/react';
import {
    ArrowUpRight,
    Building2,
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
            title="Member Profile"
            subtitle="Institutional details, shared events, and assigned tasks."
            breadcrumbs={[{ label: 'Member Profile' }, { label: member.name }]}
        >
            <Head title={`${member.name} - Member Profile`} />

            <div className="max-w-5xl py-2 space-y-6">
                {/* Identity & Overview Card */}
                <section className="rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card)] p-5 sm:p-6 space-y-5">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                        <div className="flex items-center gap-4 min-w-0">
                            {member.avatar_url ? (
                                <img
                                    src={member.avatar_url}
                                    alt={member.name}
                                    className="w-16 h-16 rounded-full object-cover border border-[color:var(--border)] shrink-0"
                                />
                            ) : (
                                <div className="w-16 h-16 rounded-full bg-[color:var(--primary)]/12 text-[color:var(--primary)] border border-[color:var(--primary)]/25 flex items-center justify-center text-lg font-bold shrink-0">
                                    {getInitials(member.name)}
                                </div>
                            )}

                            <div className="space-y-1 min-w-0">
                                <h2 className="text-lg font-bold text-[color:var(--text)] tracking-tight truncate leading-snug">
                                    {member.name}
                                </h2>

                                {(member.position_title || member.department) && (
                                    <p className="text-xs font-medium text-[color:var(--text)]/80 flex items-center gap-1.5 flex-wrap">
                                        <Building2 className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                        <span>
                                            {[member.position_title, member.department]
                                                .filter(Boolean)
                                                .join(' · ')}
                                        </span>
                                    </p>
                                )}

                                {member.phone && (
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-xs text-[color:var(--muted)] bg-[color:var(--soft-surface)] border border-[color:var(--border)] tabular-nums">
                                            <Phone className="w-3.5 h-3.5 shrink-0" />
                                            {member.phone}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Compact Summary Stats + Optional Edit Button */}
                        <div className="flex items-center gap-3 flex-wrap lg:justify-end">
                            <div className="grid grid-cols-3 divide-x divide-[color:var(--border)] rounded-[10px] border border-[color:var(--border)] bg-[color:var(--soft-surface)]/50">
                                <div className="px-3.5 py-2 text-center">
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--muted)]">
                                        Events
                                    </p>
                                    <p className="text-sm font-bold text-[color:var(--text)] tabular-nums">
                                        {stats.eventCount}
                                    </p>
                                </div>
                                <div className="px-3.5 py-2 text-center">
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--muted)]">
                                        Shared Tasks
                                    </p>
                                    <p className="text-sm font-bold text-[color:var(--text)] tabular-nums">
                                        {stats.totalTasks}
                                    </p>
                                </div>
                                <div className="px-3.5 py-2 text-center">
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--muted)]">
                                        Done
                                    </p>
                                    <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                        {stats.completedTasks}
                                    </p>
                                </div>
                            </div>

                            {member.is_self && (
                                <Link href="/profile">
                                    <Button variant="secondary" className="shrink-0">
                                        <Pencil className="w-3.5 h-3.5 mr-1.5" />
                                        Edit Profile
                                    </Button>
                                </Link>
                            )}
                        </div>
                    </div>

                    {member.bio && (
                        <p className="text-xs text-[color:var(--text)]/85 leading-relaxed pt-4 border-t border-[color:var(--border)]">
                            {member.bio}
                        </p>
                    )}
                </section>

                {/* Assigned Events & Scoped Tasks */}
                <section className="space-y-3.5">
                    <div className="flex items-end justify-between gap-3">
                        <div>
                            <h3 className="text-sm font-bold text-[color:var(--text)]">
                                Events &amp; Assigned Tasks
                            </h3>
                            <p className="text-xs text-[color:var(--muted)]">
                                Task and deliverable details are visible only for events you share.
                            </p>
                        </div>
                    </div>

                    {events.length === 0 ? (
                        <EmptyState
                            icon={<FolderOpen className="w-6 h-6" />}
                            title="No active events"
                            description="This member is not currently assigned to any active events."
                        />
                    ) : (
                        <div className="space-y-3.5">
                            {events.map((event, idx) =>
                                event.is_shared ? (
                                    <div
                                        key={event.id ?? idx}
                                        className="rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card)] overflow-hidden"
                                    >
                                        <div className="px-4 py-3.5 sm:px-5 border-b border-[color:var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[color:var(--soft-surface)]/35">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-8 h-8 rounded-[8px] bg-[color:var(--primary)]/10 text-[color:var(--primary)] flex items-center justify-center shrink-0">
                                                    <FolderOpen className="w-4 h-4" />
                                                </div>
                                                <div className="min-w-0 space-y-1">
                                                    <Link
                                                        href={`/projects/${event.id}`}
                                                        className="text-sm font-bold text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors block truncate"
                                                    >
                                                        {event.title}
                                                    </Link>
                                                    {event.roles.length > 0 && (
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {event.roles.map((role) => (
                                                                <Badge key={role} variant="neutral">
                                                                    {role}
                                                                </Badge>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--muted)] tabular-nums self-start sm:self-center shrink-0">
                                                {event.tasks.length}{' '}
                                                {event.tasks.length === 1 ? 'task' : 'tasks'}
                                            </span>
                                        </div>

                                        {event.tasks.length === 0 ? (
                                            <div className="px-4 py-4 sm:px-5 text-xs text-[color:var(--muted)]">
                                                No tasks assigned in this event yet.
                                            </div>
                                        ) : (
                                            <div className="divide-y divide-[color:var(--border)]">
                                                {event.tasks.map((task) => {
                                                    const isDone = task.status === 'Completed';
                                                    return (
                                                        <div
                                                            key={task.id}
                                                            className="px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[color:var(--soft-surface)]/30 transition-colors"
                                                        >
                                                            <div className="flex items-start gap-2.5 min-w-0">
                                                                {isDone ? (
                                                                    <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                                                                ) : (
                                                                    <CircleDot className="w-4 h-4 text-[color:var(--muted)] mt-0.5 shrink-0" />
                                                                )}
                                                                <div className="space-y-1 min-w-0">
                                                                    <div className="flex items-center gap-2 flex-wrap">
                                                                        <span className="text-xs font-semibold text-[color:var(--text)]">
                                                                            {task.title}
                                                                        </span>
                                                                        <Badge variant={getStatusVariant(task.status)}>
                                                                            {task.status}
                                                                        </Badge>
                                                                    </div>
                                                                    <div className="flex items-center gap-2.5 flex-wrap text-[11px] text-[color:var(--muted)]">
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
                                                                            <span className="inline-flex items-center gap-1 tabular-nums">
                                                                                · <Calendar className="w-3 h-3" />
                                                                                Due {task.due_date}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            {task.action_url && (
                                                                <Link
                                                                    href={task.action_url}
                                                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] text-xs font-semibold text-[color:var(--primary)] hover:bg-[color:var(--primary)]/10 transition-colors shrink-0 self-start sm:self-center"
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
                                        className="rounded-[12px] border border-[color:var(--border)] bg-[color:var(--soft-surface)]/35 px-4 py-3 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <FolderOpen className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                                            <span className="text-xs font-semibold text-[color:var(--text)] truncate">
                                                {event.title}
                                            </span>
                                        </div>
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[color:var(--card)] text-[color:var(--muted)] border border-[color:var(--border)] shrink-0 self-start sm:self-center">
                                            <Lock className="w-3 h-3" />
                                            Not in this event · Details hidden
                                        </span>
                                    </div>
                                )
                            )}
                        </div>
                    )}
                </section>
            </div>
        </AppLayout>
    );
}

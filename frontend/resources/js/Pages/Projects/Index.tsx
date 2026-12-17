import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { motion } from 'motion/react';
import { AppLayout, openCreateProjectModal, openEventPopup } from '@/Layouts/AppLayout';
import { staggerContainer, surfaceRiseVariant, SPRING_UI } from '@/animations';
import { Button } from '@/Components/Button';
import { SlidingIndicator, useSlidingIndicator } from '@/Components/SlidingPillTrack';
import { Card } from '@/Components/Card';
import { Pagination } from '@/Components/Pagination';
import { EmptyState } from '@/Components/EmptyState';
import { ProjectRoleBadge } from '@/Components/ProjectRoleBadge';
import { JoinProjectModal } from '@/Components/JoinProjectModal';
import { StatusProgressBar } from '@/Components/StatusProgressBar';
import { formatRole } from '@/Config/navigation';
import {
    getPinnedEvents,
    PINNED_EVENTS_UPDATED_EVENT,
    togglePinnedEvent,
} from '@/lib/pinnedEvents';
import {
    Plus,
    Search,
    X,
    Calendar,
    Users,
    Sparkles,
    KeyRound,
    FileText,
    Pin,
} from 'lucide-react';

export interface ProjectItem {
    id: string;
    title: string;
    description: string;
    status: string;
    join_code?: string | null;
    can_delete?: boolean;
    role: string;
    progress: number;
    deadline: string;
    startDate?: string | null;
    committeesCount: number;
    tasksCount: number;
    activitiesCount?: number;
}

export interface AvailableUser {
    id: number;
    name: string;
    email: string;
}

interface ProjectsIndexProps {
    projects: ProjectItem[];
    availableUsers?: AvailableUser[];
}

export default function ProjectsIndex({ projects = [] }: ProjectsIndexProps) {
    const { auth } = usePage<any>().props;
    const isAdmin = Boolean(auth?.user?.is_admin);
    const currentUserId = auth?.user?.id;
    const [isJoinCodeOpen, setIsJoinCodeOpen] = useState(false);
    const [pinnedEventIds, setPinnedEventIds] = useState<Set<string>>(
        () => new Set(getPinnedEvents(currentUserId).map((e) => e.id))
    );

    useEffect(() => {
        const sync = () =>
            setPinnedEventIds(new Set(getPinnedEvents(currentUserId).map((e) => e.id)));
        sync();
        window.addEventListener(PINNED_EVENTS_UPDATED_EVENT, sync);
        return () => window.removeEventListener(PINNED_EVENTS_UPDATED_EVENT, sync);
    }, [currentUserId]);

    // ── URL Synchronization for Filters & Pagination ──
    const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
    const initialStatus = searchParams.get('status') || 'ALL';
    const initialRole = searchParams.get('role') || 'ALL';
    const initialSearch = searchParams.get('q') || '';
    const initialPage = parseInt(searchParams.get('page') || '1', 10);
    const initialSize = parseInt(searchParams.get('size') || '5', 10);

    const [statusFilter, setStatusFilter] = useState<string>(initialStatus);
    const [roleFilter, setRoleFilter] = useState<string>(initialRole);
    const roleTabUnderline = useSlidingIndicator<HTMLDivElement>(roleFilter);
    const [searchTerm, setSearchTerm] = useState<string>(initialSearch);
    const [currentPage, setCurrentPage] = useState<number>(Number.isInteger(initialPage) && initialPage > 0 ? initialPage : 1);
    const [pageSize, setPageSize] = useState<number>([5, 10, 25].includes(initialSize) ? initialSize : 5);

    const updateUrlParams = useCallback((newStatus: string, newRole: string, newQuery: string, newPage: number, newSize: number) => {
        if (typeof window === 'undefined') return;
        const url = new URL(window.location.href);
        if (newStatus !== 'ALL') url.searchParams.set('status', newStatus); else url.searchParams.delete('status');
        if (newRole !== 'ALL') url.searchParams.set('role', newRole); else url.searchParams.delete('role');
        if (newQuery) url.searchParams.set('q', newQuery); else url.searchParams.delete('q');
        url.searchParams.set('page', String(newPage));
        url.searchParams.set('size', String(newSize));
        window.history.replaceState({}, '', url.toString());
    }, []);

    const handleStatusFilterChange = (status: string) => {
        setStatusFilter(status);
        setCurrentPage(1);
        updateUrlParams(status, roleFilter, searchTerm, 1, pageSize);
    };

    const handleRoleFilterChange = (role: string) => {
        setRoleFilter(role);
        setCurrentPage(1);
        updateUrlParams(statusFilter, role, searchTerm, 1, pageSize);
    };

    const handleSearchChange = (query: string) => {
        setSearchTerm(query);
        setCurrentPage(1);
        updateUrlParams(statusFilter, roleFilter, query, 1, pageSize);
    };

    const handlePageChange = (page: number) => {
        setCurrentPage(page);
        updateUrlParams(statusFilter, roleFilter, searchTerm, page, pageSize);
    };

    const handlePageSizeChange = (size: number) => {
        setPageSize(size);
        setCurrentPage(1);
        updateUrlParams(statusFilter, roleFilter, searchTerm, 1, size);
    };

    // Filter projects based on search query, status, and role
    const filteredProjects = useMemo(() => {
        return projects.filter((project) => {
            if (statusFilter === 'Archived') {
                if (project.status !== 'Archived') return false;
            } else {
                // Hide archived events unless the Archived filter is explicitly selected
                if (project.status === 'Archived') return false;
                if (statusFilter === 'Active' && project.status === 'Completed') return false;
                if (
                    statusFilter !== 'ALL' &&
                    statusFilter !== 'Active' &&
                    project.status !== statusFilter
                ) {
                    return false;
                }
            }

            if (roleFilter !== 'ALL') {
                const normalizedRole = formatRole(project.role).toLowerCase();
                if (roleFilter === 'Chairing' || roleFilter === 'Leader') {
                    if (normalizedRole !== 'chairperson' && normalizedRole !== 'co-chair') return false;
                } else if (roleFilter === 'Committee' || roleFilter === 'Staff') {
                    if (normalizedRole !== 'committee chair' && normalizedRole !== 'member') return false;
                } else if (roleFilter === 'Co-Chair') {
                    if (normalizedRole !== 'co-chair') return false;
                } else if (roleFilter === 'Member') {
                    if (normalizedRole !== 'member') return false;
                }
            }

            if (searchTerm.trim() !== '') {
                const query = searchTerm.toLowerCase();
                const matchesTitle = project.title.toLowerCase().includes(query);
                const matchesDesc = (project.description || '').toLowerCase().includes(query);
                if (!matchesTitle && !matchesDesc) return false;
            }

            return true;
        });
    }, [projects, statusFilter, roleFilter, searchTerm]);

    // Client pagination (noted as client pagination because backend index returns unpaginated collection)
    const totalItems = filteredProjects.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safePage = Math.min(Math.max(1, currentPage), totalPages);

    const paginatedProjects = useMemo(() => {
        const start = (safePage - 1) * pageSize;
        return filteredProjects.slice(start, start + pageSize);
    }, [filteredProjects, safePage, pageSize]);

    // Archive / Unarchive Handlers
    const handleArchiveToggle = (project: ProjectItem) => {
        if (project.status === 'Archived') {
            router.post(`/projects/${project.id}/unarchive`, {}, { preserveScroll: true });
        } else {
            router.post(`/projects/${project.id}/archive`, {}, { preserveScroll: true });
        }
    };

    const getRoleAccentColor = (role?: string) => {
        const norm = formatRole(role).toLowerCase();
        if (norm === 'chairperson') return 'bg-[#3B82F6]';
        if (norm === 'co-chair') return 'bg-[#EC4899]';
        if (norm === 'committee chair') return 'bg-[#10B981]';
        return 'bg-slate-400';
    };

    const getInitials = (name: string) =>
        (name || 'U')
            .split(' ')
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0].toUpperCase())
            .join('');

    const formatRelativeDeadline = (deadlineStr?: string) => {
        if (!deadlineStr || deadlineStr === 'No deadline') return { date: '—', chip: null, overdue: false };
        const parsed = new Date(deadlineStr);
        if (Number.isNaN(parsed.getTime())) return { date: deadlineStr, chip: null, overdue: false };
        const short = parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const diff = Math.round((parsed.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        if (diff < 0) return { date: short, chip: `${Math.abs(diff)}d overdue`, overdue: true };
        if (diff === 0) return { date: short, chip: 'Today', overdue: false };
        return { date: short, chip: `in ${diff} days`, overdue: false };
    };

    return (
        <AppLayout hidePageHeadingBanner={true} pageKey="projects">
            <Head title="Events" />
            <div className="itask-home-dotfield" aria-hidden="true" />

            <motion.div
                variants={staggerContainer}
                initial="hidden"
                animate="visible"
                className="relative z-10 space-y-5 pt-2"
            >
                {/* ══ 1. Page Header ══ */}
                <motion.div
                    variants={surfaceRiseVariant}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                    <div>
                        <h1 className="font-heading text-2xl sm:text-[1.75rem] font-bold text-[color:var(--text)] tracking-[-0.03em] leading-tight">
                            Events
                        </h1>
                        <p className="text-[0.84375rem] text-[color:var(--muted)] mt-1 max-w-[72ch]">
                            Select an event to manage committees, team assignments, and deliverables.
                        </p>
                    </div>

                    {!isAdmin && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={() => setIsJoinCodeOpen(true)}
                                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--surface)] hover:bg-[color:var(--soft-surface)] hover:border-[color:var(--border-strong)] shadow-[var(--shadow-2xs)] text-xs font-medium text-[color:var(--text)] cursor-pointer transition-colors"
                            >
                                <KeyRound className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                <span>Join code</span>
                            </button>

                            <Link
                                href="/projects/smart-import"
                                prefetch="click"
                                data-testid="events-smart-so-import"
                                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--surface)] hover:bg-[color:var(--soft-surface)] hover:border-[color:var(--border-strong)] shadow-[var(--shadow-2xs)] text-xs font-medium text-[color:var(--text)] transition-colors"
                            >
                                <FileText className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                <span>Smart S.O. Import</span>
                            </Link>

                            <Button
                                variant="primary"
                                size="sm"
                                className="!min-h-0 h-9 px-4 cursor-pointer"
                                onClick={() => openCreateProjectModal()}
                                leftIcon={<Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />}
                            >
                                <span>Create Event</span>
                            </Button>
                        </div>
                    )}
                </motion.div>

                {/* ══ 2. Single Crisp White Events Card with Inline Underlined Filter Strip ══ */}
                <motion.div variants={surfaceRiseVariant}>
                <Card padding="none" className="overflow-hidden">
                    <div className="px-5 pt-3.5 pb-0 border-b border-[color:var(--border)] flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-5">
                            <div
                                ref={roleTabUnderline.containerRef}
                                className="relative inline-flex items-center gap-5"
                                role="tablist"
                                aria-label="Filter events by role"
                            >
                                <SlidingIndicator
                                    rect={roleTabUnderline.rect}
                                    variant="underline"
                                    className="bg-[color:var(--accent)]"
                                />
                                {[
                                    { id: 'ALL', label: 'All' },
                                    { id: 'Chairing', label: 'Chairing' },
                                    { id: 'Committee', label: 'Committee' },
                                ].map((tab) => {
                                    const isSelected =
                                        roleFilter === tab.id ||
                                        (tab.id === 'Chairing' && roleFilter === 'Leader') ||
                                        (tab.id === 'Committee' && roleFilter === 'Staff');
                                    return (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            role="tab"
                                            aria-selected={isSelected}
                                            data-pill-active={isSelected ? 'true' : undefined}
                                            onClick={() => handleRoleFilterChange(tab.id)}
                                            className={`relative pb-3 text-[0.8125rem] transition-colors cursor-pointer ${
                                                isSelected
                                                    ? 'text-[color:var(--text)] font-semibold'
                                                    : 'text-[color:var(--muted)] hover:text-[color:var(--text)] font-medium'
                                            }`}
                                        >
                                            <span>{tab.label}</span>
                                        </button>
                                    );
                                })}
                            </div>

                            <select
                                value={statusFilter}
                                onChange={(e) => handleStatusFilterChange(e.target.value)}
                                className="mb-2.5 h-8 py-0.5 pl-2.5 pr-7 text-xs bg-transparent hover:bg-[color:var(--soft-surface)] text-[color:var(--muted)] hover:text-[color:var(--text)] border border-transparent hover:border-[color:var(--border)] rounded-[8px] cursor-pointer font-medium"
                                aria-label="Filter by event status"
                            >
                                <option value="ALL">All statuses</option>
                                <option value="Active">Active only</option>
                                <option value="Completed">Completed</option>
                                <option value="Archived">Archived</option>
                            </select>
                        </div>

                        <div className="relative mb-2.5 w-full sm:w-56">
                            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--muted)] pointer-events-none" />
                            <input
                                type="text"
                                placeholder="Search events..."
                                value={searchTerm}
                                onChange={(e) => handleSearchChange(e.target.value)}
                                className="w-full h-8 pl-8 pr-7 text-xs bg-[color:var(--card-surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] placeholder:text-[color:var(--muted)] focus:bg-[color:var(--surface)] focus-visible:outline-2 focus-visible:outline-[color:var(--accent)] transition-colors"
                            />
                            {searchTerm && (
                                <button
                                    type="button"
                                    onClick={() => handleSearchChange('')}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                    aria-label="Clear search"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </div>
                    {totalItems === 0 ? (
                        <div className="p-8">
                            <EmptyState
                                className="border-0 bg-transparent p-0 shadow-none"
                                title="No events found"
                                description={
                                    searchTerm || statusFilter !== 'ALL' || roleFilter !== 'ALL'
                                        ? 'No events match your active search and filter criteria.'
                                        : isAdmin
                                            ? 'No events currently in the catalog.'
                                            : 'You have not joined or created any events yet.'
                                }
                                actionLabel={
                                    searchTerm || statusFilter !== 'ALL' || roleFilter !== 'ALL'
                                        ? 'Reset filters'
                                        : isAdmin
                                            ? undefined
                                            : 'Create event'
                                }
                                onAction={
                                    searchTerm || statusFilter !== 'ALL' || roleFilter !== 'ALL'
                                        ? () => {
                                              setStatusFilter('ALL');
                                              setRoleFilter('ALL');
                                              setSearchTerm('');
                                              updateUrlParams('ALL', 'ALL', '', 1, pageSize);
                                          }
                                        : isAdmin
                                            ? undefined
                                            : () => openCreateProjectModal()
                                }
                            />
                        </div>
                    ) : (
                        <>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-[color:var(--border)] bg-[color:var(--glass-bg-subtle)] font-mono text-[0.6875rem] font-semibold text-[color:var(--muted)] uppercase tracking-wider">
                                            <th className="py-2.5 pl-4 pr-3">Event</th>
                                            <th className="py-2.5 px-3">Structure</th>
                                            <th className="py-2.5 px-3">Progress</th>
                                            <th className="py-2.5 pl-3 pr-4 text-right">Deadline</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[color:var(--border)] text-[0.8125rem]">
                                        {paginatedProjects.map((project) => {
                                            const isArchived = project.status === 'Archived';
                                            const isDone =
                                                project.status === 'Completed' || project.progress >= 100;
                                            const dl = formatRelativeDeadline(project.deadline);

                                            return (
                                                <tr
                                                    key={project.id}
                                                    role="button"
                                                    tabIndex={0}
                                                    onClick={() => openEventPopup(project.id)}
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter' || e.key === ' ') {
                                                            e.preventDefault();
                                                            openEventPopup(project.id);
                                                        }
                                                    }}
                                                    className={`hover:bg-[color:var(--soft-surface)]/50 transition-colors cursor-pointer group ${
                                                        isArchived ? 'opacity-60' : ''
                                                    }`}
                                                >
                                                    {/* EVENT */}
                                                    <td className="py-2.5 pl-4 pr-3">
                                                        <div className="flex items-stretch gap-3">
                                                            <span
                                                                aria-hidden="true"
                                                                className={`w-1 rounded-full shrink-0 ${getRoleAccentColor(project.role)}`}
                                                            />
                                                            <div className="min-w-0 max-w-[26rem]">
                                                                <span
                                                                    title={project.title}
                                                                    className="font-semibold text-[color:var(--text)] group-hover:text-[color:var(--accent-text)] transition-colors block leading-snug truncate"
                                                                >
                                                                    {project.title}
                                                                </span>
                                                                <span className="text-xs text-[color:var(--muted)]">
                                                                    {formatRole(project.role)} · {project.committeesCount}{' '}
                                                                    {project.committeesCount === 1 ? 'committee' : 'committees'}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </td>

                                                    {/* STRUCTURE */}
                                                    <td className="py-2.5 px-3 whitespace-nowrap">
                                                        <div className="flex items-center gap-2">
                                                            <span className="w-6 h-6 rounded-full bg-[color:var(--accent)] text-white text-[0.625rem] font-bold flex items-center justify-center shrink-0">
                                                                {getInitials(project.title)}
                                                            </span>
                                                            <div className="text-xs text-[color:var(--text-secondary)]">
                                                                {project.committeesCount} {project.committeesCount === 1 ? 'committee' : 'committees'}
                                                                <span className="mx-1 text-[color:var(--muted)]">·</span>
                                                                {project.tasksCount} {project.tasksCount === 1 ? 'task' : 'tasks'}
                                                            </div>
                                                        </div>
                                                    </td>

                                                    {/* PROGRESS */}
                                                    <td className="py-2.5 px-3 min-w-[180px]">
                                                        <div className="flex items-center gap-2.5 w-full max-w-[200px]">
                                                            <StatusProgressBar
                                                                progress={project.progress}
                                                                status={project.status}
                                                                isCompleted={isDone}
                                                                size="sm"
                                                                ariaLabel={`${project.title} completion`}
                                                            />
                                                            <span className="text-xs font-medium text-[color:var(--muted)] shrink-0 w-9 text-right">
                                                                {project.progress}%
                                                            </span>
                                                        </div>
                                                    </td>

                                                    {/* DEADLINE + PIN ACTION */}
                                                    <td className="py-2.5 pl-3 pr-4 whitespace-nowrap text-right">
                                                        <div className="inline-flex items-center justify-end gap-2 text-xs">
                                                            <span className="text-[color:var(--text)] font-medium">
                                                                {dl.date}
                                                            </span>
                                                            {dl.chip && (
                                                                <span
                                                                    className={`px-2 py-0.5 rounded-[5px] text-[0.6875rem] ${
                                                                        dl.overdue
                                                                            ? 'bg-[color:var(--status-danger-bg)] text-[color:var(--status-danger-text)]'
                                                                            : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)]'
                                                                    }`}
                                                                >
                                                                    {dl.chip}
                                                                </span>
                                                            )}
                                                            {!isAdmin && (() => {
                                                                const isPinned = pinnedEventIds.has(project.id);
                                                                return (
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            togglePinnedEvent(
                                                                                {
                                                                                    id: project.id,
                                                                                    title: project.title,
                                                                                    role: formatRole(project.role),
                                                                                    endDate: dl.date !== '—' ? dl.date : undefined,
                                                                                },
                                                                                currentUserId
                                                                            );
                                                                        }}
                                                                        title={isPinned ? 'Unpin from sidebar' : 'Pin to sidebar'}
                                                                        aria-label={isPinned ? `Unpin ${project.title}` : `Pin ${project.title} to sidebar`}
                                                                        aria-pressed={isPinned}
                                                                        className={`w-6 h-6 rounded-[6px] inline-flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                                                                            isPinned
                                                                                ? 'opacity-100 text-[color:var(--accent)] bg-[color:var(--status-primary-bg)]'
                                                                                : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-[color:var(--muted)] hover:text-[color:var(--accent)] hover:bg-[color:var(--soft-surface)]'
                                                                        }`}
                                                                    >
                                                                        <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-current' : ''}`} />
                                                                    </button>
                                                                );
                                                            })()}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            <div className="px-4 py-2.5 border-t border-[color:var(--border)] bg-[color:var(--glass-bg-subtle)]">
                                <Pagination
                                    compact
                                    currentPage={safePage}
                                    totalPages={totalPages}
                                    totalItems={totalItems}
                                    pageSize={pageSize}
                                    onPageChange={handlePageChange}
                                    onPageSizeChange={handlePageSizeChange}
                                    pageSizeOptions={[5, 10, 25]}
                                />
                            </div>
                        </>
                    )}
                </Card>
                </motion.div>
            </motion.div>

            <JoinProjectModal
                isOpen={isJoinCodeOpen}
                onClose={() => setIsJoinCodeOpen(false)}
            />
        </AppLayout>
    );
}

import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Link, router, usePage } from '@inertiajs/react';
import { motion, AnimatePresence } from 'motion/react';
import { PageProps } from '@/types';
import {
    FolderOpen,
    CheckSquare,
    Search,
    ChevronLeft,
    ChevronRight,
    LogOut,
    Users,
    ShieldCheck,
    Settings,
    UserCheck,
    Sparkles,
    KeyRound,
    Crown,
    Shield,
    Loader2,
    Pin,
    X,
} from 'lucide-react';

import { Alert } from '@/Components/Alert';
import { ThemeToggle } from '@/Components/ThemeToggle';
import { NotificationDropdown } from '@/Components/NotificationDropdown';
import { FloatingInboxBubble } from '@/Components/FloatingInboxBubble';
import { InteractiveDotField } from '@/Components/InteractiveDotField';
import { SlidingIndicator, useSlidingIndicator } from '@/Components/SlidingPillTrack';
import { CommandPalette } from '@/Components/CommandPalette';
import { QuickNewTaskModal } from '@/Components/QuickNewTaskModal';
import { CreateProjectModal } from '@/Components/CreateProjectModal';
import { CreateCommitteeModal } from '@/Components/CreateCommitteeModal';
import { JoinProjectModal } from '@/Components/JoinProjectModal';
import { TaskPopupModal, TaskPopupInput } from '@/Components/Popups/TaskPopupModal';
import { ErrorBoundary } from '@/Components/ErrorBoundary';
import { clearEventPopupCache } from '@/lib/popupCache';
import {
    getPinnedEvents,
    PINNED_EVENTS_UPDATED_EVENT,
    togglePinnedEvent,
    type PinnedEventEntry,
} from '@/lib/pinnedEvents';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/Components/ui/dropdown-menu';
import { Separator } from '@/Components/ui/separator';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/Components/ui/tooltip';
import { SPRING_UI } from '@/animations';
import {
    getNavigationForRole,
    ROLE_CONFIGS,
    ProjectRole,
    NavItem,
    formatRole,
} from '@/Config/navigation';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CurrentProjectInfo {
    id?: string;
    title: string;
    role?: string;
    status?: string;
}

export interface BreadcrumbItem {
    label: string;
    href?: string;
}

export interface AppLayoutProps {
    title?: string;
    subtitle?: string;
    headerAction?: React.ReactNode;
    currentProject?: CurrentProjectInfo | null;
    hidePageHeadingBanner?: boolean;
    hideNavigationChrome?: boolean;
    breadcrumbs?: BreadcrumbItem[];
    pageKey?: string;
    children: React.ReactNode;
}

function getInitials(name: string): string {
    return name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('');
}

function isNavItemActive(item: NavItem, currentPage: string): boolean {
    const currentPathname = currentPage.split('?')[0];
    const isDashboard =
        item.name === 'Home' ||
        item.name === 'Dashboard' ||
        item.href === '/dashboard' ||
        item.name === 'Dashboard Overview';
    const isEvents = item.href === '/projects';
    const isSchedule = item.href === '/calendar' || item.name === 'Schedule';
    const isInbox = item.href === '/messages' || item.name === 'Inbox';

    if (item.href.includes('?')) {
        return currentPage === item.href || currentPage.startsWith(`${item.href}&`);
    }
    if (item.exact || isDashboard) {
        return (
            currentPathname === item.href ||
            (isDashboard && (currentPathname === '/' || currentPathname === '/dashboard')) ||
            (item.href === '/admin/dashboard' &&
                currentPathname.startsWith('/admin/dashboard') &&
                !currentPage.includes('tab='))
        );
    }
    if (isSchedule) {
        return (
            currentPathname.startsWith('/calendar') ||
            currentPathname.startsWith('/timeline')
        );
    }
    if (isInbox) {
        return (
            currentPathname.startsWith('/messages') ||
            currentPathname.startsWith('/chat')
        );
    }
    if (isEvents) {
        return (
            currentPathname === '/projects' ||
            currentPathname === '/projects/smart-import' ||
            currentPathname.startsWith('/projects/')
        );
    }
    return currentPathname === item.href || currentPathname.startsWith(`${item.href}/`);
}

// Module-level cache keyed by user id so sidebar lists persist across page visits cleanly
let sidebarDashboardCache: {
    userId: number;
    projects: Array<{ id: string | number; title: string; role?: string }>;
    committees: Array<{ id: string | number; name?: string; project_id?: string | number; project_title?: string }>;
} | null = null;

// ─── Sidebar Nav Item ────────────────────────────────────────────────────────

interface SidebarNavItemProps {
    item: NavItem;
    isActive: boolean;
    isCollapsed?: boolean;
    badgeCount?: number;
    isUrgent?: boolean;
    isHighlighted?: boolean;
    onClick?: () => void;
}

function SidebarNavItem({
    item,
    isActive,
    isCollapsed = false,
    badgeCount,
    isUrgent = false,
    isHighlighted = false,
    onClick,
}: SidebarNavItemProps) {
    const Icon = item.icon;

    // Glass pill sidebar active & hover tokens (solid dark active pill)
    const activeClass = 'text-white dark:text-[#16130F] font-semibold';
    const inactiveClass =
        'text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--ink-hover)] font-medium';

    const baseClass = isCollapsed
        ? 'group relative flex items-center justify-center w-11 h-11 mx-auto rounded-full transition-colors duration-150 cursor-pointer'
        : 'group relative flex items-center gap-3 px-3.5 py-2.5 min-h-[2.625rem] rounded-full text-[0.875rem] leading-snug transition-colors duration-150 w-full cursor-pointer';

    const linkContent = (
        <Link
            href={item.href}
            prefetch
            onClick={onClick}
            className={`${baseClass} ${isActive ? activeClass : inactiveClass} focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-2`}
            aria-label={item.name}
            aria-current={isActive ? 'page' : undefined}
        >
            {isActive && (
                <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-[#16130F] dark:bg-[#F5F3EF] shadow-[0_8px_20px_rgba(22,19,15,0.18)] pointer-events-none"
                />
            )}

            <div className="relative z-10 shrink-0 flex items-center justify-center">
                <Icon
                    className={`w-[1.125rem] h-[1.125rem] shrink-0 stroke-[2px] transition-colors ${isActive
                        ? 'text-[#FF5A36]'
                        : 'text-[color:var(--muted)] group-hover:text-[color:var(--text)]'
                        }`}
                />
                {isHighlighted && !isActive && (
                    <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[color:var(--accent)] ring-2 ring-[color:var(--canvas)]" />
                )}
            </div>

            {!isCollapsed && (
                <div className="relative z-10 flex-1 min-w-0 flex items-center justify-between gap-2">
                    <span className="truncate">{item.name}</span>
                </div>
            )}

            {!isCollapsed && badgeCount !== undefined && badgeCount > 0 && (
                <span
                    className={`relative z-10 px-2 py-0.5 text-xs font-mono font-semibold rounded-full tabular-nums shrink-0 ${isUrgent
                        ? 'bg-[color:var(--accent)] text-[color:var(--primary-btn-text)]'
                        : isActive
                          ? 'bg-white/15 text-white dark:bg-[#16130F]/15 dark:text-[#16130F]'
                          : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)]'
                        }`}
                >
                    {badgeCount}
                </span>
            )}
        </Link>
    );

    if (isCollapsed) {
        return (
            <Tooltip>
                <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
                <TooltipContent side="right" className="text-xs font-medium">
                    <p className="font-semibold">{item.name}</p>
                    {item.description && (
                        <p className="text-[0.6875rem] text-[color:var(--muted)] font-normal">{item.description}</p>
                    )}
                    {badgeCount !== undefined && badgeCount > 0 && (
                        <p className="text-[0.625rem] text-[color:var(--accent-text)] font-mono font-semibold mt-0.5">{badgeCount} unread/open</p>
                    )}
                </TooltipContent>
            </Tooltip>
        );
    }

    return linkContent;
}

// ─── Sidebar Content ─────────────────────────────────────────────────────────

interface SidebarEventSummary {
    id: string;
    title: string;
    role: string;
    endDate?: string | null;
}

function formatSidebarShortDate(raw?: string | null): string {
    if (!raw || raw === 'No deadline') return '';
    const trimmed = raw.trim();
    const mdyMatch = trimmed.match(/^([A-Za-z]{3})\s+(\d{1,2}),/);
    if (mdyMatch) return `${mdyMatch[1]} ${Number(mdyMatch[2])}`;
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
    return trimmed.slice(0, 6);
}

interface SidebarContentProps {
    currentPage: string;
    projectsCount?: number;
    tasksCount?: number;
    tasksNeedingAction?: boolean;
    unreadMessagesCount?: number;
    unreadNotificationsCount?: number;
    pendingReviewsCount?: number;
    userRole: ProjectRole;
    isAdmin?: boolean;
    isCollapsed?: boolean;
    pinnedEvents?: SidebarEventSummary[];
    onTogglePinEvent?: (ev: SidebarEventSummary) => void;
    onOpenEventPopup?: (projectId: string) => void;
    onToggleCollapse?: () => void;
    onNavClick?: () => void;
}

function SidebarContent({
    currentPage,
    projectsCount = 0,
    tasksCount = 0,
    tasksNeedingAction = false,
    unreadMessagesCount = 0,
    unreadNotificationsCount = 0,
    pendingReviewsCount = 0,
    userRole,
    isAdmin = false,
    isCollapsed = false,
    pinnedEvents = [],
    onTogglePinEvent,
    onOpenEventPopup,
    onToggleCollapse,
    onNavClick,
}: SidebarContentProps) {
    const navItems = getNavigationForRole(userRole, isAdmin);
    const inboxUnreadCount = unreadMessagesCount || 0;

    return (
        <div className="flex flex-col h-full bg-transparent text-[color:var(--text)] select-none">
            {/* ── Brand Header ── */}
            <div
                className={`h-[4.25rem] flex items-center shrink-0 ${isCollapsed ? 'px-2 justify-center' : 'px-4 justify-between'}`}
            >
                {!isCollapsed ? (
                    <>
                        <Link
                            href={isAdmin ? '/admin/dashboard' : '/dashboard'}
                            onClick={onNavClick}
                            className="flex items-center gap-3 min-h-[2.75rem] min-w-0 focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-2 rounded-[12px]"
                        >
                            <div className="w-8.5 h-8.5 rounded-[12px] bg-[color:var(--accent)] flex items-center justify-center shrink-0 text-[color:var(--primary-btn-text)] shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]">
                                <CheckSquare className="w-4 h-4 stroke-[2.2]" />
                            </div>
                            <div className="min-w-0">
                                <span className="font-heading font-bold text-base tracking-[-0.02em] text-[color:var(--text)] block leading-none">
                                    ITASK
                                </span>
                            </div>
                        </Link>
                        {onToggleCollapse && (
                            <button
                                type="button"
                                onClick={onToggleCollapse}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--ink-hover)] transition-colors cursor-pointer"
                                title="Collapse sidebar"
                                aria-label="Collapse sidebar"
                            >
                                <ChevronLeft className="w-4 h-4 stroke-[2px]" />
                            </button>
                        )}
                    </>
                ) : (
                    onToggleCollapse ? (
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <button
                                    type="button"
                                    onClick={onToggleCollapse}
                                    className="w-11 h-11 rounded-full bg-[color:var(--ink-hover)] flex items-center justify-center text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                                    title="Expand sidebar"
                                    aria-label="Expand sidebar"
                                >
                                    <ChevronRight className="w-4 h-4 stroke-[2px]" />
                                </button>
                            </TooltipTrigger>
                            <TooltipContent side="right" className="text-xs font-medium">
                                Expand sidebar
                            </TooltipContent>
                        </Tooltip>
                    ) : (
                        <div className="w-8 h-8 rounded-[12px] bg-[color:var(--accent)] flex items-center justify-center shrink-0 text-[color:var(--primary-btn-text)]">
                            <CheckSquare className="w-4 h-4 stroke-[2px]" />
                        </div>
                    )
                )}
            </div>

            {/* ── Navigation List ── */}
            <div className={`flex-1 overflow-y-auto ${isCollapsed ? 'px-2 py-3 space-y-2.5' : 'px-3.5 py-3 space-y-6'}`}>
                {/* Main 5 Links */}
                <nav className="space-y-1" aria-label="Main Navigation">
                    {navItems.map((item) => {
                        const isActive = isNavItemActive(item, currentPage);

                        let badgeCount: number | undefined;
                        let isUrgent = false;

                        if (item.countKey === 'projects') {
                            badgeCount = projectsCount > 0 ? projectsCount : undefined;
                        } else if (item.countKey === 'tasks') {
                            badgeCount = tasksCount > 0 ? tasksCount : undefined;
                            isUrgent = tasksNeedingAction;
                        } else if (item.countKey === 'inbox') {
                            badgeCount = inboxUnreadCount > 0 ? inboxUnreadCount : undefined;
                            isUrgent = inboxUnreadCount > 0;
                        } else if (item.countKey === 'messages') {
                            badgeCount = unreadMessagesCount > 0 ? unreadMessagesCount : undefined;
                            isUrgent = unreadMessagesCount > 0;
                        } else if (item.countKey === 'notifications') {
                            badgeCount = unreadNotificationsCount > 0 ? unreadNotificationsCount : undefined;
                            isUrgent = unreadNotificationsCount > 0;
                        } else if (item.countKey === 'reviews') {
                            badgeCount = pendingReviewsCount > 0 ? pendingReviewsCount : undefined;
                            isUrgent = pendingReviewsCount > 0;
                        }

                        return (
                            <SidebarNavItem
                                key={item.name}
                                item={item}
                                isActive={isActive}
                                isCollapsed={isCollapsed}
                                badgeCount={badgeCount}
                                isUrgent={isUrgent}
                                isHighlighted={item.highlightForRole === userRole}
                                onClick={onNavClick}
                            />
                        );
                    })}
                </nav>

                {/* ── Secondary List: PINNED EVENTS (user-pinned only) ── */}
                {!isCollapsed && !isAdmin && (
                    <div className="space-y-1.5 pt-4 border-t border-[color:var(--border)]">
                        <p className="px-3 py-1 font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.07em] text-[color:var(--muted)] inline-flex items-center gap-1.5">
                            <Pin className="w-3 h-3" />
                            <span>Pinned Events</span>
                        </p>

                        {pinnedEvents.length === 0 ? (
                            <p className="px-3 py-1.5 text-xs text-[color:var(--muted)]">
                                No pinned events yet
                            </p>
                        ) : (
                            <div className="space-y-1">
                                {pinnedEvents.map((ev) => (
                                    <Tooltip key={`pinned-${ev.id}`}>
                                        <TooltipTrigger asChild>
                                            <div className="group/pin relative flex items-center">
                                                <button
                                                    type="button"
                                                    title={ev.title}
                                                    onClick={() => {
                                                        onNavClick?.();
                                                        onOpenEventPopup?.(ev.id);
                                                    }}
                                                    className="w-full flex items-center justify-between gap-2 px-3 py-1.5 pr-7 min-h-[2.375rem] rounded-[14px] text-[0.8125rem] leading-snug text-[color:var(--text)] hover:bg-[color:var(--ink-hover)] transition-colors text-left cursor-pointer"
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <span className="truncate block font-medium">{ev.title}</span>
                                                        {ev.role && (
                                                            <span className="text-[0.6875rem] text-[color:var(--muted)] truncate block leading-tight mt-0.5">
                                                                {formatRole(ev.role)}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {ev.endDate && (
                                                        <span className="font-mono text-[0.6875rem] text-[color:var(--muted)] shrink-0 tabular-nums group-hover/pin:opacity-0 transition-opacity">
                                                            {ev.endDate}
                                                        </span>
                                                    )}
                                                </button>
                                                {onTogglePinEvent && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onTogglePinEvent(ev);
                                                        }}
                                                        title="Unpin event"
                                                        aria-label={`Unpin ${ev.title}`}
                                                        className="absolute right-1.5 w-5 h-5 rounded-full inline-flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] opacity-0 group-hover/pin:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                                                    >
                                                        <X className="w-3 h-3" />
                                                    </button>
                                                )}
                                            </div>
                                        </TooltipTrigger>
                                        <TooltipContent side="right" sideOffset={8} className="max-w-[280px]">
                                            <p className="font-medium text-xs leading-snug">{ev.title}</p>
                                            {ev.role && (
                                                <p className="text-[0.6875rem] text-[color:var(--muted)] mt-0.5">
                                                    {formatRole(ev.role)}
                                                </p>
                                            )}
                                        </TooltipContent>
                                    </Tooltip>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

// ─── Main AppLayout ───────────────────────────────────────────────────────────

export const AppLayout: React.FC<AppLayoutProps> = ({
    title,
    subtitle,
    headerAction,
    currentProject,
    hidePageHeadingBanner = false,
    hideNavigationChrome,
    breadcrumbs,
    pageKey,
    children,
}) => {
    const isWorkspaceFocus = hideNavigationChrome ?? Boolean(currentProject);
    const pageProps = usePage<PageProps & {
        url?: string;
        primaryRole?: string;
        stats?: {
            activeProjectsCount?: number;
            assignedTasksCount?: number;
            returnedTasksCount?: number;
            overdueTasksCount?: number;
        };
        projects?: Array<any>;
        assignedTasks?: Array<any>;
    }>().props;

    const { auth, flash, primaryRole, stats, projects, assignedTasks, notifications } = pageProps;

    // Role & identity
    const userRole: ProjectRole = (primaryRole as ProjectRole) || 'Project Member';
    const isAdmin = Boolean(auth?.user?.is_admin);
    const currentUserId = auth?.user?.id ?? 0;
    const user = auth?.user
        ? {
              name: auth.user.name,
              email: auth.user.email,
              avatar_url: auth.user.avatar_url ?? null,
          }
        : null;
    const [avatarLoadError, setAvatarLoadError] = useState(false);

    useEffect(() => {
        setAvatarLoadError(false);
    }, [user?.avatar_url]);

    const [dismissedFlash, setDismissedFlash] = useState<string | null>(null);

    useEffect(() => {
        clearEventPopupCache();
        setTaskPopupItem(null);
    }, [currentUserId]);

    // Modals & Pop-ups
    const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
    const [isNewTaskOpen, setIsNewTaskOpen] = useState(false);
    const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
    const [isCreateCommitteeOpen, setIsCreateCommitteeOpen] = useState(false);
    const [isJoinProjectOpen, setIsJoinProjectOpen] = useState(false);
    const [taskPopupItem, setTaskPopupItem] = useState<TaskPopupInput | null>(null);
    const [createProjectInitialValues, setCreateProjectInitialValues] = useState<{
        title?: string;
        description?: string;
        start_date?: string;
        end_date?: string;
    } | undefined>(undefined);

    // Sidebar secondary lists: Chairing & Committee chair
    const [sidebarDashboardData, setSidebarDashboardData] = useState<{
        projects: Array<{ id: string | number; title: string; role?: string }>;
        committees: Array<{ id: string | number; name?: string; project_id?: string | number; project_title?: string }>;
    }>(() => {
        if (sidebarDashboardCache && sidebarDashboardCache.userId === currentUserId) {
            return {
                projects: sidebarDashboardCache.projects,
                committees: sidebarDashboardCache.committees,
            };
        }
        if (typeof window !== 'undefined' && currentUserId) {
            try {
                const raw = sessionStorage.getItem(`itask_sidebar_cache_${currentUserId}`);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (Array.isArray(parsed?.projects)) {
                        sidebarDashboardCache = {
                            userId: currentUserId,
                            projects: parsed.projects,
                            committees: Array.isArray(parsed.committees) ? parsed.committees : [],
                        };
                        return {
                            projects: sidebarDashboardCache.projects,
                            committees: sidebarDashboardCache.committees,
                        };
                    }
                }
            } catch {
                // ignore storage failure
            }
        }
        return {
            projects: Array.isArray(projects) ? projects : [],
            committees: [],
        };
    });

    const refreshSidebarLists = React.useCallback(async () => {
        if (!currentUserId || isAdmin) return;
        try {
            const res = await axios.get('/api/dashboard');
            const apiProjects = Array.isArray(res.data?.projects) ? res.data.projects : [];
            const apiCommittees = Array.isArray(res.data?.committees) ? res.data.committees : [];
            sidebarDashboardCache = {
                userId: currentUserId,
                projects: apiProjects,
                committees: apiCommittees,
            };
            if (typeof window !== 'undefined') {
                try {
                    sessionStorage.setItem(
                        `itask_sidebar_cache_${currentUserId}`,
                        JSON.stringify({ projects: apiProjects, committees: apiCommittees })
                    );
                } catch {
                    // ignore storage quota errors
                }
            }
            setSidebarDashboardData({
                projects: apiProjects,
                committees: apiCommittees,
            });
        } catch {
            // Keep existing Inertia projects fallback quietly
        }
    }, [currentUserId, isAdmin]);

    useEffect(() => {
        if (!currentUserId || isAdmin) return;
        if (
            sidebarDashboardCache &&
            sidebarDashboardCache.userId === currentUserId &&
            sidebarDashboardCache.projects.length > 0
        ) {
            setSidebarDashboardData({
                projects: sidebarDashboardCache.projects,
                committees: sidebarDashboardCache.committees,
            });
            return;
        }
        if (Array.isArray(projects) && projects.length > 0 && sidebarDashboardData.projects.length === 0) {
            setSidebarDashboardData((prev) => ({ ...prev, projects }));
        }
        refreshSidebarLists();
    }, [currentUserId, isAdmin]);

    const [rawPinnedEvents, setRawPinnedEvents] = useState<PinnedEventEntry[]>(() =>
        getPinnedEvents(currentUserId)
    );

    useEffect(() => {
        const syncPinned = () => setRawPinnedEvents(getPinnedEvents(currentUserId));
        syncPinned();
        window.addEventListener(PINNED_EVENTS_UPDATED_EVENT, syncPinned);
        window.addEventListener('storage', syncPinned);
        return () => {
            window.removeEventListener(PINNED_EVENTS_UPDATED_EVENT, syncPinned);
            window.removeEventListener('storage', syncPinned);
        };
    }, [currentUserId]);

    const sidebarPinnedEvents = React.useMemo(() => {
        const sourceProjects =
            sidebarDashboardData.projects.length > 0
                ? sidebarDashboardData.projects
                : Array.isArray(projects)
                    ? projects
                    : [];

        const liveById = new Map<string, any>();
        sourceProjects.forEach((p: any) => {
            if (p?.id) liveById.set(String(p.id), p);
        });
        const committeeChairProjectIds = new Set<string>();
        sidebarDashboardData.committees.forEach((c: any) => {
            if (c?.project_id) committeeChairProjectIds.add(String(c.project_id));
        });

        return rawPinnedEvents.map((pinned): SidebarEventSummary => {
            const live = liveById.get(pinned.id);
            const liveRole = live ? String(live.role || live.user_role || '') : '';
            const resolvedRole =
                liveRole ||
                (committeeChairProjectIds.has(pinned.id) ? 'Committee Chair' : pinned.role || '');
            return {
                id: pinned.id,
                title: live ? String(live.title || live.name || pinned.title) : pinned.title,
                role: resolvedRole ? formatRole(resolvedRole) : '',
                endDate: live
                    ? formatSidebarShortDate(live.end_date || live.deadline) || pinned.endDate
                    : pinned.endDate,
            };
        });
    }, [rawPinnedEvents, sidebarDashboardData.projects, sidebarDashboardData.committees, projects]);

    useEffect(() => {
        const handleOpenCreateProject = (e: Event) => {
            if (isAdmin) return; // Admins cannot create projects
            const customEvent = e as CustomEvent;
            setCreateProjectInitialValues(customEvent.detail || undefined);
            setIsCreateProjectOpen(true);
        };
        const handleOpenCreateCommittee = () => {
            setIsCreateCommitteeOpen(true);
        };
        const handleOpenCreateTask = () => {
            setIsNewTaskOpen(true);
        };
        const handleOpenCommandPalette = () => {
            setIsCommandPaletteOpen(true);
        };
        const handleOpenJoinProject = () => {
            if (isAdmin) return;
            setIsJoinProjectOpen(true);
        };
        const handleOpenEventPopup = (e: Event) => {
            const customEvent = e as CustomEvent<{ projectId?: string | number }>;
            if (customEvent.detail?.projectId !== undefined && customEvent.detail?.projectId !== null) {
                router.visit(`/projects/${customEvent.detail.projectId}`);
            }
        };
        const handleOpenTaskPopup = (e: Event) => {
            const customEvent = e as CustomEvent<{ task?: TaskPopupInput }>;
            if (customEvent.detail?.task) {
                setTaskPopupItem(customEvent.detail.task);
            }
        };
        const handleGlobalKeyDown = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setIsCommandPaletteOpen((prev) => !prev);
            }
        };

        window.addEventListener('itask:open-create-project', handleOpenCreateProject);
        window.addEventListener('itask:open-create-committee', handleOpenCreateCommittee);
        window.addEventListener('itask:open-create-task', handleOpenCreateTask);
        window.addEventListener('itask:open-command-palette', handleOpenCommandPalette);
        window.addEventListener('itask:open-join-project', handleOpenJoinProject);
        window.addEventListener('itask:open-event-popup', handleOpenEventPopup);
        window.addEventListener('itask:open-task-popup', handleOpenTaskPopup);
        window.addEventListener('keydown', handleGlobalKeyDown);
        return () => {
            window.removeEventListener('itask:open-create-project', handleOpenCreateProject);
            window.removeEventListener('itask:open-create-committee', handleOpenCreateCommittee);
            window.removeEventListener('itask:open-create-task', handleOpenCreateTask);
            window.removeEventListener('itask:open-command-palette', handleOpenCommandPalette);
            window.removeEventListener('itask:open-join-project', handleOpenJoinProject);
            window.removeEventListener('itask:open-event-popup', handleOpenEventPopup);
            window.removeEventListener('itask:open-task-popup', handleOpenTaskPopup);
            window.removeEventListener('keydown', handleGlobalKeyDown);
        };
    }, [isAdmin]);

    // Collapsed sidebar state (Tablets & manual toggle; auto-compressed inside workspaces)
    const [isCollapsed, setIsCollapsed] = useState(() => {
        if (typeof window !== 'undefined') {
            try {
                return localStorage.getItem('itask_sidebar_collapsed') === 'true';
            } catch {
                return false;
            }
        }
        return false;
    });
    const [workspaceSidebarOverride, setWorkspaceSidebarOverride] = useState<boolean | null>(null);
    const effectiveCollapsed = isWorkspaceFocus ? (workspaceSidebarOverride ?? true) : isCollapsed;

    const toggleCollapse = () => {
        if (isWorkspaceFocus) {
            setWorkspaceSidebarOverride((prev) => !(prev ?? true));
            return;
        }
        setIsCollapsed((prev) => {
            const next = !prev;
            if (typeof window !== 'undefined') {
                try {
                    localStorage.setItem('itask_sidebar_collapsed', String(next));
                } catch {
                    // ignore
                }
            }
            return next;
        });
    };

    const { url } = usePage();
    const currentPath =
        url ||
        (typeof window !== 'undefined'
            ? window.location.pathname + window.location.search
            : '/dashboard');
    const currentPathname = currentPath.split('?')[0];
    const transitionKey = pageKey ?? currentPathname;

    const handleLogout = () => {
        sidebarDashboardCache = null;
        clearEventPopupCache();
        router.post('/logout');
    };

    // Calculate badge counts
    const activeProjectsCount = stats?.activeProjectsCount ?? projects?.length ?? 0;
    const tasksCount = stats?.assignedTasksCount ?? (pageProps as any).my_tasks_count ?? assignedTasks?.length ?? 0;
    const tasksNeedingAction = (stats?.returnedTasksCount ?? 0) > 0 || (stats?.overdueTasksCount ?? 0) > 0;
    const unreadMessagesCount = (pageProps as any).unread_messages_count ?? 0;
    const unreadNotificationsCount =
        typeof (notifications as any)?.unread_count === 'number'
            ? (notifications as any).unread_count
            : ((pageProps as any).unreadCount ?? 0);
    const pendingReviewsCount = (pageProps as any).pending_reviews_count ?? 0;

    const handlePopupMutated = React.useCallback(() => {
        sidebarDashboardCache = null;
        clearEventPopupCache();
        refreshSidebarLists();
        router.reload();
    }, [refreshSidebarLists]);

    const allNavItems = getNavigationForRole(userRole, isAdmin);
    // Inbox lives in the floating bottom-right bubble on desktop & mobile
    const primaryNavItems = React.useMemo(
        () => allNavItems.filter((item) => item.href !== '/messages'),
        [allNavItems]
    );
    const mobileNavItems = primaryNavItems;
    const activeNavHref = React.useMemo(
        () => mobileNavItems.find((item) => isNavItemActive(item, currentPath))?.href ?? null,
        [mobileNavItems, currentPath]
    );
    const topNavIndicator = useSlidingIndicator<HTMLElement>(activeNavHref, 'itask-topnav');
    const mobileNavIndicator = useSlidingIndicator<HTMLElement>(activeNavHref, 'itask-mobilenav');
    const formattedTodayLabel = React.useMemo(() => {
        const now = new Date();
        const weekday = now.toLocaleDateString('en-US', { weekday: 'short' });
        const day = now.getDate();
        const month = now.toLocaleDateString('en-US', { month: 'short' });
        return `${weekday}, ${day} ${month}`;
    }, []);

    return (
        <div className="relative min-h-screen flex flex-col bg-[color:var(--canvas)] text-[color:var(--text)] antialiased">
            {/* Subtle Animated Cursor-Reactive Architectural Dot-Matrix Backdrop */}
            <InteractiveDotField />

            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:min-h-[44px] focus:inline-flex focus:items-center focus:rounded-full focus:bg-[color:var(--accent)] focus:text-white focus:font-semibold focus:text-sm"
            >
                Skip to main content
            </a>

            {/* ══ Top Horizontal Pill Navigation Shell (Symmetric 3-Column Grid, Accessibility-Safe) ═════════ */}
            <div className="relative z-10 flex flex-col min-w-0 w-full flex-1">
                <header className="sticky top-0 z-30 w-full bg-[color:var(--canvas)]/95 backdrop-blur-[6px] border-b border-transparent">
                    <div className="max-w-[104rem] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 min-h-[4rem] py-2 grid grid-cols-[1fr_auto] md:grid-cols-[1fr_auto_1fr] items-center gap-3">
                        {/* Left: iTasks Brand Mark (icon.svg + logo_itasks) */}
                        <Link
                            href={isAdmin ? '/admin/dashboard' : '/dashboard'}
                            prefetch
                            className="justify-self-start inline-flex items-center gap-2 min-h-[2.5rem] rounded-[10px] shrink-0 focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-2"
                            aria-label="iTasks Home"
                        >
                            <img
                                src="/images/icon.svg"
                                alt=""
                                aria-hidden="true"
                                className="h-6 w-auto shrink-0 dark:hidden select-none"
                            />
                            <img
                                src="/images/icon-dark.svg"
                                alt=""
                                aria-hidden="true"
                                className="h-6 w-auto shrink-0 hidden dark:block select-none"
                            />
                            <img
                                src="/images/logo_itasks.png"
                                alt="iTasks"
                                className="h-[1.375rem] w-auto shrink-0 dark:hidden select-none"
                            />
                            <img
                                src="/images/logo_itasks_dark.png"
                                alt="iTasks"
                                className="h-[1.375rem] w-auto shrink-0 hidden dark:block select-none"
                            />
                        </Link>

                        {/* Center: Floating White Pill Nav — Always Dead-Center & Scroll-Locked */}
                        <nav
                            ref={topNavIndicator.containerRef}
                            aria-label="Main Navigation"
                            className="relative hidden md:flex justify-self-center items-center gap-0.5 p-1 rounded-full bg-[color:var(--surface)] border border-[color:var(--border)] shadow-[var(--shadow-xs)] max-w-full overflow-x-auto"
                        >
                            <SlidingIndicator
                                rect={topNavIndicator.rect}
                                fromRect={topNavIndicator.fromRect}
                                className="rounded-full bg-[#0F171E] dark:bg-[#F3F4F6]"
                            />
                            {mobileNavItems.map((item) => {
                                const isActive = isNavItemActive(item, currentPath);
                                const inboxUnreadCount = unreadMessagesCount || 0;
                                const badgeCount =
                                    item.countKey === 'inbox'
                                        ? inboxUnreadCount
                                        : item.countKey === 'reviews'
                                          ? pendingReviewsCount
                                          : 0;

                                return (
                                    <Link
                                        key={`top-${item.name}`}
                                        href={item.href}
                                        prefetch
                                        aria-current={isActive ? 'page' : undefined}
                                        data-pill-active={isActive ? 'true' : undefined}
                                        className={`relative z-10 px-3.5 lg:px-4 py-1.5 min-h-[2.125rem] rounded-full text-[0.8125rem] leading-none inline-flex items-center gap-1.5 transition-colors duration-150 whitespace-nowrap select-none cursor-pointer shrink-0 focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-2 ${
                                            isActive
                                                ? 'text-white dark:text-[#0F171E] font-semibold'
                                                : 'text-[color:var(--muted)] hover:text-[color:var(--text)] font-medium'
                                        }`}
                                    >
                                        <span>{item.name}</span>
                                        {badgeCount > 0 && (
                                            <span
                                                className={`px-1.5 py-0.5 rounded-full font-mono text-[0.625rem] font-bold leading-none tabular-nums ${
                                                    isActive
                                                        ? 'bg-[color:var(--accent)] text-white'
                                                        : 'bg-[color:var(--status-primary-bg)] text-[color:var(--accent-text)]'
                                                }`}
                                            >
                                                {badgeCount > 99 ? '99+' : badgeCount}
                                            </span>
                                        )}
                                    </Link>
                                );
                            })}
                        </nav>

                        {/* Right: Quick Search + Date Pill + Notification Bell + Profile Avatar */}
                        <div className="justify-self-end flex items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={() => setIsCommandPaletteOpen(true)}
                                title="Jump to event, task, or member (Ctrl+K)"
                                aria-label="Jump to event, task, or member (Ctrl+K)"
                                className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-2xs)] text-[color:var(--muted)] hover:text-[color:var(--text)] hover:border-[color:var(--border-strong)] transition-colors cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-2"
                            >
                                <Search className="w-4 h-4 stroke-[2px]" />
                            </button>

                            <span
                                className="hidden xl:inline-flex items-center px-3.5 h-9 rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-2xs)] font-mono text-xs font-medium text-[color:var(--text)] select-none whitespace-nowrap"
                                aria-label={`Today is ${formattedTodayLabel}`}
                            >
                                {formattedTodayLabel}
                            </span>

                            {user && !isAdmin && <NotificationDropdown />}

                            {user && (
                                <DropdownMenu modal={false}>
                                    <DropdownMenuTrigger asChild>
                                        <button
                                            type="button"
                                            data-testid="topbar-account-menu"
                                            title={user.name}
                                            aria-label={`Account menu for ${user.name}`}
                                            className="inline-flex items-center justify-center rounded-full focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-2 cursor-pointer transition-transform active:scale-95"
                                        >
                                            {user.avatar_url && !avatarLoadError ? (
                                                <img
                                                    src={user.avatar_url}
                                                    alt={user.name}
                                                    onError={() => setAvatarLoadError(true)}
                                                    className="w-9 h-9 rounded-full object-cover border border-[color:var(--border)] shrink-0"
                                                />
                                            ) : (
                                                <div className="w-9 h-9 rounded-full bg-[color:var(--accent)] text-white text-xs font-bold flex items-center justify-center shadow-[var(--shadow-xs)] shrink-0">
                                                    {getInitials(user.name) || 'U'}
                                                </div>
                                            )}
                                        </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent
                                        side="bottom"
                                        align="end"
                                        sideOffset={8}
                                        className="w-60 p-1.5 text-[color:var(--text)] focus:outline-none"
                                    >
                                        <DropdownMenuLabel className="font-normal px-2.5 py-1.5">
                                            <p className="text-[0.8125rem] font-semibold truncate">{user.name}</p>
                                            <p className="text-[0.6875rem] text-[color:var(--muted)] truncate">{user.email}</p>
                                        </DropdownMenuLabel>
                                        <DropdownMenuSeparator className="bg-[color:var(--border)]" />
                                        {!isAdmin && (
                                            <DropdownMenuItem
                                                onClick={() => router.visit('/profile')}
                                                className="min-h-[38px] text-[0.8125rem] cursor-pointer rounded-[8px]"
                                            >
                                                <UserCheck className="w-3.5 h-3.5 mr-2" />
                                                Profile
                                            </DropdownMenuItem>
                                        )}
                                        <DropdownMenuItem
                                            onClick={() => router.visit('/profile/settings')}
                                            className="min-h-[38px] text-[0.8125rem] cursor-pointer rounded-[8px]"
                                        >
                                            <Settings className="w-3.5 h-3.5 mr-2" />
                                            Settings
                                        </DropdownMenuItem>
                                        <div className="px-2.5 py-2 flex items-center justify-between gap-2 text-[0.8125rem] text-[color:var(--text)]">
                                            <span className="font-medium">Appearance</span>
                                            <ThemeToggle variant="segmented" />
                                        </div>
                                        <DropdownMenuSeparator className="bg-[color:var(--border)]" />
                                        <DropdownMenuItem
                                            onClick={handleLogout}
                                            className="min-h-[38px] text-[0.8125rem] font-medium text-[color:var(--status-danger-text)] cursor-pointer rounded-[8px]"
                                        >
                                            <LogOut className="w-3.5 h-3.5 mr-2" />
                                            Sign out
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            )}
                        </div>
                    </div>
                </header>

                {/* ── Clean Inline Breadcrumbs Bar on Deep Pages ── */}
                {breadcrumbs && breadcrumbs.length > 0 && (
                    <nav
                        aria-label="Breadcrumb"
                        className="w-full max-w-[104rem] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 pt-1 pb-1"
                    >
                        <ol className="flex items-center gap-1.5 flex-wrap text-[0.8125rem] text-[color:var(--muted)] min-w-0">
                            <li>
                                <Link
                                    href={isAdmin ? '/admin/dashboard' : '/dashboard'}
                                    className="hover:text-[color:var(--text)] rounded-[4px] transition-colors"
                                >
                                    Home
                                </Link>
                            </li>
                            {breadcrumbs.map((crumb, idx) => {
                                const isLast = idx === breadcrumbs.length - 1;
                                const truncatedLabel =
                                    crumb.label.length > 36
                                        ? `${crumb.label.slice(0, 36).trimEnd()}...`
                                        : crumb.label;
                                return (
                                    <li key={`${crumb.label}-${idx}`} className="flex items-center gap-1.5 min-w-0">
                                        <span aria-hidden="true" className="text-[color:var(--border-strong)]">/</span>
                                        {crumb.href ? (
                                            <Link
                                                href={crumb.href}
                                                title={crumb.label}
                                                aria-current={isLast ? 'page' : undefined}
                                                className="hover:text-[color:var(--text)] rounded-[4px] transition-colors whitespace-nowrap"
                                            >
                                                {truncatedLabel}
                                            </Link>
                                        ) : (
                                            <span
                                                title={crumb.label}
                                                aria-current={isLast ? 'page' : undefined}
                                                className="text-[color:var(--text)] font-medium whitespace-nowrap"
                                            >
                                                {truncatedLabel}
                                            </span>
                                        )}
                                    </li>
                                );
                            })}
                        </ol>
                    </nav>
                )}

                {/* ── Optional Page Heading Banner ── */}
                {!hidePageHeadingBanner && (title || headerAction) && (
                    <div className="px-4 sm:px-6 pt-5 pb-4 bg-[color:var(--card)] border-b border-[color:var(--border)] flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                        <div className="min-w-0">
                            {title && (
                                <h1 className="text-[1.625rem] font-bold tracking-tight text-[color:var(--text)] leading-snug">
                                    {title}
                                </h1>
                            )}
                            {subtitle && (
                                <p className="text-sm text-[color:var(--muted)] mt-1 leading-relaxed">
                                    {subtitle}
                                </p>
                            )}
                        </div>
                        {headerAction && <div className="shrink-0">{headerAction}</div>}
                    </div>
                )}

                {/* ── Main Content Container Wrapped in ErrorBoundary ── */}
                <main
                    id="main-content"
                    tabIndex={-1}
                    className={`flex-1 w-full max-w-[104rem] mx-auto ${
                        pageKey === 'inbox'
                            ? 'px-4 sm:px-6 lg:px-8 xl:px-10 pt-2 pb-20 md:pb-6'
                            : 'px-4 sm:px-6 lg:px-8 xl:px-10 pt-3 pb-24 md:pb-10'
                    }`}
                >
                    {/* Global Flash Alerts with Spring Motion */}
                    <AnimatePresence>
                        {(flash?.success || flash?.status) && dismissedFlash !== (flash.success || flash.status) && (
                            <motion.div
                                key="flash-success"
                                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                                transition={{ type: 'spring', damping: 25, stiffness: 350 }}
                                className={isWorkspaceFocus ? 'max-w-7xl mx-auto px-2 sm:px-0 mb-8' : 'mb-8'}
                            >
                                <Alert
                                    variant="success"
                                    onClose={() => setDismissedFlash(flash.success || flash.status || null)}
                                >
                                    {flash.success || flash.status}
                                </Alert>
                            </motion.div>
                        )}
                        {flash?.error && dismissedFlash !== flash.error && (
                            <motion.div
                                key="flash-error"
                                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                                transition={{ type: 'spring', damping: 25, stiffness: 350 }}
                                className={isWorkspaceFocus ? 'max-w-7xl mx-auto px-2 sm:px-0 mb-8' : 'mb-8'}
                            >
                                <Alert
                                    variant="danger"
                                    onClose={() => setDismissedFlash(flash.error || null)}
                                >
                                    {flash.error}
                                </Alert>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Instant Non-Blocking Page Container */}
                    <div key={transitionKey}>
                        <ErrorBoundary>
                            {children}
                        </ErrorBoundary>
                    </div>
                </main>
            </div>

            {/* ══ Mobile Floating White Pill Dock (< 768px) ══════════════ */}
            <nav
                ref={mobileNavIndicator.containerRef}
                aria-label="Mobile Navigation"
                className="md:hidden fixed bottom-2.5 inset-x-3 z-30 h-16 bg-[color:var(--surface)] border border-[color:var(--border)] shadow-[var(--shadow-popover)] rounded-full flex items-stretch justify-around px-1.5 py-1.5"
            >
                <SlidingIndicator
                    rect={mobileNavIndicator.rect}
                    fromRect={mobileNavIndicator.fromRect}
                    className="rounded-full bg-[#0F171E] dark:bg-[#F3F4F6]"
                />
                {mobileNavItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = isNavItemActive(item, currentPath);
                    const inboxUnreadCount = unreadMessagesCount || 0;
                    const badge =
                        item.countKey === 'tasks'
                            ? tasksCount
                            : item.countKey === 'inbox'
                                ? inboxUnreadCount
                                : item.countKey === 'projects'
                                    ? activeProjectsCount
                                    : 0;

                    return (
                        <Link
                            key={`mobile-${item.name}`}
                            href={item.href}
                            prefetch
                            aria-current={isActive ? 'page' : undefined}
                            data-pill-active={isActive ? 'true' : undefined}
                            className={`relative z-10 flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-full transition-colors ${isActive
                                ? 'text-white dark:text-[#0F171E] font-semibold'
                                : 'text-[color:var(--muted)] hover:text-[color:var(--text)] font-medium'
                                }`}
                        >
                            <div className="relative">
                                <Icon className={`w-5 h-5 stroke-[2px] ${isActive ? 'text-[color:var(--accent)]' : ''}`} />
                                {badge > 0 && (
                                    <span className="absolute -top-1 -right-2 px-1 min-w-[16px] h-4 flex items-center justify-center rounded-full bg-[color:var(--accent)] text-white text-[0.5625rem] font-mono font-bold">
                                        {badge > 99 ? '99+' : badge}
                                    </span>
                                )}
                            </div>
                            <span className="text-[0.6875rem] leading-none truncate max-w-[68px]">{item.name}</span>
                        </Link>
                    );
                })}
            </nav>

            {/* ══ Floating Bottom-Right Inbox Bubble (Hover for Chats, Click for Inbox) ══ */}
            {user && !isAdmin && (
                <FloatingInboxBubble
                    unreadCount={unreadMessagesCount || 0}
                    currentPath={currentPath}
                    userId={(user as any).id ?? user.email}
                />
            )}

            {/* ══ Global App Modals & Centered Pop-ups ════════════════════════ */}
            <CommandPalette
                isOpen={isCommandPaletteOpen}
                onClose={() => setIsCommandPaletteOpen(false)}
                onOpenNewTask={() => setIsNewTaskOpen(true)}
                onOpenCreateProject={() => setIsCreateProjectOpen(true)}
                events={sidebarDashboardData.projects}
            />

            <QuickNewTaskModal
                isOpen={isNewTaskOpen}
                onClose={() => setIsNewTaskOpen(false)}
                onOpenCreateProject={() => setIsCreateProjectOpen(true)}
            />

            <CreateProjectModal
                isOpen={isCreateProjectOpen}
                onClose={() => {
                    setIsCreateProjectOpen(false);
                    setCreateProjectInitialValues(undefined);
                }}
                availableUsers={(pageProps as any).available_users}
                initialValues={createProjectInitialValues}
            />

            <CreateCommitteeModal
                isOpen={isCreateCommitteeOpen}
                onClose={() => setIsCreateCommitteeOpen(false)}
                projectId={currentProject?.id}
                projects={projects?.map((p: any) => ({ id: String(p.id), title: p.title || p.name }))}
            />

            <JoinProjectModal
                isOpen={isJoinProjectOpen}
                onClose={() => setIsJoinProjectOpen(false)}
            />

            <TaskPopupModal
                task={taskPopupItem}
                isOpen={taskPopupItem !== null}
                onClose={() => setTaskPopupItem(null)}
                onOpenEventPopup={(projectId) => {
                    setTaskPopupItem(null);
                    router.visit(`/projects/${projectId}`);
                }}
                onMutated={handlePopupMutated}
            />
        </div>
    );
};

export function openCreateProjectModal(initialValues?: {
    title?: string;
    description?: string;
    start_date?: string;
    end_date?: string;
}) {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('itask:open-create-project', { detail: initialValues }));
    }
}

export function openCreateCommitteeModal() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('itask:open-create-committee'));
    }
}

export function openCreateTaskModal() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('itask:open-create-task'));
    }
}

export function openCommandPalette() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('itask:open-command-palette'));
    }
}

export function openJoinProjectModal() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('itask:open-join-project'));
    }
}

export function openEventPopup(projectId: string | number) {
    router.visit(`/projects/${projectId}`);
}

export function openTaskPopup(task: TaskPopupInput) {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(
            new CustomEvent('itask:open-task-popup', { detail: { task } })
        );
    }
}

export default AppLayout;

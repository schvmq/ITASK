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
    Plus,
    ChevronDown,
    Users,
    ShieldCheck,
    Settings,
    UserCheck,
    Sparkles,
    KeyRound,
    Crown,
    Shield,
    Loader2,
    FileText,
} from 'lucide-react';

import { Alert } from '@/Components/Alert';
import { ThemeToggle } from '@/Components/ThemeToggle';
import { CommandPalette } from '@/Components/CommandPalette';
import { QuickNewTaskModal } from '@/Components/QuickNewTaskModal';
import { CreateProjectModal } from '@/Components/CreateProjectModal';
import { CreateCommitteeModal } from '@/Components/CreateCommitteeModal';
import { JoinProjectModal } from '@/Components/JoinProjectModal';
import { EventPopupModal } from '@/Components/Popups/EventPopupModal';
import { TaskPopupModal, TaskPopupInput } from '@/Components/Popups/TaskPopupModal';
import { ErrorBoundary } from '@/Components/ErrorBoundary';
import { clearEventPopupCache } from '@/lib/popupCache';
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
            currentPathname.startsWith('/chat') ||
            currentPathname.startsWith('/notifications')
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

    // Dark ink sidebar active & hover tokens (--ink-hover / --ink-active)
    const activeClass =
        'bg-[color:var(--ink-active)] text-white font-semibold';
    const inactiveClass =
        'text-slate-300 hover:text-white hover:bg-[color:var(--ink-hover)] font-medium';

    const baseClass = isCollapsed
        ? 'group relative flex items-center justify-center w-11 h-11 mx-auto rounded-[8px] transition-colors duration-150 cursor-pointer'
        : 'group relative flex items-center gap-3 px-3 py-2 min-h-[44px] rounded-[8px] text-[14px] transition-colors duration-150 w-full cursor-pointer';

    const linkContent = (
        <Link
            href={item.href}
            prefetch
            onClick={onClick}
            className={`${baseClass} ${isActive ? activeClass : inactiveClass} focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-2`}
            aria-label={item.name}
            aria-current={isActive ? 'page' : undefined}
        >
            <div className="relative shrink-0 flex items-center justify-center">
                <Icon
                    className={`w-[18px] h-[18px] shrink-0 stroke-[2px] transition-colors ${isActive
                        ? 'text-[color:var(--accent)]'
                        : 'text-slate-400 group-hover:text-white'
                        }`}
                />
                {isHighlighted && !isActive && (
                    <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[color:var(--accent)] ring-2 ring-[color:var(--ink)]" />
                )}
            </div>

            {!isCollapsed && (
                <div className="flex-1 min-w-0 flex items-center justify-between gap-1.5">
                    <span className="truncate">{item.name}</span>
                </div>
            )}

            {!isCollapsed && badgeCount !== undefined && badgeCount > 0 && (
                <span
                    className={`px-2 py-0.5 text-[11px] font-mono font-semibold rounded-full tabular-nums shrink-0 ${isUrgent
                        ? 'bg-[color:var(--accent)] text-white'
                        : 'bg-white/10 text-slate-200 border border-white/10'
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
                <TooltipContent side="right" className="text-[12px] font-medium bg-[color:var(--ink)] text-white border border-white/15">
                    <p className="font-semibold">{item.name}</p>
                    {item.description && (
                        <p className="text-[11px] text-slate-300 font-normal">{item.description}</p>
                    )}
                    {badgeCount !== undefined && badgeCount > 0 && (
                        <p className="text-[10px] text-amber-300 font-semibold mt-0.5">{badgeCount} unread/open</p>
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

const SIDEBAR_DOT_COLORS = [
    'bg-[#3B82F6]',
    'bg-[#10B981]',
    'bg-[#EC4899]',
    'bg-[#F59E0B]',
    'bg-[#8B5CF6]',
];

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
    chairedEvents?: SidebarEventSummary[];
    committeeChairedEvents?: SidebarEventSummary[];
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
    chairedEvents = [],
    committeeChairedEvents = [],
    onOpenEventPopup,
    onToggleCollapse,
    onNavClick,
}: SidebarContentProps) {
    const [showAllChairing, setShowAllChairing] = useState(false);

    const navItems = getNavigationForRole(userRole, isAdmin);
    const visibleChairing = showAllChairing ? chairedEvents : chairedEvents.slice(0, 3);
    const hiddenChairingCount = Math.max(0, chairedEvents.length - 3);
    const combinedInboxUnread = (unreadMessagesCount || 0) + (unreadNotificationsCount || 0);

    return (
        <div className="flex flex-col h-full bg-[color:var(--ink)] text-slate-100 select-none">
            {/* ── Brand Header ── */}
            <div
                className={`h-16 flex items-center shrink-0 ${isCollapsed ? 'px-2 justify-center' : 'px-4 justify-between'}`}
            >
                {!isCollapsed ? (
                    <>
                        <Link
                            href={isAdmin ? '/admin/dashboard' : '/dashboard'}
                            onClick={onNavClick}
                            className="flex items-center gap-2.5 min-h-[44px] min-w-0 focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-2 rounded-[6px]"
                        >
                            <div className="w-8 h-8 rounded-[8px] bg-[color:var(--accent)] flex items-center justify-center shrink-0 text-white">
                                <CheckSquare className="w-4 h-4 stroke-[2.2]" />
                            </div>
                            <div className="min-w-0">
                                <span className="font-heading font-bold text-[15px] tracking-tight text-white block leading-none">
                                    ITASK
                                </span>
                                <span className="text-[11px] text-slate-400 block mt-0.5 leading-none truncate">
                                    CCIS · Caraga State Univ.
                                </span>
                            </div>
                        </Link>
                        {onToggleCollapse && (
                            <button
                                type="button"
                                onClick={onToggleCollapse}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[6px] text-slate-500 hover:text-white hover:bg-[color:var(--ink-hover)] transition-colors cursor-pointer"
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
                                    className="w-11 h-11 rounded-[8px] bg-[color:var(--ink-hover)] flex items-center justify-center text-white hover:bg-[color:var(--ink-active)] transition-colors cursor-pointer"
                                    title="Expand sidebar"
                                    aria-label="Expand sidebar"
                                >
                                    <ChevronRight className="w-4 h-4 stroke-[2px]" />
                                </button>
                            </TooltipTrigger>
                            <TooltipContent side="right" className="text-[12px] font-medium bg-[color:var(--ink)] text-white border border-white/15">
                                Expand sidebar
                            </TooltipContent>
                        </Tooltip>
                    ) : (
                        <div className="w-8 h-8 rounded-[8px] bg-[color:var(--accent)] flex items-center justify-center shrink-0 text-white">
                            <CheckSquare className="w-4 h-4 stroke-[2px]" />
                        </div>
                    )
                )}
            </div>

            {/* ── Navigation List ── */}
            <div className={`flex-1 overflow-y-auto ${isCollapsed ? 'px-2 py-2 space-y-2' : 'px-3 py-2 space-y-5'}`}>
                {/* Main 5 Links */}
                <nav className="space-y-0.5" aria-label="Main Navigation">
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
                            badgeCount = combinedInboxUnread > 0 ? combinedInboxUnread : undefined;
                            isUrgent = combinedInboxUnread > 0;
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

                {/* ── Secondary Lists: CHAIRING & COMMITTEE CHAIR ── */}
                {!isCollapsed && !isAdmin && (
                    <div className="space-y-4 pt-3 border-t border-white/10">
                        {/* Chairing (first 3 + inline toggle) */}
                        <div className="space-y-1">
                            <p className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-slate-400">
                                Chairing
                            </p>

                            {chairedEvents.length === 0 ? (
                                <p className="px-2.5 py-1 text-[12px] text-slate-500">
                                    No chaired events
                                </p>
                            ) : (
                                <div className="space-y-0.5">
                                    {visibleChairing.map((ev, idx) => (
                                        <button
                                            key={`chair-${ev.id}`}
                                            type="button"
                                            onClick={() => {
                                                onNavClick?.();
                                                onOpenEventPopup?.(ev.id);
                                            }}
                                            className="w-full flex items-center justify-between gap-2 px-2.5 min-h-[36px] rounded-[6px] text-[12.5px] text-slate-200 hover:text-white hover:bg-[color:var(--ink-hover)] transition-colors text-left cursor-pointer"
                                        >
                                            <span className="flex items-center gap-2 min-w-0">
                                                <span
                                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${SIDEBAR_DOT_COLORS[idx % SIDEBAR_DOT_COLORS.length]}`}
                                                />
                                                <span className="truncate">{ev.title}</span>
                                            </span>
                                            {ev.endDate && (
                                                <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                                                    {ev.endDate}
                                                </span>
                                            )}
                                        </button>
                                    ))}
                                    {hiddenChairingCount > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setShowAllChairing((prev) => !prev)}
                                            className="w-full flex items-center px-2.5 min-h-[32px] rounded-[6px] text-[11.5px] font-medium text-slate-400 hover:text-white transition-colors text-left cursor-pointer"
                                        >
                                            {showAllChairing ? 'Show fewer' : `${hiddenChairingCount} more`}
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Committee chair */}
                        {committeeChairedEvents.length > 0 && (
                            <div className="space-y-1">
                                <p className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-slate-400">
                                    Committee Chair
                                </p>

                                <div className="space-y-0.5">
                                    {committeeChairedEvents.slice(0, 4).map((ev, idx) => (
                                        <button
                                            key={`comm-${ev.id}`}
                                            type="button"
                                            onClick={() => {
                                                onNavClick?.();
                                                onOpenEventPopup?.(ev.id);
                                            }}
                                            className="w-full flex items-center justify-between gap-2 px-2.5 min-h-[36px] rounded-[6px] text-[12.5px] text-slate-200 hover:text-white hover:bg-[color:var(--ink-hover)] transition-colors text-left cursor-pointer"
                                        >
                                            <span className="flex items-center gap-2 min-w-0">
                                                <span
                                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${SIDEBAR_DOT_COLORS[(idx + 1) % SIDEBAR_DOT_COLORS.length]}`}
                                                />
                                                <span className="truncate">{ev.title}</span>
                                            </span>
                                            {ev.endDate && (
                                                <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                                                    {ev.endDate}
                                                </span>
                                            )}
                                        </button>
                                    ))}
                                </div>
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
    const userRole: ProjectRole = (primaryRole as ProjectRole) || 'Member';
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
    const [isSlowNavigation, setIsSlowNavigation] = useState(false);

    // Delayed throbber (> 200ms) for heavy server navigations so instant tabs never flash spinners
    useEffect(() => {
        let showTimer: number | null = null;
        const removeStart = router.on('start', () => {
            if (showTimer !== null) window.clearTimeout(showTimer);
            showTimer = window.setTimeout(() => {
                setIsSlowNavigation(true);
            }, 200);
        });
        const stopLoading = () => {
            if (showTimer !== null) {
                window.clearTimeout(showTimer);
                showTimer = null;
            }
            setIsSlowNavigation(false);
        };
        const removeFinish = router.on('finish', stopLoading);
        const removeError = router.on('error', stopLoading);

        return () => {
            if (showTimer !== null) window.clearTimeout(showTimer);
            removeStart();
            removeFinish();
            removeError();
        };
    }, []);

    useEffect(() => {
        clearEventPopupCache();
        setEventPopupProjectId(null);
        setTaskPopupItem(null);
    }, [currentUserId]);

    // Modals & Pop-ups
    const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
    const [isNewTaskOpen, setIsNewTaskOpen] = useState(false);
    const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
    const [isCreateCommitteeOpen, setIsCreateCommitteeOpen] = useState(false);
    const [isJoinProjectOpen, setIsJoinProjectOpen] = useState(false);
    const [eventPopupProjectId, setEventPopupProjectId] = useState<string | null>(null);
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

    const { chairedEvents, committeeChairedEvents } = React.useMemo(() => {
        const sourceProjects =
            sidebarDashboardData.projects.length > 0
                ? sidebarDashboardData.projects
                : Array.isArray(projects)
                    ? projects
                    : [];

        const chairing: SidebarEventSummary[] = [];
        const committeeChairing: SidebarEventSummary[] = [];
        const seenChair = new Set<string>();
        const seenCommittee = new Set<string>();

        sourceProjects.forEach((p: any) => {
            if (!p?.id) return;
            const id = String(p.id);
            const title = String(p.title || p.name || 'Untitled Event');
            const rawRole = String(p.role || p.user_role || '');
            const endDate = formatSidebarShortDate(p.end_date || p.deadline);
            const norm = formatRole(rawRole).toLowerCase();

            if (norm === 'chairperson' || norm === 'co-chair') {
                if (!seenChair.has(id)) {
                    seenChair.add(id);
                    chairing.push({ id, title, role: rawRole, endDate });
                }
            } else if (norm === 'committee chair') {
                if (!seenCommittee.has(id)) {
                    seenCommittee.add(id);
                    committeeChairing.push({ id, title, role: rawRole, endDate });
                }
            }
        });

        sidebarDashboardData.committees.forEach((c: any) => {
            if (!c?.project_id) return;
            const pid = String(c.project_id);
            if (!seenCommittee.has(pid) && !seenChair.has(pid)) {
                seenCommittee.add(pid);
                committeeChairing.push({
                    id: pid,
                    title: String(c.project_title || c.name || 'Committee Event'),
                    role: 'Committee Chair',
                });
            }
        });

        return { chairedEvents: chairing, committeeChairedEvents: committeeChairing };
    }, [sidebarDashboardData, projects]);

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
                setEventPopupProjectId(String(customEvent.detail.projectId));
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
    const currentPath = typeof window !== 'undefined'
        ? window.location.pathname + window.location.search
        : url || '/dashboard';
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

    const mobileNavItems = getNavigationForRole(userRole, isAdmin);

    return (
        <div className="min-h-screen flex bg-[color:var(--canvas)] text-[color:var(--text)] antialiased">
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:min-h-[44px] focus:inline-flex focus:items-center focus:rounded-[8px] focus:bg-[color:var(--accent)] focus:text-white focus:font-semibold focus:text-sm"
            >
                Skip to main content
            </a>

            {/* ══ Desktop / Tablet Dark Ink Sidebar (Auto-compressed inside workspaces, hidden on < 768px) ════════ */}
            <aside
                aria-label="Primary sidebar"
                className={`hidden md:flex md:flex-col shrink-0 fixed inset-y-0 left-0 z-30 transition-all duration-200 ease-in-out border-r border-white/10 bg-[color:var(--ink)] ${effectiveCollapsed ? 'w-[72px]' : 'w-60'
                    }`}
            >
                <SidebarContent
                    currentPage={currentPath}
                    projectsCount={activeProjectsCount}
                    tasksCount={tasksCount}
                    tasksNeedingAction={tasksNeedingAction}
                    unreadMessagesCount={unreadMessagesCount}
                    unreadNotificationsCount={unreadNotificationsCount}
                    pendingReviewsCount={pendingReviewsCount}
                    userRole={userRole}
                    isAdmin={isAdmin}
                    isCollapsed={effectiveCollapsed}
                    chairedEvents={chairedEvents}
                    committeeChairedEvents={committeeChairedEvents}
                    onOpenEventPopup={(projectId) => setEventPopupProjectId(projectId)}
                    onToggleCollapse={toggleCollapse}
                />
            </aside>

            {/* ══ Main Shell Area (Offset for sidebar on >= 768px) ═════════ */}
            <div
                className={`flex flex-col min-w-0 w-full transition-all duration-200 ease-in-out ${
                    effectiveCollapsed ? 'md:pl-[72px]' : 'md:pl-60'
                }`}
            >
                {/* ── Sticky Top Bar ── */}
                {!isWorkspaceFocus && (
                    <header className="h-14 px-3 sm:px-6 border-b border-[color:var(--border)] flex items-center justify-between gap-2 bg-[color:var(--card)] shrink-0 sticky top-0 z-30">
                    {/* Left: Mobile Brand Mark + Jump to event, task, or member (Ctrl K) */}
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                        <Link
                            href={isAdmin ? '/admin/dashboard' : '/dashboard'}
                            prefetch
                            className="md:hidden flex items-center justify-center w-9 h-9 rounded-[8px] bg-[color:var(--accent)] text-white shrink-0"
                            aria-label="ITASK Home"
                        >
                            <CheckSquare className="w-4 h-4 stroke-[2px]" />
                        </Link>

                        <button
                            type="button"
                            onClick={() => setIsCommandPaletteOpen(true)}
                            className="inline-flex items-center justify-center sm:justify-between gap-2 px-2.5 sm:px-3 py-1.5 min-h-[40px] w-[44px] sm:w-[290px] max-w-full rounded-[8px] border border-[color:var(--border)] bg-[color:var(--surface)] hover:border-[color:var(--border-strong)] text-[13px] text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-2 overflow-hidden"
                            aria-label="Jump to event, task, or member (Ctrl+K)"
                        >
                            <span className="inline-flex items-center gap-2 min-w-0">
                                <Search className="w-3.5 h-3.5 shrink-0 text-[color:var(--muted)]" />
                                <span className="hidden sm:inline truncate">Jump to event, task, or member</span>
                            </span>
                            <kbd
                                aria-hidden="true"
                                className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-medium bg-[color:var(--soft-surface)] border border-[color:var(--border)] rounded text-[color:var(--muted)] shrink-0"
                            >
                                Ctrl K
                            </kbd>
                        </button>
                    </div>

                    {/* Right: Throbber (when slow) + Join event + Create Event + Top-Right Account Profile */}
                    <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
                        {isSlowNavigation && (
                            <span
                                role="status"
                                aria-live="polite"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[11.5px] font-medium text-[color:var(--muted)]"
                            >
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[color:var(--accent)] shrink-0" />
                                <span className="hidden lg:inline">Loading...</span>
                            </span>
                        )}

                        {!isAdmin && (
                            <>
                                <Link
                                    href="/projects/smart-import"
                                    prefetch
                                    data-testid="topbar-smart-so-import"
                                    className="hidden md:inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--surface)] hover:border-[color:var(--border-strong)] hover:bg-[color:var(--soft-surface)] text-[12.5px] font-semibold text-[color:var(--text)] transition-colors whitespace-nowrap"
                                >
                                    <FileText className="w-3.5 h-3.5 text-[color:var(--accent)] shrink-0" />
                                    <span>Import S.O.</span>
                                </Link>

                                <button
                                    type="button"
                                    onClick={() => setIsJoinProjectOpen(true)}
                                    className="hidden sm:inline-flex items-center px-2.5 min-h-[40px] rounded-[8px] bg-transparent hover:bg-[color:var(--soft-surface)] text-[13px] font-medium text-[color:var(--text)] transition-colors cursor-pointer whitespace-nowrap"
                                >
                                    Join event
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setIsCreateProjectOpen(true)}
                                    className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 min-h-[40px] rounded-[8px] bg-[color:var(--accent)] hover:bg-[color:var(--accent-hover)] text-white text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                                >
                                    <Plus className="w-4 h-4 stroke-[2.2]" />
                                    <span>Create Event</span>
                                </button>
                            </>
                        )}

                        {user && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button
                                        type="button"
                                        data-testid="topbar-account-menu"
                                        aria-label={`Account menu for ${user.name}`}
                                        className="inline-flex items-center gap-2 pl-1.5 pr-1.5 sm:pr-2.5 py-1 min-h-[44px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--surface)] hover:bg-[color:var(--soft-surface)] transition-colors text-left cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-2"
                                    >
                                        {user.avatar_url && !avatarLoadError ? (
                                            <img
                                                src={user.avatar_url}
                                                alt={user.name}
                                                onError={() => setAvatarLoadError(true)}
                                                className="w-7 h-7 rounded-full object-cover shrink-0 border border-[color:var(--border)]"
                                            />
                                        ) : (
                                            <div className="w-7 h-7 rounded-full bg-[color:var(--accent)] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                                                {getInitials(user.name) || 'U'}
                                            </div>
                                        )}
                                        <span className="hidden lg:inline text-[12.5px] font-semibold text-[color:var(--text)] max-w-[130px] truncate">
                                            {user.name}
                                        </span>
                                        <ChevronDown className="hidden sm:inline w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent
                                    side="bottom"
                                    align="end"
                                    sideOffset={8}
                                    className="w-60 p-1.5 bg-[color:var(--card)] border border-[color:var(--border)] rounded-[10px] text-[color:var(--text)] focus:outline-none"
                                >
                                    <DropdownMenuLabel className="font-normal px-2.5 py-1.5">
                                        <p className="text-[13px] font-semibold truncate">{user.name}</p>
                                        <p className="text-[11px] text-[color:var(--muted)] truncate">{user.email}</p>
                                    </DropdownMenuLabel>
                                    <DropdownMenuSeparator className="bg-[color:var(--border)]" />
                                    {!isAdmin && (
                                        <DropdownMenuItem
                                            onClick={() => router.visit('/profile')}
                                            className="min-h-[38px] text-[13px] cursor-pointer rounded-[6px]"
                                        >
                                            <UserCheck className="w-3.5 h-3.5 mr-2" />
                                            Profile &amp; 18-Skill Profile
                                        </DropdownMenuItem>
                                    )}
                                    <DropdownMenuItem
                                        onClick={() => router.visit('/profile/settings')}
                                        className="min-h-[38px] text-[13px] cursor-pointer rounded-[6px]"
                                    >
                                        <Settings className="w-3.5 h-3.5 mr-2" />
                                        Settings
                                    </DropdownMenuItem>
                                    <div className="px-2.5 py-1.5 flex items-center justify-between text-[12px] text-[color:var(--muted)]">
                                        <span>Appearance</span>
                                        <ThemeToggle />
                                    </div>
                                    <DropdownMenuSeparator className="bg-[color:var(--border)]" />
                                    <DropdownMenuItem
                                        onClick={handleLogout}
                                        className="min-h-[38px] text-[13px] font-medium text-[color:var(--status-danger-text)] cursor-pointer rounded-[6px]"
                                    >
                                        <LogOut className="w-3.5 h-3.5 mr-2" />
                                        Sign out
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </div>
                    </header>
                )}

                {/* ── Optional Breadcrumbs Bar on Deep Pages (Section 4 requirement) ── */}
                {breadcrumbs && breadcrumbs.length > 0 && (
                    <nav
                        aria-label="Breadcrumb"
                        className="px-4 sm:px-6 py-2.5 bg-[color:var(--soft-surface)] border-b border-[color:var(--border)]"
                    >
                        <ol className="flex items-center gap-1.5 flex-wrap text-[13px] text-[color:var(--text)]/75">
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
                                    crumb.label.length > 30
                                        ? `${crumb.label.slice(0, 30).trimEnd()}...`
                                        : crumb.label;
                                return (
                                    <li key={`${crumb.label}-${idx}`} className="flex items-center gap-1.5 min-w-0">
                                        <span aria-hidden="true" className="text-[color:var(--text)]/55">/</span>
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
                                <h1 className="text-[26px] font-bold tracking-tight text-[color:var(--text)] leading-snug">
                                    {title}
                                </h1>
                            )}
                            {subtitle && (
                                <p className="text-[14px] text-[color:var(--muted)] mt-1 leading-relaxed">
                                    {subtitle}
                                </p>
                            )}
                        </div>
                        {headerAction && <div className="shrink-0">{headerAction}</div>}
                    </div>
                )}

                {/* ── Main Content Container Wrapped in ErrorBoundary ── */}
                <main id="main-content" tabIndex={-1} className={`flex-1 p-4 sm:p-6 pb-24 md:pb-6 w-full ${isWorkspaceFocus ? '' : 'max-w-7xl mx-auto'}`}>
                    {/* Global Flash Alerts with Spring Motion */}
                    <AnimatePresence>
                        {(flash?.success || flash?.status) && dismissedFlash !== (flash.success || flash.status) && (
                            <motion.div
                                key="flash-success"
                                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                                transition={{ type: 'spring', damping: 25, stiffness: 350 }}
                                className="mb-4"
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
                                className="mb-4"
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

            {/* ══ Mobile Fixed 64px Bottom Navigation (< 768px) ══════════════ */}
            <nav
                aria-label="Mobile Navigation"
                className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-[color:var(--ink)] border-t border-white/10 flex items-stretch justify-around px-1"
            >
                {mobileNavItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = isNavItemActive(item, currentPath);
                    const combinedInboxUnread = (unreadMessagesCount || 0) + (unreadNotificationsCount || 0);
                    const badge =
                        item.countKey === 'tasks'
                            ? tasksCount
                            : item.countKey === 'inbox'
                                ? combinedInboxUnread
                                : item.countKey === 'projects'
                                    ? activeProjectsCount
                                    : 0;

                    return (
                        <Link
                            key={`mobile-${item.name}`}
                            href={item.href}
                            prefetch
                            aria-current={isActive ? 'page' : undefined}
                            className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] rounded-[8px] transition-colors ${isActive
                                ? 'text-white font-semibold'
                                : 'text-slate-400 hover:text-slate-200 font-medium'
                                }`}
                        >
                            <div className="relative">
                                <Icon className={`w-5 h-5 stroke-[2px] ${isActive ? 'text-[color:var(--accent)]' : ''}`} />
                                {badge > 0 && (
                                    <span className="absolute -top-1 -right-2 px-1 min-w-[16px] h-4 flex items-center justify-center rounded-full bg-[color:var(--accent)] text-white text-[9px] font-mono font-bold">
                                        {badge > 99 ? '99+' : badge}
                                    </span>
                                )}
                            </div>
                            <span className="text-[11px] leading-none truncate max-w-[68px]">{item.name}</span>
                        </Link>
                    );
                })}
            </nav>

            {/* ══ Global App Modals & Centered Pop-ups ════════════════════════ */}
            <CommandPalette
                isOpen={isCommandPaletteOpen}
                onClose={() => setIsCommandPaletteOpen(false)}
                onOpenNewTask={() => setIsNewTaskOpen(true)}
                onOpenCreateProject={() => setIsCreateProjectOpen(true)}
                events={sidebarDashboardData.projects}
                onOpenEventPopup={(projectId) => setEventPopupProjectId(String(projectId))}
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

            <EventPopupModal
                projectId={eventPopupProjectId}
                isOpen={eventPopupProjectId !== null}
                onClose={() => setEventPopupProjectId(null)}
                onOpenTaskPopup={(task) => {
                    setEventPopupProjectId(null);
                    setTaskPopupItem(task);
                }}
                onMutated={handlePopupMutated}
            />

            <TaskPopupModal
                task={taskPopupItem}
                isOpen={taskPopupItem !== null}
                onClose={() => setTaskPopupItem(null)}
                onOpenEventPopup={(projectId) => {
                    setTaskPopupItem(null);
                    setEventPopupProjectId(String(projectId));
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
    if (typeof window !== 'undefined') {
        window.dispatchEvent(
            new CustomEvent('itask:open-event-popup', { detail: { projectId } })
        );
    }
}

export function openTaskPopup(task: TaskPopupInput) {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(
            new CustomEvent('itask:open-task-popup', { detail: { task } })
        );
    }
}

export default AppLayout;

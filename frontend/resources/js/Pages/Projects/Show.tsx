import React, { useState, useRef, useMemo, useEffect } from 'react';
import { Head, Link, useForm, router, usePage } from '@inertiajs/react';
import { motion } from 'motion/react';
import { staggerContainer, cardVariant, rowVariant } from '@/animations';
import { AppLayout } from '@/Layouts/AppLayout';
import { type ProjectRole } from '@/Config/navigation';
import type { ProjectTimelineData } from '@/types';
import { GanttTimeline } from '@/Components/GanttTimeline';
import { Modal } from '@/Components/Modal';
import { FormField } from '@/Components/FormField';
import { Label } from '@/Components/Label';
import { InputError } from '@/Components/InputError';
import { Button } from '@/Components/Button';
import { Badge } from '@/Components/Badge';
import { Card } from '@/Components/Card';
import { EmptyState } from '@/Components/EmptyState';
import { Pagination } from '@/Components/Pagination';
import { FilterPopover } from '@/Components/FilterPopover';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/Components/ui/dropdown-menu';
import {
    FolderOpen,
    Calendar,
    Users,
    Clock,
    ArrowLeft,
    Edit3,
    MoreHorizontal,
    CheckSquare,
    FileText,
    ArrowRight,
    MessageSquare,
    AlertCircle,
    Archive,
    Download,
    Lock,
    Upload,
    CheckCircle2,
    Bell,
    Plus,
    Paperclip,
    ListTodo,
    UserCheck,
    ArrowRightLeft,
    KeyRound,
    Copy,
    Check,
    Trash2,
    X,
    Search,
    ChevronDown,
    ChevronRight,
} from 'lucide-react';
import { DeleteEventModal } from '@/Components/DeleteEventModal';
import { WorkspaceCalendarPanel, type WorkspaceCalendarEvent } from '@/Components/WorkspaceCalendarPanel';
import type { SkillCategoryOption } from '@/Components/Skills/SkillRequirementPicker';
import { getProgressBarGradient } from '@/lib/progress';
import {
    buildProgressFilterOptions,
    matchesMultiProgress,
    PROGRESS_SORT_OPTIONS,
    resolveEffectiveProgressSort,
    sortByProgressOrder,
    type ProgressSortOrder,
} from '@/lib/filters';

// ─── Types & Definitions ──────────────────────────────────────────────────────

export interface DocumentItem {
    id: string;
    original_name: string;
    file_size: number;
    mime_type: string;
    uploaded_at?: string;
    uploader_name?: string;
    download_url?: string;
}

export interface SharedCommitteeFileItem {
    id: string;
    original_name: string;
    file_size: number;
    file_size_formatted?: string;
    mime_type: string;
    remarks?: string | null;
    committee_name?: string;
    uploader_name?: string;
    shared_at?: string | null;
    download_url: string;
}

export interface CommitteeItem {
    id: string;
    name: string;
    description?: string | null;
    progress: number;
    generalStatus?: 'To Do' | 'In Progress' | 'Completed' | string;
    membersCount: number;
    activitiesCount: number;
    activities?: Array<{ id: string; title: string }>;
    myRole?: string | null;
    leadName: string | null;
    head?: {
        id: number;
        name: string;
        email: string;
    } | null;
    members?: Array<{
        id: number;
        name: string;
        email: string;
    }>;
    can?: {
        view?: boolean;
        update?: boolean;
        delete?: boolean;
        createActivity?: boolean;
    };
}

export interface PersonnelItem {
    id: number;
    name: string;
    email: string;
    role?: string;
    committee_id?: string | null;
    is_co_chair?: boolean;
}

export interface MemberOverviewTask {
    id: string;
    title: string;
    status: string;
    progress: number;
    priority: string;
    due_date: string | null;
    due_date_raw?: string | null;
    checklist_total: number;
    checklist_completed: number;
    committee_id: string;
    committee_name: string;
    activity_id: string;
    activity_title: string;
    url: string;
}

export interface MemberOverviewItem {
    id: number;
    name: string;
    email: string;
    avatar_url?: string | null;
    position_title?: string | null;
    department?: string | null;
    roles: string[];
    committees: string[];
    total_tasks: number;
    completed_tasks: number;
    progress: number;
    tasks: MemberOverviewTask[];
}

export interface ProjectActivityItem {
    id: string;
    title: string;
    description: string | null;
    status: string;
    progress?: number;
    due_date: string | null;
    due_date_raw?: string | null;
    start_date?: string | null;
    start_date_raw?: string | null;
    tasksCount: number;
    completedTasksCount: number;
    url?: string;
    committee: {
        id: string;
        name: string;
        chairperson?: {
            id: number;
            name: string;
            email?: string;
        } | null;
    };
    creator?: {
        id: number;
        name: string;
    } | null;
}

export interface ProjectTaskItem {
    id: string;
    title: string;
    description: string | null;
    status: string;
    priority?: string;
    due_date: string | null;
    due_date_raw?: string | null;
    requires_review: boolean;
    is_overdue?: boolean;
    is_assigned_to_me?: boolean;
    assignee: {
        id: number;
        name: string;
        email?: string;
    } | null;
    committee: {
        id: string;
        name: string;
        chairperson?: {
            id: number;
            name: string;
            email?: string;
        } | null;
    };
    activity: {
        id: string;
        title: string;
    };
    checklist_items?: Array<{
        id: string;
        content: string;
        is_completed: boolean;
        order: number;
    }>;
    checklist_total?: number;
    checklist_completed?: number;
    evidences?: Array<{
        id: string;
        original_name: string;
        file_size: number;
        file_size_formatted: string;
        mime_type: string;
        remarks: string | null;
        uploaded_at: string | null;
        uploader: { id: number; name: string } | null;
        download_url: string;
        can?: { delete: boolean };
    }>;
    can?: {
        update?: boolean;
        delete?: boolean;
        updateStatus?: boolean;
        manageChecklist?: boolean;
        uploadEvidence?: boolean;
        submitReview?: boolean;
        review?: boolean;
        resubmit?: boolean;
    };
}

export interface ProjectData {
    id: string | number;
    title: string;
    so_number?: string | null;
    description: string | null;
    status: string;
    join_code?: string | null;
    role?: ProjectRole | string | null;
    userRole?: ProjectRole | string | null;
    progress?: number;
    end_date?: string | null;
    start_date?: string | null;
    end_date_raw?: string | null;
    start_date_raw?: string | null;
    userCommittee?: {
        id: string;
        name: string;
    } | null;
    can?: {
        update?: boolean;
        archive?: boolean;
        delete?: boolean;
        uploadDocument?: boolean;
        createCommittee?: boolean;
        createTask?: boolean;
        createActivity?: boolean;
        designateCoChair?: boolean;
        viewMembers?: boolean;
        viewGantt?: boolean;
    };
    eventCoChairs?: Array<{
        id: number;
        name: string;
        email: string;
        designated_at?: string;
    }>;
    is_event_co_chair?: boolean;
    eligibleCoChairs?: Array<{
        id: number;
        name: string;
        email: string;
        role?: string;
    }>;
    committeesForDeliverable?: Array<{
        id: string;
        name: string;
    }>;
    creator?: {
        id: number;
        name: string;
        email: string;
    } | null;
    leader?: {
        id: number;
        name: string;
        email: string;
    } | null;
    committees?: CommitteeItem[];
    projectStaff?: PersonnelItem[];
    projectMembers?: PersonnelItem[];
    memberOverview?: MemberOverviewItem[];
    availablePersonnel?: PersonnelItem[];
    documents?: DocumentItem[];
    sharedFiles?: SharedCommitteeFileItem[];
    activities?: ProjectActivityItem[];
    tasks?: ProjectTaskItem[];
    timeline?: ProjectTimelineData | null;
    pendingTransfer?: {
        id: number;
        initiated_by: number;
        initiator_name?: string;
        recipient_id: number;
        recipient_name?: string;
        recipient_email?: string;
        reason?: string;
        created_at?: string;
        can_accept_or_decline: boolean;
        can_cancel: boolean;
    } | null;
    canTransferLeadership?: boolean;
    transferCandidates?: PersonnelItem[];
}

export interface ProjectShowProps {
    projectId?: string;
    project?: ProjectData | null;
    timeline?: ProjectTimelineData | null;
    calendarEvents?: WorkspaceCalendarEvent[];
    initialTab?: TabKey | string | null;
    skillCatalog?: SkillCategoryOption[];
}

type TabKey = 'overview' | 'committees' | 'members' | 'gantt' | 'calendar' | 'files' | 'chat';

function getInitials(name: string): string {
    if (!name) return '??';
    return name
        .split(' ')
        .filter(Boolean)
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
}

function formatFileSize(bytes: number): string {
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + ' MB';
    if (bytes >= 1024) return (bytes / 1024).toFixed(0) + ' KB';
    return bytes + ' B';
}

export default function ProjectShow({
    project: initialProject,
    timeline: propTimeline,
    calendarEvents = [],
    initialTab = 'overview',
}: ProjectShowProps) {
    const [activeTab, setActiveTab] = useState<TabKey>(() => {
        const initRole = (initialProject?.role || '').toLowerCase();
        const hasEventWideView = Boolean(
            initialProject?.can?.viewMembers ||
                initRole === 'chairperson' ||
                initRole.includes('leader') ||
                initialProject?.is_event_co_chair
        );
        if (initialTab === 'deliverables' || initialTab === 'tasks') return 'committees';
        if (initialTab === 'timeline') return 'gantt';
        if (!hasEventWideView && (!initialTab || initialTab === 'overview' || initialTab === 'members')) {
            return 'committees';
        }
        const validTabs: TabKey[] = ['overview', 'committees', 'members', 'gantt', 'calendar', 'files', 'chat'];
        return validTabs.includes(initialTab as TabKey) ? (initialTab as TabKey) : 'overview';
    });

    // Pagination for Files tab (Event documents + Shared committee MOVs)
    const [filesPage, setFilesPage] = useState(1);
    const [filesPageSize, setFilesPageSize] = useState(5);
    const [sharedFilesPage, setSharedFilesPage] = useState(1);
    const [sharedFilesPageSize, setSharedFilesPageSize] = useState(5);

    // Modals & Inline Flows
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [isInlineAddingCommittee, setIsInlineAddingCommittee] = useState(false);
    const [committeeProgressFilter, setCommitteeProgressFilter] = useState<string[]>([]);
    const [committeeRoleFilter, setCommitteeRoleFilter] = useState<string[]>([]);
    const [committeeProgressSort, setCommitteeProgressSort] = useState<ProgressSortOrder>('all');
    const [memberSearch, setMemberSearch] = useState('');
    const [memberProgressFilter, setMemberProgressFilter] = useState<string[]>([]);
    const [memberProgressSort, setMemberProgressSort] = useState<ProgressSortOrder>('all');
    const [memberAssignmentFilter, setMemberAssignmentFilter] = useState<string[]>([]);
    const [expandedMemberIds, setExpandedMemberIds] = useState<Set<number>>(new Set());
    const [editingCommittee, setEditingCommittee] = useState<CommitteeItem | null>(null);
    const [isEditCommitteeModalOpen, setIsEditCommitteeModalOpen] = useState(false);
    const [isInlineAttachingFile, setIsInlineAttachingFile] = useState(false);
    const [archiveProcessing, setArchiveProcessing] = useState(false);
    const [isCreateDeliverableModalOpen, setIsCreateDeliverableModalOpen] = useState(false);
    const [coChairProcessing, setCoChairProcessing] = useState(false);

    // Overall Chair Transfer (FR15)
    const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
    const [transferRecipientId, setTransferRecipientId] = useState<string>('');
    const [transferReason, setTransferReason] = useState<string>('');
    const [isTransferSubmitting, setIsTransferSubmitting] = useState(false);
    const [transferError, setTransferError] = useState<string | null>(null);
    const [isTransferResponding, setIsTransferResponding] = useState(false);

    const [isMembersModalOpen, setIsMembersModalOpen] = useState(false);
    const [selectedMemberRoles, setSelectedMemberRoles] = useState<Record<number, 'Member' | 'Committee Chair' | 'Event Co-Chair'>>({});
    const [memberSearchQuery, setMemberSearchQuery] = useState<string>('');
    const [memberProcessing, setMemberProcessing] = useState(false);
    const [memberError, setMemberError] = useState<string | null>(null);
    const [copiedJoinCode, setCopiedJoinCode] = useState(false);

    const docFileInputRef = useRef<HTMLInputElement>(null);

    // Forms
    const {
        data: deliverableData,
        setData: setDeliverableData,
        post: submitDeliverable,
        processing: deliverableProcessing,
        errors: deliverableErrors,
        reset: resetDeliverableForm,
        clearErrors: clearDeliverableErrors,
    } = useForm({
        committee_id: '',
        title: '',
        description: '',
        start_date: '',
        due_date: '',
        required_skill_ids: [] as number[],
    });
    const {
        data: editData,
        setData: setEditData,
        put: submitEdit,
        processing: editProcessing,
        errors: editErrors,
        clearErrors: clearEditErrors,
    } = useForm({
        title: initialProject?.title ?? '',
        description: initialProject?.description ?? '',
        start_date: initialProject?.start_date_raw ?? '',
        end_date: initialProject?.end_date_raw ?? '',
        status: initialProject?.status ?? 'Active',
    });

    const {
        data: committeeData,
        setData: setCommitteeData,
        post: submitCommittee,
        processing: committeeProcessing,
        errors: committeeErrors,
        reset: resetCommitteeForm,
        clearErrors: clearCommitteeErrors,
    } = useForm({
        name: '',
        description: '',
        user_id: '',
        co_chair_id: '',
    });

    const {
        data: editCommitteeData,
        setData: setEditCommitteeData,
        put: submitEditCommittee,
        processing: editCommitteeProcessing,
        errors: editCommitteeErrors,
        reset: resetEditCommitteeForm,
        clearErrors: clearEditCommitteeErrors,
    } = useForm({
        name: '',
        description: '',
        user_id: '',
    });

    const {
        data: docData,
        setData: setDocData,
        post: submitDocument,
        processing: docProcessing,
        errors: docErrors,
        reset: resetDocForm,
        clearErrors: clearDocErrors,
    } = useForm<{
        document: File | null;
        original_name: string;
    }>({
        document: null,
        original_name: '',
    });

    if (!initialProject) {
        return (
            <AppLayout title="Event Not Found" subtitle="Event Workspace">
                <Head title="Event Not Found" />
                <div className="py-16 text-center space-y-4">
                    <div className="w-12 h-12 rounded-full bg-[color:var(--status-danger-bg)] text-[color:var(--status-danger-text)] flex items-center justify-center mx-auto">
                        <AlertCircle className="w-6 h-6" />
                    </div>
                    <h2 className="text-xl font-bold text-[color:var(--text)]">Event not found</h2>
                    <p className="text-sm text-[color:var(--muted)] max-w-sm mx-auto">
                        This event could not be found or you do not have permission to view it.
                    </p>
                    <Link href="/projects">
                        <Button variant="primary" size="md">
                            <ArrowLeft className="w-4 h-4 mr-1.5" />
                            <span>Back to events</span>
                        </Button>
                    </Link>
                </div>
            </AppLayout>
        );
    }

    const normalizedRole = (initialProject.role || '').toLowerCase();
    const isLeader = normalizedRole === 'chairperson' || normalizedRole.includes('leader');
    const isStaff = normalizedRole === 'committee chair' || normalizedRole.includes('staff');
    const canCreateCommittee = Boolean(initialProject.can?.createCommittee || isLeader);
    const canViewMembers = Boolean(initialProject.can?.viewMembers || isLeader || initialProject.is_event_co_chair);
    const allCommittees = initialProject.committees || [];
    const scopedCommittees = useMemo(() => {
        const list = canViewMembers
            ? allCommittees
            : allCommittees.filter((c) => c.can?.view !== false);

        const roleRank = (role?: string | null) => {
            if (role === 'Committee Chair') return 3;
            if (role === 'Co-Chair') return 2;
            if (role === 'Member') return 1;
            return 0;
        };

        const primaryId = initialProject.userCommittee?.id ? String(initialProject.userCommittee.id) : null;
        return [...list].sort((a, b) => {
            const aView = a.can?.view !== false ? 1 : 0;
            const bView = b.can?.view !== false ? 1 : 0;
            if (aView !== bView) return bView - aView;
            const rankDiff = roleRank(b.myRole) - roleRank(a.myRole);
            if (rankDiff !== 0) return rankDiff;
            const aPrimary = primaryId && String(a.id) === primaryId ? 1 : 0;
            const bPrimary = primaryId && String(b.id) === primaryId ? 1 : 0;
            if (aPrimary !== bPrimary) return bPrimary - aPrimary;
            return 0;
        });
    }, [allCommittees, canViewMembers, initialProject.userCommittee]);
    const canViewGantt = Boolean(
        initialProject.can?.viewGantt ??
            (canViewMembers || scopedCommittees.some((c) => Boolean(c.can?.update || c.can?.createActivity)))
    );
    const effectiveTab: TabKey =
        (!canViewMembers && (activeTab === 'overview' || activeTab === 'members')) ||
        (!canViewGantt && activeTab === 'gantt')
            ? 'committees'
            : activeTab;
    const allDeliverables = initialProject.activities || [];
    const allDocuments = initialProject.documents || [];
    const sharedFiles = initialProject.sharedFiles || [];
    const allMemberOverview = initialProject.memberOverview || [];
    const timelineData = propTimeline || initialProject.timeline || null;

    // Eligible committees for creating deliverables
    const eligibleCommitteesForDeliverable = useMemo(() => {
        if (initialProject.committeesForDeliverable && initialProject.committeesForDeliverable.length > 0) {
            return initialProject.committeesForDeliverable;
        }
        return (initialProject.committees || []).filter((c) => {
            if (isLeader) return true;
            return Boolean(c.can?.createActivity);
        }).map((c) => ({ id: String(c.id), name: c.name }));
    }, [initialProject, isLeader]);

    const canCreateDeliverable = Boolean(
        initialProject.can?.createActivity || eligibleCommitteesForDeliverable.length > 0
    );

    const handleCreateDeliverableSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const targetCommitteeId = deliverableData.committee_id || eligibleCommitteesForDeliverable[0]?.id;
        if (!targetCommitteeId) return;

        submitDeliverable(
            `/projects/${initialProject.id}/committees/${targetCommitteeId}/activities`,
            {
                onSuccess: () => {
                    setIsCreateDeliverableModalOpen(false);
                    resetDeliverableForm();
                },
            }
        );
    };

    const pageProps = usePage().props as any;
    const globalAvailableUsers: Array<{ id: number; name: string; email: string }> = pageProps?.available_users || [];

    // Eligible candidates for Committee Chairperson and Co-Chair (Overall Chair is excluded)
    const committeeCandidates = useMemo(() => {
        const leaderId = initialProject?.leader?.id || initialProject?.creator?.id;
        const seen = new Set<number>();
        if (leaderId) seen.add(Number(leaderId));

        const list: Array<{ id: number; name: string; email: string; label: string }> = [];

        // 0. Existing Event Co-Chairs
        (initialProject?.eventCoChairs || []).forEach((u) => {
            const uid = Number(u.id);
            if (!seen.has(uid)) {
                seen.add(uid);
                list.push({
                    id: uid,
                    name: u.name,
                    email: u.email,
                    label: `${u.name} (${u.email}) — Event Co-Chair`,
                });
            }
        });

        // 1. Existing Committee Chairs
        (initialProject?.projectStaff || []).forEach((u) => {
            const uid = Number(u.id);
            if (!seen.has(uid)) {
                seen.add(uid);
                list.push({
                    id: uid,
                    name: u.name,
                    email: u.email,
                    label: `${u.name} (${u.email}) — Committee Chair`,
                });
            }
        });

        // 2. Existing Project Members
        (initialProject?.projectMembers || []).forEach((u) => {
            const uid = Number(u.id);
            if (!seen.has(uid)) {
                seen.add(uid);
                list.push({
                    id: uid,
                    name: u.name,
                    email: u.email,
                    label: `${u.name} (${u.email}) — Member`,
                });
            }
        });

        // 3. Available Personnel / Institutional Users
        (initialProject?.availablePersonnel || []).forEach((u) => {
            const uid = Number(u.id);
            if (!seen.has(uid)) {
                seen.add(uid);
                list.push({
                    id: uid,
                    name: u.name,
                    email: u.email,
                    label: `${u.name} (${u.email})`,
                });
            }
        });

        (globalAvailableUsers || []).forEach((u) => {
            const uid = Number(u.id);
            if (!seen.has(uid)) {
                seen.add(uid);
                list.push({
                    id: uid,
                    name: u.name,
                    email: u.email,
                    label: `${u.name} (${u.email})`,
                });
            }
        });

        return list.sort((a, b) => a.name.localeCompare(b.name));
    }, [initialProject, globalAvailableUsers]);

    const committeeProgressFilterGroup = useMemo(
        () => ({
            key: 'progress',
            label: 'Deliverable Progress',
            values: committeeProgressFilter,
            onMultiChange: setCommitteeProgressFilter,
            options: buildProgressFilterOptions(scopedCommittees, (c) => c.progress),
        }),
        [scopedCommittees, committeeProgressFilter]
    );

    const committeeProgressSortGroup = useMemo(
        () => ({
            key: 'progress-sort',
            label: 'Sort Progress',
            multiple: false,
            value: committeeProgressSort,
            onChange: (val: string) => setCommitteeProgressSort((val as ProgressSortOrder) || 'all'),
            options: PROGRESS_SORT_OPTIONS,
        }),
        [committeeProgressSort]
    );

    const committeeRoleFilterGroup = useMemo(() => {
        const counts = {
            'Committee Chair': scopedCommittees.filter((c) => c.myRole === 'Committee Chair').length,
            'Co-Chair': scopedCommittees.filter((c) => c.myRole === 'Co-Chair').length,
            Member: scopedCommittees.filter((c) => c.myRole === 'Member').length,
        };
        return {
            key: 'role',
            label: 'Your Role',
            values: committeeRoleFilter,
            onMultiChange: setCommitteeRoleFilter,
            options: [
                {
                    value: 'Committee Chair',
                    label: 'Committee Chair',
                    count: counts['Committee Chair'],
                    dotClassName: 'bg-emerald-500',
                },
                {
                    value: 'Co-Chair',
                    label: 'Co-Chair',
                    count: counts['Co-Chair'],
                    dotClassName: 'bg-amber-500',
                },
                {
                    value: 'Member',
                    label: 'Member',
                    count: counts.Member,
                    dotClassName: 'bg-sky-500',
                },
            ].filter((o) => o.count > 0),
        };
    }, [scopedCommittees, committeeRoleFilter]);

    const visibleCommittees = useMemo(() => {
        const filtered = scopedCommittees.filter((comm) => {
            if (!matchesMultiProgress(comm.progress, committeeProgressFilter)) {
                return false;
            }
            if (committeeRoleFilter.length > 0 && (!comm.myRole || !committeeRoleFilter.includes(comm.myRole))) {
                return false;
            }
            return true;
        });
        const order = resolveEffectiveProgressSort(committeeProgressSort, committeeProgressFilter);
        if (order) {
            return sortByProgressOrder(filtered, (c) => c.progress, order, (c) => c.name);
        }
        return filtered;
    }, [scopedCommittees, committeeProgressFilter, committeeRoleFilter, committeeProgressSort]);

    const memberProgressFilterGroup = useMemo(
        () => ({
            key: 'member-progress',
            label: 'Task Completion',
            values: memberProgressFilter,
            onMultiChange: setMemberProgressFilter,
            options: buildProgressFilterOptions(allMemberOverview, (m) => (m.total_tasks > 0 ? m.progress : 0)),
        }),
        [allMemberOverview, memberProgressFilter]
    );

    const memberProgressSortGroup = useMemo(
        () => ({
            key: 'member-progress-sort',
            label: 'Sort Progress',
            multiple: false,
            value: memberProgressSort,
            onChange: (val: string) => setMemberProgressSort((val as ProgressSortOrder) || 'all'),
            options: PROGRESS_SORT_OPTIONS,
        }),
        [memberProgressSort]
    );

    const memberAssignmentFilterGroup = useMemo(
        () => ({
            key: 'member-assignment',
            label: 'Tasks',
            values: memberAssignmentFilter,
            onMultiChange: setMemberAssignmentFilter,
            options: [
                { value: 'all', label: 'All Members', count: allMemberOverview.length },
                { value: 'assigned', label: 'With Assigned Tasks', count: allMemberOverview.filter((m) => m.total_tasks > 0).length },
                { value: 'unassigned', label: 'No Tasks Assigned', count: allMemberOverview.filter((m) => m.total_tasks === 0).length },
            ],
        }),
        [allMemberOverview, memberAssignmentFilter]
    );

    const visibleMembers = useMemo(() => {
        const query = memberSearch.trim().toLowerCase();
        const filtered = allMemberOverview.filter((member) => {
            if (memberAssignmentFilter.length > 0) {
                const wantsAssigned = memberAssignmentFilter.includes('assigned');
                const wantsUnassigned = memberAssignmentFilter.includes('unassigned');
                const matchesAssign =
                    (wantsAssigned && member.total_tasks > 0) ||
                    (wantsUnassigned && member.total_tasks === 0);
                if (!matchesAssign) return false;
            }

            if (memberProgressFilter.length > 0) {
                const effectivePct = member.total_tasks > 0 ? member.progress : 0;
                if (!matchesMultiProgress(effectivePct, memberProgressFilter)) {
                    return false;
                }
            }

            if (!query) return true;

            const matchesMemberMeta =
                member.name.toLowerCase().includes(query) ||
                member.email.toLowerCase().includes(query) ||
                (member.position_title || '').toLowerCase().includes(query) ||
                (member.department || '').toLowerCase().includes(query) ||
                member.roles.some((r) => r.toLowerCase().includes(query)) ||
                member.committees.some((c) => c.toLowerCase().includes(query));

            if (matchesMemberMeta) return true;

            return member.tasks.some(
                (t) =>
                    t.title.toLowerCase().includes(query) ||
                    t.activity_title.toLowerCase().includes(query) ||
                    t.committee_name.toLowerCase().includes(query)
            );
        });

        const order = resolveEffectiveProgressSort(memberProgressSort, memberProgressFilter);
        if (order) {
            return sortByProgressOrder(filtered, (m) => m.progress, order, (m) => m.name);
        }

        return filtered;
    }, [allMemberOverview, memberSearch, memberProgressFilter, memberProgressSort, memberAssignmentFilter]);

    const toggleMemberExpanded = (memberId: number) => {
        setExpandedMemberIds((prev) => {
            const next = new Set(prev);
            if (next.has(memberId)) {
                next.delete(memberId);
            } else {
                next.add(memberId);
            }
            return next;
        });
    };

    const expandableVisibleMemberIds = useMemo(
        () => visibleMembers.filter((m) => m.tasks.length > 0).map((m) => m.id),
        [visibleMembers]
    );
    const areAllVisibleMembersExpanded =
        expandableVisibleMemberIds.length > 0 &&
        expandableVisibleMemberIds.every((id) => expandedMemberIds.has(id));
    const areAllVisibleMembersCollapsed =
        expandableVisibleMemberIds.length > 0 &&
        expandableVisibleMemberIds.every((id) => !expandedMemberIds.has(id));

    const expandAllMembers = () => {
        setExpandedMemberIds((prev) => {
            const next = new Set(prev);
            expandableVisibleMemberIds.forEach((id) => next.add(id));
            return next;
        });
    };

    const collapseAllMembers = () => {
        setExpandedMemberIds((prev) => {
            const next = new Set(prev);
            expandableVisibleMemberIds.forEach((id) => next.delete(id));
            return next;
        });
    };

    // Paginated documents & shared committee files
    const totalFiles = allDocuments.length;
    const totalFilesPages = Math.max(1, Math.ceil(totalFiles / filesPageSize));
    const safeFilesPage = Math.min(filesPage, Math.max(1, totalFilesPages));
    const paginatedDocuments = useMemo(() => {
        const start = (safeFilesPage - 1) * filesPageSize;
        return allDocuments.slice(start, start + filesPageSize);
    }, [allDocuments, safeFilesPage, filesPageSize]);

    const totalSharedFiles = sharedFiles.length;
    const totalSharedFilesPages = Math.max(1, Math.ceil(totalSharedFiles / sharedFilesPageSize));
    const safeSharedFilesPage = Math.min(sharedFilesPage, Math.max(1, totalSharedFilesPages));
    const paginatedSharedFiles = useMemo(() => {
        const start = (safeSharedFilesPage - 1) * sharedFilesPageSize;
        return sharedFiles.slice(start, start + sharedFilesPageSize);
    }, [sharedFiles, safeSharedFilesPage, sharedFilesPageSize]);

    // Handlers
    const handleEditSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        submitEdit(`/projects/${initialProject.id}`, {
            preserveScroll: true,
            onSuccess: () => setIsEditModalOpen(false),
        });
    };

    const handleArchiveConfirm = () => {
        setArchiveProcessing(true);
        router.post(
            `/projects/${initialProject.id}/archive`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setArchiveProcessing(false),
                onSuccess: () => setIsArchiveModalOpen(false),
            }
        );
    };

    const handleInitiateTransfer = (e: React.FormEvent) => {
        e.preventDefault();
        if (!transferRecipientId) return;
        setIsTransferSubmitting(true);
        setTransferError(null);
        router.post(
            `/projects/${initialProject.id}/transfers`,
            {
                recipient_id: Number(transferRecipientId),
                reason: transferReason || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setIsTransferModalOpen(false);
                    setTransferRecipientId('');
                    setTransferReason('');
                },
                onError: (errs) => {
                    setTransferError((Object.values(errs)[0] as string) || 'Failed to send transfer invitation.');
                },
                onFinish: () => setIsTransferSubmitting(false),
            }
        );
    };

    const handleCancelTransfer = () => {
        if (!initialProject.pendingTransfer) return;
        if (!confirm('Are you sure you want to cancel this Chairperson transfer invitation?')) return;
        setIsTransferResponding(true);
        router.post(
            `/projects/${initialProject.id}/transfers/${initialProject.pendingTransfer.id}/cancel`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setIsTransferResponding(false),
            }
        );
    };

    const handleAcceptTransfer = () => {
        if (!initialProject.pendingTransfer) return;
        setIsTransferResponding(true);
        router.post(
            `/projects/${initialProject.id}/transfers/${initialProject.pendingTransfer.id}/accept`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setIsTransferResponding(false),
            }
        );
    };

    const handleDeclineTransfer = () => {
        if (!initialProject.pendingTransfer) return;
        setIsTransferResponding(true);
        router.post(
            `/projects/${initialProject.id}/transfers/${initialProject.pendingTransfer.id}/decline`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setIsTransferResponding(false),
            }
        );
    };

    const handleCreateCommitteeSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        submitCommittee(`/projects/${initialProject.id}/committees`, {
            preserveScroll: true,
            onSuccess: () => {
                setIsInlineAddingCommittee(false);
                resetCommitteeForm();
            },
        });
    };

    const handleEditCommitteeSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingCommittee) return;
        submitEditCommittee(`/projects/${initialProject.id}/committees/${editingCommittee.id}`, {
            onSuccess: () => {
                setIsEditCommitteeModalOpen(false);
                setEditingCommittee(null);
                resetEditCommitteeForm();
            },
        });
    };

    const handleTriggerAttachFile = () => {
        setActiveTab('files');
        resetDocForm();
        clearDocErrors();
        setIsInlineAttachingFile(true);
        docFileInputRef.current?.click();
    };

    const handleUploadDocumentSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!docData.document || docProcessing) return;
        submitDocument(`/projects/${initialProject.id}/documents`, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                setIsInlineAttachingFile(false);
                resetDocForm();
                if (docFileInputRef.current) docFileInputRef.current.value = '';
            },
        });
    };

    const handleDesignateCoChairForUser = (userId: number) => {
        if (!initialProject) return;

        setCoChairProcessing(true);
        setMemberError(null);
        router.post(
            `/projects/${initialProject.id}/co-chairs`,
            { user_id: userId },
            {
                preserveScroll: true,
                onError: (errs) => {
                    setMemberError((Object.values(errs)[0] as string) || 'Failed to designate Event Co-Chair.');
                },
                onFinish: () => setCoChairProcessing(false),
            }
        );
    };

    const handleRemoveCoChair = (userId: number) => {
        if (!initialProject) return;
        setCoChairProcessing(true);
        setMemberError(null);
        router.delete(`/projects/${initialProject.id}/co-chairs/${userId}`, {
            preserveScroll: true,
            onError: (errs) => {
                setMemberError((Object.values(errs)[0] as string) || 'Failed to remove Event Co-Chair designation.');
            },
            onFinish: () => setCoChairProcessing(false),
        });
    };

    // All distinct participants involved in this event (combined Event Co-Chairs, Committee Chairs, and Members)
    const allEventParticipants = useMemo(() => {
        const list: Array<{
            id: number;
            name: string;
            email: string;
            roleLabel: string;
            badgeColor: string;
            isLeader?: boolean;
            isCoChair?: boolean;
            secondaryRoleLabel?: string;
            secondaryBadgeColor?: string;
            canRemove?: boolean;
            committeeName?: string;
        }> = [];
        const byId = new Map<number, number>();
        const coChairIds = new Set((initialProject.eventCoChairs || []).map((cc) => cc.id));

        // Chairperson
        if (initialProject.leader) {
            byId.set(initialProject.leader.id, list.length);
            list.push({
                id: initialProject.leader.id,
                name: initialProject.leader.name,
                email: initialProject.leader.email,
                roleLabel: 'Chairperson',
                badgeColor: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
                isLeader: true,
                canRemove: false,
            });
        }

        // Event Co-Chairs
        (initialProject.eventCoChairs || []).forEach((cc) => {
            if (!byId.has(cc.id)) {
                byId.set(cc.id, list.length);
                list.push({
                    id: cc.id,
                    name: cc.name,
                    email: cc.email,
                    roleLabel: 'Event Co-Chair',
                    badgeColor: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
                    isCoChair: true,
                    canRemove: isLeader,
                });
            }
        });

        // Committee Chairs
        (initialProject.projectStaff || []).forEach((s) => {
            const comm = s.committee_id ? (initialProject.committees || []).find((c) => String(c.id) === String(s.committee_id)) : null;
            const roleText = comm ? `Committee Chair (${comm.name})` : 'Committee Chair';
            if (!byId.has(s.id)) {
                byId.set(s.id, list.length);
                list.push({
                    id: s.id,
                    name: s.name,
                    email: s.email,
                    roleLabel: roleText,
                    badgeColor: 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20',
                    isCoChair: coChairIds.has(s.id),
                    canRemove: isLeader && s.id !== initialProject.leader?.id,
                    committeeName: comm?.name,
                });
            } else {
                const idx = byId.get(s.id)!;
                if (list[idx].isCoChair && !list[idx].secondaryRoleLabel && !list[idx].isLeader) {
                    list[idx].secondaryRoleLabel = roleText;
                    list[idx].secondaryBadgeColor = 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20';
                }
            }
        });

        // Project Members
        (initialProject.projectMembers || []).forEach((m) => {
            const comm = m.committee_id ? (initialProject.committees || []).find((c) => String(c.id) === String(m.committee_id)) : null;
            const roleText = comm ? `Member (${comm.name})` : 'Member';
            if (!byId.has(m.id)) {
                byId.set(m.id, list.length);
                list.push({
                    id: m.id,
                    name: m.name,
                    email: m.email,
                    roleLabel: roleText,
                    badgeColor: 'bg-slate-500/10 text-slate-700 dark:text-slate-400 border-slate-500/20',
                    isCoChair: coChairIds.has(m.id),
                    canRemove: isLeader && m.id !== initialProject.leader?.id,
                    committeeName: comm?.name,
                });
            } else {
                const idx = byId.get(m.id)!;
                if (list[idx].isCoChair && !list[idx].secondaryRoleLabel && !list[idx].isLeader) {
                    list[idx].secondaryRoleLabel = roleText;
                    list[idx].secondaryBadgeColor = 'bg-slate-500/10 text-slate-700 dark:text-slate-400 border-slate-500/20';
                }
            }
        });

        return list;
    }, [initialProject, isLeader]);

    // Available personnel from institution not yet in this event
    const assignablePersonnel = useMemo(() => {
        const existingIds = new Set(allEventParticipants.map((p) => p.id));
        return (initialProject.availablePersonnel || [])
            .filter((u) => !existingIds.has(u.id))
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [allEventParticipants, initialProject.availablePersonnel]);

    const filteredAssignablePersonnel = useMemo(() => {
        const q = memberSearchQuery.trim().toLowerCase();
        if (!q) return assignablePersonnel;
        return assignablePersonnel.filter((u) => u.name.toLowerCase().includes(q));
    }, [assignablePersonnel, memberSearchQuery]);

    const selectedNewMemberIds = useMemo(
        () => Object.keys(selectedMemberRoles).map((id) => Number(id)),
        [selectedMemberRoles]
    );

    const selectedNewMemberUsers = useMemo(() => {
        const map = new Map(assignablePersonnel.map((u) => [u.id, u]));
        return selectedNewMemberIds
            .map((id) => map.get(id))
            .filter((u): u is NonNullable<typeof u> => Boolean(u));
    }, [assignablePersonnel, selectedNewMemberIds]);

    const toggleNewMemberSelection = (userId: number) => {
        setMemberError(null);
        setSelectedMemberRoles((prev) => {
            if (prev[userId] !== undefined) {
                const next = { ...prev };
                delete next[userId];
                return next;
            }
            return { ...prev, [userId]: 'Member' };
        });
    };

    const setNewMemberIndividualRole = (
        userId: number,
        role: 'Member' | 'Committee Chair' | 'Event Co-Chair'
    ) => {
        setMemberError(null);
        setSelectedMemberRoles((prev) => ({ ...prev, [userId]: role }));
    };

    // Handlers for Event Members
    const handleAddMember = (e: React.FormEvent) => {
        e.preventDefault();
        if (!initialProject || selectedNewMemberIds.length === 0) return;
        setMemberProcessing(true);
        setMemberError(null);
        router.post(
            `/projects/${initialProject.id}/personnel`,
            {
                entries: selectedNewMemberIds.map((userId) => ({
                    user_id: userId,
                    role: selectedMemberRoles[userId] ?? 'Member',
                })),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setSelectedMemberRoles({});
                    setMemberSearchQuery('');
                },
                onError: (errs) => {
                    setMemberError((Object.values(errs)[0] as string) || 'Failed to add participants to event.');
                },
                onFinish: () => setMemberProcessing(false),
            }
        );
    };

    const handleRemoveMember = (userId: number) => {
        if (!initialProject) return;
        if (!confirm('Are you sure you want to remove this participant from the event?')) return;
        setMemberProcessing(true);
        router.delete(`/projects/${initialProject.id}/personnel/${userId}`, {
            preserveScroll: true,
            onFinish: () => setMemberProcessing(false),
        });
    };

    // Horizontal Event Tabs: [Overview (Chairperson-level)] | Committees | [Members (Chairperson-level)] | Gantt | Calendar | Files | Chat
    const tabs: { key: TabKey; label: string; count?: number }[] = [
        ...(canViewMembers ? [{ key: 'overview' as TabKey, label: 'Overview' }] : []),
        { key: 'committees', label: 'Committees', count: scopedCommittees.length },
        ...(canViewMembers
            ? [{ key: 'members' as TabKey, label: 'Members', count: allMemberOverview.length }]
            : []),
        ...(canViewGantt ? [{ key: 'gantt' as TabKey, label: 'Gantt' }] : []),
        { key: 'calendar', label: 'Calendar', count: calendarEvents.length > 0 ? calendarEvents.length : undefined },
        { key: 'files', label: 'Files', count: allDocuments.length + sharedFiles.length },
        { key: 'chat', label: 'Chat' },
    ];

    return (
        <AppLayout
            hidePageHeadingBanner={true}
            hideNavigationChrome={true}
            currentProject={{
                id: String(initialProject.id),
                title: initialProject.title,
                role: initialProject.role || undefined,
                status: initialProject.status,
            }}
            breadcrumbs={[
                { label: 'Events', href: '/projects' },
                { label: initialProject.title },
            ]}
        >
            <Head title={initialProject.title} />

            <div className="-mx-4 sm:-mx-6 -mt-6">
                {/* ── Edge-to-Edge Compact Workspace Header ── */}
                <div className="bg-[color:var(--card)] border-b border-[color:var(--border)] shadow-[0_1px_3px_0_rgb(0,0,0,0.02)]">
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-0 space-y-3">
                        {/* Pending Overall Chair Transfer Banners (FR15) */}
                        {initialProject.pendingTransfer && initialProject.pendingTransfer.can_accept_or_decline && (
                            <div className="p-4 rounded-xl border border-blue-500/30 bg-blue-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                                <div className="flex items-start gap-3.5">
                                    <div className="p-2.5 rounded-lg bg-blue-600 text-white shrink-0 mt-0.5 shadow">
                                        <ArrowRightLeft className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-[0.9375rem] font-bold text-blue-950 dark:text-blue-100">
                                                Event Chairperson Leadership Invitation
                                            </span>
                                            <Badge variant="accent">Action Required</Badge>
                                        </div>
                                        <p className="text-sm text-blue-900/80 dark:text-blue-200 mt-1">
                                            <strong>{initialProject.pendingTransfer.initiator_name}</strong> has invited you to take over as the <strong>Chairperson</strong> for this event.
                                        </p>
                                        {initialProject.pendingTransfer.reason && (
                                            <p className="text-[0.8125rem] text-blue-800/80 dark:text-blue-300 italic mt-1.5 bg-blue-500/10 px-2.5 py-1 rounded">
                                                Note: "{initialProject.pendingTransfer.reason}"
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <Button
                                        size="sm"
                                        variant="primary"
                                        className="bg-blue-600 hover:bg-blue-700 text-white text-sm"
                                        disabled={isTransferResponding}
                                        onClick={handleAcceptTransfer}
                                    >
                                        Accept Leadership
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        className="text-sm"
                                        disabled={isTransferResponding}
                                        onClick={handleDeclineTransfer}
                                    >
                                        Decline
                                    </Button>
                                </div>
                            </div>
                        )}

                        {initialProject.pendingTransfer && initialProject.pendingTransfer.can_cancel && (
                            <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 text-sm text-amber-900 dark:text-amber-200">
                                    <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                                    <span>
                                        Pending Leadership Transfer invitation to <strong>{initialProject.pendingTransfer.recipient_name}</strong> ({initialProject.pendingTransfer.recipient_email}). Awaiting acceptance.
                                    </span>
                                </div>
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    className="text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 text-xs h-8 shrink-0"
                                    disabled={isTransferResponding}
                                    onClick={handleCancelTransfer}
                                >
                                    Cancel Invitation
                                </Button>
                            </div>
                        )}

                        {/* Tier 2: Compact Title + Inline Metadata + Right Actions */}
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                            <div className="space-y-1.5 min-w-0 flex-1">
                                <h1 className="text-2xl sm:text-[1.75rem] font-bold tracking-tight text-[color:var(--text)] leading-tight">
                                    {initialProject.title}
                                </h1>

                                {initialProject.description && (
                                    <p className="text-[0.9375rem] text-[color:var(--muted)] leading-relaxed max-w-3xl">
                                        {initialProject.description}
                                    </p>
                                )}

                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500 dark:text-slate-400 pt-0.5">
                                    <div>
                                        <span>Chairperson: </span>
                                        <span className="font-semibold text-[color:var(--text)]">
                                            {initialProject.leader?.name || 'Unassigned'}
                                        </span>
                                    </div>

                                    {initialProject.eventCoChairs && initialProject.eventCoChairs.length > 0 && (
                                        <>
                                            <span className="text-slate-300 dark:text-slate-600">•</span>
                                            <div>
                                                <span>Co-Chair(s): </span>
                                                <span className="font-semibold text-[color:var(--text)]">
                                                    {initialProject.eventCoChairs.map((cc) => cc.name).join(', ')}
                                                </span>
                                            </div>
                                        </>
                                    )}

                                    <span className="text-slate-300 dark:text-slate-600">•</span>
                                    <div>
                                        <span>Committees: </span>
                                        <span className="font-semibold text-[color:var(--text)]">
                                            {scopedCommittees.length}
                                        </span>
                                    </div>

                                    {initialProject.end_date && (
                                        <>
                                            <span className="text-slate-300 dark:text-slate-600">•</span>
                                            <div className="inline-flex items-center gap-1.5">
                                                <Clock className="w-4 h-4 shrink-0" />
                                                <span>Deadline: </span>
                                                <span className="font-semibold text-[color:var(--text)]">
                                                    {initialProject.end_date}
                                                </span>
                                            </div>
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* Tier 1 Right Actions: Attach file (when non-creator) + Overflow Menu (•••); Add Committee lives inline inside Committees tab */}
                            <div className="flex items-center gap-2 shrink-0 self-start">
                                {!canCreateCommittee && initialProject.can?.uploadDocument && (
                                    <Button
                                        variant="primary"
                                        size="md"
                                        onClick={handleTriggerAttachFile}
                                        className="cursor-pointer"
                                    >
                                        <Upload className="w-4 h-4 mr-1.5" />
                                        <span>Attach file</span>
                                    </Button>
                                )}

                                {/* Three Dots Menu for Secondary Event Options */}
                                {(isLeader || canCreateCommittee || initialProject.can?.uploadDocument || initialProject.can?.designateCoChair || Boolean(initialProject.join_code)) && (
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="outline" size="md" className="px-2.5 cursor-pointer" aria-label="More event options">
                                                <MoreHorizontal className="w-4 h-4" />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="w-56 bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] shadow-lg">
                                            {initialProject.join_code && (
                                                <>
                                                    <DropdownMenuItem
                                                        onClick={(e) => {
                                                            e.preventDefault();
                                                            navigator.clipboard?.writeText(initialProject.join_code!);
                                                            setCopiedJoinCode(true);
                                                            setTimeout(() => setCopiedJoinCode(false), 1800);
                                                        }}
                                                        className="text-sm cursor-pointer flex items-center justify-between gap-2"
                                                    >
                                                        <span className="inline-flex items-center gap-2 min-w-0">
                                                            <KeyRound className="w-3.5 h-3.5 text-[color:var(--primary)] shrink-0" />
                                                            <span className="font-mono font-semibold truncate">{initialProject.join_code}</span>
                                                        </span>
                                                        {copiedJoinCode ? (
                                                            <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                                        ) : (
                                                            <Copy className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                                        )}
                                                    </DropdownMenuItem>
                                                    <DropdownMenuSeparator className="bg-[color:var(--border)]" />
                                                </>
                                            )}
                                            {canCreateCommittee && initialProject.can?.uploadDocument && (
                                                <DropdownMenuItem
                                                    onClick={handleTriggerAttachFile}
                                                    className="text-sm cursor-pointer"
                                                >
                                                    <Upload className="w-3.5 h-3.5 mr-2" />
                                                    Attach file
                                                </DropdownMenuItem>
                                            )}
                                            <DropdownMenuItem
                                                onClick={() => {
                                                    setMemberError(null);
                                                    setSelectedMemberRoles({});
                                                    setMemberSearchQuery('');
                                                    setIsMembersModalOpen(true);
                                                }}
                                                className="text-sm cursor-pointer"
                                            >
                                                <Users className="w-3.5 h-3.5 mr-2" />
                                                Event Members ({allEventParticipants.length})
                                            </DropdownMenuItem>
                                            {isLeader && (
                                                <>
                                                    <DropdownMenuSeparator className="bg-[color:var(--border)]" />
                                                    <DropdownMenuItem
                                                        onClick={() => {
                                                            setTransferRecipientId('');
                                                            setTransferReason('');
                                                            setTransferError(null);
                                                            setIsTransferModalOpen(true);
                                                        }}
                                                        className="text-sm text-blue-600 dark:text-blue-400 cursor-pointer"
                                                    >
                                                        <ArrowRightLeft className="w-3.5 h-3.5 mr-2" />
                                                        Transfer Chairperson
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem
                                                        onClick={() => {
                                                            setEditData({
                                                                title: initialProject.title,
                                                                description: initialProject.description ?? '',
                                                                start_date: initialProject.start_date_raw ?? '',
                                                                end_date: initialProject.end_date_raw ?? '',
                                                                status: initialProject.status,
                                                            });
                                                            setIsEditModalOpen(true);
                                                        }}
                                                        className="text-sm cursor-pointer"
                                                    >
                                                        <Edit3 className="w-3.5 h-3.5 mr-2" />
                                                        Edit event
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem
                                                        onClick={() => setIsArchiveModalOpen(true)}
                                                        className="text-sm text-rose-600 dark:text-rose-400 cursor-pointer"
                                                    >
                                                        <Archive className="w-3.5 h-3.5 mr-2" />
                                                        Archive event
                                                    </DropdownMenuItem>
                                                    {initialProject.can?.delete && (
                                                        <DropdownMenuItem
                                                            onClick={() => setIsDeleteModalOpen(true)}
                                                            className="text-sm text-rose-600 dark:text-rose-400 cursor-pointer"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5 mr-2" />
                                                            Delete event
                                                        </DropdownMenuItem>
                                                    )}
                                                </>
                                            )}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                )}
                            </div>
                        </div>

                        {/* Slim Inline Overall Deliverable Progress */}
                        {(() => {
                            const progVal = Math.round(initialProject.progress ?? 0);
                            const isComplete = initialProject.status === 'Completed' || progVal >= 100;
                            const pStyles = getProgressBarGradient(progVal, isComplete);
                            return (
                                <div className="flex items-center gap-3 pt-0.5">
                                    <span className="text-sm font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                                        Overall Deliverable Progress
                                    </span>
                                    <div className="flex-1 max-w-md h-2 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden p-[0.5px]">
                                        <motion.div
                                            className={`h-full rounded-full transition-all ${pStyles.barGradient} ${pStyles.shadow}`}
                                            initial={{ width: 0 }}
                                            animate={{ width: `${progVal > 0 ? Math.max(2, progVal) : 0}%` }}
                                            transition={{ type: 'spring', stiffness: 220, damping: 26 }}
                                            role="progressbar"
                                            aria-valuenow={progVal}
                                            aria-valuemin={0}
                                            aria-valuemax={100}
                                        />
                                    </div>
                                    <span className={`px-2.5 py-0.5 rounded-full font-bold text-xs border tabular-nums shadow-2xs shrink-0 ${pStyles.badgeBg} ${pStyles.badgeText} ${pStyles.badgeBorder}`}>
                                        {isComplete ? 'Complete' : `${progVal}%`}
                                    </span>
                                </div>
                            );
                        })()}

                        {/* Tier 3: Attached Navigation Tabs */}
                        <div className="flex items-center space-x-2 overflow-x-auto pt-1">
                            {tabs.map((tab) => {
                                const isActive = effectiveTab === tab.key;
                                return (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => setActiveTab(tab.key)}
                                        className={`pb-3 px-3 text-[0.9375rem] font-medium border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                                            isActive
                                                ? 'border-[color:var(--primary)] text-[color:var(--primary)] font-semibold'
                                                : 'border-transparent text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                        }`}
                                    >
                                        <span>{tab.label}</span>
                                        {tab.count !== undefined && (
                                            <span className="text-xs font-bold px-1.5 py-0.5 rounded-full bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)] tabular-nums">
                                                {tab.count}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* ══ TAB CONTENTS (instant switch, no fade delay) ══ */}
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-12 space-y-6">
                    {/* ── TAB: OVERVIEW ── */}
                    {effectiveTab === 'overview' && canViewMembers && (
                        <Card padding="none" className="border-[color:var(--border)]">
                            {/* Scannable Event Breakdown Strip */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[color:var(--border)] bg-[color:var(--soft-surface)]/45 rounded-t-[11px] border-b border-[color:var(--border)]">
                                <div className="px-5 py-4">
                                    <span className="text-[0.8125rem] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        Deliverables Completed
                                    </span>
                                    <p className="text-2xl font-bold text-[color:var(--text)] tabular-nums mt-0.5">
                                        {allDeliverables.filter((d) => d.status === 'Completed').length}
                                        <span className="text-base font-medium text-slate-500 dark:text-slate-400">
                                            {' '}/ {allDeliverables.length}
                                        </span>
                                    </p>
                                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                                        Visible deliverables across teams
                                    </p>
                                </div>

                                <div className="px-5 py-4">
                                    <span className="text-[0.8125rem] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        Documents &amp; Shared MOVs
                                    </span>
                                    <p className="text-2xl font-bold text-[color:var(--text)] tabular-nums mt-0.5">
                                        {allDocuments.length + sharedFiles.length}
                                    </p>
                                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                                        {allDocuments.length} official · {sharedFiles.length} shared event-wide
                                    </p>
                                </div>

                                <div className="px-5 py-4">
                                    <span className="text-[0.8125rem] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        Functional Committees
                                    </span>
                                    <p className="text-2xl font-bold text-[color:var(--text)] tabular-nums mt-0.5">
                                        {allCommittees.length}
                                    </p>
                                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                                        {allCommittees.filter((c) => c.progress >= 100).length} completed
                                    </p>
                                </div>
                            </div>

                                {/* Committees Summary List inside the same card */}
                                <div className="px-5 py-4 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-2.5">
                                            <h2 className="text-base font-bold text-[color:var(--text)]">
                                                Committees summary
                                            </h2>
                                            {allCommittees.length > 0 && (
                                                <FilterPopover
                                                    label="Filter"
                                                    onReset={() => {
                                                        setCommitteeProgressFilter([]);
                                                        setCommitteeProgressSort('all');
                                                    }}
                                                    groups={[committeeProgressFilterGroup, committeeProgressSortGroup]}
                                                />
                                            )}
                                        </div>
                                        {allCommittees.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setActiveTab('committees')}
                                                className="text-sm font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                                            >
                                                View all committees
                                            </button>
                                        )}
                                    </div>

                                    {allCommittees.length === 0 ? (
                                        <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
                                            No committees have been added to this event yet.
                                        </p>
                                    ) : visibleCommittees.length === 0 ? (
                                        <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
                                            No committees match this deliverable progress status.
                                        </p>
                                    ) : (
                                        <div className="divide-y divide-[color:var(--border)]">
                                            {visibleCommittees.map((comm) => (
                                                <div key={comm.id} className="py-3 flex items-center justify-between gap-3 text-[0.9375rem]">
                                                    <div className="min-w-0 flex items-center gap-2.5">
                                                        {comm.can?.view === false ? (
                                                            <span className="font-medium text-slate-500 dark:text-slate-400 truncate">{comm.name}</span>
                                                        ) : (
                                                            <Link
                                                                href={`/projects/${initialProject.id}/committees/${comm.id}`}
                                                                className="font-semibold text-[color:var(--text)] hover:text-[color:var(--primary)] truncate"
                                                            >
                                                                {comm.name}
                                                            </Link>
                                                        )}
                                                        {comm.generalStatus && comm.generalStatus !== 'To Do' && (
                                                            <Badge variant={comm.generalStatus === 'Completed' ? 'accent' : 'soft'}>
                                                                {comm.generalStatus}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <span className="text-sm font-bold tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                                                        {comm.progress}%
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                            </div>
                        </Card>
                    )}

                {/* ── TAB: CHAT ── */}
                {effectiveTab === 'chat' && (
                    <Card className="p-6 text-center space-y-4">
                        <div className="w-12 h-12 rounded-[8px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] flex items-center justify-center text-[color:var(--primary)] mx-auto">
                            <MessageSquare className="w-6 h-6 stroke-[2]" />
                        </div>
                        <div className="max-w-md mx-auto space-y-1">
                            <h2 className="text-lg font-bold text-[color:var(--text)]">Event & Committee Conversations</h2>
                            <p className="text-sm text-[color:var(--muted)]">
                                Open your authorized event leadership or committee chats to coordinate deliverables cleanly.
                            </p>
                        </div>
                        <div className="pt-2">
                            <Link href={isLeader || isStaff ? `/chat/${initialProject.id}` : '/chat'}>
                                <Button variant="primary" size="md">
                                    <span>Open chat workspace</span>
                                    <ArrowRight className="w-4 h-4 ml-1.5" />
                                </Button>
                            </Link>
                        </div>
                    </Card>
                )}

                {initialProject.can?.uploadDocument && (
                    <input
                        type="file"
                        ref={docFileInputRef}
                        className="hidden"
                        onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            if (!f) return;
                            setDocData('document', f);
                            if (!docData.original_name) {
                                setDocData('original_name', f.name.replace(/\.[^/.]+$/, ''));
                            }
                            setIsInlineAttachingFile(true);
                        }}
                    />
                )}

                {/* ── TAB: FILES (Stacked Rows: Event Files + Shared Committee MOVs) ── */}
                {effectiveTab === 'files' && (
                    <div className="space-y-4">

                        <Card padding="none" className="p-4 space-y-3">
                            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[color:var(--border)]">
                                <div className="min-w-0">
                                    <h2 className="text-[0.9375rem] font-bold text-[color:var(--text)]">Event files</h2>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        Appointment letters, activity designs, and charters
                                    </p>
                                </div>
                                {initialProject.can?.uploadDocument && (
                                    <Button
                                        variant="primary"
                                        size="sm"
                                        onClick={handleTriggerAttachFile}
                                        className="shrink-0 cursor-pointer"
                                    >
                                        <Upload className="w-3.5 h-3.5 mr-1.5" strokeWidth={2} />
                                        <span>Attach file</span>
                                    </Button>
                                )}
                            </div>

                            {isInlineAttachingFile && initialProject.can?.uploadDocument && (
                                <form
                                    onSubmit={handleUploadDocumentSubmit}
                                    className="rounded-[10px] border-2 border-slate-800 dark:border-slate-400 bg-[color:var(--soft-surface)]/40 p-3 space-y-2"
                                >
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="text"
                                            value={docData.original_name}
                                            onChange={(e) => setDocData('original_name', e.target.value)}
                                            placeholder="Document title..."
                                            required
                                            className="itask-borderless-input flex-1 min-w-0 bg-transparent text-sm font-semibold text-[color:var(--text)] placeholder:text-slate-400"
                                        />
                                        <button
                                            type="submit"
                                            disabled={docProcessing || !docData.document || !docData.original_name.trim()}
                                            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
                                                docData.document && docData.original_name.trim() && !docProcessing
                                                    ? 'bg-[color:var(--primary)] text-white hover:opacity-90'
                                                    : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                                            }`}
                                        >
                                            {docProcessing ? 'Uploading...' : 'Upload ↵'}
                                        </button>
                                        <button
                                            type="button"
                                            disabled={docProcessing}
                                            onClick={() => {
                                                setIsInlineAttachingFile(false);
                                                resetDocForm();
                                                clearDocErrors();
                                                if (docFileInputRef.current) docFileInputRef.current.value = '';
                                            }}
                                            aria-label="Cancel file attachment"
                                            className="p-1 rounded text-slate-400 hover:text-[color:var(--text)] cursor-pointer shrink-0"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                    <InputError message={docErrors.original_name} />

                                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                                        <button
                                            type="button"
                                            onClick={() => docFileInputRef.current?.click()}
                                            className="inline-flex items-center gap-1.5 font-medium text-[color:var(--primary)] hover:underline cursor-pointer truncate"
                                        >
                                            <Upload className="w-3.5 h-3.5 shrink-0" />
                                            <span className="truncate">
                                                {docData.document
                                                    ? `${docData.document.name} (${formatFileSize(docData.document.size)})`
                                                    : 'Choose file (PDF, DOCX, or Image, max 10MB)...'}
                                            </span>
                                        </button>
                                    </div>
                                    <InputError message={docErrors.document} />
                                </form>
                            )}

                            {allDocuments.length === 0 && !isInlineAttachingFile ? (
                                <div className="py-6 px-4 text-center rounded-lg border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)]/40 space-y-2">
                                    <FileText className="w-6 h-6 text-slate-400 dark:text-slate-500 mx-auto" />
                                    <p className="text-sm font-semibold text-[color:var(--text)]">No documents attached</p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Event documents and uploaded files appear here.
                                    </p>
                                    {initialProject.can?.uploadDocument && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={handleTriggerAttachFile}
                                            className="mt-1 cursor-pointer"
                                        >
                                            Attach first document
                                        </Button>
                                    )}
                                </div>
                            ) : allDocuments.length > 0 ? (
                                <div className="divide-y divide-[color:var(--border)]">
                                    {paginatedDocuments.map((doc) => (
                                        <div key={doc.id} className="py-2.5 flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div className="w-8 h-8 rounded-[6px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] flex items-center justify-center text-[color:var(--primary)] shrink-0">
                                                    <FileText className="w-4 h-4" />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-[color:var(--text)] truncate">
                                                        {doc.original_name}
                                                    </p>
                                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                                        {formatFileSize(doc.file_size)} · {doc.uploaded_at || 'upon creation'}
                                                    </p>
                                                </div>
                                            </div>

                                            {doc.download_url && (
                                                <a
                                                    href={doc.download_url}
                                                    download={doc.original_name}
                                                    className="shrink-0"
                                                >
                                                    <Button variant="outline" size="sm" className="cursor-pointer">
                                                        <Download className="w-3.5 h-3.5" />
                                                    </Button>
                                                </a>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            ) : null}

                            {totalFiles > 0 && (
                                <div className="pt-2.5 border-t border-[color:var(--border)] w-full">
                                    <Pagination
                                        compact
                                        currentPage={safeFilesPage}
                                        totalPages={totalFilesPages}
                                        totalItems={totalFiles}
                                        pageSize={filesPageSize}
                                        onPageChange={setFilesPage}
                                        onPageSizeChange={(newSize) => {
                                            setFilesPageSize(newSize);
                                            setFilesPage(1);
                                        }}
                                        pageSizeOptions={[5, 10, 25]}
                                    />
                                </div>
                            )}
                        </Card>

                        <Card padding="none" className="p-4 space-y-3">
                            <div className="pb-2.5 border-b border-[color:var(--border)]">
                                <h2 className="text-[0.9375rem] font-bold text-[color:var(--text)]">Shared committee files</h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    Read-only MOVs shared event-wide by Committee Chairs
                                </p>
                            </div>

                            {sharedFiles.length === 0 ? (
                                <div className="py-6 px-4 text-center rounded-lg border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)]/40 space-y-1.5">
                                    <Paperclip className="w-6 h-6 text-slate-400 dark:text-slate-500 mx-auto" />
                                    <p className="text-sm font-semibold text-[color:var(--text)]">No shared committee files</p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Files shared event-wide from a committee workspace appear here.
                                    </p>
                                </div>
                            ) : (
                                <div className="divide-y divide-[color:var(--border)]">
                                    {paginatedSharedFiles.map((file) => (
                                        <div key={file.id} className="py-2.5 flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div className="w-8 h-8 rounded-[6px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] flex items-center justify-center text-emerald-600 shrink-0">
                                                    <Paperclip className="w-4 h-4" />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <p className="text-sm font-semibold text-[color:var(--text)] truncate">
                                                            {file.original_name}
                                                        </p>
                                                        {file.committee_name && (
                                                            <Badge variant="soft">{file.committee_name}</Badge>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                                        {file.file_size_formatted || formatFileSize(file.file_size)}
                                                        {file.uploader_name ? ` · ${file.uploader_name}` : ''}
                                                        {file.shared_at ? ` · ${file.shared_at}` : ''}
                                                    </p>
                                                    {file.remarks && (
                                                        <p className="text-[0.6875rem] text-slate-500 dark:text-slate-400 italic mt-0.5">
                                                            {file.remarks}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>

                                            <a
                                                href={file.download_url}
                                                download={file.original_name}
                                                className="shrink-0"
                                            >
                                                <Button variant="outline" size="sm" className="cursor-pointer">
                                                    <Download className="w-3.5 h-3.5" />
                                                </Button>
                                            </a>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {totalSharedFiles > 0 && (
                                <div className="pt-2.5 border-t border-[color:var(--border)] w-full">
                                    <Pagination
                                        compact
                                        currentPage={safeSharedFilesPage}
                                        totalPages={totalSharedFilesPages}
                                        totalItems={totalSharedFiles}
                                        pageSize={sharedFilesPageSize}
                                        onPageChange={setSharedFilesPage}
                                        onPageSizeChange={(newSize) => {
                                            setSharedFilesPageSize(newSize);
                                            setSharedFilesPage(1);
                                        }}
                                        pageSizeOptions={[5, 10, 25]}
                                    />
                                </div>
                            )}
                        </Card>
                    </div>
                )}

                {/* ── TAB: GANTT ── */}
                {effectiveTab === 'gantt' && canViewGantt && (
                    <div className="space-y-4">
                        <GanttTimeline timeline={timelineData} />
                    </div>
                )}

                {/* ── TAB: CALENDAR ── */}
                {effectiveTab === 'calendar' && (
                    <WorkspaceCalendarPanel
                        events={calendarEvents}
                        emptyTitle="No event deadlines scheduled for this day."
                    />
                )}

                {/* ── TAB: COMMITTEES ── */}
                {effectiveTab === 'committees' && (() => {
                    const inlineAddCommitteeCard = canCreateCommittee && (
                        isInlineAddingCommittee ? (
                            <form
                                onSubmit={handleCreateCommitteeSubmit}
                                className="rounded-[12px] border-2 border-slate-800 dark:border-slate-400 bg-[color:var(--card)] p-4 space-y-2.5 shadow-sm flex flex-col justify-between self-start"
                            >
                                <div className="space-y-2.5">
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="text"
                                            value={committeeData.name}
                                            onChange={(e) => setCommitteeData('name', e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Escape') {
                                                    setIsInlineAddingCommittee(false);
                                                    resetCommitteeForm();
                                                    clearCommitteeErrors();
                                                }
                                            }}
                                            placeholder="Committee Name..."
                                            autoFocus
                                            required
                                            className="itask-borderless-input flex-1 min-w-0 bg-transparent text-[0.9375rem] font-semibold text-[color:var(--text)] placeholder:text-slate-400 dark:placeholder:text-slate-500"
                                        />
                                        <button
                                            type="submit"
                                            disabled={committeeProcessing || !committeeData.name.trim()}
                                            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
                                                committeeData.name.trim()
                                                    ? 'bg-[color:var(--primary)] text-white hover:opacity-90'
                                                    : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                                            }`}
                                        >
                                            {committeeProcessing ? 'Saving...' : 'Save ↵'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setIsInlineAddingCommittee(false);
                                                resetCommitteeForm();
                                                clearCommitteeErrors();
                                            }}
                                            aria-label="Cancel add committee"
                                            className="p-1 rounded text-slate-400 hover:text-[color:var(--text)] cursor-pointer shrink-0"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                    <InputError message={committeeErrors.name} />

                                    <div className="space-y-1.5 text-sm">
                                        {isLeader && (
                                            <>
                                                <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                                                    <UserCheck className="w-4 h-4 shrink-0" />
                                                    <select
                                                        aria-label="Committee Chairperson"
                                                        value={committeeData.user_id}
                                                        onChange={(e) => setCommitteeData('user_id', e.target.value)}
                                                        className="itask-borderless-input w-full bg-transparent text-sm text-[color:var(--text)] cursor-pointer truncate"
                                                    >
                                                        <option value="">Add chairperson</option>
                                                        {committeeCandidates.map((c) => (
                                                            <option
                                                                key={c.id}
                                                                value={c.id}
                                                                disabled={String(c.id) === String(committeeData.co_chair_id)}
                                                            >
                                                                {c.name}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <InputError message={committeeErrors.user_id} />

                                                <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                                                    <Users className="w-4 h-4 shrink-0" />
                                                    <select
                                                        aria-label="Committee Co-Chair"
                                                        value={committeeData.co_chair_id}
                                                        onChange={(e) => setCommitteeData('co_chair_id', e.target.value)}
                                                        className="itask-borderless-input w-full bg-transparent text-sm text-[color:var(--text)] cursor-pointer truncate"
                                                    >
                                                        <option value="">Add co-chair</option>
                                                        {committeeCandidates.map((c) => (
                                                            <option
                                                                key={c.id}
                                                                value={c.id}
                                                                disabled={String(c.id) === String(committeeData.user_id)}
                                                            >
                                                                {c.name}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <InputError message={committeeErrors.co_chair_id} />
                                            </>
                                        )}

                                        <div className="flex items-start gap-2 text-slate-500 dark:text-slate-400 pt-0.5">
                                            <FileText className="w-4 h-4 shrink-0 mt-0.5" />
                                            <textarea
                                                rows={1}
                                                value={committeeData.description}
                                                onChange={(e) => {
                                                    setCommitteeData('description', e.target.value);
                                                    e.currentTarget.style.height = 'auto';
                                                    e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                                                }}
                                                placeholder="Add scope or description..."
                                                className="itask-borderless-input w-full bg-transparent text-sm text-[color:var(--text)] placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none overflow-hidden leading-relaxed"
                                            />
                                        </div>
                                        <InputError message={committeeErrors.description} />
                                    </div>
                                </div>
                            </form>
                        ) : (
                            <button
                                type="button"
                                onClick={() => {
                                    resetCommitteeForm();
                                    clearCommitteeErrors();
                                    setIsInlineAddingCommittee(true);
                                }}
                                className="rounded-[12px] border border-dashed border-[color:var(--border-strong)] hover:border-[color:var(--primary)] bg-[color:var(--card)]/40 hover:bg-[color:var(--card)] p-4 flex items-center justify-center gap-2 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-[color:var(--primary)] transition-colors cursor-pointer min-h-[124px]"
                            >
                                <Plus className="w-4 h-4" />
                                <span>Add Committee</span>
                            </button>
                        )
                    );

                    return (
                        <div className="space-y-4">
                            {/* Compact ClickUp-style Progress Filter Bar */}
                            {scopedCommittees.length > 0 && (
                                <div className="flex items-center justify-between gap-2">
                                    <FilterPopover
                                        label="Filter"
                                        onReset={() => {
                                            setCommitteeProgressFilter([]);
                                            setCommitteeRoleFilter([]);
                                            setCommitteeProgressSort('all');
                                        }}
                                        groups={[
                                            ...(committeeRoleFilterGroup.options.length > 0 ? [committeeRoleFilterGroup] : []),
                                            committeeProgressFilterGroup,
                                            committeeProgressSortGroup,
                                        ]}
                                    />
                                </div>
                            )}

                            {scopedCommittees.length === 0 && !canCreateCommittee ? (
                                <EmptyState
                                    title="No committees established"
                                    description="Organize your event into functional committees headed by designated Committee Chairs."
                                />
                            ) : visibleCommittees.length === 0 && !canCreateCommittee ? (
                                <Card padding="none" className="p-6 text-center space-y-2">
                                    <p className="text-sm font-semibold text-[color:var(--text)]">No committees match this filter</p>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setCommitteeProgressFilter([]);
                                            setCommitteeRoleFilter([]);
                                            setCommitteeProgressSort('all');
                                        }}
                                        className="text-sm font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                                    >
                                        Show all committees
                                    </button>
                                </Card>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {inlineAddCommitteeCard}

                                    {visibleCommittees.map((comm) => {
                                        const canViewComm = comm.can?.view !== false;
                                        const cStyles = getProgressBarGradient(comm.progress, comm.progress >= 100);
                                        const roleMeta =
                                            comm.myRole === 'Committee Chair'
                                                ? {
                                                      label: 'Committee Chair',
                                                      accent: 'border-l-[3px] border-l-emerald-500',
                                                      pill: 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50',
                                                      dot: 'bg-emerald-500',
                                                  }
                                                : comm.myRole === 'Co-Chair'
                                                    ? {
                                                          label: 'Co-Chair',
                                                          accent: 'border-l-[3px] border-l-amber-500',
                                                          pill: 'bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50',
                                                          dot: 'bg-amber-500',
                                                      }
                                                    : comm.myRole === 'Member'
                                                        ? {
                                                              label: 'Member',
                                                              accent: 'border-l-[3px] border-l-sky-500',
                                                              pill: 'bg-sky-50 dark:bg-sky-950/35 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/50',
                                                              dot: 'bg-sky-500',
                                                          }
                                                        : null;
                                        const cardInner = (
                                            <Card
                                                padding="none"
                                                className={`p-4 space-y-2.5 h-full flex flex-col justify-between transition-colors ${
                                                    roleMeta ? roleMeta.accent : ''
                                                } ${
                                                    canViewComm
                                                        ? 'hover:border-[color:var(--primary)] cursor-pointer'
                                                        : 'opacity-90'
                                                }`}
                                            >
                                                <div className="space-y-2">
                                                    <div className="flex items-start justify-between gap-2">
                                                        <h3
                                                            className={`text-base font-bold text-[color:var(--text)] truncate transition-colors ${
                                                                canViewComm ? 'group-hover:text-[color:var(--primary)]' : ''
                                                            }`}
                                                        >
                                                            {comm.name}
                                                        </h3>
                                                        <span className="text-sm font-bold text-[color:var(--text)] tabular-nums shrink-0">
                                                            {comm.progress}%
                                                        </span>
                                                    </div>

                                                    <div className="w-full h-1.5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden p-0">
                                                        <div
                                                            className={`h-full rounded-full transition-all duration-300 ${cStyles.barGradient}`}
                                                            style={{ width: `${comm.progress > 0 ? Math.max(3, comm.progress) : 0}%` }}
                                                        />
                                                    </div>

                                                    {canViewComm ? (
                                                        <>
                                                            {comm.description && (
                                                                <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-2">
                                                                    {comm.description}
                                                                </p>
                                                            )}

                                                            <div className="text-sm text-slate-500 dark:text-slate-400 space-y-1">
                                                                <p>Committee Chair: <span className="font-semibold text-[color:var(--text)]">{comm.leadName || 'Unassigned'}</span></p>
                                                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                                                    <span>
                                                                        {comm.membersCount} {comm.membersCount === 1 ? 'member' : 'members'} · {comm.activitiesCount} {comm.activitiesCount === 1 ? 'deliverable' : 'deliverables'}
                                                                    </span>
                                                                    {roleMeta && (
                                                                        <span
                                                                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold border shrink-0 ${roleMeta.pill}`}
                                                                        >
                                                                            <span className={`w-1.5 h-1.5 rounded-full ${roleMeta.dot}`} />
                                                                            <span>{roleMeta.label}</span>
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </>
                                                    ) : (
                                                        <div className="space-y-2 pt-1">
                                                            <div className="flex items-center justify-between gap-2">
                                                                <Badge variant={comm.generalStatus === 'Completed' ? 'accent' : 'soft'}>
                                                                    {comm.generalStatus === 'To Do' ? 'Not Started' : comm.generalStatus || 'In Progress'}
                                                                </Badge>
                                                                <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                                                                    <Lock className="w-3.5 h-3.5 shrink-0" />
                                                                    Summary only
                                                                </span>
                                                            </div>
                                                            <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                                                                Restricted to assigned committee members
                                                            </p>
                                                        </div>
                                                    )}
                                                </div>
                                            </Card>
                                        );

                                        return canViewComm ? (
                                            <Link
                                                key={comm.id}
                                                href={`/projects/${initialProject.id}/committees/${comm.id}`}
                                                className="group block rounded-[12px] h-full"
                                            >
                                                {cardInner}
                                            </Link>
                                        ) : (
                                            <div key={comm.id} className="h-full">
                                                {cardInner}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    );
                })()}

                {/* ── TAB: MEMBERS (Chairperson-level task & progress tracker) ── */}
                {effectiveTab === 'members' && canViewMembers && (
                    <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
                                <div className="relative flex-1 min-w-[220px] max-w-md">
                                    <Search className="w-4 h-4 text-[color:var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                        type="text"
                                        value={memberSearch}
                                        onChange={(e) => setMemberSearch(e.target.value)}
                                        placeholder="Search member, role, committee, or task..."
                                        aria-label="Search members"
                                        className="w-full h-9 pl-9 pr-8 rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-sm text-[color:var(--text)] placeholder:text-[color:var(--muted)] focus:outline-none focus:border-[color:var(--primary)] transition-colors"
                                    />
                                    {memberSearch && (
                                        <button
                                            type="button"
                                            onClick={() => setMemberSearch('')}
                                            aria-label="Clear member search"
                                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>

                                {allMemberOverview.length > 0 && (
                                    <FilterPopover
                                        label="Filter"
                                        onReset={() => {
                                            setMemberProgressFilter([]);
                                            setMemberProgressSort('all');
                                            setMemberAssignmentFilter([]);
                                        }}
                                        groups={[memberProgressFilterGroup, memberProgressSortGroup, memberAssignmentFilterGroup]}
                                    />
                                )}

                                {expandableVisibleMemberIds.length > 0 && (
                                    <div
                                        role="group"
                                        aria-label="Expand or collapse member tasks"
                                        className="inline-flex items-center rounded-[8px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] p-0.5 shrink-0"
                                    >
                                        <button
                                            type="button"
                                            onClick={expandAllMembers}
                                            className={`px-2.5 py-1 text-xs font-medium rounded-[6px] transition-colors cursor-pointer ${
                                                areAllVisibleMembersExpanded
                                                    ? 'bg-[color:var(--card)] text-[color:var(--text)] shadow-xs'
                                                    : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                            }`}
                                        >
                                            Expand All
                                        </button>
                                        <button
                                            type="button"
                                            onClick={collapseAllMembers}
                                            className={`px-2.5 py-1 text-xs font-medium rounded-[6px] transition-colors cursor-pointer ${
                                                areAllVisibleMembersCollapsed
                                                    ? 'bg-[color:var(--card)] text-[color:var(--text)] shadow-xs'
                                                    : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                            }`}
                                        >
                                            Collapse All
                                        </button>
                                    </div>
                                )}
                            </div>

                            <span className="text-xs font-medium text-[color:var(--muted)] shrink-0">
                                Showing {visibleMembers.length} of {allMemberOverview.length}{' '}
                                {allMemberOverview.length === 1 ? 'member' : 'members'}
                            </span>
                        </div>

                        {allMemberOverview.length === 0 ? (
                            <EmptyState
                                icon={<Users className="w-6 h-6" />}
                                title="No members in this event yet"
                                description="Assign Committee Chairs and members inside committees to track their assigned tasks and progress."
                            />
                        ) : visibleMembers.length === 0 ? (
                            <Card padding="none" className="p-6 text-center space-y-2">
                                <p className="text-sm font-semibold text-[color:var(--text)]">
                                    No members match your search or progress filter
                                </p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setMemberSearch('');
                                        setMemberProgressFilter([]);
                                        setMemberProgressSort('all');
                                        setMemberAssignmentFilter([]);
                                    }}
                                    className="text-sm font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                                >
                                    Reset filters
                                </button>
                            </Card>
                        ) : (
                            <Card padding="none" className="divide-y divide-[color:var(--border)] overflow-hidden">
                                {visibleMembers.map((member) => {
                                    const hasTasks = member.tasks.length > 0;
                                    const isExpanded = hasTasks && expandedMemberIds.has(member.id);
                                    const mComplete = hasTasks && member.progress >= 100;
                                    const mStyles = getProgressBarGradient(member.progress, mComplete);

                                    return (
                                        <div key={member.id}>
                                            <div className="px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[color:var(--soft-surface)]/35 transition-colors">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    {hasTasks ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleMemberExpanded(member.id)}
                                                            aria-label={isExpanded ? `Collapse tasks for ${member.name}` : `Expand tasks for ${member.name}`}
                                                            className="w-6 h-6 rounded-[6px] hover:bg-[color:var(--soft-surface)] flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors shrink-0 cursor-pointer"
                                                        >
                                                            {isExpanded ? (
                                                                <ChevronDown className="w-4 h-4" />
                                                            ) : (
                                                                <ChevronRight className="w-4 h-4" />
                                                            )}
                                                        </button>
                                                    ) : (
                                                        <span className="w-6 shrink-0" />
                                                    )}

                                                    {member.avatar_url ? (
                                                        <img
                                                            src={member.avatar_url}
                                                            alt={member.name}
                                                            className="w-9 h-9 rounded-full object-cover border border-[color:var(--border)] shrink-0"
                                                        />
                                                    ) : (
                                                        <div className="w-9 h-9 rounded-full bg-[color:var(--primary)]/12 text-[color:var(--primary)] border border-[color:var(--primary)]/20 flex items-center justify-center text-xs font-bold shrink-0">
                                                            {getInitials(member.name)}
                                                        </div>
                                                    )}

                                                    <div className="min-w-0 space-y-0.5">
                                                        <Link
                                                            href={`/users/${member.id}`}
                                                            className="text-sm font-semibold text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors block truncate"
                                                        >
                                                            {member.name}
                                                        </Link>
                                                        <p className="text-xs text-[color:var(--muted)] truncate">
                                                            {member.roles.length > 0
                                                                ? member.roles.join(' · ')
                                                                : member.email}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-3 sm:gap-4 pl-9 sm:pl-0 shrink-0">
                                                    <span className="text-xs font-medium text-[color:var(--muted)] whitespace-nowrap">
                                                        {hasTasks
                                                            ? `${member.completed_tasks}/${member.total_tasks} ${member.total_tasks === 1 ? 'task' : 'tasks'}`
                                                            : 'No tasks'}
                                                    </span>

                                                    <div className="flex items-center gap-2">
                                                        <div className="w-24 h-1.5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden">
                                                            <div
                                                                className={`h-full rounded-full transition-all duration-300 ${mStyles.barGradient}`}
                                                                style={{ width: `${member.progress > 0 ? Math.max(4, member.progress) : 0}%` }}
                                                            />
                                                        </div>
                                                        <span className="text-xs font-bold text-[color:var(--text)] w-9 text-right shrink-0">
                                                            {member.progress}%
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>

                                            {isExpanded && (
                                                <div className="divide-y divide-[color:var(--border)] bg-[color:var(--soft-surface)]/25 border-t border-[color:var(--border)] pl-14 pr-4 sm:pr-5">
                                                    {member.tasks.map((task) => {
                                                        const tComplete = task.status === 'Completed';
                                                        const tStyles = getProgressBarGradient(task.progress, tComplete);
                                                        return (
                                                            <div
                                                                key={`${member.id}-${task.id}`}
                                                                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                                            >
                                                                <div className="min-w-0 space-y-0.5">
                                                                    <div className="flex items-center gap-2 flex-wrap">
                                                                        <Link
                                                                            href={task.url}
                                                                            className="text-sm font-medium text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors truncate"
                                                                        >
                                                                            {task.title}
                                                                        </Link>
                                                                        {task.status && task.status !== 'To Do' && (
                                                                            <Badge
                                                                                variant={
                                                                                    tComplete
                                                                                        ? 'success'
                                                                                        : task.status === 'Returned'
                                                                                            ? 'danger'
                                                                                            : task.status === 'Under Review'
                                                                                                ? 'warning'
                                                                                                : 'primary'
                                                                                }
                                                                            >
                                                                                {task.status}
                                                                            </Badge>
                                                                        )}
                                                                    </div>
                                                                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[color:var(--muted)]">
                                                                        <span>{task.committee_name}</span>
                                                                        <span>·</span>
                                                                        <span>Deliverable: {task.activity_title}</span>
                                                                        {task.due_date && (
                                                                            <>
                                                                                <span>·</span>
                                                                                <span>Due {task.due_date}</span>
                                                                            </>
                                                                        )}
                                                                        {task.checklist_total > 0 && (
                                                                            <>
                                                                                <span>·</span>
                                                                                <span>
                                                                                    {task.checklist_completed}/{task.checklist_total} checklist
                                                                                </span>
                                                                            </>
                                                                        )}
                                                                    </div>
                                                                </div>

                                                                <div className="flex items-center gap-2 shrink-0">
                                                                    <div className="w-16 h-1.5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden">
                                                                        <div
                                                                            className={`h-full rounded-full ${tStyles.barGradient}`}
                                                                            style={{ width: `${task.progress > 0 ? Math.max(4, task.progress) : 0}%` }}
                                                                        />
                                                                    </div>
                                                                    <span className="text-xs font-semibold text-[color:var(--muted)] w-9 text-right">
                                                                        {task.progress}%
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </Card>
                        )}
                    </div>
                )}
                </div>
            </div>

            {/* ══ MODALS (Edit Project, Archive, Create Committee, Upload Document) ══ */}
            <Modal
                isOpen={isEditModalOpen}
                onClose={() => !editProcessing && setIsEditModalOpen(false)}
                title="Edit event details"
                maxWidth="md"
            >
                <form onSubmit={handleEditSubmit} className="space-y-4">
                    <FormField
                        label="Event title"
                        name="title"
                        value={editData.title}
                        onChange={(e) => setEditData('title', e.target.value)}
                        error={editErrors.title}
                        required
                    />

                    <div>
                        <Label>Description</Label>
                        <textarea
                            rows={3}
                            value={editData.description}
                            onChange={(e) => setEditData('description', e.target.value)}
                            className="w-full mt-1 p-2 text-sm bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px]"
                        />
                        <InputError message={editErrors.description} />
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setIsEditModalOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            isLoading={editProcessing}
                        >
                            Save changes
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Archive Confirmation Modal */}
            <Modal
                isOpen={isArchiveModalOpen}
                onClose={() => !archiveProcessing && setIsArchiveModalOpen(false)}
                title="Archive event"
                maxWidth="sm"
            >
                <div className="space-y-4">
                    <p className="text-sm text-[color:var(--muted)]">
                        Are you sure you want to archive <strong>{initialProject.title}</strong>? All deliverables and records will remain preserved for audit.
                    </p>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setIsArchiveModalOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="danger"
                            isLoading={archiveProcessing}
                            onClick={handleArchiveConfirm}
                        >
                            Archive
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* Delete Event Confirmation Modal */}
            <DeleteEventModal
                isOpen={isDeleteModalOpen}
                onClose={() => setIsDeleteModalOpen(false)}
                event={initialProject}
            />

            {/* ── Transfer Chairperson Modal (FR15) ── */}
            <Modal
                isOpen={isTransferModalOpen}
                onClose={() => !isTransferSubmitting && setIsTransferModalOpen(false)}
                title="Transfer Chairperson Designation"
                maxWidth="md"
            >
                <form onSubmit={handleInitiateTransfer} className="space-y-4 pt-1">
                    <p className="text-[0.8125rem] text-[color:var(--muted)] leading-relaxed">
                        Transfer event leadership to an eligible registered user. You will retain full Chairperson authority until the recipient explicitly accepts the invitation.
                    </p>

                    {transferError && (
                        <div className="p-3 text-[0.8125rem] rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400">
                            {transferError}
                        </div>
                    )}

                    <div className="space-y-1">
                        <Label htmlFor="transfer-recipient-select">Select New Chairperson</Label>
                        <select
                            id="transfer-recipient-select"
                            value={transferRecipientId}
                            onChange={(e) => setTransferRecipientId(e.target.value)}
                            className="w-full px-3 py-2 text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] rounded-md shadow-xs focus:outline-none focus:border-[color:var(--primary)] text-[color:var(--text)] cursor-pointer"
                            required
                        >
                            <option value="">-- Choose a registered user --</option>
                            {(initialProject.transferCandidates || []).map((u) => (
                                <option key={u.id} value={u.id}>
                                    {u.name} ({u.email})
                                </option>
                            ))}
                        </select>
                        <p className="text-[0.6875rem] text-[color:var(--muted)] mt-1">
                            Only registered accounts with verified institutional emails are eligible.
                        </p>
                    </div>

                    <div className="space-y-1">
                        <Label htmlFor="transfer-reason-input">Reason / Remarks (Optional)</Label>
                        <textarea
                            id="transfer-reason-input"
                            value={transferReason}
                            onChange={(e) => setTransferReason(e.target.value)}
                            placeholder="e.g. As appointed in University Special Order No. 755, s. 2025..."
                            rows={3}
                            className="w-full px-3 py-2 text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] rounded-md shadow-xs focus:outline-none focus:border-[color:var(--primary)] text-[color:var(--text)] resize-none"
                        />
                    </div>

                    <div className="p-3 text-xs rounded-lg bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--muted)] space-y-1">
                        <p className="font-semibold text-[color:var(--text)]">Governance & Access Note:</p>
                        <p>• You retain all Chairperson permissions until the recipient accepts.</p>
                        <p>• Any specific committee roles you hold (Committee Chair, Co-Chair, Member) remain preserved.</p>
                        <p>• The transfer does not alter historical audit logs or accreditation records.</p>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <Button
                            type="button"
                            variant="secondary"
                            disabled={isTransferSubmitting}
                            onClick={() => setIsTransferModalOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            disabled={isTransferSubmitting || !transferRecipientId}
                            isLoading={isTransferSubmitting}
                            className="bg-blue-600 hover:bg-blue-700 text-white"
                        >
                            Send Transfer Invitation
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* ── Create Deliverable Modal ── */}
            <Modal
                isOpen={isCreateDeliverableModalOpen}
                onClose={() => !deliverableProcessing && setIsCreateDeliverableModalOpen(false)}
                title="Create Event Deliverable"
                description={`Establish a key deliverable under a committee for ${initialProject.title}.`}
                maxWidth="md"
            >
                <form onSubmit={handleCreateDeliverableSubmit} className="space-y-4 pt-1">
                    {/* Committee Selection */}
                    <div>
                        <Label htmlFor="create-deliverable-committee" required>Target Committee</Label>
                        {eligibleCommitteesForDeliverable.length === 0 ? (
                            <div className="p-3 text-[0.8125rem] text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-md">
                                No active committees available where you have permission to create deliverables.
                            </div>
                        ) : (
                            <select
                                id="create-deliverable-committee"
                                value={deliverableData.committee_id || eligibleCommitteesForDeliverable[0]?.id || ''}
                                onChange={(e) => setDeliverableData('committee_id', e.target.value)}
                                className="w-full mt-1.5 py-2 px-3 text-sm bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2 transition-colors cursor-pointer"
                                required
                            >
                                {eligibleCommitteesForDeliverable.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        )}
                        <InputError message={deliverableErrors.committee_id} />
                    </div>

                    {/* Title */}
                    <FormField
                        label="Deliverable Title"
                        id="create-deliverable-title"
                        name="title"
                        value={deliverableData.title}
                        onChange={(e) => setDeliverableData('title', e.target.value)}
                        error={deliverableErrors.title}
                        required
                        placeholder="e.g. Program Schedule & Venue Layout"
                        disabled={deliverableProcessing}
                        autoFocus
                    />

                    {/* Description */}
                    <div>
                        <Label htmlFor="create-deliverable-description">Description (Optional)</Label>
                        <textarea
                            id="create-deliverable-description"
                            name="description"
                            rows={3}
                            value={deliverableData.description}
                            onChange={(e) => setDeliverableData('description', e.target.value)}
                            className="w-full mt-1.5 p-2 text-sm bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] placeholder:text-[color:var(--muted)]"
                            placeholder="Describe the scope, objectives, or key outputs of this deliverable..."
                            disabled={deliverableProcessing}
                        />
                        <InputError message={deliverableErrors.description} />
                    </div>

                    {/* Dates */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <FormField
                            label="Start Date (Optional)"
                            id="create-deliverable-start-date"
                            type="date"
                            value={deliverableData.start_date}
                            onChange={(e) => setDeliverableData('start_date', e.target.value)}
                            error={deliverableErrors.start_date}
                            disabled={deliverableProcessing}
                        />

                        <FormField
                            label="Target Due Date (Optional)"
                            id="create-deliverable-due-date"
                            type="date"
                            value={deliverableData.due_date}
                            onChange={(e) => setDeliverableData('due_date', e.target.value)}
                            error={deliverableErrors.due_date}
                            disabled={deliverableProcessing}
                        />
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[color:var(--border)]">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setIsCreateDeliverableModalOpen(false)}
                            disabled={deliverableProcessing}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            isLoading={deliverableProcessing}
                            disabled={deliverableProcessing || eligibleCommitteesForDeliverable.length === 0}
                        >
                            Create Deliverable
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* ── Manage Event Members & Co-Chairs Modal ── */}
            <Modal
                isOpen={isMembersModalOpen}
                onClose={() => !memberProcessing && !coChairProcessing && setIsMembersModalOpen(false)}
                title="Event Members & Co-Chairs"
                maxWidth="lg"
            >
                <div className="space-y-5">
                    <p className="text-[0.8125rem] text-[color:var(--muted)] leading-relaxed">
                        Monitor and manage event participants, designate Event Co-Chairs, and add new members in one place.
                    </p>

                    {/* Current Event Participants (including Event Co-Chairs) */}
                    <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-[color:var(--muted)]">
                                Current Participants ({allEventParticipants.length})
                            </h4>
                            {(initialProject.eventCoChairs || []).length > 0 && (
                                <span className="text-[0.6875rem] font-semibold text-amber-700 dark:text-amber-400">
                                    {(initialProject.eventCoChairs || []).length} Event Co-Chair{(initialProject.eventCoChairs || []).length === 1 ? '' : 's'}
                                </span>
                            )}
                        </div>

                        {allEventParticipants.length === 0 ? (
                            <div className="p-3.5 rounded-lg border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)] text-center text-xs text-[color:var(--muted)]">
                                No members assigned to this event yet.
                            </div>
                        ) : (
                            <div className="max-h-56 overflow-y-auto divide-y divide-[color:var(--border)] border border-[color:var(--border)] rounded-lg">
                                {allEventParticipants.map((p) => (
                                    <div
                                        key={p.id}
                                        className="px-3 py-2.5 flex items-center justify-between gap-2 bg-[color:var(--card)] hover:bg-[color:var(--soft-surface)] transition-colors text-xs"
                                    >
                                        <div className="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap">
                                            <Link
                                                href={`/users/${p.id}`}
                                                className="font-semibold text-[color:var(--text)] hover:text-[color:var(--primary)] hover:underline truncate"
                                            >
                                                {p.name}
                                            </Link>
                                            <span className={`text-[0.625rem] px-2 py-0.5 rounded-full font-semibold border ${p.badgeColor}`}>
                                                {p.roleLabel}
                                            </span>
                                            {p.secondaryRoleLabel && (
                                                <span className={`text-[0.625rem] px-2 py-0.5 rounded-full font-semibold border ${p.secondaryBadgeColor || ''}`}>
                                                    {p.secondaryRoleLabel}
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                            {initialProject.can?.designateCoChair && !p.isLeader && (
                                                p.isCoChair ? (
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        disabled={memberProcessing || coChairProcessing}
                                                        onClick={() => handleRemoveCoChair(p.id)}
                                                        title="Revoke Event Co-Chair designation without removing from event"
                                                        className="text-amber-700 dark:text-amber-400 border-amber-300/70 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-xs"
                                                    >
                                                        Unset Co-Chair
                                                    </Button>
                                                ) : (
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        disabled={memberProcessing || coChairProcessing}
                                                        onClick={() => handleDesignateCoChairForUser(p.id)}
                                                        title="Designate as Event-level Co-Chair"
                                                        className="text-amber-700 dark:text-amber-400 border-amber-300/70 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-xs"
                                                    >
                                                        + Co-Chair
                                                    </Button>
                                                )
                                            )}

                                            {p.canRemove && (
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    disabled={memberProcessing || coChairProcessing}
                                                    onClick={() => handleRemoveMember(p.id)}
                                                    className="text-rose-600 border-rose-200 hover:bg-rose-50 text-xs"
                                                >
                                                    Remove
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Add Members Form (for Overall Chair) */}
                    {isLeader && (
                        <div className="pt-4 border-t border-[color:var(--border)] space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-[color:var(--muted)]">
                                        Add Participants to Event
                                    </h4>
                                    {selectedNewMemberIds.length > 0 && (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-[color:var(--primary)]/10 text-[color:var(--primary)] border border-[color:var(--primary)]/20">
                                            {selectedNewMemberIds.length} selected
                                        </span>
                                    )}
                                </div>
                            </div>

                            {assignablePersonnel.length === 0 ? (
                                <p className="text-xs text-[color:var(--muted)] italic">
                                    All available institutional personnel have already been added to this event.
                                </p>
                            ) : (
                                <form onSubmit={handleAddMember} className="space-y-3">
                                    {/* Searchable Multi-Select Personnel Picker (names only + inline role dropdown per selected person) */}
                                    <div className="border border-[color:var(--border)] rounded-lg overflow-hidden bg-[color:var(--card)]">
                                        <div className="flex items-center gap-2 px-3 py-2 border-b border-[color:var(--border)] bg-[color:var(--soft-surface)]/60">
                                            <Search className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                            <input
                                                type="text"
                                                value={memberSearchQuery}
                                                onChange={(e) => setMemberSearchQuery(e.target.value)}
                                                placeholder="Search personnel by name..."
                                                aria-label="Search personnel by name"
                                                className="itask-borderless-input flex-1 min-w-0 bg-transparent text-xs text-[color:var(--text)] placeholder:text-[color:var(--muted)]"
                                            />
                                            {memberSearchQuery && (
                                                <button
                                                    type="button"
                                                    onClick={() => setMemberSearchQuery('')}
                                                    aria-label="Clear search"
                                                    className="p-0.5 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                                >
                                                    <X className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                            {filteredAssignablePersonnel.length > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const visibleIds = filteredAssignablePersonnel.map((u) => u.id);
                                                        const allVisibleSelected = visibleIds.every(
                                                            (id) => selectedMemberRoles[id] !== undefined
                                                        );
                                                        setSelectedMemberRoles((prev) => {
                                                            const next = { ...prev };
                                                            if (allVisibleSelected) {
                                                                visibleIds.forEach((id) => delete next[id]);
                                                            } else {
                                                                visibleIds.forEach((id) => {
                                                                    if (next[id] === undefined) {
                                                                        next[id] = 'Member';
                                                                    }
                                                                });
                                                            }
                                                            return next;
                                                        });
                                                    }}
                                                    className="text-[0.6875rem] font-semibold text-[color:var(--primary)] hover:underline shrink-0 cursor-pointer pl-2 border-l border-[color:var(--border)]"
                                                >
                                                    {filteredAssignablePersonnel.every(
                                                        (u) => selectedMemberRoles[u.id] !== undefined
                                                    )
                                                        ? 'Unselect all'
                                                        : 'Select all'}
                                                </button>
                                            )}
                                        </div>

                                        {selectedNewMemberUsers.length > 0 && (
                                            <div className="px-3 py-2 border-b border-[color:var(--border)] bg-[color:var(--soft-surface)]/30 flex flex-wrap items-center gap-1.5">
                                                {selectedNewMemberUsers.map((u) => (
                                                    <span
                                                        key={u.id}
                                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.6875rem] font-medium bg-[color:var(--primary)]/10 text-[color:var(--primary)] border border-[color:var(--primary)]/20"
                                                    >
                                                        <span>
                                                            {u.name} · {selectedMemberRoles[u.id] ?? 'Member'}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleNewMemberSelection(u.id)}
                                                            aria-label={`Remove ${u.name}`}
                                                            className="hover:opacity-75 cursor-pointer"
                                                        >
                                                            <X className="w-3 h-3" />
                                                        </button>
                                                    </span>
                                                ))}
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedMemberRoles({})}
                                                    className="text-[0.6875rem] text-[color:var(--muted)] hover:text-[color:var(--text)] underline ml-auto cursor-pointer"
                                                >
                                                    Clear
                                                </button>
                                            </div>
                                        )}

                                        <div className="max-h-52 overflow-y-auto divide-y divide-[color:var(--border)]">
                                            {filteredAssignablePersonnel.length === 0 ? (
                                                <div className="px-3 py-6 text-center text-xs text-[color:var(--muted)]">
                                                    No personnel match &ldquo;{memberSearchQuery}&rdquo;.
                                                </div>
                                            ) : (
                                                filteredAssignablePersonnel.map((u) => {
                                                    const isSelected = selectedMemberRoles[u.id] !== undefined;
                                                    const personRole = selectedMemberRoles[u.id] ?? 'Member';
                                                    return (
                                                        <div
                                                            key={u.id}
                                                            className={`px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors ${
                                                                isSelected
                                                                    ? 'bg-[color:var(--primary)]/8 text-[color:var(--text)]'
                                                                    : 'hover:bg-[color:var(--soft-surface)] text-[color:var(--text)]'
                                                            }`}
                                                        >
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleNewMemberSelection(u.id)}
                                                                className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
                                                            >
                                                                <span
                                                                    className={`w-4 h-4 rounded flex items-center justify-center border transition-colors shrink-0 ${
                                                                        isSelected
                                                                            ? 'bg-[color:var(--primary)] border-[color:var(--primary)] text-white'
                                                                            : 'border-[color:var(--border-strong)] bg-[color:var(--card)]'
                                                                    }`}
                                                                >
                                                                    {isSelected && <Check className="w-3 h-3" />}
                                                                </span>
                                                                <span className="font-medium truncate">{u.name}</span>
                                                            </button>

                                                            {isSelected && (
                                                                <select
                                                                    value={personRole}
                                                                    onChange={(e) =>
                                                                        setNewMemberIndividualRole(
                                                                            u.id,
                                                                            e.target.value as 'Member' | 'Committee Chair' | 'Event Co-Chair'
                                                                        )
                                                                    }
                                                                    aria-label={`Role for ${u.name}`}
                                                                    className="shrink-0 px-2.5 py-1 text-xs bg-[color:var(--card)] border border-[color:var(--border)] rounded-md focus:outline-none focus:border-[color:var(--primary)] text-[color:var(--text)] cursor-pointer"
                                                                >
                                                                    <option value="Member">Member</option>
                                                                    <option value="Committee Chair">Committee Chair</option>
                                                                    {initialProject.can?.designateCoChair && (
                                                                        <option value="Event Co-Chair">Event Co-Chair</option>
                                                                    )}
                                                                </select>
                                                            )}
                                                        </div>
                                                    );
                                                })
                                            )}
                                        </div>
                                    </div>

                                    {memberError && <InputError message={memberError} />}

                                    <div className="flex justify-end gap-2 pt-1">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => setIsMembersModalOpen(false)}
                                            disabled={memberProcessing}
                                        >
                                            Close
                                        </Button>
                                        <Button
                                            type="submit"
                                            variant="primary"
                                            disabled={selectedNewMemberIds.length === 0 || memberProcessing}
                                            isLoading={memberProcessing}
                                        >
                                            {selectedNewMemberIds.length > 1
                                                ? `Add ${selectedNewMemberIds.length} to Event`
                                                : 'Add to Event'}
                                        </Button>
                                    </div>
                                </form>
                            )}
                        </div>
                    )}
                </div>
            </Modal>
        </AppLayout>
    );
}

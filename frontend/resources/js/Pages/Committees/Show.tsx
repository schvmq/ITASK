import React, { useEffect, useMemo, useState } from 'react';
import { Head, Link, useForm, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { PageProps, type ProjectTimelineData } from '@/types';
import { AppLayout } from '@/Layouts/AppLayout';
import { Badge } from '@/Components/Badge';
import { Card } from '@/Components/Card';
import { EmptyState } from '@/Components/EmptyState';
import { Modal } from '@/Components/Modal';
import { FormField } from '@/Components/FormField';
import { Label } from '@/Components/Label';
import { InputError } from '@/Components/InputError';
import { Button } from '@/Components/Button';
import { FilterPopover } from '@/Components/FilterPopover';
import { GanttTimeline } from '@/Components/GanttTimeline';
import { Pagination } from '@/Components/Pagination';
import { WorkspaceCalendarPanel, type WorkspaceCalendarEvent } from '@/Components/WorkspaceCalendarPanel';
import { InlineAssigneePopover } from '@/Components/Tasks/InlineAssigneePopover';
import { SkillRequirementPicker, type SkillCategoryOption } from '@/Components/Skills/SkillRequirementPicker';
import {
    TaskDetailsModal,
    type TaskChecklistItemData,
    type TaskDetailsData,
    type TaskEvidenceItemData,
    type TaskStatus,
} from '@/Components/Tasks/TaskDetailsModal';
import { getProgressBarGradient } from '@/lib/progress';
import {
    buildProgressFilterOptions,
    sortByStatusPriority,
    matchesMultiProgress,
    PROGRESS_SORT_OPTIONS,
    resolveEffectiveProgressSort,
    sortByProgressOrder,
    type ProgressSortOrder,
} from '@/lib/filters';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/Components/ui/dropdown-menu';
import {
    Users,
    UserCheck,
    UserMinus,
    UserPlus,
    UserX,
    ArrowLeft,
    Edit3,
    Trash2,
    Shield,
    FolderOpen,
    AlertTriangle,
    Info,
    Plus,
    X,
    ListTodo,
    LayoutList,
    LayoutGrid,
    Calendar,
    Clock,
    MoreHorizontal,
    Sparkles,
    Flag,
    UploadCloud,
    FileText,
    CheckCircle2,
    Award,
    Search,
    Paperclip,
    Download,
    Share2,
    Lock,
    MessageSquare,
    Send,
    RotateCcw,
    Bell,
} from 'lucide-react';

interface MemberResumeData {
    original_name: string;
    skills: string[];
    certifications: string[];
    eligibility_status: string;
}

interface MemberRecommendation {
    user_id: number;
    name: string;
    email: string;
    has_resume: boolean;
    resume_name?: string;
    suitability_score: number | null;
    eligibility_status: string;
    exclusion_reason?: string | null;
    recommendation_reason: string;
    extracted_skills: string[];
    certifications?: string[];
    is_event_participant?: boolean;
}

interface MemberLlmProvenance {
    requested?: boolean;
    server_reachable?: boolean;
    used?: boolean;
    mode?: string;
    model?: string | null;
    fallback_reason?: string | null;
}

interface MemberItem {
    id: number;
    name: string;
    email: string;
    assigned_at?: string;
    context?: string | null;
    is_event_participant?: boolean;
    other_committees_count?: number;
    tasks_count?: number;
    completed_tasks_count?: number;
    progress?: number;
    is_co_chair?: boolean;
    has_resume?: boolean;
    resume?: MemberResumeData | null;
}

interface StaffItem {
    id: number;
    name: string;
    email: string;
    committee_id?: string | null;
    committee_name?: string | null;
    is_event_co_chair?: boolean;
    tasks_count?: number;
    completed_tasks_count?: number;
    progress?: number;
}

export interface CommitteeActivityItem {
    id: string;
    title: string;
    description: string | null;
    status: string;
    progress?: number;
    start_date?: string | null;
    start_date_raw?: string | null;
    due_date: string | null;
    due_date_raw: string | null;
    tasks_count: number;
    completed_tasks_count: number;
    creator?: {
        id: number;
        name: string;
    } | null;
    assignee_names?: string[];
}

export interface CommitteeData {
    id: string;
    name: string;
    description: string | null;
    progress?: number;
    project: {
        id: string;
        title: string;
        status: string;
    };
    head: StaffItem | null;
    members: MemberItem[];
    coChairs?: Array<{
        id: number;
        name: string;
        email: string;
        designated_at?: string;
    }>;
    is_committee_co_chair?: boolean;
    eligibleCoChairs?: Array<{
        id: number;
        name: string;
        email: string;
    }>;
    activities?: CommitteeActivityItem[];
    can: {
        update: boolean;
        delete: boolean;
        manageMembers: boolean;
        createActivity?: boolean;
        createTask?: boolean;
        designateCoChair?: boolean;
        remindIncompleteTasks?: boolean;
    };
}

export interface CommitteeTaskEvidenceItem {
    id: string;
    task_id: string;
    task_title: string;
    activity_id: string;
    activity_title: string;
    original_name: string;
    file_size: number;
    file_size_formatted: string;
    mime_type: string;
    remarks: string | null;
    uploaded_at: string | null;
    uploader: { id: number; name: string } | null;
    is_shared_event_wide: boolean;
    shared_at?: string | null;
    shared_by?: string | null;
    download_url: string;
    share_url: string;
    can: {
        delete: boolean;
        toggleShare: boolean;
    };
}

export interface CommitteeTaskItem {
    id: string;
    title: string;
    description: string | null;
    status: 'To Do' | 'In Progress' | 'Under Review' | 'Completed' | 'Returned' | string;
    priority: string;
    requires_review: boolean;
    started_at?: string | null;
    started_at_date?: string | null;
    due_date: string | null;
    due_date_raw: string | null;
    is_overdue: boolean;
    is_assigned_to_me: boolean;
    assignee: { id: number; name: string; email: string } | null;
    assignees?: Array<{ id: number; name: string; email: string }>;
    activity: { id: string; title: string };
    checklist_items?: Array<{ id: string; content: string; is_completed: boolean; order: number }>;
    checklist_total: number;
    checklist_completed: number;
    evidences: CommitteeTaskEvidenceItem[];
    can: {
        update: boolean;
        editDetails: boolean;
        assistAssignment: boolean;
        delete: boolean;
        updateStatus: boolean;
        manageChecklist: boolean;
        uploadEvidence: boolean;
        submitReview: boolean;
        withdrawReview?: boolean;
        review: boolean;
        resubmit: boolean;
    };
}

export interface CommitteeChatInfo {
    can_access: boolean;
    id: number | null;
    name: string;
    url: string | null;
    recent_messages: Array<{
        id: string;
        body: string;
        type: string;
        sender_name: string;
        created_at_human?: string | null;
    }>;
}

type CommitteeTabKey = 'tasks' | 'deliverables' | 'gantt' | 'calendar' | 'files' | 'chat' | 'members';

export interface CommitteeShowProps {
    project: {
        id: string;
        title: string;
        status: string;
        role?: string | null;
    };
    committee: CommitteeData;
    committeeRole?: string;
    tasks?: CommitteeTaskItem[];
    eligibleAssignees?: Array<{ id: number; name: string; email: string; is_co_chair?: boolean }>;
    timeline?: ProjectTimelineData | null;
    calendarEvents?: WorkspaceCalendarEvent[];
    committeeFiles?: CommitteeTaskEvidenceItem[];
    committeeChat?: CommitteeChatInfo;
    initialTab?: CommitteeTabKey | string;
    availableMembers: MemberItem[];
    availableStaff: StaffItem[];
    skillCatalog?: SkillCategoryOption[];
}

function formatShortContext(ctx?: string | null): string {
    if (!ctx) return '';
    return ctx
        .replace(/^Already assigned to /i, 'Assigned: ')
        .replace(/^Currently assigned to (\d+) other committees/i, '$1 Committees')
        .replace(/^Event Co-Chair • Already assigned to /i, 'Co-Chair • In: ');
}

export default function CommitteeShow({
    project,
    committee,
    committeeRole = 'Member',
    tasks = [],
    eligibleAssignees = [],
    timeline = null,
    calendarEvents = [],
    committeeFiles = [],
    committeeChat,
    initialTab = 'tasks',
    availableMembers = [],
    availableStaff = [],
    skillCatalog = [],
}: CommitteeShowProps) {
    const pageProps = usePage<PageProps & { flash?: { duplicate_conflict?: any } }>().props;
    const { auth } = pageProps;
    const duplicateConflict = pageProps.flash?.duplicate_conflict ?? null;
    const currentUserId = auth?.user?.id;
    const isPlainMember = committeeRole === 'Member';
    const isCommitteeChairUser = Boolean(currentUserId && committee?.head?.id === currentUserId);
    const canManageCommitteeMembers = Boolean(committee?.can?.manageMembers && isCommitteeChairUser);

    if (!committee) {
        return (
            <AppLayout title="Committee Not Found" subtitle="Committee Workspace">
                <Head title="Committee Not Found — ITASK" />
                <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
                    <div className="w-14 h-14 rounded-full bg-rose-100 dark:bg-rose-950/40 flex items-center justify-center text-rose-600 dark:text-rose-400 mb-4">
                        <AlertTriangle className="w-7 h-7" />
                    </div>
                    <h2 className="text-lg font-bold text-[color:var(--text)]">Committee Not Found</h2>
                    <p className="text-xs text-[color:var(--muted)] max-w-sm mt-2 mb-6 leading-relaxed">
                        This committee could not be found or you do not have permission to view it.
                    </p>
                    <Link
                        href={`/projects/${project?.id ?? ''}`}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white shadow-xs transition-colors bg-[color:var(--primary)] hover:opacity-90"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Back to Event
                    </Link>
                </div>
            </AppLayout>
        );
    }

    // Modal states
    const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
    const [isUnassignStaffModalOpen, setIsUnassignStaffModalOpen] = useState(false);
    const [isRemoveMemberModalOpen, setIsRemoveMemberModalOpen] = useState(false);
    const [isCoChairModalOpen, setIsCoChairModalOpen] = useState(false);
    const [isInlineAddingActivity, setIsInlineAddingActivity] = useState(false);
    const [selectedCoChairUserId, setSelectedCoChairUserId] = useState<string>('');
    const [coChairProcessing, setCoChairProcessing] = useState(false);
    const [coChairError, setCoChairError] = useState<string | null>(null);

    // ClickUp-style Tabs & Task Status Filtering (Comment #2)
    const [activeTab, setActiveTab] = useState<CommitteeTabKey>(() => {
        const valid: CommitteeTabKey[] = ['tasks', 'deliverables', 'gantt', 'calendar', 'files', 'chat', 'members'];
        if (isPlainMember && initialTab === 'gantt') return 'tasks';
        return valid.includes(initialTab as CommitteeTabKey) ? (initialTab as CommitteeTabKey) : 'tasks';
    });
    const [taskStatusFilter, setTaskStatusFilter] = useState<string[]>([]);
    const [taskSearchQuery, setTaskSearchQuery] = useState<string>('');
    const [taskAssigneeFilter, setTaskAssigneeFilter] = useState<string[]>([]);
    const [tasksPage, setTasksPage] = useState(1);
    const [tasksPageSize, setTasksPageSize] = useState(5);
    const [deliverablesViewMode, setDeliverablesViewMode] = useState<'list' | 'cards'>('list');
    const [deliverableStatusFilter, setDeliverableStatusFilter] = useState<string[]>([]);
    const [deliverableProgressFilter, setDeliverableProgressFilter] = useState<string[]>([]);
    const [deliverableProgressSort, setDeliverableProgressSort] = useState<ProgressSortOrder>('all');
    const [deliverablesPage, setDeliverablesPage] = useState(1);
    const [deliverablesPageSize, setDeliverablesPageSize] = useState(5);

    const filteredDeliverables = useMemo(() => {
        const list = (committee?.activities || []).filter((act) => {
            if (deliverableStatusFilter.length > 0 && !deliverableStatusFilter.includes(act.status)) {
                return false;
            }
            if (!matchesMultiProgress(act.progress, deliverableProgressFilter)) {
                return false;
            }
            return true;
        });
        const order = resolveEffectiveProgressSort(deliverableProgressSort, deliverableProgressFilter);
        if (order) {
            return sortByProgressOrder(list, (a) => a.progress, order, (a) => a.title);
        }
        return sortByStatusPriority(list);
    }, [committee?.activities, deliverableStatusFilter, deliverableProgressFilter, deliverableProgressSort]);

    useEffect(() => {
        setDeliverablesPage(1);
    }, [deliverableStatusFilter, deliverableProgressFilter, deliverableProgressSort]);

    useEffect(() => {
        setTasksPage(1);
    }, [taskStatusFilter, taskSearchQuery, taskAssigneeFilter]);

    const totalFilteredDeliverables = filteredDeliverables.length;
    const totalDeliverablesPages = Math.max(1, Math.ceil(totalFilteredDeliverables / deliverablesPageSize));
    const safeDeliverablesPage = Math.min(deliverablesPage, totalDeliverablesPages);
    const paginatedDeliverables = useMemo(() => {
        const start = (safeDeliverablesPage - 1) * deliverablesPageSize;
        return filteredDeliverables.slice(start, start + deliverablesPageSize);
    }, [filteredDeliverables, safeDeliverablesPage, deliverablesPageSize]);

    // ClickUp-style Inline Create Task Card (+ Progressive Disclosure AI/Skill Deliberation)
    const [isInlineAddingTask, setIsInlineAddingTask] = useState(false);
    const [showInlineTaskExtras, setShowInlineTaskExtras] = useState(false);
    const [createTaskActivityId, setCreateTaskActivityId] = useState<string>(() => committee.activities?.[0]?.id ?? '');
    const [createTaskTitle, setCreateTaskTitle] = useState('');
    const [createTaskDescription, setCreateTaskDescription] = useState('');
    const [createTaskDueDate, setCreateTaskDueDate] = useState('');
    const [createTaskPriority, setCreateTaskPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
    const [createTaskAssigneeIds, setCreateTaskAssigneeIds] = useState<number[]>([]);
    const [createTaskRequiresReview, setCreateTaskRequiresReview] = useState(false);
    const [createTaskSkillIds, setCreateTaskSkillIds] = useState<number[]>([]);
    const [createTaskProcessing, setCreateTaskProcessing] = useState(false);
    const [createTaskErrors, setCreateTaskErrors] = useState<Record<string, string>>({});

    // Inline Task Multi-Assignee Popover & Bulk Reminder State
    const [updatingAssigneeTaskId, setUpdatingAssigneeTaskId] = useState<string | null>(null);
    const [bulkRemindProcessing, setBulkRemindProcessing] = useState(false);
    const [bulkReminderFeedback, setBulkReminderFeedback] = useState<{
        type: 'success' | 'info' | 'error';
        message: string;
    } | null>(null);
    const [isRemindModalOpen, setIsRemindModalOpen] = useState(false);
    const [remindScopeMode, setRemindScopeMode] = useState<'deliverables' | 'tasks'>('deliverables');
    const [selectedRemindActivityIds, setSelectedRemindActivityIds] = useState<string[]>([]);
    const [selectedRemindTaskIds, setSelectedRemindTaskIds] = useState<string[]>([]);
    const [remindSearchQuery, setRemindSearchQuery] = useState('');
    const [remindModalError, setRemindModalError] = useState<string | null>(null);

    // Exclusive Committee Chair Review Modal (Approve / Return)
    const [reviewTargetTask, setReviewTargetTask] = useState<CommitteeTaskItem | null>(null);
    const [reviewAction, setReviewAction] = useState<'approve' | 'return'>('approve');
    const [reviewFeedback, setReviewFeedback] = useState('');
    const [reviewProcessing, setReviewProcessing] = useState(false);
    const [reviewError, setReviewError] = useState<string | null>(null);

    // Unified Task Details Modal state (Tasks tab)
    const [viewingTask, setViewingTask] = useState<CommitteeTaskItem | null>(null);
    const [taskModalStatusUpdating, setTaskModalStatusUpdating] = useState(false);
    const [taskModalActionProcessing, setTaskModalActionProcessing] = useState(false);
    const [taskModalChecklistError, setTaskModalChecklistError] = useState<string | null>(null);
    const [taskModalError, setTaskModalError] = useState<string | null>(null);
    const [taskModalSuccess, setTaskModalSuccess] = useState<string | null>(null);

    useEffect(() => {
        if (!viewingTask) return;
        const fresh = tasks.find((t) => String(t.id) === String(viewingTask.id));
        if (fresh) {
            setViewingTask(fresh);
        }
    }, [tasks]);

    // Event-Wide File Sharing Toggle (Section 4)
    const [togglingShareId, setTogglingShareId] = useState<string | null>(null);
    const [shareFeedback, setShareFeedback] = useState<string | null>(null);

    const [deleteProcessing, setDeleteProcessing] = useState(false);
    const [unassignProcessing, setUnassignProcessing] = useState(false);
    const [removeMemberProcessing, setRemoveMemberProcessing] = useState(false);
    const [memberToRemove, setMemberToRemove] = useState<MemberItem | null>(null);

    const handleDesignateCoChair = (userId?: number) => {
        const idToDesignate = userId || (selectedCoChairUserId ? Number(selectedCoChairUserId) : null);
        if (!idToDesignate) return;
        setCoChairProcessing(true);
        setCoChairError(null);
        router.post(
            `/projects/${project.id}/committees/${committee.id}/co-chairs`,
            { user_id: idToDesignate },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setSelectedCoChairUserId('');
                    setCoChairProcessing(false);
                },
                onError: (errs) => {
                    setCoChairProcessing(false);
                    setCoChairError(errs.user_id || 'Failed to designate Co-Chair.');
                },
                onFinish: () => setCoChairProcessing(false),
            }
        );
    };

    const handleRemoveCoChair = (userId: number) => {
        setCoChairProcessing(true);
        router.delete(
            `/projects/${project.id}/committees/${committee.id}/co-chairs/${userId}`,
            {
                preserveScroll: true,
                onFinish: () => setCoChairProcessing(false),
            }
        );
    };

    // AI Screening & Recommendation state
    const [recommendations, setRecommendations] = useState<MemberRecommendation[] | null>(null);
    const [excludedCandidates, setExcludedCandidates] = useState<MemberRecommendation[] | null>(null);
    const [syncedAvailableMembers, setSyncedAvailableMembers] = useState<MemberItem[] | null>(null);
    const [memberSkillIds, setMemberSkillIds] = useState<number[]>([]);
    const [useOllamaForMembers, setUseOllamaForMembers] = useState(false);
    const [memberLlmProvenance, setMemberLlmProvenance] = useState<MemberLlmProvenance | null>(null);
    const [memberNeedsClarification, setMemberNeedsClarification] = useState(false);
    const [memberClarificationMessage, setMemberClarificationMessage] = useState<string | null>(null);
    const [isRecommending, setIsRecommending] = useState(false);
    const [recommendationError, setRecommendationError] = useState<string | null>(null);

    // Resume Upload Modal state
    const [isResumeModalOpen, setIsResumeModalOpen] = useState(false);
    const [userForResume, setUserForResume] = useState<MemberItem | null>(null);
    const [resumeFile, setResumeFile] = useState<File | null>(null);
    const [resumeUploadProcessing, setResumeUploadProcessing] = useState(false);
    const [resumeUploadError, setResumeUploadError] = useState<string | null>(null);
    const [resumeUploadSuccess, setResumeUploadSuccess] = useState<string | null>(null);

    const handleFetchRecommendations = async (overrideSkillIds?: number[] | null) => {
        setIsRecommending(true);
        setRecommendationError(null);
        const idsToSend = overrideSkillIds !== undefined ? overrideSkillIds : null;
        const payload: {
            use_ollama: boolean;
            skill_ids?: number[];
            required_skill_ids?: number[];
        } = {
            use_ollama: useOllamaForMembers,
        };
        if (idsToSend && idsToSend.length > 0) {
            payload.skill_ids = idsToSend;
            payload.required_skill_ids = idsToSend;
        }
        try {
            const res = await axios.post(
                `/projects/${project.id}/committees/${committee.id}/recommend-members`,
                payload,
                { headers: { Accept: 'application/json' } }
            );
            const data = res.data;
            if (data.success) {
                const rawRecs: MemberRecommendation[] = Array.isArray(data.recommendations)
                    ? data.recommendations
                    : [];
                const rawExcluded: MemberRecommendation[] = Array.isArray(data.excluded_candidates)
                    ? data.excluded_candidates
                    : [];
                if (Array.isArray(data.available_members)) {
                    setSyncedAvailableMembers(data.available_members);
                }
                setRecommendations(
                    rawRecs.filter((r) => (r.suitability_score ?? 0) >= 60 && !r.exclusion_reason)
                );
                setExcludedCandidates([
                    ...rawRecs.filter((r) => !((r.suitability_score ?? 0) >= 60 && !r.exclusion_reason)),
                    ...rawExcluded,
                ]);
                if (!idsToSend || idsToSend.length === 0) {
                    const inferredIds = Array.isArray(data.required_skills)
                        ? data.required_skills
                              .map((s: { skill_id?: number; id?: number }) => Number(s.skill_id ?? s.id ?? 0))
                              .filter((id: number) => id > 0)
                        : [];
                    setMemberSkillIds(inferredIds);
                }
                setMemberLlmProvenance(data.llm_provenance ?? null);
                setMemberNeedsClarification(Boolean(data.needs_clarification));
                setMemberClarificationMessage(data.clarification_message ?? null);
            } else {
                setRecommendationError(data.message || 'Unable to generate recommendations.');
            }
        } catch (err: any) {
            const msg = err?.response?.data?.message || err?.message;
            setRecommendationError(msg || 'Error communicating with screening service.');
        } finally {
            setIsRecommending(false);
        }
    };

    const handleClearMatching = () => {
        setRecommendations(null);
        setExcludedCandidates(null);
        setMemberLlmProvenance(null);
        setMemberNeedsClarification(false);
        setMemberClarificationMessage(null);
        setRecommendationError(null);
    };

    const handleOpenUploadResume = (member: MemberItem, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        setUserForResume(member);
        setResumeFile(null);
        setResumeUploadError(null);
        setResumeUploadSuccess(null);
        setIsResumeModalOpen(true);
    };

    const handleUploadResumeSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!userForResume || !resumeFile) return;
        setResumeUploadProcessing(true);
        setResumeUploadError(null);
        setResumeUploadSuccess(null);

        const formData = new FormData();
        formData.append('resume', resumeFile);

        try {
            const csrfToken = (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content;
            const res = await fetch(`/users/${userForResume.id}/resume`, {
                method: 'POST',
                headers: {
                    'X-CSRF-TOKEN': csrfToken || '',
                    'Accept': 'application/json',
                },
                body: formData,
            });
            const data = await res.json();
            if (data.success) {
                setResumeUploadSuccess(`CV for ${userForResume.name} uploaded and analyzed!`);
                setTimeout(() => {
                    setIsResumeModalOpen(false);
                    handleFetchRecommendations();
                }, 1200);
            } else {
                setResumeUploadError(data.message || 'Failed to upload and analyze CV.');
            }
        } catch (err: any) {
            setResumeUploadError(err.message || 'Error uploading file.');
        } finally {
            setResumeUploadProcessing(false);
        }
    };

    // Assign / Change Staff form
    const {
        data: staffData,
        setData: setStaffData,
        post: submitAssignStaff,
        processing: staffProcessing,
        errors: staffErrors,
        reset: resetStaff,
        clearErrors: clearStaffErrors,
    } = useForm({
        user_id: committee.head?.id ? String(committee.head.id) : '',
    });

    // Assign Member form
    const {
        data: assignData,
        setData: setAssignData,
        processing: assignProcessing,
        errors: assignErrors,
        reset: resetAssign,
        clearErrors: clearAssignErrors,
    } = useForm<{ user_id: string; user_ids: number[] }>({
        user_id: '',
        user_ids: [],
    });

    const [memberSearchQuery, setMemberSearchQuery] = useState('');

    // Create Activity form
    const {
        data: activityData,
        setData: setActivityData,
        post: submitCreateActivity,
        processing: activityProcessing,
        errors: activityErrors,
        reset: resetActivityForm,
        clearErrors: clearActivityErrors,
    } = useForm({
        title: '',
        description: '',
        start_date: '',
        due_date: '',
        required_skill_ids: [] as number[],
    });

    // Edit Committee form
    const {
        data: editData,
        setData: setEditData,
        patch: submitEditCommittee,
        processing: editProcessing,
        errors: editErrors,
        clearErrors: clearEditErrors,
    } = useForm({
        name: committee.name,
        description: committee.description ?? '',
        user_id: committee.head?.id ? String(committee.head.id) : '',
    });

    const eligibleMembers = React.useMemo(() => {
        const currentMemberIds = new Set(committee.members.map((cm) => cm.id));
        const seenIds = new Set<number>();
        const merged: MemberItem[] = [];
        const basePool = syncedAvailableMembers ?? availableMembers;

        basePool.forEach((m) => {
            if (!currentMemberIds.has(m.id) && !seenIds.has(m.id)) {
                seenIds.add(m.id);
                merged.push(m);
            }
        });

        [...(recommendations ?? []), ...(excludedCandidates ?? [])].forEach((r) => {
            if (!currentMemberIds.has(r.user_id) && !seenIds.has(r.user_id)) {
                seenIds.add(r.user_id);
                merged.push({
                    id: r.user_id,
                    name: r.name,
                    email: r.email,
                    is_event_participant: r.is_event_participant,
                    has_resume: r.has_resume,
                });
            }
        });

        return merged;
    }, [syncedAvailableMembers, availableMembers, committee.members, recommendations, excludedCandidates]);

    const filteredEligibleMembers = React.useMemo(() => {
        const q = memberSearchQuery.trim().toLowerCase();
        if (!q) return eligibleMembers;
        return eligibleMembers.filter(
            (m) => m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q)
        );
    }, [eligibleMembers, memberSearchQuery]);

    // Ensure best fit candidate always shows up first when recommendations are present;
    // otherwise keep event participants first followed by outside-event system users alphabetically.
    const sortedEligibleMembers = React.useMemo(() => {
        const base = [...filteredEligibleMembers];
        if (!recommendations || recommendations.length === 0) {
            return base.sort((a, b) => {
                const inEventA = a.is_event_participant !== false ? 0 : 1;
                const inEventB = b.is_event_participant !== false ? 0 : 1;
                if (inEventA !== inEventB) {
                    return inEventA - inEventB;
                }
                return a.name.localeCompare(b.name);
            });
        }

        const recMap = new Map<number, MemberRecommendation>();
        (recommendations ?? [])
            .filter((r) => (r.suitability_score ?? 0) >= 60 && !r.exclusion_reason)
            .forEach((r) => recMap.set(r.user_id, r));

        return base.sort((a, b) => {
            const scoreA = recMap.get(a.id)?.suitability_score ?? -1;
            const scoreB = recMap.get(b.id)?.suitability_score ?? -1;

            if (scoreB !== scoreA) {
                return scoreB - scoreA; // Best fit (highest score) shows up first!
            }

            const inEventA = (recMap.get(a.id)?.is_event_participant ?? a.is_event_participant) !== false ? 1 : 0;
            const inEventB = (recMap.get(b.id)?.is_event_participant ?? b.is_event_participant) !== false ? 1 : 0;
            if (inEventB !== inEventA) {
                return inEventB - inEventA;
            }

            const hasResumeA = recMap.get(a.id)?.has_resume ?? a.has_resume;
            const hasResumeB = recMap.get(b.id)?.has_resume ?? b.has_resume;
            if (hasResumeA !== hasResumeB) {
                return hasResumeA ? -1 : 1;
            }

            return a.name.localeCompare(b.name);
        });
    }, [filteredEligibleMembers, recommendations]);

    const handleOpenStaffModal = () => {
        setStaffData('user_id', committee.head?.id ? String(committee.head.id) : '');
        clearStaffErrors();
        setIsStaffModalOpen(true);
    };

    const handleCloseStaffModal = () => {
        if (staffProcessing) return;
        setIsStaffModalOpen(false);
        clearStaffErrors();
        resetStaff();
    };

    const handleAssignStaffSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (staffProcessing) return;
        submitAssignStaff(
            `/projects/${project.id}/committees/${committee.id}/staff`,
            {
                preserveScroll: true,
                onSuccess: () => {
                    setIsStaffModalOpen(false);
                },
            }
        );
    };

    const handleUnassignStaff = () => {
        if (unassignProcessing) return;
        setUnassignProcessing(true);
        router.post(
            `/projects/${project.id}/committees/${committee.id}/staff`,
            { user_id: '' },
            {
                preserveScroll: true,
                onFinish: () => setUnassignProcessing(false),
                onSuccess: () => {
                    setIsUnassignStaffModalOpen(false);
                    setIsStaffModalOpen(false);
                },
            }
        );
    };

    const handleOpenAssignModal = () => {
        resetAssign();
        clearAssignErrors();
        setMemberSearchQuery('');
        setMemberSkillIds([]);
        setRecommendations(null);
        setExcludedCandidates(null);
        setSyncedAvailableMembers(null);
        setMemberLlmProvenance(null);
        setMemberNeedsClarification(false);
        setMemberClarificationMessage(null);
        setRecommendationError(null);
        setIsAssignModalOpen(true);
        router.reload({ only: ['availableMembers', 'committee'] });
    };

    const toggleMemberSelection = (id: number) => {
        const current = assignData.user_ids;
        let next: number[];
        if (current.includes(id)) {
            next = current.filter((x) => x !== id);
        } else {
            next = [...current, id];
        }
        setAssignData((prev) => ({
            ...prev,
            user_ids: next,
            user_id: next.length > 0 ? String(next[0]) : '',
        }));
    };

    const handleDeselectAll = () => {
        setAssignData((prev) => ({
            ...prev,
            user_ids: [],
            user_id: '',
        }));
    };

    const handleAssignMemberSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (assignProcessing) return;

        const payload: { user_ids?: number[]; user_id?: string } = {};
        if (assignData.user_ids.length > 0) {
            payload.user_ids = assignData.user_ids;
        } else if (assignData.user_id) {
            payload.user_id = assignData.user_id;
        } else {
            return;
        }

        router.post(
            `/projects/${project.id}/committees/${committee.id}/members`,
            payload,
            {
                preserveScroll: true,
                onSuccess: () => {
                    setIsAssignModalOpen(false);
                    resetAssign();
                    setMemberSearchQuery('');
                },
            }
        );
    };

    const handleOpenRemoveMemberModal = (member: MemberItem) => {
        setMemberToRemove(member);
        setIsRemoveMemberModalOpen(true);
    };

    const handleCloseRemoveMemberModal = () => {
        if (removeMemberProcessing) return;
        setIsRemoveMemberModalOpen(false);
        setMemberToRemove(null);
    };

    const handleConfirmRemoveMember = () => {
        if (!memberToRemove || removeMemberProcessing) return;
        setRemoveMemberProcessing(true);
        router.delete(
            `/projects/${project.id}/committees/${committee.id}/members/${memberToRemove.id}`,
            {
                preserveScroll: true,
                onFinish: () => {
                    setRemoveMemberProcessing(false);
                    setIsRemoveMemberModalOpen(false);
                    setMemberToRemove(null);
                },
            }
        );
    };

    const staffOptions = React.useMemo(() => {
        const list = [...availableStaff];
        if (committee?.head && !list.some((s) => s.id === committee.head?.id)) {
            list.unshift(committee.head);
        }
        return list;
    }, [availableStaff, committee?.head]);

    const handleOpenEditModal = () => {
        setEditData({
            name: committee.name,
            description: committee.description ?? '',
            user_id: committee.head?.id ? String(committee.head.id) : '',
        });
        clearEditErrors();
        setIsEditModalOpen(true);
    };

    const handleCloseEditModal = () => {
        if (editProcessing) return;
        setIsEditModalOpen(false);
        clearEditErrors();
        setEditData({
            name: committee.name,
            description: committee.description ?? '',
            user_id: committee.head?.id ? String(committee.head.id) : '',
        });
    };

    const handleEditCommitteeSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editProcessing) return;
        submitEditCommittee(
            `/projects/${project.id}/committees/${committee.id}`,
            {
                onSuccess: () => {
                    setIsEditModalOpen(false);
                    clearEditErrors();
                },
            }
        );
    };

    const handleDeleteCommittee = () => {
        if (deleteProcessing) return;
        setDeleteProcessing(true);
        router.delete(`/projects/${project.id}/committees/${committee.id}`, {
            onFinish: () => setDeleteProcessing(false),
            onSuccess: () => {
                setIsDeleteModalOpen(false);
            },
        });
    };

    const handleOpenInlineCreateActivity = () => {
        resetActivityForm();
        clearActivityErrors();
        setActiveTab('deliverables');
        setIsInlineAddingActivity(true);
    };

    const handleCreateActivitySubmit = (e: React.FormEvent) => {
        e.preventDefault();
        submitCreateActivity(
            `/projects/${project.id}/committees/${committee.id}/activities`,
            {
                preserveScroll: true,
                onSuccess: () => {
                    setIsInlineAddingActivity(false);
                    resetActivityForm();
                },
            }
        );
    };

    const getInitials = (name: string) => {
        return name
            .split(' ')
            .filter(Boolean)
            .map((p) => p[0])
            .slice(0, 2)
            .join('')
            .toUpperCase();
    };

    const avatarColors = [
        'bg-rose-100 text-rose-800',
        'bg-emerald-100 text-emerald-800',
        'bg-sky-100 text-sky-800',
        'bg-amber-100 text-amber-800',
        'bg-purple-100 text-purple-800',
        'bg-teal-100 text-teal-800',
        'bg-indigo-100 text-indigo-800',
    ];

    const getAvatarColor = (name: string) => {
        let hash = 0;
        for (let i = 0; i < name.length; i++) {
            hash = name.charCodeAt(i) + ((hash << 5) - hash);
        }
        const index = Math.abs(hash) % avatarColors.length;
        return avatarColors[index];
    };

    const getActivityStatusBadge = (status: string) => {
        switch (status) {
            case 'Completed':
                return 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/40';
            case 'In Progress':
                return 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/40';
            case 'Under Review':
                return 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/40';
            case 'Returned':
            case 'Returned for Revision':
                return 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/40';
            case 'To Do':
            default:
                return 'bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
        }
    };

    const getActivityStatusDot = (status: string) => {
        switch (status) {
            case 'Completed':
                return 'bg-emerald-500';
            case 'In Progress':
                return 'bg-blue-500';
            case 'Under Review':
                return 'bg-amber-500';
            case 'Returned':
            case 'Returned for Revision':
                return 'bg-rose-500';
            case 'To Do':
            default:
                return 'bg-slate-400';
        }
    };

    const taskStatusCounts = useMemo(() => {
        const counts = {
            all: tasks.length,
            'To Do': 0,
            'In Progress': 0,
            'Under Review': 0,
            Returned: 0,
            Completed: 0,
        } as Record<string, number>;

        tasks.forEach((t) => {
            if (counts[t.status] !== undefined) {
                counts[t.status] += 1;
            }
        });
        return counts;
    }, [tasks]);

    const filteredTasks = useMemo(() => {
        const list = tasks.filter((t) => {
            if (taskStatusFilter.length > 0 && !taskStatusFilter.includes(t.status)) {
                return false;
            }
            if (taskAssigneeFilter.length > 0) {
                const wantsUnassigned = taskAssigneeFilter.includes('unassigned');
                const isUnassigned = !t.assignee && (!t.assignees || t.assignees.length === 0);
                const selectedIds = taskAssigneeFilter
                    .filter((v) => v !== 'unassigned')
                    .map((v) => Number(v));
                const matchesUser =
                    selectedIds.length > 0 &&
                    ((t.assignee && selectedIds.includes(t.assignee.id)) ||
                        (t.assignees || []).some((u) => selectedIds.includes(u.id)));
                if (!(wantsUnassigned && isUnassigned) && !matchesUser) {
                    return false;
                }
            }
            if (taskSearchQuery.trim() !== '') {
                const q = taskSearchQuery.toLowerCase();
                const inTitle = t.title.toLowerCase().includes(q);
                const inAct = (t.activity?.title || '').toLowerCase().includes(q);
                if (!inTitle && !inAct) return false;
            }
            return true;
        });
        return sortByStatusPriority(list);
    }, [tasks, taskStatusFilter, taskAssigneeFilter, taskSearchQuery]);

    const totalFilteredTasks = filteredTasks.length;
    const totalTasksPages = Math.max(1, Math.ceil(totalFilteredTasks / tasksPageSize));
    const safeTasksPage = Math.min(tasksPage, totalTasksPages);
    const paginatedTasks = useMemo(() => {
        const start = (safeTasksPage - 1) * tasksPageSize;
        return filteredTasks.slice(start, start + tasksPageSize);
    }, [filteredTasks, safeTasksPage, tasksPageSize]);

    const handleOpenInlineCreateTask = () => {
        setActiveTab('tasks');
        setCreateTaskActivityId(committee.activities?.[0]?.id ?? '');
        setCreateTaskTitle('');
        setCreateTaskDescription('');
        setCreateTaskDueDate('');
        setCreateTaskPriority('Medium');
        setCreateTaskAssigneeIds([]);
        setCreateTaskRequiresReview(false);
        setCreateTaskSkillIds([]);
        setShowInlineTaskExtras(false);
        setCreateTaskErrors({});
        setIsInlineAddingTask(true);
    };

    const handleCreateTaskSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!createTaskActivityId || !createTaskTitle.trim() || createTaskProcessing) return;
        setCreateTaskProcessing(true);
        setCreateTaskErrors({});

        router.post(
            `/projects/${project.id}/committees/${committee.id}/activities/${createTaskActivityId}/tasks`,
            {
                title: createTaskTitle.trim(),
                description: createTaskDescription || null,
                due_date: createTaskDueDate || null,
                priority: createTaskPriority,
                assigned_to: createTaskAssigneeIds[0] ?? null,
                assignee_ids: createTaskAssigneeIds,
                requires_review: createTaskRequiresReview,
                required_skill_ids: createTaskSkillIds,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setIsInlineAddingTask(false);
                    setShowInlineTaskExtras(false);
                    setCreateTaskTitle('');
                    setCreateTaskAssigneeIds([]);
                },
                onError: (errs) => {
                    setCreateTaskErrors(errs as Record<string, string>);
                },
                onFinish: () => setCreateTaskProcessing(false),
            }
        );
    };

    const getTaskReminderRecipients = (t: CommitteeTaskItem) => {
        const raw = t.assignees && t.assignees.length > 0 ? t.assignees : t.assignee ? [t.assignee] : [];
        const unique = new Map<number, { id: number; name: string; email: string }>();
        raw.forEach((u) => {
            if (u && (!currentUserId || Number(u.id) !== Number(currentUserId))) {
                unique.set(Number(u.id), u);
            }
        });
        return Array.from(unique.values());
    };

    const remindableTasks = useMemo(
        () =>
            tasks.filter(
                (t) =>
                    (t.status === 'To Do' || t.status === 'In Progress') &&
                    getTaskReminderRecipients(t).length > 0
            ),
        [tasks, currentUserId]
    );

    const incompleteRemindableCount = remindableTasks.length;

    const remindableDeliverables = useMemo(() => {
        const grouped = new Map<
            string,
            {
                id: string;
                title: string;
                tasks: CommitteeTaskItem[];
                recipientNames: string[];
            }
        >();

        remindableTasks.forEach((t) => {
            const actId = String(t.activity?.id ?? '');
            if (!actId) return;
            if (!grouped.has(actId)) {
                grouped.set(actId, {
                    id: actId,
                    title: t.activity?.title || 'Deliverable',
                    tasks: [],
                    recipientNames: [],
                });
            }
            const bucket = grouped.get(actId)!;
            bucket.tasks.push(t);
            getTaskReminderRecipients(t).forEach((u) => {
                if (!bucket.recipientNames.includes(u.name)) {
                    bucket.recipientNames.push(u.name);
                }
            });
        });

        return Array.from(grouped.values());
    }, [remindableTasks]);

    const filteredModalRemindDeliverables = useMemo(() => {
        const q = remindSearchQuery.trim().toLowerCase();
        if (!q) return remindableDeliverables;
        return remindableDeliverables.filter(
            (d) =>
                d.title.toLowerCase().includes(q) ||
                d.recipientNames.some((n) => n.toLowerCase().includes(q)) ||
                d.tasks.some((t) => t.title.toLowerCase().includes(q))
        );
    }, [remindableDeliverables, remindSearchQuery]);

    const filteredModalRemindTasks = useMemo(() => {
        const q = remindSearchQuery.trim().toLowerCase();
        if (!q) return remindableTasks;
        return remindableTasks.filter((t) => {
            const names = getTaskReminderRecipients(t)
                .map((u) => u.name)
                .join(' ')
                .toLowerCase();
            return (
                t.title.toLowerCase().includes(q) ||
                (t.activity?.title || '').toLowerCase().includes(q) ||
                names.includes(q)
            );
        });
    }, [remindableTasks, remindSearchQuery]);

    const effectiveSelectedRemindTasks = useMemo(() => {
        if (remindScopeMode === 'deliverables') {
            const actSet = new Set(selectedRemindActivityIds);
            return remindableTasks.filter((t) => actSet.has(String(t.activity?.id ?? '')));
        }
        const taskSet = new Set(selectedRemindTaskIds);
        return remindableTasks.filter((t) => taskSet.has(String(t.id)));
    }, [remindScopeMode, selectedRemindActivityIds, selectedRemindTaskIds, remindableTasks]);

    const selectedRemindRecipientCount = useMemo(() => {
        const userIds = new Set<number>();
        effectiveSelectedRemindTasks.forEach((t) => {
            getTaskReminderRecipients(t).forEach((u) => userIds.add(Number(u.id)));
        });
        return userIds.size;
    }, [effectiveSelectedRemindTasks]);

    const handleInlineAssignTask = (
        task: Pick<CommitteeTaskItem, 'id' | 'activity'>,
        nextAssigneeIds: number[]
    ): Promise<void> => {
        setUpdatingAssigneeTaskId(String(task.id));
        return new Promise((resolve) => {
            router.patch(
                `/projects/${project.id}/committees/${committee.id}/activities/${task.activity.id}/tasks/${task.id}`,
                {
                    assigned_to: nextAssigneeIds[0] ?? null,
                    assignee_ids: nextAssigneeIds,
                },
                {
                    preserveScroll: true,
                    onSuccess: () => {
                        setBulkReminderFeedback(null);
                    },
                    onError: (errs) => {
                        setTaskModalError(
                            (Object.values(errs)[0] as string) || 'Failed to update task assignees.'
                        );
                    },
                    onFinish: () => {
                        setUpdatingAssigneeTaskId(null);
                        resolve();
                    },
                }
            );
        });
    };

    const handleOpenRemindModal = () => {
        setRemindModalError(null);
        setRemindSearchQuery('');
        setRemindScopeMode('deliverables');
        setSelectedRemindActivityIds(remindableDeliverables.map((d) => d.id));
        setSelectedRemindTaskIds(remindableTasks.map((t) => String(t.id)));
        setIsRemindModalOpen(true);
    };

    const handleSendScopedReminders = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (bulkRemindProcessing) return;

        if (remindScopeMode === 'deliverables' && selectedRemindActivityIds.length === 0) {
            setRemindModalError('Select at least one deliverable to send reminders.');
            return;
        }
        if (remindScopeMode === 'tasks' && selectedRemindTaskIds.length === 0) {
            setRemindModalError('Select at least one task to send reminders.');
            return;
        }

        setBulkRemindProcessing(true);
        setRemindModalError(null);
        setBulkReminderFeedback(null);

        const payload =
            remindScopeMode === 'deliverables'
                ? { activity_ids: selectedRemindActivityIds.map(Number) }
                : { task_ids: selectedRemindTaskIds.map(Number) };

        try {
            const res = await axios.post(
                `/projects/${project.id}/committees/${committee.id}/remind-incomplete`,
                payload,
                { headers: { Accept: 'application/json' } }
            );
            const tasksReminded = Number(res.data?.tasks_reminded ?? effectiveSelectedRemindTasks.length);
            setIsRemindModalOpen(false);
            setBulkReminderFeedback({
                type: tasksReminded > 0 ? 'success' : 'info',
                message:
                    res.data?.message ||
                    (tasksReminded > 0
                        ? `Sent reminders for ${tasksReminded} To Do / In Progress task(s).`
                        : 'No assigned To Do or In Progress tasks needed reminders.'),
            });
        } catch (err: any) {
            setRemindModalError(
                err?.response?.data?.message ||
                    'Unable to send committee reminders right now.'
            );
        } finally {
            setBulkRemindProcessing(false);
        }
    };

    const handleOpenTaskModal = (task: CommitteeTaskItem) => {
        setTaskModalError(null);
        setTaskModalSuccess(null);
        setTaskModalChecklistError(null);
        setViewingTask(task);
    };

    const reloadCommitteeTasks = () => {
        router.reload({ only: ['tasks', 'committee', 'committeeFiles'] });
    };

    const handleCommitteeTaskStatusChange = (task: CommitteeTaskItem, nextStatus: TaskStatus) => {
        setTaskModalStatusUpdating(true);
        setTaskModalError(null);
        setTaskModalSuccess(null);
        router.patch(
            `/projects/${project.id}/committees/${committee.id}/activities/${task.activity.id}/tasks/${task.id}`,
            { status: nextStatus },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setViewingTask((prev) => (prev && prev.id === task.id ? { ...prev, status: nextStatus } : prev));
                    setTaskModalSuccess(`Status updated to ${nextStatus}.`);
                },
                onError: (errs) => {
                    setTaskModalError(String(Object.values(errs)[0] || 'Unable to update task status.'));
                },
                onFinish: () => setTaskModalStatusUpdating(false),
            }
        );
    };

    const handleCommitteeTaskChecklistToggle = async (
        task: CommitteeTaskItem,
        item: TaskChecklistItemData
    ) => {
        const nextVal = !item.is_completed;
        setTaskModalChecklistError(null);
        setViewingTask((prev) =>
            prev && prev.id === task.id
                ? {
                      ...prev,
                      checklist_items: (prev.checklist_items ?? []).map((ci) =>
                          ci.id === item.id ? { ...ci, is_completed: nextVal } : ci
                      ),
                  }
                : prev
        );
        try {
            const res = await axios.patch(
                `/projects/${project.id}/committees/${committee.id}/activities/${task.activity.id}/tasks/${task.id}/checklist/${item.id}`,
                { is_completed: nextVal }
            );
            if (res.data?.task_status && res.data.task_status !== task.status) {
                setViewingTask((prev) =>
                    prev && prev.id === task.id ? { ...prev, status: res.data.task_status } : prev
                );
            }
            reloadCommitteeTasks();
        } catch (err: any) {
            setViewingTask((prev) =>
                prev && prev.id === task.id
                    ? {
                          ...prev,
                          checklist_items: (prev.checklist_items ?? []).map((ci) =>
                              ci.id === item.id ? { ...ci, is_completed: item.is_completed } : ci
                          ),
                      }
                    : prev
            );
            setTaskModalChecklistError(err?.response?.data?.message || 'Failed to update checklist item.');
        }
    };

    const handleCommitteeTaskChecklistAdd = async (task: CommitteeTaskItem, content: string) => {
        setTaskModalChecklistError(null);
        const res = await axios.post(
            `/projects/${project.id}/committees/${committee.id}/activities/${task.activity.id}/tasks/${task.id}/checklist`,
            { content, is_completed: false, order: (task.checklist_items ?? []).length }
        );
        const created = res.data?.item;
        if (created) {
            setViewingTask((prev) =>
                prev && prev.id === task.id
                    ? {
                          ...prev,
                          status: res.data?.task_status ?? prev.status,
                          checklist_items: [...(prev.checklist_items ?? []), created],
                      }
                    : prev
            );
        }
        reloadCommitteeTasks();
    };

    const handleCommitteeTaskChecklistEdit = async (
        task: CommitteeTaskItem,
        item: TaskChecklistItemData,
        content: string
    ) => {
        setTaskModalChecklistError(null);
        await axios.patch(
            `/projects/${project.id}/committees/${committee.id}/activities/${task.activity.id}/tasks/${task.id}/checklist/${item.id}`,
            { content }
        );
        setViewingTask((prev) =>
            prev && prev.id === task.id
                ? {
                      ...prev,
                      checklist_items: (prev.checklist_items ?? []).map((ci) =>
                          ci.id === item.id ? { ...ci, content } : ci
                      ),
                  }
                : prev
        );
        reloadCommitteeTasks();
    };

    const handleCommitteeTaskChecklistDelete = async (
        task: CommitteeTaskItem,
        item: TaskChecklistItemData
    ) => {
        setTaskModalChecklistError(null);
        await axios.delete(
            `/projects/${project.id}/committees/${committee.id}/activities/${task.activity.id}/tasks/${task.id}/checklist/${item.id}`
        );
        setViewingTask((prev) =>
            prev && prev.id === task.id
                ? {
                      ...prev,
                      checklist_items: (prev.checklist_items ?? []).filter((ci) => ci.id !== item.id),
                  }
                : prev
        );
        reloadCommitteeTasks();
    };

    const handleCommitteeTaskEvidenceUpload = (
        task: CommitteeTaskItem,
        file: File,
        remarks: string
    ): Promise<void> => {
        setTaskModalError(null);
        setTaskModalSuccess(null);
        const formData = new FormData();
        formData.append('file', file);
        if (remarks.trim()) {
            formData.append('remarks', remarks.trim());
        }

        return new Promise((resolve, reject) => {
            router.post(
                `/projects/${project.id}/committees/${committee.id}/activities/${task.activity.id}/tasks/${task.id}/evidence`,
                formData,
                {
                    preserveScroll: true,
                    forceFormData: true,
                    onSuccess: () => {
                        setTaskModalSuccess('Evidence uploaded successfully.');
                        resolve();
                    },
                    onError: (errs) => {
                        const msg = String(
                            errs.file || errs.remarks || Object.values(errs)[0] || 'Failed to upload evidence.'
                        );
                        setTaskModalError(msg);
                        reject(new Error(msg));
                    },
                }
            );
        });
    };

    const handleCommitteeTaskEvidenceDelete = (
        task: CommitteeTaskItem,
        ev: TaskEvidenceItemData
    ) => {
        router.delete(
            `/projects/${project.id}/committees/${committee.id}/activities/${task.activity.id}/tasks/${task.id}/evidence/${ev.id}`,
            {
                preserveScroll: true,
                onError: (errs) => {
                    setTaskModalError(String(Object.values(errs)[0] || 'Failed to delete evidence.'));
                },
            }
        );
    };

    const handleCommitteeTaskSubmitForReview = (task: CommitteeTaskItem) => {
        setTaskModalActionProcessing(true);
        setTaskModalError(null);
        router.post(
            `/projects/${project.id}/committees/${committee.id}/activities/${task.activity.id}/tasks/${task.id}/submit`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => setTaskModalSuccess('Task submitted for review.'),
                onError: (errs) => {
                    setTaskModalError(String(Object.values(errs)[0] || 'Unable to submit for review.'));
                },
                onFinish: () => setTaskModalActionProcessing(false),
            }
        );
    };

    const handleCommitteeTaskApprove = (task: CommitteeTaskItem) => {
        setTaskModalActionProcessing(true);
        setTaskModalError(null);
        router.post(
            `/projects/${project.id}/committees/${committee.id}/activities/${task.activity.id}/tasks/${task.id}/approve`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => setTaskModalSuccess('Task approved and marked Completed.'),
                onError: (errs) => {
                    setTaskModalError(String(Object.values(errs)[0] || 'Unable to approve task.'));
                },
                onFinish: () => setTaskModalActionProcessing(false),
            }
        );
    };

    const handleCommitteeTaskReturn = async (task: CommitteeTaskItem, feedback?: string) => {
        if (!feedback?.trim()) return;
        setTaskModalActionProcessing(true);
        setTaskModalError(null);
        router.post(
            `/projects/${project.id}/committees/${committee.id}/activities/${task.activity.id}/tasks/${task.id}/return`,
            { review_feedback: feedback.trim() },
            {
                preserveScroll: true,
                onSuccess: () => setTaskModalSuccess('Task returned for revision.'),
                onError: (errs) => {
                    setTaskModalError(String(Object.values(errs)[0] || 'Unable to return task.'));
                },
                onFinish: () => setTaskModalActionProcessing(false),
            }
        );
    };

    const handleCommitteeTaskResubmit = async (task: CommitteeTaskItem) => {
        setTaskModalActionProcessing(true);
        setTaskModalError(null);
        router.post(
            `/projects/${project.id}/committees/${committee.id}/activities/${task.activity.id}/tasks/${task.id}/resubmit`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => setTaskModalSuccess('Task resubmitted to In Progress.'),
                onError: (errs) => {
                    setTaskModalError(String(Object.values(errs)[0] || 'Unable to resubmit task.'));
                },
                onFinish: () => setTaskModalActionProcessing(false),
            }
        );
    };

    const handleCommitteeTaskWithdrawReview = async (task: CommitteeTaskItem) => {
        setTaskModalActionProcessing(true);
        setTaskModalError(null);
        router.post(
            `/projects/${project.id}/committees/${committee.id}/activities/${task.activity.id}/tasks/${task.id}/withdraw-review`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    setViewingTask((prev) => (prev && prev.id === task.id ? { ...prev, status: 'In Progress' } : prev));
                    setTaskModalSuccess('Review submission canceled. Task moved back to In Progress.');
                },
                onError: (errs) => {
                    setTaskModalError(String(Object.values(errs)[0] || 'Unable to cancel review submission.'));
                },
                onFinish: () => setTaskModalActionProcessing(false),
            }
        );
    };

    const handleOpenReviewModal = (task: CommitteeTaskItem, mode: 'approve' | 'return' = 'approve') => {
        setReviewTargetTask(task);
        setReviewAction(mode);
        setReviewFeedback('');
        setReviewError(null);
    };

    const handleReviewSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!reviewTargetTask || reviewProcessing) return;
        if (reviewAction === 'return' && !reviewFeedback.trim()) {
            setReviewError('Please provide revision feedback before returning a task.');
            return;
        }
        setReviewProcessing(true);
        setReviewError(null);

        const endpoint =
            reviewAction === 'approve'
                ? `/projects/${project.id}/committees/${committee.id}/activities/${reviewTargetTask.activity.id}/tasks/${reviewTargetTask.id}/approve`
                : `/projects/${project.id}/committees/${committee.id}/activities/${reviewTargetTask.activity.id}/tasks/${reviewTargetTask.id}/return`;

        router.post(
            endpoint,
            reviewAction === 'return' ? { review_feedback: reviewFeedback.trim() } : {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    setReviewTargetTask(null);
                },
                onError: (errs) => {
                    setReviewError((Object.values(errs)[0] as string) || 'Unable to process task review.');
                },
                onFinish: () => setReviewProcessing(false),
            }
        );
    };

    const handleToggleFileShare = async (file: CommitteeTaskEvidenceItem) => {
        if (!file.can.toggleShare || togglingShareId === file.id) return;
        setTogglingShareId(file.id);
        setShareFeedback(null);
        try {
            const res = await axios.patch(
                file.share_url,
                { is_shared_event_wide: !file.is_shared_event_wide },
                { headers: { Accept: 'application/json' } }
            );
            setShareFeedback(res.data?.message || 'File sharing updated.');
            router.reload({ only: ['committeeFiles', 'tasks'] });
        } catch (err: any) {
            setShareFeedback(err?.response?.data?.message || 'Unable to update file sharing permission.');
        } finally {
            setTogglingShareId(null);
        }
    };

    const hasDeliverables = (committee.activities || []).length > 0;
    const committeeTabs: { key: CommitteeTabKey; label: string; count?: number }[] = [
        { key: 'tasks', label: 'Tasks', count: tasks.length },
        { key: 'deliverables', label: 'Deliverables', count: (committee.activities || []).length },
        ...(isPlainMember ? [] : [{ key: 'gantt' as CommitteeTabKey, label: 'Gantt' }]),
        { key: 'calendar', label: 'Calendar', count: calendarEvents.length > 0 ? calendarEvents.length : undefined },
        { key: 'files', label: 'Files', count: committeeFiles.length },
        { key: 'chat', label: 'Chat' },
        { key: 'members', label: 'Members', count: committee.members.length },
    ];

    const committeeTaskFilterOptions = [
        { key: 'all', label: 'All', count: taskStatusCounts.all },
        { key: 'Completed', label: 'Completed', count: taskStatusCounts.Completed },
        { key: 'Under Review', label: 'Under Review', count: taskStatusCounts['Under Review'] },
        { key: 'In Progress', label: 'In Progress', count: taskStatusCounts['In Progress'] },
        { key: 'Returned', label: 'Returned', count: taskStatusCounts.Returned },
        { key: 'To Do', label: 'To Do', count: taskStatusCounts['To Do'] },
    ];

    return (
        <AppLayout
            hidePageHeadingBanner={true}
            hideNavigationChrome={true}
            currentProject={{
                id: project.id,
                title: project.title,
                role: project.role ?? committeeRole,
                status: project.status,
            }}
            breadcrumbs={[
                { label: 'Events', href: '/projects' },
                { label: project.title, href: `/projects/${project.id}` },
                { label: committee.name },
            ]}
        >
            <Head title={`${committee.name} — ${project.title} — ITASK`} />

            <div className="-mx-4 sm:-mx-6 -mt-6">
                {/* ── Tier 1 & Tier 2 ClickUp-Style Top Workspace Header ── */}
                <div className="bg-[color:var(--card)] border-b border-[color:var(--border)]">
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-0 space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-2.5 flex-wrap">
                                    <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
                                        {committee.name}
                                    </h1>
                                    {(() => {
                                        const headerRoleStyle =
                                            committeeRole === 'Committee Chair'
                                                ? {
                                                      pill: 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50',
                                                      dot: 'bg-emerald-500',
                                                  }
                                                : committeeRole === 'Co-Chair'
                                                    ? {
                                                          pill: 'bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50',
                                                          dot: 'bg-amber-500',
                                                      }
                                                    : committeeRole === 'Member'
                                                        ? {
                                                              pill: 'bg-sky-50 dark:bg-sky-950/35 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/50',
                                                              dot: 'bg-sky-500',
                                                          }
                                                        : {
                                                              pill: 'bg-[color:var(--soft-surface)] text-[color:var(--text)] border-[color:var(--border)]',
                                                              dot: 'bg-[color:var(--primary)]',
                                                          };
                                        return (
                                            <span
                                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border shrink-0 ${headerRoleStyle.pill}`}
                                            >
                                                <span className={`w-1.5 h-1.5 rounded-full ${headerRoleStyle.dot}`} />
                                                <span>Your Role: {committeeRole}</span>
                                            </span>
                                        );
                                    })()}
                                </div>
                                <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 flex-wrap">
                                    {committee.head ? (
                                        <div className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                                            <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-bold text-[0.625rem] flex items-center justify-center shrink-0">
                                                {getInitials(committee.head.name)}
                                            </span>
                                            <span>{committee.head.name}</span>
                                            <span className="text-slate-500 dark:text-slate-400 font-normal">(Committee Chair)</span>
                                        </div>
                                    ) : (
                                        <span className="text-slate-400 dark:text-slate-500 italic">No Committee Chair Assigned</span>
                                    )}
                                    <span className="text-slate-300 dark:text-slate-600">•</span>
                                    <span>{committee.members.length} member{committee.members.length === 1 ? '' : 's'}</span>
                                    <span className="text-slate-300 dark:text-slate-600">•</span>
                                    <span>{(committee.activities || []).length} deliverable{(committee.activities || []).length === 1 ? '' : 's'}</span>
                                </div>
                            </div>

                            {/* Contextual Header Action + Overflow Menu (•••) */}
                            <div className="flex items-center gap-2 shrink-0">
                                {!hasDeliverables && canManageCommitteeMembers ? (
                                    <Button
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        onClick={handleOpenAssignModal}
                                        className="font-semibold cursor-pointer"
                                    >
                                        <UserPlus className="w-4 h-4 mr-1" />
                                        Manage Members
                                    </Button>
                                ) : null}

                                {(committee.can.update || committee.can.delete || canManageCommitteeMembers || committee.can.createActivity || committee.can.designateCoChair || committee.can.remindIncompleteTasks) && (
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <button
                                                type="button"
                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-[color:var(--card)] text-slate-600 dark:text-slate-300 hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                                                aria-label="Committee actions"
                                            >
                                                <MoreHorizontal className="w-4 h-4" />
                                            </button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="w-56 bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] shadow-lg rounded-xl p-1 z-50">
                                            {committee.can.createActivity && committee.can.createTask && hasDeliverables && (
                                                <DropdownMenuItem
                                                    onClick={handleOpenInlineCreateActivity}
                                                    className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2"
                                                >
                                                    <Plus className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                    <span>Add Deliverable</span>
                                                </DropdownMenuItem>
                                            )}
                                            {canManageCommitteeMembers && (
                                                <DropdownMenuItem
                                                    onClick={handleOpenAssignModal}
                                                    className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2"
                                                >
                                                    <Users className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                    <span>Manage Members</span>
                                                </DropdownMenuItem>
                                            )}
                                            {committee.can.designateCoChair && (
                                                <DropdownMenuItem
                                                    onClick={() => {
                                                        setCoChairError(null);
                                                        setSelectedCoChairUserId('');
                                                        setIsCoChairModalOpen(true);
                                                    }}
                                                    className="cursor-pointer text-xs font-medium text-amber-700 dark:text-amber-300 rounded-lg px-2.5 py-2 flex items-center gap-2"
                                                >
                                                    <UserCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                                    <span>Committee Co-Chairs ({(committee.coChairs || []).length})</span>
                                                </DropdownMenuItem>
                                            )}
                                            {committee.can.remindIncompleteTasks && (
                                                <DropdownMenuItem
                                                    disabled={bulkRemindProcessing || incompleteRemindableCount === 0}
                                                    onClick={handleOpenRemindModal}
                                                    className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 disabled:opacity-50"
                                                >
                                                    <span className="flex items-center gap-2">
                                                        <Bell className="w-3.5 h-3.5 text-[color:var(--primary)]" />
                                                        <span>Send Task Reminders</span>
                                                    </span>
                                                    <span className="text-[0.6875rem] font-mono text-[color:var(--muted)] tabular-nums">
                                                        {incompleteRemindableCount}
                                                    </span>
                                                </DropdownMenuItem>
                                            )}
                                            {committee.can.update && (
                                                <>
                                                    <DropdownMenuItem
                                                        onClick={handleOpenEditModal}
                                                        className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2"
                                                    >
                                                        <Edit3 className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                        <span>Edit Committee</span>
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem
                                                        onClick={handleOpenStaffModal}
                                                        className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2"
                                                    >
                                                        <UserPlus className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                        <span>{committee.head ? 'Change Committee Chair' : 'Assign Committee Chair'}</span>
                                                    </DropdownMenuItem>
                                                </>
                                            )}
                                            {committee.can.delete && (
                                                <>
                                                    <DropdownMenuSeparator className="my-1 border-t border-[color:var(--border)]" />
                                                    <DropdownMenuItem
                                                        onClick={() => setIsDeleteModalOpen(true)}
                                                        className="cursor-pointer text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg px-2.5 py-2 flex items-center gap-2"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                                                        <span>Remove Committee</span>
                                                    </DropdownMenuItem>
                                                </>
                                            )}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                )}
                            </div>
                        </div>

                        {/* Compact Committee Progress Bar */}
                        {(() => {
                            const cVal = Math.round(committee.progress ?? 0);
                            const isDone = cVal >= 100;
                            const cStyles = getProgressBarGradient(cVal, isDone);
                            return (
                                <div className="flex items-center gap-3">
                                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">Deliverable Progress</span>
                                    <div className="flex-1 max-w-sm h-1.5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden p-0">
                                        <div
                                            className={`h-full rounded-full transition-all duration-300 ${cStyles.barGradient}`}
                                            style={{ width: `${cVal > 0 ? Math.max(3, cVal) : 0}%` }}
                                        />
                                    </div>
                                    <span className="text-xs font-bold tabular-nums text-[color:var(--text)] shrink-0">
                                        {isDone ? '100%' : `${cVal}%`}
                                    </span>
                                </div>
                            );
                        })()}

                        {/* Tier 2: Horizontal Single-Row View Switcher Tab Bar */}
                        <div className="flex items-center space-x-1 overflow-x-auto pt-0.5">
                            {committeeTabs.map((tab) => {
                                const isActive = activeTab === tab.key;
                                return (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => setActiveTab(tab.key)}
                                        className={`pb-2.5 px-3 text-sm font-medium border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                                            isActive
                                                ? 'border-[color:var(--primary)] text-[color:var(--primary)] font-semibold'
                                                : 'border-transparent text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                        }`}
                                    >
                                        <span>{tab.label}</span>
                                        {tab.count !== undefined && (
                                            <span className="text-[0.6875rem] font-bold px-1.5 py-0.2 rounded-full bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)] tabular-nums">
                                                {tab.count}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* ── Workspace Body Tabs ── */}
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 pb-10 space-y-4">
                    {bulkReminderFeedback && (
                        <div
                            className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs font-medium ${
                                bulkReminderFeedback.type === 'error'
                                    ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-200'
                                    : bulkReminderFeedback.type === 'info'
                                        ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/50 text-amber-800 dark:text-amber-200'
                                        : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-200'
                            }`}
                        >
                            <div className="flex items-center gap-2">
                                <Bell className="w-3.5 h-3.5 shrink-0" />
                                <span>{bulkReminderFeedback.message}</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setBulkReminderFeedback(null)}
                                className="opacity-70 hover:opacity-100 cursor-pointer"
                                aria-label="Dismiss reminder notice"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    )}
                    {/* ══ TAB 1: TASKS (with Committee Chair Task-Status Filter Bar — Comment #2) ══ */}
                    {activeTab === 'tasks' && (
                        <div className="space-y-4">
                            {/* Tier 3: Clean Search + ClickUp-Style Filter Popover */}
                            <div className="flex flex-wrap items-center justify-between gap-2.5">
                                <div className="relative flex-1 min-w-[200px] max-w-sm">
                                    <Search className="w-3.5 h-3.5 text-[color:var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                        type="text"
                                        value={taskSearchQuery}
                                        onChange={(e) => setTaskSearchQuery(e.target.value)}
                                        placeholder="Search tasks or deliverables..."
                                        className="itask-borderless-input w-full pl-8 pr-8 py-1.5 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-full focus:border-[color:var(--primary)]"
                                    />
                                    {taskSearchQuery && (
                                        <button
                                            type="button"
                                            onClick={() => setTaskSearchQuery('')}
                                            aria-label="Clear task search"
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>

                                <FilterPopover
                                    align="right"
                                    label="Filter"
                                    onReset={() => {
                                        setTaskStatusFilter([]);
                                        setTaskAssigneeFilter([]);
                                    }}
                                    groups={[
                                        {
                                            key: 'status',
                                            label: 'Task Status',
                                            values: taskStatusFilter,
                                            onMultiChange: setTaskStatusFilter,
                                            options: committeeTaskFilterOptions.map((opt) => ({
                                                value: opt.key,
                                                label: opt.label,
                                                count: opt.count,
                                                dotClassName: opt.key !== 'all' ? getActivityStatusDot(opt.key) : undefined,
                                            })),
                                        },
                                        {
                                            key: 'assignee',
                                            label: 'Assignee',
                                            values: taskAssigneeFilter,
                                            onMultiChange: setTaskAssigneeFilter,
                                            searchable: true,
                                            options: [
                                                { value: 'all', label: 'All Assignees' },
                                                { value: 'unassigned', label: 'Unassigned Only' },
                                                ...eligibleAssignees.map((u) => ({
                                                    value: String(u.id),
                                                    label: u.name,
                                                })),
                                            ],
                                        },
                                    ]}
                                />
                            </div>

                            {/* ClickUp-style Inline Task Creation Card / Trigger (Top) */}
                            {committee.can.createTask && hasDeliverables && (tasks.length > 0 || isInlineAddingTask) && (
                                isInlineAddingTask ? (
                                    <form
                                        onSubmit={handleCreateTaskSubmit}
                                        className="rounded-[12px] border-2 border-slate-800 dark:border-slate-400 bg-[color:var(--card)] p-4 shadow-sm space-y-3"
                                    >
                                        {duplicateConflict && duplicateConflict.type === 'task' && (
                                            <div className="p-2.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800/50 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                                                <span>{duplicateConflict.message}</span>
                                                {duplicateConflict.url && (
                                                    <Link href={duplicateConflict.url} className="font-bold underline shrink-0">
                                                        View deliverable
                                                    </Link>
                                                )}
                                            </div>
                                        )}

                                        {/* Title + Save ↵ + Cancel */}
                                        <div className="flex items-center gap-2">
                                            <input
                                                type="text"
                                                value={createTaskTitle}
                                                onChange={(e) => setCreateTaskTitle(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Escape' && !createTaskProcessing) {
                                                        setIsInlineAddingTask(false);
                                                    }
                                                }}
                                                placeholder="Task Name..."
                                                autoFocus
                                                required
                                                className="itask-borderless-input flex-1 min-w-0 bg-transparent text-sm font-semibold text-[color:var(--text)] placeholder:text-[color:var(--muted)]"
                                            />
                                            <button
                                                type="submit"
                                                disabled={createTaskProcessing || !createTaskTitle.trim()}
                                                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                                                    createTaskTitle.trim() && !createTaskProcessing
                                                        ? 'bg-[color:var(--primary)] text-white hover:opacity-90 shadow-2xs'
                                                        : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)] cursor-not-allowed'
                                                }`}
                                            >
                                                <span>{createTaskProcessing ? 'Saving...' : 'Save ↵'}</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => !createTaskProcessing && setIsInlineAddingTask(false)}
                                                aria-label="Cancel adding task"
                                                className="p-1.5 rounded-lg text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer shrink-0"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        </div>
                                        <InputError message={createTaskErrors.title} />

                                        {/* Clean ClickUp-style attribute rows */}
                                        <div className="space-y-2 pt-1 text-xs">
                                            {/* Add assignees (ClickUp multi-select popover + integrated skill match) */}
                                            <div className="flex flex-wrap items-center gap-2 text-[color:var(--muted)]">
                                                <UserPlus className="w-3.5 h-3.5 shrink-0" />
                                                <InlineAssigneePopover
                                                    members={eligibleAssignees}
                                                    selectedIds={createTaskAssigneeIds}
                                                    onChange={setCreateTaskAssigneeIds}
                                                    triggerVariant="compact"
                                                    align="start"
                                                    placeholder="Add assignees"
                                                    skillContext={{
                                                        projectId: project.id,
                                                        committeeId: committee.id,
                                                        activityId: createTaskActivityId,
                                                        taskTitle: createTaskTitle,
                                                        taskDescription: createTaskDescription,
                                                        requiredSkillIds: createTaskSkillIds,
                                                    }}
                                                    ariaLabel="Select task assignees"
                                                />
                                            </div>
                                            <InputError message={createTaskErrors.assigned_to || createTaskErrors.assignee_ids} />

                                            {/* Due Date */}
                                            <div className="flex items-center gap-2 text-[color:var(--muted)]">
                                                <Calendar className="w-3.5 h-3.5 shrink-0" />
                                                <input
                                                    type="date"
                                                    aria-label="Due Date"
                                                    value={createTaskDueDate}
                                                    onChange={(e) => setCreateTaskDueDate(e.target.value)}
                                                    className="itask-borderless-input bg-transparent text-xs text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] rounded px-1.5 py-1 cursor-pointer"
                                                />
                                            </div>
                                            <InputError message={createTaskErrors.due_date} />

                                            {/* Priority with color */}
                                            <div className="flex items-center gap-2">
                                                <Flag
                                                    className={`w-3.5 h-3.5 shrink-0 ${
                                                        createTaskPriority === 'High'
                                                            ? 'text-rose-600 dark:text-rose-400'
                                                            : createTaskPriority === 'Low'
                                                                ? 'text-sky-600 dark:text-sky-400'
                                                                : 'text-amber-600 dark:text-amber-400'
                                                    }`}
                                                />
                                                <select
                                                    aria-label="Priority"
                                                    value={createTaskPriority}
                                                    onChange={(e) => setCreateTaskPriority(e.target.value as 'Low' | 'Medium' | 'High')}
                                                    className={`itask-borderless-input rounded-md px-2 py-0.5 text-xs font-semibold cursor-pointer border ${
                                                        createTaskPriority === 'High'
                                                            ? 'bg-rose-50 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/50'
                                                            : createTaskPriority === 'Low'
                                                                ? 'bg-sky-50 dark:bg-sky-950/35 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/50'
                                                                : 'bg-amber-50 dark:bg-amber-950/35 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/50'
                                                    }`}
                                                >
                                                    <option value="Low" className="bg-[color:var(--card)] text-sky-700 dark:text-sky-300">Low priority</option>
                                                    <option value="Medium" className="bg-[color:var(--card)] text-amber-700 dark:text-amber-300">Medium priority</option>
                                                    <option value="High" className="bg-[color:var(--card)] text-rose-700 dark:text-rose-300">High priority</option>
                                                </select>
                                            </div>

                                            {/* Auto-expanding Description */}
                                            <div className="flex items-start gap-2 text-[color:var(--muted)] pt-0.5">
                                                <FileText className="w-3.5 h-3.5 shrink-0 mt-1" />
                                                <textarea
                                                    id="comm-task-desc"
                                                    rows={1}
                                                    value={createTaskDescription}
                                                    onChange={(e) => {
                                                        setCreateTaskDescription(e.target.value);
                                                        e.currentTarget.style.height = 'auto';
                                                        e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                                                    }}
                                                    className="itask-borderless-input w-full bg-transparent text-xs text-[color:var(--text)] placeholder:text-[color:var(--muted)] resize-none overflow-hidden leading-relaxed py-0.5"
                                                    placeholder="Add description..."
                                                />
                                            </div>
                                        </div>

                                        {/* Progressive Disclosure for Competencies & Chair Review */}
                                        <div className="pt-2 border-t border-[color:var(--border)]">
                                            <button
                                                type="button"
                                                onClick={() => setShowInlineTaskExtras((prev) => !prev)}
                                                className="text-[0.6875rem] font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                            >
                                                {showInlineTaskExtras ? '− Hide more options' : '+ Competencies & review setting'}
                                            </button>

                                            {showInlineTaskExtras && (
                                                <div className="mt-3 space-y-3">
                                                    <SkillRequirementPicker
                                                        skillCatalog={skillCatalog}
                                                        selectedIds={createTaskSkillIds}
                                                        onChange={setCreateTaskSkillIds}
                                                        disabled={createTaskProcessing}
                                                        label="Relevant Task Competencies"
                                                    />

                                                    <label className="flex items-center gap-2 text-xs text-[color:var(--text)] cursor-pointer select-none">
                                                        <input
                                                            type="checkbox"
                                                            checked={createTaskRequiresReview}
                                                            onChange={(e) => setCreateTaskRequiresReview(e.target.checked)}
                                                            className="rounded border-[color:var(--border)] text-[color:var(--primary)]"
                                                        />
                                                        <span>Require MOV upload and Committee Chair review before completion</span>
                                                    </label>
                                                </div>
                                            )}
                                        </div>
                                    </form>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={handleOpenInlineCreateTask}
                                        className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-[12px] text-[0.8125rem] font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--card)] border border-[color:var(--border)] bg-[color:var(--card)]/70 transition-colors cursor-pointer"
                                    >
                                        <Plus className="w-4 h-4" />
                                        <span>Add Task</span>
                                    </button>
                                )
                            )}

                            {/* Filtered Tasks List */}
                            {tasks.length === 0 && !isInlineAddingTask ? (
                                <EmptyState
                                    title="No committee tasks yet"
                                    description={
                                        hasDeliverables
                                            ? 'Create a task under one of this committee’s deliverables and assign it to committee members.'
                                            : 'Create a committee deliverable first before adding tasks.'
                                    }
                                    actionLabel={
                                        committee.can.createTask && hasDeliverables
                                            ? '+ Add Task'
                                            : committee.can.createActivity
                                            ? '+ Add Deliverable'
                                            : undefined
                                    }
                                    onAction={
                                        committee.can.createTask && hasDeliverables
                                            ? handleOpenInlineCreateTask
                                            : committee.can.createActivity
                                            ? handleOpenInlineCreateActivity
                                            : undefined
                                    }
                                />
                            ) : tasks.length > 0 && filteredTasks.length === 0 ? (
                                <Card className="p-8 text-center space-y-2">
                                    <ListTodo className="w-8 h-8 text-[color:var(--muted)] mx-auto opacity-60" />
                                    <p className="text-sm font-semibold text-[color:var(--text)]">No matching tasks</p>
                                    <p className="text-xs text-[color:var(--muted)]">
                                        No tasks match the selected status or search filter.
                                    </p>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                            setTaskStatusFilter([]);
                                            setTaskSearchQuery('');
                                            setTaskAssigneeFilter([]);
                                        }}
                                        className="mt-2 cursor-pointer"
                                    >
                                        Reset filters
                                    </Button>
                                </Card>
                            ) : filteredTasks.length > 0 ? (
                                <Card padding="none" className="divide-y divide-[color:var(--border)] overflow-hidden">
                                    {paginatedTasks.map((task) => {
                                        const assigneeLabel =
                                            task.assignees && task.assignees.length > 0
                                                ? task.assignees.map((u) => u.name).join(', ')
                                                : task.assignee?.name || 'Unassigned';
                                        const activityHref = `/projects/${project.id}/committees/${committee.id}/activities/${task.activity.id}`;

                                        return (
                                            <div
                                                key={task.id}
                                                className="px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5 hover:bg-[color:var(--soft-surface)]/60 transition-colors"
                                            >
                                                <div className="min-w-0 space-y-1.5 flex-1">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleOpenTaskModal(task)}
                                                            className="text-sm font-bold text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors truncate text-left cursor-pointer"
                                                        >
                                                            {task.title}
                                                        </button>
                                                        <span
                                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold border ${getActivityStatusBadge(
                                                                task.status
                                                            )}`}
                                                        >
                                                            <span className={`w-1.5 h-1.5 rounded-full ${getActivityStatusDot(task.status)}`} />
                                                            {task.status}
                                                        </span>
                                                        {task.requires_review && task.status !== 'Completed' && (
                                                            <Badge variant="soft">Review Required</Badge>
                                                        )}
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[color:var(--muted)]">
                                                        <span>
                                                            Deliverable:{' '}
                                                            <Link href={activityHref} className="font-medium text-[color:var(--text)] hover:underline">
                                                                {task.activity.title}
                                                            </Link>
                                                        </span>
                                                        <span>•</span>
                                                        <span>Assignee: <strong className="font-medium text-[color:var(--text)]">{assigneeLabel}</strong></span>
                                                        {task.due_date && (
                                                            <>
                                                                <span>•</span>
                                                                <span className={task.is_overdue ? 'text-rose-600 font-semibold' : ''}>
                                                                    Due {task.due_date}
                                                                </span>
                                                            </>
                                                        )}
                                                        {task.checklist_total > 0 && (
                                                            <>
                                                                <span>•</span>
                                                                <span>{task.checklist_completed}/{task.checklist_total} checklist</span>
                                                            </>
                                                        )}
                                                        {task.evidences.length > 0 && (
                                                            <>
                                                                <span>•</span>
                                                                <span>{task.evidences.length} file{task.evidences.length === 1 ? '' : 's'}</span>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Concise Single Primary Row Action + Link */}
                                                <div className="flex items-center gap-2 shrink-0">
                                                    {(task.can.assistAssignment || task.can.editDetails) && task.status !== 'Completed' && (
                                                        <InlineAssigneePopover
                                                            members={eligibleAssignees}
                                                            selectedIds={
                                                                task.assignees && task.assignees.length > 0
                                                                    ? task.assignees.map((u) => u.id)
                                                                    : task.assignee
                                                                        ? [task.assignee.id]
                                                                        : []
                                                            }
                                                            isSaving={updatingAssigneeTaskId === String(task.id)}
                                                            onCommit={(nextIds) => handleInlineAssignTask(task, nextIds)}
                                                            skillContext={{
                                                                projectId: project.id,
                                                                committeeId: committee.id,
                                                                activityId: task.activity.id,
                                                                taskId: task.id,
                                                                taskTitle: task.title,
                                                                taskDescription: task.description,
                                                            }}
                                                            placeholder="Assign"
                                                            ariaLabel={`Assign members to ${task.title}`}
                                                        />
                                                    )}
                                                    {task.can.review && task.status === 'Under Review' ? (
                                                        <Button
                                                            type="button"
                                                            variant="primary"
                                                            size="sm"
                                                            onClick={() => handleOpenTaskModal(task)}
                                                            className="cursor-pointer"
                                                        >
                                                            Review
                                                        </Button>
                                                    ) : (
                                                        <Button
                                                            type="button"
                                                            variant="secondary"
                                                            size="sm"
                                                            onClick={() => handleOpenTaskModal(task)}
                                                            className="cursor-pointer"
                                                        >
                                                            Open
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                    {totalFilteredTasks > 0 && (
                                        <div className="px-4 py-2 bg-[color:var(--soft-surface)]/25">
                                            <Pagination
                                                compact
                                                currentPage={safeTasksPage}
                                                totalPages={totalTasksPages}
                                                totalItems={totalFilteredTasks}
                                                pageSize={tasksPageSize}
                                                onPageChange={setTasksPage}
                                                onPageSizeChange={(newSize) => {
                                                    setTasksPageSize(newSize);
                                                    setTasksPage(1);
                                                }}
                                                pageSizeOptions={[5, 10, 25]}
                                            />
                                        </div>
                                    )}
                                </Card>
                            ) : null}
                        </div>
                    )}

                    {/* ══ TAB 2: DELIVERABLES (Compact List or Cards View + Filter) ══ */}
                    {activeTab === 'deliverables' && (
                        <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5 flex-wrap">
                                    <h2 className="text-[0.9375rem] font-bold text-slate-900 dark:text-slate-100">
                                        Deliverables ({(committee.activities || []).length})
                                    </h2>
                                    {(committee.activities || []).length > 0 && (
                                        <>
                                            <div
                                                role="group"
                                                aria-label="Deliverables layout view"
                                                className="inline-flex items-center rounded-[8px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] p-0.5"
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() => setDeliverablesViewMode('list')}
                                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer ${
                                                        deliverablesViewMode === 'list'
                                                            ? 'bg-[color:var(--primary)] text-white'
                                                            : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                                    }`}
                                                >
                                                    <LayoutList className="w-3.5 h-3.5" />
                                                    <span>List</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setDeliverablesViewMode('cards')}
                                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-xs font-semibold transition-colors cursor-pointer ${
                                                        deliverablesViewMode === 'cards'
                                                            ? 'bg-[color:var(--primary)] text-white'
                                                            : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                                    }`}
                                                >
                                                    <LayoutGrid className="w-3.5 h-3.5" />
                                                    <span>Cards</span>
                                                </button>
                                            </div>

                                            <FilterPopover
                                                label="Filter"
                                                onReset={() => {
                                                    setDeliverableStatusFilter([]);
                                                    setDeliverableProgressFilter([]);
                                                    setDeliverableProgressSort('all');
                                                }}
                                                groups={[
                                                    {
                                                        key: 'status',
                                                        label: 'Status',
                                                        values: deliverableStatusFilter,
                                                        onMultiChange: setDeliverableStatusFilter,
                                                        options: [
                                                            { value: 'all', label: 'All Status', count: (committee.activities || []).length },
                                                            ...(['Completed', 'Under Review', 'In Progress', 'To Do'] as const).map((st) => ({
                                                                value: st,
                                                                label: st,
                                                                count: (committee.activities || []).filter((a) => a.status === st).length,
                                                                dotClassName: getActivityStatusDot(st),
                                                            })),
                                                        ],
                                                    },
                                                    {
                                                        key: 'progress',
                                                        label: 'Progress',
                                                        values: deliverableProgressFilter,
                                                        onMultiChange: setDeliverableProgressFilter,
                                                        options: buildProgressFilterOptions(committee.activities || [], (a) => a.progress ?? 0),
                                                    },
                                                    {
                                                        key: 'progress-sort',
                                                        label: 'Sort Progress',
                                                        multiple: false,
                                                        value: deliverableProgressSort,
                                                        onChange: (val) => setDeliverableProgressSort((val as ProgressSortOrder) || 'all'),
                                                        options: PROGRESS_SORT_OPTIONS,
                                                    },
                                                ]}
                                            />
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* ClickUp-style Inline Deliverable Creation Card / Trigger (Top) */}
                            {committee.can?.createActivity && (
                                isInlineAddingActivity ? (
                                    <form
                                        onSubmit={handleCreateActivitySubmit}
                                        className="rounded-[12px] border-2 border-slate-800 dark:border-slate-400 bg-[color:var(--card)] p-4 shadow-sm space-y-3"
                                    >
                                        {/* Title + Save ↵ + Cancel */}
                                        <div className="flex items-center gap-2">
                                            <input
                                                type="text"
                                                value={activityData.title}
                                                onChange={(e) => setActivityData('title', e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Escape' && !activityProcessing) {
                                                        setIsInlineAddingActivity(false);
                                                    }
                                                }}
                                                placeholder="Deliverable Name..."
                                                autoFocus
                                                required
                                                className="itask-borderless-input flex-1 min-w-0 bg-transparent text-sm font-semibold text-[color:var(--text)] placeholder:text-[color:var(--muted)]"
                                            />
                                            <button
                                                type="submit"
                                                disabled={activityProcessing || !activityData.title.trim()}
                                                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                                                    activityData.title.trim() && !activityProcessing
                                                        ? 'bg-[color:var(--primary)] text-white hover:opacity-90 shadow-2xs'
                                                        : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)] cursor-not-allowed'
                                                }`}
                                            >
                                                <span>{activityProcessing ? 'Saving...' : 'Save ↵'}</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => !activityProcessing && setIsInlineAddingActivity(false)}
                                                aria-label="Cancel adding deliverable"
                                                className="p-1.5 rounded-lg text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer shrink-0"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        </div>
                                        <InputError message={activityErrors.title} />

                                        {/* Clean ClickUp-style attribute rows */}
                                        <div className="space-y-2 pt-1 text-xs">
                                            {/* Start & Target Due Date */}
                                            <div className="flex flex-wrap items-center gap-2 text-[color:var(--muted)]">
                                                <Calendar className="w-3.5 h-3.5 shrink-0" />
                                                <input
                                                    type="date"
                                                    aria-label="Start Date"
                                                    value={activityData.start_date}
                                                    onChange={(e) => setActivityData('start_date', e.target.value)}
                                                    className="itask-borderless-input bg-transparent text-xs text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] rounded px-1.5 py-1 cursor-pointer"
                                                />
                                                <span className="text-[color:var(--muted)]">→</span>
                                                <input
                                                    type="date"
                                                    aria-label="Target Due Date"
                                                    value={activityData.due_date}
                                                    onChange={(e) => setActivityData('due_date', e.target.value)}
                                                    className="itask-borderless-input bg-transparent text-xs text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] rounded px-1.5 py-1 cursor-pointer"
                                                />
                                            </div>
                                            <InputError message={activityErrors.start_date || activityErrors.due_date} />

                                            {/* Auto-expanding Description */}
                                            <div className="flex items-start gap-2 text-[color:var(--muted)] pt-0.5">
                                                <FileText className="w-3.5 h-3.5 shrink-0 mt-1" />
                                                <textarea
                                                    rows={1}
                                                    value={activityData.description}
                                                    onChange={(e) => {
                                                        setActivityData('description', e.target.value);
                                                        e.currentTarget.style.height = 'auto';
                                                        e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                                                    }}
                                                    placeholder="Add description..."
                                                    className="itask-borderless-input w-full bg-transparent text-xs text-[color:var(--text)] placeholder:text-[color:var(--muted)] resize-none overflow-hidden leading-relaxed py-0.5"
                                                />
                                            </div>
                                            <InputError message={activityErrors.description} />
                                        </div>
                                    </form>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={handleOpenInlineCreateActivity}
                                        className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-[12px] text-[0.8125rem] font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--card)] border border-[color:var(--border)] bg-[color:var(--card)]/70 transition-colors cursor-pointer"
                                    >
                                        <Plus className="w-4 h-4" />
                                        <span>Add Deliverable</span>
                                    </button>
                                )
                            )}

                            {committee.activities && committee.activities.length > 0 ? (
                                filteredDeliverables.length === 0 ? (
                                    <Card padding="none" className="p-6 text-center space-y-2">
                                        <p className="text-sm font-semibold text-[color:var(--text)]">No matching deliverables</p>
                                        <p className="text-xs text-[color:var(--muted)]">
                                            No deliverables match the selected status or progress filter.
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setDeliverableStatusFilter([]);
                                                setDeliverableProgressFilter([]);
                                                setDeliverableProgressSort('all');
                                            }}
                                            className="text-xs font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                                        >
                                            Reset filters
                                        </button>
                                    </Card>
                                ) : deliverablesViewMode === 'list' ? (
                                    <Card padding="none" className="divide-y divide-[color:var(--border)] overflow-hidden">
                                        {paginatedDeliverables.map((act) => {
                                            const assignedName =
                                                act.assignee_names && act.assignee_names.length > 0
                                                    ? act.assignee_names.join(', ')
                                                    : 'Unassigned';
                                            const actVal = Math.round(act.progress ?? 0);
                                            const isDone = act.status === 'Completed' || actVal >= 100;
                                            const actStyles = getProgressBarGradient(actVal, isDone);

                                            return (
                                                <Link
                                                    key={act.id}
                                                    href={`/projects/${project.id}/committees/${committee.id}/activities/${act.id}`}
                                                    className="group px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[color:var(--soft-surface)]/50 transition-colors"
                                                >
                                                    <div className="min-w-0 flex-1 space-y-0.5">
                                                        <div className="flex items-center gap-2 min-w-0">
                                                            <span className="text-sm font-semibold text-[color:var(--text)] group-hover:text-[color:var(--primary)] truncate transition-colors">
                                                                {act.title}
                                                            </span>
                                                        </div>
                                                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                                                            <span>{assignedName}</span>
                                                            <span>·</span>
                                                            <span>{act.completed_tasks_count}/{act.tasks_count} tasks</span>
                                                            <span>·</span>
                                                            <span>{act.due_date ? `Due ${act.due_date}` : 'No deadline'}</span>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-3 shrink-0">
                                                        <div className="hidden sm:flex items-center gap-2 w-28">
                                                            <div className="flex-1 h-1.5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden">
                                                                <div
                                                                    className={`h-full rounded-full ${actStyles.barGradient}`}
                                                                    style={{ width: `${actVal > 0 ? Math.max(3, actVal) : 0}%` }}
                                                                />
                                                            </div>
                                                            <span className="text-xs font-bold tabular-nums text-[color:var(--text)] w-8 text-right">
                                                                {actVal}%
                                                            </span>
                                                        </div>
                                                        {act.status && act.status !== 'To Do' && (
                                                            <span
                                                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold border shrink-0 ${getActivityStatusBadge(
                                                                    act.status
                                                                )}`}
                                                            >
                                                                <span className={`w-1.5 h-1.5 rounded-full ${getActivityStatusDot(act.status)}`} />
                                                                <span>{act.status}</span>
                                                            </span>
                                                        )}
                                                    </div>
                                                </Link>
                                            );
                                        })}
                                        {totalFilteredDeliverables > 0 && (
                                            <div className="px-4 py-2 bg-[color:var(--soft-surface)]/25">
                                                <Pagination
                                                    compact
                                                    currentPage={safeDeliverablesPage}
                                                    totalPages={totalDeliverablesPages}
                                                    totalItems={totalFilteredDeliverables}
                                                    pageSize={deliverablesPageSize}
                                                    onPageChange={setDeliverablesPage}
                                                    onPageSizeChange={(newSize) => {
                                                        setDeliverablesPageSize(newSize);
                                                        setDeliverablesPage(1);
                                                    }}
                                                    pageSizeOptions={[5, 10, 25]}
                                                />
                                            </div>
                                        )}
                                    </Card>
                                ) : (
                                    <div className="space-y-3">
                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                                            {paginatedDeliverables.map((act) => {
                                            const assignedName =
                                                act.assignee_names && act.assignee_names.length > 0
                                                    ? act.assignee_names.join(', ')
                                                    : 'Unassigned';
                                            const actVal = Math.round(act.progress ?? 0);
                                            const isDone = act.status === 'Completed' || actVal >= 100;
                                            const actStyles = getProgressBarGradient(actVal, isDone);

                                            return (
                                                <Link
                                                    key={act.id}
                                                    href={`/projects/${project.id}/committees/${committee.id}/activities/${act.id}`}
                                                    className="group block rounded-[12px] h-full"
                                                >
                                                    <Card
                                                        padding="none"
                                                        className="p-4 h-full flex flex-col justify-between gap-2.5 hover:border-[color:var(--primary)] transition-colors cursor-pointer"
                                                    >
                                                        <div className="space-y-2">
                                                            <div className="flex items-start justify-between gap-2">
                                                                <h3 className="text-sm font-bold text-[color:var(--text)] group-hover:text-[color:var(--primary)] line-clamp-2 leading-snug transition-colors">
                                                                    {act.title}
                                                                </h3>
                                                                <span className="text-xs font-bold text-[color:var(--text)] tabular-nums shrink-0">
                                                                    {actVal}%
                                                                </span>
                                                            </div>

                                                            <div className="w-full h-1.5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden">
                                                                <div
                                                                    className={`h-full rounded-full ${actStyles.barGradient}`}
                                                                    style={{ width: `${actVal > 0 ? Math.max(3, actVal) : 0}%` }}
                                                                />
                                                            </div>

                                                            {act.description && (
                                                                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                                                                    {act.description}
                                                                </p>
                                                            )}
                                                        </div>

                                                        <div className="flex items-center justify-between gap-2 pt-1 text-xs text-slate-500 dark:text-slate-400">
                                                            <span className="truncate">
                                                                {assignedName} · {act.completed_tasks_count}/{act.tasks_count} tasks
                                                            </span>
                                                            {act.status && act.status !== 'To Do' && (
                                                                <span
                                                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.625rem] font-semibold border shrink-0 ${getActivityStatusBadge(
                                                                        act.status
                                                                    )}`}
                                                                >
                                                                    <span className={`w-1.5 h-1.5 rounded-full ${getActivityStatusDot(act.status)}`} />
                                                                    <span>{act.status}</span>
                                                                </span>
                                                            )}
                                                        </div>
                                                    </Card>
                                                </Link>
                                            );
                                        })}
                                        </div>
                                        {totalFilteredDeliverables > 0 && (
                                            <div className="px-4 py-2 rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card)]">
                                                <Pagination
                                                    compact
                                                    currentPage={safeDeliverablesPage}
                                                    totalPages={totalDeliverablesPages}
                                                    totalItems={totalFilteredDeliverables}
                                                    pageSize={deliverablesPageSize}
                                                    onPageChange={setDeliverablesPage}
                                                    onPageSizeChange={(newSize) => {
                                                        setDeliverablesPageSize(newSize);
                                                        setDeliverablesPage(1);
                                                    }}
                                                    pageSizeOptions={[5, 10, 25]}
                                                />
                                            </div>
                                        )}
                                    </div>
                                )
                            ) : !isInlineAddingActivity ? (
                                <div className="py-8 px-4 text-center rounded-xl border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)]/40">
                                    <ListTodo className="w-7 h-7 text-slate-400 dark:text-slate-500 mx-auto mb-2" />
                                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">No deliverables established yet</h4>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
                                        Form deliverables under this committee to organize tasks and assignments.
                                    </p>
                                </div>
                            ) : null}
                        </div>
                    )}

                    {/* ══ TAB 3: GANTT ══ */}
                    {activeTab === 'gantt' && !isPlainMember && (
                        <div className="space-y-4">
                            <GanttTimeline timeline={timeline} />
                        </div>
                    )}

                    {/* ══ TAB 4: CALENDAR ══ */}
                    {activeTab === 'calendar' && (
                        <WorkspaceCalendarPanel
                            events={calendarEvents}
                            showProjectDeadlineFilter={false}
                            emptyTitle="No committee deadlines scheduled for this day."
                        />
                    )}

                    {/* ══ TAB 5: FILES (Committee Files + Exclusive Event-Wide Share Toggle) ══ */}
                    {activeTab === 'files' && (
                        <Card padding="none" className="p-4 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[color:var(--border)]">
                                <div>
                                    <h2 className="text-[0.9375rem] font-bold text-[color:var(--text)]">Committee Files &amp; Evidence (MOVs)</h2>
                                    <p className="text-xs text-[color:var(--muted)] mt-0.5">
                                        Files uploaded inside this committee’s tasks stay private unless the Committee Chair shares them event-wide.
                                    </p>
                                </div>
                                {shareFeedback && (
                                    <span className="text-xs font-medium text-[color:var(--primary)]">
                                        {shareFeedback}
                                    </span>
                                )}
                            </div>

                            {committeeFiles.length === 0 ? (
                                <div className="py-6 px-4 text-center rounded-lg border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)]/40 space-y-1.5">
                                    <Paperclip className="w-6 h-6 text-slate-400 dark:text-slate-500 mx-auto" />
                                    <p className="text-sm font-semibold text-[color:var(--text)]">No committee files uploaded yet</p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Task evidence / Means of Verification (MOV) files uploaded inside this committee appear here.
                                    </p>
                                </div>
                            ) : (
                                <div className="divide-y divide-[color:var(--border)]">
                                    {committeeFiles.map((file) => (
                                        <div key={file.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <div className="flex items-start gap-3 min-w-0">
                                                <div className="w-9 h-9 rounded-[6px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] flex items-center justify-center text-[color:var(--primary)] shrink-0">
                                                    <Paperclip className="w-4 h-4" />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="text-sm font-semibold text-[color:var(--text)] truncate">
                                                            {file.original_name}
                                                        </span>
                                                        {file.is_shared_event_wide && (
                                                            <Badge variant="accent">Shared Event-Wide</Badge>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-[color:var(--muted)] mt-0.5">
                                                        {file.file_size_formatted} · {file.activity_title} › {file.task_title}
                                                        {file.uploader ? ` · By ${file.uploader.name}` : ''}
                                                    </p>
                                                    {file.remarks && (
                                                        <p className="text-[0.6875rem] text-[color:var(--muted)] italic mt-0.5">
                                                            {file.remarks}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-2 shrink-0">
                                                {file.can.toggleShare && (
                                                    <Button
                                                        type="button"
                                                        variant={file.is_shared_event_wide ? 'secondary' : 'outline'}
                                                        size="sm"
                                                        disabled={togglingShareId === file.id}
                                                        onClick={() => handleToggleFileShare(file)}
                                                        className="cursor-pointer"
                                                    >
                                                        <Share2 className="w-3.5 h-3.5 mr-1.5" />
                                                        <span>{file.is_shared_event_wide ? 'Make Private' : 'Share Event-Wide'}</span>
                                                    </Button>
                                                )}
                                                <a href={file.download_url} download={file.original_name}>
                                                    <Button type="button" variant="outline" size="sm" className="cursor-pointer">
                                                        <Download className="w-3.5 h-3.5 mr-1.5" />
                                                        <span>Download</span>
                                                    </Button>
                                                </a>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </Card>
                    )}

                    {/* ══ TAB 6: CHAT ══ */}
                    {activeTab === 'chat' && (
                        <Card padding="none" className="p-4 space-y-3">
                            {committeeChat?.can_access && committeeChat.url ? (
                                <>
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[color:var(--border)]">
                                        <div>
                                            <h2 className="text-base font-bold text-[color:var(--text)]">{committeeChat.name}</h2>
                                            <p className="text-[0.8125rem] text-[color:var(--muted)] mt-0.5">
                                                Private committee workspace channel for assigned Chair, Co-Chairs, and Members.
                                            </p>
                                        </div>
                                        <Link href={committeeChat.url}>
                                            <Button variant="primary" size="sm" className="cursor-pointer">
                                                <MessageSquare className="w-4 h-4 mr-1.5" />
                                                <span>Open Full Chat</span>
                                            </Button>
                                        </Link>
                                    </div>

                                    {committeeChat.recent_messages.length === 0 ? (
                                        <p className="text-xs text-[color:var(--muted)] italic py-4 text-center">
                                            No messages yet in this committee chat. Open the chat to start collaborating.
                                        </p>
                                    ) : (
                                        <div className="space-y-2.5">
                                            {committeeChat.recent_messages.map((msg) => (
                                                <div
                                                    key={msg.id}
                                                    className="p-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)] text-xs space-y-1"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="font-semibold text-[color:var(--text)]">{msg.sender_name}</span>
                                                        <span className="text-[0.6875rem] text-[color:var(--muted)]">{msg.created_at_human}</span>
                                                    </div>
                                                    <p className="text-[color:var(--text)]">{msg.body}</p>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </>
                            ) : (
                                <div className="py-8 text-center space-y-2">
                                    <Lock className="w-8 h-8 text-[color:var(--muted)] mx-auto opacity-60" />
                                    <h3 className="text-sm font-bold text-[color:var(--text)]">Committee Chat Restricted</h3>
                                    <p className="text-xs text-[color:var(--muted)] max-w-md mx-auto">
                                        Committee chat is restricted to this committee’s assigned Committee Chair, Committee Co-Chairs, and Members.
                                    </p>
                                </div>
                            )}
                        </Card>
                    )}

                    {/* ══ TAB 7: MEMBERS (Clean Flat Roster; Member Management scoped to Committee Chair) ══ */}
                    {activeTab === 'members' && (
                        <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                <h2 className="text-[0.9375rem] font-bold text-slate-900 dark:text-slate-100">
                                    Committee Members ({committee.members.length})
                                </h2>
                                <div className="flex items-center gap-2">
                                    {committee.can?.designateCoChair && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => {
                                                setCoChairError(null);
                                                setSelectedCoChairUserId('');
                                                setIsCoChairModalOpen(true);
                                            }}
                                            className="cursor-pointer text-amber-700 border-amber-200 hover:bg-amber-50 dark:text-amber-300 dark:border-amber-800/50"
                                        >
                                            <UserCheck className="w-3.5 h-3.5 mr-1.5" />
                                            <span>Co-Chairs ({committee.coChairs?.length || 0})</span>
                                        </Button>
                                    )}
                                    {canManageCommitteeMembers && (
                                        <Button
                                            type="button"
                                            variant="primary"
                                            size="sm"
                                            onClick={handleOpenAssignModal}
                                            className="cursor-pointer"
                                        >
                                            <UserPlus className="w-3.5 h-3.5 mr-1.5" />
                                            <span>Assign Members</span>
                                        </Button>
                                    )}
                                </div>
                            </div>

                            {committee.members.length === 0 && !committee.head ? (
                                <div className="py-8 px-4 text-center rounded-xl border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)]/40">
                                    <Users className="w-7 h-7 text-slate-400 dark:text-slate-500 mx-auto mb-2" />
                                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">No members assigned</h4>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto mt-1">
                                        No personnel have been assigned to this committee yet.
                                    </p>
                                </div>
                            ) : (
                                <Card padding="none" className="divide-y divide-[color:var(--border)] overflow-hidden">
                                    {committee.head && (
                                        <div className="px-4 py-3 flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-bold text-xs flex items-center justify-center shrink-0">
                                                    {getInitials(committee.head.name)}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                                            {committee.head.name}
                                                        </p>
                                                        {currentUserId && committee.head.id === currentUserId && (
                                                            <span className="text-[0.625rem] px-1.5 py-0.2 rounded font-semibold bg-orange-100 dark:bg-orange-950/40 text-[color:var(--primary)] border border-orange-200 dark:border-orange-800/50">
                                                                You
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                                        Committee Chair
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {committee.members.map((member) => (
                                        <div key={member.id} className="px-4 py-3 space-y-2">
                                            <div className="flex items-center justify-between gap-3">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className={`w-8 h-8 rounded-full font-bold text-xs flex items-center justify-center shrink-0 ${getAvatarColor(member.name)}`}>
                                                        {getInitials(member.name)}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                            <Link
                                                                href={`/users/${member.id}`}
                                                                className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-[color:var(--primary)] hover:underline truncate"
                                                            >
                                                                {member.name}
                                                            </Link>
                                                            {member.is_co_chair && (
                                                                <span className="text-[0.625rem] px-1.5 py-0.5 rounded-full font-bold bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/40 inline-flex items-center gap-0.5">
                                                                    <UserCheck className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" />
                                                                    Co-Chair
                                                                </span>
                                                            )}
                                                            {currentUserId && member.id === currentUserId && (
                                                                <span className="text-[0.625rem] px-1.5 py-0.2 rounded font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40">
                                                                    You
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                                            {member.is_co_chair ? 'Member · Committee Co-Chair' : 'Member'}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="shrink-0 flex items-center gap-3">
                                                    <div className="hidden sm:flex items-center gap-2 w-24">
                                                        <div className="flex-1 h-1.5 rounded-full bg-[color:var(--soft-surface)] overflow-hidden">
                                                            <div
                                                                className={`h-full rounded-full ${getProgressBarGradient(member.progress ?? 0).barGradient}`}
                                                                style={{ width: `${member.progress ?? 0}%` }}
                                                            />
                                                        </div>
                                                    </div>
                                                    <div className="text-right">
                                                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                                                            {member.progress ?? 0}%
                                                        </span>
                                                        <p className="text-[0.6875rem] text-slate-500 dark:text-slate-400">
                                                            {member.tasks_count ?? 0} task{(member.tasks_count ?? 0) === 1 ? '' : 's'}
                                                        </p>
                                                    </div>

                                                    {(committee.can?.designateCoChair || canManageCommitteeMembers) && (
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                                <button
                                                                    type="button"
                                                                    className="p-1.5 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)] text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                                                    aria-label={`Actions for ${member.name}`}
                                                                >
                                                                    <MoreHorizontal className="w-3.5 h-3.5" />
                                                                </button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent align="end" className="w-48 bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] shadow-lg">
                                                                {committee.can?.designateCoChair && (
                                                                    <DropdownMenuItem
                                                                        onClick={() => member.is_co_chair ? handleRemoveCoChair(member.id) : handleDesignateCoChair(member.id)}
                                                                        disabled={coChairProcessing}
                                                                        className="text-xs cursor-pointer"
                                                                    >
                                                                        <UserCheck className="w-3.5 h-3.5 mr-2 text-amber-600" />
                                                                        {member.is_co_chair ? 'Remove Co-Chair role' : 'Designate as Co-Chair'}
                                                                    </DropdownMenuItem>
                                                                )}
                                                                {canManageCommitteeMembers && (
                                                                    <DropdownMenuItem
                                                                        onClick={() => handleOpenRemoveMemberModal(member)}
                                                                        className="text-xs text-rose-600 cursor-pointer"
                                                                    >
                                                                        <UserMinus className="w-3.5 h-3.5 mr-2" />
                                                                        Remove from committee
                                                                    </DropdownMenuItem>
                                                                )}
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </Card>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* ── Assign Member Modal ── */}
            <Modal
                isOpen={isAssignModalOpen}
                onClose={() => !assignProcessing && setIsAssignModalOpen(false)}
                title="Assign Committee Members"
                description={`Select verified personnel to assign to ${committee.name}, including event participants and other institutional accounts not yet added to the event.`}
                maxWidth="2xl"
            >
                <form onSubmit={handleAssignMemberSubmit} className="space-y-4 pt-1">
                    {eligibleMembers.length > 0 ? (
                        <div className="space-y-3">
                            {/* AI Screening & Recommendation Banner */}
                            <div className="p-3.5 rounded-xl bg-[color:var(--soft-surface)]/60 border border-[color:var(--border)] space-y-2.5">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <div className="p-1.5 rounded-lg bg-[color:var(--primary)]/15 text-[color:var(--primary)] shrink-0">
                                            <Sparkles className="w-4 h-4 stroke-[2]" />
                                        </div>
                                        <div>
                                            <h4 className="text-xs font-bold text-[color:var(--text)] flex items-center gap-1.5 flex-wrap">
                                                <span>Competency &amp; Resume Eligibility Screening</span>
                                                {memberLlmProvenance && (
                                                    <span className="px-1.5 py-0.5 rounded text-[0.625rem] font-semibold bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--muted)]">
                                                        {memberLlmProvenance.used
                                                            ? `● Ollama Assisted (${memberLlmProvenance.model || 'LLM'})`
                                                            : memberLlmProvenance.mode === 'ollama_fallback'
                                                            ? '● Ollama Unavailable — Fallback'
                                                            : '● Deterministic Formula'}
                                                    </span>
                                                )}
                                            </h4>
                                            <p className="text-[0.6875rem] text-[color:var(--muted)]">
                                                Ranks candidates against <strong>{committee.name}</strong> competencies using verified 18-skill ratings.
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 flex-wrap shrink-0 self-start sm:self-auto">
                                        <label className="inline-flex items-center gap-1.5 text-[0.6875rem] font-medium text-[color:var(--text)] cursor-pointer select-none">
                                            <input
                                                type="checkbox"
                                                checked={useOllamaForMembers}
                                                onChange={(e) => setUseOllamaForMembers(e.target.checked)}
                                                disabled={isRecommending}
                                                className="rounded border-[color:var(--border)] text-[color:var(--primary)]"
                                            />
                                            <span>Use Ollama AI</span>
                                        </label>
                                        {(recommendations !== null || excludedCandidates !== null || memberLlmProvenance !== null || memberNeedsClarification) && !isRecommending && (
                                            <button
                                                type="button"
                                                onClick={handleClearMatching}
                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-medium rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                                <span>Clear matching</span>
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => handleFetchRecommendations(memberSkillIds)}
                                            disabled={isRecommending}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold rounded-lg bg-[color:var(--primary)] text-white hover:opacity-90 disabled:opacity-50 transition-colors cursor-pointer"
                                        >
                                            <Sparkles className={`w-3.5 h-3.5 ${isRecommending ? 'animate-spin' : ''}`} />
                                            <span>{isRecommending ? 'Evaluating...' : 'Rank by Suitability'}</span>
                                        </button>
                                    </div>
                                </div>

                                {skillCatalog.length > 0 && (
                                    <SkillRequirementPicker
                                        key={`committee-skill-picker-${committee.id}-${isAssignModalOpen ? 'open' : 'closed'}`}
                                        skillCatalog={skillCatalog}
                                        selectedIds={memberSkillIds}
                                        onChange={setMemberSkillIds}
                                        disabled={isRecommending}
                                        label="Relevant Committee Competencies"
                                        helperText="Pre-populated from committee deliverables when available. Check, uncheck, or add skills and click Rank by Suitability to evaluate against your chosen competencies."
                                    />
                                )}

                                {recommendationError && (
                                    <p className="text-[0.6875rem] text-[color:var(--status-danger-text)]">
                                        {recommendationError}
                                    </p>
                                )}

                                {memberNeedsClarification && (
                                    <p className="text-[0.6875rem] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
                                        {memberClarificationMessage || 'No relevant competencies could be identified from the committee deliverables yet. Manual selection remains available below.'}
                                    </p>
                                )}

                                {recommendations && recommendations.length === 0 && !memberNeedsClarification && (
                                    <p className="text-[0.6875rem] text-[color:var(--muted)] pt-1 border-t border-[color:var(--border)]">
                                        No qualified personnel matched the committee competencies. Manual selection remains available below.
                                    </p>
                                )}
                            </div>

                            {/* Search input and Quick actions */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="relative flex-1">
                                    <input
                                        type="text"
                                        placeholder="Search members by name or email..."
                                        value={memberSearchQuery}
                                        onChange={(e) => setMemberSearchQuery(e.target.value)}
                                        className="w-full pl-3 pr-8 py-1.5 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-lg shadow-xs focus:outline-none focus:ring-2 focus:ring-[color:var(--primary)]/20 focus:border-[color:var(--primary)] transition-colors placeholder:text-[color:var(--muted)]"
                                    />
                                    {memberSearchQuery && (
                                        <button
                                            type="button"
                                            onClick={() => setMemberSearchQuery('')}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>
                                {assignData.user_ids.length > 0 && (
                                    <div className="flex items-center gap-2 text-xs shrink-0">
                                        <button
                                            type="button"
                                            onClick={handleDeselectAll}
                                            className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:underline cursor-pointer"
                                        >
                                            Deselect All
                                        </button>
                                    </div>
                                )}
                            </div>

                            {/* Member List */}
                            <div className="max-h-80 overflow-y-auto divide-y divide-[color:var(--border)] border border-[color:var(--border)] rounded-xl">
                                {sortedEligibleMembers.map((member) => {
                                    const hasMatchingActive =
                                        recommendations !== null ||
                                        excludedCandidates !== null ||
                                        memberLlmProvenance !== null ||
                                        memberNeedsClarification;
                                    const isSelected = assignData.user_ids.includes(member.id);
                                    const rec = hasMatchingActive
                                        ? recommendations?.find(
                                              (r) =>
                                                  r.user_id === member.id &&
                                                  (r.suitability_score ?? 0) >= 60 &&
                                                  !r.exclusion_reason
                                          )
                                        : undefined;
                                    const excl =
                                        hasMatchingActive && !rec
                                            ? excludedCandidates?.find((r) => r.user_id === member.id)
                                            : undefined;
                                    const skills = hasMatchingActive
                                        ? rec?.extracted_skills || excl?.extracted_skills || member.resume?.skills || []
                                        : [];
                                    const score = hasMatchingActive ? (rec?.suitability_score ?? undefined) : undefined;
                                    const status = hasMatchingActive
                                        ? rec?.eligibility_status || member.resume?.eligibility_status
                                        : undefined;
                                    const isOutsideEvent =
                                        member.is_event_participant === false ||
                                        rec?.is_event_participant === false ||
                                        excl?.is_event_participant === false;
                                    const shortContext = formatShortContext(member.context);

                                    return (
                                        <div
                                            key={member.id}
                                            onClick={() => toggleMemberSelection(member.id)}
                                            className={`p-3 flex items-start gap-3 transition-colors cursor-pointer select-none ${isSelected ? 'bg-orange-50/70 dark:bg-orange-950/25' : 'bg-[color:var(--card)] hover:bg-[color:var(--soft-surface)]'
                                                }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onChange={() => { }} // parent onClick handles toggle
                                                className="w-4 h-4 mt-0.5 rounded text-[color:var(--primary)] border-[color:var(--border)] bg-[color:var(--card)] focus:ring-[color:var(--primary)]/20 cursor-pointer shrink-0"
                                            />
                                            <div className="min-w-0 flex-1 space-y-1.5">
                                                {/* Row 1: Name (left) | Assigned to / Not part of event (right) */}
                                                <div className="flex items-center justify-between gap-2">
                                                    <p className="text-xs font-semibold text-[color:var(--text)] truncate">
                                                        {member.name}
                                                    </p>

                                                    {isOutsideEvent ? (
                                                        <span
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.625rem] font-semibold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 shrink-0 whitespace-nowrap"
                                                            title="User is not currently part of this event"
                                                        >
                                                            <UserX className="w-3 h-3 text-purple-600 dark:text-purple-400 shrink-0" />
                                                            <span>Outside Event</span>
                                                        </span>
                                                    ) : shortContext ? (
                                                        <span
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.625rem] font-medium bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900/40 shrink-0 max-w-[210px]"
                                                            title={member.context ?? undefined}
                                                        >
                                                            <Info className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                                                            <span className="truncate">{shortContext}</span>
                                                        </span>
                                                    ) : null}
                                                </div>

                                                {/* Row 2: Match eligibility */}
                                                {(score !== undefined || rec?.exclusion_reason) && (
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        <span className={`px-2 py-0.5 rounded-full text-[0.625rem] font-bold whitespace-nowrap shrink-0 ${
                                                            rec?.exclusion_reason
                                                                ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
                                                                : (score ?? 0) >= 85
                                                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                                                                : (score ?? 0) >= 60
                                                                    ? 'bg-teal-100 text-teal-800 dark:bg-teal-950/50 dark:text-teal-300 border border-teal-300 dark:border-teal-800'
                                                                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                                                            }`}>
                                                            {score !== undefined ? `${score}% Match` : 'Insufficient Info'} • {status || 'Not Qualified'}
                                                        </span>
                                                    </div>
                                                )}

                                                {/* Row 3: Matched / CV Skills */}
                                                {skills.length > 0 && (
                                                    <div className="flex items-center gap-1 flex-wrap pt-0.5">
                                                        <span className="text-[0.625rem] text-[color:var(--muted)] font-medium shrink-0">Skills:</span>
                                                        {skills.map((s, idx) => (
                                                            <span
                                                                key={idx}
                                                                className="px-1.5 py-0.5 rounded text-[0.625rem] bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)]"
                                                            >
                                                                {s}
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}

                                {sortedEligibleMembers.length === 0 && (
                                    <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                                        No members match "{memberSearchQuery}".
                                    </div>
                                )}
                            </div>

                            <InputError message={assignErrors.user_id || assignErrors.user_ids} />
                        </div>
                    ) : (
                        <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                            <div className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-200">
                                <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                                <span>No Eligible Members Available</span>
                            </div>
                            <p className="leading-relaxed">
                                All eligible verified users are already assigned to this committee.
                            </p>
                        </div>
                    )}

                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-between gap-2.5">
                        <span className="text-xs text-[color:var(--muted)]">
                            {assignData.user_ids.length > 0
                                ? `${assignData.user_ids.length} member${assignData.user_ids.length === 1 ? '' : 's'} selected`
                                : 'No members selected'}
                        </span>
                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIsAssignModalOpen(false)}
                                disabled={assignProcessing}
                            >
                                Cancel
                            </Button>
                            {eligibleMembers.length > 0 && (
                                <Button
                                    type="submit"
                                    variant="primary"
                                    isLoading={assignProcessing}
                                    disabled={assignProcessing || assignData.user_ids.length === 0}
                                >
                                    {assignData.user_ids.length > 1
                                        ? `Assign (${assignData.user_ids.length}) Members`
                                        : 'Assign Member'}
                                </Button>
                            )}
                        </div>
                    </div>
                </form>
            </Modal>

            {/* ── Upload & Scan Candidate Resume Modal ── */}
            <Modal
                isOpen={isResumeModalOpen}
                onClose={() => !resumeUploadProcessing && setIsResumeModalOpen(false)}
                title="Attach Candidate Resume / CV"
                description={`Upload resume or CV document for ${userForResume?.name ?? 'candidate'} for Ollama AI eligibility analysis.`}
                maxWidth="md"
            >
                <form onSubmit={handleUploadResumeSubmit} className="space-y-4 pt-1">
                    <div className="space-y-2">
                        <Label htmlFor="resume-file" required>
                            Select Resume / CV Document (PDF, Image, or Word)
                        </Label>
                        <input
                            id="resume-file"
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg,.docx,.txt"
                            onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
                            className="w-full text-xs text-slate-500 dark:text-slate-400 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[color:var(--color-brand-action-orange)] file:text-white hover:file:opacity-95 cursor-pointer border border-slate-300 dark:border-slate-700 rounded-lg p-2 bg-white dark:bg-[#14181F]"
                            required
                        />
                        <p className="text-[0.6875rem] text-slate-500 dark:text-slate-400">
                            Supports PDF resumes or scanned image CVs (PNG/JPG). Ollama will extract skills, certifications, and evaluate role eligibility.
                        </p>
                    </div>

                    {resumeUploadError && (
                        <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 text-xs text-rose-700 dark:text-rose-300">
                            {resumeUploadError}
                        </div>
                    )}

                    {resumeUploadSuccess && (
                        <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 font-medium">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span>{resumeUploadSuccess}</span>
                        </div>
                    )}

                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setIsResumeModalOpen(false)}
                            disabled={resumeUploadProcessing}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            isLoading={resumeUploadProcessing}
                            disabled={resumeUploadProcessing || !resumeFile}
                        >
                            <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                            <span>Upload & Scan with Ollama</span>
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* ── Remove Member Confirmation Modal ── */}
            <Modal
                isOpen={isRemoveMemberModalOpen}
                onClose={handleCloseRemoveMemberModal}
                title="Remove Committee Member"
                description={`Remove ${memberToRemove?.name ?? 'member'} from ${committee.name}?`}
                maxWidth="md"
            >
                <div className="space-y-4 pt-1">
                    <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 text-xs text-rose-800 dark:text-rose-300 space-y-2">
                        <div className="font-bold text-rose-900 dark:text-rose-200">
                            {memberToRemove?.name} ({memberToRemove?.email})
                        </div>
                        <p className="leading-relaxed">
                            This will remove {memberToRemove?.name} from {committee.name}. Historical tasks, submissions, and uploaded evidence remain preserved, while any open incomplete assignments in this committee will be unassigned. Assignments in other committees remain intact.
                        </p>
                    </div>

                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={handleCloseRemoveMemberModal}
                            disabled={removeMemberProcessing}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="danger"
                            onClick={handleConfirmRemoveMember}
                            isLoading={removeMemberProcessing}
                            disabled={removeMemberProcessing}
                        >
                            Remove Member
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* ── Staff Assignment Modal ── */}
            <Modal
                isOpen={isStaffModalOpen}
                onClose={handleCloseStaffModal}
                title={committee.head ? 'Change Committee Chair' : 'Assign Committee Chair'}
                description={`Designate an eligible Committee Chair to oversee ${committee.name}.`}
                maxWidth="md"
            >
                <form onSubmit={handleAssignStaffSubmit} className="space-y-4 pt-1">
                    {committee.head && (
                        <div className="p-3 rounded-lg bg-orange-50/70 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900/40 text-xs text-orange-950 dark:text-orange-200 space-y-1">
                            <span className="font-bold text-[0.6875rem] uppercase tracking-wider text-[color:var(--color-brand-action-orange)]">
                                Current Committee Chair
                            </span>
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {committee.head.name} ({committee.head.email})
                            </div>
                            <div className="text-[0.6875rem] text-slate-500 dark:text-slate-400">
                                Role: Committee Chair
                            </div>
                        </div>
                    )}

                    {availableStaff.length > 0 ? (
                        <div className="space-y-2">
                            <Label htmlFor="assign-staff-select" required>
                                Select Committee Chair
                            </Label>
                            <select
                                id="assign-staff-select"
                                value={staffData.user_id}
                                onChange={(e) => setStaffData('user_id', e.target.value)}
                                className="w-full px-3 py-2 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--color-brand-action-orange)] transition-colors cursor-pointer"
                                required
                            >
                                <option value="">-- Choose an eligible Committee Chair --</option>
                                {availableStaff.map((staff) => {
                                    const isCurrent = staff.id === committee.head?.id;
                                    const otherCommittee = staff.committee_id && staff.committee_id !== committee.id ? staff.committee_name : null;
                                    let label = `${staff.name} (${staff.email})`;
                                    if (isCurrent) {
                                        label += ' — [Currently Assigned]';
                                    } else if (staff.is_event_co_chair) {
                                        label += otherCommittee ? ` — [Event Co-Chair • Assigned to ${otherCommittee}]` : ' — [Event Co-Chair]';
                                    } else if (otherCommittee) {
                                        label += ` — [Assigned to ${otherCommittee}]`;
                                    }
                                    return (
                                        <option key={staff.id} value={staff.id}>
                                            {label}
                                        </option>
                                    );
                                })}
                            </select>
                            <InputError message={staffErrors.user_id} />

                            {staffData.user_id && (() => {
                                const selectedStaff = availableStaff.find(s => String(s.id) === staffData.user_id);
                                if (selectedStaff?.committee_id && selectedStaff.committee_id !== committee.id) {
                                    return (
                                        <div className="p-2.5 rounded-md bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/40 text-xs text-blue-800 dark:text-blue-300 flex items-start gap-2">
                                            <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                                            <span>
                                                <strong>Notice:</strong> {selectedStaff.name} is currently assigned to <strong>{selectedStaff.committee_name}</strong>. Assigning them here will reassign them to this committee.
                                            </span>
                                        </div>
                                    );
                                }
                                return null;
                            })()}
                        </div>
                    ) : (
                        <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                            <div className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-200">
                                <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                                <span>No Eligible Chairperson Available</span>
                            </div>
                            <p className="leading-relaxed">
                                There are currently no eligible Chairpersons available for assignment.
                            </p>
                        </div>
                    )}

                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-between gap-2.5">
                        {committee.head ? (
                            <button
                                type="button"
                                onClick={() => {
                                    setIsStaffModalOpen(false);
                                    setIsUnassignStaffModalOpen(true);
                                }}
                                disabled={staffProcessing}
                                className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                            >
                                Unassign Chairperson
                            </button>
                        ) : (
                            <div />
                        )}
                        <div className="flex items-center gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={handleCloseStaffModal}
                                disabled={staffProcessing}
                            >
                                Cancel
                            </Button>
                            {availableStaff.length > 0 && (
                                <Button
                                    type="submit"
                                    variant="primary"
                                    isLoading={staffProcessing}
                                    disabled={staffProcessing || !staffData.user_id || staffData.user_id === String(committee.head?.id)}
                                >
                                    {committee.head ? 'Update Chairperson' : 'Assign Chairperson'}
                                </Button>
                            )}
                        </div>
                    </div>
                </form>
            </Modal>

            {/* ── Unassign Staff Confirmation Modal ── */}
            <Modal
                isOpen={isUnassignStaffModalOpen}
                onClose={() => !unassignProcessing && setIsUnassignStaffModalOpen(false)}
                title="Unassign Committee Chair"
                description={`Remove Committee Chair assignment from ${committee.name}?`}
                maxWidth="md"
            >
                <div className="space-y-4 pt-1">
                    <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 text-xs text-amber-800 dark:text-amber-300 space-y-2">
                        {committee.head && (
                            <div className="font-bold text-amber-900 dark:text-amber-200">
                                {committee.head.name} ({committee.head.email})
                            </div>
                        )}
                        <p className="leading-relaxed">
                            This will unassign {committee.head?.name} as the Committee Chair. The committee will be left without a designated Committee Chair supervisor until another Committee Chair is assigned.
                        </p>
                    </div>

                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setIsUnassignStaffModalOpen(false)}
                            disabled={unassignProcessing}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="danger"
                            onClick={handleUnassignStaff}
                            isLoading={unassignProcessing}
                            disabled={unassignProcessing}
                        >
                            Unassign Committee Chair
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* ── Edit Committee Modal ── */}
            <Modal
                isOpen={isEditModalOpen}
                onClose={handleCloseEditModal}
                title="Edit Committee"
                description="Update committee name, charter description, or designated Committee Chair."
                maxWidth="md"
            >
                <form onSubmit={handleEditCommitteeSubmit} className="space-y-4 pt-1">
                    <FormField
                        label="Committee Name"
                        id="edit-committee-name"
                        value={editData.name}
                        onChange={(e) => setEditData('name', e.target.value)}
                        error={editErrors.name}
                        required
                        maxLength={255}
                    />

                    <div className="space-y-1">
                        <Label htmlFor="edit-committee-description">Description</Label>
                        <textarea
                            id="edit-committee-description"
                            rows={3}
                            value={editData.description}
                            onChange={(e) => setEditData('description', e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-white dark:bg-[#14181F] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--color-brand-action-orange)] transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-500"
                            placeholder="Functional scope of this committee..."
                        />
                        <InputError message={editErrors.description} />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="edit-committee-staff">
                            Committee Chair (Optional)
                        </Label>
                        {staffOptions.length > 0 ? (
                            <select
                                id="edit-committee-staff"
                                value={editData.user_id}
                                onChange={(e) => setEditData('user_id', e.target.value)}
                                className="w-full px-3 py-2 text-xs bg-white dark:bg-[#14181F] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--color-brand-action-orange)] transition-colors cursor-pointer"
                            >
                                <option value="">-- Unassigned (No Committee Chair) --</option>
                                {staffOptions.map((staff) => (
                                    <option key={staff.id} value={staff.id}>
                                        {staff.name} ({staff.email})
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <div className="p-3 rounded-lg bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-xs text-slate-500 dark:text-slate-400">
                                <p>No eligible Committee Chair assigned to this event yet.</p>
                            </div>
                        )}
                        <InputError message={editErrors.user_id} />
                    </div>

                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={handleCloseEditModal}
                            disabled={editProcessing}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            isLoading={editProcessing}
                            disabled={editProcessing}
                        >
                            Save Changes
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* ── Delete Committee Confirmation Modal ── */}
            <Modal
                isOpen={isDeleteModalOpen}
                onClose={() => !deleteProcessing && setIsDeleteModalOpen(false)}
                title="Remove Committee"
                description={`Are you sure you want to remove ${committee.name}?`}
                maxWidth="md"
            >
                <div className="space-y-4 pt-1">
                    <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 text-xs text-rose-800 dark:text-rose-300 space-y-1">
                        <p className="font-bold text-rose-900 dark:text-rose-200">
                            This will remove the committee from {project.title}.
                        </p>
                        <p className="leading-relaxed">
                            Assigned Chairperson and Members will remain part of the event personnel, but will be unlinked from this committee.
                        </p>
                    </div>

                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setIsDeleteModalOpen(false)}
                            disabled={deleteProcessing}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="danger"
                            onClick={handleDeleteCommittee}
                            isLoading={deleteProcessing}
                            disabled={deleteProcessing}
                        >
                            Remove Committee
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* ── Manage Committee Co-Chairs Modal ── */}
            <Modal
                isOpen={isCoChairModalOpen}
                onClose={() => !coChairProcessing && setIsCoChairModalOpen(false)}
                title="Committee Co-Chair Designations"
                maxWidth="md"
            >
                <div className="space-y-5">
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        Designate committee members as Committee Co-Chairs to assist with assigning committee tasks and sending reminders. Final deliverable and task review remains strictly with the Committee Chair.
                    </p>

                    {/* Current Co-Chairs */}
                    <div className="space-y-2">
                        <h4 className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Current Committee Co-Chairs ({(committee.coChairs || []).length})
                        </h4>
                        {(committee.coChairs || []).length === 0 ? (
                            <div className="p-3.5 rounded-lg border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)] text-center text-xs text-slate-500 dark:text-slate-400">
                                No Committee Co-Chairs currently designated.
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {(committee.coChairs || []).map((cc) => (
                                    <div
                                        key={cc.id}
                                        className="flex items-center justify-between p-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-xs"
                                    >
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-1.5">
                                                <span className="font-bold text-slate-900 dark:text-slate-100">{cc.name}</span>
                                                <span className="text-[0.625rem] px-1.5 py-0.2 rounded-full font-semibold bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900/40">
                                                    Committee Co-Chair
                                                </span>
                                            </div>
                                            <span className="text-[0.6875rem] text-slate-500 dark:text-slate-400">{cc.email}</span>
                                        </div>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            disabled={coChairProcessing}
                                            onClick={() => handleRemoveCoChair(cc.id)}
                                            className="text-rose-600 border-rose-200 dark:border-rose-900/40 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs"
                                        >
                                            Remove
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Form to designate new Co-Chair */}
                    <div className="pt-4 border-t border-[color:var(--border)] space-y-3">
                        <h4 className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Designate New Committee Co-Chair
                        </h4>

                        {(committee.eligibleCoChairs || []).length === 0 ? (
                            <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                                No eligible members available to designate. All committee members are already designated as Co-Chairs.
                            </p>
                        ) : (
                            <div className="space-y-3">
                                <div className="space-y-1">
                                    <Label htmlFor="designate-comm-cochair-select">Select Committee Member</Label>
                                    <select
                                        id="designate-comm-cochair-select"
                                        value={selectedCoChairUserId}
                                        onChange={(e) => setSelectedCoChairUserId(e.target.value)}
                                        className="w-full px-3 py-2 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 cursor-pointer"
                                    >
                                        <option value="">-- Choose an existing committee member --</option>
                                        {(committee.eligibleCoChairs || []).map((m) => (
                                            <option key={m.id} value={m.id}>
                                                {m.name} ({m.email})
                                            </option>
                                        ))}
                                    </select>
                                    {coChairError && <InputError message={coChairError} />}
                                </div>
                                <div className="flex justify-end gap-2 pt-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setIsCoChairModalOpen(false)}
                                        disabled={coChairProcessing}
                                    >
                                        Close
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="primary"
                                        disabled={!selectedCoChairUserId || coChairProcessing}
                                        isLoading={coChairProcessing}
                                        onClick={() => handleDesignateCoChair()}
                                        className="bg-amber-600 hover:bg-amber-700 text-white"
                                    >
                                        Designate as Co-Chair
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </Modal>

            {/* ── Send Task Reminders Modal (Target by Deliverable or Specific Task) ── */}
            <Modal
                isOpen={isRemindModalOpen}
                onClose={() => !bulkRemindProcessing && setIsRemindModalOpen(false)}
                title="Send Task Reminders"
                description="Choose whether to remind assignees across entire deliverables or select specific To Do / In Progress tasks."
                maxWidth="xl"
            >
                <form onSubmit={handleSendScopedReminders} className="space-y-4 pt-1">
                    {/* Mode Switcher + Search */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div
                            role="tablist"
                            aria-label="Reminder target scope"
                            className="inline-flex items-center rounded-[10px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] p-0.5 shrink-0"
                        >
                            <button
                                type="button"
                                role="tab"
                                aria-selected={remindScopeMode === 'deliverables'}
                                onClick={() => {
                                    setRemindScopeMode('deliverables');
                                    setRemindModalError(null);
                                }}
                                className={`px-3 py-1.5 rounded-[8px] text-xs font-semibold transition-colors cursor-pointer ${
                                    remindScopeMode === 'deliverables'
                                        ? 'bg-[color:var(--card)] text-[color:var(--text)] shadow-2xs border border-[color:var(--border)]'
                                        : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                }`}
                            >
                                By Deliverable ({remindableDeliverables.length})
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={remindScopeMode === 'tasks'}
                                onClick={() => {
                                    setRemindScopeMode('tasks');
                                    setRemindModalError(null);
                                }}
                                className={`px-3 py-1.5 rounded-[8px] text-xs font-semibold transition-colors cursor-pointer ${
                                    remindScopeMode === 'tasks'
                                        ? 'bg-[color:var(--card)] text-[color:var(--text)] shadow-2xs border border-[color:var(--border)]'
                                        : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                }`}
                            >
                                Specific Tasks ({remindableTasks.length})
                            </button>
                        </div>

                        <div className="relative flex-1 min-w-[180px] sm:max-w-xs">
                            <Search className="w-3.5 h-3.5 text-[color:var(--muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                value={remindSearchQuery}
                                onChange={(e) => setRemindSearchQuery(e.target.value)}
                                placeholder={
                                    remindScopeMode === 'deliverables'
                                        ? 'Search deliverables or assignees...'
                                        : 'Search tasks or assignees...'
                                }
                                className="w-full pl-8 pr-7 py-1.5 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-lg focus:outline-none focus:border-[color:var(--primary)]"
                            />
                            {remindSearchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setRemindSearchQuery('')}
                                    aria-label="Clear search"
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Quick Select All / Clear */}
                    <div className="flex items-center justify-between text-xs text-[color:var(--muted)] px-0.5">
                        <span>
                            {remindScopeMode === 'deliverables'
                                ? `${selectedRemindActivityIds.length} of ${remindableDeliverables.length} deliverable(s) selected`
                                : `${selectedRemindTaskIds.length} of ${remindableTasks.length} task(s) selected`}
                        </span>
                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                onClick={() => {
                                    if (remindScopeMode === 'deliverables') {
                                        setSelectedRemindActivityIds(remindableDeliverables.map((d) => d.id));
                                    } else {
                                        setSelectedRemindTaskIds(remindableTasks.map((t) => String(t.id)));
                                    }
                                    setRemindModalError(null);
                                }}
                                className="font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                            >
                                Select all
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    if (remindScopeMode === 'deliverables') {
                                        setSelectedRemindActivityIds([]);
                                    } else {
                                        setSelectedRemindTaskIds([]);
                                    }
                                    setRemindModalError(null);
                                }}
                                className="font-semibold text-[color:var(--muted)] hover:text-[color:var(--text)] hover:underline cursor-pointer"
                            >
                                Clear
                            </button>
                        </div>
                    </div>

                    {/* Target Selection List */}
                    <div className="max-h-72 overflow-y-auto rounded-[10px] border border-[color:var(--border)] divide-y divide-[color:var(--border)] bg-[color:var(--card)]">
                        {remindScopeMode === 'deliverables' ? (
                            filteredModalRemindDeliverables.length === 0 ? (
                                <div className="p-6 text-center text-xs text-[color:var(--muted)]">
                                    No matching deliverables with assigned To Do or In Progress tasks.
                                </div>
                            ) : (
                                filteredModalRemindDeliverables.map((deliv) => {
                                    const checked = selectedRemindActivityIds.includes(deliv.id);
                                    return (
                                        <label
                                            key={deliv.id}
                                            className={`flex items-start gap-3 px-3.5 py-2.5 cursor-pointer transition-colors ${
                                                checked
                                                    ? 'bg-[color:var(--soft-surface)]/55'
                                                    : 'hover:bg-[color:var(--soft-surface)]/30'
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() => {
                                                    setSelectedRemindActivityIds((prev) =>
                                                        prev.includes(deliv.id)
                                                            ? prev.filter((id) => id !== deliv.id)
                                                            : [...prev, deliv.id]
                                                    );
                                                    setRemindModalError(null);
                                                }}
                                                className="mt-0.5 rounded border-[color:var(--border)] text-[color:var(--primary)] cursor-pointer"
                                            />
                                            <div className="min-w-0 flex-1 space-y-0.5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-xs font-semibold text-[color:var(--text)] truncate">
                                                        {deliv.title}
                                                    </span>
                                                    <span className="text-[0.6875rem] font-semibold px-2 py-0.5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--muted)] shrink-0 tabular-nums">
                                                        {deliv.tasks.length} {deliv.tasks.length === 1 ? 'task' : 'tasks'}
                                                    </span>
                                                </div>
                                                <p className="text-[0.6875rem] text-[color:var(--muted)] truncate">
                                                    Assignees: {deliv.recipientNames.join(', ')}
                                                </p>
                                            </div>
                                        </label>
                                    );
                                })
                            )
                        ) : filteredModalRemindTasks.length === 0 ? (
                            <div className="p-6 text-center text-xs text-[color:var(--muted)]">
                                No matching To Do or In Progress tasks found.
                            </div>
                        ) : (
                            filteredModalRemindTasks.map((t) => {
                                const tid = String(t.id);
                                const checked = selectedRemindTaskIds.includes(tid);
                                const recipients = getTaskReminderRecipients(t);
                                return (
                                    <label
                                        key={tid}
                                        className={`flex items-start gap-3 px-3.5 py-2.5 cursor-pointer transition-colors ${
                                            checked
                                                ? 'bg-[color:var(--soft-surface)]/55'
                                                : 'hover:bg-[color:var(--soft-surface)]/30'
                                        }`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => {
                                                setSelectedRemindTaskIds((prev) =>
                                                    prev.includes(tid)
                                                        ? prev.filter((id) => id !== tid)
                                                        : [...prev, tid]
                                                );
                                                setRemindModalError(null);
                                            }}
                                            className="mt-0.5 rounded border-[color:var(--border)] text-[color:var(--primary)] cursor-pointer"
                                        />
                                        <div className="min-w-0 flex-1 space-y-0.5">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-xs font-semibold text-[color:var(--text)]">
                                                    {t.title}
                                                </span>
                                                <span
                                                    className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[0.625rem] font-semibold border ${getActivityStatusBadge(
                                                        t.status
                                                    )}`}
                                                >
                                                    {t.status}
                                                </span>
                                            </div>
                                            <p className="text-[0.6875rem] text-[color:var(--muted)] truncate">
                                                Deliverable: {t.activity?.title || 'Unknown'} · {recipients.map((u) => u.name).join(', ')}
                                                {t.due_date ? ` · Due ${t.due_date}` : ''}
                                            </p>
                                        </div>
                                    </label>
                                );
                            })
                        )}
                    </div>

                    {remindModalError && <InputError message={remindModalError} />}

                    {/* Footer Summary + Actions */}
                    <div className="pt-2 border-t border-[color:var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <span className="text-xs text-[color:var(--muted)]">
                            Will notify{' '}
                            <strong className="text-[color:var(--text)]">{selectedRemindRecipientCount}</strong>{' '}
                            {selectedRemindRecipientCount === 1 ? 'assignee' : 'assignees'} across{' '}
                            <strong className="text-[color:var(--text)]">{effectiveSelectedRemindTasks.length}</strong>{' '}
                            {effectiveSelectedRemindTasks.length === 1 ? 'task' : 'tasks'}.
                        </span>
                        <div className="flex items-center justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIsRemindModalOpen(false)}
                                disabled={bulkRemindProcessing}
                                className="cursor-pointer"
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="primary"
                                isLoading={bulkRemindProcessing}
                                disabled={bulkRemindProcessing || effectiveSelectedRemindTasks.length === 0}
                                className="cursor-pointer"
                            >
                                <Bell className="w-3.5 h-3.5 mr-1.5" />
                                <span>
                                    {bulkRemindProcessing
                                        ? 'Sending...'
                                        : `Send Reminders (${effectiveSelectedRemindTasks.length})`}
                                </span>
                            </Button>
                        </div>
                    </div>
                </form>
            </Modal>

            {/* ── Committee Chair Task Review Modal (Approve / Return) ── */}
            <Modal
                isOpen={Boolean(reviewTargetTask)}
                onClose={() => !reviewProcessing && setReviewTargetTask(null)}
                title="Review Task Submission"
                description={reviewTargetTask ? `Final review for "${reviewTargetTask.title}"` : undefined}
                maxWidth="md"
            >
                {reviewTargetTask && (
                    <form onSubmit={handleReviewSubmit} className="space-y-4 pt-1">
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setReviewAction('approve');
                                    setReviewError(null);
                                }}
                                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                                    reviewAction === 'approve'
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-[color:var(--soft-surface)] text-[color:var(--text)] border-[color:var(--border)]'
                                }`}
                            >
                                Approve &amp; Complete
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setReviewAction('return');
                                    setReviewError(null);
                                }}
                                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                                    reviewAction === 'return'
                                        ? 'bg-rose-600 text-white border-rose-600'
                                        : 'bg-[color:var(--soft-surface)] text-[color:var(--text)] border-[color:var(--border)]'
                                }`}
                            >
                                Return for Revision
                            </button>
                        </div>

                        {reviewAction === 'return' && (
                            <div>
                                <Label htmlFor="comm-review-feedback" required>Revision Feedback</Label>
                                <textarea
                                    id="comm-review-feedback"
                                    rows={3}
                                    value={reviewFeedback}
                                    onChange={(e) => setReviewFeedback(e.target.value)}
                                    className="w-full mt-1 px-3 py-2 text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)] rounded-lg"
                                    placeholder="Explain what needs to be revised in the submitted work or MOV..."
                                    required
                                />
                            </div>
                        )}

                        {reviewError && <InputError message={reviewError} />}

                        <div className="pt-3 border-t border-[color:var(--border)] flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setReviewTargetTask(null)}
                                disabled={reviewProcessing}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="primary"
                                isLoading={reviewProcessing}
                                className={reviewAction === 'return' ? 'bg-rose-600 hover:bg-rose-700 text-white' : ''}
                            >
                                {reviewAction === 'approve' ? 'Approve Task' : 'Return Task'}
                            </Button>
                        </div>
                    </form>
                )}
            </Modal>

            {/* Unified Task Details Modal (Tasks Tab) */}
            <TaskDetailsModal
                isOpen={viewingTask !== null}
                onClose={() => setViewingTask(null)}
                task={viewingTask as unknown as TaskDetailsData | null}
                contextLabel={
                    viewingTask ? `${viewingTask.activity.title} · ${committee.name}` : committee.name
                }
                deliverableHref={
                    viewingTask
                        ? `/projects/${project.id}/committees/${committee.id}/activities/${viewingTask.activity.id}`
                        : undefined
                }
                onNavigateDeliverable={() => setViewingTask(null)}
                assignableMembers={eligibleAssignees}
                skillDeliberationContext={
                    viewingTask
                        ? {
                              projectId: project.id,
                              committeeId: committee.id,
                              activityId: viewingTask.activity.id,
                          }
                        : undefined
                }
                onAssigneesChange={(_t, nextIds) =>
                    viewingTask
                        ? handleInlineAssignTask(viewingTask, nextIds)
                        : Promise.resolve()
                }
                onStatusChange={(_t, nextStatus) => {
                    if (viewingTask) {
                        handleCommitteeTaskStatusChange(viewingTask, nextStatus);
                    }
                }}
                onChecklistToggle={(_t, item) =>
                    viewingTask
                        ? handleCommitteeTaskChecklistToggle(viewingTask, item)
                        : Promise.resolve()
                }
                onChecklistAdd={(_t, content) =>
                    viewingTask
                        ? handleCommitteeTaskChecklistAdd(viewingTask, content)
                        : Promise.resolve()
                }
                onChecklistEdit={(_t, item, content) =>
                    viewingTask
                        ? handleCommitteeTaskChecklistEdit(viewingTask, item, content)
                        : Promise.resolve()
                }
                onChecklistDelete={(_t, item) =>
                    viewingTask
                        ? handleCommitteeTaskChecklistDelete(viewingTask, item)
                        : Promise.resolve()
                }
                onEvidenceUpload={(_t, file, remarks) =>
                    viewingTask
                        ? handleCommitteeTaskEvidenceUpload(viewingTask, file, remarks)
                        : Promise.resolve()
                }
                onEvidenceDelete={(_t, ev) => {
                    if (viewingTask) {
                        handleCommitteeTaskEvidenceDelete(viewingTask, ev);
                    }
                }}
                onSubmitForReview={() => {
                    if (viewingTask) handleCommitteeTaskSubmitForReview(viewingTask);
                }}
                onWithdrawReview={() => {
                    if (viewingTask) handleCommitteeTaskWithdrawReview(viewingTask);
                }}
                onApproveTask={() => {
                    if (viewingTask) handleCommitteeTaskApprove(viewingTask);
                }}
                onReturnTask={(_t, feedback) =>
                    viewingTask
                        ? handleCommitteeTaskReturn(viewingTask, feedback)
                        : Promise.resolve()
                }
                useInlineReturnBox
                onResubmitTask={() =>
                    viewingTask
                        ? handleCommitteeTaskResubmit(viewingTask)
                        : Promise.resolve()
                }
                statusUpdating={taskModalStatusUpdating}
                actionProcessing={taskModalActionProcessing}
                checklistError={taskModalChecklistError}
                errorMessage={taskModalError}
                successMessage={taskModalSuccess}
            />
        </AppLayout>
    );
}

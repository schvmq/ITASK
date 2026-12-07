import React, { useMemo, useState } from 'react';
import { Head, Link, useForm, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { PageProps } from '@/types';
import { AppLayout } from '@/Layouts/AppLayout';
import { ProjectRoleBadge } from '@/Components/ProjectRoleBadge';
import { Badge } from '@/Components/Badge';
import { Card } from '@/Components/Card';
import { EmptyState } from '@/Components/EmptyState';
import { Pagination } from '@/Components/Pagination';
import { Modal } from '@/Components/Modal';
import { FormField } from '@/Components/FormField';
import { Label } from '@/Components/Label';
import { InputError } from '@/Components/InputError';
import { Button } from '@/Components/Button';
import { TaskAssigneeDeliberationPanel, type DeliberationRecommendation } from '@/Components/TaskAssigneeDeliberationPanel';
import { SkillRequirementPicker } from '@/Components/Skills/SkillRequirementPicker';
import { SkillCatalogItem } from '@/types/skills';
import { getProgressBarGradient } from '@/lib/progress';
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
    ChevronRight,
    Edit3,
    Trash2,
    Shield,
    FolderOpen,
    AlertTriangle,
    Info,
    Plus,
    X,
    ListTodo,
    Clock,
    MoreHorizontal,
    Sparkles,
    UploadCloud,
    FileText,
    CheckCircle2,
    Award,
    Search,
    CheckSquare,
    Paperclip,
    Download,
    Share2,
    Send,
    RotateCcw,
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
    has_questionnaire?: boolean;
    resume_name?: string;
    suitability_score: number | null;
    eligibility_status: string;
    recommendation_reason: string;
    extracted_skills: string[];
    top_strengths?: string[];
    availability?: string | null;
    certifications?: string[];
    is_event_participant?: boolean;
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

type CommitteeTabKey = 'tasks' | 'deliverables' | 'files' | 'members';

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
    committeeFiles?: CommitteeTaskEvidenceItem[];
    initialTab?: CommitteeTabKey | string;
    availableMembers: MemberItem[];
    availableStaff: StaffItem[];
    allSkills?: SkillCatalogItem[];
}

function formatShortContext(ctx?: string | null): string {
    if (!ctx) return '';
    return ctx
        .replace(/^Already assigned to /i, 'Assigned: ')
        .replace(/^Currently assigned to (\d+) other committees/i, '$1 Committees')
        .replace(/^Event Co-Chair • Already assigned to /i, 'Co-Chair • In: ');
}

function paginateList<T>(items: T[], page: number, pageSize: number) {
    const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * pageSize;
    return {
        items: items.slice(start, start + pageSize),
        safePage,
        totalPages,
        totalItems: items.length,
    };
}

export default function CommitteeShow({
    project,
    committee,
    committeeRole = 'Member',
    tasks = [],
    eligibleAssignees = [],
    committeeFiles = [],
    initialTab = 'tasks',
    availableMembers = [],
    availableStaff = [],
    allSkills = [],
}: CommitteeShowProps) {
    const pageProps = usePage<PageProps & { flash?: { duplicate_conflict?: any } }>().props;
    const { auth } = pageProps;
    const duplicateConflict = pageProps.flash?.duplicate_conflict ?? null;
    const currentUserId = auth?.user?.id;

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
    const [isCreateActivityModalOpen, setIsCreateActivityModalOpen] = useState(false);
    const [isCoChairModalOpen, setIsCoChairModalOpen] = useState(false);
    const [selectedCoChairUserId, setSelectedCoChairUserId] = useState<string>('');
    const [coChairProcessing, setCoChairProcessing] = useState(false);
    const [coChairError, setCoChairError] = useState<string | null>(null);

    // Committee Tabs & Task Filtering
    const [activeTab, setActiveTab] = useState<CommitteeTabKey>(() => {
        const valid: CommitteeTabKey[] = ['tasks', 'deliverables', 'files', 'members'];
        return valid.includes(initialTab as CommitteeTabKey) ? (initialTab as CommitteeTabKey) : 'tasks';
    });
    const [taskStatusFilter, setTaskStatusFilter] = useState<string>('all');
    const [taskSearchQuery, setTaskSearchQuery] = useState<string>('');
    const [taskAssigneeFilter, setTaskAssigneeFilter] = useState<string>('all');
    const [taskPage, setTaskPage] = useState<number>(1);
    const [taskPageSize, setTaskPageSize] = useState<number>(10);
    const [deliverablePage, setDeliverablePage] = useState<number>(1);
    const [deliverablePageSize, setDeliverablePageSize] = useState<number>(6);
    const [filePage, setFilePage] = useState<number>(1);
    const [filePageSize, setFilePageSize] = useState<number>(6);
    const [memberPage, setMemberPage] = useState<number>(1);
    const [memberPageSize, setMemberPageSize] = useState<number>(8);

    // Create Task Modal (+ Progressive Disclosure AI/Skill Deliberation)
    const [isCreateTaskModalOpen, setIsCreateTaskModalOpen] = useState(false);
    const [createTaskActivityId, setCreateTaskActivityId] = useState<string>(() => committee.activities?.[0]?.id ?? '');
    const [createTaskTitle, setCreateTaskTitle] = useState('');
    const [createTaskDescription, setCreateTaskDescription] = useState('');
    const [createTaskDueDate, setCreateTaskDueDate] = useState('');
    const [createTaskPriority, setCreateTaskPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
    const [createTaskAssigneeId, setCreateTaskAssigneeId] = useState('');
    const [createTaskRequiresReview, setCreateTaskRequiresReview] = useState(false);
    const [createTaskSkillIds, setCreateTaskSkillIds] = useState<number[]>([]);
    const [showTaskSkillSuggestion, setShowTaskSkillSuggestion] = useState(true);
    const [taskDeliberationScores, setTaskDeliberationScores] = useState<Record<number, number>>({});
    const [recommendedCandidates, setRecommendedCandidates] = useState<Array<{ id: number; name: string; email: string; is_co_chair?: boolean }>>([]);
    const [bestFitUserId, setBestFitUserId] = useState<number | null>(null);
    const [createTaskProcessing, setCreateTaskProcessing] = useState(false);
    const [createTaskErrors, setCreateTaskErrors] = useState<Record<string, string>>({});

    // Reassign Task Modal (Committee Chair & Co-Chair)
    const [reassignTargetTask, setReassignTargetTask] = useState<CommitteeTaskItem | null>(null);
    const [reassignUserId, setReassignUserId] = useState<string>('');
    const [reassignProcessing, setReassignProcessing] = useState(false);
    const [reassignError, setReassignError] = useState<string | null>(null);

    // Exclusive Committee Chair Review Modal (Approve / Return)
    const [reviewTargetTask, setReviewTargetTask] = useState<CommitteeTaskItem | null>(null);
    const [reviewAction, setReviewAction] = useState<'approve' | 'return'>('approve');
    const [reviewFeedback, setReviewFeedback] = useState('');
    const [reviewProcessing, setReviewProcessing] = useState(false);
    const [reviewError, setReviewError] = useState<string | null>(null);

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
    const [excludedRecommendations, setExcludedRecommendations] = useState<MemberRecommendation[]>([]);
    const [isRecommending, setIsRecommending] = useState(false);
    const [recommendationError, setRecommendationError] = useState<string | null>(null);
    const [clarificationMessage, setClarificationMessage] = useState<string | null>(null);
    const [ollamaActive, setOllamaActive] = useState<boolean | null>(null);
    const [llmProvenance, setLlmProvenance] = useState<string | null>(null);

    // Resume Upload Modal state
    const [isResumeModalOpen, setIsResumeModalOpen] = useState(false);
    const [userForResume, setUserForResume] = useState<MemberItem | null>(null);
    const [resumeFile, setResumeFile] = useState<File | null>(null);
    const [resumeUploadProcessing, setResumeUploadProcessing] = useState(false);
    const [resumeUploadError, setResumeUploadError] = useState<string | null>(null);
    const [resumeUploadSuccess, setResumeUploadSuccess] = useState<string | null>(null);

    const handleFetchRecommendations = async () => {
        setIsRecommending(true);
        setRecommendationError(null);
        setClarificationMessage(null);
        try {
            const res = await axios.post(
                `/projects/${project.id}/committees/${committee.id}/recommend-members`,
                { use_ollama: true },
                { headers: { Accept: 'application/json' } }
            );
            const data = res.data;
            if (data.success) {
                const qualified: MemberRecommendation[] = Array.isArray(data.recommendations)
                    ? data.recommendations
                    : [];
                const excluded: MemberRecommendation[] = Array.isArray(data.excluded_candidates)
                    ? data.excluded_candidates
                    : [];
                setRecommendations(qualified);
                setExcludedRecommendations(excluded);
                setOllamaActive(Boolean(data.ollama_active));
                setLlmProvenance(data.llm_provenance || null);
                setClarificationMessage(
                    data.needs_clarification
                        ? (data.clarification_message || 'No exact competency keywords matched — showing closest available profiles.')
                        : null
                );
            } else {
                setRecommendationError(data.message || 'Unable to generate AI recommendations.');
            }
        } catch (err: any) {
            const msg = err?.response?.data?.message || err?.message;
            setRecommendationError(msg || 'Error communicating with screening service.');
        } finally {
            setIsRecommending(false);
        }
    };

    const sortedClosestFallback = React.useMemo(() => {
        if (!excludedRecommendations || excludedRecommendations.length === 0) return [];
        return [...excludedRecommendations].sort((a, b) => {
            const sa = a.suitability_score ?? -1;
            const sb = b.suitability_score ?? -1;
            if (sb !== sa) return sb - sa;
            const qa = a.has_questionnaire || a.has_resume ? 1 : 0;
            const qb = b.has_questionnaire || b.has_resume ? 1 : 0;
            if (qb !== qa) return qb - qa;
            return a.name.localeCompare(b.name);
        });
    }, [excludedRecommendations]);

    const bestOrClosestRecommendation = React.useMemo(() => {
        if (recommendations && recommendations.length > 0) return recommendations[0];
        if (sortedClosestFallback.length > 0) return sortedClosestFallback[0];
        return null;
    }, [recommendations, sortedClosestFallback]);

    const handleSelectTopMatch = () => {
        if (!bestOrClosestRecommendation) return;
        if (!assignData.user_ids.includes(bestOrClosestRecommendation.user_id)) {
            setAssignData('user_ids', [...assignData.user_ids, bestOrClosestRecommendation.user_id]);
        }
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
        return availableMembers.filter(
            (m) => !committee.members.some((cm) => cm.id === m.id)
        );
    }, [availableMembers, committee.members]);

    const filteredEligibleMembers = React.useMemo(() => {
        if (!memberSearchQuery.trim()) return eligibleMembers;
        const q = memberSearchQuery.toLowerCase();
        return eligibleMembers.filter(
            (m) => m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q)
        );
    }, [eligibleMembers, memberSearchQuery]);

    // Ensure best fit (or closest available) candidate always shows up first when recommendations are present
    const sortedEligibleMembers = React.useMemo(() => {
        const base = [...filteredEligibleMembers];
        if ((!recommendations || recommendations.length === 0) && excludedRecommendations.length === 0) {
            return base;
        }

        const recMap = new Map<number, MemberRecommendation>();
        excludedRecommendations.forEach((r) => recMap.set(r.user_id, r));
        (recommendations ?? []).forEach((r) => recMap.set(r.user_id, r));

        return base.sort((a, b) => {
            const recA = recMap.get(a.id);
            const recB = recMap.get(b.id);
            const scoreA = recA?.suitability_score ?? -1;
            const scoreB = recB?.suitability_score ?? -1;

            if (scoreB !== scoreA) {
                return scoreB - scoreA; // Best fit (highest score) shows up first!
            }

            const hasResumeA = recA?.has_resume ?? a.has_resume;
            const hasResumeB = recB?.has_resume ?? b.has_resume;
            if (hasResumeA !== hasResumeB) {
                return hasResumeA ? -1 : 1;
            }

            return a.name.localeCompare(b.name);
        });
    }, [filteredEligibleMembers, recommendations, excludedRecommendations]);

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
        setIsAssignModalOpen(true);
        handleFetchRecommendations();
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

    const handleSelectAll = (filtered: MemberItem[]) => {
        const ids = filtered.map((m) => m.id);
        setAssignData((prev) => ({
            ...prev,
            user_ids: ids,
            user_id: ids.length > 0 ? String(ids[0]) : '',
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

    const handleCreateActivitySubmit = (e: React.FormEvent) => {
        e.preventDefault();
        submitCreateActivity(
            `/projects/${project.id}/committees/${committee.id}/activities`,
            {
                onSuccess: () => {
                    setIsCreateActivityModalOpen(false);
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
        return tasks.filter((t) => {
            if (taskStatusFilter !== 'all' && t.status !== taskStatusFilter) {
                return false;
            }
            if (taskAssigneeFilter === 'unassigned') {
                if (t.assignee || (t.assignees && t.assignees.length > 0)) return false;
            } else if (taskAssigneeFilter !== 'all') {
                const targetId = Number(taskAssigneeFilter);
                const matchesSingle = t.assignee?.id === targetId;
                const matchesMulti = (t.assignees || []).some((u) => u.id === targetId);
                if (!matchesSingle && !matchesMulti) return false;
            }
            if (taskSearchQuery.trim() !== '') {
                const q = taskSearchQuery.toLowerCase();
                const inTitle = t.title.toLowerCase().includes(q);
                const inAct = (t.activity?.title || '').toLowerCase().includes(q);
                if (!inTitle && !inAct) return false;
            }
            return true;
        });
    }, [tasks, taskStatusFilter, taskAssigneeFilter, taskSearchQuery]);

    const paginatedTasks = useMemo(
        () => paginateList(filteredTasks, taskPage, taskPageSize),
        [filteredTasks, taskPage, taskPageSize]
    );
    const paginatedDeliverables = useMemo(
        () => paginateList(committee.activities || [], deliverablePage, deliverablePageSize),
        [committee.activities, deliverablePage, deliverablePageSize]
    );
    const paginatedFiles = useMemo(
        () => paginateList(committeeFiles, filePage, filePageSize),
        [committeeFiles, filePage, filePageSize]
    );
    const paginatedMembers = useMemo(
        () => paginateList(committee.members || [], memberPage, memberPageSize),
        [committee.members, memberPage, memberPageSize]
    );

    const handleOpenCreateTaskModal = () => {
        setCreateTaskActivityId(committee.activities?.[0]?.id ?? '');
        setCreateTaskTitle('');
        setCreateTaskDescription('');
        setCreateTaskDueDate('');
        setCreateTaskPriority('Medium');
        setCreateTaskAssigneeId('');
        setCreateTaskRequiresReview(false);
        setCreateTaskSkillIds([]);
        setShowTaskSkillSuggestion(true);
        setTaskDeliberationScores({});
        setBestFitUserId(null);
        setCreateTaskErrors({});
        setIsCreateTaskModalOpen(true);
    };

    const handleCreateTaskSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!createTaskActivityId || createTaskProcessing) return;
        setCreateTaskProcessing(true);
        setCreateTaskErrors({});

        router.post(
            `/projects/${project.id}/committees/${committee.id}/activities/${createTaskActivityId}/tasks`,
            {
                title: createTaskTitle,
                description: createTaskDescription || null,
                due_date: createTaskDueDate || null,
                priority: createTaskPriority,
                assigned_to: createTaskAssigneeId ? Number(createTaskAssigneeId) : null,
                requires_review: createTaskRequiresReview,
                required_skill_ids: createTaskSkillIds,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setIsCreateTaskModalOpen(false);
                },
                onError: (errs) => {
                    setCreateTaskErrors(errs as Record<string, string>);
                },
                onFinish: () => setCreateTaskProcessing(false),
            }
        );
    };

    const handleOpenReassignModal = (task: CommitteeTaskItem) => {
        setReassignTargetTask(task);
        setReassignUserId(task.assignee?.id ? String(task.assignee.id) : '');
        setReassignError(null);
    };

    const handleReassignSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!reassignTargetTask || reassignProcessing) return;
        setReassignProcessing(true);
        setReassignError(null);

        router.patch(
            `/projects/${project.id}/committees/${committee.id}/activities/${reassignTargetTask.activity.id}/tasks/${reassignTargetTask.id}`,
            {
                assigned_to: reassignUserId ? Number(reassignUserId) : null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setReassignTargetTask(null);
                },
                onError: (errs) => {
                    setReassignError((Object.values(errs)[0] as string) || 'Failed to update task assignee.');
                },
                onFinish: () => setReassignProcessing(false),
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
        { key: 'files', label: 'Files', count: committeeFiles.length },
        { key: 'members', label: 'Members', count: committee.members.length },
    ];

    const committeeTaskFilterOptions = [
        { key: 'all', label: 'All', count: taskStatusCounts.all },
        { key: 'To Do', label: 'To Do', count: taskStatusCounts['To Do'] },
        { key: 'In Progress', label: 'In Progress', count: taskStatusCounts['In Progress'] },
        { key: 'Under Review', label: 'Under Review', count: taskStatusCounts['Under Review'] },
        { key: 'Returned', label: 'Returned', count: taskStatusCounts.Returned },
        { key: 'Completed', label: 'Completed', count: taskStatusCounts.Completed },
    ];

    return (
        <AppLayout
            hidePageHeadingBanner={true}
            currentProject={{
                id: project.id,
                title: project.title,
                role: project.role ?? committeeRole,
                status: project.status,
            }}
        >
            <Head title={`${committee.name} — ${project.title} — ITASK`} />

            <div className="-mx-4 sm:-mx-6 -mt-6">
                {/* ── Tier 1 & Tier 2 ClickUp-Style Top Workspace Header ── */}
                <div className="bg-[color:var(--card)] border-b border-[color:var(--border)] shadow-[0_1px_3px_0_rgb(0,0,0,0.02)]">
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-0 space-y-4">
                        {/* Tier 1: Breadcrumb + Role Badge + 1 Primary CTA + Overflow Menu (•••) */}
                        <div className="flex items-center justify-between gap-3 flex-wrap">
                            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium flex-wrap">
                                <Link href="/projects" className="hover:text-[color:var(--primary)] transition-colors">
                                    Events
                                </Link>
                                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                                <Link
                                    href={`/projects/${project.id}`}
                                    className="hover:text-[color:var(--primary)] transition-colors truncate max-w-[180px] sm:max-w-xs"
                                >
                                    {project.title}
                                </Link>
                                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                                <span className="font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[180px] sm:max-w-xs">
                                    {committee.name}
                                </span>
                            </div>

                            <ProjectRoleBadge role={committeeRole} />
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                            <div className="space-y-1.5 min-w-0">
                                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
                                    {committee.name}
                                </h1>
                                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                                    {committee.head ? (
                                        <div className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                                            <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-bold text-[10px] flex items-center justify-center shrink-0">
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

                            {/* Single Primary CTA + Overflow Menu (•••) */}
                            <div className="flex items-center gap-2 shrink-0">
                                {committee.can.createTask && hasDeliverables ? (
                                    <Button
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        onClick={handleOpenCreateTaskModal}
                                        className="shadow-2xs font-semibold cursor-pointer"
                                    >
                                        <Plus className="w-4 h-4 mr-1" />
                                        Add Task
                                    </Button>
                                ) : committee.can.createActivity ? (
                                    <Button
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        onClick={() => {
                                            resetActivityForm();
                                            clearActivityErrors();
                                            setIsCreateActivityModalOpen(true);
                                        }}
                                        className="shadow-2xs font-semibold cursor-pointer"
                                    >
                                        <Plus className="w-4 h-4 mr-1" />
                                        Add Deliverable
                                    </Button>
                                ) : committee.can.manageMembers ? (
                                    <Button
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        onClick={handleOpenAssignModal}
                                        className="shadow-2xs font-semibold cursor-pointer"
                                    >
                                        <UserPlus className="w-4 h-4 mr-1" />
                                        Manage Members
                                    </Button>
                                ) : null}

                                {(committee.can.update || committee.can.delete || committee.can.manageMembers || committee.can.createActivity || committee.can.designateCoChair) && (
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <button
                                                type="button"
                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-2xs cursor-pointer"
                                                aria-label="Committee actions"
                                            >
                                                <MoreHorizontal className="w-4 h-4" />
                                            </button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="w-56 bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] shadow-lg rounded-xl p-1 z-50">
                                            {committee.can.createActivity && committee.can.createTask && hasDeliverables && (
                                                <DropdownMenuItem
                                                    onClick={() => {
                                                        resetActivityForm();
                                                        clearActivityErrors();
                                                        setIsCreateActivityModalOpen(true);
                                                    }}
                                                    className="cursor-pointer text-xs font-medium rounded-lg px-2.5 py-2 flex items-center gap-2"
                                                >
                                                    <Plus className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                                                    <span>Add Deliverable</span>
                                                </DropdownMenuItem>
                                            )}
                                            {committee.can.manageMembers && (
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
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-semibold text-slate-500 dark:text-slate-400">Deliverable Progress</span>
                                        <span className={`px-2 py-0.5 rounded-full font-bold tabular-nums text-[10px] border shadow-2xs ${cStyles.badgeBg} ${cStyles.badgeText} ${cStyles.badgeBorder}`}>
                                            {isDone ? 'Complete (100%)' : `${cVal}%`}
                                        </span>
                                    </div>
                                    <div className="w-full h-2 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden p-[0.5px]">
                                        <div
                                            className={`h-full rounded-full transition-all duration-300 ${cStyles.barGradient} ${cStyles.shadow}`}
                                            style={{ width: `${cVal > 0 ? Math.max(3, cVal) : 0}%` }}
                                        />
                                    </div>
                                </div>
                            );
                        })()}

                        {/* Tier 2: Horizontal Single-Row View Switcher Tab Bar */}
                        <div className="flex items-center space-x-2 overflow-x-auto pt-2">
                            {committeeTabs.map((tab) => {
                                const isActive = activeTab === tab.key;
                                return (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => setActiveTab(tab.key)}
                                        className={`pb-3 px-3 text-[14px] font-medium border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                                            isActive
                                                ? 'border-[color:var(--primary)] text-[color:var(--primary)] font-semibold'
                                                : 'border-transparent text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                        }`}
                                    >
                                        <span>{tab.label}</span>
                                        {tab.count !== undefined && (
                                            <span className="text-[11px] font-bold px-1.5 py-0.2 rounded-full bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)] tabular-nums">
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
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-12 space-y-6">
                    {/* ══ TAB 1: TASKS (with Committee Chair Task-Status Filter Bar — Comment #2) ══ */}
                    {activeTab === 'tasks' && (
                        <div className="space-y-4">
                            {/* Tier 3: Lightweight Single-Row Filter Bar */}
                            <Card className="p-3.5">
                                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                                    <div className="relative flex-1 min-w-[200px]">
                                        <Search className="w-3.5 h-3.5 text-[color:var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            type="text"
                                            value={taskSearchQuery}
                                            onChange={(e) => {
                                                setTaskSearchQuery(e.target.value);
                                                setTaskPage(1);
                                            }}
                                            placeholder="Search tasks or deliverables..."
                                            className="w-full h-9 pl-8 pr-8 text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)] rounded-lg focus:outline-none focus:border-[color:var(--primary)]"
                                        />
                                        {taskSearchQuery && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setTaskSearchQuery('');
                                                    setTaskPage(1);
                                                }}
                                                aria-label="Clear task search"
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>

                                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                                        <select
                                            aria-label="Filter by task status"
                                            value={taskStatusFilter}
                                            onChange={(e) => {
                                                setTaskStatusFilter(e.target.value);
                                                setTaskPage(1);
                                            }}
                                            className="h-9 px-3 text-xs font-medium bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)] rounded-lg focus:outline-none focus:border-[color:var(--primary)] cursor-pointer"
                                        >
                                            {committeeTaskFilterOptions.map((opt) => (
                                                <option key={opt.key} value={opt.key}>
                                                    {opt.key === 'all' ? `All Statuses (${opt.count})` : `${opt.label} (${opt.count})`}
                                                </option>
                                            ))}
                                        </select>

                                        <select
                                            aria-label="Filter by assignee"
                                            value={taskAssigneeFilter}
                                            onChange={(e) => {
                                                setTaskAssigneeFilter(e.target.value);
                                                setTaskPage(1);
                                            }}
                                            className="h-9 px-3 text-xs font-medium bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)] rounded-lg focus:outline-none focus:border-[color:var(--primary)] cursor-pointer"
                                        >
                                            <option value="all">All Assignees</option>
                                            <option value="unassigned">Unassigned Only</option>
                                            {eligibleAssignees.map((u) => (
                                                <option key={u.id} value={String(u.id)}>
                                                    {u.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            </Card>

                            {/* Filtered Tasks List */}
                            {tasks.length === 0 ? (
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
                                            ? handleOpenCreateTaskModal
                                            : committee.can.createActivity
                                            ? () => {
                                                  resetActivityForm();
                                                  clearActivityErrors();
                                                  setIsCreateActivityModalOpen(true);
                                              }
                                            : undefined
                                    }
                                />
                            ) : filteredTasks.length === 0 ? (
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
                                            setTaskStatusFilter('all');
                                            setTaskSearchQuery('');
                                            setTaskAssigneeFilter('all');
                                            setTaskPage(1);
                                        }}
                                        className="mt-2 cursor-pointer"
                                    >
                                        Reset filters
                                    </Button>
                                </Card>
                            ) : (
                                <Card className="overflow-hidden">
                                    <div className="divide-y divide-[color:var(--border)]">
                                        {paginatedTasks.items.map((task) => {
                                        const assigneeLabel =
                                            task.assignees && task.assignees.length > 0
                                                ? task.assignees.map((u) => u.name).join(', ')
                                                : task.assignee?.name || 'Unassigned';
                                        const activityHref = `/projects/${project.id}/committees/${committee.id}/activities/${task.activity.id}`;

                                        return (
                                            <div
                                                key={task.id}
                                                className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[color:var(--soft-surface)]/60 transition-colors"
                                            >
                                                <div className="min-w-0 space-y-1.5 flex-1">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <Link
                                                            href={activityHref}
                                                            className="text-sm font-bold text-[color:var(--text)] hover:text-[color:var(--primary)] transition-colors truncate"
                                                        >
                                                            {task.title}
                                                        </Link>
                                                        <span
                                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getActivityStatusBadge(
                                                                task.status
                                                            )}`}
                                                        >
                                                            <span className={`w-1.5 h-1.5 rounded-full ${getActivityStatusDot(task.status)}`} />
                                                            {task.status}
                                                        </span>
                                                        {task.requires_review && (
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
                                                    {task.can.review && task.status === 'Under Review' && (
                                                        <Button
                                                            type="button"
                                                            variant="primary"
                                                            size="sm"
                                                            onClick={() => handleOpenReviewModal(task, 'approve')}
                                                            className="cursor-pointer"
                                                        >
                                                            Review
                                                        </Button>
                                                    )}
                                                    {(task.can.assistAssignment || task.can.editDetails) && task.status !== 'Completed' && (
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => handleOpenReassignModal(task)}
                                                            className="cursor-pointer"
                                                        >
                                                            Assign
                                                        </Button>
                                                    )}
                                                    <Link href={activityHref}>
                                                        <Button type="button" variant="secondary" size="sm" className="cursor-pointer">
                                                            Open
                                                        </Button>
                                                    </Link>
                                                </div>
                                            </div>
                                        );
                                    })}
                                    </div>
                                    <div className="border-t border-[color:var(--border)]">
                                        <Pagination
                                            currentPage={paginatedTasks.safePage}
                                            totalPages={paginatedTasks.totalPages}
                                            totalItems={paginatedTasks.totalItems}
                                            pageSize={taskPageSize}
                                            onPageChange={setTaskPage}
                                            onPageSizeChange={(newSize) => {
                                                setTaskPageSize(newSize);
                                                setTaskPage(1);
                                            }}
                                            pageSizeOptions={[5, 10, 25]}
                                            itemLabel="tasks"
                                        />
                                    </div>
                                </Card>
                            )}
                        </div>
                    )}

                    {/* ══ TAB 2: DELIVERABLES ══ */}
                    {activeTab === 'deliverables' && (
                        <div className="space-y-4">
                            <div className="flex items-center justify-between gap-2">
                                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                                    Committee Deliverables ({(committee.activities || []).length})
                                </h2>
                                {committee.can?.createActivity && (
                                    <Button
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        onClick={() => {
                                            resetActivityForm();
                                            clearActivityErrors();
                                            setIsCreateActivityModalOpen(true);
                                        }}
                                        className="cursor-pointer"
                                    >
                                        <Plus className="w-3.5 h-3.5 mr-1" />
                                        Add Deliverable
                                    </Button>
                                )}
                            </div>

                            {committee.activities && committee.activities.length > 0 ? (
                                <div className="space-y-4">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {paginatedDeliverables.items.map((act) => {
                                            const assignedName =
                                                act.assignee_names && act.assignee_names.length > 0
                                                    ? act.assignee_names.join(', ')
                                                    : 'Unassigned';

                                            return (
                                                <div
                                                    key={act.id}
                                                    className="bg-[color:var(--card)] rounded-xl border border-[color:var(--border)] p-5 shadow-[0_1px_3px_0_rgb(0,0,0,0.04)] hover:border-slate-400 dark:hover:border-slate-600 transition-colors flex flex-col justify-between"
                                                >
                                                    <div>
                                                        <div className="flex items-start justify-between gap-3">
                                                            <Link
                                                                href={`/projects/${project.id}/committees/${committee.id}/activities/${act.id}`}
                                                                className="font-bold text-slate-900 dark:text-slate-100 text-sm hover:text-[color:var(--primary)] hover:underline transition-colors leading-snug"
                                                            >
                                                                {act.title}
                                                            </Link>
                                                            <span
                                                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 border ${getActivityStatusBadge(
                                                                    act.status
                                                                )}`}
                                                            >
                                                                <span className={`w-1.5 h-1.5 rounded-full ${getActivityStatusDot(act.status)}`} />
                                                                <span>{act.status}</span>
                                                            </span>
                                                        </div>

                                                        {act.description && (
                                                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                                                                {act.description}
                                                            </p>
                                                        )}
                                                    </div>

                                                    <div>
                                                        {/* Progress bar and percentage */}
                                                        {(() => {
                                                            const actVal = Math.round(act.progress ?? 0);
                                                            const isDone = act.status === 'Completed' || actVal >= 100;
                                                            const actStyles = getProgressBarGradient(actVal, isDone);
                                                            return (
                                                                <div className="mt-4 flex items-center gap-3">
                                                                    <div className="flex-1 h-2 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden p-[0.5px]">
                                                                        <div
                                                                            className={`h-full rounded-full transition-all duration-300 ${actStyles.barGradient}`}
                                                                            style={{ width: `${actVal > 0 ? Math.max(3, actVal) : 0}%` }}
                                                                        />
                                                                    </div>
                                                                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border tabular-nums shrink-0 ${actStyles.badgeBg} ${actStyles.badgeText} ${actStyles.badgeBorder}`}>
                                                                        {actVal}%
                                                                    </span>
                                                                </div>
                                                            );
                                                        })()}

                                                        {/* Footer info: Assigned, Tasks count, Due date */}
                                                        <div className="mt-3 pt-2.5 border-t border-[color:var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                                                            <div className="flex items-center gap-2.5 flex-wrap">
                                                                <span>
                                                                    <strong className="font-semibold text-slate-700 dark:text-slate-200">Assigned:</strong>{' '}
                                                                    <span className="font-medium text-slate-900 dark:text-slate-100">{assignedName}</span>
                                                                </span>
                                                                <span className="text-slate-300 dark:text-slate-600">•</span>
                                                                <span>
                                                                    {act.completed_tasks_count}/{act.tasks_count} tasks done
                                                                </span>
                                                            </div>
                                                            <div className="text-slate-700 dark:text-slate-200 font-medium shrink-0">
                                                                {act.due_date ? `Due ${act.due_date}` : <span className="text-slate-400 dark:text-slate-500 italic font-normal">No deadline</span>}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                    <Card className="overflow-hidden">
                                        <Pagination
                                            currentPage={paginatedDeliverables.safePage}
                                            totalPages={paginatedDeliverables.totalPages}
                                            totalItems={paginatedDeliverables.totalItems}
                                            pageSize={deliverablePageSize}
                                            onPageChange={setDeliverablePage}
                                            onPageSizeChange={(newSize) => {
                                                setDeliverablePageSize(newSize);
                                                setDeliverablePage(1);
                                            }}
                                            pageSizeOptions={[6, 12, 24]}
                                            itemLabel="deliverables"
                                        />
                                    </Card>
                                </div>
                            ) : (
                                <div className="py-12 px-4 text-center rounded-xl border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)]">
                                    <ListTodo className="w-8 h-8 text-slate-400 dark:text-slate-500 mx-auto mb-2" />
                                    <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">No Deliverables Established Yet</h4>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1 leading-relaxed">
                                        Form functional deliverables under this committee to begin structuring tasks and work assignments.
                                    </p>
                                    {committee.can?.createActivity && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                resetActivityForm();
                                                clearActivityErrors();
                                                setIsCreateActivityModalOpen(true);
                                            }}
                                            className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[color:var(--primary)] hover:opacity-95 transition-opacity cursor-pointer shadow-xs"
                                        >
                                            <Plus className="w-3.5 h-3.5" />
                                            <span>+ Add Deliverable</span>
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ══ TAB 3: FILES (Committee Files + Exclusive Event-Wide Share Toggle) ══ */}
                    {activeTab === 'files' && (
                        <Card className="p-5 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[color:var(--border)]">
                                <div>
                                    <h2 className="text-[16px] font-bold text-[color:var(--text)]">Committee Files &amp; Evidence (MOVs)</h2>
                                    <p className="text-[13px] text-[color:var(--muted)] mt-0.5">
                                        Files uploaded inside this committee’s tasks stay private unless the Committee Chair shares individual files event-wide.
                                    </p>
                                </div>
                                {shareFeedback && (
                                    <span className="text-xs font-medium text-[color:var(--primary)]">
                                        {shareFeedback}
                                    </span>
                                )}
                            </div>

                            {committeeFiles.length === 0 ? (
                                <EmptyState
                                    title="No committee files uploaded yet"
                                    description="Task evidence / Means of Verification (MOV) files uploaded inside this committee appear here."
                                />
                            ) : (
                                <>
                                    <div className="divide-y divide-[color:var(--border)]">
                                        {paginatedFiles.items.map((file) => (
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
                                                            {file.is_shared_event_wide ? (
                                                                <Badge variant="accent">Shared Event-Wide</Badge>
                                                            ) : (
                                                                <Badge variant="soft">Committee Only</Badge>
                                                            )}
                                                        </div>
                                                        <p className="text-xs text-[color:var(--muted)] mt-0.5">
                                                            {file.file_size_formatted} · {file.activity_title} › {file.task_title}
                                                            {file.uploader ? ` · By ${file.uploader.name}` : ''}
                                                        </p>
                                                        {file.remarks && (
                                                            <p className="text-[11px] text-[color:var(--muted)] italic mt-0.5">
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
                                    <div className="pt-2 border-t border-[color:var(--border)]">
                                        <Pagination
                                            currentPage={paginatedFiles.safePage}
                                            totalPages={paginatedFiles.totalPages}
                                            totalItems={paginatedFiles.totalItems}
                                            pageSize={filePageSize}
                                            onPageChange={setFilePage}
                                            onPageSizeChange={(newSize) => {
                                                setFilePageSize(newSize);
                                                setFilePage(1);
                                            }}
                                            pageSizeOptions={[6, 12, 24]}
                                            itemLabel="files"
                                            className="px-0 py-1"
                                        />
                                    </div>
                                </>
                            )}
                        </Card>
                    )}

                    {/* ══ TAB 4: MEMBERS (Accessible ••• Actions) ══ */}
                    {activeTab === 'members' && (
                        <div className="space-y-4">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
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
                                    {committee.can.manageMembers && (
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

                            <div className="space-y-3">
                                {committee.head && (
                                    <div className="bg-[color:var(--card)] rounded-xl border border-[color:var(--border)] p-3.5 shadow-[0_1px_3px_0_rgb(0,0,0,0.04)]">
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-9 h-9 rounded-full bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-bold text-xs flex items-center justify-center shrink-0">
                                                    {getInitials(committee.head.name)}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                                            {committee.head.name}
                                                        </p>
                                                        {currentUserId && committee.head.id === currentUserId && (
                                                            <span className="text-[9px] px-1 py-0.2 rounded font-semibold bg-orange-100 dark:bg-orange-950/40 text-[color:var(--primary)] border border-orange-200 dark:border-orange-800/50">
                                                                You
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                                        Committee Chair
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {committee.members.length > 0 && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        {paginatedMembers.items.map((member) => (
                                            <div
                                                key={member.id}
                                                className="bg-[color:var(--card)] rounded-xl border border-[color:var(--border)] p-3.5 shadow-[0_1px_3px_0_rgb(0,0,0,0.04)] flex flex-col justify-between"
                                            >
                                                <div className="flex items-center justify-between gap-3">
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div className={`w-9 h-9 rounded-full font-bold text-xs flex items-center justify-center shrink-0 ${getAvatarColor(member.name)}`}>
                                                            {getInitials(member.name)}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                                <Link
                                                                    href={`/users/${member.id}`}
                                                                    className="text-xs font-bold text-slate-900 dark:text-slate-100 hover:text-[color:var(--primary)] hover:underline truncate"
                                                                >
                                                                    {member.name}
                                                                </Link>
                                                                {member.is_co_chair && (
                                                                    <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/40 inline-flex items-center gap-0.5">
                                                                        <UserCheck className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" />
                                                                        Co-Chair
                                                                    </span>
                                                                )}
                                                                {currentUserId && member.id === currentUserId && (
                                                                    <span className="text-[9px] px-1 py-0.2 rounded font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40">
                                                                        You
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                                                {member.is_co_chair ? 'Member · Committee Co-Chair' : 'Member'}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    <div className="shrink-0 flex items-center gap-3">
                                                        <div className="text-right">
                                                            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                                                                {member.progress ?? 0}%
                                                            </span>
                                                            <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                                                {member.tasks_count ?? 0} task{(member.tasks_count ?? 0) === 1 ? '' : 's'}
                                                            </p>
                                                        </div>

                                                        {(committee.can?.designateCoChair || committee.can.manageMembers) && (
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
                                                                    {committee.can.manageMembers && (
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

                                                <div className="mt-2.5 w-full h-1.5 rounded-full bg-[color:var(--soft-surface)] overflow-hidden">
                                                    <div
                                                        className={`h-full rounded-full ${getProgressBarGradient(member.progress ?? 0).barGradient}`}
                                                        style={{ width: `${member.progress ?? 0}%` }}
                                                    />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {committee.members.length > 0 && (
                                    <Card className="overflow-hidden">
                                        <Pagination
                                            currentPage={paginatedMembers.safePage}
                                            totalPages={paginatedMembers.totalPages}
                                            totalItems={paginatedMembers.totalItems}
                                            pageSize={memberPageSize}
                                            onPageChange={setMemberPage}
                                            onPageSizeChange={(newSize) => {
                                                setMemberPageSize(newSize);
                                                setMemberPage(1);
                                            }}
                                            pageSizeOptions={[8, 16, 32]}
                                            itemLabel="members"
                                        />
                                    </Card>
                                )}

                                {committee.members.length === 0 && !committee.head && (
                                    <div className="py-8 px-4 text-center rounded-xl border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)]">
                                        <Users className="w-7 h-7 text-slate-400 dark:text-slate-500 mx-auto mb-2" />
                                        <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">No Members Assigned</h4>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto mt-1 leading-relaxed">
                                            No personnel have been assigned to this committee yet.
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* ── Assign Members Pop-up Modal (with inline CV Upload) ── */}
            <Modal
                isOpen={isAssignModalOpen}
                onClose={() => !assignProcessing && setIsAssignModalOpen(false)}
                title="Assign Committee Members"
                description={`Select eligible Members from ${project.title} to assign to ${committee.name}.`}
                icon={<UserPlus className="w-4 h-4 stroke-[2px]" />}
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
                                                <span>Ollama AI Resume & Eligibility Screening</span>
                                                {ollamaActive !== null && (
                                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--muted)]">
                                                        {ollamaActive
                                                            ? '● Ollama Active'
                                                            : llmProvenance === 'Ollama Unavailable — Deterministic Fallback'
                                                                ? '● Ollama Offline — Deterministic'
                                                                : '● Deterministic Mode'}
                                                    </span>
                                                )}
                                            </h4>
                                            <p className="text-[11px] text-[color:var(--muted)]">
                                                Ranks candidates against <strong>{committee.name}</strong> deliverables by combining questionnaire strengths and CV credentials.{' '}
                                                <Link
                                                    href="/profile?tab=skills"
                                                    className="text-[color:var(--primary)] underline hover:no-underline font-medium"
                                                >
                                                    Update skills &amp; eligibility &rarr;
                                                </Link>
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleFetchRecommendations}
                                        disabled={isRecommending}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold rounded-lg bg-[color:var(--primary)] text-white hover:opacity-90 disabled:opacity-50 transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
                                    >
                                        <Sparkles className={`w-3.5 h-3.5 ${isRecommending ? 'animate-spin' : ''}`} />
                                        <span>{isRecommending ? 'Screening CVs...' : 'Rank by Suitability'}</span>
                                    </button>
                                </div>

                                {recommendationError && (
                                    <p className="text-[11px] text-[color:var(--status-danger-text)]">
                                        {recommendationError}
                                    </p>
                                )}

                                {bestOrClosestRecommendation && (
                                    <div className="pt-2 border-t border-[color:var(--border)] space-y-1">
                                        {clarificationMessage && (
                                            <p className="text-[11px] text-amber-700 dark:text-amber-300">
                                                {clarificationMessage}
                                            </p>
                                        )}
                                        <div className="flex items-center justify-between text-[11px]">
                                            <span className="text-[color:var(--text)] truncate">
                                                {recommendations && recommendations.length > 0 ? 'Top match: ' : 'Closest available: '}
                                                <strong
                                                    className={`font-bold ${recommendations && recommendations.length > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}
                                                >
                                                    {bestOrClosestRecommendation.name}
                                                </strong>{' '}
                                                (
                                                {bestOrClosestRecommendation.suitability_score !== null &&
                                                bestOrClosestRecommendation.suitability_score !== undefined
                                                    ? `${bestOrClosestRecommendation.suitability_score}% Match`
                                                    : bestOrClosestRecommendation.eligibility_status || 'Insufficient Information'}
                                                )
                                            </span>
                                            <button
                                                type="button"
                                                onClick={handleSelectTopMatch}
                                                className="text-xs font-bold text-[color:var(--primary)] hover:underline cursor-pointer shrink-0 ml-2"
                                            >
                                                {recommendations && recommendations.length > 0 ? '+ Select Top Match' : '+ Select Closest Match'}
                                            </button>
                                        </div>
                                    </div>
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
                                <div className="flex items-center gap-2 text-xs">
                                    <button
                                        type="button"
                                        onClick={() => handleSelectAll(sortedEligibleMembers)}
                                        className="text-[color:var(--color-brand-action-orange)] hover:underline font-semibold cursor-pointer"
                                    >
                                        Select All ({sortedEligibleMembers.length})
                                    </button>
                                    {assignData.user_ids.length > 0 && (
                                        <>
                                            <span className="text-slate-300 dark:text-slate-600">|</span>
                                            <button
                                                type="button"
                                                onClick={handleDeselectAll}
                                                className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:underline cursor-pointer"
                                            >
                                                Deselect All
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* Member List */}
                            <div className="max-h-80 overflow-y-auto divide-y divide-[color:var(--border)] border border-[color:var(--border)] rounded-xl">
                                {sortedEligibleMembers.map((member) => {
                                    const isSelected = assignData.user_ids.includes(member.id);
                                    const rec =
                                        recommendations?.find((r) => r.user_id === member.id) ||
                                        excludedRecommendations.find((r) => r.user_id === member.id);
                                    const skills = rec?.extracted_skills || member.resume?.skills || [];
                                    const score = rec?.suitability_score;
                                    const status = rec?.eligibility_status || member.resume?.eligibility_status;
                                    const isOutsideEvent = member.is_event_participant === false || rec?.is_event_participant === false;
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
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 shrink-0 whitespace-nowrap"
                                                            title="User is not currently part of this event"
                                                        >
                                                            <UserX className="w-3 h-3 text-purple-600 dark:text-purple-400 shrink-0" />
                                                            <span>Outside Event</span>
                                                        </span>
                                                    ) : shortContext ? (
                                                        <span
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900/40 shrink-0 max-w-[210px]"
                                                            title={member.context ?? undefined}
                                                        >
                                                            <Info className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                                                            <span className="truncate">{shortContext}</span>
                                                        </span>
                                                    ) : null}
                                                </div>

                                                {/* Row 2: Match eligibility */}
                                                {(score !== undefined || rec) && (
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        {score !== null && score !== undefined ? (
                                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${score >= 85
                                                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                                                                : score >= 60
                                                                    ? 'bg-teal-100 text-teal-800 dark:bg-teal-950/50 dark:text-teal-300 border border-teal-300 dark:border-teal-800'
                                                                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                                                                }`}>
                                                                {score}% Match • {status || 'Eligible'}
                                                            </span>
                                                        ) : (
                                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                                                                {status || 'Insufficient Information'}
                                                            </span>
                                                        )}
                                                        {rec?.has_questionnaire && (
                                                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-medium whitespace-nowrap shrink-0">
                                                                Questionnaire
                                                            </span>
                                                        )}
                                                    </div>
                                                )}

                                                {/* Row 3: CV Skills (left blank if no cv skills) */}
                                                {skills.length > 0 && (
                                                    <div className="flex items-center gap-1 flex-wrap pt-0.5">
                                                        <span className="text-[10px] text-[color:var(--muted)] font-medium shrink-0">CV Skills:</span>
                                                        {skills.map((s, idx) => (
                                                            <span
                                                                key={idx}
                                                                className="px-1.5 py-0.5 rounded text-[10px] bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)]"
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
                                All Members in this event are already assigned to this committee, or no Members have been added to {project.title} yet.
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

                {/* Inline CV Upload Section (replaces nested Resume Modal) */}
                {isResumeModalOpen && (
                    <div className="mt-5 p-4 rounded-xl border border-[color:var(--border-strong)] bg-[color:var(--soft-surface)] space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <div>
                                <h4 className="text-xs font-bold text-[color:var(--text)]">
                                    Attach Candidate Resume / CV — {userForResume?.name ?? 'Candidate'}
                                </h4>
                                <p className="text-[11px] text-[color:var(--muted)]">
                                    Upload PDF, image, or Word document for Ollama AI eligibility analysis.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => !resumeUploadProcessing && setIsResumeModalOpen(false)}
                                className="text-xs text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                            >
                                Close
                            </button>
                        </div>
                        <form onSubmit={handleUploadResumeSubmit} className="space-y-3">
                            <input
                                id="resume-file"
                                type="file"
                                accept=".pdf,.png,.jpg,.jpeg,.docx,.txt"
                                onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
                                className="w-full text-xs text-slate-500 dark:text-slate-400 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[color:var(--color-brand-action-orange)] file:text-white cursor-pointer border border-slate-300 dark:border-slate-700 rounded-lg p-2 bg-white dark:bg-[#14181F]"
                                required
                            />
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
                            <div className="flex items-center justify-end gap-2">
                                <Button type="button" variant="outline" size="sm" onClick={() => setIsResumeModalOpen(false)} disabled={resumeUploadProcessing}>
                                    Cancel
                                </Button>
                                <Button type="submit" variant="primary" size="sm" isLoading={resumeUploadProcessing} disabled={resumeUploadProcessing || !resumeFile}>
                                    <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                                    <span>Upload &amp; Scan</span>
                                </Button>
                            </div>
                        </form>
                    </div>
                )}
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
                            This member will be removed from {committee.name}. If they belong to other committees in {project.title}, those assignments will remain intact.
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

            {/* ── Staff Assignment Pop-up Modal ── */}
            <Modal
                isOpen={isStaffModalOpen}
                onClose={handleCloseStaffModal}
                title={committee.head ? 'Change Chairperson' : 'Assign Chairperson'}
                description={`Designate an eligible Chairperson to oversee ${committee.name}.`}
                icon={<UserCheck className="w-4 h-4 stroke-[2px]" />}
                maxWidth="md"
            >
                <form onSubmit={handleAssignStaffSubmit} className="space-y-4 pt-1">
                    {committee.head && (
                        <div className="p-3 rounded-lg bg-orange-50/70 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900/40 text-xs text-orange-950 dark:text-orange-200 space-y-1">
                            <span className="font-bold text-[11px] uppercase tracking-wider text-[color:var(--color-brand-action-orange)]">
                                Current Chairperson
                            </span>
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {committee.head.name} ({committee.head.email})
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                Role: Chairperson
                            </div>
                        </div>
                    )}

                    {availableStaff.length > 0 ? (
                        <div className="space-y-2">
                            <Label htmlFor="assign-staff-select" required>
                                Select Chairperson
                            </Label>
                            <select
                                id="assign-staff-select"
                                value={staffData.user_id}
                                onChange={(e) => setStaffData('user_id', e.target.value)}
                                className="w-full px-3 py-2 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--color-brand-action-orange)] transition-colors cursor-pointer"
                                required
                            >
                                <option value="">-- Choose an eligible Chairperson --</option>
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
                title="Unassign Chairperson"
                description={`Remove Chairperson assignment from ${committee.name}?`}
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
                            This will unassign {committee.head?.name} as the committee chairperson. The committee will be left without a designated Chairperson supervisor until another chairperson is assigned.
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
                            Unassign Chairperson
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* ── Edit Committee Pop-up Modal ── */}
            <Modal
                isOpen={isEditModalOpen}
                onClose={handleCloseEditModal}
                title="Edit Committee"
                description="Update committee name, charter description, or designated Chairperson head."
                icon={<Edit3 className="w-4 h-4 stroke-[2px]" />}
                maxWidth="md"
            >
                <form onSubmit={handleEditCommitteeSubmit} className="space-y-4">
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
                            className="w-full px-3 py-2 text-sm bg-white dark:bg-[#14181F] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md focus:outline-none focus:border-[color:var(--color-brand-action-orange)]"
                            placeholder="Functional scope of this committee..."
                        />
                        <InputError message={editErrors.description} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="edit-committee-staff">Committee Head (Chairperson - Optional)</Label>
                        {staffOptions.length > 0 ? (
                            <select
                                id="edit-committee-staff"
                                value={editData.user_id}
                                onChange={(e) => setEditData('user_id', e.target.value)}
                                className="w-full px-3 py-2 text-xs bg-white dark:bg-[#14181F] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md focus:outline-none focus:border-[color:var(--color-brand-action-orange)] cursor-pointer"
                            >
                                <option value="">-- Unassigned (No Chairperson) --</option>
                                {staffOptions.map((staff) => (
                                    <option key={staff.id} value={staff.id}>
                                        {staff.name} ({staff.email})
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <div className="p-3 rounded-lg bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-xs text-slate-500 dark:text-slate-400">
                                <p>No eligible Chairperson assigned to this event yet.</p>
                            </div>
                        )}
                        <InputError message={editErrors.user_id} />
                    </div>
                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                        <Button type="button" variant="outline" onClick={handleCloseEditModal} disabled={editProcessing}>
                            Cancel
                        </Button>
                        <Button type="submit" variant="primary" isLoading={editProcessing} disabled={editProcessing}>
                            Save Changes
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* ── Create Committee Deliverable Pop-up Modal ── */}
            <Modal
                isOpen={isCreateActivityModalOpen}
                onClose={() => !activityProcessing && setIsCreateActivityModalOpen(false)}
                title="Create Committee Deliverable"
                description={`Create a new deliverable under ${committee.name}.`}
                icon={<FolderOpen className="w-4 h-4 stroke-[2px]" />}
                maxWidth="md"
            >
                <form onSubmit={handleCreateActivitySubmit} className="space-y-4">
                    <FormField
                        label="Deliverable Title"
                        id="create-activity-title"
                        name="title"
                        value={activityData.title}
                        onChange={(e) => setActivityData('title', e.target.value)}
                        error={activityErrors.title}
                        required
                        placeholder="e.g., Program Flow and Speaker Management"
                        autoFocus
                    />
                    <div className="space-y-1">
                        <Label htmlFor="create-activity-description">Description (Optional)</Label>
                        <textarea
                            id="create-activity-description"
                            name="description"
                            rows={3}
                            value={activityData.description}
                            onChange={(e) => setActivityData('description', e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-white dark:bg-[#14181F] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md focus:outline-none focus:border-[color:var(--color-brand-action-orange)]"
                            placeholder="Scope, deliverables, or objectives..."
                        />
                        <InputError message={activityErrors.description} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <FormField label="Start Date (Optional)" id="create-activity-start-date" type="date" value={activityData.start_date} onChange={(e) => setActivityData('start_date', e.target.value)} error={activityErrors.start_date} />
                        <FormField label="Target Due Date (Optional)" id="create-activity-due-date" type="date" value={activityData.due_date} onChange={(e) => setActivityData('due_date', e.target.value)} error={activityErrors.due_date} />
                    </div>
                    <SkillRequirementPicker
                        skills={allSkills}
                        selectedSkillIds={activityData.required_skill_ids}
                        onChange={(ids) => setActivityData('required_skill_ids', ids)}
                        disabled={activityProcessing}
                    />
                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                        <Button type="button" variant="outline" onClick={() => setIsCreateActivityModalOpen(false)} disabled={activityProcessing}>
                            Cancel
                        </Button>
                        <Button type="submit" variant="primary" isLoading={activityProcessing} disabled={activityProcessing}>
                            Create Deliverable
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* ── Manage Committee Co-Chairs Pop-up Modal ── */}
            <Modal
                isOpen={isCoChairModalOpen}
                onClose={() => !coChairProcessing && setIsCoChairModalOpen(false)}
                title="Committee Co-Chair Designations"
                description="Assist with assigning committee tasks and sending reminders."
                icon={<UserCheck className="w-4 h-4 stroke-[2px]" />}
                maxWidth="md"
            >
                <div className="space-y-5">
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        Designate committee members as Committee Co-Chairs to assist with assigning committee tasks and sending reminders. Final deliverable and task review remains strictly with the Committee Chair.
                    </p>

                    {/* Current Co-Chairs */}
                    <div className="space-y-2">
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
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
                                                <span className="text-[10px] px-1.5 py-0.2 rounded-full font-semibold bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900/40">
                                                    Committee Co-Chair
                                                </span>
                                            </div>
                                            <span className="text-[11px] text-slate-500 dark:text-slate-400">{cc.email}</span>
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
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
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

            {/* ── Delete Committee Confirmation Modal (Destructive) ── */}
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

            {/* ── Create Committee Task Pop-up Modal (with Automatic Eligibility Matching) ── */}
            <Modal
                isOpen={isCreateTaskModalOpen}
                onClose={() => !createTaskProcessing && setIsCreateTaskModalOpen(false)}
                title="Add Committee Task"
                description={`Create a task under ${committee.name} with automatic skill-based candidate matching.`}
                icon={<ListTodo className="w-4 h-4 stroke-[2px]" />}
                maxWidth="lg"
            >
                <form onSubmit={handleCreateTaskSubmit} className="space-y-4">
                    {duplicateConflict && duplicateConflict.type === 'task' && (
                        <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800/50 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                            <span>{duplicateConflict.message}</span>
                            {duplicateConflict.url && (
                                <Link href={duplicateConflict.url} className="font-bold underline shrink-0">
                                    View deliverable
                                </Link>
                            )}
                        </div>
                    )}
                    <div>
                        <Label htmlFor="comm-task-activity" required>Target Deliverable</Label>
                        <select
                            id="comm-task-activity"
                            value={createTaskActivityId}
                            onChange={(e) => setCreateTaskActivityId(e.target.value)}
                            className="w-full mt-1 px-3 py-2 text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)] rounded-lg focus:outline-none focus:border-[color:var(--primary)] cursor-pointer"
                            required
                        >
                            {(committee.activities || []).map((a) => (
                                <option key={a.id} value={a.id}>{a.title}</option>
                            ))}
                        </select>
                    </div>
                    <FormField
                        label="Task Title"
                        id="comm-task-title"
                        name="title"
                        value={createTaskTitle}
                        onChange={(e) => setCreateTaskTitle(e.target.value)}
                        error={createTaskErrors.title}
                        placeholder="e.g. Finalize Technical Stage Checklist"
                        required
                    />
                    <div>
                        <Label htmlFor="comm-task-desc">Description (Optional)</Label>
                        <textarea
                            id="comm-task-desc"
                            rows={2}
                            value={createTaskDescription}
                            onChange={(e) => setCreateTaskDescription(e.target.value)}
                            className="w-full mt-1 px-3 py-2 text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)] rounded-lg"
                            placeholder="Optional instructions or expected MOV details..."
                        />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <FormField
                            label="Due Date (Optional)"
                            id="comm-task-due"
                            type="date"
                            value={createTaskDueDate}
                            onChange={(e) => setCreateTaskDueDate(e.target.value)}
                            error={createTaskErrors.due_date}
                        />
                        <div>
                            <Label htmlFor="comm-task-priority">Priority</Label>
                            <select
                                id="comm-task-priority"
                                value={createTaskPriority}
                                onChange={(e) => setCreateTaskPriority(e.target.value as 'Low' | 'Medium' | 'High')}
                                className="w-full mt-1 px-3 py-2 text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)] rounded-lg cursor-pointer"
                            >
                                <option value="Low">Low</option>
                                <option value="Medium">Medium</option>
                                <option value="High">High</option>
                            </select>
                        </div>
                    </div>
                    <div>
                        <div className="flex items-center justify-between gap-2">
                            <Label htmlFor="comm-task-assignee">Assign To (Committee / Recommended Member)</Label>
                            <button
                                type="button"
                                onClick={() => setShowTaskSkillSuggestion((prev) => !prev)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                            >
                                <Sparkles className="w-3 h-3" />
                                <span>{showTaskSkillSuggestion ? 'Hide Skill Suggestions' : 'Suggest by Skills'}</span>
                            </button>
                        </div>
                        {(() => {
                            const mergedMap = new Map<number, { id: number; name: string; email: string; is_co_chair?: boolean }>();
                            eligibleAssignees.forEach((u) => mergedMap.set(u.id, u));
                            recommendedCandidates.forEach((u) => {
                                if (!mergedMap.has(u.id)) mergedMap.set(u.id, u);
                            });
                            const pool = Array.from(mergedMap.values()).sort(
                                (a, b) => (taskDeliberationScores[b.id] ?? -1) - (taskDeliberationScores[a.id] ?? -1)
                            );
                            return (
                                <select
                                    id="comm-task-assignee"
                                    value={createTaskAssigneeId}
                                    onChange={(e) => setCreateTaskAssigneeId(e.target.value)}
                                    className="w-full mt-1 px-3 py-2 text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)] rounded-lg cursor-pointer"
                                >
                                    <option value="">-- Leave Unassigned --</option>
                                    {pool.map((u) => {
                                        const score = taskDeliberationScores[u.id];
                                        const isBest = bestFitUserId === u.id && score !== undefined;
                                        return (
                                            <option key={u.id} value={u.id}>
                                                {isBest ? '★ ' : ''}
                                                {u.name} ({u.email})
                                                {u.is_co_chair ? ' — Co-Chair' : ''}
                                                {score !== undefined ? ` — ${score}% Match${isBest ? ' (Best Fit)' : ''}` : ''}
                                            </option>
                                        );
                                    })}
                                </select>
                            );
                        })()}
                        <InputError message={createTaskErrors.assigned_to} />
                    </div>
                    <SkillRequirementPicker
                        skills={allSkills}
                        selectedSkillIds={createTaskSkillIds}
                        onChange={setCreateTaskSkillIds}
                        disabled={createTaskProcessing}
                    />
                    {showTaskSkillSuggestion && (
                        <TaskAssigneeDeliberationPanel
                            projectId={project.id}
                            committeeId={committee.id}
                            activityId={createTaskActivityId}
                            taskTitle={createTaskTitle}
                            taskDescription={createTaskDescription}
                            requiredSkillIds={createTaskSkillIds}
                            selectedUserId={createTaskAssigneeId}
                            eligibleUserIds={eligibleAssignees.map((u) => u.id)}
                            onSelectAssignee={(uid) => setCreateTaskAssigneeId(uid)}
                            onRecommendationsLoaded={(recs: DeliberationRecommendation[]) => {
                                const scores: Record<number, number> = {};
                                const cands: Array<{ id: number; name: string; email: string }> = [];
                                recs.forEach((r) => {
                                    if (r.score !== null) {
                                        scores[r.user_id] = r.score;
                                    }
                                    cands.push({ id: r.user_id, name: r.name, email: r.email });
                                });
                                setTaskDeliberationScores(scores);
                                setRecommendedCandidates(cands);
                                setBestFitUserId(recs.length > 0 ? recs[0].user_id : null);
                            }}
                        />
                    )}
                    <label className="flex items-center gap-2 text-xs text-[color:var(--text)] cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={createTaskRequiresReview}
                            onChange={(e) => setCreateTaskRequiresReview(e.target.checked)}
                            className="rounded border-[color:var(--border)] text-[color:var(--primary)]"
                        />
                        <span>Require MOV upload and Committee Chair review before completion</span>
                    </label>
                    <div className="pt-3 border-t border-[color:var(--border)] flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => setIsCreateTaskModalOpen(false)} disabled={createTaskProcessing}>
                            Cancel
                        </Button>
                        <Button type="submit" variant="primary" isLoading={createTaskProcessing} disabled={createTaskProcessing}>
                            Create Task
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* ── Reassign Task Pop-up Modal (Committee Chair & Co-Chair) ── */}
            <Modal
                isOpen={Boolean(reassignTargetTask)}
                onClose={() => !reassignProcessing && setReassignTargetTask(null)}
                title="Assign Committee Task"
                description={reassignTargetTask ? `Update assignee for "${reassignTargetTask.title}"` : undefined}
                icon={<Users className="w-4 h-4 stroke-[2px]" />}
                maxWidth="md"
            >
                {reassignTargetTask && (
                    <form onSubmit={handleReassignSubmit} className="space-y-4">
                        <div>
                            <Label htmlFor="reassign-member-select">Committee Assignee</Label>
                            {(() => {
                                const mergedMap = new Map<number, { id: number; name: string; email: string; is_co_chair?: boolean }>();
                                eligibleAssignees.forEach((u) => mergedMap.set(u.id, u));
                                recommendedCandidates.forEach((u) => {
                                    if (!mergedMap.has(u.id)) mergedMap.set(u.id, u);
                                });
                                const pool = Array.from(mergedMap.values()).sort(
                                    (a, b) => (taskDeliberationScores[b.id] ?? -1) - (taskDeliberationScores[a.id] ?? -1)
                                );
                                return (
                                    <select
                                        id="reassign-member-select"
                                        value={reassignUserId}
                                        onChange={(e) => setReassignUserId(e.target.value)}
                                        className="w-full mt-1 px-3 py-2 text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)] rounded-lg cursor-pointer"
                                    >
                                        <option value="">-- Unassigned --</option>
                                        {pool.map((u) => {
                                            const score = taskDeliberationScores[u.id];
                                            const isBest = bestFitUserId === u.id && score !== undefined;
                                            return (
                                                <option key={u.id} value={u.id}>
                                                    {isBest ? '★ ' : ''}
                                                    {u.name} ({u.email})
                                                    {u.is_co_chair ? ' — Co-Chair' : ''}
                                                    {score !== undefined ? ` — ${score}% Match${isBest ? ' (Best Fit)' : ''}` : ''}
                                                </option>
                                            );
                                        })}
                                    </select>
                                );
                            })()}
                            {reassignError && <InputError message={reassignError} />}
                        </div>

                        <TaskAssigneeDeliberationPanel
                            projectId={project.id}
                            committeeId={committee.id}
                            taskId={reassignTargetTask.id}
                            taskTitle={reassignTargetTask.title}
                            taskDescription={reassignTargetTask.description || ''}
                            selectedUserId={reassignUserId}
                            eligibleUserIds={eligibleAssignees.map((u) => u.id)}
                            autoSelectBestMatch={!reassignTargetTask.assignee}
                            onSelectAssignee={(uid) => setReassignUserId(uid)}
                            onRecommendationsLoaded={(recs: DeliberationRecommendation[]) => {
                                const scores: Record<number, number> = {};
                                const cands: Array<{ id: number; name: string; email: string }> = [];
                                recs.forEach((r) => {
                                    if (r.score !== null) {
                                        scores[r.user_id] = r.score;
                                    }
                                    cands.push({ id: r.user_id, name: r.name, email: r.email });
                                });
                                setTaskDeliberationScores(scores);
                                setRecommendedCandidates(cands);
                                setBestFitUserId(recs.length > 0 ? recs[0].user_id : null);
                            }}
                        />

                        <div className="pt-3 border-t border-[color:var(--border)] flex justify-end gap-2">
                            <Button type="button" variant="outline" onClick={() => setReassignTargetTask(null)} disabled={reassignProcessing}>
                                Cancel
                            </Button>
                            <Button type="submit" variant="primary" isLoading={reassignProcessing}>
                                Save Assignee
                            </Button>
                        </div>
                    </form>
                )}
            </Modal>

            {/* ── Committee Chair Task Review Pop-up Modal (Approve / Return) ── */}
            <Modal
                isOpen={Boolean(reviewTargetTask)}
                onClose={() => !reviewProcessing && setReviewTargetTask(null)}
                title="Review Task Submission"
                description={reviewTargetTask ? `Final review for "${reviewTargetTask.title}"` : undefined}
                icon={<CheckCircle2 className="w-4 h-4 stroke-[2px]" />}
                maxWidth="md"
            >
                {reviewTargetTask && (
                    <form onSubmit={handleReviewSubmit} className="space-y-4">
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
        </AppLayout>
    );
}

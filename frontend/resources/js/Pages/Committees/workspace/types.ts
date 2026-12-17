import type { ProjectTimelineData } from '@/types';
import type { WorkspaceCalendarEvent } from '@/Components/WorkspaceCalendarPanel';
import type { SkillCategoryOption } from '@/Components/Skills/SkillRequirementPicker';

export interface MemberResumeData {
    original_name: string;
    skills: string[];
    certifications: string[];
    eligibility_status: string;
}

export interface MemberRecommendation {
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

export interface MemberLlmProvenance {
    requested?: boolean;
    server_reachable?: boolean;
    used?: boolean;
    mode?: string;
    model?: string | null;
    fallback_reason?: string | null;
}

export interface MemberItem {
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

export interface StaffItem {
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
    can?: {
        sendReminder?: boolean;
    };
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
        sendReminder?: boolean;
    };
}

export interface CommitteeChatInfo {
    can_access: boolean;
    id: number | null;
    name: string;
    url: string | null;
    total_messages?: number;
    members_count?: number;
    recent_messages: Array<{
        id: string;
        body: string;
        type: string;
        sender_name: string;
        attachment_name?: string | null;
        task_title?: string | null;
        created_at_human?: string | null;
    }>;
}

export type CommitteeTabKey = 'tasks' | 'deliverables' | 'gantt' | 'calendar' | 'files' | 'chat' | 'members';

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

const AVATAR_COLORS = [
    'bg-rose-100 text-rose-800',
    'bg-emerald-100 text-emerald-800',
    'bg-sky-100 text-sky-800',
    'bg-amber-100 text-amber-800',
    'bg-purple-100 text-purple-800',
    'bg-teal-100 text-teal-800',
    'bg-indigo-100 text-indigo-800',
];

export function formatShortContext(ctx?: string | null): string {
    if (!ctx) return '';
    return ctx
        .replace(/^Already assigned to /i, 'Assigned: ')
        .replace(/^Currently assigned to (\d+) other committees/i, '$1 Committees')
        .replace(/^Event Co-Chair • Already assigned to /i, 'Co-Chair • In: ');
}

export function getInitials(name: string): string {
    return name
        .split(' ')
        .filter(Boolean)
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
}

export function getAvatarColor(name: string): string {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
        hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export function getActivityStatusBadge(status: string): string {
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
}

export function getActivityStatusDot(status: string): string {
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
}

export function getTaskReminderRecipients(
    t: CommitteeTaskItem,
    currentUserId?: number
): Array<{ id: number; name: string; email: string }> {
    const raw = t.assignees && t.assignees.length > 0 ? t.assignees : t.assignee ? [t.assignee] : [];
    const unique = new Map<number, { id: number; name: string; email: string }>();
    raw.forEach((u) => {
        if (u && (!currentUserId || Number(u.id) !== Number(currentUserId))) {
            unique.set(Number(u.id), u);
        }
    });
    return Array.from(unique.values());
}

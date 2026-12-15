import type { ProjectRole } from '@/Config/navigation';
import type { ProjectTimelineData } from '@/types';
import type { WorkspaceCalendarEvent } from '@/Components/WorkspaceCalendarPanel';
import type { SkillCategoryOption } from '@/Components/Skills/SkillRequirementPicker';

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

export type TabKey = 'overview' | 'committees' | 'members' | 'gantt' | 'calendar' | 'files' | 'chat';

export interface EventParticipantItem {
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
}

export function getInitials(name: string): string {
    if (!name) return '??';
    return name
        .split(' ')
        .filter(Boolean)
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
}

export function formatFileSize(bytes: number): string {
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + ' MB';
    if (bytes >= 1024) return (bytes / 1024).toFixed(0) + ' KB';
    return bytes + ' B';
}

/**
 * Assemble the deduplicated event participant directory ordered by Chairperson,
 * Event Co-Chairs, Committee Chairs, and Event Members.
 */
export function buildEventParticipants(
    project: ProjectData,
    isLeader: boolean
): EventParticipantItem[] {
    const list: EventParticipantItem[] = [];
    const byId = new Map<number, number>();
    const coChairIds = new Set((project.eventCoChairs || []).map((cc) => cc.id));

    if (project.leader) {
        byId.set(project.leader.id, list.length);
        list.push({
            id: project.leader.id,
            name: project.leader.name,
            email: project.leader.email,
            roleLabel: 'Chairperson',
            badgeColor: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
            isLeader: true,
            canRemove: false,
        });
    }

    (project.eventCoChairs || []).forEach((cc) => {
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

    (project.projectStaff || []).forEach((s) => {
        const comm = s.committee_id
            ? (project.committees || []).find((c) => String(c.id) === String(s.committee_id))
            : null;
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
                canRemove: isLeader && s.id !== project.leader?.id,
                committeeName: comm?.name,
            });
        } else {
            const idx = byId.get(s.id)!;
            if (list[idx].isCoChair && !list[idx].secondaryRoleLabel && !list[idx].isLeader) {
                list[idx].secondaryRoleLabel = roleText;
                list[idx].secondaryBadgeColor =
                    'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20';
            }
        }
    });

    (project.projectMembers || []).forEach((m) => {
        const comm = m.committee_id
            ? (project.committees || []).find((c) => String(c.id) === String(m.committee_id))
            : null;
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
                canRemove: isLeader && m.id !== project.leader?.id,
                committeeName: comm?.name,
            });
        } else {
            const idx = byId.get(m.id)!;
            if (list[idx].isCoChair && !list[idx].secondaryRoleLabel && !list[idx].isLeader) {
                list[idx].secondaryRoleLabel = roleText;
                list[idx].secondaryBadgeColor =
                    'bg-slate-500/10 text-slate-700 dark:text-slate-400 border-slate-500/20';
            }
        }
    });

    return list;
}

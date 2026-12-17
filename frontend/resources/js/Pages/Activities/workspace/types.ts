export interface AssigneeItem {
    id: number;
    name: string;
    email: string;
}

export interface ChecklistItemData {
    id: string;
    content: string;
    is_completed: boolean;
    order: number;
}

export type TaskStatus = 'To Do' | 'In Progress' | 'Under Review' | 'Completed' | 'Returned';

export interface TaskEvidenceData {
    id: string;
    original_name: string;
    file_size: number;
    file_size_formatted: string;
    mime_type: string;
    remarks: string | null;
    uploaded_at: string | null;
    uploader: {
        id: number;
        name: string;
    } | null;
    download_url: string;
    can: {
        delete: boolean;
    };
}

export interface TaskItem {
    id: string;
    title: string;
    description: string | null;
    status: TaskStatus;
    priority?: string;
    requires_review?: boolean;
    started_at?: string | null;
    started_at_date?: string | null;
    due_date: string | null;
    due_date_raw: string | null;
    assignee: AssigneeItem | null;
    assignees?: AssigneeItem[];
    is_assigned_to_me?: boolean;
    required_skill_ids?: number[];
    checklist_items: ChecklistItemData[];
    evidences?: TaskEvidenceData[];
    can: {
        update: boolean;
        editDetails?: boolean;
        assistAssignment?: boolean;
        delete: boolean;
        updateStatus?: boolean;
        manageChecklist?: boolean;
        submitReview?: boolean;
        withdrawReview?: boolean;
        review?: boolean;
        resubmit?: boolean;
        uploadEvidence?: boolean;
        sendReminder?: boolean;
    };
}

export interface ActivityData {
    id: string;
    title: string;
    description: string | null;
    status: 'To Do' | 'In Progress' | 'Under Review' | 'Completed' | 'Returned' | 'Returned for Revision';
    progress?: number;
    start_date: string | null;
    start_date_raw: string | null;
    due_date: string | null;
    due_date_raw: string | null;
    submission_notes?: string | null;
    review_feedback?: string | null;
    reviewed_at?: string | null;
    reviewed_at_raw?: string | null;
    created_at: string | null;
    required_skill_ids?: number[];
    creator: {
        id: number;
        name: string;
        email: string;
    } | null;
    reviewer?: {
        id: number;
        name: string;
        email: string;
    } | null;
    can: {
        update: boolean;
        editDetails?: boolean;
        delete: boolean;
        createTask: boolean;
        submit?: boolean;
        review?: boolean;
        sendReminder?: boolean;
    };
    tasks: TaskItem[];
}

export interface EligibleAssignee {
    id: number;
    name: string;
    email: string;
    role: string;
}

export interface ActivityShowProps {
    project: {
        id: string;
        title: string;
        status: string;
    };
    committee: {
        id: string;
        name: string;
        head: AssigneeItem | null;
    };
    activity: ActivityData;
    eligibleAssignees: EligibleAssignee[];
    skillCatalog?: Array<any>;
}

export const getActivityStatusBadgeClass = (status: ActivityData['status'] | string) => {
    switch (status) {
        case 'Completed':
            return 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50';
        case 'In Progress':
            return 'bg-blue-50 dark:bg-blue-950/35 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/50';
        case 'Under Review':
            return 'bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/50';
        case 'Returned':
        case 'Returned for Revision':
            return 'bg-rose-50 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/50';
        case 'To Do':
        default:
            return 'bg-[color:var(--soft-surface)] text-[color:var(--muted)] border-[color:var(--border)]';
    }
};

export const getStatusDotClass = (status: string) => {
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

export const getInitials = (name: string) =>
    name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('');

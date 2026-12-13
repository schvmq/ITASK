export interface TaskProject {
    id: string;
    title: string;
    status: string;
}

export interface TaskCommittee {
    id: string;
    name: string;
}

export interface TaskActivity {
    id: string;
    title: string;
    status: string;
    due_date_formatted: string | null;
}

export interface ChecklistItem {
    id: string;
    content: string;
    is_completed: boolean;
    order: number;
}

export interface TaskEvidenceItem {
    id: string;
    original_name: string;
    file_size_formatted: string;
    remarks?: string | null;
    uploaded_at?: string | null;
    download_url: string;
    can?: {
        delete?: boolean;
    };
}

export interface MyTask {
    id: string;
    title: string;
    description: string | null;
    status: string;
    priority?: string;
    started_at?: string | null;
    started_at_date?: string | null;
    due_date: string | null;
    due_date_raw?: string | null;
    due_date_formatted: string | null;
    requires_review: boolean;
    review_feedback?: string | null;
    is_overdue: boolean;
    is_approaching: boolean;
    is_mine: boolean;
    is_assigned_to_me?: boolean;
    assignee: { id: number; name: string } | null;
    assignees?: Array<{ id: number; name: string }>;
    project: TaskProject;
    committee: TaskCommittee;
    activity: TaskActivity;
    checklist_total: number;
    checklist_completed: number;
    checklist_items?: ChecklistItem[];
    evidences?: TaskEvidenceItem[];
    can?: {
        update?: boolean;
        updateStatus?: boolean;
        manageConfig?: boolean;
        editDetails?: boolean;
        assign?: boolean;
        assistAssignment?: boolean;
        delete?: boolean;
        manageChecklist?: boolean;
        uploadEvidence?: boolean;
        submit?: boolean;
        submitReview?: boolean;
        withdrawReview?: boolean;
        review?: boolean;
        resubmit?: boolean;
    };
    action_url: string;
}

export interface TaskStats {
    total: number;
    todo: number;
    in_progress: number;
    under_review: number;
    completed: number;
    returned: number;
    overdue: number;
}

export interface MyTasksIndexProps {
    tasks: MyTask[];
    stats: TaskStats;
    roleContext: 'leader' | 'staff' | 'member';
}

export interface TaskGroup {
    id: string;
    title: string;
    tasks: MyTask[];
}

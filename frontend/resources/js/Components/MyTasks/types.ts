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
    due_date: string | null;
    due_date_formatted: string | null;
    requires_review: boolean;
    is_overdue: boolean;
    is_approaching: boolean;
    is_mine: boolean;
    assignee: { id: number; name: string } | null;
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

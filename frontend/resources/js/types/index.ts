export interface User {
    id: number;
    name: string;
    email: string;
    avatar_url?: string | null;
    position_title?: string | null;
    department?: string | null;
    phone?: string | null;
    bio?: string | null;
    email_verified_at: string | null;
    is_admin?: boolean;
    created_at?: string;
    updated_at?: string;
}

export type PageProps<T extends Record<string, unknown> = Record<string, unknown>> = T & {
    auth?: {
        user: User | null;
    };
    errors?: Record<string, string>;
    flash?: {
        status?: string;
        success?: string;
        error?: string;
        info?: string;
        duplicate_conflict?: {
            type?: 'event' | 'task';
            reason?: string;
            field?: string;
            id?: string | number | null;
            title?: string;
            so_number?: string | null;
            url?: string;
            message?: string;
        } | null;
    };
    notifications?: {
        unread_count: number;
        recent: NotificationItem[];
    };
    primaryRole?: 'Chairperson' | 'Committee Chair' | 'Co-Chair' | 'Member' | 'System Administrator' | 'Project Leader' | 'Project Committee' | 'Committee Staff' | 'Project Staff' | 'Project Member' | string;
    userRoles?: string[];
    active_projects_count?: number;
    pending_reviews_count?: number;
    my_tasks_count?: number;
    unread_messages_count?: number;
};

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export type AlertVariant = 'info' | 'success' | 'warning' | 'danger';
export type BadgeVariant = 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'neutral' | 'accent' | 'soft';

export interface NotificationData {
    notification_type?: string;
    type?: string;
    title: string;
    message?: string;
    body?: string;
    action_url?: string;
    url?: string;
    sender_name?: string;
    task_id?: number;
    activity_id?: number;
    project?: { id: number | string; title: string };
    committee?: { id: number | string; name: string };
    activity?: { id: number | string; title: string };
    task?: {
        id: number | string;
        title: string;
        due_date?: string | null;
        status?: string;
        requires_review?: boolean;
    };
    review_feedback?: string;
    status?: string;
}

export interface NotificationItem {
    id: string;
    type: string;
    data: NotificationData;
    read_at: string | null;
    created_at: string;
    created_at_human?: string;
    // Section 3 modular model compatibility fields
    title?: string;
    message?: string;
    read?: boolean;
    timestamp?: string;
    projectId?: string | number;
}

// ─── Section 3 Canonical Data Models ──────────────────────────────────────────

export interface Task {
    id: string | number;
    title: string;
    description?: string | null;
    projectId?: string | number;
    projectName?: string;
    committeeName?: string;
    activityName?: string;
    dueDate?: string | null;
    status: string;
    priority?: string;
    isOverdue?: boolean;
}

export interface Project {
    id: string | number;
    title: string;
    code?: string;
    description?: string;
    role?: string;
    status: string;
    progress: number;
    committeesCount: number;
    tasksCount: number;
    deadline?: string | null;
    leader?: { id: number; name: string; email?: string } | null;
    members?: Array<{ id: number; name: string; email?: string; role?: string }>;
    committees?: any[];
    files?: any[];
}

export interface ChatMessage {
    id: string | number;
    projectId?: string | number;
    senderId?: string | number | null;
    senderName?: string;
    senderInitials?: string;
    text: string;
    timestamp: string;
    isSystem?: boolean;
}

export interface DashboardProject {
    id: string;
    title: string;
    description: string;
    status: string;
    role: string;
    start_date: string | null;
    end_date: string | null;
    committeesCount: number;
    tasksCount: number;
    completedTasksCount: number;
    progressPercentage: number;
}

export interface DashboardCommittee {
    id: string;
    name: string;
    description?: string;
    role: string;
    project_id: string;
    project_title: string;
    activities_count: number;
    tasks_count: number;
    completed_tasks_count: number;
    progress?: number;
    progressPercentage?: number;
}

export interface DashboardTask {
    id: string;
    title: string;
    description?: string;
    status: string;
    due_date: string | null;
    due_date_formatted: string;
    days_until_due?: number | null;
    requires_review: boolean;
    is_overdue: boolean;
    is_approaching: boolean;
    checklist_items?: Array<{
        id: string;
        content: string;
        is_completed: boolean;
    }>;
    evidences?: Array<{
        id: string;
        original_name: string;
        file_size?: number;
        remarks?: string | null;
    }>;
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
    project: { id: string; title: string };
    committee: { id: string; name: string };
    activity: { id: string; title: string };
    action_url: string;
}

export interface UpcomingDeliverableItem {
    id: string;
    title: string;
    status: string;
    due_date: string | null;
    due_date_formatted: string;
    days_until_due: number;
    is_overdue: boolean;
    is_approaching: boolean;
    project: { id: string; title: string };
    committee: { id: string; name: string };
    action_url: string;
}

export interface PendingReviewItem {
    type: 'task' | 'activity';
    id: string;
    title: string;
    status: string;
    submitted_by: string;
    project: { id: string; title: string };
    committee: { id: string; name: string };
    activity: { id: string; title: string };
    action_url: string;
    updated_at?: string;
}

export interface DashboardStats {
    activeProjectsCount: number;
    assignedTasksCount: number;
    completedTasksCount: number;
    pendingReviewsCount: number;
    returnedTasksCount: number;
    overdueTasksCount: number;
    approachingTasksCount: number;
}

export interface TaskTimelineItem {
    id: string;
    activity_id: string;
    committee_id?: string;
    project_id?: string;
    title: string;
    name: string;
    description: string;
    status: string;
    due_date: string | null;
    due_date_raw: string | null;
    end_date: string | null;
    end_date_raw: string | null;
    start_date: string | null;
    start_date_raw: string | null;
    started_at?: string | null;
    started_at_date?: string | null;
    duration_days: number | null;
    requires_review: boolean;
    progress: number;
    is_completed: boolean;
    assigned_user: {
        id: number;
        name: string;
        email: string;
    } | null;
    assignee_name?: string | null;
    can_remind?: boolean;
    remind_url?: string;
    parent_id: string;
    type: 'task';
}

export interface ActivityTimelineItem {
    id: string;
    project_id: string;
    committee_id: string;
    title: string;
    name: string;
    description: string;
    status: string;
    start_date: string | null;
    start_date_raw: string | null;
    due_date: string | null;
    due_date_raw: string | null;
    end_date: string | null;
    end_date_raw: string | null;
    duration_days: number | null;
    progress: number;
    total_tasks: number;
    completed_tasks: number;
    tasks: TaskTimelineItem[];
    parent_id: string;
    type: 'activity';
}

export interface CommitteeTimelineItem {
    id: string;
    project_id: string;
    name: string;
    description: string;
    start_date: string | null;
    start_date_raw: string | null;
    end_date: string | null;
    end_date_raw: string | null;
    duration_days: number | null;
    progress: number;
    total_activities: number;
    completed_activities: number;
    total_tasks: number;
    completed_tasks: number;
    activities: ActivityTimelineItem[];
    parent_id: string;
    type: 'committee';
}

export interface ProjectTimelineData {
    id: string;
    name: string;
    title: string;
    description: string;
    status: string;
    start_date: string | null;
    start_date_raw: string | null;
    end_date: string | null;
    end_date_raw: string | null;
    duration_days: number | null;
    progress: number;
    total_committees: number;
    total_activities: number;
    completed_activities: number;
    total_tasks: number;
    completed_tasks: number;
    committees: CommitteeTimelineItem[];
    parent_id: null;
    type: 'project';
}

export interface CoChairDesignation {
    id: number;
    name: string;
    email: string;
    designated_at?: string;
}
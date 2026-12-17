import { EventConversationsEntry } from '@/Components/Chat/ConversationSidebar';
import { EventConversationsGroup } from '@/lib/api';

export const CHAT_FALLBACK_POLL_INTERVAL_MS = 8000;

export interface Participant {
    id: number;
    name: string;
    email: string;
    avatar_url?: string | null;
    role?: string;
    role_label?: string;
    role_type?: string;
    committee_name?: string | null;
    is_online?: boolean;
    last_read_message_id?: number | null;
    last_read_at?: string | null;
}

export interface MessageSender {
    id: number;
    name: string;
    email: string;
}

export interface TaskAssignee {
    id: number;
    name: string;
}

export interface SharedTaskData {
    id?: number;
    title: string;
    description?: string | null;
    due_date?: string | null;
    priority?: string;
    status: string;
    assignees?: TaskAssignee[];
    action_url?: string | null;
    is_unavailable?: boolean;
}

export interface MessageItem {
    id: number;
    chat_id: number;
    conversation_id?: number;
    sender_id?: number | null;
    type?: 'text' | 'task' | 'system' | 'file';
    body: string;
    is_deleted?: boolean;
    task_id?: number | null;
    task?: SharedTaskData | null;
    attachment_path?: string | null;
    attachment_name?: string | null;
    attachment_type?: string | null;
    attachment_size?: number | null;
    created_at: string;
    sender?: MessageSender | null;
    isJustCreatedTask?: boolean;
}

export interface ChatItem {
    id: number;
    chat_id?: number;
    conversation_id?: number;
    project_id: number;
    title: string;
    name: string;
    type: 'project' | 'event' | 'committee' | 'direct';
    is_archived: boolean;
    is_pinned: boolean;
    is_muted: boolean;
    member_count: number;
    unread_count: number;
    preview: string;
    preview_time?: string | null;
    updated_at: string;
}

export interface ProjectInfo {
    id: string;
    title: string;
    progress: number;
    total_tasks?: number;
    completed_tasks?: number;
}

export interface SharedFileItem {
    id: number;
    name: string;
    type?: string | null;
    size?: number | null;
    download_url: string;
    created_at: string;
}

export interface PinnedTaskItem {
    id: string;
    title: string;
    status: string;
    priority?: string;
    due_date_formatted: string;
    assignee_name: string;
    action_url: string;
}

export interface ActiveChat {
    id: number;
    chat_id?: number;
    conversation_id?: number;
    project_id: number;
    title: string;
    name?: string;
    custom_name?: string | null;
    avatar_url?: string | null;
    type?: 'event' | 'committee' | 'direct' | 'project';
    committee_id?: number | null;
    is_archived?: boolean;
    is_pinned?: boolean;
    is_muted?: boolean;
    is_leader?: boolean;
    can_moderate?: boolean;
    can_create_task?: boolean;
    direct_user?: { id: number; name: string; email?: string; role?: string; avatar_url?: string | null } | null;
    project?: ProjectInfo | null;
    participants: Participant[];
    shared_files?: SharedFileItem[];
    pinned_tasks?: PinnedTaskItem[];
}

export interface ChatPageProps {
    chats?: ChatItem[];
    archivedChats?: ChatItem[];
    conversations?: ChatItem[];
    activeChat?: ActiveChat | null;
    activeConversation?: ActiveChat | null;
    messages?: MessageItem[];
    projectMembers?: Array<{ id: number; name: string; email: string }>;
    authUserId?: number;
    totalUnreadCount?: number;
    currentProject?: { id: number | string; title: string } | null;
    userProjects?: Array<{ id: number | string; title: string }>;
    eventConversations?: EventConversationsGroup | null;
    allEventConversations?: EventConversationsEntry[];
}

export interface MessageGroup {
    id: string;
    dateDivider?: string;
    isSystem: boolean;
    senderId?: number | null;
    sender?: MessageSender | null;
    items: MessageItem[];
}

export interface CachedThread {
    activeChat: ActiveChat;
    messages: MessageItem[];
    participants: Participant[];
    projectMembers?: Array<{ id: number; name: string; email: string }>;
}

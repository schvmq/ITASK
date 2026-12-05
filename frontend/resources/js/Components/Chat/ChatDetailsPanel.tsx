import React from 'react';
import { Link } from '@inertiajs/react';
import {
    Bell,
    BellOff,
    Camera,
    ChevronDown,
    Download,
    ExternalLink,
    FileText,
    FolderOpen,
    Loader2,
    Pencil,
    Search,
    Trash2,
} from 'lucide-react';

interface ChatDetailsParticipant {
    id: number;
    name: string;
    email: string;
    avatar_url?: string | null;
    role?: string;
    role_label?: string;
}

interface ChatDetailsSharedFile {
    id: number;
    name: string;
    download_url: string;
}

interface ChatDetailsPinnedTask {
    id: string;
    title: string;
    status: string;
    due_date_formatted: string;
    action_url: string;
}

interface ChatDetailsActiveChat {
    id: number;
    project_id: number;
    title: string;
    type?: 'event' | 'committee' | 'direct' | 'project';
    avatar_url?: string | null;
    is_leader?: boolean;
    project?: {
        title?: string;
        progress: number;
        total_tasks?: number;
        completed_tasks?: number;
    } | null;
    shared_files?: ChatDetailsSharedFile[];
    pinned_tasks?: ChatDetailsPinnedTask[];
}

export interface ChatDetailsPanelProps {
    activeChat: ChatDetailsActiveChat;
    participants: ChatDetailsParticipant[];
    onlineUserIds: Set<number>;
    isSwitchingChat: boolean;
    isMuted: boolean;
    isChatSearchOpen: boolean;
    isEditingGroupName: boolean;
    groupNameInput: string;
    isSavingGroupSettings: boolean;
    isUploadingChatAvatar: boolean;
    openSections: Record<string, boolean>;
    chatAvatarInputRef: React.RefObject<HTMLInputElement | null>;
    onToggleMute: () => void;
    onToggleChatSearch: () => void;
    onStartEditingGroupName: () => void;
    onCancelEditingGroupName: () => void;
    onGroupNameInputChange: (val: string) => void;
    onSaveGroupName: (e: React.FormEvent) => void;
    onUploadChatAvatar: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onRemoveChatAvatar: () => void;
    onToggleSection: (key: string) => void;
    getInitials: (name?: string | null) => string;
    getCleanRole: (role?: string) => string;
}

export const ChatDetailsPanel: React.FC<ChatDetailsPanelProps> = React.memo(({
    activeChat,
    participants,
    onlineUserIds,
    isSwitchingChat,
    isMuted,
    isChatSearchOpen,
    isEditingGroupName,
    groupNameInput,
    isSavingGroupSettings,
    isUploadingChatAvatar,
    openSections,
    chatAvatarInputRef,
    onToggleMute,
    onToggleChatSearch,
    onStartEditingGroupName,
    onCancelEditingGroupName,
    onGroupNameInputChange,
    onSaveGroupName,
    onUploadChatAvatar,
    onRemoveChatAvatar,
    onToggleSection,
    getInitials,
    getCleanRole,
}) => {
    return (
        <div
            className="msg-pane-details shrink-0 border-l border-[color:var(--border)] flex flex-col h-full bg-[color:var(--card)] overflow-hidden select-none relative"
            aria-label="Conversation details"
        >
            {/* Details Switching Loading Overlay */}
            {isSwitchingChat && (
                <div className="absolute inset-0 bg-[color:var(--card)]/60 backdrop-blur-[1px] flex items-center justify-center z-30 pointer-events-none transition-opacity duration-150">
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[color:var(--surface)] border border-[color:var(--border)] shadow-sm text-xs font-semibold text-[color:var(--muted)]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[color:var(--primary)]" />
                        <span>Updating...</span>
                    </div>
                </div>
            )}

            {/* Hidden file input for Group Photo */}
            <input
                ref={chatAvatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={onUploadChatAvatar}
                className="hidden"
            />

            {/* Scrollable Messenger Details Body */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-4 space-y-4">
                {/* ── Header Profile: Centered Large Avatar + Title + Messenger Actions ── */}
                <div className="flex flex-col items-center pt-2 pb-2">
                    {/* Large Circular Avatar */}
                    <div className="relative group w-20 h-20 shrink-0">
                        {activeChat.avatar_url ? (
                            <img
                                src={activeChat.avatar_url}
                                alt={activeChat.title}
                                className="w-20 h-20 rounded-full object-cover border-2 border-[color:var(--border)] shadow-sm"
                            />
                        ) : (
                            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[color:var(--soft-surface)] to-[color:var(--border)] border-2 border-[color:var(--border)] text-[color:var(--text)] font-extrabold text-2xl flex items-center justify-center shadow-sm">
                                {getInitials(activeChat.title)}
                            </div>
                        )}

                        {(activeChat.type === 'event' || activeChat.type === 'committee') && (
                            <button
                                type="button"
                                onClick={() => chatAvatarInputRef.current?.click()}
                                disabled={isUploadingChatAvatar}
                                title={activeChat.avatar_url ? 'Change Photo' : 'Set Group Photo'}
                                className="absolute bottom-0 right-0 p-1.5 rounded-full bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--muted)] hover:text-[color:var(--primary)] hover:scale-105 shadow-sm transition-all cursor-pointer"
                            >
                                <Camera className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    {/* Group Title / Rename Input */}
                    {isEditingGroupName ? (
                        <form onSubmit={onSaveGroupName} className="mt-3 space-y-1.5 w-full px-2">
                            <input
                                type="text"
                                value={groupNameInput}
                                onChange={(e) => onGroupNameInputChange(e.target.value)}
                                maxLength={120}
                                placeholder="Group chat name..."
                                className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)] focus:outline-none focus:border-[color:var(--primary)] text-center font-bold"
                                autoFocus
                            />
                            <div className="flex items-center justify-center gap-1.5">
                                <button
                                    type="submit"
                                    disabled={isSavingGroupSettings}
                                    className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[color:var(--primary)] text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
                                >
                                    {isSavingGroupSettings ? 'Saving...' : 'Save'}
                                </button>
                                <button
                                    type="button"
                                    onClick={onCancelEditingGroupName}
                                    className="px-2.5 py-1 rounded-md text-[11px] font-medium text-[color:var(--muted)] hover:bg-[color:var(--soft-surface)] cursor-pointer"
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    ) : (
                        <div className="mt-2.5 text-center px-2">
                            <div className="flex items-center justify-center gap-1.5">
                                <h3 className="text-[15px] font-bold text-[color:var(--text)] leading-snug break-words max-w-[220px]">
                                    {activeChat.title}
                                </h3>
                                {(activeChat.type === 'event' || activeChat.type === 'committee') && (
                                    <button
                                        type="button"
                                        onClick={onStartEditingGroupName}
                                        title="Edit group name"
                                        className="p-1 rounded-md text-[color:var(--muted)] hover:text-[color:var(--primary)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer shrink-0"
                                    >
                                        <Pencil className="w-3 h-3" />
                                    </button>
                                )}
                            </div>
                            <p className="text-[11px] text-[color:var(--muted)] mt-0.5">
                                {activeChat.type === 'direct'
                                    ? 'Direct Message'
                                    : activeChat.type === 'committee'
                                    ? 'Committee Chat'
                                    : 'Event Chat'}
                            </p>
                        </div>
                    )}

                    {/* Centered Quick Action Buttons (Messenger style) */}
                    <div className="flex items-center justify-center gap-6 mt-4">
                        <button
                            type="button"
                            onClick={onToggleMute}
                            className="flex flex-col items-center gap-1 group cursor-pointer"
                            title={isMuted ? 'Unmute notifications' : 'Mute notifications'}
                        >
                            <div className="w-9 h-9 rounded-full bg-[color:var(--soft-surface)] group-hover:bg-[color:var(--border)] flex items-center justify-center text-[color:var(--text)] transition-colors shadow-2xs">
                                {isMuted ? (
                                    <BellOff className="w-4 h-4 text-[color:var(--primary)]" />
                                ) : (
                                    <Bell className="w-4 h-4" />
                                )}
                            </div>
                            <span className="text-[11px] font-medium text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-colors">
                                {isMuted ? 'Unmute' : 'Mute'}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={onToggleChatSearch}
                            className="flex flex-col items-center gap-1 group cursor-pointer"
                            title="Search in conversation"
                        >
                            <div className={`w-9 h-9 rounded-full ${isChatSearchOpen ? 'bg-[color:var(--primary)] text-white' : 'bg-[color:var(--soft-surface)] group-hover:bg-[color:var(--border)] text-[color:var(--text)]'} flex items-center justify-center transition-colors shadow-2xs`}>
                                <Search className="w-4 h-4" />
                            </div>
                            <span className="text-[11px] font-medium text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-colors">
                                Search
                            </span>
                        </button>

                        <Link
                            href={`/projects/${activeChat.project_id}`}
                            className="flex flex-col items-center gap-1 group cursor-pointer"
                            title="Open event in workspace"
                        >
                            <div className="w-9 h-9 rounded-full bg-[color:var(--soft-surface)] group-hover:bg-[color:var(--border)] flex items-center justify-center text-[color:var(--text)] transition-colors shadow-2xs">
                                <FolderOpen className="w-4 h-4" />
                            </div>
                            <span className="text-[11px] font-medium text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-colors">
                                Event
                            </span>
                        </Link>
                    </div>
                </div>

                {/* ── Accordion Sections (Messenger style) ── */}
                <div className="space-y-1 pt-2 border-t border-[color:var(--border)]/60 text-xs">
                    {/* 1. Chat info */}
                    <div>
                        <button
                            type="button"
                            onClick={() => onToggleSection('info')}
                            className="w-full flex items-center justify-between py-2.5 px-2.5 rounded-lg hover:bg-[color:var(--soft-surface)] text-left transition-colors cursor-pointer group"
                        >
                            <span className="font-semibold text-[13px] text-[color:var(--text)]">
                                Chat info
                            </span>
                            <ChevronDown
                                className={`w-4 h-4 text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-transform duration-200 ${
                                    openSections.info ? 'rotate-0' : '-rotate-90'
                                }`}
                            />
                        </button>

                        {openSections.info && (
                            <div className="px-2.5 py-2 space-y-3 animate-fade-in">
                                {activeChat.project && (
                                    <div className="space-y-1.5 p-2.5 rounded-xl bg-[color:var(--soft-surface)]/50 border border-[color:var(--border)]">
                                        <div className="flex items-center justify-between text-xs">
                                            <span className="font-medium text-[color:var(--muted)]">Event Progress</span>
                                            <span className="font-bold text-[color:var(--primary)]">
                                                {activeChat.project.progress}%
                                            </span>
                                        </div>
                                        <div className="h-1.5 w-full rounded-full bg-[color:var(--card)] overflow-hidden">
                                            <div
                                                className="h-full bg-[color:var(--primary)] rounded-full transition-all duration-300"
                                                style={{ width: `${activeChat.project.progress}%` }}
                                            />
                                        </div>
                                        <p className="text-[10px] text-[color:var(--muted)]">
                                            {activeChat.project.completed_tasks ?? 0} of {activeChat.project.total_tasks ?? 0} tasks completed
                                        </p>
                                    </div>
                                )}
                                {activeChat.title && (
                                    <div className="text-[11px] text-[color:var(--muted)] px-1">
                                        <span className="font-semibold text-[color:var(--text)]">Event: </span>
                                        <span>{activeChat.project?.title || activeChat.title}</span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* 2. Customize chat */}
                    {(activeChat.type === 'event' || activeChat.type === 'committee') && (
                        <div>
                            <button
                                type="button"
                                onClick={() => onToggleSection('customize')}
                                className="w-full flex items-center justify-between py-2.5 px-2.5 rounded-lg hover:bg-[color:var(--soft-surface)] text-left transition-colors cursor-pointer group"
                            >
                                <span className="font-semibold text-[13px] text-[color:var(--text)]">
                                    Customize chat
                                </span>
                                <ChevronDown
                                    className={`w-4 h-4 text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-transform duration-200 ${
                                        openSections.customize ? 'rotate-0' : '-rotate-90'
                                    }`}
                                />
                            </button>

                            {openSections.customize && (
                                <div className="px-1 py-1 space-y-1 animate-fade-in">
                                    <button
                                        type="button"
                                        onClick={onStartEditingGroupName}
                                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[12px] font-medium text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                                    >
                                        <Pencil className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                                        <span>Change chat name</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => chatAvatarInputRef.current?.click()}
                                        disabled={isUploadingChatAvatar}
                                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[12px] font-medium text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                        <Camera className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                                        <span>{isUploadingChatAvatar ? 'Uploading...' : 'Change chat photo'}</span>
                                    </button>

                                    {activeChat.avatar_url && (
                                        <button
                                            type="button"
                                            onClick={onRemoveChatAvatar}
                                            disabled={isUploadingChatAvatar}
                                            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-[12px] font-medium text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                        >
                                            <Trash2 className="w-4 h-4 text-rose-500 shrink-0" />
                                            <span>Remove photo</span>
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* 3. Chat members */}
                    <div>
                        <button
                            type="button"
                            onClick={() => onToggleSection('members')}
                            className="w-full flex items-center justify-between py-2.5 px-2.5 rounded-lg hover:bg-[color:var(--soft-surface)] text-left transition-colors cursor-pointer group"
                        >
                            <span className="font-semibold text-[13px] text-[color:var(--text)]">
                                Chat members {participants.length > 0 && `(${participants.length})`}
                            </span>
                            <ChevronDown
                                className={`w-4 h-4 text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-transform duration-200 ${
                                    openSections.members ? 'rotate-0' : '-rotate-90'
                                }`}
                            />
                        </button>

                        {openSections.members && (
                            <div className="pt-1 pb-2 space-y-1 animate-fade-in">
                                {activeChat.is_leader && (
                                    <div className="flex justify-end px-2.5 mb-1.5">
                                        <Link
                                            href={`/projects/${activeChat.project_id}?tab=personnel`}
                                            className="text-[11px] font-semibold text-[color:var(--primary)] hover:underline"
                                        >
                                            Manage members
                                        </Link>
                                    </div>
                                )}

                                <div className="space-y-1">
                                    {participants.map((member) => {
                                        const isOnline = onlineUserIds.has(Number(member.id));
                                        const cleanRole = getCleanRole(member.role || member.role_label);
                                        const isLeaderOrChair = cleanRole.toLowerCase().includes('chair') || cleanRole.toLowerCase().includes('leader');

                                        return (
                                            <div
                                                key={member.id}
                                                className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[color:var(--soft-surface)] transition-colors"
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <div className="relative shrink-0">
                                                        {member.avatar_url ? (
                                                            <img
                                                                src={member.avatar_url}
                                                                alt={member.name}
                                                                className="w-8 h-8 rounded-full object-cover border border-[color:var(--border)] shrink-0"
                                                            />
                                                        ) : (
                                                            <div className="w-8 h-8 rounded-full bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] font-bold flex items-center justify-center text-xs shrink-0">
                                                                {getInitials(member.name)}
                                                            </div>
                                                        )}
                                                        <span
                                                            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[color:var(--card)] ${
                                                                isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                                                            }`}
                                                            title={isOnline ? 'Online' : 'Offline'}
                                                        />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <Link
                                                            href={`/users/${member.id}`}
                                                            className="block font-semibold text-[13px] text-[color:var(--text)] hover:text-[color:var(--primary)] truncate leading-tight"
                                                        >
                                                            {member.name}
                                                        </Link>
                                                        <p className={`text-[11px] font-medium leading-tight mt-0.5 ${
                                                            isLeaderOrChair ? 'text-[color:var(--primary)]' : 'text-[color:var(--muted)]'
                                                        }`}>
                                                            {cleanRole}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* 4. Media, files and links */}
                    <div>
                        <button
                            type="button"
                            onClick={() => onToggleSection('files')}
                            className="w-full flex items-center justify-between py-2.5 px-2.5 rounded-lg hover:bg-[color:var(--soft-surface)] text-left transition-colors cursor-pointer group"
                        >
                            <span className="font-semibold text-[13px] text-[color:var(--text)]">
                                Media, files and links {Boolean(activeChat.shared_files?.length) && `(${activeChat.shared_files?.length})`}
                            </span>
                            <ChevronDown
                                className={`w-4 h-4 text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-transform duration-200 ${
                                    openSections.files ? 'rotate-0' : '-rotate-90'
                                }`}
                            />
                        </button>

                        {openSections.files && (
                            <div className="px-2 py-1.5 space-y-1.5 animate-fade-in">
                                {activeChat.shared_files && activeChat.shared_files.length > 0 ? (
                                    <div className="space-y-1">
                                        {activeChat.shared_files.map((file) => (
                                            <a
                                                key={file.id}
                                                href={file.download_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[color:var(--soft-surface)]/50 hover:bg-[color:var(--soft-surface)] text-[color:var(--text)] transition-colors"
                                            >
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <FileText className="w-3.5 h-3.5 text-[color:var(--primary)] shrink-0" />
                                                    <span className="truncate font-medium text-xs">
                                                        {file.name}
                                                    </span>
                                                </div>
                                                <Download className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                            </a>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-[11px] text-[color:var(--muted)] italic px-1 py-1">
                                        No files or links shared yet.
                                    </p>
                                )}
                            </div>
                        )}
                    </div>

                    {/* 5. Pinned tasks */}
                    {activeChat.pinned_tasks && activeChat.pinned_tasks.length > 0 && (
                        <div>
                            <button
                                type="button"
                                onClick={() => onToggleSection('tasks')}
                                className="w-full flex items-center justify-between py-2.5 px-2.5 rounded-lg hover:bg-[color:var(--soft-surface)] text-left transition-colors cursor-pointer group"
                            >
                                <span className="font-semibold text-[13px] text-[color:var(--text)]">
                                    Pinned tasks ({activeChat.pinned_tasks.length})
                                </span>
                                <ChevronDown
                                    className={`w-4 h-4 text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-transform duration-200 ${
                                        openSections.tasks ? 'rotate-0' : '-rotate-90'
                                    }`}
                                />
                            </button>

                            {openSections.tasks && (
                                <div className="px-2 py-1.5 space-y-2 animate-fade-in">
                                    {activeChat.pinned_tasks.map((task) => (
                                        <Link
                                            key={task.id}
                                            href={task.action_url}
                                            className="block p-2.5 rounded-xl border border-[color:var(--border)] bg-[color:var(--soft-surface)]/30 hover:bg-[color:var(--soft-surface)]/60 transition-colors space-y-1"
                                        >
                                            <p className="font-bold text-[color:var(--text)] truncate">
                                                {task.title}
                                            </p>
                                            <div className="flex items-center justify-between text-[10px] text-[color:var(--muted)]">
                                                <span>Due {task.due_date_formatted}</span>
                                                <span className="font-semibold text-[color:var(--primary)]">
                                                    {task.status}
                                                </span>
                                            </div>
                                        </Link>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* 6. Privacy & support */}
                    <div>
                        <button
                            type="button"
                            onClick={() => onToggleSection('privacy')}
                            className="w-full flex items-center justify-between py-2.5 px-2.5 rounded-lg hover:bg-[color:var(--soft-surface)] text-left transition-colors cursor-pointer group"
                        >
                            <span className="font-semibold text-[13px] text-[color:var(--text)]">
                                Privacy & support
                            </span>
                            <ChevronDown
                                className={`w-4 h-4 text-[color:var(--muted)] group-hover:text-[color:var(--text)] transition-transform duration-200 ${
                                    openSections.privacy ? 'rotate-0' : '-rotate-90'
                                }`}
                            />
                        </button>

                        {openSections.privacy && (
                            <div className="px-1 py-1 space-y-1 animate-fade-in">
                                <button
                                    type="button"
                                    onClick={onToggleMute}
                                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-[12px] font-medium text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                                >
                                    <div className="flex items-center gap-2.5">
                                        {isMuted ? (
                                            <BellOff className="w-4 h-4 text-[color:var(--primary)] shrink-0" />
                                        ) : (
                                            <Bell className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                                        )}
                                        <span>Mute notifications</span>
                                    </div>
                                    <span className="text-[11px] text-[color:var(--muted)]">
                                        {isMuted ? 'Muted' : 'Off'}
                                    </span>
                                </button>

                                <Link
                                    href={`/projects/${activeChat.project_id}`}
                                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-[12px] font-medium text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors"
                                >
                                    <div className="flex items-center gap-2.5">
                                        <ExternalLink className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                                        <span>Event details & workspace</span>
                                    </div>
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
});

ChatDetailsPanel.displayName = 'ChatDetailsPanel';

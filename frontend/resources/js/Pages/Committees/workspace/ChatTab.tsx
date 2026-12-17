import React from 'react';
import { Link } from '@inertiajs/react';
import { Card } from '@/Components/Card';
import { Button } from '@/Components/Button';
import { ArrowRight, CheckSquare, Lock, MessageSquare, Paperclip, Users } from 'lucide-react';
import { getAvatarColor, getInitials, type CommitteeChatInfo } from './types';

interface ChatTabProps {
    committeeChat?: CommitteeChatInfo;
}

/**
 * Clean committee chat overview showing only the latest messages with quick access to full chat.
 */
export default function ChatTab({ committeeChat }: ChatTabProps) {
    if (!committeeChat?.can_access || !committeeChat.url) {
        return (
            <Card padding="none" className="p-6">
                <div className="py-8 text-center space-y-2">
                    <Lock className="w-8 h-8 text-[color:var(--muted)] mx-auto opacity-60" />
                    <h3 className="text-sm font-bold text-[color:var(--text)]">Committee Chat Restricted</h3>
                    <p className="text-xs text-[color:var(--muted)] max-w-md mx-auto">
                        Committee chat is restricted to this committee’s assigned Committee Chair, Committee Co-Chairs, and Members.
                    </p>
                </div>
            </Card>
        );
    }

    const recentMessages = committeeChat.recent_messages ?? [];
    const totalMessages = committeeChat.total_messages ?? recentMessages.length;
    const membersCount = committeeChat.members_count ?? 0;
    const hasMoreMessages = totalMessages > recentMessages.length;

    return (
        <Card padding="none" className="overflow-hidden">
            {/* Header Bar */}
            <div className="px-5 py-4 border-b border-[color:var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[color:var(--status-primary-bg)] text-[color:var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                        <MessageSquare className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="text-base font-bold text-[color:var(--text)] truncate">
                                {committeeChat.name}
                            </h2>
                            <span className="px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)]">
                                Overview
                            </span>
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-xs text-[color:var(--muted)] flex-wrap">
                            {membersCount > 0 && (
                                <span className="inline-flex items-center gap-1">
                                    <Users className="w-3.5 h-3.5" />
                                    {membersCount} {membersCount === 1 ? 'member' : 'members'}
                                </span>
                            )}
                            <span>
                                {totalMessages} {totalMessages === 1 ? 'message' : 'messages'}
                            </span>
                        </div>
                    </div>
                </div>

                <Link href={committeeChat.url} className="shrink-0">
                    <Button variant="primary" size="sm" className="cursor-pointer">
                        <MessageSquare className="w-4 h-4 mr-1.5" />
                        <span>Open Full Chat</span>
                    </Button>
                </Link>
            </div>

            {/* Subheader Strip */}
            {recentMessages.length > 0 && (
                <div className="px-5 py-2.5 bg-[color:var(--soft-surface)]/50 border-b border-[color:var(--border)] flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[color:var(--text)]">
                        Recent Messages
                        <span className="font-normal text-[color:var(--muted)] ml-1.5">
                            {hasMoreMessages
                                ? `(Latest ${recentMessages.length} of ${totalMessages})`
                                : `(Latest ${recentMessages.length})`}
                        </span>
                    </span>
                    {hasMoreMessages && (
                        <Link
                            href={committeeChat.url}
                            className="inline-flex items-center gap-1 font-semibold text-[color:var(--primary)] hover:underline"
                        >
                            <span>View full conversation</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                    )}
                </div>
            )}

            {/* Overview Feed Rows */}
            {recentMessages.length === 0 ? (
                <div className="py-10 px-5 text-center space-y-3">
                    <div className="w-10 h-10 rounded-full bg-[color:var(--soft-surface)] text-[color:var(--muted)] flex items-center justify-center mx-auto">
                        <MessageSquare className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                        <p className="text-sm font-semibold text-[color:var(--text)]">No recent messages</p>
                        <p className="text-xs text-[color:var(--muted)] max-w-sm mx-auto">
                            Updates from your committee channel will appear here once members start messaging.
                        </p>
                    </div>
                    <div className="pt-1">
                        <Link href={committeeChat.url}>
                            <Button variant="secondary" size="sm" className="cursor-pointer">
                                Start Conversation
                            </Button>
                        </Link>
                    </div>
                </div>
            ) : (
                <div className="divide-y divide-[color:var(--border)]">
                    {recentMessages.map((msg, idx) => (
                        <Link
                            key={msg.id}
                            href={committeeChat.url!}
                            className="px-5 py-3.5 flex items-start gap-3 hover:bg-[color:var(--soft-surface)]/55 transition-colors block"
                        >
                            <div
                                className={`w-8 h-8 rounded-full flex items-center justify-center text-[0.6875rem] font-bold shrink-0 mt-0.5 ${getAvatarColor(
                                    msg.sender_name
                                )}`}
                            >
                                {getInitials(msg.sender_name)}
                            </div>

                            <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span className="text-[0.8125rem] font-semibold text-[color:var(--text)] truncate">
                                            {msg.sender_name}
                                        </span>
                                        {idx === 0 && (
                                            <span className="px-1.5 py-0.5 rounded text-[0.625rem] font-semibold bg-[color:var(--status-primary-bg)] text-[color:var(--primary)]">
                                                Latest
                                            </span>
                                        )}
                                    </div>
                                    {msg.created_at_human && (
                                        <span className="text-[0.6875rem] text-[color:var(--muted)] shrink-0 tabular-nums">
                                            {msg.created_at_human}
                                        </span>
                                    )}
                                </div>

                                {msg.body && (
                                    <p className="text-[0.8125rem] text-[color:var(--muted)] line-clamp-2 break-words">
                                        {msg.body}
                                    </p>
                                )}

                                {(msg.attachment_name || msg.task_title) && (
                                    <div className="flex items-center gap-2 pt-0.5 flex-wrap">
                                        {msg.attachment_name && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[0.6875rem] font-medium text-[color:var(--text)] max-w-xs truncate">
                                                <Paperclip className="w-3 h-3 text-[color:var(--primary)] shrink-0" />
                                                <span className="truncate">{msg.attachment_name}</span>
                                            </span>
                                        )}
                                        {msg.task_title && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[0.6875rem] font-medium text-[color:var(--text)] max-w-xs truncate">
                                                <CheckSquare className="w-3 h-3 text-[color:var(--primary)] shrink-0" />
                                                <span className="truncate">{msg.task_title}</span>
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </Card>
    );
}

import React from 'react';
import { Link } from '@inertiajs/react';
import { Card } from '@/Components/Card';
import { Button } from '@/Components/Button';
import { Lock, MessageSquare } from 'lucide-react';
import type { CommitteeChatInfo } from './types';

interface ChatTabProps {
    committeeChat?: CommitteeChatInfo;
}

/**
 * Private committee workspace conversation preview tab.
 */
export default function ChatTab({ committeeChat }: ChatTabProps) {
    return (
        <Card padding="none" className="p-4 space-y-3">
            {committeeChat?.can_access && committeeChat.url ? (
                <>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[color:var(--border)]">
                        <div>
                            <h2 className="text-base font-bold text-[color:var(--text)]">{committeeChat.name}</h2>
                            <p className="text-[0.8125rem] text-[color:var(--muted)] mt-0.5">
                                Private committee workspace channel for assigned Chair, Co-Chairs, and Members.
                            </p>
                        </div>
                        <Link href={committeeChat.url}>
                            <Button variant="primary" size="sm" className="cursor-pointer">
                                <MessageSquare className="w-4 h-4 mr-1.5" />
                                <span>Open Full Chat</span>
                            </Button>
                        </Link>
                    </div>

                    {committeeChat.recent_messages.length === 0 ? (
                        <p className="text-xs text-[color:var(--muted)] italic py-4 text-center">
                            No messages yet in this committee chat. Open the chat to start collaborating.
                        </p>
                    ) : (
                        <div className="space-y-2.5">
                            {committeeChat.recent_messages.map((msg) => (
                                <div
                                    key={msg.id}
                                    className="p-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)] text-xs space-y-1"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-semibold text-[color:var(--text)]">{msg.sender_name}</span>
                                        <span className="text-[0.6875rem] text-[color:var(--muted)]">{msg.created_at_human}</span>
                                    </div>
                                    <p className="text-[color:var(--text)]">{msg.body}</p>
                                </div>
                            ))}
                        </div>
                    )}
                </>
            ) : (
                <div className="py-8 text-center space-y-2">
                    <Lock className="w-8 h-8 text-[color:var(--muted)] mx-auto opacity-60" />
                    <h3 className="text-sm font-bold text-[color:var(--text)]">Committee Chat Restricted</h3>
                    <p className="text-xs text-[color:var(--muted)] max-w-md mx-auto">
                        Committee chat is restricted to this committee’s assigned Committee Chair, Committee Co-Chairs, and Members.
                    </p>
                </div>
            )}
        </Card>
    );
}

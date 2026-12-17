import React from 'react';
import { Link } from '@inertiajs/react';
import { Card } from '@/Components/Card';
import { Button } from '@/Components/Button';
import { ArrowRight, MessageSquare } from 'lucide-react';

interface ChatTabProps {
    projectId: string | number;
    canOpenProjectChat: boolean;
}

/**
 * Event chat entry tab linking into the dedicated messaging workspace.
 */
export default function ChatTab({ projectId, canOpenProjectChat }: ChatTabProps) {
    return (
        <Card className="p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-[8px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] flex items-center justify-center text-[color:var(--primary)] mx-auto">
                <MessageSquare className="w-6 h-6 stroke-[2]" />
            </div>
            <div className="max-w-md mx-auto space-y-1">
                <h2 className="text-lg font-bold text-[color:var(--text)]">Event &amp; Committee Conversations</h2>
                <p className="text-sm text-[color:var(--muted)]">
                    Open your authorized event leadership or committee chats to coordinate deliverables cleanly.
                </p>
            </div>
            <div className="pt-2">
                <Link href={canOpenProjectChat ? `/chat/${projectId}` : '/chat'}>
                    <Button variant="primary" size="md">
                        <span>Open chat workspace</span>
                        <ArrowRight className="w-4 h-4 ml-1.5" />
                    </Button>
                </Link>
            </div>
        </Card>
    );
}

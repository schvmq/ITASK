import React from 'react';
import { Link } from '@inertiajs/react';
import { CheckSquare, Download, ExternalLink, FileText, MoreVertical, Trash2 } from 'lucide-react';
import { ReadReceiptPopover } from '@/Components/Chat/ReadReceiptPopover';
import { ActiveChat, MessageItem, Participant } from './types';
import { renderMessageTextWithMentions } from './chatUtils';

interface MessageBubbleProps {
    msg: MessageItem;
    activeChat: ActiveChat;
    participants: Participant[];
    currentUserIdNum: number | null;
    isFirstInGroup: boolean;
    isLastInGroup: boolean;
    openMenuMessageId: number | null;
    onToggleMenu: (msgId: number | null) => void;
    onCreateTaskFromMessage: (body: string) => void;
    onRequestDeleteMessage: (msg: MessageItem) => void;
}

export function MessageBubble({
    msg,
    activeChat,
    participants,
    currentUserIdNum,
    isFirstInGroup,
    isLastInGroup,
    openMenuMessageId,
    onToggleMenu,
    onCreateTaskFromMessage,
    onRequestDeleteMessage,
}: MessageBubbleProps) {
    const isMine = msg.sender_id !== null && Number(msg.sender_id) === currentUserIdNum;
    const canDelete =
        isMine || (activeChat.type !== 'direct' && Boolean(activeChat.can_moderate ?? activeChat.is_leader));
    const canCreateTask = Boolean(activeChat.can_create_task) && Boolean(msg.body) && !msg.task_id;
    const showActionMenu = !msg.is_deleted && (canDelete || canCreateTask);

    const actionBar = showActionMenu ? (
        <div
            className={`msg-action-menu-container absolute ${
                isMine ? 'right-full mr-1.5' : 'left-full ml-1.5'
            } flex items-center gap-1 transition-opacity shrink-0 select-none z-10 ${
                openMenuMessageId === msg.id
                    ? 'opacity-100 pointer-events-auto'
                    : 'opacity-0 group-hover/msg:opacity-100 pointer-events-none group-hover/msg:pointer-events-auto'
            }`}
        >
            {canCreateTask && (
                <button
                    type="button"
                    onClick={() => onCreateTaskFromMessage(msg.body || '')}
                    className="p-1 rounded-lg hover:bg-[color:var(--soft-surface)] text-[color:var(--muted)] hover:text-[color:var(--primary)] cursor-pointer msg-interactive"
                    aria-label="Create task from message"
                    title="Create task from message"
                >
                    <CheckSquare className="w-3.5 h-3.5" />
                </button>
            )}

            <div className="relative">
                <button
                    type="button"
                    onClick={() => onToggleMenu(openMenuMessageId === msg.id ? null : msg.id)}
                    className="p-1 rounded-lg hover:bg-[color:var(--soft-surface)] text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer msg-interactive"
                    aria-label="Message actions"
                >
                    <MoreVertical className="w-3.5 h-3.5" />
                </button>

                {openMenuMessageId === msg.id && (
                    <div
                        className={`absolute ${
                            isMine ? 'right-0' : 'left-0'
                        } bottom-full mb-1 w-44 bg-[color:var(--card)] border border-[color:var(--border)] rounded-xl shadow-xl p-1 z-30 animate-modal-in select-none`}
                    >
                        {canCreateTask && (
                            <button
                                type="button"
                                onClick={() => {
                                    onToggleMenu(null);
                                    onCreateTaskFromMessage(msg.body || '');
                                }}
                                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] cursor-pointer"
                            >
                                <CheckSquare className="w-3.5 h-3.5 text-[color:var(--primary)]" />
                                <span>Create task</span>
                            </button>
                        )}
                        {canDelete && (
                            <button
                                type="button"
                                onClick={() => {
                                    onToggleMenu(null);
                                    onRequestDeleteMessage(msg);
                                }}
                                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete message</span>
                            </button>
                        )}
                    </div>
                )}
            </div>
        </div>
    ) : null;

    return (
        <div
            data-message-id={msg.id}
            className={`relative group/msg flex flex-col msg-bubble-anim ${
                isMine ? 'items-end self-end' : 'items-start self-start'
            }`}
            style={{ marginTop: isFirstInGroup ? 0 : '4px' }}
        >
            <div className={`relative flex items-center ${isMine ? 'justify-end' : 'justify-start'}`}>
                {isMine && actionBar}

                <div
                    className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed shadow-2xs break-words [overflow-wrap:anywhere] select-text ${
                        msg.is_deleted
                            ? 'italic bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)]'
                            : isMine
                            ? 'msg-bubble-sent bg-[color:var(--primary)] text-white font-normal rounded-tr-xs shadow-xs'
                            : 'msg-bubble-received bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-tl-xs'
                    }`}
                >
                    {msg.is_deleted ? (
                        <span>This message was deleted</span>
                    ) : (
                        <>
                            {msg.body && !msg.task_id && (
                                <p className="whitespace-pre-wrap select-text cursor-text">
                                    {renderMessageTextWithMentions(msg.body, isMine)}
                                </p>
                            )}

                            {msg.task && (
                                <div
                                    className={`border border-[color:var(--border)] p-3 rounded-xl min-w-[280px] max-w-full space-y-2 mt-1.5 ${
                                        isMine
                                            ? 'bg-black/15 dark:bg-white/10 text-white border-white/20'
                                            : 'bg-[color:var(--soft-surface)]/75 text-[color:var(--text)]'
                                    } ${msg.isJustCreatedTask ? 'animate-task-highlight' : ''}`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5 font-bold text-xs">
                                            <CheckSquare
                                                className={`w-4 h-4 ${isMine ? 'text-white' : 'text-[color:var(--primary)]'}`}
                                            />
                                            <span className="truncate">{msg.task.title}</span>
                                        </div>

                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[0.625rem] font-extrabold uppercase tracking-wider shrink-0 ${
                                                msg.task.status === 'Completed' || msg.task.status === 'Done'
                                                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                                                    : msg.task.status === 'Under Review' || msg.task.status === 'In review'
                                                    ? 'bg-blue-500/20 text-blue-700 dark:text-blue-400'
                                                    : 'bg-amber-500/20 text-amber-700 dark:text-amber-400'
                                            }`}
                                        >
                                            {msg.task.status}
                                        </span>
                                    </div>

                                    {msg.task.description && (
                                        <p className="text-xs opacity-90 line-clamp-2">{msg.task.description}</p>
                                    )}

                                    <div className="flex items-center justify-between gap-2 pt-1 text-[0.6875rem] opacity-80 border-t border-black/10 dark:border-white/10">
                                        <span>Due {msg.task.due_date || 'No date'}</span>
                                        {msg.task.assignees && msg.task.assignees.length > 0 && (
                                            <span className="font-semibold">
                                                Assigned to {msg.task.assignees.map((a) => a.name).join(', ')}
                                            </span>
                                        )}
                                    </div>

                                    {msg.task.action_url && (
                                        <Link
                                            href={msg.task.action_url}
                                            className={`inline-flex items-center gap-1 text-[0.6875rem] font-bold hover:underline pt-1 ${
                                                isMine ? 'text-white/90 underline' : 'text-[color:var(--primary)]'
                                            }`}
                                        >
                                            <span>View task</span>
                                            <ExternalLink className="w-3 h-3" />
                                        </Link>
                                    )}
                                </div>
                            )}

                            {msg.attachment_name && (
                                <a
                                    href={`/chat/attachments/${msg.id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`mt-1.5 flex items-center gap-2 p-2 rounded-xl transition-colors ${
                                        isMine
                                            ? 'bg-black/10 dark:bg-white/10 text-white hover:bg-black/20'
                                            : 'bg-[color:var(--soft-surface)] text-[color:var(--text)] hover:bg-[color:var(--border)]/50'
                                    }`}
                                >
                                    <FileText
                                        className={`w-4 h-4 shrink-0 ${isMine ? 'text-white' : 'text-[color:var(--primary)]'}`}
                                    />
                                    <span className="text-xs font-semibold truncate underline">
                                        {msg.attachment_name}
                                    </span>
                                    <Download className="w-3.5 h-3.5 shrink-0 opacity-70 ml-auto" />
                                </a>
                            )}
                        </>
                    )}
                </div>

                {!isMine && actionBar}
            </div>

            {isLastInGroup && (
                <div
                    className={`flex items-center gap-2 mt-1 text-[0.6875rem] text-[color:var(--muted)] px-1 ${
                        isMine ? 'justify-end' : 'justify-start'
                    }`}
                >
                    <span>
                        {new Date(msg.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                        })}
                    </span>

                    {!msg.is_deleted && (
                        <ReadReceiptPopover
                            messageId={msg.id}
                            senderId={msg.sender_id}
                            isMine={isMine}
                            isDirect={participants.length <= 2}
                            participants={participants}
                            currentUserId={currentUserIdNum ?? 0}
                        />
                    )}
                </div>
            )}
        </div>
    );
}

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { AlertCircle, Calendar, CheckSquare, FileText, Paperclip, Send, X } from 'lucide-react';
import { EmojiPickerPopover } from '@/Components/Chat/EmojiPickerPopover';
import { ActiveChat, ChatItem, MessageItem } from './types';
import { getCsrfHeader } from './chatUtils';
import { MentionSuggestionsPopover } from './MentionSuggestionsPopover';

interface MessageComposerProps {
    activeChat: ActiveChat;
    currentUserId: number | null;
    currentUserName: string;
    currentUserEmail: string;
    projectMembers: Array<{ id: number; name: string; email: string }>;
    typingLabel: string;
    resetTrigger: number;
    externalError: string | null;
    onClearExternalError: () => void;
    onSendTypingWhisper: (isTyping: boolean) => void;
    onScrollToBottom: (behavior?: ScrollBehavior) => void;
    onOpenCreateTask: (prefillText: string) => void;
    setMessages: React.Dispatch<React.SetStateAction<MessageItem[]>>;
    setChats: React.Dispatch<React.SetStateAction<ChatItem[]>>;
}

export function MessageComposer({
    activeChat,
    currentUserId,
    currentUserName,
    currentUserEmail,
    projectMembers,
    typingLabel,
    resetTrigger,
    externalError,
    onClearExternalError,
    onSendTypingWhisper,
    onScrollToBottom,
    onOpenCreateTask,
    setMessages,
    setChats,
}: MessageComposerProps) {
    const [messageText, setMessageText] = useState('');
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [isSending] = useState(false);
    const [sendError, setSendError] = useState<string | null>(null);
    const [failedMessageText, setFailedMessageText] = useState<string>('');
    const [mentionFilter, setMentionFilter] = useState<string | null>(null);
    const [mentionCursorIndex, setMentionCursorIndex] = useState<number>(-1);
    const [selectedMentionIndex, setSelectedMentionIndex] = useState<number>(0);

    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const lastTypingWhisperRef = useRef<number>(0);
    const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const adjustTextareaHeight = useCallback(() => {
        const textarea = textareaRef.current;
        if (!textarea) return;
        textarea.style.height = 'auto';
        const minHeight = 36;
        const maxHeight = 180;
        const scrollHeight = textarea.scrollHeight;
        if (scrollHeight > maxHeight) {
            textarea.style.height = `${maxHeight}px`;
            textarea.style.overflowY = 'auto';
        } else {
            textarea.style.height = `${Math.max(scrollHeight, minHeight)}px`;
            textarea.style.overflowY = 'hidden';
        }
    }, []);

    useEffect(() => {
        adjustTextareaHeight();
    }, [messageText, adjustTextareaHeight]);

    useEffect(() => {
        setMessageText('');
        if (textareaRef.current) {
            textareaRef.current.style.height = '36px';
            textareaRef.current.style.overflowY = 'hidden';
        }
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        setSendError(null);
        setMentionFilter(null);
        setMentionCursorIndex(-1);
    }, [activeChat.id, resetTrigger]);

    const effectiveError = sendError || externalError;

    const mentionSuggestions = useMemo(() => {
        if (mentionFilter === null) return [];
        const query = mentionFilter.toLowerCase();
        return (projectMembers || []).filter(
            (m: any) =>
                (m.name && m.name.toLowerCase().includes(query)) ||
                (m.role && m.role.toLowerCase().includes(query)) ||
                (m.role_label && m.role_label.toLowerCase().includes(query)) ||
                (m.committee_name && m.committee_name.toLowerCase().includes(query))
        );
    }, [mentionFilter, projectMembers]);

    const handleSelectMention = (tagString: string) => {
        if (mentionCursorIndex === -1) return;
        const before = messageText.slice(0, mentionCursorIndex);
        const after = messageText.slice(mentionCursorIndex + (mentionFilter?.length ?? 0) + 1);
        setMessageText(`${before}@${tagString} ${after}`);
        setMentionFilter(null);
        textareaRef.current?.focus();
    };

    const handleInsertEmoji = (emoji: string) => {
        const el = textareaRef.current;
        if (!el) {
            setMessageText((prev) => `${prev}${emoji}`);
            return;
        }
        const start = el.selectionStart ?? messageText.length;
        const end = el.selectionEnd ?? messageText.length;
        setMessageText(`${messageText.slice(0, start)}${emoji}${messageText.slice(end)}`);
        requestAnimationFrame(() => {
            el.focus();
            const pos = start + emoji.length;
            el.setSelectionRange(pos, pos);
        });
    };

    const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const val = e.target.value;
        setMessageText(val);

        const textarea = e.target;
        textarea.style.height = 'auto';
        const scrollHeight = textarea.scrollHeight;
        if (scrollHeight > 180) {
            textarea.style.height = '180px';
            textarea.style.overflowY = 'auto';
        } else {
            textarea.style.height = `${Math.max(scrollHeight, 36)}px`;
            textarea.style.overflowY = 'hidden';
        }

        const cursorPos = e.target.selectionStart;
        const textBeforeCursor = val.slice(0, cursorPos);
        const lastAt = textBeforeCursor.lastIndexOf('@');

        if (lastAt !== -1 && (lastAt === 0 || /\s/.test(textBeforeCursor[lastAt - 1]))) {
            const query = textBeforeCursor.slice(lastAt + 1);
            if (!/\s/.test(query)) {
                setMentionFilter(query.toLowerCase());
                setMentionCursorIndex(lastAt);
                setSelectedMentionIndex(0);
            } else {
                setMentionFilter(null);
            }
        } else {
            setMentionFilter(null);
        }

        const now = Date.now();
        if (val.trim() === '') {
            if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
            onSendTypingWhisper(false);
        } else {
            if (now - lastTypingWhisperRef.current > 1200) {
                lastTypingWhisperRef.current = now;
                onSendTypingWhisper(true);
            }
            if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
            typingTimeoutRef.current = setTimeout(() => {
                onSendTypingWhisper(false);
            }, 2500);
        }
    };

    const handleSendMessage = async (customBody?: string) => {
        if (!activeChat || activeChat.is_archived) return;
        const bodyToSend = customBody ?? messageText;
        if (!bodyToSend.trim() && !selectedFile) return;

        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        onSendTypingWhisper(false);

        const targetChatId = activeChat.id;
        const currentFile = selectedFile;
        const tempId = -Date.now();

        const optimisticMsg: MessageItem = {
            id: tempId,
            chat_id: targetChatId,
            conversation_id: targetChatId,
            sender_id: currentUserId,
            type: currentFile ? 'file' : 'text',
            body: bodyToSend.trim(),
            attachment_name: currentFile?.name,
            attachment_size: currentFile?.size,
            attachment_type: currentFile?.type,
            created_at: new Date().toISOString(),
            sender: {
                id: currentUserId ?? 0,
                name: currentUserName,
                email: currentUserEmail,
            },
            is_deleted: false,
        };

        setMessages((prev) => [...prev, optimisticMsg]);
        setChats((prev) =>
            prev.map((c) =>
                c.id === targetChatId
                    ? {
                          ...c,
                          preview:
                              bodyToSend.trim() ||
                              (currentFile ? `Shared file: ${currentFile.name}` : 'New message'),
                          preview_time: new Date().toISOString(),
                          updated_at: new Date().toISOString(),
                      }
                    : c
            )
        );

        setMessageText('');
        if (textareaRef.current) {
            textareaRef.current.style.height = '36px';
            textareaRef.current.style.overflowY = 'hidden';
        }
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        setTimeout(() => onScrollToBottom('smooth'), 10);
        setSendError(null);
        onClearExternalError();

        const formData = new FormData();
        if (bodyToSend.trim()) formData.append('body', bodyToSend.trim());
        if (currentFile) formData.append('file', currentFile);

        try {
            const res = await axios.post(`/chat/${targetChatId}/messages`, formData, {
                headers: getCsrfHeader(),
            });
            const data = res.data;

            setMessages((prev) =>
                prev.map((m) =>
                    m.id === tempId
                        ? {
                              ...m,
                              id: data.id,
                              chat_id: data.chat_id || m.chat_id,
                              created_at: data.created_at || m.created_at,
                              attachment_path: data.attachment_path || m.attachment_path,
                              attachment_name: data.attachment_name || m.attachment_name,
                              attachment_type: data.attachment_type || m.attachment_type,
                              attachment_size: data.attachment_size || m.attachment_size,
                          }
                        : m
                )
            );
            setFailedMessageText('');
            setSendError(null);
        } catch (err: any) {
            console.error('Failed to send message:', err);
            const serverMessage =
                err.response?.data?.message ||
                (err.response?.data?.errors ? Object.values(err.response.data.errors).flat().join(' ') : null) ||
                err.message;
            setSendError(
                serverMessage && typeof serverMessage === 'string'
                    ? serverMessage
                    : 'Failed to send message. Please check your connection and try again.'
            );
            setFailedMessageText(bodyToSend);
            setMessages((prev) => prev.filter((m) => m.id !== tempId));
            setMessageText(bodyToSend);
            if (currentFile) setSelectedFile(currentFile);
        }
    };

    return (
        <div className="relative px-3.5 py-2.5 sm:px-4 sm:py-3 border-t border-[color:var(--border)] bg-[color:var(--card)] shrink-0 space-y-2">
            {effectiveError && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs animate-modal-in">
                    <div className="flex items-center gap-1.5 min-w-0">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span className="truncate">{effectiveError}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        {sendError && (
                            <button
                                type="button"
                                onClick={() => handleSendMessage(failedMessageText || messageText)}
                                className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-[0.6875rem] cursor-pointer msg-interactive"
                            >
                                Retry
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => {
                                setSendError(null);
                                onClearExternalError();
                            }}
                            className="p-1 hover:opacity-70 cursor-pointer"
                            aria-label="Dismiss error"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </div>
            )}

            {!activeChat.is_archived && Boolean(activeChat?.can_create_task) && messageText.trim().length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                    <button
                        type="button"
                        onClick={() => onOpenCreateTask(messageText)}
                        className="px-3 py-1 rounded-full border border-dashed border-[color:var(--primary)] text-[color:var(--primary)] bg-[color:var(--status-primary-bg)] hover:opacity-90 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 msg-interactive"
                    >
                        <CheckSquare className="w-3.5 h-3.5" />
                        <span>Create task from message</span>
                    </button>
                </div>
            )}

            {selectedFile && (
                <div className="flex items-center gap-2 p-2 rounded-xl bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-xs font-semibold text-[color:var(--text)]">
                    <FileText className="w-4 h-4 text-[color:var(--primary)]" />
                    <span className="truncate flex-1">{selectedFile.name}</span>
                    <span className="text-[0.625rem] text-[color:var(--muted)]">
                        {(selectedFile.size / 1024).toFixed(0)} KB
                    </span>
                    <button
                        type="button"
                        onClick={() => {
                            setSelectedFile(null);
                            if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="p-1 text-[color:var(--muted)] hover:text-red-500 cursor-pointer msg-interactive"
                        aria-label="Remove attachment"
                    >
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            )}

            {mentionFilter !== null && (
                <MentionSuggestionsPopover
                    suggestions={mentionSuggestions}
                    selectedIndex={selectedMentionIndex}
                    onSelect={handleSelectMention}
                />
            )}

            {typingLabel && (
                <div className="flex items-center gap-2 px-1 text-xs animate-modal-in select-none">
                    <div className="flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--primary)] msg-typing-dot-1" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--primary)] msg-typing-dot-2" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--primary)] msg-typing-dot-3" />
                    </div>
                    <span className="italic text-[0.6875rem] font-bold text-[color:var(--primary)]">
                        {typingLabel}
                    </span>
                </div>
            )}

            <div className="flex items-end gap-2">
                <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.gif,.webp,.zip,.csv,.txt"
                    className="hidden"
                    onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (file.size > 20 * 1024 * 1024) {
                            setSendError('File exceeds 20MB size limit.');
                            if (fileInputRef.current) fileInputRef.current.value = '';
                            return;
                        }
                        const allowedExts = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'jpg', 'jpeg', 'png', 'gif', 'webp', 'zip', 'csv', 'txt'];
                        const ext = file.name.split('.').pop()?.toLowerCase() || '';
                        if (!allowedExts.includes(ext)) {
                            setSendError('Unsupported file format. Allowed: PDF, Word, Excel, PowerPoint, images, ZIP, CSV, TXT.');
                            if (fileInputRef.current) fileInputRef.current.value = '';
                            return;
                        }
                        setSendError(null);
                        onClearExternalError();
                        setSelectedFile(file);
                    }}
                    disabled={activeChat.is_archived}
                />

                <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={activeChat.is_archived}
                    className="msg-touch-target p-2.5 rounded-xl border border-[color:var(--border)] bg-[color:var(--soft-surface)] hover:bg-[color:var(--card)] text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors cursor-pointer disabled:opacity-50 shrink-0 msg-interactive"
                    aria-label="Attach file"
                    title="Attach file"
                >
                    <Paperclip className="w-4 h-4" />
                </button>

                <button
                    type="button"
                    onClick={() => {
                        setMessageText((prev) =>
                            prev ? `${prev}\nTeam meeting schedule:` : 'Team meeting schedule:'
                        );
                        textareaRef.current?.focus();
                    }}
                    disabled={activeChat.is_archived}
                    className="msg-touch-target p-2.5 rounded-xl border border-[color:var(--border)] bg-[color:var(--soft-surface)] hover:bg-[color:var(--card)] text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors cursor-pointer disabled:opacity-50 shrink-0 msg-interactive"
                    aria-label="Schedule meeting"
                    title="Schedule meeting"
                >
                    <Calendar className="w-4 h-4" />
                </button>

                <div className="flex-1 relative rounded-xl border border-[color:var(--border)] bg-[color:var(--soft-surface)]/50 focus-within:border-[color:var(--primary)] focus-within:bg-[color:var(--card)] transition-colors">
                    <textarea
                        ref={textareaRef}
                        rows={1}
                        value={messageText}
                        onChange={handleTextareaChange}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSendMessage();
                            }
                        }}
                        disabled={activeChat.is_archived}
                        placeholder={
                            activeChat.is_archived
                                ? 'This event is archived. Messages are read-only.'
                                : 'Write a message. Use @ to mention someone'
                        }
                        className="w-full px-3.5 py-2.5 text-sm bg-transparent text-[color:var(--text)] outline-none resize-none leading-relaxed placeholder:text-[color:var(--muted)] disabled:opacity-50 block"
                        style={{ minHeight: '40px', maxHeight: '180px', height: '40px', overflowY: 'hidden' }}
                        aria-label="Message input"
                    />
                </div>

                <EmojiPickerPopover
                    onSelectEmoji={handleInsertEmoji}
                    disabled={activeChat.is_archived}
                />

                <button
                    type="button"
                    onClick={() => handleSendMessage()}
                    disabled={
                        activeChat.is_archived ||
                        isSending ||
                        (!messageText.trim() && !selectedFile)
                    }
                    className="msg-touch-target p-2.5 rounded-xl bg-[color:var(--primary)] hover:opacity-90 active:scale-95 text-white font-extrabold shadow-sm transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0 msg-interactive"
                    aria-label="Send message"
                    title="Send message (Enter)"
                >
                    <Send className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
}

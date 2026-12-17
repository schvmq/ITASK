import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Modal } from '@/Components/Modal';
import { Button } from '@/Components/Button';
import { InputError } from '@/Components/InputError';
import { Bell, Search, X } from 'lucide-react';
import {
    getActivityStatusBadge,
    getTaskReminderRecipients,
    type CommitteeTaskItem,
} from '../types';

interface RemindTasksModalProps {
    isOpen: boolean;
    onClose: () => void;
    projectId: string;
    committeeId: string;
    currentUserId?: number;
    remindableTasks: CommitteeTaskItem[];
    bulkRemindProcessing: boolean;
    setBulkRemindProcessing: (loading: boolean) => void;
    onSuccessFeedback: (feedback: { type: 'success' | 'info' | 'error'; message: string }) => void;
}

/**
 * Modal allowing Committee Chairs / Co-Chairs to send targeted reminders either
 * across entire deliverables or specific To Do / In Progress tasks.
 */
export default function RemindTasksModal({
    isOpen,
    onClose,
    projectId,
    committeeId,
    currentUserId,
    remindableTasks,
    bulkRemindProcessing,
    setBulkRemindProcessing,
    onSuccessFeedback,
}: RemindTasksModalProps) {
    const [remindScopeMode, setRemindScopeMode] = useState<'deliverables' | 'tasks'>('deliverables');
    const [selectedRemindActivityIds, setSelectedRemindActivityIds] = useState<string[]>([]);
    const [selectedRemindTaskIds, setSelectedRemindTaskIds] = useState<string[]>([]);
    const [remindSearchQuery, setRemindSearchQuery] = useState('');
    const [remindModalError, setRemindModalError] = useState<string | null>(null);

    const remindableDeliverables = useMemo(() => {
        const grouped = new Map<
            string,
            { id: string; title: string; tasks: CommitteeTaskItem[]; recipientNames: string[] }
        >();

        remindableTasks.forEach((t) => {
            const actId = String(t.activity?.id ?? '');
            if (!actId) return;
            if (!grouped.has(actId)) {
                grouped.set(actId, {
                    id: actId,
                    title: t.activity?.title || 'Deliverable',
                    tasks: [],
                    recipientNames: [],
                });
            }
            const bucket = grouped.get(actId)!;
            bucket.tasks.push(t);
            getTaskReminderRecipients(t, currentUserId).forEach((u) => {
                if (!bucket.recipientNames.includes(u.name)) {
                    bucket.recipientNames.push(u.name);
                }
            });
        });

        return Array.from(grouped.values());
    }, [remindableTasks, currentUserId]);

    useEffect(() => {
        if (!isOpen) return;
        setRemindModalError(null);
        setRemindSearchQuery('');
        setRemindScopeMode('deliverables');
        setSelectedRemindActivityIds(remindableDeliverables.map((d) => d.id));
        setSelectedRemindTaskIds(remindableTasks.map((t) => String(t.id)));
    }, [isOpen]);

    const filteredModalRemindDeliverables = useMemo(() => {
        const q = remindSearchQuery.trim().toLowerCase();
        if (!q) return remindableDeliverables;
        return remindableDeliverables.filter(
            (d) =>
                d.title.toLowerCase().includes(q) ||
                d.recipientNames.some((n) => n.toLowerCase().includes(q)) ||
                d.tasks.some((t) => t.title.toLowerCase().includes(q))
        );
    }, [remindableDeliverables, remindSearchQuery]);

    const filteredModalRemindTasks = useMemo(() => {
        const q = remindSearchQuery.trim().toLowerCase();
        if (!q) return remindableTasks;
        return remindableTasks.filter((t) => {
            const names = getTaskReminderRecipients(t, currentUserId).map((u) => u.name).join(' ').toLowerCase();
            return (
                t.title.toLowerCase().includes(q) ||
                (t.activity?.title || '').toLowerCase().includes(q) ||
                names.includes(q)
            );
        });
    }, [remindableTasks, remindSearchQuery, currentUserId]);

    const effectiveSelectedRemindTasks = useMemo(() => {
        if (remindScopeMode === 'deliverables') {
            const actSet = new Set(selectedRemindActivityIds);
            return remindableTasks.filter((t) => actSet.has(String(t.activity?.id ?? '')));
        }
        const taskSet = new Set(selectedRemindTaskIds);
        return remindableTasks.filter((t) => taskSet.has(String(t.id)));
    }, [remindScopeMode, selectedRemindActivityIds, selectedRemindTaskIds, remindableTasks]);

    const selectedRemindRecipientCount = useMemo(() => {
        const userIds = new Set<number>();
        effectiveSelectedRemindTasks.forEach((t) => {
            getTaskReminderRecipients(t, currentUserId).forEach((u) => userIds.add(Number(u.id)));
        });
        return userIds.size;
    }, [effectiveSelectedRemindTasks, currentUserId]);

    const handleSendScopedReminders = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (bulkRemindProcessing) return;

        if (remindScopeMode === 'deliverables' && selectedRemindActivityIds.length === 0) {
            setRemindModalError('Select at least one deliverable to send reminders.');
            return;
        }
        if (remindScopeMode === 'tasks' && selectedRemindTaskIds.length === 0) {
            setRemindModalError('Select at least one task to send reminders.');
            return;
        }

        setBulkRemindProcessing(true);
        setRemindModalError(null);

        const payload =
            remindScopeMode === 'deliverables'
                ? { activity_ids: selectedRemindActivityIds.map(Number) }
                : { task_ids: selectedRemindTaskIds.map(Number) };

        try {
            const res = await axios.post(
                `/projects/${projectId}/committees/${committeeId}/remind-incomplete`,
                payload,
                { headers: { Accept: 'application/json' } }
            );
            const tasksReminded = Number(res.data?.tasks_reminded ?? effectiveSelectedRemindTasks.length);
            onClose();
            onSuccessFeedback({
                type: tasksReminded > 0 ? 'success' : 'info',
                message:
                    res.data?.message ||
                    (tasksReminded > 0
                        ? `Sent reminders for ${tasksReminded} To Do / In Progress task(s).`
                        : 'No assigned To Do or In Progress tasks needed reminders.'),
            });
        } catch (err: any) {
            setRemindModalError(err?.response?.data?.message || 'Unable to send committee reminders right now.');
        } finally {
            setBulkRemindProcessing(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => !bulkRemindProcessing && onClose()}
            title="Send Task Reminders"
            description="Choose whether to remind assignees across entire deliverables or select specific To Do / In Progress tasks."
            maxWidth="xl"
        >
            <form onSubmit={handleSendScopedReminders} className="space-y-4 pt-1">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div
                        role="tablist"
                        aria-label="Reminder target scope"
                        className="inline-flex items-center rounded-[10px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] p-0.5 shrink-0"
                    >
                        <button
                            type="button"
                            role="tab"
                            aria-selected={remindScopeMode === 'deliverables'}
                            onClick={() => {
                                setRemindScopeMode('deliverables');
                                setRemindModalError(null);
                            }}
                            className={`px-3 py-1.5 rounded-[8px] text-xs font-semibold transition-colors cursor-pointer ${
                                remindScopeMode === 'deliverables'
                                    ? 'bg-[color:var(--card)] text-[color:var(--text)] shadow-2xs border border-[color:var(--border)]'
                                    : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                            }`}
                        >
                            By Deliverable ({remindableDeliverables.length})
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={remindScopeMode === 'tasks'}
                            onClick={() => {
                                setRemindScopeMode('tasks');
                                setRemindModalError(null);
                            }}
                            className={`px-3 py-1.5 rounded-[8px] text-xs font-semibold transition-colors cursor-pointer ${
                                remindScopeMode === 'tasks'
                                    ? 'bg-[color:var(--card)] text-[color:var(--text)] shadow-2xs border border-[color:var(--border)]'
                                    : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                            }`}
                        >
                            Specific Tasks ({remindableTasks.length})
                        </button>
                    </div>

                    <div className="relative flex-1 min-w-[180px] sm:max-w-xs">
                        <Search className="w-3.5 h-3.5 text-[color:var(--muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={remindSearchQuery}
                            onChange={(e) => setRemindSearchQuery(e.target.value)}
                            placeholder={
                                remindScopeMode === 'deliverables'
                                    ? 'Search deliverables or assignees...'
                                    : 'Search tasks or assignees...'
                            }
                            className="w-full pl-8 pr-7 py-1.5 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-lg focus:outline-none focus:border-[color:var(--primary)]"
                        />
                        {remindSearchQuery && (
                            <button
                                type="button"
                                onClick={() => setRemindSearchQuery('')}
                                aria-label="Clear search"
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                </div>

                <div className="flex items-center justify-between text-xs text-[color:var(--muted)] px-0.5">
                    <span>
                        {remindScopeMode === 'deliverables'
                            ? `${selectedRemindActivityIds.length} of ${remindableDeliverables.length} deliverable(s) selected`
                            : `${selectedRemindTaskIds.length} of ${remindableTasks.length} task(s) selected`}
                    </span>
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={() => {
                                if (remindScopeMode === 'deliverables') {
                                    setSelectedRemindActivityIds(remindableDeliverables.map((d) => d.id));
                                } else {
                                    setSelectedRemindTaskIds(remindableTasks.map((t) => String(t.id)));
                                }
                                setRemindModalError(null);
                            }}
                            className="font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                        >
                            Select all
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                if (remindScopeMode === 'deliverables') {
                                    setSelectedRemindActivityIds([]);
                                } else {
                                    setSelectedRemindTaskIds([]);
                                }
                                setRemindModalError(null);
                            }}
                            className="font-semibold text-[color:var(--muted)] hover:text-[color:var(--text)] hover:underline cursor-pointer"
                        >
                            Clear
                        </button>
                    </div>
                </div>

                <div className="max-h-72 overflow-y-auto rounded-[10px] border border-[color:var(--border)] divide-y divide-[color:var(--border)] bg-[color:var(--card)]">
                    {remindScopeMode === 'deliverables' ? (
                        filteredModalRemindDeliverables.length === 0 ? (
                            <div className="p-6 text-center text-xs text-[color:var(--muted)]">
                                No matching deliverables with assigned To Do or In Progress tasks.
                            </div>
                        ) : (
                            filteredModalRemindDeliverables.map((deliv) => {
                                const checked = selectedRemindActivityIds.includes(deliv.id);
                                return (
                                    <label
                                        key={deliv.id}
                                        className={`flex items-start gap-3 px-3.5 py-2.5 cursor-pointer transition-colors ${
                                            checked ? 'bg-[color:var(--soft-surface)]/55' : 'hover:bg-[color:var(--soft-surface)]/30'
                                        }`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => {
                                                setSelectedRemindActivityIds((prev) =>
                                                    prev.includes(deliv.id)
                                                        ? prev.filter((id) => id !== deliv.id)
                                                        : [...prev, deliv.id]
                                                );
                                                setRemindModalError(null);
                                            }}
                                            className="mt-0.5 rounded border-[color:var(--border)] text-[color:var(--primary)] cursor-pointer"
                                        />
                                        <div className="min-w-0 flex-1 space-y-0.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-xs font-semibold text-[color:var(--text)] truncate">
                                                    {deliv.title}
                                                </span>
                                                <span className="text-[0.6875rem] font-semibold px-2 py-0.5 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--muted)] shrink-0 tabular-nums">
                                                    {deliv.tasks.length} {deliv.tasks.length === 1 ? 'task' : 'tasks'}
                                                </span>
                                            </div>
                                            <p className="text-[0.6875rem] text-[color:var(--muted)] truncate">
                                                Assignees: {deliv.recipientNames.join(', ')}
                                            </p>
                                        </div>
                                    </label>
                                );
                            })
                        )
                    ) : filteredModalRemindTasks.length === 0 ? (
                        <div className="p-6 text-center text-xs text-[color:var(--muted)]">
                            No matching To Do or In Progress tasks found.
                        </div>
                    ) : (
                        filteredModalRemindTasks.map((t) => {
                            const tid = String(t.id);
                            const checked = selectedRemindTaskIds.includes(tid);
                            const recipients = getTaskReminderRecipients(t, currentUserId);
                            return (
                                <label
                                    key={tid}
                                    className={`flex items-start gap-3 px-3.5 py-2.5 cursor-pointer transition-colors ${
                                        checked ? 'bg-[color:var(--soft-surface)]/55' : 'hover:bg-[color:var(--soft-surface)]/30'
                                    }`}
                                >
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => {
                                            setSelectedRemindTaskIds((prev) =>
                                                prev.includes(tid)
                                                    ? prev.filter((id) => id !== tid)
                                                    : [...prev, tid]
                                            );
                                            setRemindModalError(null);
                                        }}
                                        className="mt-0.5 rounded border-[color:var(--border)] text-[color:var(--primary)] cursor-pointer"
                                    />
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-xs font-semibold text-[color:var(--text)]">{t.title}</span>
                                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[0.625rem] font-semibold border ${getActivityStatusBadge(t.status)}`}>
                                                {t.status}
                                            </span>
                                        </div>
                                        <p className="text-[0.6875rem] text-[color:var(--muted)] truncate">
                                            Deliverable: {t.activity?.title || 'Unknown'} · {recipients.map((u) => u.name).join(', ')}
                                            {t.due_date ? ` · Due ${t.due_date}` : ''}
                                        </p>
                                    </div>
                                </label>
                            );
                        })
                    )}
                </div>

                {remindModalError && <InputError message={remindModalError} />}

                <div className="pt-2 border-t border-[color:var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <span className="text-xs text-[color:var(--muted)]">
                        Will notify <strong className="text-[color:var(--text)]">{selectedRemindRecipientCount}</strong>{' '}
                        {selectedRemindRecipientCount === 1 ? 'assignee' : 'assignees'} across{' '}
                        <strong className="text-[color:var(--text)]">{effectiveSelectedRemindTasks.length}</strong>{' '}
                        {effectiveSelectedRemindTasks.length === 1 ? 'task' : 'tasks'}.
                    </span>
                    <div className="flex items-center justify-end gap-2">
                        <Button type="button" variant="outline" onClick={onClose} disabled={bulkRemindProcessing} className="cursor-pointer">
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            isLoading={bulkRemindProcessing}
                            disabled={bulkRemindProcessing || effectiveSelectedRemindTasks.length === 0}
                            className="cursor-pointer"
                        >
                            <Bell className="w-3.5 h-3.5 mr-1.5" />
                            <span>
                                {bulkRemindProcessing ? 'Sending...' : `Send Reminders (${effectiveSelectedRemindTasks.length})`}
                            </span>
                        </Button>
                    </div>
                </div>
            </form>
        </Modal>
    );
}

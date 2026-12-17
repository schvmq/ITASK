import React, { useState } from 'react';
import { Link, router } from '@inertiajs/react';
import { InputError } from '@/Components/InputError';
import { InlineAssigneePopover } from '@/Components/Tasks/InlineAssigneePopover';
import { SkillRequirementPicker, type SkillCategoryOption } from '@/Components/Skills/SkillRequirementPicker';
import { Calendar, FileText, Flag, UserPlus, X } from 'lucide-react';
import type { CommitteeData } from './types';

interface InlineCreateTaskCardProps {
    projectId: string;
    committee: CommitteeData;
    eligibleAssignees: Array<{ id: number; name: string; email: string; is_co_chair?: boolean }>;
    skillCatalog: SkillCategoryOption[];
    duplicateConflict: any;
    onClose: () => void;
}

/**
 * ClickUp-style inline task creation card with multi-assignee selection,
 * priority picker, competencies disclosure, and review requirement toggle.
 */
export default function InlineCreateTaskCard({
    projectId,
    committee,
    eligibleAssignees,
    skillCatalog,
    duplicateConflict,
    onClose,
}: InlineCreateTaskCardProps) {
    const [showInlineTaskExtras, setShowInlineTaskExtras] = useState(false);
    const [createTaskActivityId] = useState<string>(() => committee.activities?.[0]?.id ?? '');
    const [createTaskTitle, setCreateTaskTitle] = useState('');
    const [createTaskDescription, setCreateTaskDescription] = useState('');
    const [createTaskDueDate, setCreateTaskDueDate] = useState('');
    const [createTaskPriority, setCreateTaskPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
    const [createTaskAssigneeIds, setCreateTaskAssigneeIds] = useState<number[]>([]);
    const [createTaskRequiresReview, setCreateTaskRequiresReview] = useState(false);
    const [createTaskSkillIds, setCreateTaskSkillIds] = useState<number[]>([]);
    const [createTaskProcessing, setCreateTaskProcessing] = useState(false);
    const [createTaskErrors, setCreateTaskErrors] = useState<Record<string, string>>({});

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!createTaskActivityId || !createTaskTitle.trim() || createTaskProcessing) return;
        setCreateTaskProcessing(true);
        setCreateTaskErrors({});

        router.post(
            `/projects/${projectId}/committees/${committee.id}/activities/${createTaskActivityId}/tasks`,
            {
                title: createTaskTitle.trim(),
                description: createTaskDescription || null,
                due_date: createTaskDueDate || null,
                priority: createTaskPriority,
                assigned_to: createTaskAssigneeIds[0] ?? null,
                assignee_ids: createTaskAssigneeIds,
                requires_review: createTaskRequiresReview,
                required_skill_ids: createTaskSkillIds,
            },
            {
                preserveScroll: true,
                onSuccess: () => onClose(),
                onError: (errs) => setCreateTaskErrors(errs as Record<string, string>),
                onFinish: () => setCreateTaskProcessing(false),
            }
        );
    };

    return (
        <form
            onSubmit={handleSubmit}
            className="rounded-[12px] border-2 border-slate-800 dark:border-slate-400 bg-[color:var(--card)] p-4 shadow-sm space-y-3"
        >
            {duplicateConflict && duplicateConflict.type === 'task' && (
                <div className="p-2.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800/50 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                    <span>{duplicateConflict.message}</span>
                    {duplicateConflict.url && (
                        <Link href={duplicateConflict.url} className="font-bold underline shrink-0">
                            View deliverable
                        </Link>
                    )}
                </div>
            )}

            <div className="flex items-center gap-2">
                <input
                    type="text"
                    value={createTaskTitle}
                    onChange={(e) => setCreateTaskTitle(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Escape' && !createTaskProcessing) onClose();
                    }}
                    placeholder="Task Name..."
                    autoFocus
                    required
                    className="itask-borderless-input flex-1 min-w-0 bg-transparent text-sm font-semibold text-[color:var(--text)] placeholder:text-[color:var(--muted)]"
                />
                <button
                    type="submit"
                    disabled={createTaskProcessing || !createTaskTitle.trim()}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                        createTaskTitle.trim() && !createTaskProcessing
                            ? 'bg-[color:var(--primary)] text-white hover:opacity-90 shadow-2xs'
                            : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)] cursor-not-allowed'
                    }`}
                >
                    <span>{createTaskProcessing ? 'Saving...' : 'Save ↵'}</span>
                </button>
                <button
                    type="button"
                    onClick={() => !createTaskProcessing && onClose()}
                    aria-label="Cancel adding task"
                    className="p-1.5 rounded-lg text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer shrink-0"
                >
                    <X className="w-4 h-4" />
                </button>
            </div>
            <InputError message={createTaskErrors.title} />

            <div className="space-y-2 pt-1 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-[color:var(--muted)]">
                    <UserPlus className="w-3.5 h-3.5 shrink-0" />
                    <InlineAssigneePopover
                        members={eligibleAssignees}
                        selectedIds={createTaskAssigneeIds}
                        onChange={setCreateTaskAssigneeIds}
                        triggerVariant="compact"
                        align="start"
                        placeholder="Add assignees"
                        skillContext={{
                            projectId,
                            committeeId: committee.id,
                            activityId: createTaskActivityId,
                            taskTitle: createTaskTitle,
                            taskDescription: createTaskDescription,
                            requiredSkillIds: createTaskSkillIds,
                        }}
                        ariaLabel="Select task assignees"
                    />
                </div>
                <InputError message={createTaskErrors.assigned_to || createTaskErrors.assignee_ids} />

                <div className="flex items-center gap-2 text-[color:var(--muted)]">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <input
                        type="date"
                        aria-label="Due Date"
                        value={createTaskDueDate}
                        onChange={(e) => setCreateTaskDueDate(e.target.value)}
                        className="itask-borderless-input bg-transparent text-xs text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] rounded px-1.5 py-1 cursor-pointer"
                    />
                </div>
                <InputError message={createTaskErrors.due_date} />

                <div className="flex items-center gap-2">
                    <Flag
                        className={`w-3.5 h-3.5 shrink-0 ${
                            createTaskPriority === 'High'
                                ? 'text-rose-600 dark:text-rose-400'
                                : createTaskPriority === 'Low'
                                    ? 'text-sky-600 dark:text-sky-400'
                                    : 'text-amber-600 dark:text-amber-400'
                        }`}
                    />
                    <select
                        aria-label="Priority"
                        value={createTaskPriority}
                        onChange={(e) => setCreateTaskPriority(e.target.value as 'Low' | 'Medium' | 'High')}
                        className={`itask-borderless-input rounded-md px-2 py-0.5 text-xs font-semibold cursor-pointer border ${
                            createTaskPriority === 'High'
                                ? 'bg-rose-50 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/50'
                                : createTaskPriority === 'Low'
                                    ? 'bg-sky-50 dark:bg-sky-950/35 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/50'
                                    : 'bg-amber-50 dark:bg-amber-950/35 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/50'
                        }`}
                    >
                        <option value="Low" className="bg-[color:var(--card)] text-sky-700 dark:text-sky-300">Low priority</option>
                        <option value="Medium" className="bg-[color:var(--card)] text-amber-700 dark:text-amber-300">Medium priority</option>
                        <option value="High" className="bg-[color:var(--card)] text-rose-700 dark:text-rose-300">High priority</option>
                    </select>
                </div>

                <div className="flex items-start gap-2 text-[color:var(--muted)] pt-0.5">
                    <FileText className="w-3.5 h-3.5 shrink-0 mt-1" />
                    <textarea
                        id="comm-task-desc"
                        rows={1}
                        value={createTaskDescription}
                        onChange={(e) => {
                            setCreateTaskDescription(e.target.value);
                            e.currentTarget.style.height = 'auto';
                            e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                        }}
                        className="itask-borderless-input w-full bg-transparent text-xs text-[color:var(--text)] placeholder:text-[color:var(--muted)] resize-none overflow-hidden leading-relaxed py-0.5"
                        placeholder="Add description..."
                    />
                </div>
            </div>

            <div className="pt-2 border-t border-[color:var(--border)]">
                <button
                    type="button"
                    onClick={() => setShowInlineTaskExtras((prev) => !prev)}
                    className="text-[0.6875rem] font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                >
                    {showInlineTaskExtras ? '− Hide more options' : '+ Competencies & review setting'}
                </button>

                {showInlineTaskExtras && (
                    <div className="mt-3 space-y-3">
                        <SkillRequirementPicker
                            skillCatalog={skillCatalog}
                            selectedIds={createTaskSkillIds}
                            onChange={setCreateTaskSkillIds}
                            disabled={createTaskProcessing}
                            label="Relevant Task Competencies"
                        />

                        <label className="flex items-center gap-2 text-xs text-[color:var(--text)] cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={createTaskRequiresReview}
                                onChange={(e) => setCreateTaskRequiresReview(e.target.checked)}
                                className="rounded border-[color:var(--border)] text-[color:var(--primary)]"
                            />
                            <span>Require MOV upload and Committee Chair review before completion</span>
                        </label>
                    </div>
                )}
            </div>
        </form>
    );
}

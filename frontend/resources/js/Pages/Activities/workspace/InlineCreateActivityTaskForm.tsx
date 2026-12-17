import React from 'react';
import { InputError } from '@/Components/InputError';
import { InlineAssigneePopover } from '@/Components/Tasks/InlineAssigneePopover';
import { SkillRequirementPicker, type SkillCategoryOption } from '@/Components/Skills/SkillRequirementPicker';
import { Calendar, FileText, Flag, UserPlus, X } from 'lucide-react';
import type { EligibleAssignee, TaskStatus } from './types';

export interface CreateTaskFormData {
    title: string;
    description: string;
    due_date: string;
    status: TaskStatus;
    priority: 'Low' | 'Medium' | 'High';
    requires_review: boolean;
    assigned_to: string;
    assignee_ids: number[];
    required_skill_ids: number[];
}

interface InlineCreateActivityTaskFormProps {
    projectId: string;
    committeeId: string;
    activityId: string;
    eligibleAssignees: EligibleAssignee[];
    skillCatalog: SkillCategoryOption[];
    taskData: CreateTaskFormData;
    setTaskData: React.Dispatch<React.SetStateAction<CreateTaskFormData>> & ((key: any, value: any) => void);
    taskErrors: Partial<Record<string, string>>;
    taskProcessing: boolean;
    showInlineTaskExtras: boolean;
    setShowInlineTaskExtras: React.Dispatch<React.SetStateAction<boolean>>;
    onSubmit: (e: React.FormEvent) => void;
    onCancel: () => void;
}

export default function InlineCreateActivityTaskForm({
    projectId,
    committeeId,
    activityId,
    eligibleAssignees,
    skillCatalog,
    taskData,
    setTaskData,
    taskErrors,
    taskProcessing,
    showInlineTaskExtras,
    setShowInlineTaskExtras,
    onSubmit,
    onCancel,
}: InlineCreateActivityTaskFormProps) {
    return (
        <form
            onSubmit={onSubmit}
            className="rounded-[12px] border-2 border-slate-800 dark:border-slate-400 bg-[color:var(--card)] p-4 shadow-sm space-y-3"
        >
            <div className="flex items-center gap-2">
                <input
                    type="text"
                    value={taskData.title}
                    onChange={(e) => setTaskData('title', e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Escape' && !taskProcessing) {
                            onCancel();
                        }
                    }}
                    placeholder="Task Name..."
                    autoFocus
                    required
                    className="itask-borderless-input flex-1 min-w-0 bg-transparent text-sm font-semibold text-[color:var(--text)] placeholder:text-[color:var(--muted)]"
                />
                <button
                    type="submit"
                    disabled={taskProcessing || !taskData.title.trim()}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                        taskData.title.trim() && !taskProcessing
                            ? 'bg-[color:var(--primary)] text-white hover:opacity-90'
                            : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)] cursor-not-allowed'
                    }`}
                >
                    <span>{taskProcessing ? 'Saving...' : 'Save ↵'}</span>
                </button>
                <button
                    type="button"
                    disabled={taskProcessing}
                    onClick={onCancel}
                    aria-label="Cancel adding task"
                    className="p-1.5 rounded-lg text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] cursor-pointer shrink-0"
                >
                    <X className="w-4 h-4" />
                </button>
            </div>
            <InputError message={taskErrors.title} />

            <div className="space-y-2 pt-1 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-[color:var(--muted)]">
                    <UserPlus className="w-3.5 h-3.5 shrink-0" />
                    <InlineAssigneePopover
                        members={eligibleAssignees.map((a) => ({
                            id: a.id,
                            name: a.name,
                            email: a.email,
                            is_co_chair: a.role.toLowerCase().includes('co-chair'),
                        }))}
                        selectedIds={taskData.assignee_ids}
                        onChange={(nextIds) =>
                            setTaskData((prev) => ({
                                ...prev,
                                assignee_ids: nextIds,
                                assigned_to: nextIds[0] ? String(nextIds[0]) : '',
                            }))
                        }
                        triggerVariant="compact"
                        align="start"
                        placeholder="Add assignees"
                        skillContext={{
                            projectId,
                            committeeId,
                            activityId,
                            taskTitle: taskData.title,
                            taskDescription: taskData.description,
                            requiredSkillIds: taskData.required_skill_ids,
                        }}
                        ariaLabel="Select task assignees"
                    />
                </div>
                <InputError message={taskErrors.assigned_to} />

                <div className="flex items-center gap-2 text-[color:var(--muted)]">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <input
                        type="date"
                        aria-label="Target due date"
                        value={taskData.due_date}
                        onChange={(e) => setTaskData('due_date', e.target.value)}
                        className="itask-borderless-input bg-transparent text-xs text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] rounded px-1.5 py-1 cursor-pointer"
                    />
                </div>
                <InputError message={taskErrors.due_date} />

                <div className="flex items-center gap-2">
                    <Flag
                        className={`w-3.5 h-3.5 shrink-0 ${
                            taskData.priority === 'High'
                                ? 'text-rose-600 dark:text-rose-400'
                                : taskData.priority === 'Low'
                                    ? 'text-sky-600 dark:text-sky-400'
                                    : 'text-amber-600 dark:text-amber-400'
                        }`}
                    />
                    <select
                        aria-label="Priority"
                        value={taskData.priority}
                        onChange={(e) => setTaskData('priority', e.target.value as 'Low' | 'Medium' | 'High')}
                        className={`itask-borderless-input rounded-md px-2 py-0.5 text-xs font-semibold cursor-pointer border ${
                            taskData.priority === 'High'
                                ? 'bg-rose-50 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/50'
                                : taskData.priority === 'Low'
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
                        rows={1}
                        value={taskData.description}
                        onChange={(e) => {
                            setTaskData('description', e.target.value);
                            e.currentTarget.style.height = 'auto';
                            e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                        }}
                        placeholder="Add description..."
                        className="itask-borderless-input w-full bg-transparent text-xs text-[color:var(--text)] placeholder:text-[color:var(--muted)] resize-none overflow-hidden leading-relaxed py-0.5"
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
                            selectedIds={taskData.required_skill_ids}
                            onChange={(ids) => setTaskData('required_skill_ids', ids)}
                            disabled={taskProcessing}
                            label="Relevant Task Competencies"
                        />

                        <label className="flex items-center gap-2 text-xs text-[color:var(--text)] cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={taskData.requires_review}
                                onChange={(e) => setTaskData('requires_review', e.target.checked)}
                                className="rounded border-[color:var(--border)] text-[color:var(--primary)] cursor-pointer"
                            />
                            <span>Require MOV upload and Committee Chair review before completion</span>
                        </label>
                    </div>
                )}
            </div>
        </form>
    );
}

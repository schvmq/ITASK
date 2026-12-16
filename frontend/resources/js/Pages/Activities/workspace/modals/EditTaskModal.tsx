import React from 'react';
import { Button } from '@/Components/Button';
import { FormField } from '@/Components/FormField';
import { InputError } from '@/Components/InputError';
import { Label } from '@/Components/Label';
import { Modal } from '@/Components/Modal';
import { InlineAssigneePopover } from '@/Components/Tasks/InlineAssigneePopover';
import { SkillRequirementPicker, type SkillCategoryOption } from '@/Components/Skills/SkillRequirementPicker';
import type { EligibleAssignee, TaskItem, TaskStatus } from '../types';

export interface EditTaskFormData {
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

interface EditTaskModalProps {
    projectId: string;
    committeeId: string;
    activityId: string;
    editingTask: TaskItem | null;
    onClose: () => void;
    eligibleAssignees: EligibleAssignee[];
    skillCatalog: SkillCategoryOption[];
    editTaskData: EditTaskFormData;
    setEditTaskData: any;
    editTaskProcessing: boolean;
    editTaskErrors: Record<string, any>;
    onSubmit: (e: React.FormEvent) => void;
}

export default function EditTaskModal({
    projectId,
    committeeId,
    activityId,
    editingTask,
    onClose,
    eligibleAssignees,
    skillCatalog,
    editTaskData,
    setEditTaskData,
    editTaskProcessing,
    editTaskErrors,
    onSubmit,
}: EditTaskModalProps) {
    return (
        <Modal
            isOpen={editingTask !== null}
            onClose={() => !editTaskProcessing && onClose()}
            title="Edit Task"
            description="Update task details."
            maxWidth="md"
        >
            <form onSubmit={onSubmit} className="space-y-4 pt-1">
                <FormField
                    label="Task Title"
                    id="edit-task-title"
                    name="title"
                    value={editTaskData.title}
                    onChange={(e) => setEditTaskData('title', e.target.value)}
                    error={editTaskErrors.title}
                    required
                />

                <div className="space-y-1">
                    <Label htmlFor="edit-task-description">Description (Optional)</Label>
                    <textarea
                        id="edit-task-description"
                        name="description"
                        rows={3}
                        value={editTaskData.description}
                        onChange={(e) => setEditTaskData('description', e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)]"
                    />
                    <InputError message={editTaskErrors.description} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField
                        label="Target Due Date"
                        id="edit-task-due-date"
                        type="date"
                        value={editTaskData.due_date}
                        onChange={(e) => setEditTaskData('due_date', e.target.value)}
                        error={editTaskErrors.due_date}
                    />

                    <div className="space-y-1">
                        <Label htmlFor="edit-task-status">Status</Label>
                        <select
                            id="edit-task-status"
                            name="status"
                            value={editTaskData.status}
                            onChange={(e) => setEditTaskData('status', e.target.value as TaskStatus)}
                            className="w-full px-3 py-2 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)] cursor-pointer"
                        >
                            <option value="To Do">To Do</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Under Review">Under Review</option>
                            <option
                                value="Completed"
                                disabled={Boolean(editingTask?.checklist_items?.some((c) => !c.is_completed))}
                            >
                                Completed
                            </option>
                            <option value="Returned">Returned</option>
                        </select>
                        <InputError message={editTaskErrors.status} />
                    </div>
                </div>

                <SkillRequirementPicker
                    skillCatalog={skillCatalog}
                    selectedIds={editTaskData.required_skill_ids}
                    onChange={(ids) => setEditTaskData('required_skill_ids', ids)}
                    disabled={editTaskProcessing}
                    label="Relevant Task Competencies (Optional)"
                />

                <div className="space-y-1.5">
                    <Label>Assignees *</Label>
                    <InlineAssigneePopover
                        members={eligibleAssignees.map((assignee) => ({
                            id: assignee.id,
                            name: assignee.name,
                            email: assignee.email,
                            is_co_chair: assignee.role.toLowerCase().includes('co-chair'),
                        }))}
                        selectedIds={editTaskData.assignee_ids}
                        onChange={(nextIds) =>
                            setEditTaskData((prev: EditTaskFormData) => ({
                                ...prev,
                                assignee_ids: nextIds,
                                assigned_to: nextIds[0] ? String(nextIds[0]) : '',
                            }))
                        }
                        triggerVariant="field"
                        align="start"
                        placeholder="Select task assignees..."
                        skillContext={{
                            projectId,
                            committeeId,
                            activityId,
                            taskId: editingTask?.id,
                            taskTitle: editTaskData.title,
                            taskDescription: editTaskData.description,
                            requiredSkillIds: editTaskData.required_skill_ids,
                        }}
                        ariaLabel="Select task assignees"
                    />
                    <InputError message={editTaskErrors.assigned_to || editTaskErrors.assignee_ids} />
                </div>

                {editingTask?.can.delete && (
                    <div className="flex items-start gap-2.5 p-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)]/40">
                        <input
                            id="edit-task-requires-review"
                            name="requires_review"
                            type="checkbox"
                            checked={editTaskData.requires_review}
                            onChange={(e) => setEditTaskData('requires_review', e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-[color:var(--border)] text-[color:var(--primary)] cursor-pointer"
                        />
                        <div className="space-y-0.5">
                            <Label htmlFor="edit-task-requires-review" className="cursor-pointer font-medium text-[color:var(--text)]">
                                Requires Committee Chair Review
                            </Label>
                            <p className="text-[0.6875rem] text-[color:var(--muted)] leading-normal">
                                When enabled, this task must be submitted to the Committee Chair for review before completion.
                            </p>
                        </div>
                    </div>
                )}

                <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                    <Button type="button" variant="outline" onClick={onClose} disabled={editTaskProcessing}>
                        Cancel
                    </Button>
                    <Button type="submit" variant="primary" isLoading={editTaskProcessing} disabled={editTaskProcessing}>
                        Save Changes
                    </Button>
                </div>
            </form>
        </Modal>
    );
}

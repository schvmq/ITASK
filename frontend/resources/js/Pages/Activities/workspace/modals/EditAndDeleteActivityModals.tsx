import React from 'react';
import { Button } from '@/Components/Button';
import { FormField } from '@/Components/FormField';
import { InputError } from '@/Components/InputError';
import { Label } from '@/Components/Label';
import { Modal } from '@/Components/Modal';
import { AlertTriangle } from 'lucide-react';
import type { ActivityData } from '../types';

export interface EditActivityFormData {
    title: string;
    description: string;
    start_date: string;
    due_date: string;
    status: ActivityData['status'];
    required_skill_ids: number[];
}

interface EditAndDeleteActivityModalsProps {
    activity: ActivityData;
    allTasksCompleted: boolean;
    deliverableCompletionBlockReason: string | null;
    isEditActivityModalOpen: boolean;
    onCloseEditModal: () => void;
    editActivityData: EditActivityFormData;
    setEditActivityData: (key: keyof EditActivityFormData, val: any) => void;
    editActivityProcessing: boolean;
    editActivityErrors: Record<string, any>;
    onEditActivitySubmit: (e: React.FormEvent) => void;
    isDeleteActivityModalOpen: boolean;
    onCloseDeleteModal: () => void;
    actionProcessing: boolean;
    onDeleteActivityConfirm: () => void;
}

export default function EditAndDeleteActivityModals({
    activity,
    allTasksCompleted,
    deliverableCompletionBlockReason,
    isEditActivityModalOpen,
    onCloseEditModal,
    editActivityData,
    setEditActivityData,
    editActivityProcessing,
    editActivityErrors,
    onEditActivitySubmit,
    isDeleteActivityModalOpen,
    onCloseDeleteModal,
    actionProcessing,
    onDeleteActivityConfirm,
}: EditAndDeleteActivityModalsProps) {
    return (
        <>
            <Modal
                isOpen={isEditActivityModalOpen}
                onClose={() => !editActivityProcessing && onCloseEditModal()}
                title="Edit Deliverable"
                description={`Update details for "${activity.title}".`}
                maxWidth="md"
            >
                <form onSubmit={onEditActivitySubmit} className="space-y-4 pt-1">
                    <FormField
                        label="Deliverable Title"
                        id="edit-activity-title"
                        name="title"
                        value={editActivityData.title}
                        onChange={(e) => setEditActivityData('title', e.target.value)}
                        error={editActivityErrors.title}
                        required
                    />

                    <div className="space-y-1">
                        <Label htmlFor="edit-activity-description">Description (Optional)</Label>
                        <textarea
                            id="edit-activity-description"
                            name="description"
                            rows={3}
                            value={editActivityData.description}
                            onChange={(e) => setEditActivityData('description', e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)]"
                        />
                        <InputError message={editActivityErrors.description} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <FormField
                            label="Start Date (Optional)"
                            id="edit-activity-start-date"
                            type="date"
                            value={editActivityData.start_date}
                            onChange={(e) => setEditActivityData('start_date', e.target.value)}
                            error={editActivityErrors.start_date}
                        />
                        <FormField
                            label="Target Due Date (Optional)"
                            id="edit-activity-due-date"
                            type="date"
                            value={editActivityData.due_date}
                            onChange={(e) => setEditActivityData('due_date', e.target.value)}
                            error={editActivityErrors.due_date}
                        />
                    </div>

                    <div className="space-y-1">
                        <Label htmlFor="edit-activity-status">Status</Label>
                        <select
                            id="edit-activity-status"
                            name="status"
                            value={editActivityData.status}
                            onChange={(e) => setEditActivityData('status', e.target.value as ActivityData['status'])}
                            className="w-full px-3 py-2 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)] cursor-pointer"
                        >
                            <option value="To Do">To Do</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Under Review" disabled={!allTasksCompleted}>
                                Under Review
                            </option>
                            <option value="Completed" disabled={!allTasksCompleted}>
                                Completed
                            </option>
                            <option value="Returned">Returned</option>
                        </select>
                        {deliverableCompletionBlockReason && (
                            <p className="text-[0.6875rem] text-amber-700 dark:text-amber-400">
                                {deliverableCompletionBlockReason}
                            </p>
                        )}
                        <InputError message={editActivityErrors.status} />
                    </div>

                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                        <Button type="button" variant="outline" onClick={onCloseEditModal} disabled={editActivityProcessing}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            isLoading={editActivityProcessing}
                            disabled={editActivityProcessing}
                        >
                            Save Changes
                        </Button>
                    </div>
                </form>
            </Modal>

            <Modal
                isOpen={isDeleteActivityModalOpen}
                onClose={() => !actionProcessing && onCloseDeleteModal()}
                title="Delete Deliverable"
                description={`Are you sure you want to remove "${activity.title}"?`}
                maxWidth="md"
            >
                <div className="space-y-4 pt-1">
                    <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 text-xs text-rose-800 dark:text-rose-300 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                        <p>
                            Deleting this deliverable will permanently remove all associated tasks ({activity.tasks.length}). This action cannot be undone.
                        </p>
                    </div>
                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                        <Button type="button" variant="outline" onClick={onCloseDeleteModal} disabled={actionProcessing}>
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="danger"
                            onClick={onDeleteActivityConfirm}
                            isLoading={actionProcessing}
                            disabled={actionProcessing}
                        >
                            Confirm Delete
                        </Button>
                    </div>
                </div>
            </Modal>
        </>
    );
}

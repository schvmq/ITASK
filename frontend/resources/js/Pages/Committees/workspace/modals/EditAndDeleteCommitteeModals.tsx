import React, { useMemo, useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import { Modal } from '@/Components/Modal';
import { FormField } from '@/Components/FormField';
import { Label } from '@/Components/Label';
import { Button } from '@/Components/Button';
import { InputError } from '@/Components/InputError';
import type { CommitteeData, StaffItem } from '../types';

interface EditCommitteeModalProps {
    isOpen: boolean;
    onClose: () => void;
    projectId: string;
    committee: CommitteeData;
    availableStaff: StaffItem[];
}

/**
 * Modal for editing committee name, charter scope, and Committee Chair.
 */
export function EditCommitteeModal({
    isOpen,
    onClose,
    projectId,
    committee,
    availableStaff,
}: EditCommitteeModalProps) {
    const {
        data: editData,
        setData: setEditData,
        patch: submitEditCommittee,
        processing: editProcessing,
        errors: editErrors,
        clearErrors: clearEditErrors,
    } = useForm({
        name: committee.name,
        description: committee.description ?? '',
        user_id: committee.head?.id ? String(committee.head.id) : '',
    });

    const staffOptions = useMemo(() => {
        const list = [...availableStaff];
        if (committee?.head && !list.some((s) => s.id === committee.head?.id)) {
            list.unshift(committee.head);
        }
        return list;
    }, [availableStaff, committee?.head]);

    const handleClose = () => {
        if (editProcessing) return;
        onClose();
        clearEditErrors();
    };

    const handleEditCommitteeSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editProcessing) return;
        submitEditCommittee(`/projects/${projectId}/committees/${committee.id}`, {
            onSuccess: () => {
                onClose();
                clearEditErrors();
            },
        });
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={handleClose}
            title="Edit Committee"
            description="Update committee name, charter description, or designated Committee Chair."
            maxWidth="md"
        >
            <form onSubmit={handleEditCommitteeSubmit} className="space-y-4 pt-1">
                <FormField
                    label="Committee Name"
                    id="edit-committee-name"
                    value={editData.name}
                    onChange={(e) => setEditData('name', e.target.value)}
                    error={editErrors.name}
                    required
                    maxLength={255}
                />

                <div className="space-y-1">
                    <Label htmlFor="edit-committee-description">Description</Label>
                    <textarea
                        id="edit-committee-description"
                        rows={3}
                        value={editData.description}
                        onChange={(e) => setEditData('description', e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-[#14181F] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--color-brand-action-orange)] transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-500"
                        placeholder="Functional scope of this committee..."
                    />
                    <InputError message={editErrors.description} />
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="edit-committee-staff">Committee Chair (Optional)</Label>
                    {staffOptions.length > 0 ? (
                        <select
                            id="edit-committee-staff"
                            value={editData.user_id}
                            onChange={(e) => setEditData('user_id', e.target.value)}
                            className="w-full px-3 py-2 text-xs bg-white dark:bg-[#14181F] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--color-brand-action-orange)] transition-colors cursor-pointer"
                        >
                            <option value="">-- Unassigned (No Committee Chair) --</option>
                            {staffOptions.map((staff) => (
                                <option key={staff.id} value={staff.id}>
                                    {staff.name} ({staff.email})
                                </option>
                            ))}
                        </select>
                    ) : (
                        <div className="p-3 rounded-lg bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-xs text-slate-500 dark:text-slate-400">
                            <p>No eligible Committee Chair assigned to this event yet.</p>
                        </div>
                    )}
                    <InputError message={editErrors.user_id} />
                </div>

                <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                    <Button type="button" variant="outline" onClick={handleClose} disabled={editProcessing}>
                        Cancel
                    </Button>
                    <Button type="submit" variant="primary" isLoading={editProcessing} disabled={editProcessing}>
                        Save Changes
                    </Button>
                </div>
            </form>
        </Modal>
    );
}

interface DeleteCommitteeModalProps {
    isOpen: boolean;
    onClose: () => void;
    projectId: string;
    projectTitle: string;
    committee: CommitteeData;
}

/**
 * Confirmation modal for removing a committee from an event.
 */
export function DeleteCommitteeModal({
    isOpen,
    onClose,
    projectId,
    projectTitle,
    committee,
}: DeleteCommitteeModalProps) {
    const [deleteProcessing, setDeleteProcessing] = useState(false);

    const handleDeleteCommittee = () => {
        if (deleteProcessing) return;
        setDeleteProcessing(true);
        router.delete(`/projects/${projectId}/committees/${committee.id}`, {
            onFinish: () => setDeleteProcessing(false),
            onSuccess: onClose,
        });
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => !deleteProcessing && onClose()}
            title="Remove Committee"
            description={`Are you sure you want to remove ${committee.name}?`}
            maxWidth="md"
        >
            <div className="space-y-4 pt-1">
                <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 text-xs text-rose-800 dark:text-rose-300 space-y-1">
                    <p className="font-bold text-rose-900 dark:text-rose-200">
                        This will remove the committee from {projectTitle}.
                    </p>
                    <p className="leading-relaxed">
                        Assigned Chairperson and Members will remain part of the event personnel, but will be unlinked from this committee.
                    </p>
                </div>

                <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                    <Button type="button" variant="outline" onClick={onClose} disabled={deleteProcessing}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant="danger"
                        onClick={handleDeleteCommittee}
                        isLoading={deleteProcessing}
                        disabled={deleteProcessing}
                    >
                        Remove Committee
                    </Button>
                </div>
            </div>
        </Modal>
    );
}

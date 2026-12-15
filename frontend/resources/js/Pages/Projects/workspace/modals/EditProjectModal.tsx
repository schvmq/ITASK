import React, { useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import { Modal } from '@/Components/Modal';
import { FormField } from '@/Components/FormField';
import { Label } from '@/Components/Label';
import { InputError } from '@/Components/InputError';
import { Button } from '@/Components/Button';
import type { ProjectData } from '../types';

interface EditProjectModalProps {
    isOpen: boolean;
    onClose: () => void;
    project: ProjectData;
}

/**
 * Modal for editing event title and description.
 */
export function EditProjectModal({ isOpen, onClose, project }: EditProjectModalProps) {
    const {
        data: editData,
        setData: setEditData,
        put: submitEdit,
        processing: editProcessing,
        errors: editErrors,
    } = useForm({
        title: project.title,
        description: project.description ?? '',
        start_date: project.start_date_raw ?? '',
        end_date: project.end_date_raw ?? '',
        status: project.status,
    });

    const handleEditSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        submitEdit(`/projects/${project.id}`, {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => !editProcessing && onClose()}
            title="Edit event details"
            maxWidth="md"
        >
            <form onSubmit={handleEditSubmit} className="space-y-4">
                <FormField
                    label="Event title"
                    name="title"
                    value={editData.title}
                    onChange={(e) => setEditData('title', e.target.value)}
                    error={editErrors.title}
                    required
                />

                <div>
                    <Label>Description</Label>
                    <textarea
                        rows={3}
                        value={editData.description}
                        onChange={(e) => setEditData('description', e.target.value)}
                        className="w-full mt-1 p-2 text-sm bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px]"
                    />
                    <InputError message={editErrors.description} />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="secondary" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button type="submit" variant="primary" isLoading={editProcessing}>
                        Save changes
                    </Button>
                </div>
            </form>
        </Modal>
    );
}

interface ArchiveProjectModalProps {
    isOpen: boolean;
    onClose: () => void;
    project: ProjectData;
}

/**
 * Confirmation modal for archiving an event while preserving audit records.
 */
export function ArchiveProjectModal({ isOpen, onClose, project }: ArchiveProjectModalProps) {
    const [archiveProcessing, setArchiveProcessing] = useState(false);

    const handleArchiveConfirm = () => {
        setArchiveProcessing(true);
        router.post(
            `/projects/${project.id}/archive`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setArchiveProcessing(false),
                onSuccess: onClose,
            }
        );
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => !archiveProcessing && onClose()}
            title="Archive event"
            maxWidth="sm"
        >
            <div className="space-y-4">
                <p className="text-sm text-[color:var(--muted)]">
                    Are you sure you want to archive <strong>{project.title}</strong>? All deliverables and records will remain preserved for audit.
                </p>
                <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="secondary" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant="danger"
                        isLoading={archiveProcessing}
                        onClick={handleArchiveConfirm}
                    >
                        Archive
                    </Button>
                </div>
            </div>
        </Modal>
    );
}

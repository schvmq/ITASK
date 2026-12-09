import React, { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { Modal } from '@/Components/Modal';
import { Button } from '@/Components/Button';
import { Input } from '@/Components/Input';

export interface DeleteEventTarget {
    id: string | number;
    title: string;
    join_code?: string | null;
}

interface DeleteEventModalProps {
    isOpen: boolean;
    onClose: () => void;
    event: DeleteEventTarget | null;
}

export const DeleteEventModal: React.FC<DeleteEventModalProps> = ({
    isOpen,
    onClose,
    event,
}) => {
    const [confirmationCode, setConfirmationCode] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [processing, setProcessing] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setConfirmationCode('');
            setError(null);
            setProcessing(false);
        }
    }, [isOpen, event?.id]);

    if (!event) return null;

    const expectedCode = (event.join_code || '').trim().toUpperCase();
    const enteredCode = confirmationCode.trim().toUpperCase();
    const isCodeMatched = expectedCode.length > 0 && enteredCode === expectedCode;

    const handleConfirmDelete = (e: React.FormEvent) => {
        e.preventDefault();
        if (!isCodeMatched || processing) return;

        setProcessing(true);
        setError(null);

        router.delete(`/projects/${event.id}`, {
            data: { confirmation_code: confirmationCode.trim() },
            preserveScroll: true,
            onError: (errors) => {
                setError(
                    errors.confirmation_code ||
                        errors.confirmation_name ||
                        'Failed to delete event. Please verify the event code.'
                );
            },
            onSuccess: () => {
                onClose();
            },
            onFinish: () => {
                setProcessing(false);
            },
        });
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => !processing && onClose()}
            title="Delete event"
            maxWidth="sm"
        >
            <form onSubmit={handleConfirmDelete} className="space-y-4">
                <div className="flex items-start gap-3 p-3 rounded-[8px] bg-[color:var(--status-danger-bg)] border border-[color:var(--status-danger-border)]">
                    <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <div className="text-[0.8125rem] text-[color:var(--text)] leading-relaxed">
                        <p className="font-semibold">
                            Are you sure you want to delete <span className="underline">{event.title}</span>?
                        </p>
                        <p className="text-[color:var(--muted)] mt-1">
                            This will remove the event from active views and retain it for 30 days.
                        </p>
                    </div>
                </div>

                <div className="space-y-1.5">
                    <label
                        htmlFor="delete-event-code-input"
                        className="block text-[0.8125rem] font-medium text-[color:var(--text)]"
                    >
                        Type the event code{' '}
                        <code className="px-1.5 py-0.5 rounded bg-[color:var(--soft-surface)] border border-[color:var(--border)] font-mono font-bold text-xs text-[color:var(--text)] select-all">
                            {expectedCode || 'N/A'}
                        </code>{' '}
                        to confirm deletion:
                    </label>
                    <Input
                        id="delete-event-code-input"
                        type="text"
                        value={confirmationCode}
                        onChange={(e) => {
                            setConfirmationCode(e.target.value);
                            if (error) setError(null);
                        }}
                        placeholder={expectedCode || 'Enter event code'}
                        className="font-mono uppercase"
                        autoComplete="off"
                        autoFocus
                    />
                    {error && (
                        <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                            {error}
                        </p>
                    )}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                    <Button
                        type="button"
                        variant="secondary"
                        disabled={processing}
                        onClick={onClose}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        variant="danger"
                        disabled={!isCodeMatched || processing}
                        isLoading={processing}
                    >
                        <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                        Delete event
                    </Button>
                </div>
            </form>
        </Modal>
    );
};

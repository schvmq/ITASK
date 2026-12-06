import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import { X, KeyRound, Info, AlertCircle } from 'lucide-react';
import { Button } from '@/Components/Button';
import { Modal } from '@/Components/Modal';

interface JoinProjectModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export function JoinProjectModal({ isOpen, onClose }: JoinProjectModalProps) {
    const [code, setCode] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = code.trim().toUpperCase();
        if (!trimmed || isSubmitting) return;

        setIsSubmitting(true);
        setErrorMessage(null);

        router.post(
            '/projects/join-by-code',
            { join_code: trimmed },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setCode('');
                    setErrorMessage(null);
                    setIsSubmitting(false);
                    onClose();
                },
                onError: (errors) => {
                    setIsSubmitting(false);
                    setErrorMessage(
                        errors.join_code ||
                            Object.values(errors).flat().join(' ') ||
                            'Unable to join event with that code.'
                    );
                },
                onFinish: () => {
                    setIsSubmitting(false);
                },
            }
        );
    };

    const handleClose = () => {
        if (isSubmitting) return;
        setCode('');
        setErrorMessage(null);
        onClose();
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={handleClose}
            title="Join with a code"
            description="Enter the event invitation code shared by your chair"
            icon={<KeyRound className="w-4 h-4 stroke-[2px]" />}
            maxWidth="md"
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label className="block text-[13px] font-medium text-[color:var(--text)] mb-1">
                        Event invitation code
                    </label>
                    <input
                        type="text"
                        required
                        value={code}
                        onChange={(e) => {
                            setCode(e.target.value.toUpperCase());
                            if (errorMessage) setErrorMessage(null);
                        }}
                        placeholder="e.g. EVT-7K3M9P"
                        className="w-full px-3.5 py-2.5 text-[14px] font-mono tracking-wider uppercase rounded-[10px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] placeholder-[color:var(--muted)] focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2"
                    />
                    {errorMessage && (
                        <p className="mt-1.5 text-[12px] text-[color:var(--status-danger-text)] flex items-center gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{errorMessage}</span>
                        </p>
                    )}
                </div>

                <div className="flex items-start gap-2.5 p-3 rounded-[10px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[12px] text-[color:var(--muted)]">
                    <Info className="w-4 h-4 text-[color:var(--secondary)] shrink-0 mt-0.5 stroke-[2px]" />
                    <p className="leading-snug">
                        Entering a valid event code enrolls you immediately as an Event Member so you can view deliverables and be assigned to committees.
                    </p>
                </div>

                <div className="pt-3 flex items-center justify-end gap-2 border-t border-[color:var(--border)]">
                    <Button type="button" variant="secondary" size="md" onClick={handleClose} disabled={isSubmitting}>
                        Cancel
                    </Button>
                    <Button type="submit" variant="primary" size="md" isLoading={isSubmitting} disabled={isSubmitting || !code.trim()}>
                        Join event
                    </Button>
                </div>
            </form>
        </Modal>
    );
}

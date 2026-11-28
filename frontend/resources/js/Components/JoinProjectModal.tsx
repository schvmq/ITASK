import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import { X, KeyRound, Info, AlertCircle } from 'lucide-react';
import { Button } from '@/Components/Button';

interface JoinProjectModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export function JoinProjectModal({ isOpen, onClose }: JoinProjectModalProps) {
    const [code, setCode] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    if (!isOpen) return null;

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
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
            onClick={handleClose}
        >
            <div
                className="w-full max-w-md bg-[color:var(--card)] border border-[color:var(--border)] rounded-[12px] overflow-hidden animate-fade-in text-[color:var(--text)]"
                style={{ boxShadow: 'none' }}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-[color:var(--border)]">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-[8px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] flex items-center justify-center text-[color:var(--primary)]">
                            <KeyRound className="w-4 h-4 stroke-[2px]" />
                        </div>
                        <div>
                            <h3 className="text-[16px] font-semibold text-[color:var(--text)]">
                                Join with a code
                            </h3>
                            <p className="text-[12px] text-[color:var(--muted)]">
                                Enter the event invitation code shared by your chair
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleClose}
                        disabled={isSubmitting}
                        className="p-1 rounded-[6px] text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2 cursor-pointer disabled:opacity-50"
                        aria-label="Close modal"
                    >
                        <X className="w-4 h-4 stroke-[2px]" />
                    </button>
                </div>

                {/* Content */}
                <div className="p-5">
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
                                className="w-full px-3.5 py-2 text-[14px] font-mono tracking-wider uppercase rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] placeholder-[color:var(--muted)] focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2"
                            />
                            {errorMessage && (
                                <p className="mt-1.5 text-[12px] text-[color:var(--status-danger-text)] flex items-center gap-1.5">
                                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                    <span>{errorMessage}</span>
                                </p>
                            )}
                        </div>

                        <div className="flex items-start gap-2.5 p-3 rounded-[8px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[12px] text-[color:var(--muted)]">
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
                </div>
            </div>
        </div>
    );
}

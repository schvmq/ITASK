import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import { Modal } from '@/Components/Modal';
import { Label } from '@/Components/Label';
import { Button } from '@/Components/Button';
import type { PersonnelItem } from '../types';

interface TransferChairModalProps {
    isOpen: boolean;
    onClose: () => void;
    projectId: string | number;
    transferCandidates: PersonnelItem[];
}

/**
 * Modal for initiating Event Chairperson leadership transfer invitations (FR15).
 */
export default function TransferChairModal({
    isOpen,
    onClose,
    projectId,
    transferCandidates,
}: TransferChairModalProps) {
    const [transferRecipientId, setTransferRecipientId] = useState('');
    const [transferReason, setTransferReason] = useState('');
    const [isTransferSubmitting, setIsTransferSubmitting] = useState(false);
    const [transferError, setTransferError] = useState<string | null>(null);

    const handleInitiateTransfer = (e: React.FormEvent) => {
        e.preventDefault();
        if (!transferRecipientId) return;
        setIsTransferSubmitting(true);
        setTransferError(null);
        router.post(
            `/projects/${projectId}/transfers`,
            {
                recipient_id: Number(transferRecipientId),
                reason: transferReason || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    onClose();
                    setTransferRecipientId('');
                    setTransferReason('');
                },
                onError: (errs) => {
                    setTransferError((Object.values(errs)[0] as string) || 'Failed to send transfer invitation.');
                },
                onFinish: () => setIsTransferSubmitting(false),
            }
        );
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => !isTransferSubmitting && onClose()}
            title="Transfer Chairperson Designation"
            maxWidth="md"
        >
            <form onSubmit={handleInitiateTransfer} className="space-y-4 pt-1">
                <p className="text-[0.8125rem] text-[color:var(--muted)] leading-relaxed">
                    Transfer event leadership to an eligible registered user. You will retain full Chairperson authority until the recipient explicitly accepts the invitation.
                </p>

                {transferError && (
                    <div className="p-3 text-[0.8125rem] rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400">
                        {transferError}
                    </div>
                )}

                <div className="space-y-1">
                    <Label htmlFor="transfer-recipient-select">Select New Chairperson</Label>
                    <select
                        id="transfer-recipient-select"
                        value={transferRecipientId}
                        onChange={(e) => setTransferRecipientId(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] rounded-md shadow-xs focus:outline-none focus:border-[color:var(--primary)] text-[color:var(--text)] cursor-pointer"
                        required
                    >
                        <option value="">-- Choose a registered user --</option>
                        {transferCandidates.map((u) => (
                            <option key={u.id} value={u.id}>
                                {u.name} ({u.email})
                            </option>
                        ))}
                    </select>
                    <p className="text-[0.6875rem] text-[color:var(--muted)] mt-1">
                        Only registered accounts with verified institutional emails are eligible.
                    </p>
                </div>

                <div className="space-y-1">
                    <Label htmlFor="transfer-reason-input">Reason / Remarks (Optional)</Label>
                    <textarea
                        id="transfer-reason-input"
                        value={transferReason}
                        onChange={(e) => setTransferReason(e.target.value)}
                        placeholder="e.g. As appointed in University Special Order No. 755, s. 2025..."
                        rows={3}
                        className="w-full px-3 py-2 text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] rounded-md shadow-xs focus:outline-none focus:border-[color:var(--primary)] text-[color:var(--text)] resize-none"
                    />
                </div>

                <div className="p-3 text-xs rounded-lg bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--muted)] space-y-1">
                    <p className="font-semibold text-[color:var(--text)]">Governance &amp; Access Note:</p>
                    <p>• You retain all Chairperson permissions until the recipient accepts.</p>
                    <p>• Any specific committee roles you hold (Committee Chair, Co-Chair, Member) remain preserved.</p>
                    <p>• The transfer does not alter historical audit logs or accreditation records.</p>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                    <Button
                        type="button"
                        variant="secondary"
                        disabled={isTransferSubmitting}
                        onClick={onClose}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        variant="primary"
                        disabled={isTransferSubmitting || !transferRecipientId}
                        isLoading={isTransferSubmitting}
                        className="bg-blue-600 hover:bg-blue-700 text-white"
                    >
                        Send Transfer Invitation
                    </Button>
                </div>
            </form>
        </Modal>
    );
}

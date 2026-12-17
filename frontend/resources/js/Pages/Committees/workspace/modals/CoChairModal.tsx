import React, { useState } from 'react';
import { Modal } from '@/Components/Modal';
import { Label } from '@/Components/Label';
import { Button } from '@/Components/Button';
import { InputError } from '@/Components/InputError';
import type { CommitteeData } from '../types';

interface CoChairModalProps {
    isOpen: boolean;
    onClose: () => void;
    committee: CommitteeData;
    coChairProcessing: boolean;
    coChairError: string | null;
    onDesignate: (userId: number) => void;
    onRemove: (userId: number) => void;
}

/**
 * Modal for designating and revoking Committee Co-Chair appointments.
 */
export default function CoChairModal({
    isOpen,
    onClose,
    committee,
    coChairProcessing,
    coChairError,
    onDesignate,
    onRemove,
}: CoChairModalProps) {
    const [selectedCoChairUserId, setSelectedCoChairUserId] = useState('');

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => !coChairProcessing && onClose()}
            title="Committee Co-Chair Designations"
            maxWidth="md"
        >
            <div className="space-y-5">
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Designate committee members as Committee Co-Chairs to assist with assigning committee tasks and sending reminders. Final deliverable and task review remains strictly with the Committee Chair.
                </p>

                <div className="space-y-2">
                    <h4 className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Current Committee Co-Chairs ({(committee.coChairs || []).length})
                    </h4>
                    {(committee.coChairs || []).length === 0 ? (
                        <div className="p-3.5 rounded-lg border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)] text-center text-xs text-slate-500 dark:text-slate-400">
                            No Committee Co-Chairs currently designated.
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {(committee.coChairs || []).map((cc) => (
                                <div
                                    key={cc.id}
                                    className="flex items-center justify-between p-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-xs"
                                >
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <span className="font-bold text-slate-900 dark:text-slate-100">{cc.name}</span>
                                            <span className="text-[0.625rem] px-1.5 py-0.2 rounded-full font-semibold bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900/40">
                                                Committee Co-Chair
                                            </span>
                                        </div>
                                        <span className="text-[0.6875rem] text-slate-500 dark:text-slate-400">{cc.email}</span>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={coChairProcessing}
                                        onClick={() => onRemove(cc.id)}
                                        className="text-rose-600 border-rose-200 dark:border-rose-900/40 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs"
                                    >
                                        Remove
                                    </Button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="pt-4 border-t border-[color:var(--border)] space-y-3">
                    <h4 className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Designate New Committee Co-Chair
                    </h4>

                    {(committee.eligibleCoChairs || []).length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                            No eligible members available to designate. All committee members are already designated as Co-Chairs.
                        </p>
                    ) : (
                        <div className="space-y-3">
                            <div className="space-y-1">
                                <Label htmlFor="designate-comm-cochair-select">Select Committee Member</Label>
                                <select
                                    id="designate-comm-cochair-select"
                                    value={selectedCoChairUserId}
                                    onChange={(e) => setSelectedCoChairUserId(e.target.value)}
                                    className="w-full px-3 py-2 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 cursor-pointer"
                                >
                                    <option value="">-- Choose an existing committee member --</option>
                                    {(committee.eligibleCoChairs || []).map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.name} ({m.email})
                                        </option>
                                    ))}
                                </select>
                                {coChairError && <InputError message={coChairError} />}
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                                <Button type="button" variant="outline" onClick={onClose} disabled={coChairProcessing}>
                                    Close
                                </Button>
                                <Button
                                    type="button"
                                    variant="primary"
                                    disabled={!selectedCoChairUserId || coChairProcessing}
                                    isLoading={coChairProcessing}
                                    onClick={() => {
                                        if (selectedCoChairUserId) {
                                            onDesignate(Number(selectedCoChairUserId));
                                            setSelectedCoChairUserId('');
                                        }
                                    }}
                                    className="bg-amber-600 hover:bg-amber-700 text-white"
                                >
                                    Designate as Co-Chair
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </Modal>
    );
}

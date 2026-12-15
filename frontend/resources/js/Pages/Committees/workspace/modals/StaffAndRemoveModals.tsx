import React, { useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import { Modal } from '@/Components/Modal';
import { Label } from '@/Components/Label';
import { Button } from '@/Components/Button';
import { InputError } from '@/Components/InputError';
import { Info } from 'lucide-react';
import type { CommitteeData, MemberItem, StaffItem } from '../types';

interface StaffAssignmentModalProps {
    isOpen: boolean;
    onClose: () => void;
    onOpenUnassign: () => void;
    projectId: string;
    committee: CommitteeData;
    availableStaff: StaffItem[];
}

/**
 * Modal for assigning or changing the Committee Chair for a committee.
 */
export function StaffAssignmentModal({
    isOpen,
    onClose,
    onOpenUnassign,
    projectId,
    committee,
    availableStaff,
}: StaffAssignmentModalProps) {
    const {
        data: staffData,
        setData: setStaffData,
        post: submitAssignStaff,
        processing: staffProcessing,
        errors: staffErrors,
        clearErrors: clearStaffErrors,
    } = useForm({
        user_id: committee.head?.id ? String(committee.head.id) : '',
    });

    const handleClose = () => {
        if (staffProcessing) return;
        onClose();
        clearStaffErrors();
    };

    const handleAssignStaffSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (staffProcessing) return;
        submitAssignStaff(`/projects/${projectId}/committees/${committee.id}/staff`, {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={handleClose}
            title={committee.head ? 'Change Committee Chair' : 'Assign Committee Chair'}
            description={`Designate an eligible Committee Chair to oversee ${committee.name}.`}
            maxWidth="md"
        >
            <form onSubmit={handleAssignStaffSubmit} className="space-y-4 pt-1">
                {committee.head && (
                    <div className="p-3 rounded-lg bg-orange-50/70 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900/40 text-xs text-orange-950 dark:text-orange-200 space-y-1">
                        <span className="font-bold text-[0.6875rem] uppercase tracking-wider text-[color:var(--color-brand-action-orange)]">
                            Current Committee Chair
                        </span>
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {committee.head.name} ({committee.head.email})
                        </div>
                        <div className="text-[0.6875rem] text-slate-500 dark:text-slate-400">Role: Committee Chair</div>
                    </div>
                )}

                {availableStaff.length > 0 ? (
                    <div className="space-y-2">
                        <Label htmlFor="assign-staff-select" required>Select Committee Chair</Label>
                        <select
                            id="assign-staff-select"
                            value={staffData.user_id}
                            onChange={(e) => setStaffData('user_id', e.target.value)}
                            className="w-full px-3 py-2 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--color-brand-action-orange)] transition-colors cursor-pointer"
                            required
                        >
                            <option value="">-- Choose an eligible Committee Chair --</option>
                            {availableStaff.map((staff) => {
                                const isCurrent = staff.id === committee.head?.id;
                                const otherCommittee =
                                    staff.committee_id && staff.committee_id !== committee.id ? staff.committee_name : null;
                                let label = `${staff.name} (${staff.email})`;
                                if (isCurrent) {
                                    label += ' — [Currently Assigned]';
                                } else if (staff.is_event_co_chair) {
                                    label += otherCommittee
                                        ? ` — [Event Co-Chair • Assigned to ${otherCommittee}]`
                                        : ' — [Event Co-Chair]';
                                } else if (otherCommittee) {
                                    label += ` — [Assigned to ${otherCommittee}]`;
                                }
                                return (
                                    <option key={staff.id} value={staff.id}>
                                        {label}
                                    </option>
                                );
                            })}
                        </select>
                        <InputError message={staffErrors.user_id} />

                        {staffData.user_id && (() => {
                            const selectedStaff = availableStaff.find((s) => String(s.id) === staffData.user_id);
                            if (selectedStaff?.committee_id && selectedStaff.committee_id !== committee.id) {
                                return (
                                    <div className="p-2.5 rounded-md bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/40 text-xs text-blue-800 dark:text-blue-300 flex items-start gap-2">
                                        <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                                        <span>
                                            <strong>Notice:</strong> {selectedStaff.name} is currently assigned to{' '}
                                            <strong>{selectedStaff.committee_name}</strong>. Assigning them here will reassign them to this committee.
                                        </span>
                                    </div>
                                );
                            }
                            return null;
                        })()}
                    </div>
                ) : (
                    <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                        <div className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-200">
                            <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span>No Eligible Chairperson Available</span>
                        </div>
                        <p className="leading-relaxed">There are currently no eligible Chairpersons available for assignment.</p>
                    </div>
                )}

                <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-between gap-2.5">
                    {committee.head ? (
                        <button
                            type="button"
                            onClick={() => {
                                onClose();
                                onOpenUnassign();
                            }}
                            disabled={staffProcessing}
                            className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                        >
                            Unassign Chairperson
                        </button>
                    ) : (
                        <div />
                    )}
                    <div className="flex items-center gap-2.5">
                        <Button type="button" variant="outline" onClick={handleClose} disabled={staffProcessing}>
                            Cancel
                        </Button>
                        {availableStaff.length > 0 && (
                            <Button
                                type="submit"
                                variant="primary"
                                isLoading={staffProcessing}
                                disabled={staffProcessing || !staffData.user_id || staffData.user_id === String(committee.head?.id)}
                            >
                                {committee.head ? 'Update Chairperson' : 'Assign Chairperson'}
                            </Button>
                        )}
                    </div>
                </div>
            </form>
        </Modal>
    );
}

interface UnassignStaffModalProps {
    isOpen: boolean;
    onClose: () => void;
    projectId: string;
    committee: CommitteeData;
}

/**
 * Confirmation modal for unassigning the current Committee Chair.
 */
export function UnassignStaffModal({ isOpen, onClose, projectId, committee }: UnassignStaffModalProps) {
    const [unassignProcessing, setUnassignProcessing] = useState(false);

    const handleUnassignStaff = () => {
        if (unassignProcessing) return;
        setUnassignProcessing(true);
        router.post(
            `/projects/${projectId}/committees/${committee.id}/staff`,
            { user_id: '' },
            {
                preserveScroll: true,
                onFinish: () => setUnassignProcessing(false),
                onSuccess: onClose,
            }
        );
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => !unassignProcessing && onClose()}
            title="Unassign Committee Chair"
            description={`Remove Committee Chair assignment from ${committee.name}?`}
            maxWidth="md"
        >
            <div className="space-y-4 pt-1">
                <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 text-xs text-amber-800 dark:text-amber-300 space-y-2">
                    {committee.head && (
                        <div className="font-bold text-amber-900 dark:text-amber-200">
                            {committee.head.name} ({committee.head.email})
                        </div>
                    )}
                    <p className="leading-relaxed">
                        This will unassign {committee.head?.name} as the Committee Chair. The committee will be left without a designated Committee Chair supervisor until another Committee Chair is assigned.
                    </p>
                </div>

                <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                    <Button type="button" variant="outline" onClick={onClose} disabled={unassignProcessing}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant="danger"
                        onClick={handleUnassignStaff}
                        isLoading={unassignProcessing}
                        disabled={unassignProcessing}
                    >
                        Unassign Committee Chair
                    </Button>
                </div>
            </div>
        </Modal>
    );
}

interface RemoveMemberModalProps {
    member: MemberItem | null;
    onClose: () => void;
    projectId: string;
    committee: CommitteeData;
}

/**
 * Confirmation modal for removing a member from a committee.
 */
export function RemoveMemberModal({ member, onClose, projectId, committee }: RemoveMemberModalProps) {
    const [removeMemberProcessing, setRemoveMemberProcessing] = useState(false);

    const handleConfirmRemoveMember = () => {
        if (!member || removeMemberProcessing) return;
        setRemoveMemberProcessing(true);
        router.delete(`/projects/${projectId}/committees/${committee.id}/members/${member.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setRemoveMemberProcessing(false);
                onClose();
            },
        });
    };

    return (
        <Modal
            isOpen={Boolean(member)}
            onClose={() => !removeMemberProcessing && onClose()}
            title="Remove Committee Member"
            description={`Remove ${member?.name ?? 'member'} from ${committee.name}?`}
            maxWidth="md"
        >
            <div className="space-y-4 pt-1">
                <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 text-xs text-rose-800 dark:text-rose-300 space-y-2">
                    <div className="font-bold text-rose-900 dark:text-rose-200">
                        {member?.name} ({member?.email})
                    </div>
                    <p className="leading-relaxed">
                        This will remove {member?.name} from {committee.name}. Historical tasks, submissions, and uploaded evidence remain preserved, while any open incomplete assignments in this committee will be unassigned. Assignments in other committees remain intact.
                    </p>
                </div>

                <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                    <Button type="button" variant="outline" onClick={onClose} disabled={removeMemberProcessing}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant="danger"
                        onClick={handleConfirmRemoveMember}
                        isLoading={removeMemberProcessing}
                        disabled={removeMemberProcessing}
                    >
                        Remove Member
                    </Button>
                </div>
            </div>
        </Modal>
    );
}

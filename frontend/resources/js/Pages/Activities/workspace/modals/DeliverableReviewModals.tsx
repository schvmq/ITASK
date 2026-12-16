import React from 'react';
import { Button } from '@/Components/Button';
import { InputError } from '@/Components/InputError';
import { Label } from '@/Components/Label';
import { Modal } from '@/Components/Modal';
import { AlertTriangle, CheckCircle2, Send } from 'lucide-react';
import type { ActivityData } from '../types';

interface DeliverableReviewModalsProps {
    activity: ActivityData;
    allTasksCompleted: boolean;
    deliverableCompletionBlockReason: string | null;
    isSubmitModalOpen: boolean;
    onCloseSubmitModal: () => void;
    submitData: { submission_notes: string };
    setSubmitData: (key: 'submission_notes', val: string) => void;
    submitProcessing: boolean;
    submitErrors: Record<string, any>;
    onSubmitActivity: (e: React.FormEvent) => void;
    isReviewCompleteModalOpen: boolean;
    onCloseReviewCompleteModal: () => void;
    isReviewReturnModalOpen: boolean;
    onCloseReviewReturnModal: () => void;
    reviewData: { action: 'complete' | 'return_for_revision'; review_feedback: string };
    setReviewData: (key: 'action' | 'review_feedback', val: string) => void;
    reviewProcessing: boolean;
    reviewErrors: Record<string, any>;
    onReviewSubmit: (e: React.FormEvent) => void;
    isReminderModalOpen: boolean;
    onCloseReminderModal: () => void;
    reminderData: { message: string };
    setReminderData: (key: 'message', val: string) => void;
    reminderProcessing: boolean;
    reminderErrors: Record<string, any>;
    reminderServerError: string | null;
    onSendReminderSubmit: (e: React.FormEvent) => void;
}

export default function DeliverableReviewModals({
    activity,
    allTasksCompleted,
    deliverableCompletionBlockReason,
    isSubmitModalOpen,
    onCloseSubmitModal,
    submitData,
    setSubmitData,
    submitProcessing,
    submitErrors,
    onSubmitActivity,
    isReviewCompleteModalOpen,
    onCloseReviewCompleteModal,
    isReviewReturnModalOpen,
    onCloseReviewReturnModal,
    reviewData,
    setReviewData,
    reviewProcessing,
    reviewErrors,
    onReviewSubmit,
    isReminderModalOpen,
    onCloseReminderModal,
    reminderData,
    setReminderData,
    reminderProcessing,
    reminderErrors,
    reminderServerError,
    onSendReminderSubmit,
}: DeliverableReviewModalsProps) {
    return (
        <>
            <Modal
                isOpen={isSubmitModalOpen}
                onClose={() => !submitProcessing && onCloseSubmitModal()}
                title={
                    activity.status === 'Returned for Revision' || activity.status === 'Returned'
                        ? 'Resubmit Deliverable for Review'
                        : 'Submit Deliverable for Review'
                }
                description={`Submit "${activity.title}" to the Committee Chair for verification and approval.`}
                maxWidth="md"
            >
                <form onSubmit={onSubmitActivity} className="space-y-4 pt-1">
                    <div className="space-y-1">
                        <Label htmlFor="submit-notes">Submission Notes (Optional)</Label>
                        <textarea
                            id="submit-notes"
                            name="submission_notes"
                            rows={4}
                            value={submitData.submission_notes}
                            onChange={(e) => setSubmitData('submission_notes', e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)]"
                            placeholder="Explain completed work, relevant links, or notes for the reviewer..."
                        />
                        <InputError message={submitErrors.submission_notes} />
                    </div>
                    <div className="p-3 bg-[color:var(--soft-surface)] rounded-lg border border-[color:var(--border)] text-xs text-[color:var(--muted)]">
                        Submitting will change the deliverable status to{' '}
                        <span className="font-semibold text-amber-700 dark:text-amber-400">Under Review</span>.
                    </div>
                    {deliverableCompletionBlockReason && (
                        <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300">
                            {deliverableCompletionBlockReason}
                        </div>
                    )}
                    <InputError message={submitErrors.tasks || submitErrors.status} />
                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                        <Button type="button" variant="outline" onClick={onCloseSubmitModal} disabled={submitProcessing}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            isLoading={submitProcessing}
                            disabled={submitProcessing || !allTasksCompleted}
                        >
                            <Send className="w-3.5 h-3.5 mr-1" />
                            <span>Submit for Review</span>
                        </Button>
                    </div>
                </form>
            </Modal>

            <Modal
                isOpen={isReviewCompleteModalOpen}
                onClose={() => !reviewProcessing && onCloseReviewCompleteModal()}
                title="Mark Deliverable Completed"
                description={`Approve and complete "${activity.title}".`}
                maxWidth="md"
            >
                <form onSubmit={onReviewSubmit} className="space-y-4 pt-1">
                    <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/20 rounded-lg border border-emerald-200 dark:border-emerald-900/40 text-xs text-emerald-800 dark:text-emerald-300 space-y-1">
                        <p className="font-semibold">Confirm Deliverable Completion</p>
                        <p>
                            Marking this deliverable as Completed verifies that all required tasks have been reviewed.
                        </p>
                    </div>
                    {deliverableCompletionBlockReason && (
                        <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300">
                            {deliverableCompletionBlockReason}
                        </div>
                    )}
                    <InputError message={reviewErrors.tasks || reviewErrors.status} />
                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                        <Button type="button" variant="outline" onClick={onCloseReviewCompleteModal} disabled={reviewProcessing}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            className="bg-emerald-600 hover:bg-emerald-700 text-white"
                            isLoading={reviewProcessing}
                            disabled={reviewProcessing || !allTasksCompleted}
                        >
                            <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                            <span>Confirm Complete</span>
                        </Button>
                    </div>
                </form>
            </Modal>

            <Modal
                isOpen={isReviewReturnModalOpen}
                onClose={() => !reviewProcessing && onCloseReviewReturnModal()}
                title="Return Deliverable for Revision"
                description={`Provide feedback to committee members for revising "${activity.title}".`}
                maxWidth="md"
            >
                <form onSubmit={onReviewSubmit} className="space-y-4 pt-1">
                    <div className="space-y-1">
                        <Label htmlFor="review-feedback" required>
                            Review Feedback
                        </Label>
                        <textarea
                            id="review-feedback"
                            name="review_feedback"
                            rows={4}
                            value={reviewData.review_feedback}
                            onChange={(e) => setReviewData('review_feedback', e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)]"
                            placeholder="Specify what adjustments or missing items need to be resolved..."
                            required
                        />
                        <InputError message={reviewErrors.review_feedback} />
                    </div>
                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                        <Button type="button" variant="outline" onClick={onCloseReviewReturnModal} disabled={reviewProcessing}>
                            Cancel
                        </Button>
                        <Button type="submit" variant="danger" isLoading={reviewProcessing} disabled={reviewProcessing}>
                            <AlertTriangle className="w-3.5 h-3.5 mr-1" />
                            <span>Return for Revision</span>
                        </Button>
                    </div>
                </form>
            </Modal>

            <Modal
                isOpen={isReminderModalOpen}
                onClose={() => !reminderProcessing && onCloseReminderModal()}
                title="Send Reminder"
                maxWidth="md"
            >
                <form onSubmit={onSendReminderSubmit} className="space-y-4 pt-1">
                    <div className="p-3.5 bg-[color:var(--soft-surface)] rounded-xl border border-[color:var(--border)]">
                        <span className="text-[0.6875rem] font-semibold text-[color:var(--muted)] uppercase tracking-wider block">
                            Deliverable
                        </span>
                        <p className="text-sm font-bold text-[color:var(--text)] mt-1">{activity.title}</p>
                        <p className="text-xs text-[color:var(--muted)] mt-1">
                            Sent to personnel assigned to incomplete tasks under this deliverable.
                        </p>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="activity-reminder-message">Optional Message</Label>
                        <textarea
                            id="activity-reminder-message"
                            name="message"
                            rows={3}
                            value={reminderData.message}
                            onChange={(e) => setReminderData('message', e.target.value)}
                            disabled={reminderProcessing}
                            maxLength={2000}
                            className="w-full px-3 py-2.5 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-xl focus:outline-none focus:border-[color:var(--primary)] resize-y"
                            placeholder="Add a message for the assigned personnel (optional)"
                        />
                        {reminderErrors.message && <InputError message={reminderErrors.message} />}
                        {reminderServerError && <InputError message={reminderServerError} />}
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                        <Button type="button" variant="outline" onClick={onCloseReminderModal} disabled={reminderProcessing}>
                            Cancel
                        </Button>
                        <Button type="submit" variant="primary" isLoading={reminderProcessing} disabled={reminderProcessing}>
                            Send Reminder
                        </Button>
                    </div>
                </form>
            </Modal>
        </>
    );
}

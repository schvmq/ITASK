import React from 'react';
import { Button } from '@/Components/Button';
import { Label } from '@/Components/Label';
import { Modal } from '@/Components/Modal';
import { AlertTriangle, CheckCircle2, RotateCcw, Send, Trash2 } from 'lucide-react';
import type { TaskEvidenceData, TaskItem } from '../types';

interface TaskWorkflowModalsProps {
    deletingTask: TaskItem | null;
    onCloseDeletingTask: () => void;
    actionProcessing: boolean;
    onConfirmDeleteTask: () => void;
    confirmingReopenTask: TaskItem | null;
    onCloseReopenTask: () => void;
    statusUpdatingTaskId: string | null;
    onConfirmReopenTask: (task: TaskItem) => void;
    submittingTask: TaskItem | null;
    onCloseSubmittingTask: () => void;
    submittingTaskNotes: string;
    setSubmittingTaskNotes: (v: string) => void;
    onSubmitTaskReview: (e: React.FormEvent) => void;
    approvingTask: TaskItem | null;
    onCloseApprovingTask: () => void;
    onApproveTask: (e: React.FormEvent) => void;
    returningTask: TaskItem | null;
    onCloseReturningTask: () => void;
    returningTaskFeedback: string;
    setReturningTaskFeedback: (v: string) => void;
    onReturnTask: (e: React.FormEvent) => void;
    taskActionProcessing: boolean;
    taskActionError: string | null;
    deletingEvidence: { task: TaskItem; evidence: TaskEvidenceData } | null;
    onCloseDeletingEvidence: () => void;
    deletingEvidenceProcessing: boolean;
    onConfirmDeleteEvidence: () => void;
}

export default function TaskWorkflowModals({
    deletingTask,
    onCloseDeletingTask,
    actionProcessing,
    onConfirmDeleteTask,
    confirmingReopenTask,
    onCloseReopenTask,
    statusUpdatingTaskId,
    onConfirmReopenTask,
    submittingTask,
    onCloseSubmittingTask,
    submittingTaskNotes,
    setSubmittingTaskNotes,
    onSubmitTaskReview,
    approvingTask,
    onCloseApprovingTask,
    onApproveTask,
    returningTask,
    onCloseReturningTask,
    returningTaskFeedback,
    setReturningTaskFeedback,
    onReturnTask,
    taskActionProcessing,
    taskActionError,
    deletingEvidence,
    onCloseDeletingEvidence,
    deletingEvidenceProcessing,
    onConfirmDeleteEvidence,
}: TaskWorkflowModalsProps) {
    return (
        <>
            <Modal
                isOpen={deletingTask !== null}
                onClose={() => !actionProcessing && onCloseDeletingTask()}
                title="Remove Task"
                description={`Are you sure you want to remove "${deletingTask?.title}"?`}
                maxWidth="md"
            >
                <div className="space-y-4 pt-1">
                    <p className="text-xs text-[color:var(--muted)]">
                        This task will be permanently removed from this deliverable. This action cannot be undone.
                    </p>
                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                        <Button type="button" variant="outline" onClick={onCloseDeletingTask} disabled={actionProcessing}>
                            Cancel
                        </Button>
                        <Button type="button" variant="danger" onClick={onConfirmDeleteTask} isLoading={actionProcessing} disabled={actionProcessing}>
                            Delete Task
                        </Button>
                    </div>
                </div>
            </Modal>

            <Modal
                isOpen={confirmingReopenTask !== null}
                onClose={() => !statusUpdatingTaskId && onCloseReopenTask()}
                title="Reopen Completed Task?"
                description={`Are you sure you want to move "${confirmingReopenTask?.title}" back to In Progress?`}
                maxWidth="md"
            >
                <div className="space-y-4 pt-1">
                    <p className="text-sm text-[color:var(--muted)]">
                        Confirm this if you marked the task as completed by mistake or still have work remaining.
                    </p>
                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                        <Button type="button" variant="outline" onClick={onCloseReopenTask} disabled={Boolean(statusUpdatingTaskId)}>
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="primary"
                            isLoading={Boolean(statusUpdatingTaskId)}
                            disabled={Boolean(statusUpdatingTaskId)}
                            onClick={() => confirmingReopenTask && onConfirmReopenTask(confirmingReopenTask)}
                        >
                            <RotateCcw className="w-3.5 h-3.5 mr-1" />
                            <span>Yes, Move to In Progress</span>
                        </Button>
                    </div>
                </div>
            </Modal>

            <Modal
                isOpen={submittingTask !== null}
                onClose={() => !taskActionProcessing && onCloseSubmittingTask()}
                title="Submit Task for Review"
                description={`Submit "${submittingTask?.title}" to the Committee Chair for verification and approval.`}
                maxWidth="md"
            >
                <form onSubmit={onSubmitTaskReview} className="space-y-4 pt-1">
                    <div className="space-y-1">
                        <Label htmlFor="task-submit-notes">Submission Notes (Optional)</Label>
                        <textarea
                            id="task-submit-notes"
                            name="submission_notes"
                            rows={4}
                            value={submittingTaskNotes}
                            onChange={(e) => setSubmittingTaskNotes(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)]"
                            placeholder="Explain completed work, deliverables, or notes for the reviewer..."
                        />
                        {taskActionError && <p className="text-xs text-rose-600 mt-1 font-medium">{taskActionError}</p>}
                    </div>
                    <div className="p-3 bg-purple-50 dark:bg-purple-950/20 rounded-lg border border-purple-200 dark:border-purple-900/40 text-xs text-purple-800 dark:text-purple-300">
                        Submitting will transition this task to <span className="font-semibold">Under Review</span>.
                    </div>
                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                        <Button type="button" variant="outline" onClick={onCloseSubmittingTask} disabled={taskActionProcessing}>
                            Cancel
                        </Button>
                        <Button type="submit" variant="primary" isLoading={taskActionProcessing} disabled={taskActionProcessing}>
                            <Send className="w-3.5 h-3.5 mr-1" />
                            <span>Submit Task for Review</span>
                        </Button>
                    </div>
                </form>
            </Modal>

            <Modal
                isOpen={approvingTask !== null}
                onClose={() => !taskActionProcessing && onCloseApprovingTask()}
                title="Approve Task"
                description={`Approve and complete "${approvingTask?.title}".`}
                maxWidth="md"
            >
                <form onSubmit={onApproveTask} className="space-y-4 pt-1">
                    <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/20 rounded-lg border border-emerald-200 dark:border-emerald-900/40 text-xs text-emerald-800 dark:text-emerald-300 space-y-1">
                        <p className="font-semibold">Confirm Task Approval</p>
                        <p>Approving this task verifies all deliverables and transitions it to Completed.</p>
                    </div>
                    {taskActionError && <p className="text-xs text-rose-600 font-medium">{taskActionError}</p>}
                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                        <Button type="button" variant="outline" onClick={onCloseApprovingTask} disabled={taskActionProcessing}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            className="bg-emerald-600 hover:bg-emerald-700 text-white"
                            isLoading={taskActionProcessing}
                            disabled={taskActionProcessing}
                        >
                            <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                            <span>Approve Task</span>
                        </Button>
                    </div>
                </form>
            </Modal>

            <Modal
                isOpen={returningTask !== null}
                onClose={() => !taskActionProcessing && onCloseReturningTask()}
                title="Return Task for Revision"
                description={`Provide feedback to the assignee for revising "${returningTask?.title}".`}
                maxWidth="md"
            >
                <form onSubmit={onReturnTask} className="space-y-4 pt-1">
                    <div className="space-y-1">
                        <Label htmlFor="task-review-feedback" required>
                            Revision Feedback
                        </Label>
                        <textarea
                            id="task-review-feedback"
                            name="review_feedback"
                            rows={4}
                            value={returningTaskFeedback}
                            onChange={(e) => setReturningTaskFeedback(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-md shadow-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[color:var(--primary)]"
                            placeholder="Specify what adjustments or missing items need to be resolved..."
                            required
                        />
                        {taskActionError && <p className="text-xs text-rose-600 mt-1 font-medium">{taskActionError}</p>}
                    </div>
                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                        <Button type="button" variant="outline" onClick={onCloseReturningTask} disabled={taskActionProcessing}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="danger"
                            isLoading={taskActionProcessing}
                            disabled={taskActionProcessing || !returningTaskFeedback.trim()}
                        >
                            <AlertTriangle className="w-3.5 h-3.5 mr-1" />
                            <span>Return Task</span>
                        </Button>
                    </div>
                </form>
            </Modal>

            <Modal
                isOpen={deletingEvidence !== null}
                onClose={() => !deletingEvidenceProcessing && onCloseDeletingEvidence()}
                title="Delete Supporting Evidence"
                description={`Are you sure you want to delete the file "${deletingEvidence?.evidence.original_name}"?`}
                maxWidth="sm"
            >
                <div className="space-y-4 pt-1">
                    <div className="p-3 bg-rose-50 dark:bg-rose-950/20 rounded-lg border border-rose-200 dark:border-rose-900/40 text-xs text-rose-800 dark:text-rose-300">
                        Deleting this file will permanently remove the uploaded evidence from this task.
                    </div>
                    <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-end gap-2.5">
                        <Button type="button" variant="outline" onClick={onCloseDeletingEvidence} disabled={deletingEvidenceProcessing}>
                            Cancel
                        </Button>
                        <Button type="button" variant="danger" isLoading={deletingEvidenceProcessing} onClick={onConfirmDeleteEvidence}>
                            <Trash2 className="w-3.5 h-3.5 mr-1" />
                            <span>Delete File</span>
                        </Button>
                    </div>
                </div>
            </Modal>
        </>
    );
}

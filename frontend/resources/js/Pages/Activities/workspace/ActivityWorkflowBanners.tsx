import React from 'react';
import { Button } from '@/Components/Button';
import { AlertTriangle, CheckCircle2, Clock, RotateCcw, Send } from 'lucide-react';
import type { ActivityData } from './types';

interface ActivityWorkflowBannersProps {
    activity: ActivityData;
    tasksCount: number;
    allTasksCompleted: boolean;
    hasReviewRequiredTasks: boolean;
    deliverableCompletionBlockReason: string | null;
    onOpenSubmitModal: () => void;
    onOpenReviewReturnModal: () => void;
    onOpenReviewCompleteModal: () => void;
}

export const ActivityWorkflowBanners = React.memo(function ActivityWorkflowBanners({
    activity,
    tasksCount,
    allTasksCompleted,
    hasReviewRequiredTasks,
    deliverableCompletionBlockReason,
    onOpenSubmitModal,
    onOpenReviewReturnModal,
    onOpenReviewCompleteModal,
}: ActivityWorkflowBannersProps) {
    return (
        <>
            {(activity.status === 'Returned' || activity.status === 'Returned for Revision') && (
                <div className="bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 rounded-[12px] p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                    <div className="flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200">
                                    Deliverable Returned for Revision
                                </h3>
                                {activity.reviewed_at && (
                                    <span className="text-xs text-rose-700 dark:text-rose-400">
                                        Reviewed on {activity.reviewed_at}{' '}
                                        {activity.reviewer ? `by ${activity.reviewer.name}` : ''}
                                    </span>
                                )}
                            </div>
                            {activity.review_feedback && (
                                <div className="mt-1 p-2.5 rounded-lg bg-[color:var(--card)] border border-rose-200 dark:border-rose-900/50 text-xs text-rose-800 dark:text-rose-300 leading-relaxed">
                                    <span className="font-semibold block mb-0.5 text-rose-900 dark:text-rose-200">
                                        Committee Chair Review Feedback:
                                    </span>
                                    {activity.review_feedback}
                                </div>
                            )}
                            <p className="text-xs text-rose-700 dark:text-rose-400 pt-0.5">
                                Revise your assigned tasks to address feedback, then resubmit when finished.
                            </p>
                        </div>
                    </div>
                    {activity.can.submit && (
                        <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={onOpenSubmitModal}
                            disabled={!allTasksCompleted}
                            title={deliverableCompletionBlockReason ?? 'Resubmit Deliverable for Review'}
                            className="shrink-0 self-start md:self-center cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                            <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                            <span>Resubmit Deliverable</span>
                        </Button>
                    )}
                </div>
            )}

            {activity.status === 'Under Review' && (
                <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-[12px] p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                    <div className="flex items-start gap-3">
                        <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                            <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                                Deliverable is Under Review
                            </h3>
                            <p className="text-xs text-amber-700 dark:text-amber-400">
                                This deliverable has been submitted and is awaiting verification by the Committee Chair.
                            </p>
                            {activity.submission_notes && (
                                <div className="mt-1.5 p-2.5 rounded-lg bg-[color:var(--card)] border border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300">
                                    <span className="font-semibold text-amber-900 dark:text-amber-200">
                                        Submission Note:{' '}
                                    </span>
                                    {activity.submission_notes}
                                </div>
                            )}
                        </div>
                    </div>
                    {activity.can.review && (
                        <div className="flex items-center gap-2 shrink-0 self-start md:self-center flex-wrap">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="text-rose-700 border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                onClick={onOpenReviewReturnModal}
                            >
                                <AlertTriangle className="w-3.5 h-3.5 mr-1 text-rose-600" />
                                <span>Return for Revision</span>
                            </Button>
                            <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={!allTasksCompleted}
                                title={deliverableCompletionBlockReason ?? 'Approve and mark deliverable Completed'}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                                onClick={onOpenReviewCompleteModal}
                            >
                                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                <span>Mark Completed</span>
                            </Button>
                        </div>
                    )}
                </div>
            )}

            {activity.status === 'Under Review' && activity.can.review && deliverableCompletionBlockReason && (
                <div className="px-3 py-2 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 text-xs text-amber-800 dark:text-amber-300">
                    {deliverableCompletionBlockReason}
                </div>
            )}

            {activity.status === 'Completed' && (
                <div className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 rounded-[12px] p-4 flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                                Deliverable Completed
                            </h3>
                            {activity.reviewed_at && (
                                <span className="text-xs text-emerald-700 dark:text-emerald-400">
                                    Approved on {activity.reviewed_at}{' '}
                                    {activity.reviewer ? `by ${activity.reviewer.name}` : ''}
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-emerald-700 dark:text-emerald-400">
                            This deliverable has been officially verified and approved as complete.
                        </p>
                        {activity.submission_notes && (
                            <p className="text-xs text-emerald-800 dark:text-emerald-300 pt-0.5">
                                <span className="font-semibold">Submission note: </span>
                                {activity.submission_notes}
                            </p>
                        )}
                    </div>
                </div>
            )}

            {allTasksCompleted && activity.status === 'In Progress' && activity.can.submit && hasReviewRequiredTasks && (
                <div className="p-4 rounded-[12px] bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                            <p className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                                All {tasksCount} Tasks Completed
                            </p>
                            <p className="text-xs text-emerald-800 dark:text-emerald-300">
                                Submit this deliverable to your Committee Chair for verification and approval.
                            </p>
                        </div>
                    </div>
                    <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={onOpenSubmitModal}
                        className="shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                    >
                        <Send className="w-3.5 h-3.5 mr-1" />
                        <span>Submit Deliverable for Review</span>
                    </Button>
                </div>
            )}
        </>
    );
});

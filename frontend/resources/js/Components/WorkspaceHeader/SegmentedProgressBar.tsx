import React, { Suspense, lazy, useState } from 'react';
import type { StatusSegmentCounts } from './types';

const StatusBreakdownTooltip = lazy(() => import('./StatusBreakdownTooltip'));

interface SegmentedProgressBarProps {
    label: string;
    percentage: number;
    segments?: StatusSegmentCounts;
}

export const SegmentedProgressBar = React.memo(function SegmentedProgressBar({
    label,
    percentage,
    segments,
}: SegmentedProgressBarProps) {
    const [showTooltip, setShowTooltip] = useState(false);

    const safePct = Math.max(0, Math.min(100, Math.round(percentage || 0)));
    const total = segments?.total ?? 0;
    const completedPct = total > 0 && segments ? (segments.completed / total) * 100 : safePct;
    const reviewPct = total > 0 && segments ? (segments.underReview / total) * 100 : 0;
    const activePct = total > 0 && segments ? (segments.inProgress / total) * 100 : 0;

    const nativeSummary = segments
        ? `Completed: ${segments.completed}, Under Review: ${segments.underReview}, In Progress: ${segments.inProgress}, To Do: ${segments.toDo} (${segments.total} ${segments.unitLabel})`
        : `${safePct}% complete`;

    return (
        <div
            className="relative group/prog"
            tabIndex={segments ? 0 : undefined}
            aria-label={`${label}: ${safePct}%`}
            title={!showTooltip ? nativeSummary : undefined}
            onMouseEnter={() => segments && setShowTooltip(true)}
            onMouseLeave={() => setShowTooltip(false)}
            onFocus={() => segments && setShowTooltip(true)}
            onBlur={() => setShowTooltip(false)}
        >
            <div className="flex items-center justify-between gap-3 text-xs leading-tight">
                <span className="font-medium text-[color:var(--muted)] shrink-0">
                    {label}
                </span>

                <div className="flex items-center gap-3 shrink-0">
                    {segments && segments.total > 0 && (
                        <div className="hidden sm:inline-flex items-center gap-2.5 text-[0.6875rem] text-[color:var(--muted)]">
                            <span className="inline-flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                <span>Completed</span>
                            </span>
                            <span className="inline-flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                                <span>Under Review</span>
                            </span>
                            <span className="inline-flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
                                <span>In Progress</span>
                            </span>
                        </div>
                    )}
                    <span className="font-semibold text-[color:var(--text)] tabular-nums">
                        {safePct}%
                    </span>
                </div>
            </div>

            <div
                className="mt-1 w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex"
                role="progressbar"
                aria-valuenow={safePct}
                aria-valuemin={0}
                aria-valuemax={100}
            >
                {completedPct > 0 && (
                    <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${completedPct}%` }}
                    />
                )}
                {reviewPct > 0 && (
                    <div
                        className="h-full bg-amber-500 transition-all duration-300"
                        style={{ width: `${reviewPct}%` }}
                    />
                )}
                {activePct > 0 && (
                    <div
                        className="h-full bg-blue-500 transition-all duration-300"
                        style={{ width: `${activePct}%` }}
                    />
                )}
            </div>

            {showTooltip && segments && (
                <Suspense fallback={null}>
                    <StatusBreakdownTooltip segments={segments} percentage={safePct} />
                </Suspense>
            )}
        </div>
    );
});

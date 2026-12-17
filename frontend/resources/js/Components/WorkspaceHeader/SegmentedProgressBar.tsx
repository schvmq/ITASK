import React, { Suspense, lazy, useState } from 'react';
import { WORKSPACE_HEADER_TOKENS } from './tokens';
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
            className={WORKSPACE_HEADER_TOKENS.progressBlock}
            tabIndex={segments ? 0 : undefined}
            aria-label={`${label}: ${safePct}%`}
            title={!showTooltip ? nativeSummary : undefined}
            onMouseEnter={() => segments && setShowTooltip(true)}
            onMouseLeave={() => setShowTooltip(false)}
            onFocus={() => segments && setShowTooltip(true)}
            onBlur={() => setShowTooltip(false)}
        >
            <div className={WORKSPACE_HEADER_TOKENS.progressHeaderRow}>
                <span className={WORKSPACE_HEADER_TOKENS.progressLabel}>
                    {label}
                </span>

                <div className={WORKSPACE_HEADER_TOKENS.progressRightGroup}>
                    {segments && segments.total > 0 && (
                        <div className={WORKSPACE_HEADER_TOKENS.progressLegend}>
                            <span className={WORKSPACE_HEADER_TOKENS.progressLegendItem}>
                                <span className={`${WORKSPACE_HEADER_TOKENS.progressLegendDot} bg-emerald-500`} />
                                <span>Completed</span>
                            </span>
                            <span className={WORKSPACE_HEADER_TOKENS.progressLegendItem}>
                                <span className={`${WORKSPACE_HEADER_TOKENS.progressLegendDot} bg-amber-500`} />
                                <span>Under Review</span>
                            </span>
                            <span className={WORKSPACE_HEADER_TOKENS.progressLegendItem}>
                                <span className={`${WORKSPACE_HEADER_TOKENS.progressLegendDot} bg-blue-500`} />
                                <span>In Progress</span>
                            </span>
                        </div>
                    )}
                    <span className={WORKSPACE_HEADER_TOKENS.progressPercentage}>
                        {safePct}%
                    </span>
                </div>
            </div>

            <div
                className={WORKSPACE_HEADER_TOKENS.progressTrack}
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

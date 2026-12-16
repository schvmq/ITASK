import React from 'react';
import type { StatusSegmentCounts } from './types';

interface StatusBreakdownTooltipProps {
    segments: StatusSegmentCounts;
    percentage: number;
}

export default function StatusBreakdownTooltip({
    segments,
    percentage,
}: StatusBreakdownTooltipProps) {
    const activeOnly = Math.max(0, segments.inProgress - (segments.returned ?? 0));

    return (
        <div
            role="tooltip"
            className="absolute right-0 bottom-full mb-2 z-50 w-56 rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-2.5 shadow-xl text-xs pointer-events-none"
        >
            <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-[color:var(--border)]">
                <span className="font-semibold text-[color:var(--text)] capitalize">
                    {segments.unitLabel} Breakdown
                </span>
                <span className="font-semibold tabular-nums text-[color:var(--text)]">
                    {percentage}%
                </span>
            </div>

            <div className="space-y-1 text-[0.6875rem]">
                <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[color:var(--muted)]">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                        <span>Completed</span>
                    </span>
                    <span className="font-semibold tabular-nums text-[color:var(--text)]">
                        {segments.completed}
                    </span>
                </div>
                <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[color:var(--muted)]">
                        <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                        <span>Under Review</span>
                    </span>
                    <span className="font-semibold tabular-nums text-[color:var(--text)]">
                        {segments.underReview}
                    </span>
                </div>
                <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[color:var(--muted)]">
                        <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                        <span>In Progress</span>
                    </span>
                    <span className="font-semibold tabular-nums text-[color:var(--text)]">
                        {activeOnly}
                    </span>
                </div>
                {(segments.returned ?? 0) > 0 && (
                    <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-[color:var(--muted)]">
                            <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" />
                            <span>Returned</span>
                        </span>
                        <span className="font-semibold tabular-nums text-[color:var(--text)]">
                            {segments.returned}
                        </span>
                    </div>
                )}
                <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[color:var(--muted)]">
                        <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-600 shrink-0" />
                        <span>To Do</span>
                    </span>
                    <span className="font-semibold tabular-nums text-[color:var(--text)]">
                        {segments.toDo}
                    </span>
                </div>
            </div>

            <div className="mt-1.5 pt-1 border-t border-[color:var(--border)] flex items-center justify-between text-[0.6875rem] text-[color:var(--muted)]">
                <span>Total {segments.unitLabel}</span>
                <span className="font-semibold tabular-nums text-[color:var(--text)]">
                    {segments.total}
                </span>
            </div>
        </div>
    );
}

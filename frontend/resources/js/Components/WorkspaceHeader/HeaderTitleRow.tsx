import React from 'react';
import type { WorkspaceHeaderBadge } from './types';

interface HeaderTitleRowProps {
    title: string;
    badge?: WorkspaceHeaderBadge | null;
    primaryAction?: React.ReactNode;
    overflowMenu?: React.ReactNode;
}

export const HeaderTitleRow = React.memo(function HeaderTitleRow({
    title,
    badge,
    primaryAction,
    overflowMenu,
}: HeaderTitleRowProps) {
    return (
        <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
                <h1
                    title={title}
                    className="text-lg sm:text-[1.25rem] font-bold tracking-tight text-[color:var(--text)] leading-tight truncate"
                >
                    {title}
                </h1>
                {badge && (
                    <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold border shrink-0 ${badge.pillClassName}`}
                    >
                        {badge.dotClassName && (
                            <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClassName}`} />
                        )}
                        <span>{badge.label}</span>
                    </span>
                )}
            </div>

            {(primaryAction || overflowMenu) && (
                <div className="flex items-center gap-1.5 shrink-0">
                    {primaryAction}
                    {overflowMenu}
                </div>
            )}
        </div>
    );
});

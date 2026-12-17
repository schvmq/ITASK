import React from 'react';
import { WORKSPACE_HEADER_TOKENS } from './tokens';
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
        <div className={WORKSPACE_HEADER_TOKENS.titleRow}>
            <div className={WORKSPACE_HEADER_TOKENS.titleGroup}>
                <h1 title={title} className={WORKSPACE_HEADER_TOKENS.titleText}>
                    {title}
                </h1>
                {badge && (
                    <span
                        className={`${WORKSPACE_HEADER_TOKENS.statusPill} ${badge.pillClassName}`}
                    >
                        {badge.dotClassName && (
                            <span
                                className={`${WORKSPACE_HEADER_TOKENS.statusDot} ${badge.dotClassName}`}
                            />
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

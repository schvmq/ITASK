import React from 'react';
import type { WorkspaceHeaderPropertyItem } from './types';

interface HeaderPropertyProps {
    item: WorkspaceHeaderPropertyItem;
}

export const HeaderProperty = React.memo(function HeaderProperty({ item }: HeaderPropertyProps) {
    const Icon = item.icon;
    const tooltip = item.title ?? (typeof item.value === 'string' || typeof item.value === 'number' ? String(item.value) : undefined);

    return (
        <div className="flex items-center gap-1.5 min-w-0 leading-tight">
            <Icon className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
            <span className="text-xs font-normal text-[color:var(--muted)] shrink-0 w-[104px] sm:w-[112px] truncate">
                {item.label}
            </span>
            <div
                title={tooltip}
                className="text-xs font-semibold text-[color:var(--text)] min-w-0 truncate"
            >
                {item.value}
            </div>
        </div>
    );
});

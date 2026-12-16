import React from 'react';
import { WORKSPACE_HEADER_TOKENS } from './tokens';
import type { WorkspaceHeaderPropertyItem } from './types';

interface HeaderPropertyProps {
    item: WorkspaceHeaderPropertyItem;
}

export const HeaderProperty = React.memo(function HeaderProperty({ item }: HeaderPropertyProps) {
    const Icon = item.icon;
    const tooltip =
        item.title ??
        (typeof item.value === 'string' || typeof item.value === 'number'
            ? String(item.value)
            : undefined);

    return (
        <div className={WORKSPACE_HEADER_TOKENS.propertyRow}>
            <span className={WORKSPACE_HEADER_TOKENS.propertyLabelGroup}>
                <Icon className={WORKSPACE_HEADER_TOKENS.propertyIcon} />
                <span className={WORKSPACE_HEADER_TOKENS.propertyLabel}>
                    {item.label}
                </span>
            </span>
            <div title={tooltip} className={WORKSPACE_HEADER_TOKENS.propertyValue}>
                {item.value}
            </div>
        </div>
    );
});

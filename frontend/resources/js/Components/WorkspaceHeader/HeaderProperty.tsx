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

    const rowClass = item.multiline
        ? WORKSPACE_HEADER_TOKENS.propertyRowMultiline
        : WORKSPACE_HEADER_TOKENS.propertyRow;
    const labelGroupClass = item.multiline
        ? WORKSPACE_HEADER_TOKENS.propertyLabelGroupMultiline
        : WORKSPACE_HEADER_TOKENS.propertyLabelGroup;
    const valueClass = item.multiline
        ? WORKSPACE_HEADER_TOKENS.propertyValueMultiline
        : WORKSPACE_HEADER_TOKENS.propertyValue;

    return (
        <div className={rowClass}>
            <span className={labelGroupClass}>
                <Icon className={WORKSPACE_HEADER_TOKENS.propertyIcon} />
                <span className={WORKSPACE_HEADER_TOKENS.propertyLabel}>
                    {item.label}
                </span>
            </span>
            <div title={tooltip} className={valueClass}>
                {item.value}
            </div>
        </div>
    );
});

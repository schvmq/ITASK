import React from 'react';
import { HeaderProperty } from './HeaderProperty';
import { WORKSPACE_HEADER_TOKENS } from './tokens';
import type { WorkspaceHeaderPropertyItem } from './types';

interface HeaderPropertiesProps {
    properties: WorkspaceHeaderPropertyItem[];
    description?: string | null;
}

export const HeaderProperties = React.memo(function HeaderProperties({
    properties,
    description,
}: HeaderPropertiesProps) {
    if (properties.length === 0 && !description) {
        return null;
    }

    const gridClass =
        properties.length === 3 || properties.length >= 5
            ? WORKSPACE_HEADER_TOKENS.propertiesGridThreeCol
            : WORKSPACE_HEADER_TOKENS.propertiesGridTwoCol;

    return (
        <div className={WORKSPACE_HEADER_TOKENS.propertiesBlock}>
            {properties.length > 0 && (
                <div className={gridClass}>
                    {properties.map((item) => (
                        <HeaderProperty key={item.key} item={item} />
                    ))}
                </div>
            )}

            {description && (
                <p title={description} className={WORKSPACE_HEADER_TOKENS.description}>
                    {description}
                </p>
            )}
        </div>
    );
});

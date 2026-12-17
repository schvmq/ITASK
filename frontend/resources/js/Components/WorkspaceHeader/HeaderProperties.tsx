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

    const hasExplicitColumns = properties.some((item) => item.column !== undefined);
    const leftItems = hasExplicitColumns
        ? properties.filter((item) => item.column !== 'right')
        : properties.filter((_, idx) => idx % 2 === 0);
    const rightItems = hasExplicitColumns
        ? properties.filter((item) => item.column === 'right')
        : properties.filter((_, idx) => idx % 2 === 1);

    return (
        <div className={WORKSPACE_HEADER_TOKENS.propertiesBlock}>
            {properties.length > 0 && (
                <div className={WORKSPACE_HEADER_TOKENS.propertiesGrid}>
                    <div className={WORKSPACE_HEADER_TOKENS.propertyColumn}>
                        {leftItems.map((item) => (
                            <HeaderProperty key={item.key} item={item} />
                        ))}
                    </div>
                    {rightItems.length > 0 && (
                        <div className={WORKSPACE_HEADER_TOKENS.propertyColumn}>
                            {rightItems.map((item) => (
                                <HeaderProperty key={item.key} item={item} />
                            ))}
                        </div>
                    )}
                </div>
            )}

            {description && (
                <p title={description} className={WORKSPACE_HEADER_TOKENS.descriptionFallback}>
                    {description}
                </p>
            )}
        </div>
    );
});

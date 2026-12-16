import React from 'react';
import { HeaderProperty } from './HeaderProperty';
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

    return (
        <div className="space-y-1">
            {properties.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-0.5 max-w-5xl">
                    {properties.map((item) => (
                        <HeaderProperty key={item.key} item={item} />
                    ))}
                </div>
            )}

            {description && (
                <p
                    title={description}
                    className="text-xs font-normal text-[color:var(--muted)] truncate max-w-5xl leading-snug"
                >
                    {description}
                </p>
            )}
        </div>
    );
});

import React from 'react';
import { HeaderTitleRow } from './HeaderTitleRow';
import { HeaderProperties } from './HeaderProperties';
import { SegmentedProgressBar } from './SegmentedProgressBar';
import { HeaderTabs } from './HeaderTabs';
import { WORKSPACE_HEADER_TOKENS } from './tokens';
import type { WorkspaceHeaderProps } from './types';

export const WorkspaceHeader = React.memo(function WorkspaceHeader({
    title,
    badge,
    primaryAction,
    overflowMenu,
    topBanners,
    properties,
    description,
    progress,
    tabs,
    activeTab,
    onSelectTab,
}: WorkspaceHeaderProps) {
    const hasTabs = Boolean(tabs && tabs.length > 0 && activeTab && onSelectTab);

    return (
        <header className={WORKSPACE_HEADER_TOKENS.shell}>
            <div
                className={
                    hasTabs
                        ? WORKSPACE_HEADER_TOKENS.outerWithTabs
                        : WORKSPACE_HEADER_TOKENS.outerNoTabs
                }
            >
                {topBanners}

                <HeaderTitleRow
                    title={title}
                    badge={badge}
                    primaryAction={primaryAction}
                    overflowMenu={overflowMenu}
                />

                <HeaderProperties properties={properties} description={description} />

                <SegmentedProgressBar
                    label={progress.label}
                    percentage={progress.percentage}
                    segments={progress.segments}
                />

                {hasTabs && tabs && activeTab && onSelectTab && (
                    <HeaderTabs
                        tabs={tabs}
                        activeTab={activeTab}
                        onSelectTab={onSelectTab}
                    />
                )}
            </div>
        </header>
    );
});

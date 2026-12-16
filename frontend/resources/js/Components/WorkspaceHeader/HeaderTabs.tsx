import React from 'react';
import { WORKSPACE_HEADER_TOKENS } from './tokens';
import type { WorkspaceHeaderTabItem } from './types';

interface HeaderTabsProps {
    tabs: WorkspaceHeaderTabItem[];
    activeTab: string;
    onSelectTab: (key: string) => void;
}

export const HeaderTabs = React.memo(function HeaderTabs({
    tabs,
    activeTab,
    onSelectTab,
}: HeaderTabsProps) {
    return (
        <div className={WORKSPACE_HEADER_TOKENS.tabsWrapper}>
            <nav
                aria-label="Workspace tabs"
                className={WORKSPACE_HEADER_TOKENS.tabsNav}
            >
                {tabs.map((tab) => {
                    const isActive = activeTab === tab.key;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => onSelectTab(tab.key)}
                            className={`${WORKSPACE_HEADER_TOKENS.tabButtonBase} ${
                                isActive
                                    ? WORKSPACE_HEADER_TOKENS.tabButtonActive
                                    : WORKSPACE_HEADER_TOKENS.tabButtonInactive
                            }`}
                        >
                            <span>{tab.label}</span>
                            {tab.count !== undefined && (
                                <span
                                    className={`${WORKSPACE_HEADER_TOKENS.tabBadgeBase} ${
                                        isActive
                                            ? WORKSPACE_HEADER_TOKENS.tabBadgeActive
                                            : WORKSPACE_HEADER_TOKENS.tabBadgeInactive
                                    }`}
                                >
                                    {tab.count}
                                </span>
                            )}
                        </button>
                    );
                })}
            </nav>
        </div>
    );
});

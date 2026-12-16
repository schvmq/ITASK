import React from 'react';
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
        <div className="border-t border-[color:var(--border)]/70 mt-0.5">
            <nav
                aria-label="Workspace tabs"
                className="flex items-center gap-1 overflow-x-auto"
            >
                {tabs.map((tab) => {
                    const isActive = activeTab === tab.key;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => onSelectTab(tab.key)}
                            className={`py-1 px-2.5 text-xs sm:text-[0.8125rem] border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                                isActive
                                    ? 'border-[color:var(--primary)] text-[color:var(--primary)] font-semibold'
                                    : 'border-transparent text-[color:var(--muted)] hover:text-[color:var(--text)] font-medium'
                            }`}
                        >
                            <span>{tab.label}</span>
                            {tab.count !== undefined && (
                                <span
                                    className={`text-[0.6875rem] font-semibold px-1.5 py-0 rounded-full border tabular-nums ${
                                        isActive
                                            ? 'bg-orange-50 dark:bg-orange-950/40 text-[color:var(--primary)] border-orange-200 dark:border-orange-800/50'
                                            : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)] border-[color:var(--border)]'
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

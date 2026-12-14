import React, { useId, useRef } from 'react';
import { motion } from 'motion/react';
import { SPRING_UI } from '@/animations';

export interface TabItem<T extends string = string> {
    id: T;
    label: string;
    count?: number;
    icon?: React.ComponentType<{ className?: string }>;
}

export interface TabsProps<T extends string = string> {
    tabs: TabItem<T>[];
    activeTab: T;
    onChange: (tabId: T) => void;
    className?: string;
    layoutId?: string;
}

export function Tabs<T extends string = string>({
    tabs,
    activeTab,
    onChange,
    className = '',
    layoutId,
}: TabsProps<T>) {
    const listRef = useRef<HTMLDivElement>(null);
    const generatedId = useId();
    const activeIndicatorId = layoutId ?? `itask-tabs-${generatedId}`;

    const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            const nextIdx = (index + 1) % tabs.length;
            onChange(tabs[nextIdx].id);
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            const prevIdx = (index - 1 + tabs.length) % tabs.length;
            onChange(tabs[prevIdx].id);
        } else if (e.key === 'Home') {
            e.preventDefault();
            onChange(tabs[0].id);
        } else if (e.key === 'End') {
            e.preventDefault();
            onChange(tabs[tabs.length - 1].id);
        }
    };

    return (
        <div
            ref={listRef}
            role="tablist"
            className={`bg-[color:var(--surface)] border border-[color:var(--border)] shadow-[var(--shadow-2xs)] rounded-full inline-flex items-center gap-1 p-1 overflow-x-auto ${className}`}
        >
            {tabs.map((tab, idx) => {
                const isActive = tab.id === activeTab;
                const Icon = tab.icon;

                return (
                    <button
                        key={tab.id}
                        role="tab"
                        id={`tab-${tab.id}`}
                        aria-selected={isActive}
                        aria-controls={`panel-${tab.id}`}
                        tabIndex={isActive ? 0 : -1}
                        onClick={() => onChange(tab.id)}
                        onKeyDown={(e) => handleKeyDown(e, idx)}
                        type="button"
                        className={`relative flex items-center gap-2 px-4 min-h-[40px] sm:min-h-[36px] rounded-full text-[0.8125rem] font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer select-none focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-2 ${
                            isActive
                                ? 'text-white dark:text-[#16130F] font-semibold'
                                : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                        }`}
                    >
                        {isActive && (
                            <motion.span
                                layoutId={activeIndicatorId}
                                transition={SPRING_UI}
                                aria-hidden="true"
                                className="absolute inset-0 rounded-full bg-[#0F171E] dark:bg-[#F3F4F6] pointer-events-none"
                            />
                        )}
                        {Icon && <Icon className="relative z-10 w-4 h-4 shrink-0" />}
                        <span className="relative z-10">{tab.label}</span>
                        {tab.count !== undefined && (
                            <span
                                className={`relative z-10 px-1.5 py-0.5 rounded-full text-[0.6875rem] font-mono tabular-nums font-semibold leading-none ${
                                    isActive
                                        ? 'bg-[color:var(--primary)] text-[color:var(--primary-btn-text)]'
                                        : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)]'
                                }`}
                            >
                                {tab.count}
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    );
}

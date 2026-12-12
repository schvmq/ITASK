import React, { useEffect, useState } from 'react';
import { Head } from '@inertiajs/react';
import { Settings as SettingsIcon, Sparkles, User as UserIcon } from 'lucide-react';
import { AppLayout } from '@/Layouts/AppLayout';
import { ProfileResumeSummary, SkillProfileData } from '@/types/skills';
import {
    AccountInfo,
    AccountProfilePanel,
} from '@/Components/Profile/AccountProfilePanel';
import { UnifiedSkillsEligibilityPanel } from '@/Components/Profile/UnifiedSkillsEligibilityPanel';
import { SettingsPanel } from '@/Components/Profile/SettingsPanel';

export type ProfileSettingsTab = 'account' | 'skills' | 'settings';

export interface UnifiedSkillsEligibilityProps extends SkillProfileData {
    account?: AccountInfo;
    profile: ProfileResumeSummary;
    ollamaActive: boolean;
    defaultTab?: ProfileSettingsTab;
}

function resolveInitialTab(defaultTab: ProfileSettingsTab): ProfileSettingsTab {
    if (typeof window !== 'undefined') {
        const param = new URLSearchParams(window.location.search).get('tab');
        if (param === 'account') {
            return 'account';
        }
        if (param === 'skills' || param === 'eligibility') {
            return 'skills';
        }
        if (param === 'settings') {
            return 'settings';
        }
    }
    return defaultTab;
}

/**
 * Unified Profile & Settings workspace combining Account Profile,
 * Category-Paginated Skills & CV, and Functional Settings.
 */
export function SkillsEligibilityWorkspace({
    account,
    categories = [],
    total_skills = 18,
    rated_count = 0,
    is_completed = false,
    profile,
    ollamaActive,
    defaultTab = 'account',
}: UnifiedSkillsEligibilityProps) {
    const [activeTab, setActiveTab] = useState<ProfileSettingsTab>(() =>
        resolveInitialTab(defaultTab)
    );
    const [liveRatedCount, setLiveRatedCount] = useState(rated_count);
    const [liveTotalSkills, setLiveTotalSkills] = useState(total_skills);

    useEffect(() => {
        setActiveTab(resolveInitialTab(defaultTab));
    }, [defaultTab]);

    const handleTabChange = (tab: ProfileSettingsTab) => {
        setActiveTab(tab);
        if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.set('tab', tab);
            window.history.replaceState({}, '', url.toString());
        }
    };

    const skillsComplete = liveTotalSkills > 0 && liveRatedCount >= liveTotalSkills;
    const isAdmin = Boolean(account?.is_admin);
    const pageTitle = activeTab === 'settings' ? 'Settings' : 'Profile';

    return (
        <AppLayout
            hidePageHeadingBanner={true}
            hideNavigationChrome={true}
        >
            <Head title={`${pageTitle} - ITASK`} />

            <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-2 pb-6 space-y-5">
                {/* Clean Tab Switcher Bar */}
                <div className="flex items-center justify-between gap-4 pb-3 border-b border-[color:var(--border)]">
                    <div
                        role="tablist"
                        aria-label="Profile and settings sections"
                        className="inline-flex p-1 rounded-xl bg-[color:var(--soft-surface)] border border-[color:var(--border)]"
                    >
                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'account'}
                            onClick={() => handleTabChange('account')}
                            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                activeTab === 'account'
                                    ? 'bg-[color:var(--card)] text-[color:var(--text)] shadow-xs border border-[color:var(--border)]'
                                    : 'text-[color:var(--muted)] hover:text-[color:var(--text)] border border-transparent'
                            }`}
                        >
                            <UserIcon className="w-3.5 h-3.5 text-[color:var(--primary)]" />
                            <span>Account</span>
                        </button>

                        {!isAdmin && (
                            <button
                                type="button"
                                role="tab"
                                aria-selected={activeTab === 'skills'}
                                onClick={() => handleTabChange('skills')}
                                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                    activeTab === 'skills'
                                        ? 'bg-[color:var(--card)] text-[color:var(--text)] shadow-xs border border-[color:var(--border)]'
                                        : 'text-[color:var(--muted)] hover:text-[color:var(--text)] border border-transparent'
                                }`}
                            >
                                <Sparkles className="w-3.5 h-3.5 text-[color:var(--primary)]" />
                                <span>Skills &amp; Eligibility</span>
                                <span
                                    className={`px-1.5 py-0.5 rounded-full text-[0.6875rem] font-semibold tabular-nums ${
                                        skillsComplete
                                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                            : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)]'
                                    }`}
                                >
                                    {liveRatedCount}/{liveTotalSkills}
                                </span>
                            </button>
                        )}

                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'settings'}
                            onClick={() => handleTabChange('settings')}
                            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                activeTab === 'settings'
                                    ? 'bg-[color:var(--card)] text-[color:var(--text)] shadow-xs border border-[color:var(--border)]'
                                    : 'text-[color:var(--muted)] hover:text-[color:var(--text)] border border-transparent'
                            }`}
                        >
                            <SettingsIcon className="w-3.5 h-3.5 text-[color:var(--primary)]" />
                            <span>Settings</span>
                        </button>
                    </div>
                </div>

                {activeTab === 'account' && <AccountProfilePanel account={account} />}
                {activeTab === 'skills' && !isAdmin && (
                    <UnifiedSkillsEligibilityPanel
                        categories={categories}
                        total_skills={total_skills}
                        rated_count={rated_count}
                        is_completed={is_completed}
                        profile={profile}
                        ollamaActive={ollamaActive}
                        onProgressChange={(rated, total) => {
                            setLiveRatedCount(rated);
                            setLiveTotalSkills(total);
                        }}
                    />
                )}
                {activeTab === 'settings' && <SettingsPanel account={account} />}
            </div>
        </AppLayout>
    );
}

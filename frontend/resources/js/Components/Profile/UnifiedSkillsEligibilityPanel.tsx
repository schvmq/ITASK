import React, { useMemo, useState } from 'react';
import { usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    CheckCircle2,
    Loader2,
    RefreshCw,
    Save,
    Sparkles,
} from 'lucide-react';
import { ProfileResumeSummary, SkillProfileData } from '@/types/skills';
import { SkillRatingCard } from '@/Components/Skills/SkillRatingCard';
import { SelfAssessmentNotice } from '@/Components/Skills/SelfAssessmentNotice';
import { CvUploadCard } from '@/Components/Profile/CvUploadCard';
import { Button } from '@/Components/Button';
import { PageProps } from '@/types';
import { GlobalSpinner } from '@/lib/loading';

interface UnifiedSkillsEligibilityPanelProps
    extends Pick<
        SkillProfileData,
        'categories' | 'total_skills' | 'rated_count' | 'is_completed'
    > {
    profile: ProfileResumeSummary;
    ollamaActive: boolean;
    onProgressChange?: (ratedCount: number, totalSkills: number) => void;
}

/**
 * Pure 18-skill profile workspace: users rate the 18 standardized competencies once
 * and may optionally upload a CV attachment via CvUploadCard.
 */
export function UnifiedSkillsEligibilityPanel({
    categories = [],
    total_skills = 18,
    profile: initialProfile,
    ollamaActive,
    onProgressChange,
}: UnifiedSkillsEligibilityPanelProps) {
    const { props } = usePage<PageProps>();
    const currentUserId = props.auth?.user?.id;

    // 1. Standardized 18 Skill Ratings (0-4)
    const [ratingsMap, setRatingsMap] = useState<Record<number, number | null>>(() => {
        const initial: Record<number, number | null> = {};
        categories.forEach((cat) => {
            cat.skills.forEach((skill) => {
                initial[skill.id] = skill.user_rating;
            });
        });
        return initial;
    });

    const [originalRatings, setOriginalRatings] = useState<Record<number, number | null>>(() => {
        const initial: Record<number, number | null> = {};
        categories.forEach((cat) => {
            cat.skills.forEach((skill) => {
                initial[skill.id] = skill.user_rating;
            });
        });
        return initial;
    });

    // 2. Optional CV profile summary
    const [profile, setProfile] = useState<ProfileResumeSummary>(initialProfile);

    const [isSaving, setIsSaving] = useState(false);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const currentRatedCount = Object.values(ratingsMap).filter(
        (val) => val !== null && val !== undefined
    ).length;
    const isSkillsComplete = total_skills > 0 && currentRatedCount >= total_skills;
    const progressPercentage =
        total_skills > 0 ? Math.round((currentRatedCount / total_skills) * 100) : 0;

    const hasUnsavedSkillChanges = useMemo(() => {
        return Object.keys(ratingsMap).some((idStr) => {
            const id = Number(idStr);
            return ratingsMap[id] !== originalRatings[id];
        });
    }, [ratingsMap, originalRatings]);

    const handleRatingChange = (skillId: number, rating: number | null) => {
        setRatingsMap((prev) => {
            const next = { ...prev, [skillId]: rating };
            if (onProgressChange) {
                const count = Object.values(next).filter(
                    (val) => val !== null && val !== undefined
                ).length;
                onProgressChange(count, total_skills);
            }
            return next;
        });
        setStatusMessage(null);
        setErrorMessage(null);
    };

    const handleResetRatings = () => {
        setRatingsMap({ ...originalRatings });
        if (onProgressChange) {
            const count = Object.values(originalRatings).filter(
                (val) => val !== null && val !== undefined
            ).length;
            onProgressChange(count, total_skills);
        }
        setStatusMessage(null);
        setErrorMessage(null);
    };

    const handleSaveAll = async () => {
        setIsSaving(true);
        setStatusMessage(null);
        setErrorMessage(null);

        const skillPayload = Object.entries(ratingsMap).map(([skillId, rating]) => ({
            skill_id: Number(skillId),
            rating: rating !== undefined ? rating : null,
        }));

        try {
            await GlobalSpinner.wrap(
                axios.post('/profile/skills', { ratings: skillPayload }),
                'Saving skill profile...'
            );
            setOriginalRatings({ ...ratingsMap });
            setStatusMessage(
                '18-skill competency ratings saved. These ratings power deterministic task recommendations.'
            );
        } catch (err: any) {
            setErrorMessage(
                err.response?.data?.message ||
                    (err.response?.data?.errors
                        ? Object.values(err.response.data.errors).flat().join(' ')
                        : null) ||
                    err.message ||
                    'Failed to save skill ratings.'
            );
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="space-y-6 pb-10">
            {/* Top Summary & Save Bar */}
            <div className="p-4 sm:p-5 rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-[color:var(--text)]">
                            Skill Assessment Progress
                        </span>
                        <span className="text-xs text-[color:var(--muted)] tabular-nums">
                            ({currentRatedCount} of {total_skills} rated)
                        </span>
                        {isSkillsComplete ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                <CheckCircle2 className="w-3 h-3" />
                                Complete
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)]">
                                {total_skills - currentRatedCount} remaining
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-[color:var(--primary)] mr-1">
                            {progressPercentage}%
                        </span>
                        {hasUnsavedSkillChanges && (
                            <button
                                type="button"
                                onClick={handleResetRatings}
                                disabled={isSaving}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] text-xs font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                            >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>Reset</span>
                            </button>
                        )}
                        <Button
                            type="button"
                            onClick={handleSaveAll}
                            disabled={isSaving}
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 min-h-[44px] text-xs font-semibold bg-[color:var(--primary)] text-white hover:opacity-90 rounded-lg cursor-pointer transition-colors"
                        >
                            {isSaving ? (
                                <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>Saving...</span>
                                </>
                            ) : (
                                <>
                                    <Save className="w-3.5 h-3.5" />
                                    <span>Save Skills &amp; Eligibility</span>
                                </>
                            )}
                        </Button>
                    </div>
                </div>

                <div className="w-full h-2 rounded-full bg-[color:var(--soft-surface)] overflow-hidden">
                    <div
                        className="h-full bg-[color:var(--primary)] transition-all duration-300 rounded-full"
                        style={{ width: `${progressPercentage}%` }}
                    />
                </div>
            </div>

            {statusMessage && (
                <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{statusMessage}</span>
                </div>
            )}

            {errorMessage && (
                <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMessage}</span>
                </div>
            )}

            <CvUploadCard
                currentUserId={currentUserId}
                profile={profile}
                ollamaActive={ollamaActive}
                onProfileUpdated={(nextProfile) => setProfile(nextProfile)}
            />

            <SelfAssessmentNotice />

            {/* 18 Standardized Skill Ratings */}
            <div className="space-y-8">
                {categories.map((category, catIdx) => (
                    <section key={category.id} className="space-y-3.5">
                        <div className="flex items-center justify-between border-b border-[color:var(--border)] pb-2">
                            <div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[color:var(--primary)]">
                                    Category {String.fromCharCode(65 + catIdx)}
                                </span>
                                <h2 className="text-base font-bold text-[color:var(--text)]">
                                    {category.name}
                                </h2>
                            </div>
                            <span className="text-xs text-[color:var(--muted)]">
                                {category.skills.length} skills
                            </span>
                        </div>

                        <div className="space-y-3">
                            {category.skills.map((skill) => (
                                <SkillRatingCard
                                    key={skill.id}
                                    skill={skill}
                                    currentRating={ratingsMap[skill.id]}
                                    onChange={handleRatingChange}
                                    disabled={isSaving}
                                />
                            ))}
                        </div>
                    </section>
                ))}
            </div>

            {hasUnsavedSkillChanges && (
                <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-md w-full px-4">
                    <div className="p-3 rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] shadow-lg flex items-center justify-between gap-3 text-xs">
                        <span className="font-medium text-[color:var(--text)] flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-[color:var(--primary)] animate-pulse" />
                            You have unsaved skill changes.
                        </span>
                        <Button
                            type="button"
                            onClick={handleSaveAll}
                            disabled={isSaving}
                            className="px-3.5 py-1.5 min-h-[44px] text-xs font-semibold bg-[color:var(--primary)] text-white hover:opacity-90 rounded-lg cursor-pointer"
                        >
                            {isSaving ? 'Saving...' : 'Save All'}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}

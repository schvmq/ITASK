import React, { useMemo, useState } from 'react';
import { usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Info,
    Loader2,
    RefreshCw,
    Save,
    Sparkles,
} from 'lucide-react';
import { CvProfileData, PROFICIENCY_SCALE, SkillProfileData } from '@/types/skills';
import { SkillRatingCard } from '@/Components/Skills/SkillRatingCard';
import { CvUploadCard } from '@/Components/Profile/CvUploadCard';
import { Button } from '@/Components/Button';
import { PageProps } from '@/types';

interface UnifiedSkillsEligibilityPanelProps
    extends Pick<
        SkillProfileData,
        'categories' | 'total_skills' | 'rated_count' | 'is_completed'
    > {
    profile: CvProfileData;
    ollamaActive: boolean;
    onProgressChange?: (ratedCount: number, totalSkills: number) => void;
}

/**
 * Unified Skills & CV panel: users manage their optional CV attachment
 * and rate their 18 standardized institutional skills.
 */
export function UnifiedSkillsEligibilityPanel({
    categories = [],
    total_skills = 18,
    profile,
    ollamaActive,
    onProgressChange,
}: UnifiedSkillsEligibilityPanelProps) {
    const { props } = usePage<PageProps>();
    const currentUserId = props.auth?.user?.id;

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

    const [isSaving, setIsSaving] = useState(false);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [activeCategoryIndex, setActiveCategoryIndex] = useState(0);

    const safeCategoryIndex =
        categories.length > 0 ? Math.min(activeCategoryIndex, categories.length - 1) : 0;
    const activeCategory = categories[safeCategoryIndex];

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

    const handleSaveRatings = async () => {
        setIsSaving(true);
        setStatusMessage(null);
        setErrorMessage(null);

        const skillPayload = Object.entries(ratingsMap).map(([skillId, rating]) => ({
            skill_id: Number(skillId),
            rating: rating !== undefined ? rating : null,
        }));

        try {
            await axios.post('/profile/skills', { ratings: skillPayload });
            setOriginalRatings({ ...ratingsMap });
            setStatusMessage(
                'Skill ratings saved. Your ratings power committee and task recommendations.'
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
        <div className="space-y-4 pb-10">
            {/* 1. Unified Overview & Optional CV Card */}
            <div className="p-4 sm:p-5 rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card)] space-y-4">
                <div className="space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-[color:var(--text)]">
                                Skill Assessment Progress
                            </span>
                            <span className="text-xs text-slate-600 dark:text-slate-300">
                                ({currentRatedCount} of {total_skills} rated)
                            </span>
                            {isSkillsComplete ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Complete
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)]">
                                    {total_skills - currentRatedCount} remaining
                                </span>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-[color:var(--primary)] mr-1">
                                {progressPercentage}%
                            </span>
                            {hasUnsavedSkillChanges && (
                                <button
                                    type="button"
                                    onClick={handleResetRatings}
                                    disabled={isSaving}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    <RefreshCw className="w-3.5 h-3.5" />
                                    <span>Reset</span>
                                </button>
                            )}
                            <Button
                                type="button"
                                size="sm"
                                onClick={handleSaveRatings}
                                disabled={isSaving || !hasUnsavedSkillChanges}
                                className="inline-flex items-center gap-1.5 cursor-pointer"
                            >
                                {isSaving ? (
                                    <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        <span>Saving...</span>
                                    </>
                                ) : (
                                    <>
                                        <Save className="w-3.5 h-3.5" />
                                        <span>Save Skill Ratings</span>
                                    </>
                                )}
                            </Button>
                        </div>
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-[color:var(--soft-surface)] overflow-hidden">
                        <div
                            className="h-full bg-[color:var(--primary)] transition-all duration-300 rounded-full"
                            style={{ width: `${progressPercentage}%` }}
                        />
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                        <Info className="w-3.5 h-3.5 shrink-0 text-[color:var(--primary)]" />
                        <span>
                            Self-reported ratings support authorized task assignment decisions and can be updated at any time.
                        </span>
                    </p>
                </div>

                <CvUploadCard
                    userId={currentUserId}
                    initialProfile={profile}
                    ollamaActive={ollamaActive}
                    embedded
                />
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

            {/* 2. Category-Paginated 18-Skill Assessment Card */}
            {categories.length > 0 && activeCategory && (
                <section className="rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] overflow-hidden">
                    {/* Category Page Stepper */}
                    <div className="p-4 sm:px-5 border-b border-[color:var(--border)] bg-[color:var(--soft-surface)]/40 space-y-3">
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Skill categories">
                            {categories.map((cat, idx) => {
                                const catRated = cat.skills.filter(
                                    (s) => ratingsMap[s.id] !== null && ratingsMap[s.id] !== undefined
                                ).length;
                                const catTotal = cat.skills.length;
                                const isCurrent = idx === safeCategoryIndex;
                                const isCatDone = catTotal > 0 && catRated >= catTotal;
                                const letter = String.fromCharCode(65 + idx);
                                return (
                                    <button
                                        key={cat.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={isCurrent}
                                        onClick={() => setActiveCategoryIndex(idx)}
                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                                            isCurrent
                                                ? 'bg-[color:var(--card)] text-[color:var(--text)] border-[color:var(--primary)] shadow-xs'
                                                : 'bg-transparent text-[color:var(--muted)] border-transparent hover:bg-[color:var(--card)]/70 hover:text-[color:var(--text)]'
                                        }`}
                                    >
                                        <span>
                                            {letter}. {cat.name}
                                        </span>
                                        <span
                                            className={`px-1.5 py-0.5 rounded-full text-[0.6875rem] font-semibold ${
                                                isCatDone
                                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                                    : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)]'
                                            }`}
                                        >
                                            {catRated}/{catTotal}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-0.5">
                            <div>
                                <span className="text-xs font-bold uppercase tracking-wider text-[color:var(--primary)]">
                                    Category {String.fromCharCode(65 + safeCategoryIndex)} · Page {safeCategoryIndex + 1} of {categories.length}
                                </span>
                                <h2 className="text-base font-bold text-[color:var(--text)]">
                                    {activeCategory.name}
                                </h2>
                            </div>
                            <span className="text-xs text-[color:var(--muted)] shrink-0">
                                {activeCategory.skills.length} skills
                            </span>
                        </div>

                        {/* Single Shared Rating Scale Legend (avoids repeating under every skill row) */}
                        <div className="pt-2.5 border-t border-[color:var(--border)] grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                            {(['0', '1', '2', '3', '4'] as const).map((key) => {
                                const level = PROFICIENCY_SCALE[key];
                                return (
                                    <p key={key} className="leading-snug">
                                        <span className="font-semibold text-[color:var(--text)]">
                                            {key} {level.label}:
                                        </span>{' '}
                                        {level.description}
                                    </p>
                                );
                            })}
                        </div>
                    </div>

                    {/* Flat Divided Skill Rows for Active Category */}
                    <div className="px-5 sm:px-6 divide-y divide-[color:var(--border)]">
                        {activeCategory.skills.map((skill) => (
                            <SkillRatingCard
                                key={skill.id}
                                skill={skill}
                                currentRating={ratingsMap[skill.id]}
                                onChange={handleRatingChange}
                                disabled={isSaving}
                                flat
                                showLevelDescription={false}
                            />
                        ))}
                    </div>

                    {/* Category Pagination Footer */}
                    <div className="px-5 sm:px-6 py-3.5 border-t border-[color:var(--border)] bg-[color:var(--soft-surface)]/30 flex flex-wrap items-center justify-between gap-3">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setActiveCategoryIndex((i) => Math.max(0, i - 1))}
                            disabled={safeCategoryIndex === 0}
                        >
                            <ChevronLeft className="w-4 h-4 mr-1" />
                            Previous Category
                        </Button>

                        <div className="flex items-center gap-2">
                            {hasUnsavedSkillChanges && (
                                <Button
                                    type="button"
                                    onClick={handleSaveRatings}
                                    disabled={isSaving}
                                >
                                    <Save className="w-3.5 h-3.5 mr-1.5" />
                                    {isSaving ? 'Saving...' : 'Save Ratings'}
                                </Button>
                            )}
                            <Button
                                type="button"
                                variant={safeCategoryIndex === categories.length - 1 ? 'secondary' : 'primary'}
                                onClick={() =>
                                    setActiveCategoryIndex((i) =>
                                        Math.min(categories.length - 1, i + 1)
                                    )
                                }
                                disabled={safeCategoryIndex === categories.length - 1}
                            >
                                Next Category
                                <ChevronRight className="w-4 h-4 ml-1" />
                            </Button>
                        </div>
                    </div>
                </section>
            )}

            {hasUnsavedSkillChanges && (
                <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-md w-full px-4">
                    <div className="p-3 rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] shadow-lg flex items-center justify-between gap-3 text-xs">
                        <span className="font-medium text-[color:var(--text)] flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-[color:var(--primary)] animate-pulse" />
                            You have unsaved skill changes.
                        </span>
                        <Button
                            type="button"
                            onClick={handleSaveRatings}
                            disabled={isSaving}
                            className="px-3.5 py-1.5 min-h-[40px] text-xs font-semibold bg-[color:var(--primary)] text-white hover:opacity-90 rounded-lg cursor-pointer"
                        >
                            {isSaving ? 'Saving...' : 'Save All'}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}

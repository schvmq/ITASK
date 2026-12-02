import React, { useMemo, useRef, useState } from 'react';
import { usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertCircle,
    Award,
    CheckCircle2,
    FileCheck,
    FileText,
    Loader2,
    Plus,
    RefreshCw,
    Save,
    Sparkles,
    UploadCloud,
    X,
} from 'lucide-react';
import { SkillProfileData } from '@/types/skills';
import { SkillRatingCard } from '@/Components/Skills/SkillRatingCard';
import { SelfAssessmentNotice } from '@/Components/Skills/SelfAssessmentNotice';
import { Button } from '@/Components/Button';
import { Input } from '@/Components/Input';
import { Label } from '@/Components/Label';
import { deriveDomainRatingsFromSkills } from '@/lib/skillDomainMapping';
import { PageProps } from '@/types';
import {
    FrameworkData,
    ProfileData,
} from '@/Components/Profile/EligibilityStrengthsPanel';

interface UnifiedSkillsEligibilityPanelProps
    extends Pick<
        SkillProfileData,
        'categories' | 'total_skills' | 'rated_count' | 'is_completed'
    > {
    profile: ProfileData;
    framework: FrameworkData;
    ollamaActive: boolean;
    onProgressChange?: (ratedCount: number, totalSkills: number) => void;
}

const MAX_CV_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_CV_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.docx', '.txt'];

function extractSelfEnteredCertifications(profile: ProfileData): string[] {
    const cvSet = new Set(
        (profile.cv_certifications ?? []).map((item) => item.trim().toLowerCase())
    );
    return (profile.certifications ?? []).filter(
        (item) => !cvSet.has(item.trim().toLowerCase())
    );
}

/**
 * Unified Skills & Eligibility panel: users rate their 18 standardized skills once,
 * set availability/leadership/preferences/certifications, and optionally attach a CV.
 */
export function UnifiedSkillsEligibilityPanel({
    categories = [],
    total_skills = 18,
    profile: initialProfile,
    framework,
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

    // 2. Eligibility & Availability metadata
    const [profile, setProfile] = useState<ProfileData>(initialProfile);
    const [preferredCategories, setPreferredCategories] = useState<string[]>(
        () => initialProfile.preferred_task_categories ?? []
    );
    const [certifications, setCertifications] = useState<string[]>(() =>
        extractSelfEnteredCertifications(initialProfile)
    );
    const [certInput, setCertInput] = useState('');
    const [leadershipReadiness, setLeadershipReadiness] = useState<string>(
        () =>
            initialProfile.leadership_readiness ||
            framework.leadership_options?.[1] ||
            'Co-Lead / Active Contributor'
    );
    const [availabilityHours, setAvailabilityHours] = useState<string>(
        () =>
            initialProfile.availability_hours ||
            framework.availability_options?.[1] ||
            '3-5 hrs/week'
    );
    const [deliberationNotes, setDeliberationNotes] = useState<string>(
        () => initialProfile.deliberation_notes ?? ''
    );

    const [isSaving, setIsSaving] = useState(false);
    const [isUploadingCv, setIsUploadingCv] = useState(false);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const cvInputRef = useRef<HTMLInputElement | null>(null);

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

    const toggleCategory = (cat: string) => {
        setPreferredCategories((prev) =>
            prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat]
        );
        setStatusMessage(null);
    };

    const handleAddCertification = () => {
        const trimmed = certInput.trim();
        if (!trimmed) return;
        if (!certifications.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
            setCertifications((prev) => [...prev, trimmed]);
        }
        setCertInput('');
        setStatusMessage(null);
    };

    const handleRemoveCertification = (target: string) => {
        setCertifications((prev) => prev.filter((item) => item !== target));
        setStatusMessage(null);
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

        const derivedStrengths = deriveDomainRatingsFromSkills(
            categories,
            ratingsMap,
            profile.strengths_assessment
        );

        try {
            await axios.post('/profile/skills', { ratings: skillPayload });
            const eligRes = await axios.post('/eligibility-profile', {
                strength_ratings: derivedStrengths,
                preferred_task_categories: preferredCategories,
                certifications_list: certifications,
                leadership_readiness: leadershipReadiness,
                availability_hours: availabilityHours,
                deliberation_notes: deliberationNotes.trim() || null,
            });

            if (eligRes.data?.profile) {
                setProfile(eligRes.data.profile);
            }
            setOriginalRatings({ ...ratingsMap });
            setStatusMessage(
                'Skills & eligibility profile saved. Your ratings also power chairperson task recommendations.'
            );
        } catch (err: any) {
            setErrorMessage(
                err.response?.data?.message ||
                    (err.response?.data?.errors
                        ? Object.values(err.response.data.errors).flat().join(' ')
                        : null) ||
                    err.message ||
                    'Failed to save skills & eligibility profile.'
            );
        } finally {
            setIsSaving(false);
        }
    };

    const handleCvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !currentUserId) return;

        const lowerName = file.name.toLowerCase();
        if (!ALLOWED_CV_EXTENSIONS.some((ext) => lowerName.endsWith(ext))) {
            setErrorMessage('Unsupported CV format. Please upload PDF, PNG, JPG, DOCX, or TXT.');
            e.target.value = '';
            return;
        }

        if (file.size > MAX_CV_FILE_BYTES) {
            setErrorMessage('CV file exceeds the 10 MB limit.');
            e.target.value = '';
            return;
        }

        setIsUploadingCv(true);
        setStatusMessage(null);
        setErrorMessage(null);

        const formData = new FormData();
        formData.append('resume', file);

        try {
            const res = await axios.post(`/users/${currentUserId}/resume`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            const uploaded = res.data?.resume ?? res.data;
            setProfile((prev) => ({
                ...prev,
                has_resume: true,
                original_name: uploaded?.original_name ?? file.name,
                extracted_skills: uploaded?.skills ?? uploaded?.extracted_skills ?? prev.extracted_skills,
                cv_certifications: uploaded?.certifications ?? prev.cv_certifications,
                eligibility_status: uploaded?.eligibility_status ?? prev.eligibility_status,
            }));
            setStatusMessage(`CV "${file.name}" scanned and attached to your profile.`);
        } catch (err: any) {
            setErrorMessage(
                err.response?.data?.message || 'Unable to process CV upload right now.'
            );
        } finally {
            setIsUploadingCv(false);
            e.target.value = '';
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

            {/* Preferences & Credentials */}
            <section className="rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[color:var(--border)] pb-3">
                    <div>
                        <h2 className="text-sm font-bold text-[color:var(--text)]">
                            Preferences &amp; Credentials
                        </h2>
                        <p className="text-[11px] text-[color:var(--muted)]">
                            Helps committee chairs match you to suitable deliverables and tasks.
                        </p>
                    </div>
                    <span className="text-[11px] font-medium text-[color:var(--muted)]">
                        {ollamaActive ? '● AI Screening Ready' : '● Heuristic Matching'}
                    </span>
                </div>

                {/* Preferred Task Categories */}
                <div className="space-y-2">
                    <Label>Preferred Task Areas</Label>
                    <div className="flex flex-wrap gap-2">
                        {framework.task_categories.map((cat) => {
                            const selected = preferredCategories.includes(cat);
                            return (
                                <button
                                    key={cat}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() => toggleCategory(cat)}
                                    className={`px-3 py-1.5 min-h-[44px] rounded-lg text-xs font-medium border transition-colors cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2 ${
                                        selected
                                            ? 'bg-[color:var(--primary)]/12 border-[color:var(--primary)] text-[color:var(--primary)] font-semibold'
                                            : 'bg-[color:var(--soft-surface)] border-[color:var(--border)] text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                    }`}
                                >
                                    {cat}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Leadership Readiness & Weekly Availability */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div className="space-y-1.5">
                        <Label htmlFor="unified-leadership-readiness">Leadership Readiness</Label>
                        <select
                            id="unified-leadership-readiness"
                            value={leadershipReadiness}
                            onChange={(e) => {
                                setLeadershipReadiness(e.target.value);
                                setStatusMessage(null);
                            }}
                            className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-xs text-[color:var(--text)] [color-scheme:light] dark:[color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-[color:var(--primary)]/40 cursor-pointer"
                        >
                            {framework.leadership_options.map((opt) => (
                                <option key={opt} value={opt}>
                                    {opt}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="unified-availability-hours">Weekly Availability</Label>
                        <select
                            id="unified-availability-hours"
                            value={availabilityHours}
                            onChange={(e) => {
                                setAvailabilityHours(e.target.value);
                                setStatusMessage(null);
                            }}
                            className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-xs text-[color:var(--text)] [color-scheme:light] dark:[color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-[color:var(--primary)]/40 cursor-pointer"
                        >
                            {framework.availability_options.map((opt) => (
                                <option key={opt} value={opt}>
                                    {opt}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* Certifications & Optional CV Upload */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
                    <div className="space-y-2">
                        <Label htmlFor="cert-input">Certifications &amp; Training (Optional)</Label>
                        <div className="flex gap-2">
                            <Input
                                id="cert-input"
                                type="text"
                                placeholder="e.g., ISO 9001 Auditor, First Aid..."
                                value={certInput}
                                onChange={(e) => setCertInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleAddCertification();
                                    }
                                }}
                            />
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={handleAddCertification}
                                className="shrink-0"
                            >
                                <Plus className="w-3.5 h-3.5 mr-1" />
                                Add
                            </Button>
                        </div>
                        {certifications.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                                {certifications.map((cert) => (
                                    <span
                                        key={cert}
                                        className="inline-flex items-center gap-1 pl-2.5 pr-1 min-h-[44px] rounded-md text-[11px] font-medium bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)]"
                                    >
                                        <Award className="w-3 h-3 text-[color:var(--primary)]" />
                                        <span>{cert}</span>
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveCertification(cert)}
                                            aria-label={`Remove ${cert}`}
                                            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="space-y-2">
                        <Label>Resume / CV Attachment (Optional)</Label>
                        <div className="p-3 rounded-lg border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)]/50 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                                {profile.has_resume ? (
                                    <FileCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                                ) : (
                                    <FileText className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                                )}
                                <div className="min-w-0">
                                    <p className="text-xs font-medium text-[color:var(--text)] truncate">
                                        {profile.has_resume
                                            ? profile.original_name || 'CV attached'
                                            : 'No CV uploaded (self-ratings are sufficient)'}
                                    </p>
                                    <p className="text-[11px] text-[color:var(--muted)]">
                                        PDF, DOCX, PNG, JPG, or TXT up to 10 MB
                                    </p>
                                </div>
                            </div>
                            <input
                                ref={cvInputRef}
                                type="file"
                                accept=".pdf,.png,.jpg,.jpeg,.docx,.txt"
                                onChange={handleCvUpload}
                                className="hidden"
                            />
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => cvInputRef.current?.click()}
                                disabled={isUploadingCv}
                                className="shrink-0"
                            >
                                <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                                {isUploadingCv ? 'Scanning...' : profile.has_resume ? 'Replace CV' : 'Upload CV'}
                            </Button>
                        </div>
                    </div>
                </div>

                {/* Additional Notes */}
                <div className="space-y-1.5">
                    <Label htmlFor="deliberation-notes">Notes for Committee Chairs (Optional)</Label>
                    <textarea
                        id="deliberation-notes"
                        rows={2}
                        maxLength={1500}
                        value={deliberationNotes}
                        onChange={(e) => setDeliberationNotes(e.target.value)}
                        placeholder="Share any schedule constraints or preferred roles..."
                        className="w-full px-3 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-xs text-[color:var(--text)] focus:outline-none focus:ring-2 focus:ring-[color:var(--primary)]/40"
                    />
                </div>
            </section>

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

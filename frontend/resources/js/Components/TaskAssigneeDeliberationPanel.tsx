import React, { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import {
    AlertCircle,
    Check,
    ChevronDown,
    ChevronUp,
    FileText,
    Info,
    Sparkles,
    UserCheck,
    UserX,
} from 'lucide-react';
import { Badge } from '@/Components/Badge';
import { StatusProgressBar } from '@/Components/StatusProgressBar';

export interface MatchedSkillDetail {
    skill_id: number;
    code: string;
    name: string;
    rating: number | null;
    minimum_rating: number;
    met: boolean;
    explicit?: boolean;
}

export interface DeliberationRecommendation {
    user_id: number;
    name: string;
    email: string;
    score: number | null;
    fit_level: string;
    reason: string;
    exclusion_reason?: string | null;
    has_cv: boolean;
    has_questionnaire: boolean;
    has_skill_profile?: boolean;
    skill_rating_count?: number;
    top_strengths?: string[];
    availability?: string | null;
    matched_skills?: string[];
    matched_skill_details?: MatchedSkillDetail[];
    is_event_participant?: boolean;
}

export interface TaskAssigneeDeliberationPanelProps {
    projectId: string | number;
    committeeId?: string | number | null;
    activityId?: string | number | null;
    taskId?: string | number | null;
    taskTitle: string;
    taskDescription?: string;
    requiredSkillIds?: number[];
    selectedUserId?: string | number | null;
    eligibleUserIds?: Array<string | number>;
    onSelectAssignee: (userId: string, candidate?: { id: number; name: string; email: string }) => void;
    onRecommendationsLoaded?: (recommendations: DeliberationRecommendation[]) => void;
    autoDeliberate?: boolean;
    autoSelectBestMatch?: boolean;
    className?: string;
}

function normalizeRecommendation(raw: any): DeliberationRecommendation {
    const rawScore = raw?.suitability_score ?? raw?.score;
    const numericScore =
        rawScore === null || rawScore === undefined
            ? null
            : Number.isFinite(Number(rawScore))
            ? Math.round(Number(rawScore))
            : null;
    return {
        user_id: Number(raw?.user_id),
        name: String(raw?.name ?? 'Member'),
        email: String(raw?.email ?? ''),
        score: numericScore,
        fit_level: String(
            raw?.eligibility_status ?? raw?.fit_level ?? 'Insufficient Information'
        ),
        reason: String(raw?.recommendation_reason ?? raw?.reason ?? ''),
        exclusion_reason: raw?.exclusion_reason ?? null,
        has_cv: Boolean(raw?.has_resume ?? raw?.has_cv),
        has_questionnaire: Boolean(raw?.has_questionnaire),
        has_skill_profile: Boolean(raw?.has_skill_profile),
        skill_rating_count: Number(raw?.skill_rating_count ?? 0),
        top_strengths: Array.isArray(raw?.top_strengths) ? raw.top_strengths : [],
        availability: raw?.availability_hours ?? raw?.availability ?? null,
        matched_skills: Array.isArray(raw?.extracted_skills ?? raw?.matched_skills)
            ? raw.extracted_skills ?? raw.matched_skills
            : [],
        matched_skill_details: Array.isArray(raw?.matched_skill_details) ? raw.matched_skill_details : [],
        is_event_participant: raw?.is_event_participant !== undefined ? Boolean(raw.is_event_participant) : true,
    };
}

export const TaskAssigneeDeliberationPanel: React.FC<TaskAssigneeDeliberationPanelProps> = ({
    projectId,
    committeeId,
    activityId,
    taskId,
    taskTitle,
    taskDescription,
    requiredSkillIds,
    selectedUserId,
    eligibleUserIds,
    onSelectAssignee,
    onRecommendationsLoaded,
    autoDeliberate = true,
    autoSelectBestMatch = true,
    className = '',
}) => {
    const [isLoading, setIsLoading] = useState(false);
    const [hasDeliberated, setHasDeliberated] = useState(false);
    const [recommendations, setRecommendations] = useState<DeliberationRecommendation[]>([]);
    const [excludedCandidates, setExcludedCandidates] = useState<DeliberationRecommendation[]>([]);
    const [resolvedSkills, setResolvedSkills] = useState<Array<{ skill_id: number; name: string }>>([]);
    const [needsClarification, setNeedsClarification] = useState(false);
    const [clarificationMessage, setClarificationMessage] = useState<string | null>(null);
    const [llmProvenance, setLlmProvenance] = useState<string>('Deterministic Match');
    const [useOllamaAssist, setUseOllamaAssist] = useState(false);
    const [showExcluded, setShowExcluded] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [autoPickedUserId, setAutoPickedUserId] = useState<number | null>(null);
    const [isExpanded, setIsExpanded] = useState(true);

    const lastSignatureRef = useRef<string>('');
    const selectedUserIdRef = useRef(selectedUserId);
    selectedUserIdRef.current = selectedUserId;
    const eligibleUserIdsRef = useRef(eligibleUserIds);
    eligibleUserIdsRef.current = eligibleUserIds;
    const onSelectAssigneeRef = useRef(onSelectAssignee);
    onSelectAssigneeRef.current = onSelectAssignee;
    const onRecommendationsLoadedRef = useRef(onRecommendationsLoaded);
    onRecommendationsLoadedRef.current = onRecommendationsLoaded;

    const trimmedTitle = (taskTitle || '').trim();
    const hasTitle = trimmedTitle.length >= 3;
    const effectiveTitle = hasTitle ? trimmedTitle : 'General committee task execution & documentation';
    const requiredSkillKey = (requiredSkillIds ?? []).join(',');
    const hasHighMatch = recommendations.some((rec) => (rec.score ?? 0) >= 85);

    const runDeliberation = useCallback(async (force = false) => {
        if (!projectId) return;
        const signature = `${projectId}|${committeeId ?? ''}|${activityId ?? ''}|${taskId ?? ''}|${effectiveTitle}|${(taskDescription || '').trim()}|${requiredSkillKey}|${useOllamaAssist ? '1' : '0'}`;
        if (!force && lastSignatureRef.current === signature) return;

        lastSignatureRef.current = signature;
        setIsLoading(true);
        setErrorMessage(null);

        try {
            const payload: Record<string, any> = {
                task_title: effectiveTitle,
                task_description: taskDescription ? taskDescription.trim() : null,
                use_ollama: useOllamaAssist,
            };

            if (committeeId) {
                payload.committee_id = Number(committeeId);
            }
            if (activityId) {
                payload.activity_id = Number(activityId);
            }
            if (taskId) {
                payload.task_id = Number(taskId);
            }
            if (requiredSkillIds && requiredSkillIds.length > 0) {
                payload.required_skill_ids = requiredSkillIds.map((id) => Number(id));
            }

            const response = await axios.post(
                `/projects/${projectId}/tasks/recommend-assignees`,
                payload
            );

            if (response.data && response.data.success) {
                const rawList = Array.isArray(response.data.recommendations)
                    ? response.data.recommendations
                    : [];
                const rawExcluded = Array.isArray(response.data.excluded_candidates)
                    ? response.data.excluded_candidates
                    : [];
                const normalized: DeliberationRecommendation[] = rawList.map(normalizeRecommendation);
                const normalizedExcluded: DeliberationRecommendation[] = rawExcluded.map(normalizeRecommendation);
                normalized.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
                setRecommendations(normalized);
                setExcludedCandidates(normalizedExcluded);
                setResolvedSkills(Array.isArray(response.data.resolved_skills) ? response.data.resolved_skills : []);
                setNeedsClarification(Boolean(response.data.needs_clarification));
                setClarificationMessage(response.data.clarification_message ?? null);
                setLlmProvenance(String(response.data.llm_provenance || 'Deterministic Match'));
                onRecommendationsLoadedRef.current?.(normalized);
                setHasDeliberated(true);
                setIsExpanded(true);

                // Auto-select top eligible qualifying candidate when unassigned OR when still holding a previous auto-pick
                const currentSelected = selectedUserIdRef.current;
                const isUnassigned =
                    currentSelected === undefined ||
                    currentSelected === null ||
                    String(currentSelected).trim() === '';
                const isPreviousAutoPick =
                    autoPickedUserId !== null && String(currentSelected) === String(autoPickedUserId);
                const currentEligibleIds = eligibleUserIdsRef.current;
                const eligibleSet =
                    currentEligibleIds && currentEligibleIds.length > 0
                        ? new Set(currentEligibleIds.map((id) => String(id)))
                        : null;
                const top = (eligibleSet
                    ? normalized.find((r) => eligibleSet.has(String(r.user_id)))
                    : null) || normalized[0];
                if (autoSelectBestMatch && (isUnassigned || isPreviousAutoPick) && top && (top.score ?? 0) >= 60) {
                    setAutoPickedUserId(top.user_id);
                    onSelectAssigneeRef.current(String(top.user_id), {
                        id: top.user_id,
                        name: top.name,
                        email: top.email,
                    });
                }
            } else {
                setErrorMessage(response.data?.message || 'Could not deliberate assignees.');
            }
        } catch (err: any) {
            if (err.response?.status === 403) {
                setRecommendations([]);
                setExcludedCandidates([]);
                onRecommendationsLoadedRef.current?.([]);
                setErrorMessage(null);
            } else {
                const msg =
                    err.response?.data?.message ||
                    (err.response?.data?.errors
                        ? Object.values(err.response.data.errors).flat().join(' ')
                        : null) ||
                    'Failed to deliberate assignees. Please check your connection or permissions.';
                setErrorMessage(msg);
            }
        } finally {
            setIsLoading(false);
        }
    }, [projectId, committeeId, activityId, taskId, effectiveTitle, taskDescription, requiredSkillKey, useOllamaAssist, autoSelectBestMatch, autoPickedUserId]);

    useEffect(() => {
        if (!autoDeliberate) return;

        const timer = window.setTimeout(() => {
            runDeliberation(false);
        }, hasTitle ? 320 : 80);

        return () => window.clearTimeout(timer);
    }, [autoDeliberate, hasTitle, projectId, committeeId, activityId, taskId, effectiveTitle, taskDescription, requiredSkillKey, useOllamaAssist, runDeliberation]);

    const handleDeliberate = () => {
        if (isLoading) return;
        runDeliberation(true);
    };

    return (
        <section
            aria-label="Assignee Deliberation & Fit Analysis"
            className={`rounded-[10px] border border-[color:var(--border)] bg-[color:var(--soft-surface)]/40 p-3.5 sm:p-4 space-y-3 ${className}`}
        >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-[8px] bg-[color:var(--primary)]/10 text-[color:var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                        <Sparkles className="w-4 h-4 stroke-[2.2]" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-[13px] font-bold text-[color:var(--text)] leading-tight">
                                Eligibility &amp; Best-Fit Assignee
                            </h4>
                            {hasDeliberated && (
                                <span className="inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--muted)]">
                                    ● {llmProvenance}
                                </span>
                            )}
                            {autoPickedUserId && String(selectedUserId) === String(autoPickedUserId) && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#126B46]">
                                    <Check className="w-3 h-3" />
                                    Auto-selected top fit
                                </span>
                            )}
                        </div>
                        <p className="text-[11px] text-[color:var(--muted)] leading-snug">
                            Deterministic 18-skill scoring (qualifying threshold ≥ 60%). Manual assignment remains unrestricted.
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-center shrink-0 flex-wrap">
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[color:var(--text)] cursor-pointer select-none px-2 py-1 rounded-md border border-[color:var(--border)] bg-[color:var(--card)]">
                        <input
                            type="checkbox"
                            checked={useOllamaAssist}
                            onChange={(e) => setUseOllamaAssist(e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-[color:var(--border)] text-[color:var(--primary)] cursor-pointer"
                        />
                        <span>Use Ollama AI Assist</span>
                    </label>
                    <button
                        type="button"
                        onClick={handleDeliberate}
                        disabled={isLoading}
                        aria-busy={isLoading}
                        className="h-9 px-3.5 rounded-[8px] text-xs font-semibold bg-[color:var(--primary)] text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-[opacity,background-color] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2"
                    >
                        <Sparkles className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                        <span>{isLoading ? 'Matching...' : hasDeliberated ? 'Refresh Fit' : 'Deliberate Fit'}</span>
                    </button>
                    {hasDeliberated && (recommendations.length > 0 || excludedCandidates.length > 0) && (
                        <button
                            type="button"
                            onClick={() => setIsExpanded(!isExpanded)}
                            aria-expanded={isExpanded}
                            aria-label={isExpanded ? 'Collapse recommendations' : 'Expand recommendations'}
                            className="h-9 w-9 rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] hover:bg-[color:var(--soft-surface)] text-[color:var(--text)] inline-flex items-center justify-center cursor-pointer"
                        >
                            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                    )}
                </div>
            </div>

            {!hasTitle && (!requiredSkillIds || requiredSkillIds.length === 0) && (
                <p className="text-[11px] text-[color:var(--muted)] italic">
                    Enter a task title or pick competencies above to match committee members.
                </p>
            )}

            {hasDeliberated && resolvedSkills.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-[color:var(--muted)] font-medium">Evaluated competencies:</span>
                    {resolvedSkills.map((sk) => (
                        <span
                            key={sk.skill_id}
                            className="px-2 py-0.5 rounded bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] font-medium"
                        >
                            {sk.name}
                        </span>
                    ))}
                </div>
            )}

            {errorMessage && (
                <div
                    role="alert"
                    className="p-2.5 rounded-[8px] bg-[color:var(--status-danger-bg)] border border-[color:var(--status-danger-border)] text-[color:var(--status-danger-text)] text-xs flex items-start gap-2"
                >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                </div>
            )}

            {/* Deliberation Results */}
            {hasDeliberated && isExpanded && (
                <div className="pt-2.5 border-t border-[color:var(--border)] space-y-2.5">
                    {needsClarification ? (
                        <div className="p-2.5 rounded-[8px] bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2">
                            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                            <span>
                                {clarificationMessage ||
                                    'No matching competencies detected. Select required skills manually or refine the task title/description.'}
                            </span>
                        </div>
                    ) : recommendations.length > 0 ? (
                        <>
                            {!hasHighMatch && (
                                <div className="p-2.5 rounded-[8px] bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] flex items-start gap-2">
                                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                                    <span>
                                        Qualifying candidates scored 60–84% (Recommended). You may assign any of them or pick another committee member manually.
                                    </span>
                                </div>
                            )}

                            <div
                                role="list"
                                aria-label="Recommended Assignees"
                                className="space-y-2 max-h-64 overflow-y-auto pr-1"
                            >
                                {recommendations.map((rec, idx) => {
                                    const scoreNum = rec.score ?? 0;
                                    const isSelected =
                                        selectedUserId !== undefined &&
                                        selectedUserId !== null &&
                                        String(selectedUserId) === String(rec.user_id);

                                    const badgeVariant =
                                        scoreNum >= 85
                                            ? 'success'
                                            : scoreNum >= 60
                                            ? 'primary'
                                            : 'neutral';

                                    return (
                                        <div
                                            key={rec.user_id}
                                            role="listitem"
                                            className={`p-3 rounded-[8px] border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                                                isSelected
                                                    ? 'bg-[color:var(--primary)]/10 border-[color:var(--primary)]/50'
                                                    : 'bg-[color:var(--card)] border-[color:var(--border)] hover:border-[color:var(--primary)]/30'
                                            }`}
                                        >
                                            <div className="min-w-0 space-y-1 flex-1">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    {idx === 0 && (
                                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#126B46] text-[10px] font-bold">
                                                            #1 Best Fit
                                                        </span>
                                                    )}
                                                    <span className="text-[13px] font-semibold text-[color:var(--text)]">
                                                        {rec.name}
                                                    </span>
                                                    <Badge
                                                        variant={badgeVariant}
                                                        className="text-[11px] font-bold tabular-nums"
                                                    >
                                                        {rec.score !== null ? `${scoreNum}% Match · ` : ''}
                                                        {rec.fit_level}
                                                    </Badge>
                                                    {rec.is_event_participant === false ? (
                                                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-purple-700 dark:text-purple-300 bg-purple-500/10 border border-purple-200 dark:border-purple-800 px-1.5 py-0.5 rounded">
                                                            <UserX className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                                                            Not part of current event
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.5 rounded">
                                                            <UserCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                                            Event Member
                                                        </span>
                                                    )}
                                                    {rec.has_skill_profile && (
                                                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-1.5 py-0.5 rounded">
                                                            <Sparkles className="w-3 h-3" />
                                                            18-Skill Profile
                                                        </span>
                                                    )}
                                                    {rec.has_cv && (
                                                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-600 dark:text-blue-400 bg-blue-500/10 px-1.5 py-0.5 rounded">
                                                            <FileText className="w-3 h-3" />
                                                            CV
                                                        </span>
                                                    )}
                                                </div>

                                                {rec.reason && (
                                                    <p className="text-[11px] text-[color:var(--muted)] leading-snug">
                                                        {rec.reason}
                                                    </p>
                                                )}

                                                <div className="max-w-[220px] pt-0.5">
                                                    <StatusProgressBar
                                                        progress={scoreNum}
                                                        isCompleted={scoreNum >= 85}
                                                        size="sm"
                                                        ariaLabel={`${rec.name} suitability match ${scoreNum}%`}
                                                    />
                                                </div>

                                                {rec.matched_skill_details && rec.matched_skill_details.length > 0 && (
                                                    <div className="flex flex-wrap gap-1 pt-0.5">
                                                        {rec.matched_skill_details.slice(0, 4).map((sd) => (
                                                            <span
                                                                key={sd.skill_id}
                                                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                                                                    sd.met
                                                                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                                                        : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                                                                }`}
                                                                title={`Proficiency: ${sd.rating ?? 'Unrated'}/4`}
                                                            >
                                                                <span>{sd.name}</span>
                                                                <span className="tabular-nums font-bold">
                                                                    {sd.rating === null ? 'Unrated' : `${sd.rating}/4`}
                                                                </span>
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>

                                            <div className="self-end sm:self-center shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => onSelectAssignee(String(rec.user_id), { id: rec.user_id, name: rec.name, email: rec.email })}
                                                    className={`h-8 px-3 rounded-[6px] text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                                                        isSelected
                                                            ? 'bg-[color:var(--primary)] text-white shadow-xs'
                                                            : 'bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)] hover:border-[color:var(--primary)] hover:text-[color:var(--primary)]'
                                                    }`}
                                                >
                                                    {isSelected ? (
                                                        <>
                                                            <Check className="w-3.5 h-3.5" />
                                                            <span>Assigned</span>
                                                        </>
                                                    ) : (
                                                        <span>Assign</span>
                                                    )}
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </>
                    ) : (
                        <p className="text-xs text-[color:var(--muted)] py-2">
                            No committee members met the qualifying threshold (≥ 60% with all required skills rated &gt; 0). You can still assign any member manually below.
                        </p>
                    )}

                    {excludedCandidates.length > 0 && (
                        <div className="pt-1">
                            <button
                                type="button"
                                onClick={() => setShowExcluded((prev) => !prev)}
                                className="text-[11px] font-semibold text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                            >
                                {showExcluded
                                    ? `Hide non-qualifying / incomplete (${excludedCandidates.length})`
                                    : `Show non-qualifying / incomplete (${excludedCandidates.length})`}
                            </button>
                            {showExcluded && (
                                <div className="mt-2 space-y-1.5">
                                    {excludedCandidates.map((cand) => (
                                        <div
                                            key={cand.user_id}
                                            className="p-2.5 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)]/70 flex items-center justify-between gap-2 text-xs"
                                        >
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="font-semibold text-[color:var(--text)]">
                                                        {cand.name}
                                                    </span>
                                                    <Badge variant="neutral" className="text-[10px]">
                                                        {cand.score !== null ? `${cand.score}% · ` : ''}
                                                        {cand.fit_level}
                                                    </Badge>
                                                </div>
                                                {cand.reason && (
                                                    <p className="text-[11px] text-[color:var(--muted)] mt-0.5">
                                                        {cand.reason}
                                                    </p>
                                                )}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => onSelectAssignee(String(cand.user_id), { id: cand.user_id, name: cand.name, email: cand.email })}
                                                className="h-7 px-2.5 rounded border border-[color:var(--border)] bg-[color:var(--soft-surface)] text-[11px] font-medium text-[color:var(--text)] hover:border-[color:var(--primary)] cursor-pointer shrink-0"
                                            >
                                                Assign Anyway
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}
        </section>
    );
};

import React, { useState } from 'react';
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

export interface MatchedSkillDetail {
    skill_id: number;
    code: string;
    name: string;
    rating: number | null;
    disqualified?: boolean;
    missing?: boolean;
    explicit?: boolean;
}

export interface LlmProvenance {
    requested?: boolean;
    server_reachable?: boolean;
    used?: boolean;
    mode?: 'ollama_assisted' | 'ollama_fallback' | 'deterministic_only' | string;
    model?: string | null;
    skill_inference_source?: string;
    explanation_source?: string;
    candidates_processed_by_llm?: number;
    duration_ms?: number | null;
    fallback_reason?: string | null;
}

export interface RequiredSkillInfo {
    id?: number;
    skill_id?: number;
    code: string;
    name: string;
    source?: string;
}

export interface DeliberationRecommendation {
    user_id: number;
    name: string;
    email: string;
    score: number | null;
    fit_level: string;
    exclusion_reason?: string | null;
    reason: string;
    has_cv: boolean;
    has_skill_profile?: boolean;
    skill_rating_count?: number;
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
    onSelectAssignee: (userId: string, candidate?: { id: number; name: string; email: string }) => void;
    className?: string;
}

export function normalizeRecommendation(raw: any): DeliberationRecommendation {
    const rawScore = raw?.suitability_score ?? raw?.score;
    const parsedScore = rawScore === null || rawScore === undefined ? null : Number(rawScore);
    return {
        user_id: Number(raw?.user_id),
        name: String(raw?.name ?? 'Member'),
        email: String(raw?.email ?? ''),
        score: parsedScore !== null && Number.isFinite(parsedScore) ? Math.round(parsedScore) : null,
        fit_level: String(
            raw?.eligibility_status ?? raw?.fit_level ?? 'Insufficient Information'
        ),
        exclusion_reason: raw?.exclusion_reason ?? null,
        reason: String(raw?.recommendation_reason ?? raw?.reason ?? ''),
        has_cv: Boolean(raw?.has_resume ?? raw?.has_cv),
        has_skill_profile: Boolean(raw?.has_skill_profile),
        skill_rating_count: Number(raw?.skill_rating_count ?? 0),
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
    requiredSkillIds = [],
    selectedUserId,
    onSelectAssignee,
    className = '',
}) => {
    const [isLoading, setIsLoading] = useState(false);
    const [hasDeliberated, setHasDeliberated] = useState(false);
    const [useOllama, setUseOllama] = useState(false);
    const [recommendations, setRecommendations] = useState<DeliberationRecommendation[]>([]);
    const [excludedCandidates, setExcludedCandidates] = useState<DeliberationRecommendation[]>([]);
    const [requiredSkills, setRequiredSkills] = useState<RequiredSkillInfo[]>([]);
    const [needsClarification, setNeedsClarification] = useState(false);
    const [clarificationMessage, setClarificationMessage] = useState<string | null>(null);
    const [llmProvenance, setLlmProvenance] = useState<LlmProvenance | null>(null);
    const [showExcluded, setShowExcluded] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [isExpanded, setIsExpanded] = useState(true);

    const hasTitle = Boolean(taskTitle && taskTitle.trim().length > 0);
    const hasHighMatch = recommendations.some((rec) => (rec.score ?? 0) >= 60);

    const handleDeliberate = async () => {
        if (!hasTitle || isLoading) return;

        setIsLoading(true);
        setErrorMessage(null);

        try {
            const payload: Record<string, any> = {
                task_title: taskTitle.trim(),
                task_description: taskDescription ? taskDescription.trim() : null,
                use_ollama: useOllama,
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
                payload.required_skill_ids = requiredSkillIds;
            }

            const response = await axios.post(
                `/projects/${projectId}/tasks/recommend-assignees`,
                payload
            );

            if (response.data && response.data.success) {
                const rawList = Array.isArray(response.data.recommendations)
                    ? response.data.recommendations
                    : [];
                const normalized: DeliberationRecommendation[] = rawList.map(normalizeRecommendation);
                normalized.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
                setRecommendations(normalized);
                setExcludedCandidates(
                    Array.isArray(response.data.excluded_candidates)
                        ? response.data.excluded_candidates.map(normalizeRecommendation)
                        : []
                );
                setRequiredSkills(Array.isArray(response.data.required_skills) ? response.data.required_skills : []);
                setNeedsClarification(Boolean(response.data.needs_clarification));
                setClarificationMessage(response.data.clarification_message ?? null);
                setLlmProvenance(response.data.llm_provenance ?? null);
                setHasDeliberated(true);
                setIsExpanded(true);
            } else {
                setErrorMessage(response.data?.message || 'Could not deliberate assignees.');
            }
        } catch (err: any) {
            const msg =
                err.response?.data?.message ||
                (err.response?.data?.errors
                    ? Object.values(err.response.data.errors).flat().join(' ')
                    : null) ||
                'Failed to evaluate assignees. Please check your connection or permissions.';
            setErrorMessage(msg);
        } finally {
            setIsLoading(false);
        }
    };

    const provenanceLabel = llmProvenance
        ? llmProvenance.used
            ? `Ollama Assisted (${llmProvenance.model || 'LLM'})`
            : llmProvenance.mode === 'ollama_fallback'
            ? 'Ollama Unavailable — Deterministic Fallback'
            : 'Deterministic Match (18-Skill Formula)'
        : null;

    return (
        <section
            aria-label="Assignee Deliberation & Fit Analysis"
            className={`rounded-[10px] border border-[color:var(--border)] bg-[color:var(--soft-surface)]/40 p-3.5 sm:p-4 space-y-3 ${className}`}
        >
            <div className="flex flex-col gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-[8px] bg-[color:var(--primary)]/10 text-[color:var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                        <Sparkles className="w-4 h-4 stroke-[2.2]" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-[0.8125rem] font-bold text-[color:var(--text)] leading-tight">
                                Recommend Assignee
                            </h4>
                            {provenanceLabel && (
                                <span className="inline-flex items-center text-[0.625rem] font-semibold px-2 py-0.5 rounded-full bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--muted)] whitespace-nowrap">
                                    ● {provenanceLabel}
                                </span>
                            )}
                        </div>
                        <p className="text-[0.6875rem] text-[color:var(--muted)] leading-snug">
                            Evaluates committee members using the deterministic 18-skill competency formula (&ge;60% fit, no 0/4 disqualifiers).
                        </p>
                    </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 flex-wrap">
                    <label className="inline-flex items-center gap-1.5 text-[0.6875rem] font-medium text-[color:var(--text)] cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={useOllama}
                            onChange={(e) => setUseOllama(e.target.checked)}
                            disabled={isLoading}
                            className="rounded border-[color:var(--border)] text-[color:var(--primary)] focus:ring-[color:var(--primary)]"
                        />
                        <span>Use Ollama AI Assist</span>
                    </label>
                    <button
                        type="button"
                        onClick={handleDeliberate}
                        disabled={!hasTitle || isLoading}
                        aria-busy={isLoading}
                        className="h-9 px-3.5 rounded-[8px] text-xs font-semibold bg-[color:var(--primary)] text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2"
                    >
                        <Sparkles className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                        <span>{isLoading ? 'Evaluating...' : 'Recommend Fit'}</span>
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

            {!hasTitle && !hasDeliberated && (
                <p className="text-[0.6875rem] text-[color:var(--muted)] italic">
                    Enter a task title above to evaluate committee member competency fit.
                </p>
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
                    {requiredSkills.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[0.6875rem]">
                            <span className="font-semibold text-[color:var(--muted)]">Evaluated Competencies:</span>
                            {requiredSkills.map((sk) => (
                                <span
                                    key={sk.skill_id ?? sk.id ?? sk.code ?? sk.name}
                                    className="px-2 py-0.5 rounded bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] font-medium"
                                >
                                    {sk.name}
                                </span>
                            ))}
                        </div>
                    )}

                    {needsClarification ? (
                        <div className="p-2.5 rounded-[8px] bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[0.6875rem] flex items-start gap-2">
                            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                            <span>
                                {clarificationMessage ||
                                    'No relevant competencies were identified from the task details. Select relevant competencies explicitly or refine the task description, or assign any committee member manually below.'}
                            </span>
                        </div>
                    ) : recommendations.length > 0 ? (
                        <>
                            {!hasHighMatch && (
                                <div className="p-2.5 rounded-[8px] bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[0.6875rem] flex items-start gap-2">
                                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                                    <span>
                                        No committee members met the 60% qualifying threshold. You can still select any committee member manually below.
                                    </span>
                                </div>
                            )}

                            <div
                                role="list"
                                aria-label="Recommended Assignees"
                                className="space-y-2 max-h-64 overflow-y-auto pr-1"
                            >
                                {recommendations.map((rec) => {
                                    const scoreVal = rec.score ?? 0;
                                    const isSelected =
                                        selectedUserId !== undefined &&
                                        selectedUserId !== null &&
                                        String(selectedUserId) === String(rec.user_id);

                                    const badgeVariant =
                                        scoreVal >= 85
                                            ? 'success'
                                            : scoreVal >= 60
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
                                            <div className="min-w-0 space-y-1">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="text-[0.8125rem] font-semibold text-[color:var(--text)]">
                                                        {rec.name}
                                                    </span>
                                                    <Badge
                                                        variant={badgeVariant}
                                                        className="text-[0.6875rem] font-bold tabular-nums"
                                                    >
                                                        {rec.score !== null ? `${rec.score}% Match` : 'Insufficient Info'} · {rec.fit_level}
                                                    </Badge>
                                                    {rec.is_event_participant !== false && (
                                                        <span className="inline-flex items-center gap-1 text-[0.625rem] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.5 rounded">
                                                            <UserCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                                            Committee Member
                                                        </span>
                                                    )}
                                                    {rec.has_skill_profile && (
                                                        <span className="inline-flex items-center gap-1 text-[0.625rem] font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-1.5 py-0.5 rounded">
                                                            <Sparkles className="w-3 h-3" />
                                                            18-Skill Profile
                                                        </span>
                                                    )}
                                                    {rec.has_cv && (
                                                        <span className="inline-flex items-center gap-1 text-[0.625rem] font-semibold text-blue-600 dark:text-blue-400 bg-blue-500/10 px-1.5 py-0.5 rounded">
                                                            <FileText className="w-3 h-3" />
                                                            CV (Supplementary)
                                                        </span>
                                                    )}
                                                </div>

                                                {rec.reason && (
                                                    <p className="text-[0.6875rem] text-[color:var(--muted)] leading-snug">
                                                        {rec.reason}
                                                    </p>
                                                )}

                                                {rec.matched_skill_details && rec.matched_skill_details.length > 0 && (
                                                    <div className="flex flex-wrap gap-1 pt-0.5">
                                                        {rec.matched_skill_details.slice(0, 6).map((sd) => (
                                                            <span
                                                                key={sd.skill_id}
                                                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[0.625rem] font-medium border bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                                                                title={`Self-assessed proficiency: ${sd.rating}/4`}
                                                            >
                                                                <span>{sd.name}</span>
                                                                <span className="tabular-nums font-bold">
                                                                    {sd.rating !== null ? `${sd.rating}/4` : 'Unrated'}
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
                                                            <span>Selected</span>
                                                        </>
                                                    ) : (
                                                        <span>Select</span>
                                                    )}
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </>
                    ) : (
                        <div className="p-2.5 rounded-[8px] bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[0.6875rem] flex items-start gap-2">
                            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                            <span>
                                No qualifying committee members met all competency criteria (&ge;60% alignment, no unrated required competencies, no 0/4 disqualifiers). Manual assignment remains available below.
                            </span>
                        </div>
                    )}

                    {excludedCandidates.length > 0 && (
                        <div className="pt-1">
                            <button
                                type="button"
                                onClick={() => setShowExcluded((prev) => !prev)}
                                className="text-[0.6875rem] font-semibold text-[color:var(--muted)] hover:text-[color:var(--text)] inline-flex items-center gap-1 cursor-pointer"
                            >
                                {showExcluded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                <span>Non-Qualifying / Unrated Committee Members ({excludedCandidates.length})</span>
                            </button>
                            {showExcluded && (
                                <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto pr-1">
                                    {excludedCandidates.map((cand) => (
                                        <div
                                            key={cand.user_id}
                                            className="p-2.5 rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                        >
                                            <div className="min-w-0 space-y-0.5">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="text-xs font-semibold text-[color:var(--text)]">
                                                        {cand.name}
                                                    </span>
                                                    <span className="text-[0.625rem] font-semibold px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                                        {cand.fit_level}
                                                        {cand.score !== null ? ` (${cand.score}%)` : ''}
                                                    </span>
                                                </div>
                                                <p className="text-[0.6875rem] text-[color:var(--muted)]">
                                                    {cand.reason}
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => onSelectAssignee(String(cand.user_id), { id: cand.user_id, name: cand.name, email: cand.email })}
                                                className="h-7 px-2.5 rounded-[6px] text-[0.6875rem] font-medium border border-[color:var(--border)] bg-[color:var(--soft-surface)] text-[color:var(--text)] hover:border-[color:var(--primary)] cursor-pointer shrink-0 self-end sm:self-center"
                                            >
                                                Manual Assign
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

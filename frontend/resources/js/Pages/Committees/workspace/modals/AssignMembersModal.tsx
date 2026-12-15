import React, { useEffect, useMemo, useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import axios from 'axios';
import { Modal } from '@/Components/Modal';
import { Button } from '@/Components/Button';
import { InputError } from '@/Components/InputError';
import { SkillRequirementPicker, type SkillCategoryOption } from '@/Components/Skills/SkillRequirementPicker';
import { Info, Sparkles, UserX, X } from 'lucide-react';
import {
    formatShortContext,
    type CommitteeData,
    type MemberItem,
    type MemberLlmProvenance,
    type MemberRecommendation,
} from '../types';

interface AssignMembersModalProps {
    isOpen: boolean;
    onClose: () => void;
    projectId: string;
    committee: CommitteeData;
    availableMembers: MemberItem[];
    skillCatalog: SkillCategoryOption[];
}

/**
 * Modal for browsing/searching all verified personnel (inside & outside event) and
 * optionally running competency & resume suitability ranking on explicit click.
 */
export default function AssignMembersModal({
    isOpen,
    onClose,
    projectId,
    committee,
    availableMembers,
    skillCatalog,
}: AssignMembersModalProps) {
    const [memberSearchQuery, setMemberSearchQuery] = useState('');
    const [recommendations, setRecommendations] = useState<MemberRecommendation[] | null>(null);
    const [excludedCandidates, setExcludedCandidates] = useState<MemberRecommendation[] | null>(null);
    const [syncedAvailableMembers, setSyncedAvailableMembers] = useState<MemberItem[] | null>(null);
    const [memberSkillIds, setMemberSkillIds] = useState<number[]>([]);
    const [useOllamaForMembers, setUseOllamaForMembers] = useState(false);
    const [memberLlmProvenance, setMemberLlmProvenance] = useState<MemberLlmProvenance | null>(null);
    const [memberNeedsClarification, setMemberNeedsClarification] = useState(false);
    const [memberClarificationMessage, setMemberClarificationMessage] = useState<string | null>(null);
    const [isRecommending, setIsRecommending] = useState(false);
    const [recommendationError, setRecommendationError] = useState<string | null>(null);

    const {
        data: assignData,
        setData: setAssignData,
        processing: assignProcessing,
        errors: assignErrors,
        reset: resetAssign,
        clearErrors: clearAssignErrors,
    } = useForm<{ user_id: string; user_ids: number[] }>({
        user_id: '',
        user_ids: [],
    });

    // Reset transient modal filters whenever opened, and only fetch availableMembers if empty.
    useEffect(() => {
        if (!isOpen) return;
        resetAssign();
        clearAssignErrors();
        setMemberSearchQuery('');
        setMemberSkillIds([]);
        setRecommendations(null);
        setExcludedCandidates(null);
        setSyncedAvailableMembers(null);
        setMemberLlmProvenance(null);
        setMemberNeedsClarification(false);
        setMemberClarificationMessage(null);
        setRecommendationError(null);
        if (!availableMembers || availableMembers.length === 0) {
            router.reload({ only: ['availableMembers', 'committee'] });
        }
    }, [isOpen]);

    const handleFetchRecommendations = async (overrideSkillIds?: number[] | null) => {
        setIsRecommending(true);
        setRecommendationError(null);
        const idsToSend = overrideSkillIds !== undefined ? overrideSkillIds : null;
        const payload: {
            use_ollama: boolean;
            skill_ids?: number[];
            required_skill_ids?: number[];
        } = {
            use_ollama: useOllamaForMembers,
        };
        if (idsToSend && idsToSend.length > 0) {
            payload.skill_ids = idsToSend;
            payload.required_skill_ids = idsToSend;
        }
        try {
            const res = await axios.post(
                `/projects/${projectId}/committees/${committee.id}/recommend-members`,
                payload,
                { headers: { Accept: 'application/json' } }
            );
            const data = res.data;
            if (data.success) {
                const rawRecs: MemberRecommendation[] = Array.isArray(data.recommendations)
                    ? data.recommendations
                    : [];
                const rawExcluded: MemberRecommendation[] = Array.isArray(data.excluded_candidates)
                    ? data.excluded_candidates
                    : [];
                if (Array.isArray(data.available_members)) {
                    setSyncedAvailableMembers(data.available_members);
                }
                setRecommendations(
                    rawRecs.filter((r) => (r.suitability_score ?? 0) >= 60 && !r.exclusion_reason)
                );
                setExcludedCandidates([
                    ...rawRecs.filter((r) => !((r.suitability_score ?? 0) >= 60 && !r.exclusion_reason)),
                    ...rawExcluded,
                ]);
                if (!idsToSend || idsToSend.length === 0) {
                    const inferredIds = Array.isArray(data.required_skills)
                        ? data.required_skills
                              .map((s: { skill_id?: number; id?: number }) => Number(s.skill_id ?? s.id ?? 0))
                              .filter((id: number) => id > 0)
                        : [];
                    setMemberSkillIds(inferredIds);
                }
                setMemberLlmProvenance(data.llm_provenance ?? null);
                setMemberNeedsClarification(Boolean(data.needs_clarification));
                setMemberClarificationMessage(data.clarification_message ?? null);
            } else {
                setRecommendationError(data.message || 'Unable to generate recommendations.');
            }
        } catch (err: any) {
            const msg = err?.response?.data?.message || err?.message;
            setRecommendationError(msg || 'Error communicating with screening service.');
        } finally {
            setIsRecommending(false);
        }
    };

    const handleClearMatching = () => {
        setRecommendations(null);
        setExcludedCandidates(null);
        setMemberLlmProvenance(null);
        setMemberNeedsClarification(false);
        setMemberClarificationMessage(null);
        setRecommendationError(null);
    };

    const eligibleMembers = useMemo(() => {
        const currentMemberIds = new Set(committee.members.map((cm) => cm.id));
        const seenIds = new Set<number>();
        const merged: MemberItem[] = [];
        const basePool = syncedAvailableMembers ?? availableMembers;

        basePool.forEach((m) => {
            if (!currentMemberIds.has(m.id) && !seenIds.has(m.id)) {
                seenIds.add(m.id);
                merged.push(m);
            }
        });

        [...(recommendations ?? []), ...(excludedCandidates ?? [])].forEach((r) => {
            if (!currentMemberIds.has(r.user_id) && !seenIds.has(r.user_id)) {
                seenIds.add(r.user_id);
                merged.push({
                    id: r.user_id,
                    name: r.name,
                    email: r.email,
                    is_event_participant: r.is_event_participant,
                    has_resume: r.has_resume,
                });
            }
        });

        return merged;
    }, [syncedAvailableMembers, availableMembers, committee.members, recommendations, excludedCandidates]);

    const filteredEligibleMembers = useMemo(() => {
        const q = memberSearchQuery.trim().toLowerCase();
        if (!q) return eligibleMembers;
        return eligibleMembers.filter(
            (m) => m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q)
        );
    }, [eligibleMembers, memberSearchQuery]);

    const sortedEligibleMembers = useMemo(() => {
        const base = [...filteredEligibleMembers];
        if (!recommendations || recommendations.length === 0) {
            return base.sort((a, b) => {
                const inEventA = a.is_event_participant !== false ? 0 : 1;
                const inEventB = b.is_event_participant !== false ? 0 : 1;
                if (inEventA !== inEventB) return inEventA - inEventB;
                return a.name.localeCompare(b.name);
            });
        }

        const recMap = new Map<number, MemberRecommendation>();
        recommendations
            .filter((r) => (r.suitability_score ?? 0) >= 60 && !r.exclusion_reason)
            .forEach((r) => recMap.set(r.user_id, r));

        return base.sort((a, b) => {
            const scoreA = recMap.get(a.id)?.suitability_score ?? -1;
            const scoreB = recMap.get(b.id)?.suitability_score ?? -1;
            if (scoreB !== scoreA) return scoreB - scoreA;

            const inEventA = (recMap.get(a.id)?.is_event_participant ?? a.is_event_participant) !== false ? 1 : 0;
            const inEventB = (recMap.get(b.id)?.is_event_participant ?? b.is_event_participant) !== false ? 1 : 0;
            if (inEventB !== inEventA) return inEventB - inEventA;

            const hasResumeA = recMap.get(a.id)?.has_resume ?? a.has_resume;
            const hasResumeB = recMap.get(b.id)?.has_resume ?? b.has_resume;
            if (hasResumeA !== hasResumeB) return hasResumeA ? -1 : 1;

            return a.name.localeCompare(b.name);
        });
    }, [filteredEligibleMembers, recommendations]);

    const toggleMemberSelection = (id: number) => {
        const current = assignData.user_ids;
        const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
        setAssignData((prev) => ({
            ...prev,
            user_ids: next,
            user_id: next.length > 0 ? String(next[0]) : '',
        }));
    };

    const handleDeselectAll = () => {
        setAssignData((prev) => ({ ...prev, user_ids: [], user_id: '' }));
    };

    const handleAssignMemberSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (assignProcessing) return;

        const payload: { user_ids?: number[]; user_id?: string } = {};
        if (assignData.user_ids.length > 0) {
            payload.user_ids = assignData.user_ids;
        } else if (assignData.user_id) {
            payload.user_id = assignData.user_id;
        } else {
            return;
        }

        router.post(`/projects/${projectId}/committees/${committee.id}/members`, payload, {
            preserveScroll: true,
            onSuccess: () => {
                onClose();
                resetAssign();
                setMemberSearchQuery('');
            },
        });
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => !assignProcessing && onClose()}
            title="Assign Committee Members"
            description={`Select verified personnel to assign to ${committee.name}, including event participants and other institutional accounts not yet added to the event.`}
            maxWidth="2xl"
        >
            <form onSubmit={handleAssignMemberSubmit} className="space-y-4 pt-1">
                {eligibleMembers.length > 0 ? (
                    <div className="space-y-3">
                        <div className="p-3.5 rounded-xl bg-[color:var(--soft-surface)]/60 border border-[color:var(--border)] space-y-2.5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <div className="p-1.5 rounded-lg bg-[color:var(--primary)]/15 text-[color:var(--primary)] shrink-0">
                                        <Sparkles className="w-4 h-4 stroke-[2]" />
                                    </div>
                                    <div>
                                        <h4 className="text-xs font-bold text-[color:var(--text)] flex items-center gap-1.5 flex-wrap">
                                            <span>Competency &amp; Resume Eligibility Screening</span>
                                            {memberLlmProvenance && (
                                                <span className="px-1.5 py-0.5 rounded text-[0.625rem] font-semibold bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--muted)]">
                                                    {memberLlmProvenance.used
                                                        ? `● Ollama Assisted (${memberLlmProvenance.model || 'LLM'})`
                                                        : memberLlmProvenance.mode === 'ollama_fallback'
                                                        ? '● Ollama Unavailable — Fallback'
                                                        : '● Deterministic Formula'}
                                                </span>
                                            )}
                                        </h4>
                                        <p className="text-[0.6875rem] text-[color:var(--muted)]">
                                            Ranks candidates against <strong>{committee.name}</strong> competencies using verified 18-skill ratings.
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 flex-wrap shrink-0 self-start sm:self-auto">
                                    <label className="inline-flex items-center gap-1.5 text-[0.6875rem] font-medium text-[color:var(--text)] cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={useOllamaForMembers}
                                            onChange={(e) => setUseOllamaForMembers(e.target.checked)}
                                            disabled={isRecommending}
                                            className="rounded border-[color:var(--border)] text-[color:var(--primary)]"
                                        />
                                        <span>Use Ollama AI</span>
                                    </label>
                                    {(recommendations !== null || excludedCandidates !== null || memberLlmProvenance !== null || memberNeedsClarification) && !isRecommending && (
                                        <button
                                            type="button"
                                            onClick={handleClearMatching}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-medium rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                            <span>Clear matching</span>
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => handleFetchRecommendations(memberSkillIds)}
                                        disabled={isRecommending}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold rounded-lg bg-[color:var(--primary)] text-white hover:opacity-90 disabled:opacity-50 transition-colors cursor-pointer"
                                    >
                                        <Sparkles className={`w-3.5 h-3.5 ${isRecommending ? 'animate-spin' : ''}`} />
                                        <span>{isRecommending ? 'Evaluating...' : 'Rank by Suitability'}</span>
                                    </button>
                                </div>
                            </div>

                            {skillCatalog.length > 0 && (
                                <SkillRequirementPicker
                                    key={`committee-skill-picker-${committee.id}-${isOpen ? 'open' : 'closed'}`}
                                    skillCatalog={skillCatalog}
                                    selectedIds={memberSkillIds}
                                    onChange={setMemberSkillIds}
                                    disabled={isRecommending}
                                    label="Relevant Committee Competencies"
                                    helperText="Pre-populated from committee deliverables when available. Check, uncheck, or add skills and click Rank by Suitability to evaluate against your chosen competencies."
                                />
                            )}

                            {recommendationError && (
                                <p className="text-[0.6875rem] text-[color:var(--status-danger-text)]">{recommendationError}</p>
                            )}

                            {memberNeedsClarification && (
                                <p className="text-[0.6875rem] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
                                    {memberClarificationMessage || 'No relevant competencies could be identified from the committee deliverables yet. Manual selection remains available below.'}
                                </p>
                            )}

                            {recommendations && recommendations.length === 0 && !memberNeedsClarification && (
                                <p className="text-[0.6875rem] text-[color:var(--muted)] pt-1 border-t border-[color:var(--border)]">
                                    No qualified personnel matched the committee competencies. Manual selection remains available below.
                                </p>
                            )}
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="relative flex-1">
                                <input
                                    type="text"
                                    placeholder="Search members by name or email..."
                                    value={memberSearchQuery}
                                    onChange={(e) => setMemberSearchQuery(e.target.value)}
                                    className="w-full pl-3 pr-8 py-1.5 text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] rounded-lg shadow-xs focus:outline-none focus:ring-2 focus:ring-[color:var(--primary)]/20 focus:border-[color:var(--primary)] transition-colors placeholder:text-[color:var(--muted)]"
                                />
                                {memberSearchQuery && (
                                    <button
                                        type="button"
                                        onClick={() => setMemberSearchQuery('')}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>
                            {assignData.user_ids.length > 0 && (
                                <div className="flex items-center gap-2 text-xs shrink-0">
                                    <button
                                        type="button"
                                        onClick={handleDeselectAll}
                                        className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:underline cursor-pointer"
                                    >
                                        Deselect All
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="max-h-80 overflow-y-auto divide-y divide-[color:var(--border)] border border-[color:var(--border)] rounded-xl">
                            {sortedEligibleMembers.map((member) => {
                                const hasMatchingActive =
                                    recommendations !== null ||
                                    excludedCandidates !== null ||
                                    memberLlmProvenance !== null ||
                                    memberNeedsClarification;
                                const isSelected = assignData.user_ids.includes(member.id);
                                const rec = hasMatchingActive
                                    ? recommendations?.find(
                                          (r) =>
                                              r.user_id === member.id &&
                                              (r.suitability_score ?? 0) >= 60 &&
                                              !r.exclusion_reason
                                      )
                                    : undefined;
                                const excl =
                                    hasMatchingActive && !rec
                                        ? excludedCandidates?.find((r) => r.user_id === member.id)
                                        : undefined;
                                const skills = hasMatchingActive
                                    ? rec?.extracted_skills || excl?.extracted_skills || member.resume?.skills || []
                                    : [];
                                const score = hasMatchingActive ? (rec?.suitability_score ?? undefined) : undefined;
                                const status = hasMatchingActive
                                    ? rec?.eligibility_status || member.resume?.eligibility_status
                                    : undefined;
                                const isOutsideEvent =
                                    member.is_event_participant === false ||
                                    rec?.is_event_participant === false ||
                                    excl?.is_event_participant === false;
                                const shortContext = formatShortContext(member.context);

                                return (
                                    <div
                                        key={member.id}
                                        onClick={() => toggleMemberSelection(member.id)}
                                        className={`p-3 flex items-start gap-3 transition-colors cursor-pointer select-none ${
                                            isSelected
                                                ? 'bg-orange-50/70 dark:bg-orange-950/25'
                                                : 'bg-[color:var(--card)] hover:bg-[color:var(--soft-surface)]'
                                        }`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={isSelected}
                                            onChange={() => {}}
                                            className="w-4 h-4 mt-0.5 rounded text-[color:var(--primary)] border-[color:var(--border)] bg-[color:var(--card)] focus:ring-[color:var(--primary)]/20 cursor-pointer shrink-0"
                                        />
                                        <div className="min-w-0 flex-1 space-y-1.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <p className="text-xs font-semibold text-[color:var(--text)] truncate">
                                                    {member.name}
                                                </p>

                                                {isOutsideEvent ? (
                                                    <span
                                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.625rem] font-semibold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 shrink-0 whitespace-nowrap"
                                                        title="User is not currently part of this event"
                                                    >
                                                        <UserX className="w-3 h-3 text-purple-600 dark:text-purple-400 shrink-0" />
                                                        <span>Outside Event</span>
                                                    </span>
                                                ) : shortContext ? (
                                                    <span
                                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.625rem] font-medium bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900/40 shrink-0 max-w-[210px]"
                                                        title={member.context ?? undefined}
                                                    >
                                                        <Info className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                                                        <span className="truncate">{shortContext}</span>
                                                    </span>
                                                ) : null}
                                            </div>

                                            {(score !== undefined || rec?.exclusion_reason) && (
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span
                                                        className={`px-2 py-0.5 rounded-full text-[0.625rem] font-bold whitespace-nowrap shrink-0 ${
                                                            rec?.exclusion_reason
                                                                ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
                                                                : (score ?? 0) >= 85
                                                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                                                                : (score ?? 0) >= 60
                                                                    ? 'bg-teal-100 text-teal-800 dark:bg-teal-950/50 dark:text-teal-300 border border-teal-300 dark:border-teal-800'
                                                                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                                                        }`}
                                                    >
                                                        {score !== undefined ? `${score}% Match` : 'Insufficient Info'} • {status || 'Not Qualified'}
                                                    </span>
                                                </div>
                                            )}

                                            {skills.length > 0 && (
                                                <div className="flex items-center gap-1 flex-wrap pt-0.5">
                                                    <span className="text-[0.625rem] text-[color:var(--muted)] font-medium shrink-0">Skills:</span>
                                                    {skills.map((s, idx) => (
                                                        <span
                                                            key={idx}
                                                            className="px-1.5 py-0.5 rounded text-[0.625rem] bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)]"
                                                        >
                                                            {s}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}

                            {sortedEligibleMembers.length === 0 && (
                                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                                    No members match &ldquo;{memberSearchQuery}&rdquo;.
                                </div>
                            )}
                        </div>

                        <InputError message={assignErrors.user_id || assignErrors.user_ids} />
                    </div>
                ) : (
                    <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                        <div className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-200">
                            <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span>No Eligible Members Available</span>
                        </div>
                        <p className="leading-relaxed">All eligible verified users are already assigned to this committee.</p>
                    </div>
                )}

                <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-between gap-2.5">
                    <span className="text-xs text-[color:var(--muted)]">
                        {assignData.user_ids.length > 0
                            ? `${assignData.user_ids.length} member${assignData.user_ids.length === 1 ? '' : 's'} selected`
                            : 'No members selected'}
                    </span>
                    <div className="flex items-center gap-2">
                        <Button type="button" variant="outline" onClick={onClose} disabled={assignProcessing}>
                            Cancel
                        </Button>
                        {eligibleMembers.length > 0 && (
                            <Button
                                type="submit"
                                variant="primary"
                                isLoading={assignProcessing}
                                disabled={assignProcessing || assignData.user_ids.length === 0}
                            >
                                {assignData.user_ids.length > 1
                                    ? `Assign (${assignData.user_ids.length}) Members`
                                    : 'Assign Member'}
                            </Button>
                        )}
                    </div>
                </div>
            </form>
        </Modal>
    );
}

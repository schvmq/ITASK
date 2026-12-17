import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Popover as PopoverPrimitive } from 'radix-ui';
import {
    AlertCircle,
    Check,
    ChevronDown,
    Loader2,
    Search,
    Sparkles,
    UserPlus,
    X,
} from 'lucide-react';
import {
    DeliberationRecommendation,
    LlmProvenance,
    RequiredSkillInfo,
    normalizeRecommendation,
} from '@/Components/TaskAssigneeDeliberationPanel';
import { AssigneeHoverTooltip } from '@/Components/Tasks/AssigneeHoverTooltip';

export interface AssignableMember {
    id: number;
    name: string;
    email?: string;
    is_co_chair?: boolean;
}

export interface SkillMatchContext {
    projectId: number | string;
    committeeId?: number | string | null;
    activityId?: number | string | null;
    taskId?: number | string | null;
    taskTitle: string;
    taskDescription?: string | null;
    requiredSkillIds?: number[];
}

export interface InlineAssigneePopoverProps {
    members: AssignableMember[];
    selectedIds: number[];
    onChange?: (nextIds: number[]) => void;
    onCommit?: (nextIds: number[]) => void | Promise<void>;
    disabled?: boolean;
    isSaving?: boolean;
    placeholder?: string;
    triggerVariant?: 'compact' | 'field' | 'minimal';
    skillContext?: SkillMatchContext;
    align?: 'start' | 'center' | 'end';
    className?: string;
    ariaLabel?: string;
}

const AVATAR_TONES = [
    'bg-blue-600 text-white',
    'bg-emerald-600 text-white',
    'bg-amber-600 text-white',
    'bg-violet-600 text-white',
    'bg-rose-600 text-white',
    'bg-teal-600 text-white',
];

function getInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getAvatarTone(id: number): string {
    return AVATAR_TONES[Math.abs(id) % AVATAR_TONES.length];
}

function haveSameIds(a: number[], b: number[]): boolean {
    if (a.length !== b.length) return false;
    const setA = new Set(a);
    return b.every((id) => setA.has(id));
}

export const InlineAssigneePopover: React.FC<InlineAssigneePopoverProps> = ({
    members,
    selectedIds,
    onChange,
    onCommit,
    disabled = false,
    isSaving = false,
    placeholder = 'Assign',
    triggerVariant = 'compact',
    skillContext,
    align = 'end',
    className = '',
    ariaLabel,
}) => {
    const [open, setOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [draftIds, setDraftIds] = useState<number[]>(selectedIds);
    const [escapedClose, setEscapedClose] = useState(false);

    // Skill-match state inside popover
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [useOllama, setUseOllama] = useState(false);
    const [hasAnalyzed, setHasAnalyzed] = useState(false);
    const [recommendations, setRecommendations] = useState<DeliberationRecommendation[]>([]);
    const [requiredSkills, setRequiredSkills] = useState<RequiredSkillInfo[]>([]);
    const [clarificationMessage, setClarificationMessage] = useState<string | null>(null);
    const [llmProvenance, setLlmProvenance] = useState<LlmProvenance | null>(null);
    const [analysisError, setAnalysisError] = useState<string | null>(null);
    const [expandedReasonIds, setExpandedReasonIds] = useState<Record<number, boolean>>({});

    useEffect(() => {
        if (!open) {
            setDraftIds(selectedIds);
        }
    }, [selectedIds, open]);

    const activeIds = open && onCommit ? draftIds : selectedIds;

    const selectedMembers = useMemo(() => {
        const map = new Map(members.map((m) => [m.id, m]));
        return activeIds.map((id) => map.get(id)).filter((m): m is AssignableMember => Boolean(m));
    }, [members, activeIds]);

    const recommendationByUserId = useMemo(() => {
        const map = new Map<number, DeliberationRecommendation>();
        recommendations.forEach((rec) => {
            if ((rec.score ?? 0) >= 60 && rec.fit_level !== 'Excluded') {
                map.set(rec.user_id, rec);
            }
        });
        return map;
    }, [recommendations]);

    const filteredMembers = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const list = members.filter((member) => {
            if (!q) return true;
            return (
                member.name.toLowerCase().includes(q) ||
                (member.email ?? '').toLowerCase().includes(q)
            );
        });

        if (!hasAnalyzed) {
            return [...list].sort((a, b) => {
                const aSelected = activeIds.includes(a.id) ? 0 : 1;
                const bSelected = activeIds.includes(b.id) ? 0 : 1;
                if (aSelected !== bSelected) return aSelected - bSelected;
                return a.name.localeCompare(b.name);
            });
        }

        // Keep all committee members selectable even if below the 60% recommendation threshold;
        // surface qualifying matches first, followed by selected and remaining members.
        return [...list].sort((a, b) => {
            const recA = recommendationByUserId.get(a.id);
            const recB = recommendationByUserId.get(b.id);
            const scoreA = recA?.score ?? -1;
            const scoreB = recB?.score ?? -1;
            if (scoreA !== scoreB) return scoreB - scoreA;
            const aSelected = activeIds.includes(a.id) ? 0 : 1;
            const bSelected = activeIds.includes(b.id) ? 0 : 1;
            if (aSelected !== bSelected) return aSelected - bSelected;
            return a.name.localeCompare(b.name);
        });
    }, [members, searchQuery, hasAnalyzed, recommendationByUserId, activeIds]);

    const isDirty = Boolean(onCommit && !haveSameIds(draftIds, selectedIds));

    const toggleMember = (userId: number) => {
        if (disabled || isSaving) return;
        if (onCommit) {
            setDraftIds((prev) =>
                prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
            );
            return;
        }
        const next = selectedIds.includes(userId)
            ? selectedIds.filter((id) => id !== userId)
            : [...selectedIds, userId];
        onChange?.(next);
    };

    const clearSelection = () => {
        if (disabled || isSaving) return;
        if (onCommit) {
            setDraftIds([]);
        } else {
            onChange?.([]);
        }
    };

    const handleCommitAndClose = async () => {
        if (onCommit && isDirty) {
            await onCommit(draftIds);
        }
        setOpen(false);
    };

    const handleOpenChange = async (nextOpen: boolean) => {
        if (nextOpen) {
            setDraftIds(selectedIds);
            setEscapedClose(false);
            setOpen(true);
            return;
        }
        if (onCommit && isDirty && !escapedClose && !isSaving) {
            await onCommit(draftIds);
        } else {
            setDraftIds(selectedIds);
        }
        setEscapedClose(false);
        setOpen(false);
    };

    const canAnalyzeSkills = Boolean(
        skillContext && skillContext.taskTitle && skillContext.taskTitle.trim().length > 0
    );

    const handleSuggestBySkills = async () => {
        if (!skillContext || !canAnalyzeSkills || isAnalyzing) return;
        setIsAnalyzing(true);
        setAnalysisError(null);
        try {
            const payload: Record<string, any> = {
                task_title: skillContext.taskTitle.trim(),
                task_description: skillContext.taskDescription?.trim() || null,
                use_ollama: useOllama,
            };
            if (skillContext.committeeId) payload.committee_id = Number(skillContext.committeeId);
            if (skillContext.activityId) payload.activity_id = Number(skillContext.activityId);
            if (skillContext.taskId) payload.task_id = Number(skillContext.taskId);
            if (skillContext.requiredSkillIds && skillContext.requiredSkillIds.length > 0) {
                payload.required_skill_ids = skillContext.requiredSkillIds;
            }

            const res = await axios.post(
                `/projects/${skillContext.projectId}/tasks/recommend-assignees`,
                payload
            );
            if (res.data?.success) {
                const rawList = Array.isArray(res.data.recommendations)
                    ? res.data.recommendations
                    : [];
                const normalized: DeliberationRecommendation[] = rawList
                    .map(normalizeRecommendation)
                    .filter((rec: DeliberationRecommendation) => (rec.score ?? 0) >= 60 && rec.fit_level !== 'Excluded');
                normalized.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
                setRecommendations(normalized);
                setExpandedReasonIds({});
                setRequiredSkills(Array.isArray(res.data.required_skills) ? res.data.required_skills : []);
                setClarificationMessage(
                    res.data.needs_clarification ? res.data.clarification_message || null : null
                );
                setLlmProvenance(res.data.llm_provenance || null);
                setHasAnalyzed(true);
            } else {
                setAnalysisError(res.data?.message || 'Unable to compute skill rankings.');
            }
        } catch (err: any) {
            setAnalysisError(
                err?.response?.data?.message || 'Could not evaluate candidate skill fit.'
            );
        } finally {
            setIsAnalyzing(false);
        }
    };

    const fullNamesTitle =
        selectedMembers.length > 0
            ? selectedMembers.map((m) => m.name).join(', ')
            : placeholder;

    const triggerClasses =
        triggerVariant === 'field'
            ? `w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[40px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] hover:border-[color:var(--border-strong)] text-left text-xs transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${className}`
            : triggerVariant === 'minimal'
            ? `inline-flex items-center gap-1.5 -ml-2 px-2 py-1 min-h-[28px] rounded-md hover:bg-[color:var(--soft-surface)] text-xs font-normal text-[color:var(--text)] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${className}`
            : `inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[32px] rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] hover:bg-[color:var(--soft-surface)] text-xs font-medium text-[color:var(--text)] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${className}`;

    return (
        <PopoverPrimitive.Root open={open} onOpenChange={handleOpenChange}>
            <AssigneeHoverTooltip assignees={selectedMembers} disabled={open || selectedMembers.length === 0}>
                <PopoverPrimitive.Trigger asChild>
                    <button
                    type="button"
                    disabled={disabled || isSaving}
                    title={fullNamesTitle}
                    aria-label={ariaLabel || fullNamesTitle}
                    className={triggerClasses}
                >
                    {selectedMembers.length === 0 ? (
                        <span className="inline-flex items-center gap-1.5 text-[color:var(--muted)] min-w-0">
                            <UserPlus className="w-3.5 h-3.5 shrink-0" />
                            {placeholder && <span className="truncate">{placeholder}</span>}
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                            <span className="flex items-center -space-x-1.5 shrink-0">
                                {selectedMembers.slice(0, 3).map((m) => (
                                    <span
                                        key={m.id}
                                        className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[0.5625rem] font-bold ring-2 ring-[color:var(--card)] ${getAvatarTone(m.id)}`}
                                    >
                                        {getInitials(m.name)}
                                    </span>
                                ))}
                                {selectedMembers.length > 3 && (
                                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[0.5625rem] font-bold bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] ring-2 ring-[color:var(--card)]">
                                        +{selectedMembers.length - 3}
                                    </span>
                                )}
                            </span>
                            <span className={`truncate ${triggerVariant === 'minimal' ? 'font-normal' : 'font-medium'} text-[color:var(--text)] max-w-[140px]`}>
                                {selectedMembers.length === 1
                                    ? selectedMembers[0].name
                                    : `${selectedMembers[0].name.split(' ')[0]} +${selectedMembers.length - 1}`}
                            </span>
                        </span>
                    )}
                    {isSaving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[color:var(--muted)] shrink-0" />
                    ) : triggerVariant === 'field' ? (
                        <ChevronDown className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                    ) : null}
                    </button>
                </PopoverPrimitive.Trigger>
            </AssigneeHoverTooltip>

            <PopoverPrimitive.Portal>
                <PopoverPrimitive.Content
                    align={align}
                    sideOffset={6}
                    collisionPadding={12}
                    onEscapeKeyDown={() => {
                        setEscapedClose(true);
                        setDraftIds(selectedIds);
                    }}
                    className="z-[90] w-[330px] sm:w-[375px] rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] shadow-xl outline-none overflow-hidden"
                >
                    {/* Search Bar */}
                    <div className="p-2.5 border-b border-[color:var(--border)] space-y-2 bg-[color:var(--soft-surface)]/40">
                        <div className="relative flex items-center">
                            <Search className="w-3.5 h-3.5 text-[color:var(--muted)] absolute left-2.5 pointer-events-none" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search committee members..."
                                autoFocus
                                className="w-full h-8 pl-8 pr-7 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-xs text-[color:var(--text)] placeholder:text-[color:var(--muted)] focus:outline-none focus:ring-2 focus:ring-[color:var(--accent)]/40 focus:border-[color:var(--accent)]"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery('')}
                                    aria-label="Clear search"
                                    className="absolute right-2 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>

                        {/* Integrated Skill Matching Controls */}
                        {skillContext && (
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <button
                                        type="button"
                                        onClick={handleSuggestBySkills}
                                        disabled={!canAnalyzeSkills || isAnalyzing}
                                        title={
                                            !canAnalyzeSkills
                                                ? 'Enter a task title to match committee skills'
                                                : 'Rank members by verified skills & CV'
                                        }
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[color:var(--border)] bg-[color:var(--card)] hover:border-[color:var(--primary)]/50 hover:text-[color:var(--primary)] text-[0.6875rem] font-semibold text-[color:var(--text)] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        {isAnalyzing ? (
                                            <Loader2 className="w-3 h-3 animate-spin text-[color:var(--primary)]" />
                                        ) : (
                                            <Sparkles className="w-3 h-3 text-[color:var(--primary)]" />
                                        )}
                                        <span>{hasAnalyzed ? 'Re-rank by skills' : 'Suggest by skills'}</span>
                                    </button>

                                    <label className="inline-flex items-center gap-1.5 text-[0.6875rem] text-[color:var(--muted)] cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={useOllama}
                                            onChange={(e) => setUseOllama(e.target.checked)}
                                            className="rounded border-[color:var(--border)] text-[color:var(--primary)] focus:ring-[color:var(--primary)]/40 w-3.5 h-3.5"
                                        />
                                        <span>AI Assist</span>
                                    </label>
                                </div>

                                {hasAnalyzed && requiredSkills.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                        <span className="text-[0.625rem] font-medium text-[color:var(--muted)]">
                                            Matched skills:
                                        </span>
                                        {requiredSkills.slice(0, 4).map((skill) => (
                                            <span
                                                key={`${skill.code}-${skill.name}`}
                                                className="px-1.5 py-0.5 rounded bg-[color:var(--card)] border border-[color:var(--border)] text-[0.625rem] font-medium text-[color:var(--text)]"
                                            >
                                                {skill.name}
                                            </span>
                                        ))}
                                        {llmProvenance?.used && (
                                            <span className="px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-700 dark:text-violet-300 text-[0.625rem] font-medium">
                                                AI ranked
                                            </span>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => setHasAnalyzed(false)}
                                            className="ml-auto text-[0.625rem] font-medium text-[color:var(--primary)] hover:underline cursor-pointer"
                                        >
                                            Clear ranking
                                        </button>
                                    </div>
                                )}

                                {clarificationMessage && (
                                    <div className="flex items-start gap-1.5 text-[0.6875rem] text-amber-700 dark:text-amber-300 bg-amber-500/10 rounded-md px-2 py-1">
                                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                        <span>{clarificationMessage}</span>
                                    </div>
                                )}

                                {analysisError && (
                                    <div className="flex items-start gap-1.5 text-[0.6875rem] text-rose-700 dark:text-rose-300 bg-rose-500/10 rounded-md px-2 py-1">
                                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                        <span>{analysisError}</span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Member Multi-Select List */}
                    <div className="max-h-[260px] overflow-y-auto divide-y divide-[color:var(--border)]/60">
                        {filteredMembers.length === 0 ? (
                            <div className="px-3 py-6 text-center text-xs text-[color:var(--muted)] space-y-2">
                                <p>
                                    {members.length === 0
                                        ? 'No eligible members in this committee yet.'
                                        : 'No members match your search.'}
                                </p>
                            </div>
                        ) : (
                            filteredMembers.map((member) => {
                                const checked = activeIds.includes(member.id);
                                const rec = hasAnalyzed ? recommendationByUserId.get(member.id) : undefined;
                                const isReasonExpanded = Boolean(expandedReasonIds[member.id]);
                                const canToggleReason = Boolean(rec?.reason && rec.reason.length > 75);
                                const scoreBadgeTone =
                                    rec?.score !== null && rec?.score !== undefined
                                        ? rec.score >= 80
                                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                            : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                        : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)]';

                                return (
                                    <div
                                        key={member.id}
                                        role="checkbox"
                                        aria-checked={checked}
                                        tabIndex={0}
                                        onClick={() => toggleMember(member.id)}
                                        onKeyDown={(e) => {
                                            if (e.key === ' ' || e.key === 'Enter') {
                                                e.preventDefault();
                                                toggleMember(member.id);
                                            }
                                        }}
                                        className={`w-full flex items-start gap-2.5 px-3 py-2 text-left transition-colors cursor-pointer hover:bg-[color:var(--soft-surface)]/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--primary)] ${
                                            checked ? 'bg-[color:var(--primary)]/5' : ''
                                        }`}
                                    >
                                        <span
                                            className={`mt-0.5 inline-flex items-center justify-center w-4 h-4 rounded-[4px] border shrink-0 transition-colors ${
                                                checked
                                                    ? 'bg-[color:var(--primary)] border-[color:var(--primary)] text-white'
                                                    : 'border-[color:var(--border-strong)] bg-[color:var(--card)]'
                                            }`}
                                        >
                                            {checked && <Check className="w-3 h-3 stroke-[2.5]" />}
                                        </span>

                                        <span
                                            className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-[0.625rem] font-bold shrink-0 ${getAvatarTone(member.id)}`}
                                        >
                                            {getInitials(member.name)}
                                        </span>

                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center justify-between gap-1.5">
                                                <span className="text-xs font-semibold text-[color:var(--text)] truncate">
                                                    {member.name}
                                                </span>
                                                <div className="flex items-center gap-1 shrink-0">
                                                    {member.is_co_chair && (
                                                        <span className="px-1.5 py-0.5 rounded bg-[color:var(--soft-surface)] text-[0.625rem] font-medium text-[color:var(--muted)]">
                                                            Co-Chair
                                                        </span>
                                                    )}
                                                    {rec && rec.score !== null && (
                                                        <span
                                                            className={`px-1.5 py-0.5 rounded text-[0.625rem] font-bold tabular-nums ${scoreBadgeTone}`}
                                                        >
                                                            {rec.score}%
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            {rec ? (
                                                <div className="mt-0.5 space-y-1">
                                                    {rec.reason && (
                                                        <div className="space-y-0.5">
                                                            <p
                                                                className={`text-[0.6875rem] text-[color:var(--muted)] leading-relaxed ${
                                                                    isReasonExpanded ? 'whitespace-pre-line' : 'line-clamp-2'
                                                                }`}
                                                            >
                                                                {rec.reason}
                                                            </p>
                                                            {canToggleReason && (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        setExpandedReasonIds((prev) => ({
                                                                            ...prev,
                                                                            [member.id]: !prev[member.id],
                                                                        }));
                                                                    }}
                                                                    className="text-[0.6875rem] font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                                                                >
                                                                    {isReasonExpanded ? 'Hide' : 'Show more'}
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                    {rec.matched_skill_details && rec.matched_skill_details.length > 0 && (
                                                        <div className="flex flex-wrap gap-1">
                                                            {rec.matched_skill_details
                                                                .filter((d) => !d.missing && d.met !== false)
                                                                .slice(0, 3)
                                                                .map((d) => (
                                                                    <span
                                                                        key={d.skill_id}
                                                                        className="px-1.5 py-0.5 rounded bg-[color:var(--soft-surface)] text-[0.625rem] text-[color:var(--text)]"
                                                                    >
                                                                        {d.name}
                                                                        {d.rating !== null && d.rating !== undefined ? ` · ${d.rating}/4` : ''}
                                                                    </span>
                                                                ))}
                                                        </div>
                                                    )}
                                                </div>
                                            ) : (
                                                member.email && (
                                                    <p className="text-[0.6875rem] text-[color:var(--muted)] truncate">
                                                        {member.email}
                                                    </p>
                                                )
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>

                    {/* Footer Actions */}
                    <div className="px-3 py-2 border-t border-[color:var(--border)] bg-[color:var(--soft-surface)]/40 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-[0.6875rem] text-[color:var(--muted)]">
                            <span className="font-medium tabular-nums">
                                {activeIds.length} selected
                            </span>
                            {activeIds.length > 0 && (
                                <button
                                    type="button"
                                    onClick={clearSelection}
                                    className="text-[0.6875rem] font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] underline cursor-pointer"
                                >
                                    Clear
                                </button>
                            )}
                        </div>

                        <div className="flex items-center gap-1.5">
                            {onCommit ? (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setDraftIds(selectedIds);
                                            setEscapedClose(true);
                                            setOpen(false);
                                        }}
                                        className="px-2.5 py-1 rounded-md text-[0.6875rem] font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="button"
                                        disabled={isSaving}
                                        onClick={handleCommitAndClose}
                                        className="px-2.5 py-1 rounded-md bg-[color:var(--primary)] hover:bg-[color:var(--accent-hover)] text-white text-[0.6875rem] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                        {isSaving ? 'Saving...' : isDirty ? 'Apply' : 'Done'}
                                    </button>
                                </>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setOpen(false)}
                                    className="px-2.5 py-1 rounded-md bg-[color:var(--primary)] hover:bg-[color:var(--accent-hover)] text-white text-[0.6875rem] font-semibold transition-colors cursor-pointer"
                                >
                                    Done
                                </button>
                            )}
                        </div>
                    </div>
                </PopoverPrimitive.Content>
            </PopoverPrimitive.Portal>
        </PopoverPrimitive.Root>
    );
};

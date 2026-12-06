import React, { useMemo, useState } from 'react';
import { Check, Search, Sparkles, X } from 'lucide-react';
import { SkillCatalogItem } from '@/types/skills';

interface SkillRequirementPickerProps {
    skills: SkillCatalogItem[];
    selectedSkillIds: number[];
    onChange: (ids: number[]) => void;
    label?: string;
    helperText?: string;
    disabled?: boolean;
}

/**
 * Optional compact multi-select picker allowing Chairpersons / Committee Chairs
 * to explicitly pick competencies from the 18-skill catalog.
 * Leaving blank falls back cleanly to automatic keyword/context inference.
 */
export function SkillRequirementPicker({
    skills = [],
    selectedSkillIds = [],
    onChange,
    label = 'Required Competencies (Optional)',
    helperText = 'Leave blank to infer from title & description, or pin exact competencies to override automatic matching.',
    disabled = false,
}: SkillRequirementPickerProps) {
    const [searchQuery, setSearchQuery] = useState('');
    const [isExpanded, setIsExpanded] = useState(() => selectedSkillIds.length > 0);

    const selectedSet = useMemo(
        () => new Set(selectedSkillIds.map((id) => Number(id))),
        [selectedSkillIds]
    );

    const selectedSkills = useMemo(
        () => skills.filter((s) => selectedSet.has(Number(s.id))),
        [skills, selectedSet]
    );

    const filteredSkills = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return skills;
        return skills.filter(
            (s) =>
                s.name.toLowerCase().includes(q) ||
                (s.category_name || '').toLowerCase().includes(q) ||
                (s.statement || '').toLowerCase().includes(q)
        );
    }, [skills, searchQuery]);

    if (!skills || skills.length === 0) {
        return null;
    }

    const toggleSkill = (skillId: number) => {
        if (disabled) return;
        const idNum = Number(skillId);
        if (selectedSet.has(idNum)) {
            onChange(selectedSkillIds.filter((id) => Number(id) !== idNum));
        } else {
            onChange([...selectedSkillIds, idNum]);
        }
    };

    return (
        <div className="space-y-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)]/40 p-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[color:var(--primary)] shrink-0" />
                    <span className="text-xs font-semibold text-[color:var(--text)]">
                        {label}
                    </span>
                    {selectedSkills.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[color:var(--primary)]/15 text-[color:var(--primary)] tabular-nums">
                            {selectedSkills.length} selected
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    {selectedSkills.length > 0 && !disabled && (
                        <button
                            type="button"
                            onClick={() => onChange([])}
                            className="text-[11px] font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                        >
                            Clear
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setIsExpanded((prev) => !prev)}
                        className="text-[11px] font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                    >
                        {isExpanded ? 'Hide picker' : selectedSkills.length > 0 ? 'Edit skills' : 'Choose skills'}
                    </button>
                </div>
            </div>

            <p className="text-[11px] text-[color:var(--muted)] leading-snug">
                {helperText}
            </p>

            {selectedSkills.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {selectedSkills.map((skill) => (
                        <span
                            key={skill.id}
                            className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-md text-[11px] font-medium bg-[color:var(--primary)]/10 text-[color:var(--primary)] border border-[color:var(--primary)]/25"
                        >
                            <span>{skill.name}</span>
                            {!disabled && (
                                <button
                                    type="button"
                                    onClick={() => toggleSkill(skill.id)}
                                    aria-label={`Remove ${skill.name}`}
                                    className="p-0.5 rounded hover:bg-[color:var(--primary)]/15 cursor-pointer"
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            )}
                        </span>
                    ))}
                </div>
            )}

            {isExpanded && (
                <div className="pt-2 space-y-2 border-t border-[color:var(--border)]">
                    <div className="relative">
                        <Search className="w-3.5 h-3.5 text-[color:var(--muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Filter 18 standardized skills..."
                            className="w-full pl-8 pr-3 py-1.5 rounded-md border border-[color:var(--border)] bg-[color:var(--card)] text-xs text-[color:var(--text)] focus:outline-none focus:ring-2 focus:ring-[color:var(--primary)]/40"
                        />
                    </div>
                    <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                        {filteredSkills.map((skill) => {
                            const checked = selectedSet.has(Number(skill.id));
                            return (
                                <button
                                    key={skill.id}
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => toggleSkill(skill.id)}
                                    className={`flex items-start gap-2 p-2 rounded-md border text-left text-xs transition-colors cursor-pointer ${
                                        checked
                                            ? 'bg-[color:var(--primary)]/10 border-[color:var(--primary)] text-[color:var(--text)]'
                                            : 'bg-[color:var(--card)] border-[color:var(--border)] text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                    }`}
                                >
                                    <span
                                        className={`mt-0.5 w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${
                                            checked
                                                ? 'bg-[color:var(--primary)] border-[color:var(--primary)] text-white'
                                                : 'border-[color:var(--border)]'
                                        }`}
                                    >
                                        {checked && <Check className="w-2.5 h-2.5" />}
                                    </span>
                                    <span className="min-w-0 leading-tight">
                                        <span className="block font-medium text-[color:var(--text)] truncate">
                                            {skill.name}
                                        </span>
                                        {skill.category_name && (
                                            <span className="block text-[10px] text-[color:var(--muted)] truncate">
                                                {skill.category_name}
                                            </span>
                                        )}
                                    </span>
                                </button>
                            );
                        })}
                        {filteredSkills.length === 0 && (
                            <p className="col-span-full text-[11px] text-[color:var(--muted)] py-2 text-center">
                                No matching skills found.
                            </p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

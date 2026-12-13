import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Sparkles, X } from 'lucide-react';

export interface SkillOption {
    id: number;
    code: string;
    name: string;
    statement?: string;
}

export interface SkillCategoryOption {
    id: number;
    name: string;
    skills: SkillOption[];
}

export interface SkillRequirementPickerProps {
    skillCatalog?: SkillCategoryOption[];
    selectedIds: number[];
    onChange: (ids: number[]) => void;
    disabled?: boolean;
    label?: string;
    helperText?: string;
}

export function SkillRequirementPicker({
    skillCatalog = [],
    selectedIds,
    onChange,
    disabled = false,
    label = 'Relevant Competencies (Optional)',
    helperText = 'Optionally pin specific competencies from the 18-skill catalog. Leave blank to infer from title and description.',
}: SkillRequirementPickerProps) {
    const [isExpanded, setIsExpanded] = useState(selectedIds.length > 0);

    if (!skillCatalog || skillCatalog.length === 0) {
        return null;
    }

    const toggleSkill = (skillId: number) => {
        if (disabled) return;
        if (selectedIds.includes(skillId)) {
            onChange(selectedIds.filter((id) => id !== skillId));
        } else {
            onChange([...selectedIds, skillId]);
        }
    };

    return (
        <div
            className="rounded-lg border overflow-hidden"
            style={{
                borderColor: 'var(--border, #e2e8f0)',
                backgroundColor: 'var(--surface-muted, #f8fafc)',
            }}
        >
            <button
                type="button"
                disabled={disabled}
                onClick={() => setIsExpanded((prev) => !prev)}
                className="w-full px-3 py-2 flex items-center justify-between text-left transition-colors hover:opacity-90"
            >
                <div className="flex items-center gap-2 min-w-0">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span className="text-xs font-semibold truncate" style={{ color: 'var(--text, #1e293b)' }}>
                        {label}
                    </span>
                    {selectedIds.length > 0 && (
                        <span className="text-[0.6875rem] font-medium px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            {selectedIds.length} selected
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    {selectedIds.length > 0 && (
                        <span
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                                e.stopPropagation();
                                if (!disabled) onChange([]);
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    if (!disabled) onChange([]);
                                }
                            }}
                            className="inline-flex items-center gap-0.5 text-[0.6875rem] text-rose-600 hover:text-rose-700"
                        >
                            <X className="w-3 h-3" />
                            Clear
                        </span>
                    )}
                    {isExpanded ? (
                        <ChevronUp className="w-4 h-4" style={{ color: 'var(--muted, #64748b)' }} />
                    ) : (
                        <ChevronDown className="w-4 h-4" style={{ color: 'var(--muted, #64748b)' }} />
                    )}
                </div>
            </button>

            {isExpanded && (
                <div
                    className="px-3 pb-3 pt-2 border-t space-y-2.5 max-h-60 overflow-y-auto"
                    style={{
                        borderColor: 'var(--border, #e2e8f0)',
                        backgroundColor: 'var(--card, #ffffff)',
                    }}
                >
                    <p className="text-[0.6875rem] leading-relaxed" style={{ color: 'var(--muted, #64748b)' }}>
                        {helperText}
                    </p>
                    {skillCatalog.map((category) => (
                        <div key={category.id} className="space-y-1">
                            <p
                                className="text-[0.6875rem] font-semibold uppercase tracking-wider"
                                style={{ color: 'var(--muted, #64748b)' }}
                            >
                                {category.name}
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                                {category.skills.map((skill) => {
                                    const active = selectedIds.includes(skill.id);
                                    return (
                                        <button
                                            key={skill.id}
                                            type="button"
                                            disabled={disabled}
                                            title={skill.statement || skill.name}
                                            onClick={() => toggleSkill(skill.id)}
                                            className={`px-2 py-1 rounded text-[0.6875rem] font-medium border transition-colors text-left ${
                                                active
                                                    ? 'bg-emerald-700 text-white border-emerald-700'
                                                    : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400'
                                            }`}
                                        >
                                            {skill.name}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

export default SkillRequirementPicker;

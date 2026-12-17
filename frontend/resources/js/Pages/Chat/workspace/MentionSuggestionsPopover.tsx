import React from 'react';
import { Avatar, AvatarFallback } from '@/Components/ui/avatar';
import { getInitials, getMemberRoleBadge } from './chatUtils';

interface MentionSuggestionsPopoverProps {
    suggestions: Array<{ id: number; name: string; role?: string; role_label?: string }>;
    selectedIndex: number;
    onSelect: (name: string) => void;
}

export function MentionSuggestionsPopover({
    suggestions,
    selectedIndex,
    onSelect,
}: MentionSuggestionsPopoverProps) {
    if (suggestions.length === 0) return null;

    return (
        <div className="absolute bottom-full left-3 right-3 sm:left-4 sm:right-4 mb-2 p-1.5 rounded-2xl bg-[color:var(--card)] border border-[color:var(--border)] shadow-2xl max-h-56 overflow-y-auto z-40 space-y-0.5 animate-modal-in">
            <p className="px-2.5 py-1 text-[0.625rem] font-bold uppercase tracking-wider text-[color:var(--muted)] flex items-center justify-between">
                <span>Mention by name or role</span>
                <span className="text-[0.5625rem] font-normal lowercase">{suggestions.length} found</span>
            </p>
            {suggestions.map((m, idx) => {
                const roleBadge = getMemberRoleBadge(m.role || m.role_label);
                return (
                    <button
                        key={m.id}
                        type="button"
                        onClick={() => onSelect(m.name)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left cursor-pointer transition-colors msg-interactive ${
                            idx === selectedIndex
                                ? 'bg-[color:var(--primary)] text-white font-bold'
                                : 'hover:bg-[color:var(--soft-surface)] text-[color:var(--text)]'
                        }`}
                    >
                        <div className="flex items-center gap-2 min-w-0">
                            <Avatar className="w-5 h-5 text-[0.5625rem] font-black shrink-0">
                                <AvatarFallback>{getInitials(m.name)}</AvatarFallback>
                            </Avatar>
                            <span className="truncate font-semibold">{m.name}</span>
                        </div>
                        <span
                            className={`shrink-0 px-1.5 py-0.5 rounded text-[0.625rem] font-bold border ${
                                idx === selectedIndex
                                    ? 'bg-white/20 text-white border-white/30'
                                    : roleBadge.style
                            }`}
                        >
                            {roleBadge.label}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}

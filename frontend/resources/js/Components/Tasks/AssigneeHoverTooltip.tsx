import React from 'react';
import { Tooltip as TooltipPrimitive } from 'radix-ui';

export interface TooltipAssigneeItem {
    id: number;
    name: string;
}

interface AssigneeHoverTooltipProps {
    assignees: TooltipAssigneeItem[];
    disabled?: boolean;
    children: React.ReactElement;
}

function getInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const AVATAR_TONES = [
    'bg-blue-600 text-white',
    'bg-emerald-600 text-white',
    'bg-amber-600 text-white',
    'bg-violet-600 text-white',
    'bg-rose-600 text-white',
    'bg-teal-600 text-white',
];

export const AssigneeHoverTooltip: React.FC<AssigneeHoverTooltipProps> = ({
    assignees,
    disabled = false,
    children,
}) => {
    if (disabled || assignees.length === 0) {
        return children;
    }

    return (
        <TooltipPrimitive.Provider delayDuration={100}>
            <TooltipPrimitive.Root>
                <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
                <TooltipPrimitive.Portal>
                    <TooltipPrimitive.Content
                        side="top"
                        align="start"
                        sideOffset={6}
                        className="z-[95] rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] px-2.5 py-2 shadow-lg animate-modal-in select-none"
                    >
                        <p className="text-[0.625rem] font-normal text-[color:var(--muted)] mb-1.5">
                            Assigned ({assignees.length})
                        </p>
                        <div className="space-y-1">
                            {assignees.map((person) => (
                                <div key={person.id} className="flex items-center gap-2 text-xs font-normal text-[color:var(--text)]">
                                    <span
                                        className={`inline-flex items-center justify-center w-4 h-4 rounded-full text-[0.5rem] font-semibold shrink-0 ${
                                            AVATAR_TONES[Math.abs(person.id) % AVATAR_TONES.length]
                                        }`}
                                    >
                                        {getInitials(person.name)}
                                    </span>
                                    <span className="whitespace-nowrap">{person.name}</span>
                                </div>
                            ))}
                        </div>
                        <TooltipPrimitive.Arrow className="fill-[color:var(--card)]" />
                    </TooltipPrimitive.Content>
                </TooltipPrimitive.Portal>
            </TooltipPrimitive.Root>
        </TooltipPrimitive.Provider>
    );
};

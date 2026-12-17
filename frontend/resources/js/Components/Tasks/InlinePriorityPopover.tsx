import React, { useState } from 'react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { Check, Flag, Loader2 } from 'lucide-react';

export type TaskPriorityLevel = 'High' | 'Medium' | 'Low';

const PRIORITY_OPTIONS: Array<{
    value: TaskPriorityLevel;
    label: string;
    flagClass: string;
    textClass: string;
}> = [
    {
        value: 'High',
        label: 'High',
        flagClass: 'text-rose-600 dark:text-rose-400 fill-rose-600/20',
        textClass: 'text-rose-700 dark:text-rose-300',
    },
    {
        value: 'Medium',
        label: 'Medium',
        flagClass: 'text-amber-500 dark:text-amber-400 fill-amber-500/20',
        textClass: 'text-amber-700 dark:text-amber-300',
    },
    {
        value: 'Low',
        label: 'Low',
        flagClass: 'text-sky-600 dark:text-sky-400 fill-sky-600/20',
        textClass: 'text-sky-700 dark:text-sky-300',
    },
];

interface InlinePriorityPopoverProps {
    value?: string | null;
    disabled?: boolean;
    isSaving?: boolean;
    onSelectPriority: (next: TaskPriorityLevel) => void | Promise<void>;
    ariaLabel?: string;
    className?: string;
}

export const InlinePriorityPopover: React.FC<InlinePriorityPopoverProps> = ({
    value,
    disabled = false,
    isSaving = false,
    onSelectPriority,
    ariaLabel = 'Edit priority',
    className = '-ml-2',
}) => {
    const [open, setOpen] = useState(false);

    const normalized = PRIORITY_OPTIONS.find(
        (opt) => opt.value.toLowerCase() === (value || '').toLowerCase()
    );

    return (
        <PopoverPrimitive.Root open={open} onOpenChange={(next) => !disabled && setOpen(next)}>
            <PopoverPrimitive.Trigger asChild>
                <button
                    type="button"
                    disabled={disabled || isSaving}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={ariaLabel}
                    title={normalized ? `Priority: ${normalized.label}` : 'Set priority'}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-normal transition-colors ${className} ${
                        disabled
                            ? 'cursor-default'
                            : 'cursor-pointer hover:bg-[color:var(--soft-surface)]'
                    }`}
                >
                    {isSaving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[color:var(--muted)]" />
                    ) : normalized ? (
                        <>
                            <Flag className={`w-3.5 h-3.5 shrink-0 ${normalized.flagClass}`} />
                            <span className="text-[color:var(--text)]">{normalized.label}</span>
                        </>
                    ) : (
                        <Flag className="w-3.5 h-3.5 text-[color:var(--muted)] opacity-70" />
                    )}
                </button>
            </PopoverPrimitive.Trigger>

            <PopoverPrimitive.Portal>
                <PopoverPrimitive.Content
                    align="end"
                    sideOffset={6}
                    onClick={(e) => e.stopPropagation()}
                    className="z-50 w-40 rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-1.5 shadow-xl animate-modal-in select-none"
                >
                    <p className="px-2 py-1 text-[0.6875rem] font-normal text-[color:var(--muted)]">
                        Task Priority
                    </p>
                    {PRIORITY_OPTIONS.map((opt) => {
                        const isSelected = normalized?.value === opt.value;
                        return (
                            <button
                                key={opt.value}
                                type="button"
                                onClick={() => {
                                    setOpen(false);
                                    if (opt.value !== normalized?.value) {
                                        onSelectPriority(opt.value);
                                    }
                                }}
                                className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs font-normal text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] cursor-pointer"
                            >
                                <span className="inline-flex items-center gap-2">
                                    <Flag className={`w-3.5 h-3.5 ${opt.flagClass}`} />
                                    <span>{opt.label}</span>
                                </span>
                                {isSelected && <Check className="w-3.5 h-3.5 text-[color:var(--primary)]" />}
                            </button>
                        );
                    })}
                </PopoverPrimitive.Content>
            </PopoverPrimitive.Portal>
        </PopoverPrimitive.Root>
    );
};

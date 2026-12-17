import React, { useEffect, useMemo, useState } from 'react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { CalendarPlus, ChevronDown, ChevronUp, Loader2, X } from 'lucide-react';

interface InlineDatePopoverProps {
    value: string | null | undefined;
    displayValue?: string | null;
    isOverdue?: boolean;
    disabled?: boolean;
    isSaving?: boolean;
    onSelectDate: (ymd: string | null) => void | Promise<void>;
    ariaLabel?: string;
}

const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function toYmd(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function parseYmd(ymd?: string | null): Date | null {
    if (!ymd) return null;
    const raw = ymd.slice(0, 10);
    const parts = raw.split('-').map((n) => parseInt(n, 10));
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    return new Date(parts[0], parts[1] - 1, parts[2]);
}

function formatCompactDate(ymd?: string | null, fallback?: string | null): string {
    const parsed = parseYmd(ymd);
    if (parsed) {
        return `${parsed.getMonth() + 1}/${parsed.getDate()}/${String(parsed.getFullYear()).slice(-2)}`;
    }
    return fallback || '';
}

export const InlineDatePopover: React.FC<InlineDatePopoverProps> = ({
    value,
    displayValue,
    isOverdue = false,
    disabled = false,
    isSaving = false,
    onSelectDate,
    ariaLabel = 'Edit due date',
}) => {
    const [open, setOpen] = useState(false);

    const parsedSelected = useMemo(() => parseYmd(value), [value]);
    const todayYmd = useMemo(() => toYmd(new Date()), []);

    const [viewYear, setViewYear] = useState(() => (parsedSelected ?? new Date()).getFullYear());
    const [viewMonth, setViewMonth] = useState(() => (parsedSelected ?? new Date()).getMonth());

    useEffect(() => {
        if (open) {
            const base = parsedSelected ?? new Date();
            setViewYear(base.getFullYear());
            setViewMonth(base.getMonth());
        }
    }, [open, parsedSelected]);

    const days = useMemo(() => {
        const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
        const startOffset = firstDayOfMonth.getDay();
        const gridStart = new Date(viewYear, viewMonth, 1 - startOffset);

        const cells: Array<{ ymd: string; day: number; inMonth: boolean }> = [];
        for (let i = 0; i < 42; i++) {
            const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
            cells.push({
                ymd: toYmd(d),
                day: d.getDate(),
                inMonth: d.getMonth() === viewMonth,
            });
        }
        return cells;
    }, [viewYear, viewMonth]);

    const shiftMonth = (delta: number) => {
        const next = new Date(viewYear, viewMonth + delta, 1);
        setViewYear(next.getFullYear());
        setViewMonth(next.getMonth());
    };

    const selectedYmd = value ? value.slice(0, 10) : null;
    const formatted = formatCompactDate(value, displayValue);

    return (
        <PopoverPrimitive.Root open={open} onOpenChange={(next) => !disabled && setOpen(next)}>
            <PopoverPrimitive.Trigger asChild>
                <button
                    type="button"
                    disabled={disabled || isSaving}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={ariaLabel}
                    title={formatted ? `Due ${displayValue || formatted}` : 'Set due date'}
                    className={`inline-flex items-center gap-1.5 -ml-2 rounded-md px-2 py-1 text-xs font-normal transition-colors ${
                        disabled
                            ? 'cursor-default'
                            : 'cursor-pointer hover:bg-[color:var(--soft-surface)]'
                    } ${
                        formatted
                            ? isOverdue
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-[color:var(--text)]'
                            : 'text-[color:var(--muted)]'
                    }`}
                >
                    {isSaving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[color:var(--muted)]" />
                    ) : formatted ? (
                        <span className="tabular-nums">{formatted}</span>
                    ) : (
                        <CalendarPlus className="w-4 h-4 opacity-70 hover:opacity-100" />
                    )}
                </button>
            </PopoverPrimitive.Trigger>

            <PopoverPrimitive.Portal>
                <PopoverPrimitive.Content
                    align="center"
                    sideOffset={6}
                    onClick={(e) => e.stopPropagation()}
                    className="z-50 w-[264px] rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-3 shadow-xl animate-modal-in select-none"
                >
                    <div className="flex items-center justify-between mb-2.5">
                        <span className="text-[0.8125rem] font-semibold text-[color:var(--text)]">
                            {MONTH_NAMES[viewMonth]} {viewYear}
                        </span>
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => {
                                    const now = new Date();
                                    setViewYear(now.getFullYear());
                                    setViewMonth(now.getMonth());
                                }}
                                className="px-2 py-0.5 rounded text-xs font-normal text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] cursor-pointer"
                            >
                                Today
                            </button>
                            <button
                                type="button"
                                onClick={() => shiftMonth(-1)}
                                aria-label="Previous month"
                                className="p-1 rounded text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] cursor-pointer"
                            >
                                <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                                type="button"
                                onClick={() => shiftMonth(1)}
                                aria-label="Next month"
                                className="p-1 rounded text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] cursor-pointer"
                            >
                                <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
                        {WEEKDAYS.map((wd) => (
                            <span key={wd} className="text-[0.6875rem] font-normal text-[color:var(--muted)] py-1">
                                {wd}
                            </span>
                        ))}
                    </div>

                    <div className="grid grid-cols-7 gap-0.5 text-center">
                        {days.map((cell) => {
                            const isSelected = selectedYmd === cell.ymd;
                            const isToday = todayYmd === cell.ymd;
                            return (
                                <button
                                    key={cell.ymd}
                                    type="button"
                                    onClick={() => {
                                        setOpen(false);
                                        onSelectDate(cell.ymd);
                                    }}
                                    className={`w-8 h-8 mx-auto rounded-full text-xs font-normal flex items-center justify-center transition-colors cursor-pointer ${
                                        isSelected
                                            ? 'bg-rose-500 text-white font-semibold shadow-xs'
                                            : isToday
                                            ? 'border border-[color:var(--primary)] text-[color:var(--primary)] font-medium hover:bg-[color:var(--soft-surface)]'
                                            : cell.inMonth
                                            ? 'text-[color:var(--text)] hover:bg-[color:var(--soft-surface)]'
                                            : 'text-[color:var(--muted)]/55 hover:bg-[color:var(--soft-surface)]'
                                    }`}
                                >
                                    {cell.day}
                                </button>
                            );
                        })}
                    </div>

                    {selectedYmd && (
                        <div className="mt-2 pt-2 border-t border-[color:var(--border)] flex justify-end">
                            <button
                                type="button"
                                onClick={() => {
                                    setOpen(false);
                                    onSelectDate(null);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[0.6875rem] font-normal text-[color:var(--muted)] hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                            >
                                <X className="w-3 h-3" />
                                <span>Clear due date</span>
                            </button>
                        </div>
                    )}
                </PopoverPrimitive.Content>
            </PopoverPrimitive.Portal>
        </PopoverPrimitive.Root>
    );
};

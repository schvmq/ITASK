import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { SlidersHorizontal, Check, X, Search } from 'lucide-react';
import { toggleMultiFilter } from '@/lib/filters';

export interface FilterOption {
    value: string;
    label: string;
    count?: number;
    dotClassName?: string;
}

export interface FilterGroup {
    key: string;
    label: string;
    value?: string;
    onChange?: (value: string) => void;
    values?: string[];
    onMultiChange?: (values: string[]) => void;
    multiple?: boolean;
    options: FilterOption[];
    searchable?: boolean;
}

export interface FilterPopoverProps {
    groups: FilterGroup[];
    onReset?: () => void;
    align?: 'left' | 'right';
    label?: string;
    className?: string;
}

/**
 * Compact ClickUp-inspired Filter pill trigger + structured portal dropdown popover.
 * Uses a body portal so parent overflow-hidden containers never clip the menu.
 */
export const FilterPopover: React.FC<FilterPopoverProps> = ({
    groups,
    onReset,
    align = 'left',
    label = 'Filter',
    className = '',
}) => {
    const [open, setOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);

    const getGroupSelectedValues = (g: FilterGroup): string[] => {
        if (g.values !== undefined) {
            return g.values.filter((v) => v !== 'all');
        }
        return g.value && g.value !== 'all' ? [g.value] : [];
    };

    const activeCount = groups.reduce((sum, g) => sum + getGroupSelectedValues(g).length, 0);
    const singleActiveOption =
        activeCount === 1
            ? (() => {
                  for (const g of groups) {
                      const vals = getGroupSelectedValues(g);
                      if (vals.length === 1) {
                          return g.options.find((o) => o.value === vals[0]) ?? null;
                      }
                  }
                  return null;
              })()
            : null;

    const updatePosition = useCallback(() => {
        const btn = triggerRef.current;
        if (!btn) return;
        const rect = btn.getBoundingClientRect();
        const popoverWidth = 256; // w-64
        const viewportW = window.innerWidth;
        const viewportH = window.innerHeight;

        let left = align === 'right' ? rect.right - popoverWidth : rect.left;
        left = Math.max(8, Math.min(left, viewportW - popoverWidth - 8));

        const estHeight = Math.min(340, popoverRef.current?.offsetHeight || 280);
        const spaceBelow = viewportH - rect.bottom - 8;
        const top =
            spaceBelow >= estHeight || rect.top < estHeight
                ? rect.bottom + 6
                : Math.max(8, rect.top - estHeight - 6);

        setCoords({ top, left });
    }, [align]);

    useEffect(() => {
        if (!open) return;
        updatePosition();

        const handleClickOutside = (e: MouseEvent) => {
            const target = e.target as Node;
            if (
                triggerRef.current?.contains(target) ||
                popoverRef.current?.contains(target)
            ) {
                return;
            }
            setOpen(false);
        };
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false);
        };

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleEscape);
        window.addEventListener('resize', updatePosition);
        window.addEventListener('scroll', updatePosition, true);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleEscape);
            window.removeEventListener('resize', updatePosition);
            window.removeEventListener('scroll', updatePosition, true);
        };
    }, [open, updatePosition]);

    const handleResetAll = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (onReset) {
            onReset();
        } else {
            groups.forEach((g) => {
                if (g.onMultiChange) {
                    g.onMultiChange([]);
                } else if (g.onChange) {
                    g.onChange('all');
                }
            });
        }
        setSearchQuery('');
    };

    const q = searchQuery.trim().toLowerCase();
    const showSearch = groups.some((g) => g.searchable || g.options.length > 7);

    const popoverMenu =
        open && coords
            ? createPortal(
                  <div
                      ref={popoverRef}
                      style={{ top: coords.top, left: coords.left }}
                      className="fixed z-50 w-64 rounded-[14px] border border-[color:var(--border)] bg-[color:var(--popover)] shadow-[var(--shadow-popover)] p-2.5 space-y-2 animate-fade-in"
                  >
                      <div className="flex items-center justify-between px-1.5 pt-0.5">
                          <span className="text-[0.6875rem] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Filters
                          </span>
                          {activeCount > 0 && (
                              <button
                                  type="button"
                                  onClick={handleResetAll}
                                  className="text-[0.6875rem] font-semibold text-[color:var(--accent-text)] hover:underline cursor-pointer"
                              >
                                  Clear all
                              </button>
                          )}
                      </div>

                      {showSearch && (
                          <div className="relative">
                              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                  type="text"
                                  value={searchQuery}
                                  onChange={(e) => setSearchQuery(e.target.value)}
                                  placeholder="Search..."
                                  autoFocus
                                  className="itask-borderless-input w-full pl-8 pr-2.5 py-1.5 text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] rounded-[10px] text-[color:var(--text)] placeholder:text-[color:var(--muted)] focus:border-[color:var(--primary)]"
                              />
                          </div>
                      )}

                      <div className="max-h-72 overflow-y-auto space-y-2.5 pr-0.5">
                          {groups.map((group) => {
                              const visibleOptions = q
                                  ? group.options.filter(
                                        (o) =>
                                            o.value === 'all' ||
                                            o.label.toLowerCase().includes(q)
                                    )
                                  : group.options;

                              return (
                                  <div key={group.key} className="space-y-0.5">
                                      {groups.length > 1 && (
                                          <p className="px-2 py-0.5 text-[0.6875rem] font-semibold text-slate-500 dark:text-slate-400">
                                              {group.label}
                                          </p>
                                      )}
                                      {visibleOptions.map((opt) => {
                                          const selectedValues = getGroupSelectedValues(group);
                                          const isMultiGroup = Boolean(group.onMultiChange) && group.multiple !== false;
                                          const isSelected =
                                              opt.value === 'all'
                                                  ? selectedValues.length === 0
                                                  : selectedValues.includes(opt.value);
                                          return (
                                              <button
                                                  key={`${group.key}-${opt.value}`}
                                                  type="button"
                                                  onClick={() => {
                                                      if (group.onMultiChange) {
                                                          group.onMultiChange(toggleMultiFilter(selectedValues, opt.value));
                                                      } else if (group.onChange) {
                                                          const nextVal =
                                                              opt.value === 'all'
                                                                  ? 'all'
                                                                  : group.value === opt.value
                                                                  ? 'all'
                                                                  : opt.value;
                                                          group.onChange(nextVal);
                                                      }
                                                      if (!isMultiGroup && groups.length === 1) {
                                                          setOpen(false);
                                                      }
                                                  }}
                                                  className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                                                      isSelected
                                                          ? 'bg-[color:var(--soft-surface)] font-semibold text-[color:var(--text)]'
                                                          : 'text-[color:var(--text)] hover:bg-[color:var(--soft-surface)]/70'
                                                  }`}
                                              >
                                                  <span className="flex items-center gap-2 min-w-0">
                                                      {opt.dotClassName && (
                                                          <span className={`w-2 h-2 rounded-full shrink-0 ${opt.dotClassName}`} />
                                                      )}
                                                      <span className="truncate">{opt.label}</span>
                                                  </span>
                                                  <span className="flex items-center gap-1.5 shrink-0">
                                                      {opt.count !== undefined && (
                                                          <span className="text-[0.6875rem] text-slate-500 dark:text-slate-400 tabular-nums">
                                                              {opt.count}
                                                          </span>
                                                      )}
                                                      {isSelected && (
                                                          <Check className="w-3.5 h-3.5 text-[color:var(--primary)] shrink-0" />
                                                      )}
                                                  </span>
                                              </button>
                                          );
                                      })}
                                  </div>
                              );
                          })}
                      </div>
                  </div>,
                  document.body
              )
            : null;

    return (
        <div className={`relative inline-flex items-center ${className}`}>
            <button
                ref={triggerRef}
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                aria-expanded={open}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                    activeCount > 0 || open
                        ? 'bg-[color:var(--status-primary-bg)] text-[color:var(--accent-text)] border-[color:var(--status-primary-border)]'
                        : 'bg-[color:var(--surface)] border-[color:var(--border)] shadow-[var(--shadow-2xs)] text-[color:var(--muted)] hover:border-[color:var(--border-strong)] hover:text-[color:var(--text)]'
                }`}
            >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>
                    {singleActiveOption
                        ? singleActiveOption.label
                        : activeCount > 0
                        ? `${label} (${activeCount})`
                        : label}
                </span>
                {activeCount > 0 && (
                    <span
                        role="button"
                        tabIndex={0}
                        aria-label="Clear filter"
                        onClick={handleResetAll}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleResetAll(e as unknown as React.MouseEvent);
                            }
                        }}
                        className="ml-0.5 rounded-full p-0.5 hover:bg-[color:var(--primary)]/20 transition-colors"
                    >
                        <X className="w-3 h-3" />
                    </span>
                )}
            </button>
            {popoverMenu}
        </div>
    );
};

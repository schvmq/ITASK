import React, { useId } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface PaginationProps {
    currentPage: number;
    totalItems: number;
    totalPages?: number;
    pageSize: number;
    onPageChange: (newPage: number) => void;
    onPageSizeChange?: (newSize: number) => void;
    pageSizeOptions?: number[];
    className?: string;
    itemLabel?: string;
    compact?: boolean;
}

export const Pagination: React.FC<PaginationProps> = ({
    currentPage,
    totalItems,
    totalPages: propTotalPages,
    pageSize,
    onPageChange,
    onPageSizeChange,
    pageSizeOptions = [5, 10, 25],
    className = '',
    itemLabel = 'items',
    compact = false,
}) => {
    const selectId = useId();
    const totalPages = Math.max(1, propTotalPages ?? Math.ceil(totalItems / pageSize));
    // Clamped active page bounded by actual total pages with data
    const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

    const hasItemsOnPage = safeCurrentPage <= totalPages && totalItems > 0;
    const startIndex = !hasItemsOnPage ? 0 : (safeCurrentPage - 1) * pageSize + 1;
    const endIndex = !hasItemsOnPage ? 0 : Math.min(safeCurrentPage * pageSize, totalItems);

    const getPageNumbers = (): (number | string)[] => {
        if (totalPages <= 5) {
            return Array.from({ length: totalPages }, (_, i) => i + 1);
        }

        if (safeCurrentPage <= 3) {
            return [1, 2, 3, 4, '...', totalPages];
        } else if (safeCurrentPage >= totalPages - 2) {
            return [1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
        } else {
            return [1, '...', safeCurrentPage - 1, safeCurrentPage, safeCurrentPage + 1, '...', totalPages];
        }
    };

    if (compact) {
        return (
            <div
                className={`flex flex-wrap items-center justify-between gap-2 text-xs text-[color:var(--muted)] w-full ${className}`}
            >
                <div className="flex items-center gap-2 text-[0.6875rem] tabular-nums">
                    <span>
                        {totalItems === 0 || !hasItemsOnPage ? (
                            <>0 of {totalItems}</>
                        ) : (
                            <>
                                <span className="font-semibold text-[color:var(--text)]">{startIndex}–{endIndex}</span> of{' '}
                                <span className="font-semibold text-[color:var(--text)]">{totalItems}</span>
                            </>
                        )}
                    </span>

                    {onPageSizeChange && (
                        <div className="flex items-center gap-1 pl-2 border-l border-[color:var(--border)]">
                            <label htmlFor={selectId} className="text-[0.6875rem] text-[color:var(--muted)]">
                                Show
                            </label>
                            <select
                                id={selectId}
                                value={pageSize}
                                onChange={(e) => onPageSizeChange(Number(e.target.value))}
                                className="h-6 bg-transparent text-[color:var(--text)] border border-[color:var(--border)] rounded px-1.5 text-[0.6875rem] font-medium tabular-nums cursor-pointer focus:outline-none focus:border-[color:var(--primary)]"
                            >
                                {pageSizeOptions.map((opt) => (
                                    <option key={opt} value={opt} className="bg-[color:var(--card)] text-[color:var(--text)]">
                                        {opt}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}
                </div>

                <div className="inline-flex items-center gap-0.5">
                    <button
                        type="button"
                        onClick={() => onPageChange(Math.max(1, safeCurrentPage - 1))}
                        disabled={safeCurrentPage <= 1}
                        className="w-6 h-6 inline-flex items-center justify-center rounded text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        aria-label="Previous page"
                    >
                        <ChevronLeft className="w-3.5 h-3.5" />
                    </button>

                    {getPageNumbers().map((p, idx) => {
                        if (typeof p === 'string') {
                            return (
                                <span key={`ellipsis-${idx}`} className="px-1 text-[0.6875rem] text-[color:var(--muted)] select-none">
                                    …
                                </span>
                            );
                        }
                        const isPageValid = p <= totalPages && totalItems > 0;
                        const isActive = p === safeCurrentPage;
                        return (
                            <button
                                key={`page-${p}`}
                                type="button"
                                onClick={isPageValid ? () => onPageChange(p) : undefined}
                                disabled={!isPageValid}
                                className={`min-w-[24px] h-6 px-1.5 rounded text-[0.6875rem] font-semibold tabular-nums transition-colors ${
                                    isActive
                                        ? 'bg-[color:var(--primary)] text-white'
                                        : isPageValid
                                        ? 'text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] cursor-pointer'
                                        : 'text-[color:var(--muted)] opacity-40 cursor-not-allowed'
                                }`}
                                aria-current={isActive ? 'page' : undefined}
                                aria-label={`Page ${p}`}
                            >
                                {p}
                            </button>
                        );
                    })}

                    <button
                        type="button"
                        onClick={() => onPageChange(safeCurrentPage + 1)}
                        disabled={safeCurrentPage >= totalPages}
                        className="w-6 h-6 inline-flex items-center justify-center rounded text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        aria-label="Next page"
                    >
                        <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div
            className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 text-[0.8125rem] text-[color:var(--muted)] w-full ${className}`}
        >
            {/* Range summary & page size selector */}
            <div className="flex items-center justify-center sm:justify-start gap-3 flex-wrap text-xs font-mono">
                <span className="tabular-nums">
                    {totalItems === 0 || !hasItemsOnPage ? (
                        <>Showing 0 of {totalItems} {itemLabel}</>
                    ) : (
                        <>
                            Showing <span className="font-semibold text-[color:var(--text)]">{startIndex}–{endIndex}</span> of{' '}
                            <span className="font-semibold text-[color:var(--text)]">{totalItems}</span> {itemLabel}
                        </>
                    )}
                </span>

                {onPageSizeChange && (
                    <div className="flex items-center gap-2 pl-2 border-l border-[color:var(--border)] font-sans">
                        <label htmlFor={selectId} className="text-xs text-[color:var(--muted)] shrink-0">
                            Per page:
                        </label>
                        <select
                            id={selectId}
                            value={pageSize}
                            onChange={(e) => {
                                const newSize = Number(e.target.value);
                                onPageSizeChange(newSize);
                            }}
                            className="min-h-[40px] bg-[color:var(--surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] px-3 py-1.5 text-[0.8125rem] tabular-nums focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2 cursor-pointer"
                        >
                            {pageSizeOptions.map((opt) => (
                                <option key={opt} value={opt}>
                                    {opt}
                                </option>
                            ))}
                        </select>
                    </div>
                )}
            </div>

            {/* Pager Buttons (>= 44px hit targets) */}
            <div className="inline-flex items-center justify-center p-1 rounded-[10px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] gap-1">
                <button
                    type="button"
                    onClick={() => onPageChange(Math.max(1, safeCurrentPage - 1))}
                    disabled={safeCurrentPage <= 1}
                    className="min-h-[44px] px-3 inline-flex items-center gap-1 rounded-[8px] text-[0.8125rem] font-medium text-[color:var(--text)] hover:bg-[color:var(--card)] disabled:opacity-35 disabled:cursor-not-allowed focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2 transition-colors cursor-pointer"
                    aria-label="Previous page"
                >
                    <ChevronLeft className="w-4 h-4" />
                    <span className="hidden sm:inline">Prev</span>
                </button>

                <div className="flex items-center justify-center gap-1">
                    {getPageNumbers().map((p, idx) => {
                        if (typeof p === 'string') {
                            return (
                                <span key={`ellipsis-${idx}`} className="px-2 text-[color:var(--muted)] select-none">
                                    …
                                </span>
                            );
                        }

                        const isPageValid = p <= totalPages && totalItems > 0;
                        const isActive = p === safeCurrentPage;
                        return (
                            <button
                                key={`page-${p}`}
                                type="button"
                                onClick={isPageValid ? () => onPageChange(p) : undefined}
                                disabled={!isPageValid}
                                className={`min-w-[44px] min-h-[44px] px-2.5 rounded-[8px] text-[0.8125rem] font-mono font-semibold tabular-nums transition-colors focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2 ${
                                    isActive
                                        ? 'bg-[color:var(--primary)] text-white font-bold'
                                        : isPageValid
                                        ? 'text-[color:var(--text)] hover:bg-[color:var(--card)] cursor-pointer'
                                        : 'text-[color:var(--muted)] opacity-40 cursor-not-allowed select-none'
                                }`}
                                aria-current={isActive ? 'page' : undefined}
                                aria-disabled={!isPageValid ? 'true' : undefined}
                                aria-label={`Page ${p}`}
                            >
                                {p}
                            </button>
                        );
                    })}
                </div>

                <button
                    type="button"
                    onClick={() => onPageChange(safeCurrentPage + 1)}
                    disabled={safeCurrentPage >= totalPages}
                    className="min-h-[44px] px-3 inline-flex items-center gap-1 rounded-[8px] text-[0.8125rem] font-medium text-[color:var(--text)] hover:bg-[color:var(--card)] disabled:opacity-35 disabled:cursor-not-allowed focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2 transition-colors cursor-pointer"
                    aria-label="Next page"
                >
                    <span className="hidden sm:inline">Next</span>
                    <ChevronRight className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
};

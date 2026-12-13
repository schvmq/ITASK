export const STATUS_PRIORITY_ORDER: Record<string, number> = {
    Completed: 0,
    'Under Review': 1,
    'In Progress': 2,
    Returned: 3,
    'Returned for Revision': 3,
    'To Do': 4,
};

export function getStatusSortRank(status?: string): number {
    if (!status) return 5;
    return STATUS_PRIORITY_ORDER[status] ?? 5;
}

export function sortByStatusPriority<T extends { status: string }>(items: T[]): T[] {
    return [...items].sort((a, b) => getStatusSortRank(a.status) - getStatusSortRank(b.status));
}

export function toggleMultiFilter(current: string[], value: string): string[] {
    if (value === 'all') return [];
    return current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value];
}

export function matchesMultiProgress(progress: number | undefined, selected: string[]): boolean {
    if (selected.length === 0) return true;
    const pct = Math.round(progress ?? 0);
    return selected.some((filter) => {
        if (filter === '0') return pct <= 0;
        if (filter === '25') return pct >= 25;
        if (filter === '50') return pct >= 50;
        if (filter === '75') return pct >= 75;
        if (filter === '100') return pct >= 100;
        return true;
    });
}

export type ProgressSortOrder = 'all' | 'asc' | 'desc';

export const PROGRESS_SORT_OPTIONS = [
    { value: 'asc', label: 'Low to High' },
    { value: 'desc', label: 'High to Low' },
];

export function resolveEffectiveProgressSort(
    sortOrder: ProgressSortOrder,
    selectedProgresses: string[]
): 'asc' | 'desc' | null {
    if (sortOrder === 'asc' || sortOrder === 'desc') return sortOrder;
    return selectedProgresses.length > 0 ? 'asc' : null;
}

export function sortByProgressOrder<T>(
    items: T[],
    getProgress: (item: T) => number | undefined,
    order: 'asc' | 'desc',
    getFallbackLabel?: (item: T) => string
): T[] {
    return [...items].sort((a, b) => {
        const pa = Math.round(getProgress(a) ?? 0);
        const pb = Math.round(getProgress(b) ?? 0);
        if (pa !== pb) {
            return order === 'asc' ? pa - pb : pb - pa;
        }
        return getFallbackLabel ? getFallbackLabel(a).localeCompare(getFallbackLabel(b)) : 0;
    });
}

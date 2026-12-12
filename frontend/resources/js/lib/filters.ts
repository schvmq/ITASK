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

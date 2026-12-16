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

export const TASK_ACTIVE_FIRST_ORDER: Record<string, number> = {
    'In Progress': 0,
    'Under Review': 1,
    Returned: 2,
    'Returned for Revision': 2,
    'To Do': 3,
    Completed: 99,
};

export function getTaskActiveFirstRank(status?: string): number {
    if (!status) return 50;
    return TASK_ACTIVE_FIRST_ORDER[status] ?? 50;
}

export function sortTasksActiveFirst<T extends { status: string }>(items: T[]): T[] {
    return [...items].sort((a, b) => getTaskActiveFirstRank(a.status) - getTaskActiveFirstRank(b.status));
}

export function toggleMultiFilter(current: string[], value: string): string[] {
    if (value === 'all') return [];
    return current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value];
}

export interface ProgressFilterBucket {
    value: string;
    label: string;
    matches: (pct: number) => boolean;
}

export const PROGRESS_FILTER_BUCKETS: ProgressFilterBucket[] = [
    { value: '0', label: '0% (Not Started)', matches: (pct) => pct <= 0 },
    { value: '1-24', label: '1% – 24%', matches: (pct) => pct >= 1 && pct <= 24 },
    { value: '25', label: '25% – 49%', matches: (pct) => pct >= 25 && pct <= 49 },
    { value: '50', label: '50% – 74%', matches: (pct) => pct >= 50 && pct <= 74 },
    { value: '75', label: '75% – 99%', matches: (pct) => pct >= 75 && pct <= 99 },
    { value: '100', label: '100% (Completed)', matches: (pct) => pct >= 100 },
];

export function matchesMultiProgress(progress: number | undefined, selected: string[]): boolean {
    if (selected.length === 0) return true;
    const pct = Math.round(progress ?? 0);
    return selected.some((filter) => {
        const bucket = PROGRESS_FILTER_BUCKETS.find((b) => b.value === filter);
        return bucket ? bucket.matches(pct) : true;
    });
}

export function buildProgressFilterOptions<T>(
    items?: T[],
    getProgress?: (item: T) => number | undefined
): Array<{ value: string; label: string; count?: number }> {
    if (!items || !getProgress) {
        return [
            { value: 'all', label: 'All Progress' },
            ...PROGRESS_FILTER_BUCKETS.map((b) => ({ value: b.value, label: b.label })),
        ];
    }

    return [
        { value: 'all', label: 'All Progress', count: items.length },
        ...PROGRESS_FILTER_BUCKETS.map((b) => ({
            value: b.value,
            label: b.label,
            count: items.filter((item) => b.matches(Math.round(getProgress(item) ?? 0))).length,
        })),
    ];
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

export const CLICKUP_STATUS_BADGE_STYLES: Record<string, string> = {
    'In Progress': 'bg-blue-600 text-white',
    'Under Review': 'bg-amber-500 text-white',
    Returned: 'bg-rose-600 text-white',
    'Returned for Revision': 'bg-rose-600 text-white',
    'To Do': 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200',
    Completed: 'bg-emerald-600 text-white',
};

export function groupItemsByActiveStatus<T extends { status: string }>(
    items: T[]
): Array<{ status: string; items: T[] }> {
    const groups: Array<{ status: string; items: T[] }> = [];
    const map = new Map<string, { status: string; items: T[] }>();

    items.forEach((item) => {
        const key = item.status || 'To Do';
        let group = map.get(key);
        if (!group) {
            group = { status: key, items: [] };
            map.set(key, group);
            groups.push(group);
        }
        group.items.push(item);
    });

    return groups.sort((a, b) => getTaskActiveFirstRank(a.status) - getTaskActiveFirstRank(b.status));
}

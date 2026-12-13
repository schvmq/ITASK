export interface ProgressBarStyles {
    barFill: string;
    badgeBg: string;
    badgeText: string;
    badgeBorder: string;
    label: string;
}

export function getProgressBarStyles(
    progress: number,
    isCompleted: boolean = false,
    status?: string
): ProgressBarStyles {
    const val = Math.max(0, Math.min(100, Math.round(Number(progress) || 0)));
    const normStatus = (status || '').toLowerCase();

    if (isCompleted || normStatus === 'completed' || val >= 100) {
        return {
            barFill: 'bg-[color:var(--primary)]',
            badgeBg: 'bg-[color:var(--status-success-bg)]',
            badgeText: 'text-[color:var(--status-success-text)]',
            badgeBorder: 'border-[color:var(--status-success-border)]',
            label: 'Complete',
        };
    }

    if (normStatus === 'returned') {
        return {
            barFill: 'bg-[color:var(--primary)]',
            badgeBg: 'bg-[color:var(--status-danger-bg)]',
            badgeText: 'text-[color:var(--status-danger-text)]',
            badgeBorder: 'border-[color:var(--status-danger-border)]',
            label: 'Returned',
        };
    }

    if (normStatus === 'under review' || val >= 75) {
        return {
            barFill: 'bg-[color:var(--primary)]',
            badgeBg: 'bg-[color:var(--status-info-bg)]',
            badgeText: 'text-[color:var(--status-info-text)]',
            badgeBorder: 'border-[color:var(--status-info-border)]',
            label: `${val}%`,
        };
    }

    if (val >= 35 || normStatus === 'in progress') {
        return {
            barFill: 'bg-[color:var(--primary)]',
            badgeBg: 'bg-[color:var(--status-neutral-bg)]',
            badgeText: 'text-[color:var(--status-neutral-text)]',
            badgeBorder: 'border-[color:var(--status-neutral-border)]',
            label: `${val}%`,
        };
    }

    return {
        barFill: 'bg-[color:var(--primary)]',
        badgeBg: 'bg-[color:var(--soft-surface)]',
        badgeText: 'text-[color:var(--text-secondary)]',
        badgeBorder: 'border-[color:var(--border)]',
        label: `${val}%`,
    };
}

/**
 * Backward-compatible helper name returning clean flat token classes.
 */
export function getProgressBarGradient(
    progress: number,
    isCompleted: boolean = false,
    status?: string
) {
    const styles = getProgressBarStyles(progress, isCompleted, status);
    return {
        ...styles,
        barGradient: styles.barFill,
        shadow: '',
    };
}

/**
 * Safely calculates progress percentage bounded between 0 and 100.
 */
export function calculateProgressPercentage(
    completed: number,
    total: number
): number {
    if (!total || total <= 0) return 0;
    const safeCompleted = Math.max(0, Math.min(total, Number(completed) || 0));
    const percentage = Math.round((safeCompleted / total) * 100);
    return Math.max(0, Math.min(100, percentage));
}

/**
 * Derive live task completion percentage:
 * - Completed status always resolves to 100%.
 * - When subtasks exist, scales smoothly from checklist completion ratio.
 * - Otherwise maps task workflow stage to institutional progress weights.
 */
export function calculateTaskCompletionPercentage({
    status,
    checklistCompleted = 0,
    checklistTotal = 0,
}: {
    status?: string | null;
    checklistCompleted?: number;
    checklistTotal?: number;
}): number {
    const norm = (status || '').toLowerCase();
    if (norm === 'completed') return 100;

    const total = Number(checklistTotal) || 0;
    const done = Math.max(0, Math.min(total, Number(checklistCompleted) || 0));
    if (total > 0) {
        return Math.round((done / total) * 100);
    }

    if (norm === 'under review') return 85;
    if (norm === 'in progress') return 55;
    if (norm === 'returned') return 35;
    return 10;
}

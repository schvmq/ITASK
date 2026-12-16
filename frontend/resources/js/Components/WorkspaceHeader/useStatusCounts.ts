import { useMemo } from 'react';
import type { StatusSegmentCounts } from './types';

export function computeStatusCounts(
    items: ReadonlyArray<{ status?: string | null }> | undefined | null,
    unitLabel: string
): StatusSegmentCounts {
    let completed = 0;
    let underReview = 0;
    let inProgress = 0;
    let returned = 0;
    let toDo = 0;

    (items ?? []).forEach((item) => {
        const st = item?.status ?? 'To Do';
        if (st === 'Completed') {
            completed += 1;
        } else if (st === 'Under Review') {
            underReview += 1;
        } else if (st === 'Returned' || st === 'Returned for Revision') {
            returned += 1;
            inProgress += 1;
        } else if (st === 'In Progress') {
            inProgress += 1;
        } else {
            toDo += 1;
        }
    });

    return {
        completed,
        underReview,
        inProgress,
        returned,
        toDo,
        total: (items ?? []).length,
        unitLabel,
    };
}

export function useStatusCounts(
    items: ReadonlyArray<{ status?: string | null }> | undefined | null,
    unitLabel: string
): StatusSegmentCounts {
    return useMemo(() => computeStatusCounts(items, unitLabel), [items, unitLabel]);
}

// Lightweight client-side popup cache (60s TTL) with explicit invalidation helpers.

export interface CachedEventPopupPayload {
    project: any;
    can: Record<string, boolean>;
    timelineCommittees: any[];
    fetchedAt: number;
}

const POPUP_TTL_MS = 60_000;
const eventPopupCache = new Map<string, CachedEventPopupPayload>();

export function getCachedEventPopup(projectId: string | number): CachedEventPopupPayload | null {
    const key = String(projectId);
    const entry = eventPopupCache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.fetchedAt > POPUP_TTL_MS) {
        eventPopupCache.delete(key);
        return null;
    }
    return entry;
}

export function setCachedEventPopup(
    projectId: string | number,
    payload: Omit<CachedEventPopupPayload, 'fetchedAt'>
): void {
    eventPopupCache.set(String(projectId), {
        ...payload,
        fetchedAt: Date.now(),
    });
}

export function clearEventPopupCache(projectId?: string | number): void {
    if (projectId !== undefined) {
        eventPopupCache.delete(String(projectId));
    } else {
        eventPopupCache.clear();
    }
}

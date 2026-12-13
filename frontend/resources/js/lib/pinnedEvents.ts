export interface PinnedEventEntry {
    id: string;
    title: string;
    role?: string;
    endDate?: string;
}

export const PINNED_EVENTS_UPDATED_EVENT = 'itask:pinned-events-updated';

function storageKey(userId?: number | string | null): string {
    return `itask_pinned_events_${userId ?? 'guest'}`;
}

export function getPinnedEvents(userId?: number | string | null): PinnedEventEntry[] {
    if (typeof window === 'undefined') return [];
    try {
        const raw = localStorage.getItem(storageKey(userId));
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed
            .filter((item) => item && item.id && item.title)
            .map((item) => ({
                id: String(item.id),
                title: String(item.title),
                role: item.role ? String(item.role) : undefined,
                endDate: item.endDate ? String(item.endDate) : undefined,
            }));
    } catch {
        return [];
    }
}

export function savePinnedEvents(
    entries: PinnedEventEntry[],
    userId?: number | string | null
): void {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(storageKey(userId), JSON.stringify(entries));
        window.dispatchEvent(new CustomEvent(PINNED_EVENTS_UPDATED_EVENT));
    } catch {
        // Ignore storage errors
    }
}

export function isEventPinned(
    eventId: string | number,
    userId?: number | string | null
): boolean {
    const idStr = String(eventId);
    return getPinnedEvents(userId).some((e) => e.id === idStr);
}

export function togglePinnedEvent(
    entry: PinnedEventEntry,
    userId?: number | string | null
): boolean {
    const idStr = String(entry.id);
    const current = getPinnedEvents(userId);
    const exists = current.some((e) => e.id === idStr);
    const next = exists
        ? current.filter((e) => e.id !== idStr)
        : [
              {
                  id: idStr,
                  title: entry.title,
                  role: entry.role,
                  endDate: entry.endDate,
              },
              ...current,
          ];
    savePinnedEvents(next, userId);
    return !exists;
}

import React, { useMemo, useState } from 'react';
import { Link, router } from '@inertiajs/react';
import { Modal } from '@/Components/Modal';
import { Button } from '@/Components/Button';
import { InputError } from '@/Components/InputError';
import { Check, Search, X } from 'lucide-react';
import type { EventParticipantItem, ProjectData } from '../types';

interface ManageMembersModalProps {
    isOpen: boolean;
    onClose: () => void;
    project: ProjectData;
    isLeader: boolean;
    allEventParticipants: EventParticipantItem[];
}

/**
 * Modal for monitoring event participants, designating Event Co-Chairs,
 * and bulk-adding verified personnel with inline per-person role selection.
 */
export default function ManageMembersModal({
    isOpen,
    onClose,
    project,
    isLeader,
    allEventParticipants,
}: ManageMembersModalProps) {
    const [selectedMemberRoles, setSelectedMemberRoles] = useState<
        Record<number, 'Member' | 'Committee Chair' | 'Event Co-Chair'>
    >({});
    const [memberSearchQuery, setMemberSearchQuery] = useState('');
    const [memberProcessing, setMemberProcessing] = useState(false);
    const [coChairProcessing, setCoChairProcessing] = useState(false);
    const [memberError, setMemberError] = useState<string | null>(null);

    const assignablePersonnel = useMemo(() => {
        const existingIds = new Set(allEventParticipants.map((p) => p.id));
        return (project.availablePersonnel || [])
            .filter((u) => !existingIds.has(u.id))
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [allEventParticipants, project.availablePersonnel]);

    const filteredAssignablePersonnel = useMemo(() => {
        const q = memberSearchQuery.trim().toLowerCase();
        if (!q) return assignablePersonnel;
        return assignablePersonnel.filter((u) => u.name.toLowerCase().includes(q));
    }, [assignablePersonnel, memberSearchQuery]);

    const selectedNewMemberIds = useMemo(
        () => Object.keys(selectedMemberRoles).map((id) => Number(id)),
        [selectedMemberRoles]
    );

    const selectedNewMemberUsers = useMemo(() => {
        const map = new Map(assignablePersonnel.map((u) => [u.id, u]));
        return selectedNewMemberIds
            .map((id) => map.get(id))
            .filter((u): u is NonNullable<typeof u> => Boolean(u));
    }, [assignablePersonnel, selectedNewMemberIds]);

    const toggleNewMemberSelection = (userId: number) => {
        setMemberError(null);
        setSelectedMemberRoles((prev) => {
            if (prev[userId] !== undefined) {
                const next = { ...prev };
                delete next[userId];
                return next;
            }
            return { ...prev, [userId]: 'Member' };
        });
    };

    const setNewMemberIndividualRole = (
        userId: number,
        role: 'Member' | 'Committee Chair' | 'Event Co-Chair'
    ) => {
        setMemberError(null);
        setSelectedMemberRoles((prev) => ({ ...prev, [userId]: role }));
    };

    const handleDesignateCoChairForUser = (userId: number) => {
        setCoChairProcessing(true);
        setMemberError(null);
        router.post(
            `/projects/${project.id}/co-chairs`,
            { user_id: userId },
            {
                preserveScroll: true,
                onError: (errs) => {
                    setMemberError((Object.values(errs)[0] as string) || 'Failed to designate Event Co-Chair.');
                },
                onFinish: () => setCoChairProcessing(false),
            }
        );
    };

    const handleRemoveCoChair = (userId: number) => {
        setCoChairProcessing(true);
        setMemberError(null);
        router.delete(`/projects/${project.id}/co-chairs/${userId}`, {
            preserveScroll: true,
            onError: (errs) => {
                setMemberError((Object.values(errs)[0] as string) || 'Failed to remove Event Co-Chair designation.');
            },
            onFinish: () => setCoChairProcessing(false),
        });
    };

    const handleAddMember = (e: React.FormEvent) => {
        e.preventDefault();
        if (selectedNewMemberIds.length === 0) return;
        setMemberProcessing(true);
        setMemberError(null);
        router.post(
            `/projects/${project.id}/personnel`,
            {
                entries: selectedNewMemberIds.map((userId) => ({
                    user_id: userId,
                    role: selectedMemberRoles[userId] ?? 'Member',
                })),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setSelectedMemberRoles({});
                    setMemberSearchQuery('');
                },
                onError: (errs) => {
                    setMemberError((Object.values(errs)[0] as string) || 'Failed to add participants to event.');
                },
                onFinish: () => setMemberProcessing(false),
            }
        );
    };

    const handleRemoveMember = (userId: number) => {
        if (!confirm('Are you sure you want to remove this participant from the event?')) return;
        setMemberProcessing(true);
        router.delete(`/projects/${project.id}/personnel/${userId}`, {
            preserveScroll: true,
            onFinish: () => setMemberProcessing(false),
        });
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => !memberProcessing && !coChairProcessing && onClose()}
            title="Event Members & Co-Chairs"
            maxWidth="lg"
        >
            <div className="space-y-5">
                <p className="text-[0.8125rem] text-[color:var(--muted)] leading-relaxed">
                    Monitor and manage event participants, designate Event Co-Chairs, and add new members in one place.
                </p>

                <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-[color:var(--muted)]">
                            Current Participants ({allEventParticipants.length})
                        </h4>
                        {(project.eventCoChairs || []).length > 0 && (
                            <span className="text-[0.6875rem] font-semibold text-amber-700 dark:text-amber-400">
                                {(project.eventCoChairs || []).length} Event Co-Chair
                                {(project.eventCoChairs || []).length === 1 ? '' : 's'}
                            </span>
                        )}
                    </div>

                    {allEventParticipants.length === 0 ? (
                        <div className="p-3.5 rounded-lg border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)] text-center text-xs text-[color:var(--muted)]">
                            No members assigned to this event yet.
                        </div>
                    ) : (
                        <div className="max-h-56 overflow-y-auto divide-y divide-[color:var(--border)] border border-[color:var(--border)] rounded-lg">
                            {allEventParticipants.map((p) => (
                                <div
                                    key={p.id}
                                    className="px-3 py-2.5 flex items-center justify-between gap-2 bg-[color:var(--card)] hover:bg-[color:var(--soft-surface)] transition-colors text-xs"
                                >
                                    <div className="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap">
                                        <Link
                                            href={`/users/${p.id}`}
                                            className="font-semibold text-[color:var(--text)] hover:text-[color:var(--primary)] hover:underline truncate"
                                        >
                                            {p.name}
                                        </Link>
                                        <span className={`text-[0.625rem] px-2 py-0.5 rounded-full font-semibold border ${p.badgeColor}`}>
                                            {p.roleLabel}
                                        </span>
                                        {p.secondaryRoleLabel && (
                                            <span className={`text-[0.625rem] px-2 py-0.5 rounded-full font-semibold border ${p.secondaryBadgeColor || ''}`}>
                                                {p.secondaryRoleLabel}
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                        {project.can?.designateCoChair && !p.isLeader && (
                                            p.isCoChair ? (
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    disabled={memberProcessing || coChairProcessing}
                                                    onClick={() => handleRemoveCoChair(p.id)}
                                                    title="Revoke Event Co-Chair designation without removing from event"
                                                    className="text-amber-700 dark:text-amber-400 border-amber-300/70 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-xs"
                                                >
                                                    Unset Co-Chair
                                                </Button>
                                            ) : (
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    disabled={memberProcessing || coChairProcessing}
                                                    onClick={() => handleDesignateCoChairForUser(p.id)}
                                                    title="Designate as Event-level Co-Chair"
                                                    className="text-amber-700 dark:text-amber-400 border-amber-300/70 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-xs"
                                                >
                                                    + Co-Chair
                                                </Button>
                                            )
                                        )}

                                        {p.canRemove && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                disabled={memberProcessing || coChairProcessing}
                                                onClick={() => handleRemoveMember(p.id)}
                                                className="text-rose-600 border-rose-200 hover:bg-rose-50 text-xs"
                                            >
                                                Remove
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {isLeader && (
                    <div className="pt-4 border-t border-[color:var(--border)] space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <h4 className="text-xs font-bold uppercase tracking-wider text-[color:var(--muted)]">
                                    Add Participants to Event
                                </h4>
                                {selectedNewMemberIds.length > 0 && (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-[color:var(--primary)]/10 text-[color:var(--primary)] border border-[color:var(--primary)]/20">
                                        {selectedNewMemberIds.length} selected
                                    </span>
                                )}
                            </div>
                        </div>

                        {assignablePersonnel.length === 0 ? (
                            <p className="text-xs text-[color:var(--muted)] italic">
                                All available institutional personnel have already been added to this event.
                            </p>
                        ) : (
                            <form onSubmit={handleAddMember} className="space-y-3">
                                <div className="border border-[color:var(--border)] rounded-lg overflow-hidden bg-[color:var(--card)]">
                                    <div className="flex items-center gap-2 px-3 py-2 border-b border-[color:var(--border)] bg-[color:var(--soft-surface)]/60">
                                        <Search className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                        <input
                                            type="text"
                                            value={memberSearchQuery}
                                            onChange={(e) => setMemberSearchQuery(e.target.value)}
                                            placeholder="Search personnel by name..."
                                            aria-label="Search personnel by name"
                                            className="itask-borderless-input flex-1 min-w-0 bg-transparent text-xs text-[color:var(--text)] placeholder:text-[color:var(--muted)]"
                                        />
                                        {memberSearchQuery && (
                                            <button
                                                type="button"
                                                onClick={() => setMemberSearchQuery('')}
                                                aria-label="Clear search"
                                                className="p-0.5 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                        {filteredAssignablePersonnel.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const visibleIds = filteredAssignablePersonnel.map((u) => u.id);
                                                    const allVisibleSelected = visibleIds.every(
                                                        (id) => selectedMemberRoles[id] !== undefined
                                                    );
                                                    setSelectedMemberRoles((prev) => {
                                                        const next = { ...prev };
                                                        if (allVisibleSelected) {
                                                            visibleIds.forEach((id) => delete next[id]);
                                                        } else {
                                                            visibleIds.forEach((id) => {
                                                                if (next[id] === undefined) {
                                                                    next[id] = 'Member';
                                                                }
                                                            });
                                                        }
                                                        return next;
                                                    });
                                                }}
                                                className="text-[0.6875rem] font-semibold text-[color:var(--primary)] hover:underline shrink-0 cursor-pointer pl-2 border-l border-[color:var(--border)]"
                                            >
                                                {filteredAssignablePersonnel.every(
                                                    (u) => selectedMemberRoles[u.id] !== undefined
                                                )
                                                    ? 'Unselect all'
                                                    : 'Select all'}
                                            </button>
                                        )}
                                    </div>

                                    {selectedNewMemberUsers.length > 0 && (
                                        <div className="px-3 py-2 border-b border-[color:var(--border)] bg-[color:var(--soft-surface)]/30 flex flex-wrap items-center gap-1.5">
                                            {selectedNewMemberUsers.map((u) => (
                                                <span
                                                    key={u.id}
                                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.6875rem] font-medium bg-[color:var(--primary)]/10 text-[color:var(--primary)] border border-[color:var(--primary)]/20"
                                                >
                                                    <span>
                                                        {u.name} · {selectedMemberRoles[u.id] ?? 'Member'}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleNewMemberSelection(u.id)}
                                                        aria-label={`Remove ${u.name}`}
                                                        className="hover:opacity-75 cursor-pointer"
                                                    >
                                                        <X className="w-3 h-3" />
                                                    </button>
                                                </span>
                                            ))}
                                            <button
                                                type="button"
                                                onClick={() => setSelectedMemberRoles({})}
                                                className="text-[0.6875rem] text-[color:var(--muted)] hover:text-[color:var(--text)] underline ml-auto cursor-pointer"
                                            >
                                                Clear
                                            </button>
                                        </div>
                                    )}

                                    <div className="max-h-52 overflow-y-auto divide-y divide-[color:var(--border)]">
                                        {filteredAssignablePersonnel.length === 0 ? (
                                            <div className="px-3 py-6 text-center text-xs text-[color:var(--muted)]">
                                                No personnel match &ldquo;{memberSearchQuery}&rdquo;.
                                            </div>
                                        ) : (
                                            filteredAssignablePersonnel.map((u) => {
                                                const isSelected = selectedMemberRoles[u.id] !== undefined;
                                                const personRole = selectedMemberRoles[u.id] ?? 'Member';
                                                return (
                                                    <div
                                                        key={u.id}
                                                        className={`px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors ${
                                                            isSelected
                                                                ? 'bg-[color:var(--primary)]/8 text-[color:var(--text)]'
                                                                : 'hover:bg-[color:var(--soft-surface)] text-[color:var(--text)]'
                                                        }`}
                                                    >
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleNewMemberSelection(u.id)}
                                                            className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
                                                        >
                                                            <span
                                                                className={`w-4 h-4 rounded flex items-center justify-center border transition-colors shrink-0 ${
                                                                    isSelected
                                                                        ? 'bg-[color:var(--primary)] border-[color:var(--primary)] text-white'
                                                                        : 'border-[color:var(--border-strong)] bg-[color:var(--card)]'
                                                                }`}
                                                            >
                                                                {isSelected && <Check className="w-3 h-3" />}
                                                            </span>
                                                            <span className="font-medium truncate">{u.name}</span>
                                                        </button>

                                                        {isSelected && (
                                                            <select
                                                                value={personRole}
                                                                onChange={(e) =>
                                                                    setNewMemberIndividualRole(
                                                                        u.id,
                                                                        e.target.value as 'Member' | 'Committee Chair' | 'Event Co-Chair'
                                                                    )
                                                                }
                                                                aria-label={`Role for ${u.name}`}
                                                                className="shrink-0 px-2.5 py-1 text-xs bg-[color:var(--card)] border border-[color:var(--border)] rounded-md focus:outline-none focus:border-[color:var(--primary)] text-[color:var(--text)] cursor-pointer"
                                                            >
                                                                <option value="Member">Member</option>
                                                                <option value="Committee Chair">Committee Chair</option>
                                                                {project.can?.designateCoChair && (
                                                                    <option value="Event Co-Chair">Event Co-Chair</option>
                                                                )}
                                                            </select>
                                                        )}
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>

                                {memberError && <InputError message={memberError} />}

                                <div className="flex justify-end gap-2 pt-1">
                                    <Button type="button" variant="outline" onClick={onClose} disabled={memberProcessing}>
                                        Close
                                    </Button>
                                    <Button
                                        type="submit"
                                        variant="primary"
                                        disabled={selectedNewMemberIds.length === 0 || memberProcessing}
                                        isLoading={memberProcessing}
                                    >
                                        {selectedNewMemberIds.length > 1
                                            ? `Add ${selectedNewMemberIds.length} to Event`
                                            : 'Add to Event'}
                                    </Button>
                                </div>
                            </form>
                        )}
                    </div>
                )}
            </div>
        </Modal>
    );
}

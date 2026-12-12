import React, { useState, useEffect, useMemo } from 'react';
import { Search, Users, X, Loader2, MessageSquare, Shield, Check } from 'lucide-react';
import { Modal } from '@/Components/Modal';
import { Avatar, AvatarFallback } from '@/Components/ui/avatar';
import { api, EligibleDirectUser } from '@/lib/api';

interface DirectPersonnelPickerModalProps {
    isOpen: boolean;
    onClose: () => void;
    projectId: number | string;
    onSelectUser: (user: EligibleDirectUser) => Promise<void>;
}

export function DirectPersonnelPickerModal({
    isOpen,
    onClose,
    projectId,
    onSelectUser,
}: DirectPersonnelPickerModalProps) {
    const [personnel, setPersonnel] = useState<EligibleDirectUser[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [submittingUserId, setSubmittingUserId] = useState<number | null>(null);

    useEffect(() => {
        if (!isOpen || !projectId) {
            setPersonnel([]);
            setSearchQuery('');
            setError(null);
            return;
        }

        let isMounted = true;
        setIsLoading(true);
        setError(null);

        api.chat
            .getEligibleDirectUsers(projectId)
            .then((data) => {
                if (isMounted) {
                    setPersonnel(Array.isArray(data) ? data : []);
                }
            })
            .catch((err) => {
                if (isMounted) {
                    setError('Failed to load eligible personnel. Please try again.');
                }
            })
            .finally(() => {
                if (isMounted) {
                    setIsLoading(false);
                }
            });

        return () => {
            isMounted = false;
        };
    }, [isOpen, projectId]);

    const filteredPersonnel = useMemo(() => {
        if (!searchQuery.trim()) return personnel;
        const q = searchQuery.toLowerCase();
        return personnel.filter(
            (u) =>
                u.name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q)
        );
    }, [personnel, searchQuery]);

    const handleSelect = async (user: EligibleDirectUser) => {
        if (submittingUserId !== null) return;
        setSubmittingUserId(user.id);
        try {
            await onSelectUser(user);
            onClose();
        } catch (err: any) {
            setError(err?.response?.data?.message || 'Failed to initiate conversation.');
        } finally {
            setSubmittingUserId(null);
        }
    };

    const getInitials = (name?: string | null) => {
        if (!name) return 'U';
        return name
            .split(' ')
            .filter(Boolean)
            .slice(0, 2)
            .map((n) => n[0].toUpperCase())
            .join('');
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} maxWidth="md">
            <div className="p-6 space-y-4 bg-[color:var(--card)] text-[color:var(--text)] rounded-2xl">
                {/* Header */}
                <div className="flex items-center justify-between pb-3 border-b border-[color:var(--border)]">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-[color:var(--status-primary-bg)] text-[color:var(--primary)] flex items-center justify-center">
                            <MessageSquare className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-base font-extrabold tracking-tight">New Private Message</h2>
                            <p className="text-xs text-[color:var(--muted)]">
                                Select an active personnel from this event to chat privately
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1 rounded-lg text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer"
                        aria-label="Close"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Search input */}
                <div className="relative">
                    <Search className="w-4 h-4 text-[color:var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search personnel by name or email..."
                        className="w-full pl-9 pr-4 py-2 rounded-xl text-xs bg-[color:var(--soft-surface)] border border-[color:var(--border)] focus:border-[color:var(--primary)] text-[color:var(--text)] outline-none placeholder:text-[color:var(--muted)] transition-all"
                        autoFocus
                    />
                </div>

                {error && (
                    <div className="p-3 text-xs rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                        {error}
                    </div>
                )}

                {/* Personnel List */}
                <div className="max-h-72 overflow-y-auto space-y-1 pr-1 overscroll-contain">
                    {isLoading ? (
                        <div className="py-12 flex flex-col items-center justify-center gap-2 text-[color:var(--muted)]">
                            <Loader2 className="w-6 h-6 animate-spin text-[color:var(--primary)]" />
                            <span className="text-xs font-medium">Loading eligible personnel...</span>
                        </div>
                    ) : filteredPersonnel.length === 0 ? (
                        <div className="py-10 text-center space-y-2 text-[color:var(--muted)]">
                            <Users className="w-8 h-8 mx-auto opacity-40 text-[color:var(--primary)]" />
                            <p className="text-xs font-semibold text-[color:var(--text)]">
                                {searchQuery ? 'No matching personnel found' : 'No other eligible personnel in this event'}
                            </p>
                            <p className="text-[0.6875rem] max-w-xs mx-auto leading-relaxed">
                                {searchQuery
                                    ? 'Try searching with a different name or email address.'
                                    : 'Only personnel with active designations in this event can be messaged privately.'}
                            </p>
                        </div>
                    ) : (
                        filteredPersonnel.map((user) => {
                            const isSubmitting = submittingUserId === user.id;
                            return (
                                <button
                                    key={user.id}
                                    type="button"
                                    onClick={() => handleSelect(user)}
                                    disabled={submittingUserId !== null}
                                    className="w-full p-2.5 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-[color:var(--soft-surface)] transition-all cursor-pointer group disabled:opacity-50"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <Avatar className="w-9 h-9 shrink-0 border border-[color:var(--border)]">
                                            <AvatarFallback className="bg-[color:var(--status-primary-bg)] text-[color:var(--primary)] font-bold text-xs">
                                                {getInitials(user.name)}
                                            </AvatarFallback>
                                        </Avatar>
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold truncate text-[color:var(--text)] group-hover:text-[color:var(--primary)] transition-colors">
                                                {user.name}
                                            </p>
                                            <p className="text-[0.6875rem] text-[color:var(--muted)] truncate">
                                                {user.email}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="shrink-0">
                                        {isSubmitting ? (
                                            <Loader2 className="w-4 h-4 animate-spin text-[color:var(--primary)]" />
                                        ) : (
                                            <span className="text-[0.6875rem] font-bold text-[color:var(--primary)] px-2.5 py-1 rounded-lg bg-[color:var(--status-primary-bg)] group-hover:bg-[color:var(--primary)] group-hover:text-white transition-all">
                                                Chat
                                            </span>
                                        )}
                                    </div>
                                </button>
                            );
                        })
                    )}
                </div>
            </div>
        </Modal>
    );
}

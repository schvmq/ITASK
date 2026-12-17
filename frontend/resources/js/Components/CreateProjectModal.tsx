import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Link, useForm, usePage } from '@inertiajs/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { PageProps } from '@/types';
import {
    X,
    FolderOpen,
    Upload,
    FileText,
    Search,
    Users,
    AlertCircle,
    Calendar,
    Sparkles,
    RefreshCw,
    ArrowRight,
    FileCheck2,
} from 'lucide-react';
import { Avatar, AvatarFallback } from '@/Components/ui/avatar';
import { Button } from '@/Components/Button';
import { Checkbox } from '@/Components/Checkbox';
import { SlidingIndicator, useSlidingIndicator } from '@/Components/SlidingPillTrack';
import { LoaderGooeyBlobs } from '@/Components/ui/loaders-gooey-blobs';
import { modalOverlayVariant, modalPanelVariant, SPRING_UI } from '@/animations';

export interface AvailableUser {
    id: number;
    name: string;
    email: string;
}

export interface CreateProjectModalProps {
    isOpen: boolean;
    onClose: () => void;
    availableUsers?: AvailableUser[];
    initialValues?: {
        title?: string;
        description?: string;
        start_date?: string;
        end_date?: string;
    };
}

function getInitials(name: string): string {
    return (name || 'U')
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('');
}

export function CreateProjectModal({
    isOpen,
    onClose,
    availableUsers: propUsers,
    initialValues,
}: CreateProjectModalProps) {
    const page = usePage<PageProps & {
        available_users?: AvailableUser[];
    }>();
    const duplicateConflict = page.props.flash?.duplicate_conflict;
    const prefersReducedMotion = useReducedMotion();

    const currentUser = page.props.auth?.user;
    const [fetchedUsers, setFetchedUsers] = useState<AvailableUser[]>([]);
    const [loadingUsers, setLoadingUsers] = useState(false);
    const [usersError, setUsersError] = useState<string | null>(null);

    const allUsers: AvailableUser[] = useMemo(() => {
        const list =
            propUsers && propUsers.length > 0
                ? propUsers
                : page.props.available_users && page.props.available_users.length > 0
                  ? page.props.available_users
                  : fetchedUsers;

        return list.filter((u) => Number(u.id) !== Number(currentUser?.id));
    }, [propUsers, page.props.available_users, fetchedUsers, currentUser?.id]);

    const loadAvailableUsers = useCallback(async () => {
        setLoadingUsers(true);
        setUsersError(null);
        try {
            const res = await axios.get('/api/users/available', {
                headers: { Accept: 'application/json' },
            });
            const usersList: AvailableUser[] = Array.isArray(res.data?.users)
                ? res.data.users
                : Array.isArray(res.data)
                  ? res.data
                  : [];
            setFetchedUsers(usersList);
        } catch {
            setUsersError('Could not load available personnel right now.');
        } finally {
            setLoadingUsers(false);
        }
    }, []);

    useEffect(() => {
        const hasUsers =
            (propUsers && propUsers.length > 0) ||
            (page.props.available_users && page.props.available_users.length > 0) ||
            fetchedUsers.length > 0;
        if (!isOpen || hasUsers) return;
        loadAvailableUsers();
    }, [isOpen, propUsers, page.props.available_users, fetchedUsers.length, loadAvailableUsers]);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const [memberSearch, setMemberSearch] = useState('');
    const [createMode, setCreateMode] = useState<'blank' | 'so_import'>('blank');
    const createModeIndicator = useSlidingIndicator<HTMLDivElement>(createMode);

    const { data, setData, post, processing, errors, reset, clearErrors } = useForm<{
        title: string;
        so_number: string;
        description: string;
        start_date: string;
        end_date: string;
        approval_document: File | null;
        member_ids: number[];
        member_roles: Record<number, 'Member' | 'Committee Chair'>;
    }>({
        title: '',
        so_number: '',
        description: '',
        start_date: '',
        end_date: '',
        approval_document: null,
        member_ids: [],
        member_roles: {},
    });

    // Populate initial template values
    useEffect(() => {
        if (isOpen && initialValues) {
            setData((prev) => ({
                ...prev,
                title: initialValues.title ?? prev.title,
                description: initialValues.description ?? prev.description,
                start_date: initialValues.start_date ?? prev.start_date,
                end_date: initialValues.end_date ?? prev.end_date,
            }));
        }
    }, [isOpen, initialValues]);

    const handleClose = useCallback(() => {
        if (processing) return;
        reset();
        clearErrors();
        setMemberSearch('');
        setCreateMode('blank');
        if (fileInputRef.current) fileInputRef.current.value = '';
        onClose();
    }, [processing, reset, clearErrors, onClose]);

    // Close on Escape key
    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !processing) {
                handleClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, processing, handleClose]);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] ?? null;
        setData('approval_document', file);
    };

    const handleRemoveFile = () => {
        if (processing) return;
        setData('approval_document', null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const toggleMember = (userId: number) => {
        const isSelected = data.member_ids.includes(userId);
        if (isSelected) {
            const newMemberIds = data.member_ids.filter((id) => id !== userId);
            const newRoles = { ...data.member_roles };
            delete newRoles[userId];
            setData((prev) => ({
                ...prev,
                member_ids: newMemberIds,
                member_roles: newRoles,
            }));
        } else {
            setData((prev) => ({
                ...prev,
                member_ids: [...prev.member_ids, userId],
                member_roles: {
                    ...prev.member_roles,
                    [userId]: 'Member',
                },
            }));
        }
    };

    const setMemberRole = (userId: number, role: 'Member' | 'Committee Chair') => {
        setData('member_roles', {
            ...data.member_roles,
            [userId]: role,
        });
    };

    const selectedUserObjects = useMemo(() => {
        if (data.member_ids.length === 0) return [];
        const byId = new Map(allUsers.map((u) => [u.id, u]));
        return data.member_ids
            .map((id) => byId.get(id))
            .filter((u): u is AvailableUser => Boolean(u));
    }, [allUsers, data.member_ids]);

    const filteredUsers = useMemo(() => {
        const query = memberSearch.trim().toLowerCase();
        if (!query) return allUsers;
        return allUsers.filter(
            (u) =>
                u.name.toLowerCase().includes(query) ||
                u.email.toLowerCase().includes(query)
        );
    }, [allUsers, memberSearch]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        clearErrors();

        post('/projects', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                handleClose();
            },
        });
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    variants={modalOverlayVariant}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#0F171E]/50 backdrop-blur-[6px]"
                    onClick={handleClose}
                >
                    <motion.div
                        variants={modalPanelVariant}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="create-event-modal-title"
                        className="w-full max-w-[44rem] bg-[color:var(--surface)] border border-[color:var(--border)] rounded-[22px] overflow-hidden text-[color:var(--text)] max-h-[90vh] flex flex-col shadow-[0_28px_70px_-18px_rgba(15,23,30,0.28)] dark:shadow-[0_28px_70px_-18px_rgba(0,0,0,0.75)]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* ── Editorial Header ── */}
                        <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-[color:var(--border)] bg-[color:var(--surface)] shrink-0 space-y-4">
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3.5 min-w-0">
                                    <div className="w-10 h-10 rounded-[12px] bg-[#C94A0C] text-white flex items-center justify-center shrink-0 shadow-[0_6px_16px_rgba(201,74,12,0.24)]">
                                        <FolderOpen className="w-5 h-5 stroke-[2px]" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.1em] text-[color:var(--accent-text)]">
                                            EVENT WORKSPACE
                                        </p>
                                        <h3
                                            id="create-event-modal-title"
                                            className="font-heading text-[1.125rem] sm:text-[1.25rem] font-bold tracking-[-0.025em] text-[color:var(--text)] leading-tight mt-0.5"
                                        >
                                            Create new event
                                        </h3>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleClose}
                                    disabled={processing}
                                    className="w-9 h-9 flex items-center justify-center rounded-full border border-[color:var(--border)] bg-[color:var(--card-surface)] text-[color:var(--muted)] hover:text-[color:var(--text)] hover:border-[color:var(--border-strong)] transition-colors cursor-pointer shrink-0 focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-2"
                                    aria-label="Close modal"
                                >
                                    <X className="w-4 h-4 stroke-[2.2]" />
                                </button>
                            </div>

                            {/* Animated Pill Mode Switcher */}
                            <div
                                ref={createModeIndicator.containerRef}
                                className="relative inline-flex p-1 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] gap-1"
                            >
                                <SlidingIndicator
                                    rect={createModeIndicator.rect}
                                    className="rounded-full bg-[#0F171E] dark:bg-[#F3F4F6]"
                                />
                                {(
                                    [
                                        { id: 'blank', label: 'Blank event' },
                                        { id: 'so_import', label: 'Smart S.O. Import' },
                                    ] as const
                                ).map((tab) => {
                                    const active = createMode === tab.id;
                                    return (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            data-pill-active={active ? 'true' : undefined}
                                            onClick={() => setCreateMode(tab.id)}
                                            className={`relative z-10 px-4 py-1.5 min-h-[2.125rem] rounded-full text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                                                active
                                                    ? 'text-white dark:text-[#0F171E]'
                                                    : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                            }`}
                                        >
                                            {tab.id === 'so_import' && (
                                                <Sparkles
                                                    className={`w-3.5 h-3.5 ${
                                                        active ? 'text-[color:var(--accent)]' : ''
                                                    }`}
                                                />
                                            )}
                                            <span>{tab.label}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {createMode === 'so_import' ? (
                            <motion.div
                                key="so-import-pane"
                                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.22, ease: 'easeOut' }}
                                className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1 bg-[color:var(--canvas)]/60"
                            >
                                <div className="p-5 rounded-[16px] border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-2xs)] space-y-3">
                                    <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[color:var(--accent-soft)] text-[color:var(--accent-text)] font-mono text-[0.6875rem] font-semibold">
                                        <Sparkles className="w-3.5 h-3.5" />
                                        Automated Special Order Parser
                                    </div>
                                    <p className="text-[0.9375rem] font-semibold text-[color:var(--text)] leading-snug">
                                        Extract committees, roles & deliverables directly from a Special Order
                                    </p>
                                    <p className="text-[0.8125rem] text-[color:var(--muted)] leading-relaxed">
                                        Upload any Special Order document (PDF, scanned image, DOCX, or TXT) into the S.O. Extractor to automatically map Chairpersons, Committee Chairs, Co-Chairs, and Members with page-and-line source verification before creating the event.
                                    </p>
                                </div>

                                <div className="flex items-center justify-end gap-2.5 pt-1">
                                    <Button type="button" variant="secondary" size="md" onClick={handleClose}>
                                        Cancel
                                    </Button>
                                    <Link
                                        href="/projects/smart-import"
                                        onClick={() => handleClose()}
                                        className="inline-flex items-center justify-center gap-2 min-h-[2.625rem] px-5 py-2 rounded-full bg-[color:var(--primary-btn)] hover:bg-[color:var(--primary-btn-hover)] text-white text-sm font-semibold shadow-[var(--shadow-xs)] transition-colors"
                                    >
                                        <span>Launch S.O. Extractor</span>
                                        <ArrowRight className="w-4 h-4" />
                                    </Link>
                                </div>
                            </motion.div>
                        ) : (
                            <>
                                {/* ── Structured Form Body (Scrollable) ── */}
                                <form
                                    id="create-project-form"
                                    onSubmit={handleSubmit}
                                    className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 bg-[color:var(--canvas)]/55"
                                >
                                    {duplicateConflict && (
                                        <div className="p-3.5 rounded-[14px] border border-[color:var(--status-danger-border)] bg-[color:var(--status-danger-bg)] text-xs text-[color:var(--status-danger-text)] space-y-1.5">
                                            <p className="font-semibold flex items-center gap-1.5">
                                                <AlertCircle className="w-4 h-4 shrink-0" />
                                                <span>
                                                    {duplicateConflict.message ||
                                                        'An identical active event already exists.'}
                                                </span>
                                            </p>
                                            {duplicateConflict.url && (
                                                <Link
                                                    href={duplicateConflict.url}
                                                    onClick={() => handleClose()}
                                                    className="inline-flex items-center gap-1 font-semibold underline hover:opacity-80"
                                                >
                                                    Open existing event: {duplicateConflict.title || 'View event'} →
                                                </Link>
                                            )}
                                        </div>
                                    )}

                                    {/* Section 1: Event Identity */}
                                    <div className="p-4 sm:p-5 rounded-[16px] border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-2xs)] space-y-4">
                                        <p className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                            EVENT DETAILS
                                        </p>

                                        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-3.5">
                                            <div>
                                                <label
                                                    htmlFor="create-event-title"
                                                    className="block text-[0.8125rem] font-semibold text-[color:var(--text)] mb-1.5"
                                                >
                                                    Event title <span className="text-[color:var(--accent)]">*</span>
                                                </label>
                                                <input
                                                    id="create-event-title"
                                                    type="text"
                                                    required
                                                    autoFocus
                                                    value={data.title}
                                                    onChange={(e) => setData('title', e.target.value)}
                                                    placeholder="e.g. CCIS Accreditation Visit 2026"
                                                    className="w-full px-3.5 py-2.5 text-sm rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] focus:bg-[color:var(--surface)] text-[color:var(--text)] placeholder-[color:var(--muted)] focus:border-[color:var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent)]/20 transition-all"
                                                />
                                                {errors.title && (
                                                    <p className="text-xs text-[color:var(--status-danger-text)] font-medium mt-1.5 flex items-center gap-1">
                                                        <AlertCircle className="w-3.5 h-3.5 shrink-0 stroke-[2px]" />
                                                        <span>{errors.title}</span>
                                                    </p>
                                                )}
                                            </div>

                                            <div>
                                                <label
                                                    htmlFor="create-event-so"
                                                    className="block text-[0.8125rem] font-semibold text-[color:var(--text)] mb-1.5"
                                                >
                                                    Special Order No.{' '}
                                                    <span className="text-[0.6875rem] text-[color:var(--muted)] font-normal">
                                                        (optional)
                                                    </span>
                                                </label>
                                                <input
                                                    id="create-event-so"
                                                    type="text"
                                                    value={data.so_number}
                                                    onChange={(e) => setData('so_number', e.target.value)}
                                                    placeholder="e.g. S.O. No. 755, s. 2026"
                                                    className="w-full px-3.5 py-2.5 text-sm rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] focus:bg-[color:var(--surface)] text-[color:var(--text)] placeholder-[color:var(--muted)] focus:border-[color:var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent)]/20 transition-all"
                                                />
                                                {errors.so_number && (
                                                    <p className="text-xs text-[color:var(--status-danger-text)] font-medium mt-1.5">
                                                        {errors.so_number}
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        <div>
                                            <label
                                                htmlFor="create-event-description"
                                                className="block text-[0.8125rem] font-semibold text-[color:var(--text)] mb-1.5"
                                            >
                                                Description
                                            </label>
                                            <textarea
                                                id="create-event-description"
                                                rows={2}
                                                value={data.description}
                                                onChange={(e) => setData('description', e.target.value)}
                                                placeholder="Summarize event goals, scope, and target outcomes..."
                                                className="w-full px-3.5 py-2.5 text-sm rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] focus:bg-[color:var(--surface)] text-[color:var(--text)] placeholder-[color:var(--muted)] focus:border-[color:var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent)]/20 resize-none transition-all"
                                            />
                                            {errors.description && (
                                                <p className="text-xs text-[color:var(--status-danger-text)] font-medium mt-1.5 flex items-center gap-1">
                                                    <AlertCircle className="w-3.5 h-3.5 shrink-0 stroke-[2px]" />
                                                    <span>{errors.description}</span>
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    {/* Section 2: Schedule Dates Only (No Initial Status) */}
                                    <div className="p-4 sm:p-5 rounded-[16px] border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-2xs)] space-y-3.5">
                                        <div className="flex items-center gap-2">
                                            <Calendar className="w-3.5 h-3.5 text-[color:var(--accent)] stroke-[2.2]" />
                                            <p className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                                SCHEDULE
                                            </p>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                            <div>
                                                <label
                                                    htmlFor="create-event-start"
                                                    className="block text-[0.8125rem] font-semibold text-[color:var(--text)] mb-1.5"
                                                >
                                                    Start date
                                                </label>
                                                <input
                                                    id="create-event-start"
                                                    type="date"
                                                    value={data.start_date}
                                                    onChange={(e) => setData('start_date', e.target.value)}
                                                    className="w-full px-3.5 py-2.5 text-sm rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] focus:bg-[color:var(--surface)] text-[color:var(--text)] focus:border-[color:var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent)]/20 transition-all"
                                                />
                                                {errors.start_date && (
                                                    <p className="text-xs text-[color:var(--status-danger-text)] font-medium mt-1.5">
                                                        {errors.start_date}
                                                    </p>
                                                )}
                                            </div>

                                            <div>
                                                <label
                                                    htmlFor="create-event-end"
                                                    className="block text-[0.8125rem] font-semibold text-[color:var(--text)] mb-1.5"
                                                >
                                                    End date / deadline
                                                </label>
                                                <input
                                                    id="create-event-end"
                                                    type="date"
                                                    value={data.end_date}
                                                    min={data.start_date || undefined}
                                                    onChange={(e) => setData('end_date', e.target.value)}
                                                    className="w-full px-3.5 py-2.5 text-sm rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] focus:bg-[color:var(--surface)] text-[color:var(--text)] focus:border-[color:var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent)]/20 transition-all"
                                                />
                                                {errors.end_date && (
                                                    <p className="text-xs text-[color:var(--status-danger-text)] font-medium mt-1.5">
                                                        {errors.end_date}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Section 3: Personnel & Committee Members */}
                                    <div className="p-4 sm:p-5 rounded-[16px] border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-2xs)] space-y-3.5">
                                        <div className="flex items-start justify-between gap-2 flex-wrap">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <Users className="w-3.5 h-3.5 text-[color:var(--accent)] stroke-[2.2]" />
                                                    <p className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                                        PERSONNEL & COMMITTEE MEMBERS
                                                    </p>
                                                </div>
                                                <p className="text-xs text-[color:var(--muted)] mt-1">
                                                    Select faculty and members to include. You are automatically set as Chairperson.
                                                </p>
                                            </div>

                                            <span className="font-mono text-[0.6875rem] font-semibold px-2.5 py-1 rounded-full bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] tabular-nums shrink-0">
                                                {data.member_ids.length} selected
                                            </span>
                                        </div>

                                        {/* Selected Member Pills */}
                                        {selectedUserObjects.length > 0 && (
                                            <div className="flex flex-wrap gap-1.5">
                                                {selectedUserObjects.map((u) => (
                                                    <span
                                                        key={`sel-${u.id}`}
                                                        className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-[color:var(--accent-soft)] border border-[color:var(--accent)]/25 text-xs font-medium text-[color:var(--accent-text)]"
                                                    >
                                                        <span className="truncate max-w-[12rem]">{u.name}</span>
                                                        <span className="font-mono text-[0.625rem] opacity-80">
                                                            · {data.member_roles[u.id] === 'Committee Chair' ? 'Chair' : 'Member'}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleMember(u.id)}
                                                            className="w-4 h-4 rounded-full hover:bg-[color:var(--accent)]/20 flex items-center justify-center cursor-pointer"
                                                            aria-label={`Remove ${u.name}`}
                                                        >
                                                            <X className="w-3 h-3" />
                                                        </button>
                                                    </span>
                                                ))}
                                            </div>
                                        )}

                                        {/* Personnel Picker */}
                                        {loadingUsers ? (
                                            <div
                                                className="p-4 border border-[color:var(--border)] rounded-[12px] bg-[color:var(--card-surface)] flex items-center justify-center gap-3 text-xs text-[color:var(--muted)]"
                                                role="status"
                                            >
                                                <LoaderGooeyBlobs size={7} color="var(--accent)" />
                                                <span>Loading available personnel...</span>
                                            </div>
                                        ) : usersError ? (
                                            <div className="p-4 border border-[color:var(--status-danger-border)] bg-[color:var(--status-danger-bg)] rounded-[12px] flex items-center justify-between gap-3">
                                                <span className="text-xs font-medium text-[color:var(--status-danger-text)]">
                                                    {usersError}
                                                </span>
                                                <Button
                                                    type="button"
                                                    variant="secondary"
                                                    size="sm"
                                                    onClick={loadAvailableUsers}
                                                    leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                                                >
                                                    Retry
                                                </Button>
                                            </div>
                                        ) : allUsers.length === 0 ? (
                                            <div className="p-4 border border-[color:var(--border)] rounded-[12px] bg-[color:var(--card-surface)] flex items-center justify-between gap-3 text-xs text-[color:var(--muted)]">
                                                <span>No other verified users found yet.</span>
                                                <Button
                                                    type="button"
                                                    variant="secondary"
                                                    size="sm"
                                                    onClick={loadAvailableUsers}
                                                    leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                                                >
                                                    Refresh
                                                </Button>
                                            </div>
                                        ) : (
                                            <div className="space-y-2.5">
                                                <div className="relative">
                                                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--muted)] pointer-events-none stroke-[2px]" />
                                                    <input
                                                        type="text"
                                                        value={memberSearch}
                                                        onChange={(e) => setMemberSearch(e.target.value)}
                                                        placeholder={`Search ${allUsers.length} verified personnel by name or email...`}
                                                        className="w-full pl-10 pr-9 py-2 text-sm rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] focus:bg-[color:var(--surface)] text-[color:var(--text)] placeholder-[color:var(--muted)] focus:border-[color:var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent)]/20 transition-all"
                                                    />
                                                    {memberSearch && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setMemberSearch('')}
                                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                                            aria-label="Clear personnel search"
                                                        >
                                                            <X className="w-3.5 h-3.5 stroke-[2px]" />
                                                        </button>
                                                    )}
                                                </div>

                                                <div className="border border-[color:var(--border)] rounded-[12px] max-h-48 overflow-y-auto divide-y divide-[color:var(--border)] bg-[color:var(--surface)]">
                                                    {filteredUsers.length === 0 ? (
                                                        <div className="p-4 text-center text-xs text-[color:var(--muted)]">
                                                            No personnel found matching "{memberSearch}"
                                                        </div>
                                                    ) : (
                                                        filteredUsers.slice(0, 80).map((user) => {
                                                            const isSelected = data.member_ids.includes(user.id);
                                                            const role = data.member_roles[user.id] || 'Member';
                                                            return (
                                                                <div
                                                                    key={user.id}
                                                                    className={`flex items-center justify-between gap-2 px-3 py-2.5 transition-colors ${
                                                                        isSelected
                                                                            ? 'bg-[color:var(--accent-soft)]/50'
                                                                            : 'hover:bg-[color:var(--soft-surface)]/75'
                                                                    }`}
                                                                >
                                                                    <div
                                                                        role="button"
                                                                        tabIndex={0}
                                                                        onClick={() => toggleMember(user.id)}
                                                                        onKeyDown={(e) => {
                                                                            if (e.key === 'Enter' || e.key === ' ') {
                                                                                e.preventDefault();
                                                                                toggleMember(user.id);
                                                                            }
                                                                        }}
                                                                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                                                                    >
                                                                        <div
                                                                            onClick={(e) => e.stopPropagation()}
                                                                            className="shrink-0"
                                                                        >
                                                                            <Checkbox
                                                                                checked={isSelected}
                                                                                onChange={() => toggleMember(user.id)}
                                                                                aria-label={`Select ${user.name}`}
                                                                            />
                                                                        </div>

                                                                        <Avatar size="sm" className="shrink-0">
                                                                            <AvatarFallback className="text-[0.625rem] font-semibold bg-[#0F171E] text-white dark:bg-[#F3F4F6] dark:text-[#0F171E]">
                                                                                {getInitials(user.name)}
                                                                            </AvatarFallback>
                                                                        </Avatar>

                                                                        <div className="min-w-0 flex-1">
                                                                            <p className="text-[0.8125rem] font-semibold text-[color:var(--text)] truncate">
                                                                                {user.name}
                                                                            </p>
                                                                            <p className="text-[0.6875rem] text-[color:var(--muted)] truncate">
                                                                                {user.email}
                                                                            </p>
                                                                        </div>
                                                                    </div>

                                                                    {isSelected && (
                                                                        <div className="shrink-0">
                                                                            <select
                                                                                value={role}
                                                                                onChange={(e) =>
                                                                                    setMemberRole(
                                                                                        user.id,
                                                                                        e.target.value as
                                                                                            | 'Member'
                                                                                            | 'Committee Chair'
                                                                                    )
                                                                                }
                                                                                aria-label={`Role for ${user.name}`}
                                                                                className="text-xs font-medium px-2.5 py-1 rounded-[8px] border border-[color:var(--border)] bg-[color:var(--surface)] text-[color:var(--text)] cursor-pointer"
                                                                            >
                                                                                <option value="Member">Member</option>
                                                                                <option value="Committee Chair">
                                                                                    Committee Chair
                                                                                </option>
                                                                            </select>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            );
                                                        })
                                                    )}
                                                    {filteredUsers.length > 80 && (
                                                        <div className="px-3 py-2 text-center font-mono text-[0.6875rem] text-[color:var(--muted)] bg-[color:var(--card-surface)]">
                                                            Showing first 80 of {filteredUsers.length} matches — refine search to filter further.
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Section 4: Approval / Supporting Document (Optional) */}
                                    <div className="p-4 sm:p-5 rounded-[16px] border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-2xs)] space-y-2.5">
                                        <div className="flex items-center justify-between gap-2 flex-wrap">
                                            <div className="flex items-center gap-2">
                                                <FileCheck2 className="w-3.5 h-3.5 text-[color:var(--accent)] stroke-[2.2]" />
                                                <p className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                                    SUPPORTING DOCUMENT{' '}
                                                    <span className="normal-case font-sans font-normal">(optional)</span>
                                                </p>
                                            </div>
                                            <span className="font-mono text-[0.6875rem] text-[color:var(--muted)]">
                                                PDF, Word, Image · Max 10MB
                                            </span>
                                        </div>

                                        {data.approval_document ? (
                                            <div className="flex items-center justify-between p-3 rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)]">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="w-9 h-9 rounded-[10px] bg-[color:var(--surface)] border border-[color:var(--border)] flex items-center justify-center text-[color:var(--accent)] shrink-0">
                                                        <FileText className="w-4 h-4 stroke-[2px]" />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="text-[0.8125rem] font-semibold text-[color:var(--text)] truncate">
                                                            {data.approval_document.name}
                                                        </p>
                                                        <p className="font-mono text-[0.6875rem] text-[color:var(--muted)] tabular-nums">
                                                            {(data.approval_document.size / (1024 * 1024)).toFixed(2)} MB
                                                        </p>
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={handleRemoveFile}
                                                    className="p-1.5 rounded-full text-[color:var(--muted)] hover:text-[color:var(--status-danger-text)] hover:bg-[color:var(--status-danger-bg)] transition-colors cursor-pointer"
                                                    title="Remove document"
                                                    aria-label="Remove document"
                                                >
                                                    <X className="w-4 h-4 stroke-[2px]" />
                                                </button>
                                            </div>
                                        ) : (
                                            <div
                                                onClick={() => fileInputRef.current?.click()}
                                                className={`border border-dashed rounded-[12px] p-4 text-center cursor-pointer transition-colors ${
                                                    errors.approval_document
                                                        ? 'border-[color:var(--status-danger-border)] bg-[color:var(--status-danger-bg)]'
                                                        : 'border-[color:var(--border-strong)] hover:border-[color:var(--accent)] bg-[color:var(--card-surface)] hover:bg-[color:var(--surface)]'
                                                }`}
                                            >
                                                <input
                                                    ref={fileInputRef}
                                                    type="file"
                                                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                                                    onChange={handleFileChange}
                                                    className="hidden"
                                                />
                                                <div className="flex flex-col items-center justify-center gap-1.5">
                                                    <div className="w-9 h-9 rounded-full bg-[color:var(--surface)] border border-[color:var(--border)] flex items-center justify-center text-[color:var(--accent)] shadow-[var(--shadow-2xs)]">
                                                        <Upload className="w-4 h-4 stroke-[2px]" />
                                                    </div>
                                                    <p className="text-[0.8125rem] font-semibold text-[color:var(--text)]">
                                                        Attach Special Order or designation file
                                                    </p>
                                                    <p className="text-xs text-[color:var(--muted)]">
                                                        Click to browse from your computer
                                                    </p>
                                                </div>
                                            </div>
                                        )}
                                        {errors.approval_document && (
                                            <p className="text-xs text-[color:var(--status-danger-text)] font-medium mt-1 flex items-center gap-1">
                                                <AlertCircle className="w-3.5 h-3.5 shrink-0 stroke-[2px]" />
                                                <span>{errors.approval_document}</span>
                                            </p>
                                        )}
                                    </div>
                                </form>

                                {/* ── Pop-up Footer ── */}
                                <div className="px-5 sm:px-6 py-4 border-t border-[color:var(--border)] bg-[color:var(--surface)] flex items-center justify-between gap-3 shrink-0">
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        size="md"
                                        onClick={handleClose}
                                        disabled={processing}
                                    >
                                        Cancel
                                    </Button>

                                    <Button
                                        type="submit"
                                        form="create-project-form"
                                        variant="primary"
                                        size="md"
                                        isLoading={processing}
                                        disabled={processing || !data.title.trim()}
                                    >
                                        {processing ? 'Creating Event...' : 'Create Event'}
                                    </Button>
                                </div>
                            </>
                        )}
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}

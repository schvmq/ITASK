import React, { useState, useRef, useMemo, useEffect } from 'react';
import axios from 'axios';
import { Link, useForm, usePage } from '@inertiajs/react';
import { PageProps } from '@/types';
import {
    X,
    FolderOpen,
    Upload,
    FileText,
    Search,
    Check,
    Users,
    AlertCircle,
    Loader2,
} from 'lucide-react';
import { Avatar, AvatarFallback } from '@/Components/ui/avatar';
import { Button } from '@/Components/Button';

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
    return name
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

    const currentUser = page.props.auth?.user;
    const [fetchedUsers, setFetchedUsers] = useState<AvailableUser[]>([]);
    const [loadingUsers, setLoadingUsers] = useState(false);

    const allUsers: AvailableUser[] = useMemo(() => {
        const list = propUsers && propUsers.length > 0
            ? propUsers
            : (page.props.available_users && page.props.available_users.length > 0
                ? page.props.available_users
                : fetchedUsers);

        return list.filter((u) => u.id !== currentUser?.id);
    }, [propUsers, page.props.available_users, fetchedUsers, currentUser?.id]);

    useEffect(() => {
        const hasUsers =
            (propUsers && propUsers.length > 0) ||
            (page.props.available_users && page.props.available_users.length > 0) ||
            fetchedUsers.length > 0;
        if (!isOpen || hasUsers) return;
        let cancelled = false;
        setLoadingUsers(true);
        axios
            .get('/api/users/available')
            .then((res) => {
                if (!cancelled && Array.isArray(res.data?.users)) {
                    setFetchedUsers(res.data.users);
                }
            })
            .catch(() => {})
            .finally(() => {
                if (!cancelled) setLoadingUsers(false);
            });
        return () => {
            cancelled = true;
        };
    }, [isOpen, propUsers, page.props.available_users, fetchedUsers.length]);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const [memberSearch, setMemberSearch] = useState('');
    const [createMode, setCreateMode] = useState<'blank' | 'so_import'>('blank');

    const { data, setData, post, processing, errors, reset, clearErrors } = useForm<{
        title: string;
        so_number: string;
        description: string;
        start_date: string;
        end_date: string;
        status: string;
        approval_document: File | null;
        member_ids: number[];
        member_roles: Record<number, 'Project Member' | 'Project Staff'>;
    }>({
        title: '',
        so_number: '',
        description: '',
        start_date: '',
        end_date: '',
        status: 'Active',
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

    // Close on Escape key
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && isOpen && !processing) {
                handleClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, processing]);

    if (!isOpen) return null;

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] ?? null;
        setData('approval_document', file);
    };

    const handleRemoveFile = () => {
        if (processing) return;
        setData('approval_document', null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleClose = () => {
        if (processing) return;
        reset();
        clearErrors();
        setMemberSearch('');
        if (fileInputRef.current) fileInputRef.current.value = '';
        onClose();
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
                    [userId]: 'Project Member',
                },
            }));
        }
    };

    const setMemberRole = (userId: number, role: 'Project Member' | 'Project Staff') => {
        setData('member_roles', {
            ...data.member_roles,
            [userId]: role,
        });
    };

    const filteredUsers = allUsers.filter((u) => {
        if (!memberSearch.trim()) return true;
        const query = memberSearch.toLowerCase();
        return u.name.toLowerCase().includes(query) || u.email.toLowerCase().includes(query);
    });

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
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F171E]/60 backdrop-blur-[4px]"
            onClick={handleClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                className="w-full max-w-2xl bg-[color:var(--card)] border border-[color:var(--border-strong)] rounded-[16px] overflow-hidden animate-fade-in text-[color:var(--text)] max-h-[90vh] flex flex-col shadow-[0_24px_60px_-15px_rgba(15,23,42,0.28)] dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.72)]"
                onClick={(e) => e.stopPropagation()}
            >
                {/* ── Pop-up Header ── */}
                <div className="px-5 sm:px-6 py-4 border-b border-[color:var(--border)] bg-[color:var(--soft-surface)]/45 shrink-0 space-y-3">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-[10px] bg-[color:var(--primary)]/12 border border-[color:var(--primary)]/25 flex items-center justify-center text-[color:var(--primary)]">
                                <FolderOpen className="w-[18px] h-[18px] stroke-[2px]" />
                            </div>
                            <div>
                                <h3 className="font-heading text-[16px] font-semibold text-[color:var(--text)]">
                                    Create new event
                                </h3>
                                <p className="text-[12px] text-[color:var(--muted)]">
                                    Set up an event directly or import from a Special Order
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={handleClose}
                            disabled={processing}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[10px] text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] transition cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2"
                            aria-label="Close modal"
                        >
                            <X className="w-[18px] h-[18px] stroke-[2px]" />
                        </button>
                    </div>

                    {/* Segmented Switcher: Blank Event | Smart S.O. Import */}
                    <div className="inline-flex p-1 rounded-[10px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] gap-1">
                        <button
                            type="button"
                            onClick={() => setCreateMode('blank')}
                            className={`min-h-[36px] px-3 py-1 rounded-[8px] text-[12.5px] font-semibold transition-colors cursor-pointer ${
                                createMode === 'blank'
                                    ? 'bg-[color:var(--card)] text-[color:var(--text)] border border-[color:var(--border)]'
                                    : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                            }`}
                        >
                            Blank event
                        </button>
                        <button
                            type="button"
                            onClick={() => setCreateMode('so_import')}
                            className={`min-h-[36px] px-3 py-1 rounded-[8px] text-[12.5px] font-semibold transition-colors cursor-pointer ${
                                createMode === 'so_import'
                                    ? 'bg-[color:var(--card)] text-[color:var(--text)] border border-[color:var(--border)]'
                                    : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                            }`}
                        >
                            Smart S.O. Import
                        </button>
                    </div>
                </div>

                {createMode === 'so_import' ? (
                    <div className="p-5 space-y-4 overflow-y-auto flex-1">
                        <div className="p-4 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--soft-surface)] space-y-2">
                            <p className="text-[14px] font-semibold text-[color:var(--text)]">
                                Extract committees, roles & deliverables from a Special Order
                            </p>
                            <p className="text-[13px] text-[color:var(--muted)] leading-relaxed">
                                Upload any Special Order document (PDF, scanned image, DOCX, or TXT) into the S.O. Extractor to automatically map Chairpersons, Committee Chairs, Co-Chairs, and Members with page-and-line source verification before creating the event.
                            </p>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2">
                            <Button type="button" variant="secondary" size="md" onClick={handleClose}>
                                Cancel
                            </Button>
                            <Link
                                href="/projects/smart-import"
                                onClick={() => handleClose()}
                                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-[8px] bg-[color:var(--primary-btn)] hover:bg-[color:var(--primary-btn-hover)] text-white text-[14px] font-semibold"
                            >
                                Launch S.O. Extractor →
                            </Link>
                        </div>
                    </div>
                ) : (
                <>
                {/* ── Form Body (Scrollable) ── */}
                <form id="create-project-form" onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 flex-1">
                    {duplicateConflict && (
                        <div className="p-3 rounded-[8px] border border-rose-500/30 bg-rose-500/10 text-[12px] text-rose-700 dark:text-rose-300 space-y-1">
                            <p className="font-semibold flex items-center gap-1.5">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                <span>{duplicateConflict.message || 'An identical active event already exists.'}</span>
                            </p>
                            {duplicateConflict.url && (
                                <Link
                                    href={duplicateConflict.url}
                                    onClick={() => handleClose()}
                                    className="inline-block font-semibold underline hover:opacity-80"
                                >
                                    Open existing event: {duplicateConflict.title || 'View event'} →
                                </Link>
                            )}
                        </div>
                    )}

                    {/* Project Title */}
                    <div>
                        <label className="block text-[13px] font-medium text-[color:var(--text)] mb-1">
                            Event title <span className="text-[color:var(--primary)]">*</span>
                        </label>
                        <input
                            type="text"
                            required
                            autoFocus
                            value={data.title}
                            onChange={(e) => setData('title', e.target.value)}
                            placeholder="e.g. CCIS Accreditation Visit Task Force 2026"
                            className="w-full px-3.5 py-2 text-[14px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] placeholder-[color:var(--muted)] focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2"
                        />
                        {errors.title && (
                            <p className="text-[12px] text-[color:var(--primary)] font-medium mt-1 flex items-center gap-1">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0 stroke-[2px]" />
                                <span>{errors.title}</span>
                            </p>
                        )}
                    </div>

                    {/* Optional S.O. Number */}
                    <div>
                        <label className="block text-[13px] font-medium text-[color:var(--text)] mb-1">
                            Special Order No. <span className="text-[11px] text-[color:var(--muted)] font-normal">(optional)</span>
                        </label>
                        <input
                            type="text"
                            value={data.so_number}
                            onChange={(e) => setData('so_number', e.target.value)}
                            placeholder="e.g. S.O. No. 755, s. 2026"
                            className="w-full px-3.5 py-2 text-[13px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] placeholder-[color:var(--muted)] focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2"
                        />
                        {errors.so_number && (
                            <p className="text-[12px] text-[color:var(--primary)] font-medium mt-1">{errors.so_number}</p>
                        )}
                    </div>

                    {/* Description */}
                    <div>
                        <label className="block text-[13px] font-medium text-[color:var(--text)] mb-1">
                            Description
                        </label>
                        <textarea
                            rows={2}
                            value={data.description}
                            onChange={(e) => setData('description', e.target.value)}
                            placeholder="Summarize event goals, scope, and target outcomes..."
                            className="w-full px-3.5 py-2 text-[14px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] placeholder-[color:var(--muted)] focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2 resize-none"
                        />
                        {errors.description && (
                            <p className="text-[12px] text-[color:var(--primary)] font-medium mt-1 flex items-center gap-1">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0 stroke-[2px]" />
                                <span>{errors.description}</span>
                            </p>
                        )}
                    </div>

                    {/* Schedule Dates & Status */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label className="block text-[13px] font-medium text-[color:var(--text)] mb-1">
                                Start date
                            </label>
                            <input
                                type="date"
                                value={data.start_date}
                                onChange={(e) => setData('start_date', e.target.value)}
                                className="w-full px-3 py-1.5 text-[13px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2"
                            />
                            {errors.start_date && (
                                <p className="text-[12px] text-[color:var(--primary)] font-medium mt-1">{errors.start_date}</p>
                            )}
                        </div>

                        <div>
                            <label className="block text-[13px] font-medium text-[color:var(--text)] mb-1">
                                End date / deadline
                            </label>
                            <input
                                type="date"
                                value={data.end_date}
                                onChange={(e) => setData('end_date', e.target.value)}
                                className="w-full px-3 py-1.5 text-[13px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2"
                            />
                            {errors.end_date && (
                                <p className="text-[12px] text-[color:var(--primary)] font-medium mt-1">{errors.end_date}</p>
                            )}
                        </div>

                        <div>
                            <label className="block text-[13px] font-medium text-[color:var(--text)] mb-1">
                                Initial status
                            </label>
                            <select
                                value={data.status}
                                onChange={(e) => setData('status', e.target.value)}
                                className="w-full px-3 py-1.5 text-[13px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2 cursor-pointer"
                            >
                                <option value="Active">Active</option>
                                <option value="Planning">Planning</option>
                            </select>
                        </div>
                    </div>

                    {/* Approval / Supporting Document (REQUIRED) */}
                    <div>
                        <div className="flex items-center justify-between mb-1">
                            <label className="text-[13px] font-medium text-[color:var(--text)]">
                                Special Order / designation document <span className="text-[color:var(--primary)]">*</span>
                            </label>
                            <span className="text-[11px] text-[color:var(--muted)]">
                                PDF, Word, or Image · Max 10MB
                            </span>
                        </div>

                        {data.approval_document ? (
                            <div className="flex items-center justify-between p-3 rounded-[8px] border border-[color:var(--border)] bg-[color:var(--soft-surface)]">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-8 h-8 rounded-[6px] bg-[color:var(--card)] border border-[color:var(--border)] flex items-center justify-center text-[color:var(--secondary)] shrink-0">
                                        <FileText className="w-4 h-4 stroke-[2px]" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[13px] font-medium text-[color:var(--text)] truncate">
                                            {data.approval_document.name}
                                        </p>
                                        <p className="text-[11px] text-[color:var(--muted)] tabular-nums">
                                            {(data.approval_document.size / (1024 * 1024)).toFixed(2)} MB
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleRemoveFile}
                                    className="p-1 rounded-[6px] text-[color:var(--primary)] hover:bg-[color:var(--status-danger-bg)] transition-colors cursor-pointer"
                                    title="Remove document"
                                >
                                    <X className="w-4 h-4 stroke-[2px]" />
                                </button>
                            </div>
                        ) : (
                            <div
                                onClick={() => fileInputRef.current?.click()}
                                className={`border border-dashed rounded-[8px] p-4 text-center cursor-pointer transition-colors ${
                                    errors.approval_document
                                        ? 'border-[color:var(--primary)] bg-[color:var(--status-danger-bg)]'
                                        : 'border-[color:var(--border)] hover:border-[color:var(--primary)] bg-[color:var(--soft-surface)]'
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
                                    <div className="w-8 h-8 rounded-full bg-[color:var(--card)] border border-[color:var(--border)] flex items-center justify-center text-[color:var(--primary)]">
                                        <Upload className="w-4 h-4 stroke-[2px]" />
                                    </div>
                                    <p className="text-[13px] font-medium text-[color:var(--text)]">
                                        Click to attach official Special Order document
                                    </p>
                                    <p className="text-[11px] text-[color:var(--muted)]">
                                        Official Special Order designating the task force/TWG and responsibilities
                                    </p>
                                </div>
                            </div>
                        )}
                        {errors.approval_document && (
                            <p className="text-[12px] text-[color:var(--primary)] font-medium mt-1 flex items-center gap-1">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0 stroke-[2px]" />
                                <span>{errors.approval_document}</span>
                            </p>
                        )}
                    </div>

                    {/* ── Project Members Selector ── */}
                    <div className="space-y-2.5 pt-3 border-t border-[color:var(--border)]">
                        <div className="flex items-center justify-between">
                            <div>
                                <label className="text-[13px] font-medium text-[color:var(--text)] flex items-center gap-1.5">
                                    <Users className="w-4 h-4 text-[color:var(--primary)] stroke-[2px]" />
                                    <span>Personnel & Committee Members</span>
                                </label>
                                <p className="text-[11px] text-[color:var(--muted)] mt-0.5">
                                    Add faculty and committee members. You are automatically set as Overall Chair.
                                </p>
                            </div>

                            {data.member_ids.length > 0 && (
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[color:var(--status-neutral-bg)] text-[color:var(--status-neutral-text)] border border-[color:var(--status-neutral-border)] tabular-nums">
                                    {data.member_ids.length} selected
                                </span>
                            )}
                        </div>

                        {/* Search Members Input */}
                        {loadingUsers ? (
                            <div className="p-3 border border-[color:var(--border)] rounded-[8px] flex items-center gap-2 text-[12px] text-[color:var(--muted)]" role="status">
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[color:var(--primary)] shrink-0" />
                                <span>Loading available team members...</span>
                            </div>
                        ) : allUsers.length > 0 && (
                            <div className="space-y-2">
                                <div className="relative">
                                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--muted)] pointer-events-none stroke-[2px]" />
                                    <input
                                        type="text"
                                        value={memberSearch}
                                        onChange={(e) => setMemberSearch(e.target.value)}
                                        placeholder="Search available personnel by name or email..."
                                        className="w-full pl-8.5 pr-8 py-1.5 text-[13px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] placeholder-[color:var(--muted)] focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2"
                                    />
                                    {memberSearch && (
                                        <button
                                            type="button"
                                            onClick={() => setMemberSearch('')}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[color:var(--muted)] hover:text-[color:var(--text)]"
                                        >
                                            <X className="w-3.5 h-3.5 stroke-[2px]" />
                                        </button>
                                    )}
                                </div>

                                {/* Available Members List */}
                                <div className="border border-[color:var(--border)] rounded-[8px] max-h-40 overflow-y-auto divide-y divide-[color:var(--border)] bg-[color:var(--card)]">
                                    {filteredUsers.length === 0 ? (
                                        <div className="p-3 text-center text-[12px] text-[color:var(--muted)]">
                                            No personnel found matching "{memberSearch}"
                                        </div>
                                    ) : (
                                        filteredUsers.map((user) => {
                                            const isSelected = data.member_ids.includes(user.id);
                                            const role = data.member_roles[user.id] || 'Project Member';
                                            return (
                                                <div
                                                    key={user.id}
                                                    className={`flex items-center justify-between p-2.5 transition-colors ${
                                                        isSelected
                                                            ? 'bg-[color:var(--soft-surface)]'
                                                            : 'hover:bg-[color:var(--soft-surface)]'
                                                    }`}
                                                >
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleMember(user.id)}
                                                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                                                    >
                                                        <div
                                                            className={`w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors ${
                                                                isSelected
                                                                    ? 'bg-[color:var(--primary)] border-[color:var(--primary)] text-white'
                                                                    : 'border-[color:var(--border)] bg-[color:var(--card)]'
                                                            }`}
                                                        >
                                                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                                        </div>

                                                        <Avatar size="sm" className="shrink-0">
                                                            <AvatarFallback className="text-[10px]">
                                                                {getInitials(user.name)}
                                                            </AvatarFallback>
                                                        </Avatar>

                                                        <div className="min-w-0 flex-1">
                                                            <p className="text-[13px] font-medium text-[color:var(--text)] truncate">
                                                                {user.name}
                                                            </p>
                                                            <p className="text-[11px] text-[color:var(--muted)] truncate">
                                                                {user.email}
                                                            </p>
                                                        </div>
                                                    </button>

                                                    {/* Role Dropdown when selected */}
                                                    {isSelected && (
                                                        <div className="ml-2 shrink-0">
                                                            <select
                                                                value={role}
                                                                onChange={(e) =>
                                                                    setMemberRole(
                                                                        user.id,
                                                                        e.target.value as 'Project Member' | 'Project Staff'
                                                                    )
                                                                }
                                                                className="text-[11px] font-medium px-2 py-1 rounded-[6px] border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] cursor-pointer"
                                                            >
                                                                <option value="Project Member">Member</option>
                                                                <option value="Project Staff">Committee Chair</option>
                                                            </select>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </form>

                {/* ── Pop-up Footer ── */}
                <div className="px-5 sm:px-6 py-3.5 border-t border-[color:var(--border)] bg-[color:var(--soft-surface)] flex items-center justify-between shrink-0">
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
                            disabled={processing || !data.title.trim() || !data.approval_document}
                        >
                            {processing ? 'Creating Event...' : 'Create Event'}
                        </Button>
                </div>
                </>
                )}
            </div>
        </div>
    );
}

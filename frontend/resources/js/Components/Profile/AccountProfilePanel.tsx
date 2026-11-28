import React, { useRef, useState } from 'react';
import { router, useForm, usePage } from '@inertiajs/react';
import {
    Building2,
    Camera,
    CheckCircle2,
    KeyRound,
    Mail,
    Phone,
    ShieldCheck,
    Trash2,
    User as UserIcon,
} from 'lucide-react';
import { Button } from '@/Components/Button';
import { Input } from '@/Components/Input';
import { InputError } from '@/Components/InputError';
import { Label } from '@/Components/Label';
import { PageProps } from '@/types';

export interface AccountInfo {
    id: number;
    name: string;
    email: string;
    avatar_url?: string | null;
    position_title?: string | null;
    department?: string | null;
    phone?: string | null;
    bio?: string | null;
    email_verified_at?: string | null;
    is_admin?: boolean;
    created_at?: string | null;
}

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function getInitials(name: string): string {
    return name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('');
}

function formatMemberSince(iso?: string | null): string | null {
    if (!iso) return null;
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

/**
 * Account & security settings panel with profile picture upload,
 * institutional details, and password management.
 */
export function AccountProfilePanel({ account }: { account?: AccountInfo }) {
    const { props } = usePage<PageProps>();
    const user = account ?? props.auth?.user;

    const [profileSaved, setProfileSaved] = useState(false);
    const [passwordSaved, setPasswordSaved] = useState(false);
    const [avatarStatus, setAvatarStatus] = useState<string | null>(null);
    const [avatarError, setAvatarError] = useState<string | null>(null);
    const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
    const avatarInputRef = useRef<HTMLInputElement | null>(null);

    const profileForm = useForm({
        name: user?.name ?? '',
        position_title: user?.position_title ?? '',
        department: user?.department ?? '',
        phone: user?.phone ?? '',
        bio: user?.bio ?? '',
    });

    const passwordForm = useForm({
        current_password: '',
        password: '',
        password_confirmation: '',
    });

    const handleProfileSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setProfileSaved(false);
        profileForm.patch('/profile', {
            preserveScroll: true,
            onSuccess: () => setProfileSaved(true),
        });
    };

    const handlePasswordSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setPasswordSaved(false);
        passwordForm.put('/profile/password', {
            preserveScroll: true,
            onSuccess: () => {
                passwordForm.reset();
                setPasswordSaved(true);
            },
        });
    };

    const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setAvatarStatus(null);
        setAvatarError(null);

        if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
            setAvatarError('Please select a JPG, PNG, or WebP image.');
            e.target.value = '';
            return;
        }

        if (file.size > MAX_AVATAR_BYTES) {
            setAvatarError('Profile picture must be 2 MB or smaller.');
            e.target.value = '';
            return;
        }

        setIsUploadingAvatar(true);
        router.post(
            '/profile/avatar',
            { avatar: file },
            {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => setAvatarStatus('Profile picture updated.'),
                onError: (errors) =>
                    setAvatarError(errors.avatar || 'Failed to upload profile picture.'),
                onFinish: () => {
                    setIsUploadingAvatar(false);
                    e.target.value = '';
                },
            }
        );
    };

    const handleRemoveAvatar = () => {
        setAvatarStatus(null);
        setAvatarError(null);
        setIsUploadingAvatar(true);
        router.delete('/profile/avatar', {
            preserveScroll: true,
            onSuccess: () => setAvatarStatus('Profile picture removed.'),
            onFinish: () => setIsUploadingAvatar(false),
        });
    };

    const displayName = user?.name ?? 'User';
    const email = user?.email ?? '';
    const avatarUrl = user?.avatar_url ?? null;
    const isVerified = Boolean(user?.email_verified_at);
    const memberSince = formatMemberSince(account?.created_at);

    return (
        <div className="space-y-6 pb-8">
            {/* Identity & Profile Picture Card */}
            <section className="rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                        <div className="relative shrink-0">
                            {avatarUrl ? (
                                <img
                                    src={avatarUrl}
                                    alt={displayName}
                                    className="w-16 h-16 rounded-full object-cover border border-[color:var(--border)]"
                                />
                            ) : (
                                <div className="w-16 h-16 rounded-full bg-[color:var(--primary)]/15 text-[color:var(--primary)] border border-[color:var(--primary)]/30 flex items-center justify-center text-lg font-bold">
                                    {getInitials(displayName)}
                                </div>
                            )}
                        </div>

                        <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h2 className="text-base font-bold text-[color:var(--text)] truncate">
                                    {displayName}
                                </h2>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[color:var(--soft-surface)] text-[color:var(--primary)] border border-[color:var(--border)]">
                                    CCIS
                                </span>
                                {user?.is_admin && (
                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/30">
                                        Administrator
                                    </span>
                                )}
                            </div>

                            {(user?.position_title || user?.department) && (
                                <p className="text-xs text-[color:var(--text)]/80 truncate">
                                    {[user.position_title, user.department].filter(Boolean).join(' · ')}
                                </p>
                            )}

                            <div className="flex items-center gap-3 flex-wrap text-xs text-[color:var(--muted)]">
                                <span className="inline-flex items-center gap-1 truncate">
                                    <Mail className="w-3.5 h-3.5 shrink-0" />
                                    {email}
                                </span>
                                {memberSince && <span>Member since {memberSince}</span>}
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
                        <input
                            ref={avatarInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handleAvatarChange}
                            className="hidden"
                        />
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => avatarInputRef.current?.click()}
                            disabled={isUploadingAvatar}
                        >
                            <Camera className="w-3.5 h-3.5 mr-1.5" />
                            {isUploadingAvatar
                                ? 'Uploading...'
                                : avatarUrl
                                ? 'Change Photo'
                                : 'Upload Photo'}
                        </Button>
                        {avatarUrl && (
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={handleRemoveAvatar}
                                disabled={isUploadingAvatar}
                                aria-label="Remove profile picture"
                            >
                                <Trash2 className="w-3.5 h-3.5 mr-1 text-rose-500" />
                                Remove
                            </Button>
                        )}
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[color:var(--border)] text-[11px] text-[color:var(--muted)]">
                    <span>JPG, PNG, or WebP up to 2 MB. Shown in the header and team directories.</span>
                    {isVerified && (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Verified Institutional Account
                        </span>
                    )}
                </div>

                {avatarStatus && (
                    <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {avatarStatus}
                    </p>
                )}
                {avatarError && <InputError message={avatarError} />}
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Profile Information Form */}
                <form
                    onSubmit={handleProfileSubmit}
                    className="rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-5 space-y-4"
                >
                    <div className="flex items-center gap-2 border-b border-[color:var(--border)] pb-3">
                        <UserIcon className="w-4 h-4 text-[color:var(--primary)]" />
                        <div>
                            <h3 className="text-sm font-bold text-[color:var(--text)]">
                                Basic Profile Information
                            </h3>
                            <p className="text-[11px] text-[color:var(--muted)]">
                                Keep your institutional identity and contact details up to date.
                            </p>
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="profile-name">Full Name</Label>
                        <Input
                            id="profile-name"
                            type="text"
                            value={profileForm.data.name}
                            onChange={(e) => profileForm.setData('name', e.target.value)}
                            required
                            autoComplete="name"
                        />
                        <InputError message={profileForm.errors.name} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="profile-position">Position / Title</Label>
                            <Input
                                id="profile-position"
                                type="text"
                                placeholder="e.g., Faculty Member"
                                value={profileForm.data.position_title}
                                onChange={(e) =>
                                    profileForm.setData('position_title', e.target.value)
                                }
                                maxLength={120}
                            />
                            <InputError message={profileForm.errors.position_title} />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="profile-phone" className="inline-flex items-center gap-1">
                                <Phone className="w-3 h-3 text-[color:var(--muted)]" />
                                Contact Number
                            </Label>
                            <Input
                                id="profile-phone"
                                type="text"
                                placeholder="e.g., 0917 000 0000"
                                value={profileForm.data.phone}
                                onChange={(e) => profileForm.setData('phone', e.target.value)}
                                maxLength={40}
                            />
                            <InputError message={profileForm.errors.phone} />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="profile-department" className="inline-flex items-center gap-1">
                            <Building2 className="w-3 h-3 text-[color:var(--muted)]" />
                            Department / Unit
                        </Label>
                        <Input
                            id="profile-department"
                            type="text"
                            placeholder="e.g., College of Computing and Information Sciences"
                            value={profileForm.data.department}
                            onChange={(e) => profileForm.setData('department', e.target.value)}
                            maxLength={120}
                        />
                        <InputError message={profileForm.errors.department} />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="profile-email">Institutional Email</Label>
                        <Input
                            id="profile-email"
                            type="email"
                            value={email}
                            disabled
                            className="opacity-70 cursor-not-allowed"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                            <Label htmlFor="profile-bio">Short Bio (Optional)</Label>
                            <span className="text-[11px] text-[color:var(--muted)] tabular-nums">
                                {profileForm.data.bio.length}/500
                            </span>
                        </div>
                        <textarea
                            id="profile-bio"
                            rows={2}
                            maxLength={500}
                            value={profileForm.data.bio}
                            onChange={(e) => profileForm.setData('bio', e.target.value)}
                            placeholder="Briefly describe your academic focus or committee experience..."
                            className="w-full px-3 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-xs text-[color:var(--text)] focus:outline-none focus:ring-2 focus:ring-[color:var(--primary)]/40"
                        />
                        <InputError message={profileForm.errors.bio} />
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2">
                        <div>
                            {profileSaved && (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Profile saved
                                </span>
                            )}
                        </div>
                        <Button type="submit" disabled={profileForm.processing}>
                            {profileForm.processing ? 'Saving...' : 'Save Profile'}
                        </Button>
                    </div>
                </form>

                {/* Change Password Form */}
                <form
                    onSubmit={handlePasswordSubmit}
                    className="rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-5 space-y-4 self-start"
                >
                    <div className="flex items-center gap-2 border-b border-[color:var(--border)] pb-3">
                        <KeyRound className="w-4 h-4 text-[color:var(--primary)]" />
                        <div>
                            <h3 className="text-sm font-bold text-[color:var(--text)]">
                                Update Password
                            </h3>
                            <p className="text-[11px] text-[color:var(--muted)]">
                                Use a strong password to keep your account secure.
                            </p>
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="current-password">Current Password</Label>
                        <Input
                            id="current-password"
                            type="password"
                            value={passwordForm.data.current_password}
                            onChange={(e) =>
                                passwordForm.setData('current_password', e.target.value)
                            }
                            required
                            autoComplete="current-password"
                        />
                        <InputError message={passwordForm.errors.current_password} />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="new-password">New Password</Label>
                        <Input
                            id="new-password"
                            type="password"
                            value={passwordForm.data.password}
                            onChange={(e) => passwordForm.setData('password', e.target.value)}
                            required
                            autoComplete="new-password"
                        />
                        <InputError message={passwordForm.errors.password} />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="confirm-password">Confirm New Password</Label>
                        <Input
                            id="confirm-password"
                            type="password"
                            value={passwordForm.data.password_confirmation}
                            onChange={(e) =>
                                passwordForm.setData('password_confirmation', e.target.value)
                            }
                            required
                            autoComplete="new-password"
                        />
                        <InputError message={passwordForm.errors.password_confirmation} />
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2">
                        <div>
                            {passwordSaved && (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Password updated
                                </span>
                            )}
                        </div>
                        <Button type="submit" disabled={passwordForm.processing}>
                            {passwordForm.processing ? 'Updating...' : 'Update Password'}
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    );
}

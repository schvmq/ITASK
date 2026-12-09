import React, { useState } from 'react';
import { router, useForm, usePage } from '@inertiajs/react';
import {
    Bell,
    CheckCircle2,
    KeyRound,
    Laptop,
    Moon,
    Palette,
    ShieldCheck,
    Sun,
    Type,
} from 'lucide-react';
import { Button } from '@/Components/Button';
import { Input } from '@/Components/Input';
import { InputError } from '@/Components/InputError';
import { Label } from '@/Components/Label';
import {
    FontSizeOption,
    ThemeOption,
    useFontSizePreference,
    useThemePreference,
} from '@/Components/ThemeToggle';
import { AccountInfo } from '@/Components/Profile/AccountProfilePanel';
import { PageProps } from '@/types';

/**
 * Functional Settings panel covering Appearance (Light/Dark/System),
 * Password Security, and Account & Notification shortcuts.
 */
export function SettingsPanel({ account }: { account?: AccountInfo }) {
    const { props } = usePage<PageProps>();
    const user = account ?? props.auth?.user;
    const { theme, applyTheme } = useThemePreference();
    const { fontSize, applyFontSize } = useFontSizePreference();
    const [passwordSaved, setPasswordSaved] = useState(false);

    const fontSizeChoices: {
        value: FontSizeOption;
        label: string;
        scaleLabel: string;
        samplePx: number;
    }[] = [
        { value: 'very-small', label: 'Very Small', scaleLabel: '81%', samplePx: 12 },
        { value: 'small', label: 'Small', scaleLabel: '91%', samplePx: 14 },
        { value: 'normal', label: 'Normal', scaleLabel: '100%', samplePx: 16 },
        { value: 'large', label: 'Large', scaleLabel: '109%', samplePx: 18 },
        { value: 'very-large', label: 'Very Large', scaleLabel: '119%', samplePx: 20 },
    ];

    const passwordForm = useForm({
        current_password: '',
        password: '',
        password_confirmation: '',
    });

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

    const themeChoices: {
        value: ThemeOption;
        label: string;
        description: string;
        icon: React.ReactNode;
    }[] = [
        {
            value: 'light',
            label: 'Light',
            description: 'Bright high-contrast workspace',
            icon: <Sun className="w-4 h-4" />,
        },
        {
            value: 'dark',
            label: 'Dark',
            description: 'Low-glare dark workspace',
            icon: <Moon className="w-4 h-4" />,
        },
        {
            value: 'system',
            label: 'System',
            description: 'Follows your device theme',
            icon: <Laptop className="w-4 h-4" />,
        },
    ];

    return (
        <div className="rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] divide-y divide-[color:var(--border)]">
            {/* 1. Appearance */}
            <section className="p-5 sm:p-6 space-y-4">
                <div className="flex items-start gap-3">
                    <Palette className="w-5 h-5 text-[color:var(--primary)] mt-0.5 shrink-0" />
                    <div>
                        <h3 className="text-sm font-bold text-[color:var(--text)]">Appearance</h3>
                        <p className="text-xs text-[color:var(--muted)]">
                            Choose how ITASK looks on this device. Changes apply immediately.
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {themeChoices.map((choice) => {
                        const isActive = theme === choice.value;
                        return (
                            <button
                                key={choice.value}
                                type="button"
                                onClick={() => applyTheme(choice.value)}
                                aria-pressed={isActive}
                                className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                                    isActive
                                        ? 'border-[color:var(--primary)] bg-[color:var(--primary)]/5 ring-1 ring-[color:var(--primary)]/30'
                                        : 'border-[color:var(--border)] bg-[color:var(--soft-surface)]/40 hover:bg-[color:var(--soft-surface)]'
                                }`}
                            >
                                <span
                                    className={`mt-0.5 p-2 rounded-lg ${
                                        isActive
                                            ? 'bg-[color:var(--primary)] text-white'
                                            : 'bg-[color:var(--card)] text-[color:var(--muted)] border border-[color:var(--border)]'
                                    }`}
                                >
                                    {choice.icon}
                                </span>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-sm font-semibold text-[color:var(--text)]">
                                            {choice.label}
                                        </span>
                                        {isActive && (
                                            <CheckCircle2 className="w-3.5 h-3.5 text-[color:var(--primary)] shrink-0" />
                                        )}
                                    </div>
                                    <p className="text-xs text-[color:var(--muted)] mt-0.5">
                                        {choice.description}
                                    </p>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </section>

            {/* 2. Accessibility (Font Size) */}
            <section className="p-5 sm:p-6 space-y-4">
                <div className="flex items-start gap-3">
                    <Type className="w-5 h-5 text-[color:var(--primary)] mt-0.5 shrink-0" />
                    <div>
                        <h3 className="text-sm font-bold text-[color:var(--text)]">Accessibility</h3>
                        <p className="text-xs text-[color:var(--muted)]">
                            Adjust the text size across ITASK on this device. Changes apply immediately.
                        </p>
                    </div>
                </div>

                <div
                    role="radiogroup"
                    aria-label="Font size preference"
                    className="grid grid-cols-2 sm:grid-cols-5 gap-2.5"
                >
                    {fontSizeChoices.map((choice) => {
                        const isActive = fontSize === choice.value;
                        return (
                            <button
                                key={choice.value}
                                type="button"
                                role="radio"
                                aria-checked={isActive}
                                onClick={() => applyFontSize(choice.value)}
                                className={`flex flex-col items-start justify-between gap-2 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                    isActive
                                        ? 'border-[color:var(--primary)] bg-[color:var(--primary)]/5 ring-1 ring-[color:var(--primary)]/30'
                                        : 'border-[color:var(--border)] bg-[color:var(--soft-surface)]/40 hover:bg-[color:var(--soft-surface)]'
                                }`}
                            >
                                <div className="w-full flex items-center justify-between gap-1.5">
                                    <span
                                        className={`inline-flex items-center justify-center w-8 h-8 rounded-lg font-bold leading-none ${
                                            isActive
                                                ? 'bg-[color:var(--primary)] text-white'
                                                : 'bg-[color:var(--card)] text-[color:var(--text)] border border-[color:var(--border)]'
                                        }`}
                                        style={{ fontSize: `${choice.samplePx}px` }}
                                    >
                                        Aa
                                    </span>
                                    {isActive && (
                                        <CheckCircle2 className="w-3.5 h-3.5 text-[color:var(--primary)] shrink-0" />
                                    )}
                                </div>
                                <div className="min-w-0 w-full">
                                    <div className="text-xs font-semibold text-[color:var(--text)] truncate">
                                        {choice.label}
                                    </div>
                                    <div className="text-[11px] text-[color:var(--muted)]">
                                        {choice.scaleLabel}
                                    </div>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </section>

            {/* 3. Password & Account Security */}
            <form onSubmit={handlePasswordSubmit} className="p-5 sm:p-6 space-y-4">
                <div className="flex items-start gap-3">
                    <KeyRound className="w-5 h-5 text-[color:var(--primary)] mt-0.5 shrink-0" />
                    <div>
                        <h3 className="text-sm font-bold text-[color:var(--text)]">
                            Password &amp; Security
                        </h3>
                        <p className="text-xs text-[color:var(--muted)]">
                            Use a strong password to keep your institutional account secure.
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="settings-current-password">Current Password</Label>
                        <Input
                            id="settings-current-password"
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
                        <Label htmlFor="settings-new-password">New Password</Label>
                        <Input
                            id="settings-new-password"
                            type="password"
                            value={passwordForm.data.password}
                            onChange={(e) => passwordForm.setData('password', e.target.value)}
                            required
                            autoComplete="new-password"
                        />
                        <InputError message={passwordForm.errors.password} />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="settings-confirm-password">Confirm New Password</Label>
                        <Input
                            id="settings-confirm-password"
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
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                    <div>
                        {passwordSaved && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-4 h-4" />
                                Password updated successfully.
                            </span>
                        )}
                    </div>
                    <Button type="submit" disabled={passwordForm.processing}>
                        {passwordForm.processing ? 'Updating...' : 'Update Password'}
                    </Button>
                </div>
            </form>

            {/* 3. Institutional Account & Notifications */}
            <section className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                    <div className="space-y-0.5">
                        <h3 className="text-sm font-bold text-[color:var(--text)]">
                            Institutional Account &amp; Alerts
                        </h3>
                        <p className="text-xs text-[color:var(--muted)]">
                            Signed in as <span className="font-medium text-[color:var(--text)]">{user?.email}</span>
                            {user?.email_verified_at ? ' · Verified @carsu.edu.ph account' : ''}
                        </p>
                    </div>
                </div>

                <Button
                    type="button"
                    variant="secondary"
                    onClick={() => router.visit('/notifications')}
                    className="shrink-0"
                >
                    <Bell className="w-4 h-4 mr-1.5" />
                    Open Notifications
                </Button>
            </section>
        </div>
    );
}

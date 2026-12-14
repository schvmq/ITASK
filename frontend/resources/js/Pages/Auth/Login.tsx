import React, { useState } from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import { GuestLayout } from '@/Layouts/GuestLayout';
import { Button } from '@/Components/Button';
import { FormField } from '@/Components/FormField';
import { Checkbox } from '@/Components/Checkbox';
import { Alert } from '@/Components/Alert';

interface LoginForm {
    email: string;
    password: string;
    remember: boolean;
    general?: string;
}

export default function Login() {
    const [showPassword, setShowPassword] = useState(false);

    const { data, setData, post, processing, errors, setError, clearErrors } = useForm<LoginForm>({
        email: '',
        password: '',
        remember: false,
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        clearErrors();

        const trimmedEmail = data.email.trim();

        if (!trimmedEmail) {
            setError('email', 'Institutional email is required.');
            return;
        }

        // Institutional email validation: must be an official @carsu.edu.ph address
        const carsuEmailRegex = /^[^\s@]+@carsu\.edu\.ph$/i;
        if (!carsuEmailRegex.test(trimmedEmail)) {
            setError('email', 'Please enter your official @carsu.edu.ph institutional email.');
            return;
        }

        if (!data.password) {
            setError('password', 'Password is required.');
            return;
        }

        post('/login');
    };

    const loginAside = (
        <div className="space-y-7 max-w-2xl">
            <div className="space-y-3">
                <p className="font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-[#FDBA74]">
                    CarSU CCIS · Institutional Task Force Platform
                </p>
                <h2
                    className="font-heading text-[2.125rem] xl:text-[2.5rem] font-semibold tracking-[-0.025em] !text-white leading-[1.1]"
                    style={{ color: '#FFFFFF' }}
                >
                    Where university events move from order to proof
                </h2>
                <p className="text-[0.90625rem] text-slate-200 leading-relaxed max-w-[52ch]">
                    ITASK unites Special Orders, committee workflows, interactive task checklists, and verifiable Means of Verification in one institutional hub.
                </p>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 pt-2">
                {[
                    {
                        step: '01',
                        title: 'S.O. Extraction',
                        detail: 'Parse roles & committees with line-level source verification.',
                        dotColor: 'bg-[#FF5A36]',
                    },
                    {
                        step: '02',
                        title: 'Committee Flow',
                        detail: 'Track task milestones, comments, and member deliverables.',
                        dotColor: 'bg-[#7B6CFF]',
                    },
                    {
                        step: '03',
                        title: 'MOV Verification',
                        detail: 'Collect reviewable proof and completion readiness metrics.',
                        dotColor: 'bg-[#10B981]',
                    },
                ].map((item) => (
                    <div
                        key={item.step}
                        className="p-4 rounded-[20px] bg-[#16130F]/55 backdrop-blur-[16px] border border-white/20 space-y-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.22)]"
                    >
                        <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[0.6875rem] font-semibold text-slate-300">
                                {item.step}
                            </span>
                            <span className={`w-2 h-2 rounded-full ${item.dotColor}`} aria-hidden="true" />
                        </div>
                        <p
                            className="font-heading text-sm font-semibold !text-white leading-snug"
                            style={{ color: '#FFFFFF' }}
                        >
                            {item.title}
                        </p>
                        <p className="text-xs text-slate-300 leading-relaxed">
                            {item.detail}
                        </p>
                    </div>
                ))}
            </div>
        </div>
    );

    return (
        <GuestLayout
            title="Sign in to ITASK"
            subtitle="Enter your @carsu.edu.ph institutional credentials"
            aside={loginAside}
        >
            <Head title="Sign In" />

            {errors.general && (
                <Alert variant="danger" className="mb-5">
                    {errors.general}
                </Alert>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
                <FormField
                    label="Institutional Email"
                    type="email"
                    name="email"
                    value={data.email}
                    onChange={(e) => {
                        setData('email', e.target.value);
                        if (errors.email) clearErrors('email');
                    }}
                    placeholder="username@carsu.edu.ph"
                    required
                    error={errors.email}
                    helperText="Official @carsu.edu.ph institutional address"
                    autoComplete="username"
                    autoFocus
                />

                <div className="relative">
                    <FormField
                        label="Password"
                        type={showPassword ? 'text' : 'password'}
                        name="password"
                        value={data.password}
                        onChange={(e) => {
                            setData('password', e.target.value);
                            if (errors.password) clearErrors('password');
                        }}
                        placeholder="••••••••"
                        required
                        error={errors.password}
                        autoComplete="current-password"
                    />

                    <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-[27px] min-h-[44px] min-w-[44px] px-2 flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--text)] text-xs font-medium transition cursor-pointer select-none rounded-[6px]"
                    >
                        {showPassword ? 'Hide' : 'Show'}
                    </button>
                </div>

                <div className="flex items-center justify-between pt-1 text-[0.8125rem]">
                    <Checkbox
                        label="Keep me signed in"
                        checked={data.remember}
                        onChange={(e) => setData('remember', e.target.checked)}
                    />

                    <span className="text-xs text-[color:var(--muted)]">
                        @carsu.edu.ph access
                    </span>
                </div>

                <div className="pt-2">
                    <Button
                        type="submit"
                        variant="primary"
                        size="md"
                        isLoading={processing}
                        className="w-full justify-center"
                    >
                        {processing ? 'Signing in...' : 'Sign in'}
                    </Button>
                </div>
            </form>

            <div className="mt-6 pt-5 border-t border-[color:var(--border)] text-center space-y-2">
                <p className="text-[0.8125rem] text-[color:var(--muted)]">
                    Don't have an account?{' '}
                    <Link
                        href="/register"
                        className="font-semibold text-[color:var(--accent-text)] hover:underline"
                    >
                        Register here
                    </Link>
                </p>

                <p className="text-xs text-[color:var(--muted)]">
                    New to ITASK?{' '}
                    <Link
                        href="/dev/showcase"
                        className="text-[color:var(--muted)] hover:text-[color:var(--text)] underline"
                    >
                        View product overview
                    </Link>
                </p>
            </div>
        </GuestLayout>
    );
}
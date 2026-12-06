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
        <div className="space-y-8 max-w-xl">
            {/* Intentional open negative space above anchors the Hiraya Building facade */}
            <div className="space-y-3.5">
                <h2
                    className="font-heading text-[36px] xl:text-[40px] font-semibold tracking-[-0.025em] !text-white leading-[1.12]"
                    style={{ color: '#FFFFFF' }}
                >
                    Where university events move from order to proof
                </h2>
                <p className="text-[15px] text-slate-200/95 leading-relaxed max-w-[46ch]">
                    ITASK unites CarSU CCIS Special Orders, committee workflows, interactive checklists, and verifiable Means of Verification in one institutional hub.
                </p>
            </div>

            <div className="pt-5 border-t border-white/15 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] font-medium text-slate-100">
                <span className="inline-flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[color:var(--accent)]" aria-hidden="true" />
                    Special Order Setup
                </span>
                <span className="text-slate-400" aria-hidden="true">→</span>
                <span className="inline-flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#3B82F6]" aria-hidden="true" />
                    Committee Execution
                </span>
                <span className="text-slate-400" aria-hidden="true">→</span>
                <span className="inline-flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#10B981]" aria-hidden="true" />
                    Verified MOV Audit
                </span>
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
                        className="absolute right-2 top-[27px] min-h-[44px] min-w-[44px] px-2 flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--text)] text-[12px] font-medium transition cursor-pointer select-none rounded-[6px]"
                    >
                        {showPassword ? 'Hide' : 'Show'}
                    </button>
                </div>

                <div className="flex items-center justify-between pt-1 text-[13px]">
                    <Checkbox
                        label="Keep me signed in"
                        checked={data.remember}
                        onChange={(e) => setData('remember', e.target.checked)}
                    />

                    <span className="text-[12px] text-[color:var(--muted)]">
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
                <p className="text-[13px] text-[color:var(--muted)]">
                    Don't have an account?{' '}
                    <Link
                        href="/register"
                        className="font-semibold text-[color:var(--primary)] hover:underline"
                    >
                        Register here
                    </Link>
                </p>

                <p className="text-[12px] text-[color:var(--muted)]">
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
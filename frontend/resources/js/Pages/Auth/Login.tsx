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
        <div className="space-y-5 max-w-xl">
            <p className="font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-[#FDBA74]">
                Caraga State University · CCIS
            </p>
            <h2
                className="font-heading text-[2.25rem] xl:text-[2.75rem] font-semibold tracking-[-0.03em] !text-white leading-[1.08]"
                style={{ color: '#FFFFFF' }}
            >
                Events, committees, and deliverables — in one place.
            </h2>

            <div className="flex flex-wrap items-center gap-2 pt-1">
                {['Special Orders', 'Committee Tasks', 'Verified Deliverables'].map((pill) => (
                    <span
                        key={pill}
                        className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0F171E]/78 border border-white/15 text-xs font-medium text-white/95"
                    >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FF751F]" aria-hidden="true" />
                        {pill}
                    </span>
                ))}
            </div>
        </div>
    );

    return (
        <GuestLayout
            title="Sign in"
            subtitle="Use your @carsu.edu.ph institutional account."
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

                <div className="pt-1 text-[0.8125rem]">
                    <Checkbox
                        label="Keep me signed in"
                        checked={data.remember}
                        onChange={(e) => setData('remember', e.target.checked)}
                    />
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

            <div className="mt-6 pt-5 border-t border-[color:var(--border)] text-center">
                <p className="text-[0.8125rem] text-[color:var(--muted)]">
                    Don't have an account?{' '}
                    <Link
                        href="/register"
                        className="font-semibold text-[color:var(--accent-text)] hover:underline"
                    >
                        Register
                    </Link>
                </p>
            </div>
        </GuestLayout>
    );
}
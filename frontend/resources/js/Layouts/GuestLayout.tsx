import React from 'react';
import { Link } from '@inertiajs/react';
import { motion } from 'motion/react';
import { ThemeToggle } from '@/Components/ThemeToggle';
import { surfaceRiseVariant } from '@/animations';

export interface GuestLayoutProps {
    title?: string;
    subtitle?: string;
    backgroundImage?: string;
    aside?: React.ReactNode;
    children: React.ReactNode;
}

export const GuestLayout: React.FC<GuestLayoutProps> = ({
    title,
    subtitle,
    backgroundImage = '/images/hiraya-building.webp',
    aside,
    children,
}) => {
    if (aside) {
        return (
            <div className="relative min-h-screen grid grid-cols-1 lg:grid-cols-[460px_1fr] bg-[color:var(--canvas)] font-sans selection:bg-[color:var(--accent)] selection:text-white overflow-x-hidden">
                {/* Left: Crisp Plain White Institutional Auth Panel */}
                <div className="relative z-10 flex flex-col justify-between bg-[color:var(--surface)] text-[color:var(--text)] border-b lg:border-b-0 lg:border-r border-[color:var(--border)] px-6 sm:px-10 py-7 lg:py-9">
                    <header className="flex items-center justify-between gap-4">
                        <Link
                            href="/login"
                            className="inline-flex items-center gap-2.5 min-h-[44px] focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-2 rounded-[12px]"
                            aria-label="iTasks"
                        >
                            <img
                                src="/images/icon.svg"
                                alt=""
                                aria-hidden="true"
                                className="h-7 w-auto shrink-0 dark:hidden select-none"
                            />
                            <img
                                src="/images/icon-dark.svg"
                                alt=""
                                aria-hidden="true"
                                className="h-7 w-auto shrink-0 hidden dark:block select-none"
                            />
                            <div className="text-left">
                                <img
                                    src="/images/logo_itasks.png"
                                    alt="iTasks"
                                    className="h-[1.375rem] w-auto dark:hidden select-none"
                                />
                                <img
                                    src="/images/logo_itasks_dark.png"
                                    alt="iTasks"
                                    className="h-[1.375rem] w-auto hidden dark:block select-none"
                                />
                                <span className="text-[0.6875rem] font-mono font-medium text-[color:var(--muted)] block mt-1 leading-none">
                                    CarSU CCIS Institutional Workspace
                                </span>
                            </div>
                        </Link>

                        <div className="lg:hidden">
                            <ThemeToggle />
                        </div>
                    </header>

                    <motion.main
                        variants={surfaceRiseVariant}
                        initial="hidden"
                        animate="visible"
                        className="w-full max-w-[380px] mx-auto my-8 lg:my-auto py-4"
                    >
                        {(title || subtitle) && (
                            <div className="mb-6">
                                {title && (
                                    <h1 className="font-heading text-[1.75rem] font-bold tracking-[-0.03em] text-[color:var(--text)] leading-tight">
                                        {title}
                                    </h1>
                                )}
                                {subtitle && (
                                    <p className="mt-1.5 text-[0.84375rem] text-[color:var(--muted)] leading-relaxed max-w-[46ch]">
                                        {subtitle}
                                    </p>
                                )}
                            </div>
                        )}
                        {children}
                    </motion.main>

                    <footer className="pt-4 border-t border-[color:var(--border)] flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center lg:items-start xl:items-center justify-between gap-1.5 text-[0.71875rem] text-[color:var(--muted)]">
                        <p className="font-semibold text-[color:var(--text)]">
                            College of Computing and Information Sciences
                        </p>
                        <p className="font-mono text-[0.6875rem]">
                            Caraga State University
                        </p>
                    </footer>
                </div>

                {/* Right: Full-Height Architectural Campus Hero */}
                <div className="hidden lg:flex relative flex-col justify-between p-10 xl:p-12 text-white overflow-hidden">
                    {backgroundImage && (
                        <div className="absolute inset-0 z-0 pointer-events-none select-none" aria-hidden="true">
                            <img
                                src={backgroundImage}
                                alt="CarSU Hiraya Building"
                                className="w-full h-full object-cover object-center"
                            />
                            <div className="absolute inset-0 bg-[#0F171E]/62 dark:bg-[#0B1117]/74" />
                        </div>
                    )}

                    <div className="relative z-10 flex items-center justify-between gap-4">
                        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0F171E]/85 border border-white/15 text-[0.6875rem] font-mono font-medium text-slate-100 tracking-wide">
                            <span className="w-2 h-2 rounded-full bg-[#C94A0C]" aria-hidden="true" />
                            <span>Hiraya Campus Hub · Institutional Portal</span>
                        </div>

                        <div className="bg-[#0F171E]/85 rounded-full border border-white/15 p-1">
                            <ThemeToggle darkSurface={true} />
                        </div>
                    </div>

                    <div className="relative z-10 mt-auto pt-12">
                        {aside}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen relative bg-[color:var(--canvas)] text-[color:var(--text)] flex flex-col justify-between py-6 px-4 sm:px-6 lg:px-10 font-sans selection:bg-[color:var(--accent)] selection:text-white overflow-x-hidden">
            {/* Top Bar */}
            <header className="relative z-10 w-full max-w-6xl mx-auto flex items-center justify-between gap-4">
                <Link
                    href="/login"
                    className="inline-flex items-center gap-2.5 min-h-[44px] focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-2 rounded-[12px]"
                    aria-label="iTasks"
                >
                    <img
                        src="/images/icon.svg"
                        alt=""
                        aria-hidden="true"
                        className="h-7 w-auto shrink-0 dark:hidden select-none"
                    />
                    <img
                        src="/images/icon-dark.svg"
                        alt=""
                        aria-hidden="true"
                        className="h-7 w-auto shrink-0 hidden dark:block select-none"
                    />
                    <div className="text-left">
                        <img
                            src="/images/logo_itasks.png"
                            alt="iTasks"
                            className="h-[1.375rem] w-auto dark:hidden select-none"
                        />
                        <img
                            src="/images/logo_itasks_dark.png"
                            alt="iTasks"
                            className="h-[1.375rem] w-auto hidden dark:block select-none"
                        />
                        <span className="text-[0.71875rem] font-mono font-medium text-[color:var(--muted)] block mt-1 leading-none">
                            CarSU CCIS Institutional Event Workspace
                        </span>
                    </div>
                </Link>

                <div className="glass-subtle !rounded-full p-1">
                    <ThemeToggle />
                </div>
            </header>

            {/* Main Stage */}
            <motion.main
                variants={surfaceRiseVariant}
                initial="hidden"
                animate="visible"
                className="relative z-10 w-full max-w-6xl mx-auto my-8"
            >
                <div className="w-full max-w-md mx-auto">
                    {(title || subtitle) && (
                        <div className="mb-5 text-center sm:text-left">
                            {title && (
                                <h1 className="font-heading text-2xl font-bold tracking-[-0.03em] text-[color:var(--text)] leading-tight">
                                    {title}
                                </h1>
                            )}
                            {subtitle && (
                                <p className="mt-1.5 text-sm text-[color:var(--muted)] leading-relaxed">
                                    {subtitle}
                                </p>
                            )}
                        </div>
                    )}

                    <div className="bg-[color:var(--surface)] border border-[color:var(--border)] rounded-[20px] shadow-[var(--glass-shadow)] text-[color:var(--text)] py-7 px-6 sm:px-8">
                        {children}
                    </div>
                </div>
            </motion.main>

            {/* Institutional Footer */}
            <footer className="relative z-10 w-full max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[color:var(--muted)]">
                <p className="font-semibold text-[color:var(--text)]">
                    College of Computing and Information Sciences
                </p>
                <p className="font-mono text-[0.6875rem] text-[color:var(--muted)]">
                    Caraga State University · Hiraya Campus Hub
                </p>
            </footer>
        </div>
    );
};

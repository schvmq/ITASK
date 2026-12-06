import React from 'react';
import { Link } from '@inertiajs/react';
import { CheckSquare } from 'lucide-react';
import { ThemeToggle } from '@/Components/ThemeToggle';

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
    return (
        <div className="min-h-screen relative bg-[color:var(--ink)] text-white flex flex-col justify-between py-6 px-4 sm:px-6 lg:px-10 font-sans selection:bg-[color:var(--accent)] selection:text-white overflow-x-hidden">
            {/* Full-Bleed Architectural Background Layer */}
            {backgroundImage && (
                <div className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden" aria-hidden="true">
                    <img
                        src={backgroundImage}
                        alt=""
                        className="w-full h-full object-cover object-center"
                    />
                    {/* Clean neutral institutional charcoal scrim preserving building facade clarity & WCAG AA contrast */}
                    <div className="absolute inset-0 bg-[#0F171E]/68 dark:bg-[#0B1117]/78" />
                </div>
            )}

            {/* Top Bar */}
            <header className="relative z-10 w-full max-w-6xl mx-auto flex items-center justify-between gap-4">
                <Link
                    href="/login"
                    className="inline-flex items-center gap-3 min-h-[44px] focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-2 rounded-[8px]"
                >
                    <div className="w-9 h-9 rounded-[8px] bg-[color:var(--accent)] flex items-center justify-center text-white shrink-0">
                        <CheckSquare className="w-4 h-4 stroke-[2.2]" />
                    </div>
                    <div className="text-left">
                        <span className="font-heading text-[18px] font-bold tracking-tight text-white block leading-none">
                            ITASK
                        </span>
                        <span className="text-[11.5px] font-medium text-slate-200 block mt-0.5 leading-none">
                            CarSU CCIS Institutional Event Workspace
                        </span>
                    </div>
                </Link>

                <div className="bg-[#0F171E]/85 rounded-[8px] border border-white/20 p-0.5">
                    <ThemeToggle darkSurface={true} />
                </div>
            </header>

            {/* Main Stage */}
            <main className="relative z-10 w-full max-w-6xl mx-auto my-8">
                {aside ? (
                    <div className="grid grid-cols-1 lg:grid-cols-[430px_1fr] items-center lg:items-stretch gap-8 lg:gap-16">
                        {/* Left: Anchored Auth Panel */}
                        <div className="w-full max-w-[430px] mx-auto lg:mx-0 flex flex-col justify-center">
                            <div className="bg-[color:var(--surface)] text-[color:var(--text)] py-7 px-6 sm:px-8 rounded-[12px] border border-[color:var(--border)] shadow-[0_20px_50px_rgba(15,23,30,0.38)]">
                                {(title || subtitle) && (
                                    <div className="mb-6">
                                        {title && (
                                            <h1 className="font-heading text-[24px] font-semibold tracking-[-0.02em] text-[color:var(--text)] leading-tight">
                                                {title}
                                            </h1>
                                        )}
                                        {subtitle && (
                                            <p className="mt-1.5 text-[13.5px] text-[color:var(--muted)] leading-relaxed">
                                                {subtitle}
                                            </p>
                                        )}
                                    </div>
                                )}
                                {children}
                            </div>
                        </div>

                        {/* Right: Editorial Negative-Space Showcase */}
                        <div className="hidden lg:flex flex-col justify-end pb-4 pl-4">
                            {aside}
                        </div>
                    </div>
                ) : (
                    <div className="w-full max-w-md mx-auto">
                        {(title || subtitle) && (
                            <div className="mb-5 text-center sm:text-left">
                                {title && (
                                    <h1
                                        className="font-heading text-[24px] font-bold tracking-tight !text-white leading-tight"
                                        style={{ color: '#FFFFFF' }}
                                    >
                                        {title}
                                    </h1>
                                )}
                                {subtitle && (
                                    <p className="mt-1.5 text-[14px] text-slate-200 leading-relaxed">
                                        {subtitle}
                                    </p>
                                )}
                            </div>
                        )}

                        <div className="bg-[color:var(--surface)] text-[color:var(--text)] py-7 px-6 sm:px-8 rounded-[12px] border border-[color:var(--border)] shadow-[0_18px_40px_rgba(15,23,30,0.36)]">
                            {children}
                        </div>
                    </div>
                )}
            </main>

            {/* Institutional Footer */}
            <footer className="relative z-10 w-full max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-slate-200">
                <p className="font-semibold text-white">
                    College of Computing and Information Sciences
                </p>
                <p className="font-mono text-[11px] text-slate-200">
                    Caraga State University · Hiraya Campus Hub
                </p>
            </footer>
        </div>
    );
};

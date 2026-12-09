import React, { useEffect, useState } from 'react';
import { Sun, Moon, Laptop, Check } from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/Components/ui/dropdown-menu';

export type ThemeOption = 'light' | 'dark' | 'system';

export type FontSizeOption = 'very-small' | 'small' | 'normal' | 'large' | 'very-large';

const VALID_FONT_SIZES: readonly FontSizeOption[] = [
    'very-small',
    'small',
    'normal',
    'large',
    'very-large',
];

export function useFontSizePreference() {
    const [fontSize, setFontSize] = useState<FontSizeOption>(() => {
        if (typeof window === 'undefined') return 'normal';
        try {
            const saved = localStorage.getItem('itask_font_size') as FontSizeOption | null;
            if (saved && VALID_FONT_SIZES.includes(saved)) {
                return saved;
            }
        } catch {
            // ignore localStorage failure
        }
        return 'normal';
    });

    const applyFontSize = (targetSize: FontSizeOption) => {
        try {
            document.documentElement.setAttribute('data-font-size', targetSize);
            setFontSize(targetSize);
            try {
                localStorage.setItem('itask_font_size', targetSize);
                window.dispatchEvent(
                    new CustomEvent('itask-font-size-change', { detail: targetSize })
                );
            } catch {
                // ignore
            }
        } catch {
            // ignore
        }
    };

    useEffect(() => {
        document.documentElement.setAttribute('data-font-size', fontSize);
        const handleSync = (e: Event) => {
            const custom = e as CustomEvent<FontSizeOption>;
            if (custom.detail && VALID_FONT_SIZES.includes(custom.detail)) {
                setFontSize(custom.detail);
            }
        };
        window.addEventListener('itask-font-size-change', handleSync);
        return () => {
            window.removeEventListener('itask-font-size-change', handleSync);
        };
    }, []);

    return { fontSize, applyFontSize };
}

export interface ThemeToggleProps {
    darkSurface?: boolean;
    variant?: 'dropdown' | 'segmented';
}

export function useThemePreference() {
    const [theme, setTheme] = useState<ThemeOption>(() => {
        if (typeof window === 'undefined') return 'system';
        try {
            const saved = localStorage.getItem('itask_theme') as ThemeOption | null;
            if (saved === 'light' || saved === 'dark' || saved === 'system') {
                return saved;
            }
        } catch {
            // ignore localStorage failure
        }
        return 'system';
    });

    const [resolvedDark, setResolvedDark] = useState<boolean>(() => {
        if (typeof window === 'undefined') return false;
        try {
            const current = document.documentElement.getAttribute('data-theme');
            if (current === 'dark') return true;
            if (current === 'light') return false;
            return window.matchMedia('(prefers-color-scheme: dark)').matches;
        } catch {
            return false;
        }
    });

    const applyTheme = (targetTheme: ThemeOption) => {
        try {
            const isDark =
                targetTheme === 'dark' ||
                (targetTheme === 'system' &&
                    window.matchMedia('(prefers-color-scheme: dark)').matches);

            const root = document.documentElement;
            const themeAttr = isDark ? 'dark' : 'light';
            root.setAttribute('data-theme', themeAttr);
            if (isDark) {
                root.classList.add('dark');
            } else {
                root.classList.remove('dark');
            }

            setResolvedDark(isDark);
            setTheme(targetTheme);
            try {
                localStorage.setItem('itask_theme', targetTheme);
                window.dispatchEvent(new CustomEvent('itask-theme-change', { detail: targetTheme }));
            } catch {
                // ignore
            }
        } catch {
            // ignore
        }
    };

    useEffect(() => {
        applyTheme(theme);

        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        const handleChange = () => {
            try {
                const currentSaved = localStorage.getItem('itask_theme');
                if (!currentSaved || currentSaved === 'system') {
                    applyTheme('system');
                }
            } catch {
                // ignore
            }
        };

        const handleSync = (e: Event) => {
            const custom = e as CustomEvent<ThemeOption>;
            if (custom.detail && custom.detail !== theme) {
                setTheme(custom.detail);
            }
        };
        window.addEventListener('itask-theme-change', handleSync);

        if (mediaQuery.addEventListener) {
            mediaQuery.addEventListener('change', handleChange);
            return () => {
                mediaQuery.removeEventListener('change', handleChange);
                window.removeEventListener('itask-theme-change', handleSync);
            };
        } else {
            mediaQuery.addListener(handleChange);
            return () => {
                mediaQuery.removeListener(handleChange);
                window.removeEventListener('itask-theme-change', handleSync);
            };
        }
    }, [theme]);

    return { theme, resolvedDark, applyTheme };
}

export function ThemeToggle({ darkSurface = false, variant = 'dropdown' }: ThemeToggleProps) {
    const { theme, resolvedDark, applyTheme } = useThemePreference();

    if (variant === 'segmented') {
        const options: { value: ThemeOption; label: string; icon: React.ReactNode }[] = [
            { value: 'light', label: 'Light', icon: <Sun className="w-3.5 h-3.5" /> },
            { value: 'dark', label: 'Dark', icon: <Moon className="w-3.5 h-3.5" /> },
            { value: 'system', label: 'System', icon: <Laptop className="w-3.5 h-3.5" /> },
        ];
        return (
            <div
                role="group"
                aria-label="Theme appearance"
                className="inline-flex items-center p-0.5 rounded-lg bg-[color:var(--soft-surface)] border border-[color:var(--border)] gap-0.5"
            >
                {options.map((opt) => {
                    const active = theme === opt.value;
                    return (
                        <button
                            key={opt.value}
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                applyTheme(opt.value);
                            }}
                            title={`${opt.label} mode`}
                            aria-label={`${opt.label} mode`}
                            aria-pressed={active}
                            className={`inline-flex items-center justify-center w-7 h-7 rounded-md transition-colors cursor-pointer ${
                                active
                                    ? 'bg-[color:var(--card)] text-[color:var(--primary)] shadow-xs border border-[color:var(--border)]'
                                    : 'text-[color:var(--muted)] hover:text-[color:var(--text)] border border-transparent'
                            }`}
                        >
                            {opt.icon}
                        </button>
                    );
                })}
            </div>
        );
    }

    const accessibleLabel = resolvedDark
        ? 'Theme settings. Dark mode active. Click to switch theme.'
        : 'Theme settings. Light mode active. Click to switch theme.';

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[8px] transition-colors cursor-pointer relative focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-2 ${
                        darkSurface
                            ? 'text-white hover:bg-white/10'
                            : 'text-[color:var(--text)] hover:bg-[color:var(--soft-surface)]'
                    }`}
                    aria-label={accessibleLabel}
                    title={accessibleLabel}
                >
                    {resolvedDark ? (
                        <Moon className={`w-[18px] h-[18px] stroke-[2px] ${darkSurface ? 'text-white' : 'text-[color:var(--text)]'}`} />
                    ) : (
                        <Sun className={`w-[18px] h-[18px] stroke-[2px] ${darkSurface ? 'text-white' : 'text-[color:var(--text)]'}`} />
                    )}
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                className="w-36 p-1 bg-[color:var(--card)] border border-[color:var(--border)] rounded-[10px] text-[color:var(--text)]"
                style={{ boxShadow: 'none' }}
            >
                <DropdownMenuItem
                    onClick={() => applyTheme('light')}
                    className="flex items-center justify-between text-[0.8125rem] px-2.5 py-1.5 rounded-[6px] text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] cursor-pointer"
                >
                    <span className="flex items-center gap-2">
                        <Sun className="w-[16px] h-[16px] stroke-[2px]" />
                        Light
                    </span>
                    {theme === 'light' && <Check className="w-4 h-4 text-[color:var(--primary)]" />}
                </DropdownMenuItem>
                <DropdownMenuItem
                    onClick={() => applyTheme('dark')}
                    className="flex items-center justify-between text-[0.8125rem] px-2.5 py-1.5 rounded-[6px] text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] cursor-pointer"
                >
                    <span className="flex items-center gap-2">
                        <Moon className="w-[16px] h-[16px] stroke-[2px]" />
                        Dark
                    </span>
                    {theme === 'dark' && <Check className="w-4 h-4 text-[color:var(--primary)]" />}
                </DropdownMenuItem>
                <DropdownMenuItem
                    onClick={() => applyTheme('system')}
                    className="flex items-center justify-between text-[0.8125rem] px-2.5 py-1.5 rounded-[6px] text-[color:var(--text)] hover:bg-[color:var(--soft-surface)] cursor-pointer"
                >
                    <span className="flex items-center gap-2">
                        <Laptop className="w-[16px] h-[16px] stroke-[2px]" />
                        System
                    </span>
                    {theme === 'system' && <Check className="w-4 h-4 text-[color:var(--primary)]" />}
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

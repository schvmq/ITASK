import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { getProgressBarStyles } from '@/lib/progress';
import { DURATION, EASE_OUT } from '@/animations';

export interface StatusProgressBarProps {
    progress: number;
    status?: string;
    isCompleted?: boolean;
    size?: 'xs' | 'sm' | 'md' | 'lg';
    showLabel?: boolean;
    showBadge?: boolean;
    labelText?: string;
    animated?: boolean;
    className?: string;
    ariaLabel?: string;
}

const SIZE_MAP = {
    xs: 'h-1.5',
    sm: 'h-2',
    md: 'h-2.5',
    lg: 'h-3',
};

export const StatusProgressBar: React.FC<StatusProgressBarProps> = ({
    progress,
    status,
    isCompleted = false,
    size = 'md',
    showLabel = false,
    showBadge = false,
    labelText,
    animated = true,
    className = '',
    ariaLabel = 'Task or event completion progress',
}) => {
    const shouldReduceMotion = useReducedMotion();
    const rawVal = Math.round(Number(progress) || 0);
    const clampedProgress = Math.max(0, Math.min(100, rawVal));
    const effectiveDone = isCompleted || clampedProgress >= 100 || (status || '').toLowerCase() === 'completed';
    const styles = getProgressBarStyles(clampedProgress, effectiveDone, status);
    const ratio = clampedProgress / 100;
    const sizeClass = SIZE_MAP[size] || SIZE_MAP.md;

    return (
        <div className={`space-y-1.5 w-full ${className}`}>
            {(showLabel || showBadge) && (
                <div className="flex items-center justify-between gap-2 text-[0.8125rem]">
                    {showLabel && (
                        <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                            {labelText ?? (effectiveDone ? 'Complete' : `${clampedProgress}% complete`)}
                        </span>
                    )}
                    {showBadge && (
                        <span
                            className={`px-2.5 py-0.5 rounded-[6px] font-semibold text-xs border shrink-0 ${styles.badgeBg} ${styles.badgeText} ${styles.badgeBorder}`}
                        >
                            {clampedProgress}%
                        </span>
                    )}
                </div>
            )}

            <div
                className={`w-full rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden relative ${sizeClass}`}
                role="progressbar"
                aria-valuenow={clampedProgress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={ariaLabel}
            >
                {animated && !shouldReduceMotion ? (
                    <motion.div
                        className={`h-full w-full rounded-full transition-colors duration-300 ${styles.barFill}`}
                        style={{ transformOrigin: 'left center' }}
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: ratio }}
                        transition={{ duration: DURATION.progress, ease: EASE_OUT }}
                    />
                ) : (
                    <div
                        className={`h-full w-full rounded-full transition-[transform,background-color] duration-200 ${styles.barFill}`}
                        style={{
                            transformOrigin: 'left center',
                            transform: `scaleX(${ratio})`,
                        }}
                    />
                )}
            </div>
        </div>
    );
};

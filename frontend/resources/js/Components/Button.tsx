import React, { forwardRef } from 'react';
import { AnimatePresence, motion, HTMLMotionProps } from 'motion/react';
import { ButtonVariant, ButtonSize } from '@/types';
import { LoaderGooeyBlobs } from '@/Components/ui/loaders-gooey-blobs';
import { DURATION, EASE_OUT } from '@/animations';

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
    variant?: ButtonVariant;
    size?: ButtonSize;
    isLoading?: boolean;
    leftIcon?: React.ReactNode;
    rightIcon?: React.ReactNode;
    children?: React.ReactNode;
}

const variantStyles: Record<ButtonVariant, string> = {
    primary:
        'bg-[color:var(--primary-btn)] hover:bg-[color:var(--primary-btn-hover)] text-[color:var(--primary-btn-text)] font-semibold border border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.42),0_10px_24px_rgba(255,90,54,0.22)]',
    secondary:
        'glass-subtle !rounded-full hover:bg-[color:var(--glass-bg-strong)] text-[color:var(--text)] font-medium',
    outline:
        'bg-transparent hover:bg-[color:var(--glass-bg-subtle)] text-[color:var(--text)] border border-[color:var(--border-strong)] font-medium',
    danger:
        'bg-[color:var(--status-danger)] hover:opacity-90 text-white font-semibold border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]',
    ghost:
        'bg-transparent hover:bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-transparent font-medium',
};

const sizeStyles: Record<ButtonSize, string> = {
    sm: 'text-xs px-4 py-2 min-h-[40px] rounded-full gap-1.5',
    md: 'text-sm px-5 py-2.5 min-h-[44px] rounded-full gap-2',
    lg: 'text-[0.9375rem] px-6 py-3 min-h-[48px] rounded-full gap-2.5',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
    (
        {
            variant = 'primary',
            size = 'md',
            isLoading = false,
            disabled = false,
            leftIcon,
            rightIcon,
            children,
            className = '',
            whileHover,
            whileTap,
            ...props
        },
        ref
    ) => {
        const isDisabled = disabled || isLoading;
        const defaultTap = !isDisabled ? { scale: 0.97 } : undefined;
        const loaderColor =
            variant === 'primary'
                ? '#16130F'
                : variant === 'danger'
                  ? '#FFFFFF'
                  : '#FF5A36';

        return (
            <motion.button
                ref={ref}
                disabled={isDisabled}
                aria-busy={isLoading ? true : undefined}
                whileHover={whileHover}
                whileTap={whileTap !== undefined ? whileTap : defaultTap}
                transition={{ duration: DURATION.fast, ease: EASE_OUT }}
                className={`inline-flex items-center justify-center transition-colors duration-150 select-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2 ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
                {...props}
            >
                <AnimatePresence mode="wait" initial={false}>
                    {isLoading ? (
                        <motion.span
                            key="btn-loading"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.2, ease: 'easeOut' }}
                            className="inline-flex items-center justify-center"
                        >
                            <LoaderGooeyBlobs size={8} color={loaderColor} />
                            <span className="sr-only">Loading</span>
                        </motion.span>
                    ) : (
                        <motion.span
                            key="btn-label"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.2, ease: 'easeOut' }}
                            className="inline-flex items-center justify-center gap-2"
                        >
                            {leftIcon && (
                                <span className="inline-flex shrink-0 items-center justify-center">
                                    {leftIcon}
                                </span>
                            )}
                            {typeof children === 'string' ? <span>{children}</span> : children}
                            {rightIcon && (
                                <span className="inline-flex shrink-0 items-center justify-center">
                                    {rightIcon}
                                </span>
                            )}
                        </motion.span>
                    )}
                </AnimatePresence>
            </motion.button>
        );
    }
);

Button.displayName = 'Button';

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
        'bg-[color:var(--primary-btn)] hover:bg-[color:var(--primary-btn-hover)] text-[color:var(--primary-btn-text)] font-semibold border border-transparent shadow-[var(--shadow-xs)]',
    secondary:
        'bg-[color:var(--surface)] hover:bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] hover:border-[color:var(--border-strong)] font-medium shadow-[var(--shadow-2xs)]',
    outline:
        'bg-[color:var(--surface)] hover:bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] hover:border-[color:var(--border-strong)] font-medium',
    danger:
        'bg-[color:var(--status-danger)] hover:opacity-90 text-white font-semibold border border-transparent shadow-[var(--shadow-xs)]',
    ghost:
        'bg-transparent hover:bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-transparent font-medium',
};

const sizeStyles: Record<ButtonSize, string> = {
    sm: 'text-xs px-3.5 py-2 min-h-[38px] rounded-[10px] gap-1.5',
    md: 'text-sm px-4 py-2 min-h-[42px] rounded-[10px] gap-2',
    lg: 'text-[0.9375rem] px-5 py-2.5 min-h-[46px] rounded-[12px] gap-2.5',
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
            variant === 'primary' || variant === 'danger' ? '#FFFFFF' : '#C94A0C';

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
                            <LoaderGooeyBlobs size={7} color={loaderColor} />
                            <span className="sr-only">Loading</span>
                        </motion.span>
                    ) : (
                        <motion.span
                            key="btn-label"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.2, ease: 'easeOut' }}
                            className="inline-flex items-center justify-center gap-1.5"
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

import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { motion } from 'motion/react';

import { cn } from '@/lib/utils';
import { DURATION, EASE_OUT } from '@/animations';

const buttonVariants = cva(
    'inline-flex shrink-0 items-center justify-center gap-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*="size-"])]:size-4 cursor-pointer',
    {
        variants: {
            variant: {
                default:
                    'bg-primary text-primary-foreground font-semibold border border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.42),0_10px_24px_rgba(255,90,54,0.22)] hover:bg-[color:var(--primary-btn-hover)]',
                destructive:
                    'bg-destructive text-white font-semibold border border-white/15 hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40',
                outline:
                    'border border-[color:var(--border-strong)] bg-transparent text-foreground hover:bg-[color:var(--glass-bg-subtle)]',
                secondary:
                    'glass-subtle !rounded-full text-foreground hover:bg-[color:var(--glass-bg-strong)]',
                ghost:
                    'hover:bg-[color:var(--soft-surface)] text-foreground',
                link: 'text-[color:var(--accent-text)] underline-offset-4 hover:underline',
            },
            size: {
                default: 'h-9 px-4 py-2 has-[>svg]:px-3',
                xs: 'h-6 gap-1 px-2.5 text-xs has-[>svg]:px-1.5 [&_svg:not([class*="size-"])]:size-3',
                sm: 'h-8 gap-1.5 px-3.5 has-[>svg]:px-2.5',
                lg: 'h-10 px-6 has-[>svg]:px-4',
                icon: 'size-9',
                'icon-xs': 'size-6 [&_svg:not([class*="size-"])]:size-3',
                'icon-sm': 'size-8',
                'icon-lg': 'size-10',
            },
        },
        defaultVariants: {
            variant: 'default',
            size: 'default',
        },
    }
);

export interface ButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement>,
        VariantProps<typeof buttonVariants> {
    asChild?: boolean;
}

function Button({
    className,
    variant = 'default',
    size = 'default',
    asChild = false,
    disabled,
    ...props
}: ButtonProps) {
    if (asChild) {
        return (
            <Slot
                data-slot="button"
                data-variant={variant}
                data-size={size}
                className={cn(buttonVariants({ variant, size, className }))}
                {...props}
            />
        );
    }

    const defaultTap = !disabled ? { scale: 0.97 } : undefined;

    return (
        <motion.button
            data-slot="button"
            data-variant={variant}
            data-size={size}
            disabled={disabled}
            whileTap={defaultTap}
            transition={{ duration: DURATION.fast, ease: EASE_OUT }}
            className={cn(buttonVariants({ variant, size, className }))}
            {...(props as any)}
        />
    );
}

export { Button, buttonVariants };

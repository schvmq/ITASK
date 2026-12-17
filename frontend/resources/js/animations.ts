import type { Variants } from 'motion/react';

export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export const DURATION = {
    fast: 0.15,
    overlay: 0.2,
    enter: 0.28,
    progress: 0.32,
} as const;

// Container variant for staggered child reveals
export const staggerContainer: Variants = {
    hidden: { opacity: 0 },
    visible: {
        opacity: 1,
        transition: {
            staggerChildren: 0.04,
            delayChildren: 0.02,
        },
    },
};

// Card entrance variant (gentle upward glide into view)
export const cardVariant: Variants = {
    hidden: { opacity: 0, y: 8 },
    visible: {
        opacity: 1,
        y: 0,
        transition: {
            duration: DURATION.enter,
            ease: EASE_OUT,
        },
    },
};

// Row item variant for lists and checklists
export const rowVariant: Variants = {
    hidden: { opacity: 0, y: 6 },
    visible: {
        opacity: 1,
        y: 0,
        transition: {
            duration: DURATION.overlay,
            ease: EASE_OUT,
        },
    },
    exit: {
        opacity: 0,
        y: -4,
        transition: {
            duration: DURATION.fast,
            ease: EASE_OUT,
        },
    },
};

// Subtle fade+scale reveal for badges and numbers
export const badgePopVariant: Variants = {
    hidden: { scale: 0.96, opacity: 0 },
    visible: {
        scale: 1,
        opacity: 1,
        transition: {
            duration: DURATION.fast,
            ease: EASE_OUT,
        },
    },
};

export const modalOverlayVariant: Variants = {
    hidden: { opacity: 0 },
    visible: {
        opacity: 1,
        transition: { duration: DURATION.fast, ease: EASE_OUT },
    },
    exit: {
        opacity: 0,
        transition: { duration: DURATION.fast, ease: EASE_OUT },
    },
};

export const modalPanelVariant: Variants = {
    hidden: { opacity: 0, scale: 0.97, y: 6 },
    visible: {
        opacity: 1,
        scale: 1,
        y: 0,
        transition: { duration: DURATION.overlay, ease: EASE_OUT },
    },
    exit: {
        opacity: 0,
        scale: 0.98,
        y: 4,
        transition: { duration: DURATION.fast, ease: EASE_OUT },
    },
};

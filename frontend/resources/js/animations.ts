import type { Transition, Variants } from 'motion/react';

export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export const SPRING_UI: Transition = {
    type: 'spring',
    stiffness: 260,
    damping: 26,
};

export const FADE_EASE: Transition = {
    duration: 0.25,
    ease: 'easeOut',
};

export const DURATION = {
    fast: 0.18,
    overlay: 0.25,
    enter: 0.32,
    progress: 0.35,
} as const;

// Orchestrated single entrance per page (60-80ms stagger)
export const staggerContainer: Variants = {
    hidden: { opacity: 0 },
    visible: {
        opacity: 1,
        transition: {
            staggerChildren: 0.07,
            delayChildren: 0.02,
        },
    },
};

// Surface entrance: fade + rise 12px (transform + opacity only)
export const surfaceRiseVariant: Variants = {
    hidden: { opacity: 0, y: 12 },
    visible: {
        opacity: 1,
        y: 0,
        transition: {
            duration: DURATION.enter,
            ease: 'easeOut',
        },
    },
};

// Alias preserved for existing callers
export const cardVariant: Variants = surfaceRiseVariant;

export const rowVariant: Variants = {
    hidden: { opacity: 0, y: 8 },
    visible: {
        opacity: 1,
        y: 0,
        transition: {
            duration: DURATION.overlay,
            ease: 'easeOut',
        },
    },
    exit: {
        opacity: 0,
        y: -4,
        transition: {
            duration: DURATION.fast,
            ease: 'easeOut',
        },
    },
};

export const badgePopVariant: Variants = {
    hidden: { scale: 0.96, opacity: 0 },
    visible: {
        scale: 1,
        opacity: 1,
        transition: {
            duration: DURATION.fast,
            ease: 'easeOut',
        },
    },
};

export const modalOverlayVariant: Variants = {
    hidden: { opacity: 0 },
    visible: {
        opacity: 1,
        transition: { duration: 0.2, ease: 'easeOut' },
    },
    exit: {
        opacity: 0,
        transition: { duration: 0.18, ease: 'easeOut' },
    },
};

export const modalPanelVariant: Variants = {
    hidden: { opacity: 0, scale: 0.96 },
    visible: {
        opacity: 1,
        scale: 1,
        transition: { duration: 0.24, ease: 'easeOut' },
    },
    exit: {
        opacity: 0,
        scale: 0.96,
        transition: { duration: 0.18, ease: 'easeOut' },
    },
};

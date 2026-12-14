import React, { useLayoutEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { SPRING_UI } from '@/animations';

interface IndicatorRect {
    left: number;
    top: number;
    width: number;
    height: number;
}

// Module-level memory keyed by group id so cross-page nav bars slide horizontally from previous tab
const lastRectByKey = new Map<string, IndicatorRect>();

/**
 * Scroll-locked sliding pill/underline indicator.
 *
 * Uses strictly local offsetLeft/offsetTop/offsetWidth/offsetHeight relative to the
 * immediate `position: relative` container — completely immune to Motion `layoutId`
 * viewport-scroll projection glitches where pills fly across the screen when scrolled.
 */
export function useSlidingIndicator<T extends HTMLElement = HTMLDivElement>(
    activeKey: string | number | null | undefined,
    persistKey?: string
) {
    const containerRef = useRef<T | null>(null);
    const [rect, setRect] = useState<IndicatorRect | null>(null);
    const [fromRect] = useState<IndicatorRect | null>(() =>
        persistKey ? (lastRectByKey.get(persistKey) ?? null) : null
    );

    useLayoutEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        const measure = () => {
            const activeEl = container.querySelector<HTMLElement>(
                '[data-pill-active="true"]'
            );
            if (!activeEl) {
                setRect(null);
                return;
            }
            const nextRect: IndicatorRect = {
                left: activeEl.offsetLeft,
                top: activeEl.offsetTop,
                width: activeEl.offsetWidth,
                height: activeEl.offsetHeight,
            };
            if (persistKey) {
                lastRectByKey.set(persistKey, nextRect);
            }
            setRect((prev) => {
                if (
                    prev &&
                    prev.left === nextRect.left &&
                    prev.top === nextRect.top &&
                    prev.width === nextRect.width &&
                    prev.height === nextRect.height
                ) {
                    return prev;
                }
                return nextRect;
            });
        };

        measure();

        if (typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(measure);
        ro.observe(container);
        return () => ro.disconnect();
    }, [activeKey, persistKey]);

    return { containerRef, rect, fromRect };
}

interface SlidingIndicatorProps {
    rect: IndicatorRect | null;
    fromRect?: IndicatorRect | null;
    className?: string;
    variant?: 'pill' | 'underline';
}

export const SlidingIndicator: React.FC<SlidingIndicatorProps> = ({
    rect,
    fromRect,
    className = 'rounded-full bg-[#0F171E] dark:bg-[#F3F4F6]',
    variant = 'pill',
}) => {
    const prefersReducedMotion = useReducedMotion();
    if (!rect || rect.width <= 0) return null;

    if (variant === 'underline') {
        const initialX = fromRect ? fromRect.left : rect.left;
        const initialW = fromRect ? fromRect.width : rect.width;
        return (
            <motion.span
                aria-hidden="true"
                initial={
                    prefersReducedMotion
                        ? false
                        : { x: initialX, width: initialW }
                }
                animate={{ x: rect.left, width: rect.width }}
                transition={prefersReducedMotion ? { duration: 0 } : SPRING_UI}
                className={`pointer-events-none absolute left-0 bottom-0 h-[2px] rounded-full ${className}`}
            />
        );
    }

    const initialX = fromRect ? fromRect.left : rect.left;
    const initialY = fromRect ? fromRect.top : rect.top;
    const initialW = fromRect ? fromRect.width : rect.width;
    const initialH = fromRect ? fromRect.height : rect.height;

    return (
        <motion.span
            aria-hidden="true"
            initial={
                prefersReducedMotion
                    ? false
                    : {
                          x: initialX,
                          y: initialY,
                          width: initialW,
                          height: initialH,
                      }
            }
            animate={{
                x: rect.left,
                y: rect.top,
                width: rect.width,
                height: rect.height,
            }}
            transition={prefersReducedMotion ? { duration: 0 } : SPRING_UI}
            className={`pointer-events-none absolute top-0 left-0 ${className}`}
        />
    );
};

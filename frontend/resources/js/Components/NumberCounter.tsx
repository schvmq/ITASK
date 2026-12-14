import React, { useEffect, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'motion/react';

interface NumberCounterProps {
    value: number;
    durationMs?: number;
    className?: string;
    suffix?: string;
}

export function NumberCounter({
    value,
    durationMs = 420,
    className = '',
    suffix = '',
}: NumberCounterProps) {
    const ref = useRef<HTMLSpanElement>(null);
    const isInView = useInView(ref, { once: true, amount: 'some' });
    const prefersReducedMotion = useReducedMotion();
    const hasAnimatedRef = useRef(false);
    const [displayValue, setDisplayValue] = useState(prefersReducedMotion ? value : 0);

    useEffect(() => {
        if (prefersReducedMotion) {
            hasAnimatedRef.current = true;
            setDisplayValue(value);
            return;
        }
        if (!isInView) return;

        // Count up once on first view; subsequent updates snap cleanly without replaying from 0
        if (hasAnimatedRef.current) {
            setDisplayValue(value);
            return;
        }

        hasAnimatedRef.current = true;
        let startTimestamp: number | null = null;
        let animationFrameId = 0;

        const step = (timestamp: number) => {
            if (!startTimestamp) startTimestamp = timestamp;
            const progress = Math.min((timestamp - startTimestamp) / durationMs, 1);
            const easeOutCubic = 1 - Math.pow(1 - progress, 3);
            setDisplayValue(Math.round(value * easeOutCubic));

            if (progress < 1) {
                animationFrameId = window.requestAnimationFrame(step);
            } else {
                setDisplayValue(value);
            }
        };

        animationFrameId = window.requestAnimationFrame(step);
        return () => window.cancelAnimationFrame(animationFrameId);
    }, [isInView, value, durationMs, prefersReducedMotion]);

    return (
        <span ref={ref} className={`tabular-nums font-mono ${className}`}>
            {displayValue}
            {suffix}
        </span>
    );
}

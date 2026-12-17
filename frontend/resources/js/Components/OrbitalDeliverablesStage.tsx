import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Link } from '@inertiajs/react';
import {
    AnimatePresence,
    motion,
    useMotionTemplate,
    useMotionValue,
    useReducedMotion,
    useSpring,
    useTransform,
} from 'motion/react';
import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react';
import { NumberCounter } from '@/Components/NumberCounter';
import { SPRING_UI } from '@/animations';

export interface OrbitalDeliverableItem {
    id: string;
    title: string;
    projectTitle: string;
    meta: string;
    kind: 'deliverable' | 'task' | 'event';
    isOverdue?: boolean;
    isToday?: boolean;
    onClick: () => void;
}

interface OrbitalDeliverablesStageProps {
    dueTodayCount: number;
    items: OrbitalDeliverableItem[];
}

function truncateText(text: string, maxChars = 32): string {
    const clean = (text || '').trim();
    if (clean.length <= maxChars) return clean;
    return `${clean.slice(0, maxChars - 1).trimEnd()}…`;
}

export function OrbitalDeliverablesStage({
    dueTodayCount,
    items,
}: OrbitalDeliverablesStageProps) {
    const prefersReducedMotion = useReducedMotion();
    const [isHovered, setIsHovered] = useState(false);
    const [isCirclePointerActive, setIsCirclePointerActive] = useState(false);
    const [isPinnedOpen, setIsPinnedOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const activeIndexRef = useRef(0);
    const lastWheelTimeRef = useRef(0);
    const targetScrollTopRef = useRef(0);
    const virtualScrollTopRef = useRef(0);
    const scrollVelocityRef = useRef(0);
    const isAnimatingScrollRef = useRef(false);
    const isSnapSettlingRef = useRef(false);
    const glideRafRef = useRef<number | null>(null);
    const glideLastFrameRef = useRef<number>(0);
    const snapTimerRef = useRef<number | null>(null);
    const closeTimerRef = useRef<number | null>(null);
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);
    const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
    const rafRef = useRef<number | null>(null);

    const [scrollState, setScrollState] = useState({
        scrollTop: 0,
        clientHeight: 352,
    });

    const isExpanded = isHovered || isPinnedOpen;

    const clearCloseTimer = useCallback(() => {
        if (closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
    }, []);

    // GPU-driven cursor-follow gradient coordinates (0..100%) on the orbital circle
    const pointerX = useMotionValue(50);
    const pointerY = useMotionValue(50);
    const smoothPointerX = useSpring(pointerX, { stiffness: 260, damping: 26, mass: 0.4 });
    const smoothPointerY = useSpring(pointerY, { stiffness: 260, damping: 26, mass: 0.4 });
    const coreParallaxX = useTransform(smoothPointerX, [0, 100], [-3.5, 3.5]);
    const coreParallaxY = useTransform(smoothPointerY, [0, 100], [-3.5, 3.5]);

    const coreOrbRef = useRef<HTMLSpanElement | null>(null);
    const coreCursorGradient = useMotionTemplate`radial-gradient(circle 92px at ${smoothPointerX}% ${smoothPointerY}%, rgba(255, 236, 212, 0.72) 0%, rgba(255, 152, 82, 0.42) 40%, rgba(201, 74, 12, 0) 76%)`;

    const handleCirclePointerMove = useCallback(
        (e: React.MouseEvent<HTMLDivElement>) => {
            // Ensure hover recovers cleanly even if pointer entered while a menu was dismissing
            clearCloseTimer();
            setIsHovered(true);
            setIsCirclePointerActive(true);
            if (prefersReducedMotion) return;
            const targetEl = coreOrbRef.current ?? e.currentTarget;
            const rect = targetEl.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            const pctX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
            const pctY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
            pointerX.set(pctX);
            pointerY.set(pctY);
        },
        [clearCloseTimer, prefersReducedMotion, pointerX, pointerY]
    );

    const handleCircleEnter = useCallback(
        (e: React.MouseEvent<HTMLDivElement>) => {
            setIsCirclePointerActive(true);
            handleCirclePointerMove(e);
            clearCloseTimer();
            setIsHovered(true);
        },
        [clearCloseTimer, handleCirclePointerMove]
    );

    const handleCircleLeave = useCallback(() => {
        setIsCirclePointerActive(false);
        pointerX.set(50);
        pointerY.set(50);
        clearCloseTimer();
        closeTimerRef.current = window.setTimeout(() => {
            setIsHovered(false);
        }, 260);
    }, [clearCloseTimer, pointerX, pointerY]);

    const handleTriggerEnter = useCallback(() => {
        clearCloseTimer();
        setIsHovered(true);
    }, [clearCloseTimer]);

    const handleTriggerLeave = useCallback(() => {
        clearCloseTimer();
        closeTimerRef.current = window.setTimeout(() => {
            setIsHovered(false);
        }, 260);
    }, [clearCloseTimer]);

    const stopGlide = useCallback(() => {
        if (glideRafRef.current !== null) {
            window.cancelAnimationFrame(glideRafRef.current);
            glideRafRef.current = null;
        }
        isAnimatingScrollRef.current = false;
        isSnapSettlingRef.current = false;
        scrollVelocityRef.current = 0;
    }, []);

    const clearSnapTimer = useCallback(() => {
        if (snapTimerRef.current !== null) {
            window.clearTimeout(snapTimerRef.current);
            snapTimerRef.current = null;
        }
    }, []);

    useEffect(() => {
        return () => {
            clearCloseTimer();
            clearSnapTimer();
            stopGlide();
            if (rafRef.current !== null) {
                window.cancelAnimationFrame(rafRef.current);
            }
        };
    }, [clearCloseTimer, clearSnapTimer, stopGlide]);

    const getCardScrollTop = useCallback((idx: number): number => {
        const container = scrollContainerRef.current;
        const node = itemRefs.current[idx];
        if (!container || !node) return 0;
        const raw = node.offsetTop + node.offsetHeight / 2 - container.clientHeight / 2;
        const maxNative = Math.max(0, container.scrollHeight - container.clientHeight);
        return Math.max(0, Math.min(maxNative, raw));
    }, []);

    const getNearestCardIndex = useCallback(
        (scrollTop: number): number => {
            const container = scrollContainerRef.current;
            if (!container || items.length === 0) return 0;
            const viewCenter = scrollTop + (container.clientHeight || 352) / 2;
            let closestIdx = 0;
            let closestDist = Infinity;
            for (let idx = 0; idx < items.length; idx++) {
                const node = itemRefs.current[idx];
                if (!node) continue;
                const center = node.offsetTop + node.offsetHeight / 2;
                const d = Math.abs(center - viewCenter);
                if (d < closestDist) {
                    closestDist = d;
                    closestIdx = idx;
                }
            }
            return closestIdx;
        },
        [items.length]
    );

    const measureScroll = useCallback(
        (overrideScrollTop?: number) => {
            const el = scrollContainerRef.current;
            if (!el) return;
            const scrollTop = overrideScrollTop ?? el.scrollTop;
            const clientHeight = el.clientHeight || 352;
            const closestIdx = getNearestCardIndex(scrollTop);

            activeIndexRef.current = closestIdx;
            setActiveIndex(closestIdx);
            setScrollState({ scrollTop, clientHeight });
        },
        [getNearestCardIndex]
    );

    const startSmoothGlide = useCallback(
        (isSnap = false) => {
            const container = scrollContainerRef.current;
            if (!container) return;

            if (prefersReducedMotion) {
                stopGlide();
                virtualScrollTopRef.current = targetScrollTopRef.current;
                container.scrollTop = targetScrollTopRef.current;
                measureScroll(targetScrollTopRef.current);
                return;
            }

            isSnapSettlingRef.current = isSnap;
            if (isAnimatingScrollRef.current) return;

            virtualScrollTopRef.current = container.scrollTop;
            isAnimatingScrollRef.current = true;
            glideLastFrameRef.current = performance.now();

            const step = (now: number) => {
                const el = scrollContainerRef.current;
                if (!el) {
                    stopGlide();
                    return;
                }

                const frameDt = Math.min(0.05, Math.max(0.001, (now - glideLastFrameRef.current) / 1000));
                glideLastFrameRef.current = now;

                const maxNative = Math.max(0, el.scrollHeight - el.clientHeight);
                const target = targetScrollTopRef.current;

                // Damped harmonic spring physics:
                // - Fast glide: lively, responsive follow (zeta ~ 0.80)
                // - Snap settle: subtle elastic recoil (~9% overshoot, zeta ~ 0.60) that settles dead-center
                const tension = isSnapSettlingRef.current ? 240 : 260;
                const friction = isSnapSettlingRef.current ? 18.5 : 26;

                // Sub-step integration for rock-solid spring stability across 60Hz–144Hz monitors
                const subSteps = frameDt > 0.018 ? 2 : 1;
                const dt = frameDt / subSteps;

                let pos = virtualScrollTopRef.current;
                let vel = scrollVelocityRef.current;

                for (let s = 0; s < subSteps; s++) {
                    const disp = target - pos;
                    const acc = tension * disp - friction * vel;
                    vel += acc * dt;
                    pos += vel * dt;

                    if (pos < 0) {
                        pos = 0;
                        if (vel < 0) vel = -vel * 0.2;
                    } else if (pos > maxNative) {
                        pos = maxNative;
                        if (vel > 0) vel = -vel * 0.2;
                    }
                }

                virtualScrollTopRef.current = pos;
                scrollVelocityRef.current = vel;

                if (Math.abs(target - pos) < 0.35 && Math.abs(vel) < 3) {
                    virtualScrollTopRef.current = target;
                    el.scrollTop = target;
                    measureScroll(target);
                    stopGlide();
                    return;
                }

                el.scrollTop = pos;
                measureScroll(pos);

                glideRafRef.current = window.requestAnimationFrame(step);
            };

            glideRafRef.current = window.requestAnimationFrame(step);
        },
        [measureScroll, prefersReducedMotion, stopGlide]
    );

    const scheduleSettleSnap = useCallback(
        (delayMs = 140) => {
            clearSnapTimer();
            snapTimerRef.current = window.setTimeout(() => {
                const container = scrollContainerRef.current;
                if (!container || items.length <= 1) return;
                const referenceTop = isAnimatingScrollRef.current
                    ? targetScrollTopRef.current
                    : container.scrollTop;
                const nearestIdx = getNearestCardIndex(referenceTop);
                const snapTop = getCardScrollTop(nearestIdx);
                targetScrollTopRef.current = snapTop;
                if (Math.abs(container.scrollTop - snapTop) > 0.5) {
                    startSmoothGlide(true);
                } else {
                    measureScroll();
                }
            }, delayMs);
        },
        [clearSnapTimer, getCardScrollTop, getNearestCardIndex, items.length, measureScroll, startSmoothGlide]
    );

    const handleScroll = useCallback(() => {
        if (isAnimatingScrollRef.current) return;
        const container = scrollContainerRef.current;
        if (container) {
            targetScrollTopRef.current = container.scrollTop;
            virtualScrollTopRef.current = container.scrollTop;
        }
        if (rafRef.current !== null) {
            window.cancelAnimationFrame(rafRef.current);
        }
        rafRef.current = window.requestAnimationFrame(() => measureScroll());
        scheduleSettleSnap(165);
    }, [measureScroll, scheduleSettleSnap]);

    const scrollToIndex = useCallback(
        (targetIndex: number) => {
            const clamped = Math.max(0, Math.min(items.length - 1, targetIndex));
            const container = scrollContainerRef.current;
            if (!container || !itemRefs.current[clamped]) return;
            clearSnapTimer();
            activeIndexRef.current = clamped;
            setActiveIndex(clamped);
            targetScrollTopRef.current = getCardScrollTop(clamped);
            startSmoothGlide(true);
        },
        [clearSnapTimer, getCardScrollTop, items.length, startSmoothGlide]
    );

    // Velocity-aware smooth wheel scrolling:
    // - Slow / deliberate mouse clicks step smoothly 1 card at a time & settle centered
    // - Fast mouse wheel spins or trackpad swipes glide fluidly across multiple cards, then snap gently on pause
    useEffect(() => {
        if (!isExpanded || items.length <= 1) return;
        const container = scrollContainerRef.current;
        if (!container) return;

        const onWheel = (e: WheelEvent) => {
            if (Math.abs(e.deltaY) < 0.5) return;
            e.preventDefault();

            const now = performance.now();
            const gap = now - lastWheelTimeRef.current;
            lastWheelTimeRef.current = now;

            const minTop = getCardScrollTop(0);
            const maxTop = getCardScrollTop(items.length - 1);

            const firstNode = itemRefs.current[0];
            const secondNode = itemRefs.current[1];
            const cardStep =
                firstNode && secondNode
                    ? Math.max(56, Math.abs(secondNode.offsetTop - firstNode.offsetTop))
                    : 74;

            if (!isAnimatingScrollRef.current) {
                targetScrollTopRef.current = container.scrollTop;
            }

            const isDiscreteMouseWheel = e.deltaMode !== 0 || Math.abs(e.deltaY) >= 48;

            if (isDiscreteMouseWheel) {
                const direction = e.deltaY > 0 ? 1 : -1;
                if (gap > 115) {
                    // Careful slow scroll: advance cleanly by exactly 1 card center (never skips)
                    const currentIdx = getNearestCardIndex(targetScrollTopRef.current);
                    const nextIdx = Math.max(0, Math.min(items.length - 1, currentIdx + direction));
                    targetScrollTopRef.current = getCardScrollTop(nextIdx);
                    if (nextIdx === currentIdx) {
                        // Gentle boundary recoil nudge when already at top/bottom card
                        scrollVelocityRef.current = direction * 150;
                    }
                    clearSnapTimer();
                    startSmoothGlide(true);
                    return;
                }
                // Fast wheel spin: continuous fluid acceleration with no dropped clicks
                const boost = gap < 55 ? 1.55 : 1.15;
                targetScrollTopRef.current = Math.max(
                    minTop,
                    Math.min(maxTop, targetScrollTopRef.current + direction * cardStep * boost)
                );
                startSmoothGlide(false);
                scheduleSettleSnap(135);
                return;
            }

            // Smooth trackpad / precision wheel: fluid direct glide + soft center snap on rest
            targetScrollTopRef.current = Math.max(
                minTop,
                Math.min(maxTop, targetScrollTopRef.current + e.deltaY * 1.05)
            );
            startSmoothGlide(false);
            scheduleSettleSnap(145);
        };

        container.addEventListener('wheel', onWheel, { passive: false });
        return () => container.removeEventListener('wheel', onWheel);
    }, [
        clearSnapTimer,
        getCardScrollTop,
        getNearestCardIndex,
        isExpanded,
        items.length,
        scheduleSettleSnap,
        startSmoothGlide,
    ]);

    useEffect(() => {
        if (!isExpanded) {
            clearSnapTimer();
            stopGlide();
            return;
        }
        const id = window.requestAnimationFrame(() => {
            // Center first card cleanly when expanding
            if (scrollContainerRef.current && itemRefs.current[0]) {
                const container = scrollContainerRef.current;
                const firstTop = getCardScrollTop(0);
                container.scrollTop = firstTop;
                targetScrollTopRef.current = firstTop;
                virtualScrollTopRef.current = firstTop;
            }
            measureScroll();
        });
        const el = scrollContainerRef.current;
        if (!el || typeof ResizeObserver === 'undefined') {
            return () => window.cancelAnimationFrame(id);
        }
        const ro = new ResizeObserver(() => measureScroll());
        ro.observe(el);
        return () => {
            window.cancelAnimationFrame(id);
            ro.disconnect();
        };
    }, [clearSnapTimer, getCardScrollTop, isExpanded, items.length, measureScroll, stopGlide]);

    return (
        <div className="relative w-full min-h-[26rem] sm:min-h-[28.5rem] flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-3 px-1 sm:px-2 py-3 select-none">
            {/* ── Center (Idle) / Left-Shifted (Expanded) Orbital Focal Circle ── */}
            <motion.div
                layout={!prefersReducedMotion}
                transition={SPRING_UI}
                className={`relative flex flex-col items-center justify-center shrink-0 ${
                    isExpanded ? 'sm:w-[17rem]' : 'w-full sm:w-[24rem]'
                }`}
            >
                <div className="relative flex items-center justify-center w-[19.5rem] h-[19.5rem] sm:w-[23rem] sm:h-[23rem]">
                    {/* Animated Concentric Orbital SVG with Spin-to-Settle Entrance */}
                    <motion.div
                        aria-hidden="true"
                        initial={
                            prefersReducedMotion
                                ? { opacity: 1, scale: 1, rotate: 0 }
                                : { opacity: 0, scale: 0.72, rotate: -210 }
                        }
                        animate={{
                            opacity: 1,
                            scale: isExpanded ? 0.82 : 1,
                            rotate: 0,
                        }}
                        transition={{
                            opacity: { duration: 0.75, ease: [0.16, 1, 0.3, 1] },
                            rotate: { duration: 1.15, ease: [0.16, 1, 0.3, 1] },
                            scale: SPRING_UI,
                        }}
                        className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    >
                        <svg viewBox="0 0 400 400" className="w-full h-full" fill="none">
                            <g className="itask-orbit-cw">
                                <circle
                                    cx="200"
                                    cy="200"
                                    r="176"
                                    stroke="var(--border-strong)"
                                    strokeOpacity={isExpanded ? 0.65 : 0.5}
                                    strokeWidth="1.2"
                                    strokeDasharray="4 6"
                                />
                                <circle cx="200" cy="24" r="4" fill="var(--accent)" />
                                <circle cx="200" cy="376" r="3" fill="var(--border-strong)" />
                            </g>
                            <g className="itask-orbit-ccw">
                                <circle
                                    cx="200"
                                    cy="200"
                                    r="128"
                                    stroke="var(--border-strong)"
                                    strokeOpacity={isExpanded ? 0.55 : 0.4}
                                    strokeWidth="1.1"
                                />
                                <circle cx="328" cy="200" r="3.5" fill="var(--accent-2)" />
                            </g>
                        </svg>
                    </motion.div>

                    {/* Precise Circular Hover Zone (Strictly the Orbital Core + Dashed Ring) */}
                    <div
                        onMouseEnter={handleCircleEnter}
                        onMouseMove={handleCirclePointerMove}
                        onMouseLeave={handleCircleLeave}
                        className="relative z-20 w-[11.5rem] h-[11.5rem] rounded-full flex items-center justify-center"
                    >
                        <Link
                            href="/calendar"
                            prefetch="click"
                            className="relative w-full h-full rounded-full flex items-center justify-center shrink-0 group cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-4"
                            aria-label={`${dueTodayCount} due today — open schedule`}
                        >
                            {/* Spin-to-Settle Outer Dashed Ring */}
                            <motion.span
                                aria-hidden="true"
                                initial={
                                    prefersReducedMotion
                                        ? { rotate: 0, scale: 1 }
                                        : { rotate: 180, scale: 0.78 }
                                }
                                animate={{
                                    rotate: isExpanded ? 32 : 0,
                                    scale: isExpanded ? 0.92 : 1,
                                }}
                                transition={{
                                    duration: 0.85,
                                    ease: [0.16, 1, 0.3, 1],
                                }}
                                className="absolute inset-0 rounded-full border-[1.5px] border-dashed border-[color:var(--accent)]/60 pointer-events-none"
                            />

                            {/* Warm Ember Core — Glow Strictly Contained Inside Circle */}
                            <motion.span
                                ref={coreOrbRef}
                                initial={
                                    prefersReducedMotion
                                        ? { scale: 1, opacity: 1 }
                                        : { scale: 0.8, opacity: 0 }
                                }
                                animate={{
                                    scale: isExpanded ? 0.9 : 1,
                                    opacity: 1,
                                }}
                                style={
                                    prefersReducedMotion
                                        ? { clipPath: 'circle(50% at 50% 50%)' }
                                        : {
                                              x: coreParallaxX,
                                              y: coreParallaxY,
                                              clipPath: 'circle(50% at 50% 50%)',
                                          }
                                }
                                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                                whileHover={prefersReducedMotion ? undefined : { scale: isExpanded ? 0.94 : 1.04 }}
                                whileTap={{ scale: 0.95 }}
                                className="relative w-[8.5rem] h-[8.5rem] rounded-full overflow-hidden bg-[#C94A0C] text-white flex flex-col items-center justify-center shadow-[0_14px_28px_rgba(15,23,30,0.16),inset_0_1px_1px_rgba(255,255,255,0.3)] px-3 text-center"
                            >
                                {/* Cursor-follow luminous ember sheen strictly clipped inside the orb */}
                                {!prefersReducedMotion && (
                                    <motion.span
                                        aria-hidden="true"
                                        style={{ background: coreCursorGradient }}
                                        animate={{ opacity: isCirclePointerActive ? 1 : 0.35 }}
                                        transition={{ duration: 0.22, ease: 'easeOut' }}
                                        className="pointer-events-none absolute inset-0 rounded-full"
                                    />
                                )}
                                <NumberCounter
                                    value={dueTodayCount}
                                    className="relative z-10 text-[2.25rem] font-bold leading-none text-white"
                                />
                                <span className="relative z-10 text-[0.8125rem] font-medium text-white/95 mt-1.5 leading-tight">
                                    due today
                                </span>
                            </motion.span>
                        </Link>
                    </div>
                </div>

                {/* Compact Deliverable Counter & Click/Tap Pin Pill Under the Circle */}
                <button
                    type="button"
                    onMouseEnter={handleTriggerEnter}
                    onMouseLeave={handleTriggerLeave}
                    onClick={() => setIsPinnedOpen((prev) => !prev)}
                    aria-expanded={isExpanded}
                    className="relative z-20 -mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-2xs)] hover:border-[color:var(--accent)]/60 text-xs font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors cursor-pointer"
                >
                    <span
                        className={`w-1.5 h-1.5 rounded-full ${
                            items.length > 0
                                ? 'bg-[color:var(--accent)]'
                                : 'bg-[color:var(--status-success)]'
                        }`}
                    />
                    <span className="font-mono text-xs tabular-nums text-[color:var(--text)] font-semibold">
                        {items.length}
                    </span>
                    <span>
                        {items.length === 1 ? 'item' : 'items'}
                    </span>
                    <span className="hidden sm:inline text-[color:var(--muted)]">
                        · {isExpanded ? (isPinnedOpen ? 'pinned' : 'viewing') : 'hover circle'}
                    </span>
                </button>
            </motion.div>

            {/* ── Hover-Revealed Curved Snap-Center Deliverables Carousel ── */}
            <AnimatePresence mode="popLayout">
                {isExpanded && (
                    <motion.div
                        key="orbital-deliverables-rail"
                        layout={!prefersReducedMotion}
                        onMouseEnter={handleTriggerEnter}
                        onMouseLeave={handleTriggerLeave}
                        initial={
                            prefersReducedMotion
                                ? { opacity: 0 }
                                : { opacity: 0, x: -30, scale: 0.94 }
                        }
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={
                            prefersReducedMotion
                                ? { opacity: 0 }
                                : { opacity: 0, x: -26, scale: 0.94 }
                        }
                        transition={SPRING_UI}
                        className="relative z-20 w-full sm:flex-1 min-w-0 max-w-[24.5rem] flex flex-col"
                    >
                        {/* Curved Orbital Connector Guide Arc */}
                        <svg
                            aria-hidden="true"
                            viewBox="0 0 36 340"
                            fill="none"
                            className="hidden sm:block pointer-events-none absolute -left-4 top-8 bottom-3 w-9 h-[calc(100%-2.75rem)]"
                            preserveAspectRatio="none"
                        >
                            <path
                                d="M 4 8 Q 34 170 4 332"
                                stroke="var(--accent)"
                                strokeOpacity="0.28"
                                strokeWidth="1.5"
                                strokeDasharray="4 5"
                            />
                        </svg>

                        {/* Rail Header with Position Counter & Snap Arrows */}
                        <div className="flex items-center justify-between gap-2 px-2 pb-1.5">
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)] truncate">
                                    YOUR DELIVERABLES
                                </span>
                                {items.length > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-[color:var(--accent-soft)] text-[color:var(--accent-text)] font-mono text-[0.625rem] font-bold tabular-nums">
                                        {Math.min(activeIndex + 1, items.length)} / {items.length}
                                    </span>
                                )}
                            </div>

                            {items.length > 1 && (
                                <div className="flex items-center gap-1 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => scrollToIndex(activeIndex - 1)}
                                        disabled={activeIndex <= 0}
                                        aria-label="Previous deliverable"
                                        className="w-6 h-6 rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--text)] hover:border-[color:var(--accent)]/50 disabled:opacity-35 transition-colors cursor-pointer"
                                    >
                                        <ChevronUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => scrollToIndex(activeIndex + 1)}
                                        disabled={activeIndex >= items.length - 1}
                                        aria-label="Next deliverable"
                                        className="w-6 h-6 rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--text)] hover:border-[color:var(--accent)]/50 disabled:opacity-35 transition-colors cursor-pointer"
                                    >
                                        <ChevronDown className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            )}
                        </div>

                        {items.length === 0 ? (
                            <div className="bg-[color:var(--surface)] border border-[color:var(--border)] rounded-[16px] shadow-[var(--glass-shadow)] px-4 py-5 text-center">
                                <p className="text-sm font-semibold text-[color:var(--text)]">
                                    You are all caught up
                                </p>
                                <p className="text-xs text-[color:var(--muted)] mt-1">
                                    No open deliverables or events scheduled right now.
                                </p>
                            </div>
                        ) : (
                            <div
                                ref={scrollContainerRef}
                                onScroll={handleScroll}
                                className="itask-orbit-scroll overscroll-contain relative h-[22rem] overflow-y-auto overflow-x-visible px-2 py-[10rem]"
                            >
                                <div className="flex flex-col items-stretch">
                                    {items.map((item, idx) => {
                                        const el = itemRefs.current[idx];
                                        const stepPx = 76;
                                        const cardCenter = el
                                            ? el.offsetTop + el.offsetHeight / 2
                                            : 160 + idx * stepPx + stepPx / 2;
                                        const viewCenter =
                                            scrollState.scrollTop + scrollState.clientHeight / 2;
                                        const rawDist = (cardCenter - viewCenter) / stepPx;
                                        const absDist = Math.abs(rawDist);
                                        const isFocused = absDist < 0.45;

                                        // Curved orbital path: active center bows outward (+22px), background cards curve inward behind it
                                        const arcFactor = Math.cos(
                                            Math.min(1, absDist / 1.9) * (Math.PI / 2)
                                        );
                                        const arcX = prefersReducedMotion
                                            ? 0
                                            : Number((arcFactor * 26 - 4).toFixed(2));

                                        // Center card is noticeably larger (1.06), non-focused cards step down smoothly (0.90 -> 0.78)
                                        const cardScale = prefersReducedMotion
                                            ? 1
                                            : Number(
                                                  Math.max(
                                                      0.78,
                                                      1.06 - Math.min(absDist, 2.2) * 0.14
                                                  ).toFixed(4)
                                              );

                                        // Non-focused cards fade gracefully while staying clearly visible behind the active center card
                                        const cardOpacity = prefersReducedMotion
                                            ? isFocused
                                                ? 1
                                                : 0.55
                                            : Number(
                                                  Math.max(
                                                      0.26,
                                                      1 - Math.min(absDist, 2.2) * 0.38
                                                  ).toFixed(3)
                                              );

                                        // Layer active card on top of adjacent faded cards
                                        const zIndex = isFocused
                                            ? 30
                                            : absDist < 1.35
                                              ? 20
                                              : 10;

                                        const dotColor = item.isOverdue
                                            ? 'bg-[#B42318]'
                                            : item.isToday
                                              ? 'bg-[#C94A0C]'
                                              : item.kind === 'event'
                                                ? 'bg-[#0F4C64]'
                                                : 'bg-[#0F171E] dark:bg-[#F3F4F6]';

                                        return (
                                            <button
                                                key={item.id}
                                                ref={(node) => {
                                                    itemRefs.current[idx] = node;
                                                }}
                                                type="button"
                                                onClick={() => {
                                                    if (!isFocused && items.length > 1) {
                                                        scrollToIndex(idx);
                                                    } else {
                                                        item.onClick();
                                                    }
                                                }}
                                                title={
                                                    isFocused
                                                        ? `Open ${item.title} — ${item.projectTitle}`
                                                        : `Focus ${item.title}`
                                                }
                                                style={{
                                                    zIndex,
                                                    opacity: cardOpacity,
                                                    transform: `translate3d(${arcX}px, 0, 0) scale(${cardScale})`,
                                                    transformOrigin: 'left center',
                                                    willChange: 'transform, opacity',
                                                }}
                                                className={`group relative -my-1 w-[calc(100%-1.5rem)] text-left rounded-[16px] px-4 py-3 flex items-center justify-between gap-2.5 cursor-pointer transition-[border-color,box-shadow,background-color] duration-150 ${
                                                    isFocused
                                                        ? 'bg-[color:var(--surface)] border-[1.5px] border-[color:var(--accent)] shadow-[0_14px_32px_rgba(15,23,30,0.12)] dark:shadow-[0_14px_32px_rgba(0,0,0,0.55)]'
                                                        : 'bg-[color:var(--surface)]/95 border border-[color:var(--border)] hover:border-[color:var(--accent)]/55 shadow-[var(--shadow-2xs)]'
                                                }`}
                                            >
                                                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                                    <span
                                                        className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${dotColor}`}
                                                        aria-hidden="true"
                                                    />
                                                    <div className="min-w-0 flex-1">
                                                        <p
                                                            className={`leading-snug truncate transition-colors ${
                                                                isFocused
                                                                    ? 'text-[0.875rem] font-bold text-[color:var(--text)]'
                                                                    : 'text-[0.8125rem] font-semibold text-[color:var(--text)]'
                                                            }`}
                                                        >
                                                            {truncateText(item.title, 34)}
                                                        </p>
                                                        <div className="flex items-center gap-1.5 mt-1 min-w-0">
                                                            <span className="text-[0.6875rem] text-[color:var(--muted)] truncate">
                                                                {truncateText(item.projectTitle, 20)}
                                                            </span>
                                                            <span className="text-[color:var(--border-strong)]">·</span>
                                                            <span
                                                                className={`font-mono text-[0.65625rem] font-medium shrink-0 ${
                                                                    item.isOverdue
                                                                        ? 'text-[#B42318] dark:text-[#FCA5A5]'
                                                                        : item.isToday
                                                                          ? 'text-[color:var(--accent-text)]'
                                                                          : 'text-[color:var(--muted)]'
                                                                }`}
                                                            >
                                                                {item.meta}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>

                                                {isFocused ? (
                                                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[color:var(--accent-soft)] text-[color:var(--accent-text)] font-mono text-[0.625rem] font-semibold shrink-0">
                                                        <span>Open</span>
                                                        <ChevronRight className="w-3 h-3 transition-transform duration-150 group-hover:translate-x-0.5" />
                                                    </span>
                                                ) : (
                                                    <ChevronRight className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0 opacity-60 transition-transform duration-150 group-hover:translate-x-0.5" />
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export default OrbitalDeliverablesStage;

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Link } from '@inertiajs/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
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
    const [isPinnedOpen, setIsPinnedOpen] = useState(false);
    const closeTimerRef = useRef<number | null>(null);
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);
    const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
    const rafRef = useRef<number | null>(null);

    const [scrollState, setScrollState] = useState({
        scrollTop: 0,
        clientHeight: 340,
        scrollHeight: 340,
    });

    const isExpanded = isHovered || isPinnedOpen;

    const clearCloseTimer = useCallback(() => {
        if (closeTimerRef.current !== null) {
            window.clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
    }, []);

    const handleMouseEnter = useCallback(() => {
        clearCloseTimer();
        setIsHovered(true);
    }, [clearCloseTimer]);

    const handleMouseLeave = useCallback(() => {
        clearCloseTimer();
        closeTimerRef.current = window.setTimeout(() => {
            setIsHovered(false);
        }, 210);
    }, [clearCloseTimer]);

    useEffect(() => {
        return () => {
            clearCloseTimer();
            if (rafRef.current !== null) {
                window.cancelAnimationFrame(rafRef.current);
            }
        };
    }, [clearCloseTimer]);

    const measureScroll = useCallback(() => {
        const el = scrollContainerRef.current;
        if (!el) return;
        setScrollState({
            scrollTop: el.scrollTop,
            clientHeight: el.clientHeight || 340,
            scrollHeight: el.scrollHeight || 340,
        });
    }, []);

    const handleScroll = useCallback(() => {
        if (rafRef.current !== null) {
            window.cancelAnimationFrame(rafRef.current);
        }
        rafRef.current = window.requestAnimationFrame(measureScroll);
    }, [measureScroll]);

    useEffect(() => {
        if (!isExpanded) return;
        const id = window.requestAnimationFrame(measureScroll);
        const el = scrollContainerRef.current;
        if (!el || typeof ResizeObserver === 'undefined') {
            return () => window.cancelAnimationFrame(id);
        }
        const ro = new ResizeObserver(measureScroll);
        ro.observe(el);
        return () => {
            window.cancelAnimationFrame(id);
            ro.disconnect();
        };
    }, [isExpanded, items.length, measureScroll]);

    const scrollByStep = useCallback((direction: 'up' | 'down') => {
        const el = scrollContainerRef.current;
        if (!el) return;
        el.scrollBy({
            top: direction === 'down' ? 160 : -160,
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
        });
    }, [prefersReducedMotion]);

    const canScrollUp = scrollState.scrollTop > 8;
    const canScrollDown =
        scrollState.scrollHeight - (scrollState.scrollTop + scrollState.clientHeight) > 8;

    return (
        <div
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            className="relative w-full min-h-[25rem] sm:min-h-[27rem] flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-2 px-1 sm:px-2 py-4 select-none"
        >
            {/* ── Center (Idle) / Left-Shifted (Expanded) Orbital Focal Circle ── */}
            <motion.div
                layout={!prefersReducedMotion}
                transition={SPRING_UI}
                className={`relative flex flex-col items-center justify-center shrink-0 ${
                    isExpanded ? 'sm:w-[15rem]' : 'w-full sm:w-[22rem]'
                }`}
            >
                <div className="relative flex items-center justify-center w-[15.5rem] h-[15.5rem] sm:w-[18.5rem] sm:h-[18.5rem]">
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
                            scale: isExpanded ? 0.88 : 1,
                            rotate: 0,
                        }}
                        transition={{
                            opacity: { duration: 0.75, ease: [0.16, 1, 0.3, 1] },
                            rotate: { duration: 1.15, ease: [0.16, 1, 0.3, 1] },
                            scale: SPRING_UI,
                        }}
                        className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    >
                        <svg
                            viewBox="0 0 360 360"
                            className="w-full h-full"
                            fill="none"
                        >
                            <g className="itask-orbit-cw">
                                <circle
                                    cx="180"
                                    cy="180"
                                    r="156"
                                    stroke="var(--border-strong)"
                                    strokeOpacity={isExpanded ? 0.65 : 0.48}
                                    strokeWidth="1.15"
                                    strokeDasharray="4 6"
                                />
                                <circle cx="180" cy="24" r="3.5" fill="var(--accent)" />
                                <circle cx="180" cy="336" r="2.5" fill="var(--border-strong)" />
                            </g>
                            <g className="itask-orbit-ccw">
                                <circle
                                    cx="180"
                                    cy="180"
                                    r="112"
                                    stroke="var(--border-strong)"
                                    strokeOpacity={isExpanded ? 0.55 : 0.38}
                                    strokeWidth="1"
                                />
                                <circle cx="292" cy="180" r="3" fill="var(--accent-2)" />
                            </g>
                        </svg>
                    </motion.div>

                    {/* Focal Warm Ember Circle */}
                    <div className="relative z-20 flex items-center justify-center">
                        <Link
                            href="/calendar"
                            prefetch
                            className="relative w-[9.25rem] h-[9.25rem] rounded-full flex items-center justify-center shrink-0 group cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-4"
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
                                    scale: isExpanded ? 0.96 : 1,
                                }}
                                transition={{
                                    duration: 0.85,
                                    ease: [0.16, 1, 0.3, 1],
                                }}
                                className="absolute inset-0 rounded-full border border-dashed border-[color:var(--accent)]/60 pointer-events-none"
                            />

                            {/* Warm Ember Core */}
                            <motion.span
                                initial={
                                    prefersReducedMotion
                                        ? { scale: 1, opacity: 1 }
                                        : { scale: 0.8, opacity: 0 }
                                }
                                animate={{
                                    scale: isExpanded ? 0.95 : 1,
                                    opacity: 1,
                                }}
                                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                                whileHover={prefersReducedMotion ? undefined : { scale: 1.05 }}
                                whileTap={{ scale: 0.96 }}
                                className="relative w-[6.85rem] h-[6.85rem] rounded-full bg-[#C94A0C] text-white flex flex-col items-center justify-center shadow-[0_14px_30px_rgba(201,74,12,0.28)] px-2 text-center"
                            >
                                <NumberCounter
                                    value={dueTodayCount}
                                    className="text-[1.875rem] font-bold leading-none text-white"
                                />
                                <span className="text-[0.6875rem] font-medium text-white/95 mt-1 leading-tight">
                                    due today
                                </span>
                            </motion.span>
                        </Link>
                    </div>
                </div>

                {/* Subtle Interactive Status / Touch Toggle Pill Under the Orbit */}
                <button
                    type="button"
                    onClick={() => setIsPinnedOpen((prev) => !prev)}
                    aria-expanded={isExpanded}
                    className="relative z-20 -mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-2xs)] hover:border-[color:var(--accent)]/60 text-[0.71875rem] font-medium text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors cursor-pointer"
                >
                    <span
                        className={`w-1.5 h-1.5 rounded-full ${
                            items.length > 0
                                ? 'bg-[color:var(--accent)]'
                                : 'bg-[color:var(--status-success)]'
                        }`}
                    />
                    <span className="font-mono text-[0.6875rem] tabular-nums text-[color:var(--text)] font-semibold">
                        {items.length}
                    </span>
                    <span>
                        {items.length === 1 ? 'deliverable' : 'deliverables'}
                    </span>
                    <span className="hidden sm:inline text-[color:var(--muted)]">
                        · {isExpanded ? (isPinnedOpen ? 'pinned' : 'viewing') : 'hover'}
                    </span>
                </button>
            </motion.div>

            {/* ── Hover-Revealed Curved Scrollable Project Deliverables Rail ── */}
            <AnimatePresence mode="popLayout">
                {isExpanded && (
                    <motion.div
                        key="orbital-deliverables-rail"
                        layout={!prefersReducedMotion}
                        initial={
                            prefersReducedMotion
                                ? { opacity: 0 }
                                : { opacity: 0, x: -28, scale: 0.95 }
                        }
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={
                            prefersReducedMotion
                                ? { opacity: 0 }
                                : { opacity: 0, x: -24, scale: 0.95 }
                        }
                        transition={SPRING_UI}
                        className="relative z-20 w-full sm:flex-1 min-w-0 max-w-[23.5rem] flex flex-col"
                    >
                        {/* Curved Orbital Connector Arc (Desktop Only) */}
                        <svg
                            aria-hidden="true"
                            viewBox="0 0 36 340"
                            fill="none"
                            className="hidden sm:block pointer-events-none absolute -left-5 top-8 bottom-4 w-9 h-[calc(100%-3rem)]"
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

                        {/* Rail Header */}
                        <div className="flex items-center justify-between gap-2 px-2 pb-2">
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)] truncate">
                                    PROJECT DELIVERABLES
                                </span>
                                <span className="px-1.5 py-0.5 rounded-full bg-[color:var(--accent-soft)] text-[color:var(--accent-text)] font-mono text-[0.625rem] font-bold tabular-nums">
                                    {items.length}
                                </span>
                            </div>

                            {items.length > 4 && (
                                <div className="flex items-center gap-1 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => scrollByStep('up')}
                                        disabled={!canScrollUp}
                                        aria-label="Scroll deliverables up"
                                        className="w-6 h-6 rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--text)] disabled:opacity-35 transition-colors cursor-pointer"
                                    >
                                        <ChevronUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => scrollByStep('down')}
                                        disabled={!canScrollDown}
                                        aria-label="Scroll deliverables down"
                                        className="w-6 h-6 rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--text)] disabled:opacity-35 transition-colors cursor-pointer"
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
                                    No open project deliverables or tasks right now.
                                </p>
                            </div>
                        ) : (
                            <div
                                ref={scrollContainerRef}
                                onScroll={handleScroll}
                                className="itask-orbit-scroll relative max-h-[22.5rem] overflow-y-auto overflow-x-visible py-2.5 pr-6 pl-1 space-y-2.5"
                            >
                                {items.map((item, idx) => {
                                    // Calculate geometric curvature following the right circumference of the orbital circle
                                    const el = itemRefs.current[idx];
                                    const estimatedCenter = idx * 78 + 38;
                                    const cardCenter = el
                                        ? el.offsetTop + el.offsetHeight / 2
                                        : estimatedCenter;
                                    const viewCenter =
                                        scrollState.scrollTop + scrollState.clientHeight / 2;
                                    const halfSpan = Math.max(1, scrollState.clientHeight * 0.54);
                                    const distNorm = Math.max(
                                        -1.15,
                                        Math.min(1.15, (cardCenter - viewCenter) / halfSpan)
                                    );
                                    const arcFactor = Math.cos(
                                        Math.min(1, Math.abs(distNorm)) * (Math.PI / 2)
                                    );
                                    // Cards near the vertical equator bow outward (+22px), curving inward at top & bottom
                                    const arcX = prefersReducedMotion
                                        ? 0
                                        : Math.round(arcFactor * 22);
                                    const cardScale = prefersReducedMotion
                                        ? 1
                                        : 0.96 + arcFactor * 0.04;
                                    const cardOpacity = prefersReducedMotion
                                        ? 1
                                        : 0.76 + arcFactor * 0.24;

                                    const dotColor = item.isOverdue
                                        ? 'bg-[#B42318]'
                                        : item.isToday
                                          ? 'bg-[#C94A0C]'
                                          : item.kind === 'event'
                                            ? 'bg-[#0F4C64]'
                                            : 'bg-[#0F171E] dark:bg-[#F3F4F6]';

                                    return (
                                        <motion.button
                                            key={item.id}
                                            ref={(node) => {
                                                itemRefs.current[idx] = node;
                                            }}
                                            type="button"
                                            onClick={item.onClick}
                                            title={`${item.title} — ${item.projectTitle}`}
                                            initial={
                                                prefersReducedMotion
                                                    ? { opacity: 1 }
                                                    : { opacity: 0, x: -16, scale: 0.94 }
                                            }
                                            animate={{
                                                opacity: cardOpacity,
                                                x: arcX,
                                                scale: cardScale,
                                            }}
                                            whileHover={
                                                prefersReducedMotion
                                                    ? undefined
                                                    : { x: arcX + 6, scale: 1.02 }
                                            }
                                            whileTap={{ scale: 0.985 }}
                                            transition={{
                                                opacity: { duration: 0.18, ease: 'easeOut' },
                                                x: { type: 'spring', stiffness: 320, damping: 28 },
                                                scale: { type: 'spring', stiffness: 320, damping: 28 },
                                            }}
                                            style={{ transformOrigin: 'left center' }}
                                            className="w-full text-left bg-[color:var(--surface)] border border-[color:var(--border)] hover:border-[color:var(--accent)] rounded-[14px] shadow-[var(--glass-shadow)] hover:shadow-[var(--glass-shadow-hover)] transition-[border-color,box-shadow] px-3.5 py-2.5 flex items-center justify-between gap-2.5 cursor-pointer group"
                                        >
                                            <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                                <span
                                                    className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${dotColor}`}
                                                    aria-hidden="true"
                                                />
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-[0.8125rem] font-semibold text-[color:var(--text)] group-hover:text-[color:var(--accent)] leading-snug truncate transition-colors">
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
                                            <ChevronRight className="w-4 h-4 text-[color:var(--muted)] group-hover:text-[color:var(--accent)] group-hover:translate-x-0.5 transition-all shrink-0" />
                                        </motion.button>
                                    );
                                })}
                            </div>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export default OrbitalDeliverablesStage;

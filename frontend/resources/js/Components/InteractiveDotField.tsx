import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';

/**
 * Subtle architectural dot-matrix canvas background.
 * - Preserves the calm drifting dot field on plain-white / dark graphite surfaces.
 * - When the cursor glides across the viewport, nearby dots subtly enlarge and
 *   flow gently along the pointer path without distracting from page content.
 * - Zero gradients, respects prefers-reduced-motion, pauses when tab is hidden.
 */
export const InteractiveDotField: React.FC = () => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const prefersReducedMotion = useReducedMotion();

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || typeof window === 'undefined') return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const SPACING = 28;
        const BASE_RADIUS = 1.0;
        const MAX_RADIUS_ADD = 0.85; // Subtle enlargement (~1.85px peak) so it stays calm
        const INFLUENCE_RADIUS = 128;
        const INFLUENCE_RADIUS_SQ = INFLUENCE_RADIUS * INFLUENCE_RADIUS;
        const DRIFT_SPEED = 0.11;

        let width = 0;
        let height = 0;
        let dpr = 1;
        let driftX = 0;
        let driftY = 0;
        let rafId = 0;
        let isDark = document.documentElement.classList.contains('dark');

        // Pointer state (smoothly lerped so motion feels calm and fluid)
        let pointerPresent = false;
        let targetX = -9999;
        let targetY = -9999;
        let curX = -9999;
        let curY = -9999;
        let velX = 0;
        let velY = 0;
        let presence = 0;

        const resize = () => {
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            width = window.innerWidth;
            height = window.innerHeight;
            canvas.width = Math.floor(width * dpr);
            canvas.height = Math.floor(height * dpr);
            canvas.style.width = `${width}px`;
            canvas.style.height = `${height}px`;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };

        const renderStatic = () => {
            ctx.clearRect(0, 0, width, height);
            ctx.fillStyle = isDark
                ? 'rgba(241, 245, 249, 0.085)'
                : 'rgba(15, 23, 30, 0.105)';
            ctx.beginPath();
            for (let x = SPACING / 2; x < width + SPACING; x += SPACING) {
                for (let y = SPACING / 2; y < height + SPACING; y += SPACING) {
                    ctx.moveTo(x + BASE_RADIUS, y);
                    ctx.arc(x, y, BASE_RADIUS, 0, Math.PI * 2);
                }
            }
            ctx.fill();
        };

        resize();

        const themeObserver = new MutationObserver(() => {
            isDark = document.documentElement.classList.contains('dark');
            if (prefersReducedMotion) {
                renderStatic();
            }
        });
        themeObserver.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['class', 'data-theme'],
        });

        if (prefersReducedMotion) {
            renderStatic();
            const onResizeStatic = () => {
                resize();
                renderStatic();
            };
            window.addEventListener('resize', onResizeStatic, { passive: true });
            return () => {
                window.removeEventListener('resize', onResizeStatic);
                themeObserver.disconnect();
            };
        }

        const onPointerMove = (e: PointerEvent) => {
            if (e.pointerType === 'touch') return;
            if (!pointerPresent) {
                curX = e.clientX;
                curY = e.clientY;
            }
            targetX = e.clientX;
            targetY = e.clientY;
            pointerPresent = true;
        };

        const onPointerLeave = () => {
            pointerPresent = false;
        };

        const drawFrame = () => {
            if (!document.hidden) {
                driftX = (driftX + DRIFT_SPEED) % SPACING;
                driftY = (driftY + DRIFT_SPEED) % SPACING;

                // Smoothly ease pointer presence & position
                presence += ((pointerPresent ? 1 : 0) - presence) * 0.09;
                if (presence > 0.004) {
                    const dxStep = targetX - curX;
                    const dyStep = targetY - curY;
                    curX += dxStep * 0.16;
                    curY += dyStep * 0.16;
                    velX = velX * 0.82 + Math.max(-14, Math.min(14, dxStep)) * 0.18;
                    velY = velY * 0.82 + Math.max(-14, Math.min(14, dyStep)) * 0.18;
                } else {
                    velX *= 0.85;
                    velY *= 0.85;
                }

                ctx.clearRect(0, 0, width, height);

                const baseFill = isDark
                    ? 'rgba(241, 245, 249, 0.085)'
                    : 'rgba(15, 23, 30, 0.105)';

                // 1. Batch-draw unaffected background dots in one fast path
                ctx.fillStyle = baseFill;
                ctx.beginPath();

                const activeDots: Array<{ x: number; y: number; r: number; t: number }> = [];
                const checkCursor = presence > 0.01;

                for (let gx = driftX - SPACING; gx < width + SPACING; gx += SPACING) {
                    const dxRaw = checkCursor ? curX - gx : 99999;
                    const nearX = checkCursor && Math.abs(dxRaw) < INFLUENCE_RADIUS;

                    for (let gy = driftY - SPACING; gy < height + SPACING; gy += SPACING) {
                        if (nearX) {
                            const dyRaw = curY - gy;
                            const distSq = dxRaw * dxRaw + dyRaw * dyRaw;
                            if (distSq < INFLUENCE_RADIUS_SQ) {
                                const dist = Math.sqrt(distSq);
                                const falloff =
                                    0.5 * (1 + Math.cos((Math.PI * dist) / INFLUENCE_RADIUS)) * presence;
                                if (falloff > 0.015) {
                                    // Gentle drift toward cursor + subtle flow along pointer velocity
                                    const invDist = dist > 0.001 ? 1 / dist : 0;
                                    const pull = 2.6 * falloff;
                                    const flowX = velX * 0.24 * falloff;
                                    const flowY = velY * 0.24 * falloff;
                                    activeDots.push({
                                        x: gx + dxRaw * invDist * pull + flowX,
                                        y: gy + dyRaw * invDist * pull + flowY,
                                        r: BASE_RADIUS + MAX_RADIUS_ADD * falloff,
                                        t: falloff,
                                    });
                                    continue;
                                }
                            }
                        }
                        ctx.moveTo(gx + BASE_RADIUS, gy);
                        ctx.arc(gx, gy, BASE_RADIUS, 0, Math.PI * 2);
                    }
                }
                ctx.fill();

                // 2. Draw subtly enlarged & gently tinted dots near the cursor (muted, non-distracting)
                for (let i = 0; i < activeDots.length; i++) {
                    const dot = activeDots[i];
                    const alpha = isDark
                        ? 0.085 + dot.t * 0.095
                        : 0.105 + dot.t * 0.085;
                    const tint = dot.t * 0.22;
                    if (isDark) {
                        const r = Math.round(241 - (241 - 234) * tint);
                        const g = Math.round(245 - (245 - 148) * tint);
                        const b = Math.round(249 - (249 - 110) * tint);
                        ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
                    } else {
                        const r = Math.round(15 + (175 - 15) * tint);
                        const g = Math.round(23 + (78 - 23) * tint);
                        const b = Math.round(30 + (34 - 30) * tint);
                        ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
                    }
                    ctx.beginPath();
                    ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
                    ctx.fill();
                }
            }

            rafId = window.requestAnimationFrame(drawFrame);
        };

        rafId = window.requestAnimationFrame(drawFrame);
        window.addEventListener('resize', resize, { passive: true });
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        window.addEventListener('pointerleave', onPointerLeave, { passive: true });
        window.addEventListener('blur', onPointerLeave);

        return () => {
            window.cancelAnimationFrame(rafId);
            window.removeEventListener('resize', resize);
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerleave', onPointerLeave);
            window.removeEventListener('blur', onPointerLeave);
            themeObserver.disconnect();
        };
    }, [prefersReducedMotion]);

    return (
        <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="fixed inset-0 pointer-events-none z-0"
        />
    );
};

export default InteractiveDotField;

import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
    ExtractionProgress,
    GlobalSpinner,
    useExtractionProgress,
    useGlobalSpinner,
} from '@/lib/loading';
import { LoaderGooeyBlobs } from '@/Components/ui/loaders-gooey-blobs';
import { FADE_EASE, modalPanelVariant } from '@/animations';

export { GlobalSpinner, ExtractionProgress, useGlobalSpinner, useExtractionProgress };

/**
 * Root-mounted loading UI overlay combining:
 * 1) Centered global throbber for general navigation & blocking async requests
 * 2) S.O. extraction progress dialog card over the same backdrop
 */
export const GlobalLoadingOverlay: React.FC = () => {
    const spinner = useGlobalSpinner();
    const extraction = useExtractionProgress();
    const retryBtnRef = useRef<HTMLButtonElement>(null);
    const closeBtnRef = useRef<HTMLButtonElement>(null);

    const isExtractionOpen = extraction.isOpen;
    const isSpinnerOpen = !isExtractionOpen && spinner.isOpen;
    const isOverlayOpen = isExtractionOpen || isSpinnerOpen;

    // Move keyboard focus directly to the first recovery button on extraction error
    useEffect(() => {
        if (isExtractionOpen && extraction.status === 'error') {
            const target = extraction.hasRetry ? retryBtnRef.current : closeBtnRef.current;
            target?.focus();
        }
    }, [isExtractionOpen, extraction.status, extraction.hasRetry]);

    const totalSteps = extraction.steps.length;
    const roundedPercent = Math.round(Math.max(0, Math.min(100, extraction.percent)));
    const isError = extraction.status === 'error';
    const isDone = extraction.status === 'done';

    const stepCountText = isDone
        ? 'Done'
        : isError
          ? 'Failed'
          : totalSteps > 0
            ? `Step ${Math.min(extraction.currentStep + 1, totalSteps)} of ${totalSteps}`
            : '';

    return (
        <AnimatePresence>
            {isSpinnerOpen && (
                <motion.div
                    key="global-gooey-overlay"
                    role="status"
                    aria-label={spinner.label || 'Loading'}
                    aria-live="polite"
                    data-testid="global-throbber"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={FADE_EASE}
                    className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#F7F8FA]/28 dark:bg-[#0E1013]/42 backdrop-blur-[6px]"
                >
                    <motion.div
                        variants={modalPanelVariant}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                        className="flex flex-col items-center gap-3.5"
                    >
                        <div className="relative w-24 h-24 rounded-full bg-white/35 dark:bg-[#171A1F]/40 backdrop-blur-[10px] border border-white/60 dark:border-white/12 shadow-[0_14px_40px_rgba(15,23,30,0.08)] flex items-center justify-center">
                            <motion.span
                                aria-hidden="true"
                                initial={{ rotate: -180, scale: 0.78 }}
                                animate={{ rotate: 0, scale: 1 }}
                                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                                className="absolute inset-1.5 rounded-full border-[1.5px] border-dashed border-[color:var(--accent)]/60"
                            />
                            <LoaderGooeyBlobs size={13} color="#C94A0C" />
                        </div>
                        {spinner.label && (
                            <span className="px-3 py-1 rounded-full bg-white/55 dark:bg-[#171A1F]/60 backdrop-blur-[8px] border border-white/60 dark:border-white/10 text-xs font-mono font-medium text-[color:var(--text)]">
                                {spinner.label}
                            </span>
                        )}
                    </motion.div>
                    <span className="sr-only">{spinner.label || 'Loading'}</span>
                </motion.div>
            )}

            {isExtractionOpen && (
                <motion.div
                    key="extraction-overlay"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={FADE_EASE}
                    className="fixed inset-0 z-[9999] flex items-center justify-center p-4 backdrop-blur-[4px]"
                    style={{ backgroundColor: 'var(--overlay-scrim)' }}
                >
                    <motion.div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="itask-extraction-title"
                        data-testid="so-extraction-dialog"
                        variants={modalPanelVariant}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                        className={`itask-loading-card glass-strong w-full max-w-[440px] p-6 text-[color:var(--text)] ${
                            isError ? 'is-error' : ''
                        }`}
                    >
                {/* Header */}
                <div className="flex items-baseline justify-between gap-3 mb-4">
                    <h2
                        id="itask-extraction-title"
                        className="font-display text-[17px] font-semibold tracking-[-0.015em] text-[color:var(--text)] leading-snug"
                    >
                        {extraction.title}
                    </h2>
                    <span className="font-mono tabular-nums text-[12.5px] font-medium text-[color:var(--muted)] shrink-0">
                        {stepCountText}
                    </span>
                </div>

                {/* Progress Bar Track with Step Boundary Ticks */}
                <div
                    role="progressbar"
                    aria-label={extraction.title}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={roundedPercent}
                    className="relative h-2.5 w-full rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden"
                >
                    <div
                        className={`itask-loading-bar-fill relative h-full rounded-full transition-[width] duration-500 ease-[cubic-bezier(.3,.7,.2,1)] overflow-hidden ${
                            isError
                                ? 'bg-[color:var(--status-danger)]'
                                : 'bg-[color:var(--primary)]'
                        } ${!isError && !isDone ? 'itask-loading-shine' : ''}`}
                        style={{ width: `${roundedPercent}%` }}
                    />

                    {totalSteps > 1 &&
                        Array.from({ length: totalSteps - 1 }, (_, idx) => {
                            const leftPct = ((idx + 1) / totalSteps) * 100;
                            return (
                                <span
                                    key={idx}
                                    aria-hidden="true"
                                    className="absolute top-0 bottom-0 w-[2px] bg-[color:var(--card)]"
                                    style={{ left: `${leftPct}%` }}
                                />
                            );
                        })}
                </div>

                {/* Live Current Step Headline, Detail & Percentage */}
                <div
                    aria-live="polite"
                    className="flex items-start justify-between gap-3 my-4 min-h-[42px]"
                >
                    <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[color:var(--text)] leading-snug">
                            {extraction.message}
                        </p>
                        <p className="text-[12.5px] text-[color:var(--muted)] mt-0.5 min-h-[18px] truncate">
                            {extraction.detail}
                        </p>
                    </div>
                    <span
                        className={`font-mono tabular-nums text-[14px] font-semibold shrink-0 ${
                            isError
                                ? 'text-[color:var(--status-danger)]'
                                : 'text-[color:var(--primary)]'
                        }`}
                    >
                        {roundedPercent}%
                    </span>
                </div>

                {/* Step Checklist */}
                <ul className="m-0 pt-3.5 border-t border-[color:var(--border)] grid gap-2.5 list-none">
                    {extraction.steps.map((label, idx) => {
                        const isFailedStep = isError && idx === extraction.currentStep;
                        const isDoneStep = isDone || idx < extraction.currentStep;
                        const isActiveStep = !isError && !isDone && idx === extraction.currentStep;

                        return (
                            <li
                                key={`${idx}-${label}`}
                                className={`flex items-center gap-2.5 text-[13.5px] transition-colors ${
                                    isFailedStep
                                        ? 'text-[color:var(--status-danger)] font-semibold'
                                        : isActiveStep
                                          ? 'text-[color:var(--text)] font-semibold'
                                          : isDoneStep
                                            ? 'text-[color:var(--text)]'
                                            : 'text-[color:var(--muted)]'
                                }`}
                            >
                                <span
                                    aria-hidden="true"
                                    className={`w-[18px] h-[18px] rounded-full shrink-0 grid place-items-center text-[11px] font-bold leading-none ${
                                        isFailedStep
                                            ? 'bg-[color:var(--status-danger)] border-2 border-[color:var(--status-danger)] text-[color:var(--primary-btn-text)]'
                                            : isDoneStep
                                              ? 'bg-[color:var(--primary)] border-2 border-[color:var(--primary)] text-[color:var(--primary-btn-text)] itask-step-pop'
                                              : isActiveStep
                                                ? 'border-2 border-[color:var(--primary)] border-t-transparent animate-spin itask-loading-spin'
                                                : 'border-2 border-[color:var(--border-strong)] bg-transparent'
                                    }`}
                                >
                                    {isFailedStep ? '✕' : isDoneStep ? '✓' : null}
                                </span>
                                <span className="truncate">{label}</span>
                            </li>
                        );
                    })}
                </ul>

                {/* Error Alert & Recovery Actions */}
                {isError && extraction.errorMessage && (
                    <>
                        <div
                            role="alert"
                            className="mt-3.5 px-3 py-2.5 rounded-[8px] border border-[color:var(--status-danger-border)] bg-[color:var(--status-danger-bg)] text-[color:var(--status-danger-text)] text-[13px] leading-snug"
                        >
                            {extraction.errorMessage}
                        </div>
                        <div className="flex items-center justify-end gap-2 mt-3.5">
                            {extraction.hasRetry && (
                                <button
                                    ref={retryBtnRef}
                                    type="button"
                                    onClick={() => ExtractionProgress.retry()}
                                    className="btn-primary text-[13px] min-h-[38px]"
                                >
                                    Retry
                                </button>
                            )}
                            <button
                                ref={!extraction.hasRetry ? closeBtnRef : undefined}
                                type="button"
                                onClick={() => ExtractionProgress.close()}
                                className="btn-secondary text-[13px] min-h-[38px]"
                            >
                                Close
                            </button>
                        </div>
                    </>
                )}
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

import { useSyncExternalStore } from 'react';

type Listener = () => void;

export interface GlobalSpinnerState {
    isOpen: boolean;
    count: number;
    label: string;
}

export type ExtractionStatus = 'idle' | 'running' | 'done' | 'error';

export interface ExtractionProgressState {
    isOpen: boolean;
    title: string;
    steps: string[];
    currentStep: number;
    percent: number;
    detail: string;
    status: ExtractionStatus;
    message: string;
    errorMessage: string | null;
    hasRetry: boolean;
}

/* ==========================================================================
   A) Global Center Throbber Store (reference-counted for overlapping calls)
   ========================================================================== */

let spinnerCount = 0;
let spinnerLabel = 'Loading...';
let spinnerSnapshot: GlobalSpinnerState = {
    isOpen: false,
    count: 0,
    label: 'Loading...',
};
const spinnerListeners = new Set<Listener>();

function emitSpinner() {
    spinnerSnapshot = {
        isOpen: spinnerCount > 0,
        count: spinnerCount,
        label: spinnerLabel,
    };
    spinnerListeners.forEach((listener) => listener());
}

export const GlobalSpinner = {
    /** Increment active request counter and open the centered loading overlay. */
    show(label = 'Loading...'): void {
        spinnerCount += 1;
        if (label) {
            spinnerLabel = label;
        }
        emitSpinner();
    },

    /** Decrement active request counter; hides overlay only when count reaches 0. */
    hide(): void {
        spinnerCount = Math.max(0, spinnerCount - 1);
        if (spinnerCount === 0) {
            spinnerLabel = 'Loading...';
        }
        emitSpinner();
    },

    /** Force-clear active count cleanly (for unrecoverable resets). */
    reset(): void {
        spinnerCount = 0;
        spinnerLabel = 'Loading...';
        emitSpinner();
    },

    /** Wrap an async promise/operation with automatic reference-counted show/hide. */
    async wrap<T>(promise: Promise<T>, label = 'Loading...'): Promise<T> {
        this.show(label);
        try {
            return await promise;
        } finally {
            this.hide();
        }
    },

    getSnapshot(): GlobalSpinnerState {
        return spinnerSnapshot;
    },

    subscribe(listener: Listener): () => void {
        spinnerListeners.add(listener);
        return () => {
            spinnerListeners.delete(listener);
        };
    },
};

export function useGlobalSpinner(): GlobalSpinnerState {
    return useSyncExternalStore(
        GlobalSpinner.subscribe,
        GlobalSpinner.getSnapshot,
        GlobalSpinner.getSnapshot
    );
}

/* ==========================================================================
   B) S.O. Extraction Progress Loader Store
   ========================================================================== */

const DEFAULT_EXTRACTION_STATE: ExtractionProgressState = {
    isOpen: false,
    title: 'Extracting S.O.',
    steps: [],
    currentStep: 0,
    percent: 0,
    detail: '',
    status: 'idle',
    message: '',
    errorMessage: null,
    hasRetry: false,
};

let extractionState: ExtractionProgressState = { ...DEFAULT_EXTRACTION_STATE };
let creepTimer: number | null = null;
let autoCloseTimer: number | null = null;
let retryCallback: (() => void) | null = null;
const extractionListeners = new Set<Listener>();

function emitExtraction(next: Partial<ExtractionProgressState>) {
    extractionState = {
        ...extractionState,
        ...next,
    };
    extractionListeners.forEach((listener) => listener());
}

function clearTimers() {
    if (creepTimer !== null && typeof window !== 'undefined') {
        window.clearInterval(creepTimer);
        creepTimer = null;
    }
    if (autoCloseTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(autoCloseTimer);
        autoCloseTimer = null;
    }
}

export const ExtractionProgress = {
    /**
     * Open the S.O. extraction progress card for an array of real pipeline steps.
     */
    start(
        stepLabels: string[],
        title = 'Extracting S.O.',
        retryFn: (() => void) | null = null
    ): void {
        clearTimers();
        retryCallback = retryFn;

        const safeSteps = stepLabels.length > 0 ? [...stepLabels] : ['Processing'];

        emitExtraction({
            isOpen: true,
            title,
            steps: safeSteps,
            currentStep: 0,
            percent: 0,
            detail: '',
            status: 'running',
            message: `${safeSteps[0]}…`,
            errorMessage: null,
            hasRetry: Boolean(retryFn),
        });

        if (typeof window !== 'undefined') {
            // Creep smoothly toward the next step's boundary while awaiting real HTTP work
            creepTimer = window.setInterval(() => {
                if (extractionState.status !== 'running' || extractionState.steps.length === 0) {
                    return;
                }
                const ceiling =
                    ((extractionState.currentStep + 1) / extractionState.steps.length) * 100 - 3;
                if (extractionState.percent < ceiling) {
                    const nextPct =
                        extractionState.percent + (ceiling - extractionState.percent) * 0.04;
                    emitExtraction({ percent: nextPct });
                }
            }, 250);
        }
    },

    /**
     * Advance to step index `i` (0-based) when that real pipeline stage begins.
     */
    setStep(index: number, detail = ''): void {
        if (extractionState.steps.length === 0 || index < extractionState.currentStep) {
            return;
        }
        const boundedIndex = Math.min(index, extractionState.steps.length - 1);
        const boundaryPct = (boundedIndex / extractionState.steps.length) * 100;

        emitExtraction({
            currentStep: boundedIndex,
            percent: Math.max(extractionState.percent, boundaryPct),
            detail,
            message: `${extractionState.steps[boundedIndex]}…`,
        });
    },

    /**
     * Update the smaller detail line and optionally set exact fractional progress (0-1) within the current step.
     */
    setDetail(text: string, fraction?: number): void {
        if (typeof fraction === 'number' && extractionState.steps.length > 0 && Number.isFinite(fraction)) {
            const clamped = Math.max(0, Math.min(fraction, 1));
            const targetPct =
                ((extractionState.currentStep + clamped) / extractionState.steps.length) * 100 - 1;
            emitExtraction({
                detail: text,
                percent: Math.max(extractionState.percent, targetPct),
            });
            return;
        }

        emitExtraction({ detail: text });
    },

    /**
     * Mark all steps complete, display completion message, and close automatically after ~1s.
     */
    finish(message = 'Extraction complete'): void {
        clearTimers();
        const total = extractionState.steps.length;

        emitExtraction({
            currentStep: total,
            percent: 100,
            detail: '',
            status: 'done',
            message,
            errorMessage: null,
        });

        if (typeof window !== 'undefined') {
            autoCloseTimer = window.setTimeout(() => {
                this.close();
            }, 1000);
        }
    },

    /**
     * Mark the active step as failed, turn bar danger red, show error + Retry/Close (no auto-close).
     */
    fail(message = 'Something went wrong. Try again.'): void {
        clearTimers();
        const failedStepLabel =
            extractionState.steps[extractionState.currentStep] || 'Processing';

        emitExtraction({
            status: 'error',
            detail: '',
            message: `Stopped at: ${failedStepLabel}`,
            errorMessage: message,
            hasRetry: Boolean(retryCallback),
        });
    },

    /** Execute supplied retry callback cleanly. */
    retry(): void {
        const fn = retryCallback;
        this.close();
        if (fn) {
            fn();
        }
    },

    /** Close the overlay immediately and clear timers. */
    close(): void {
        clearTimers();
        emitExtraction({ isOpen: false });
    },

    getSnapshot(): ExtractionProgressState {
        return extractionState;
    },

    subscribe(listener: Listener): () => void {
        extractionListeners.add(listener);
        return () => {
            extractionListeners.delete(listener);
        };
    },
};

export const ExtractionLoader = ExtractionProgress;

export function useExtractionProgress(): ExtractionProgressState {
    return useSyncExternalStore(
        ExtractionProgress.subscribe,
        ExtractionProgress.getSnapshot,
        ExtractionProgress.getSnapshot
    );
}

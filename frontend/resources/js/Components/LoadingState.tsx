import React from 'react';

export interface SpinnerProps {
    size?: 'sm' | 'md' | 'lg';
    className?: string;
}

const spinnerSizes = {
    sm: 'w-4 h-4',
    md: 'w-6 h-6',
    lg: 'w-8 h-8',
};

export const Spinner: React.FC<SpinnerProps> = ({ size = 'md', className = '' }) => {
    return (
        <svg
            className={`animate-spin itask-loading-spin text-[color:var(--primary)] ${spinnerSizes[size]} ${className}`}
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            aria-hidden="true"
        >
            <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
            />
            <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
        </svg>
    );
};

export interface LoadingOverlayProps {
    message?: string;
}

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({ message = 'Loading...' }) => {
    return (
        <div
            role="status"
            aria-live="polite"
            className="absolute inset-0 backdrop-blur-[4px] flex flex-col items-center justify-center z-20 rounded-[12px]"
            style={{ backgroundColor: 'color-mix(in srgb, var(--surface) 78%, transparent)' }}
        >
            <Spinner size="md" />
            <p className="text-[12.5px] font-medium text-[color:var(--muted)] mt-2.5">{message}</p>
        </div>
    );
};

export interface PageLoaderProps {
    message?: string;
}

export const PageLoader: React.FC<PageLoaderProps> = ({ message = 'Loading workspace...' }) => {
    return (
        <div role="status" aria-live="polite" className="min-h-[50vh] flex flex-col items-center justify-center p-8">
            <div
                className="p-3 rounded-[16px] border border-[color:var(--status-primary-border)] bg-[color:var(--status-primary-bg)] mb-3"
                style={{ boxShadow: 'var(--shadow-xs)' }}
            >
                <Spinner size="lg" />
            </div>
            <p className="text-[13.5px] font-medium text-[color:var(--muted)]">{message}</p>
        </div>
    );
};

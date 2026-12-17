import React, { InputHTMLAttributes, forwardRef } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
    hasError?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
    ({ hasError = false, className = '', type = 'text', disabled, ...props }, ref) => {
        return (
            <input
                ref={ref}
                type={type}
                disabled={disabled}
                className={`w-full px-3.5 py-2.5 text-sm text-[color:var(--text)] bg-[color:var(--input)] rounded-[10px] border shadow-[var(--shadow-2xs)] transition-colors duration-150 placeholder:text-[color:var(--muted)] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2 ${
                    hasError
                        ? 'border-[color:var(--status-danger)]'
                        : 'border-[color:var(--border)] hover:border-[color:var(--border-strong)]'
                } ${className}`}
                {...props}
            />
        );
    }
);

Input.displayName = 'Input';

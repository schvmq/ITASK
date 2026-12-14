import React from 'react';

export interface CardProps {
    title?: string;
    subtitle?: string;
    headerAction?: React.ReactNode;
    footer?: React.ReactNode;
    children: React.ReactNode;
    className?: string;
    padding?: 'none' | 'sm' | 'md' | 'lg';
    isAttention?: boolean;
    interactive?: boolean;
}

const paddingStyles = {
    none: '',
    sm: 'p-3 sm:p-4',
    md: 'p-4 sm:p-6',
    lg: 'p-5 sm:p-7',
};

export const Card: React.FC<CardProps> = ({
    title,
    subtitle,
    headerAction,
    footer,
    children,
    className = '',
    padding = 'md',
    isAttention = false,
    interactive = false,
}) => {
    return (
        <div
            className={`bg-[color:var(--surface)] rounded-[20px] border text-[color:var(--text)] shadow-[var(--glass-shadow)] transition-[transform,box-shadow,border-color] duration-200 ${
                isAttention
                    ? 'border-[color:color-mix(in_srgb,var(--accent)_40%,var(--border))]'
                    : 'border-[color:var(--border)]'
            } ${
                interactive
                    ? 'hover:-translate-y-[2px] hover:shadow-[var(--glass-shadow-hover)]'
                    : ''
            } ${className}`}
        >
            {(title || headerAction) && (
                <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-[color:var(--border)]">
                    <div>
                        {title && (
                            <h3 className="text-base font-semibold tracking-[-0.015em] text-[color:var(--text)] leading-snug">
                                {title}
                            </h3>
                        )}
                        {subtitle && (
                            <p className="text-[0.8125rem] text-[color:var(--muted)] mt-0.5 max-w-[75ch]">
                                {subtitle}
                            </p>
                        )}
                    </div>
                    {headerAction && <div>{headerAction}</div>}
                </div>
            )}

            <div className={paddingStyles[padding]}>{children}</div>

            {footer && (
                <div className="px-4 sm:px-6 py-3.5 bg-[color:var(--card-surface)] border-t border-[color:var(--border)] rounded-b-[20px] flex items-center justify-between text-[0.8125rem]">
                    {footer}
                </div>
            )}
        </div>
    );
};

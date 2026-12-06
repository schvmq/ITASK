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
}

const paddingStyles = {
    none: '',
    sm: 'p-3 sm:p-4',
    md: 'p-4 sm:p-5',
    lg: 'p-5 sm:p-6',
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
}) => {
    return (
        <div
            className={`bg-[color:var(--card)] rounded-[14px] border text-[color:var(--text)] shadow-[0_1px_3px_rgba(15,23,42,0.06),0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[0_1px_4px_rgba(0,0,0,0.3)] transition-all duration-150 ${
                isAttention
                    ? 'border-[color:color-mix(in_srgb,var(--accent)_45%,var(--border))]'
                    : 'border-[color:var(--border)] hover:border-[color:var(--border-strong)]'
            } ${className}`}
        >
            {(title || headerAction) && (
                <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[color:var(--border)]">
                    <div>
                        {title && <h3 className="text-[16px] font-semibold text-[color:var(--text)] leading-snug">{title}</h3>}
                        {subtitle && <p className="text-[13px] text-[color:var(--muted)] mt-0.5">{subtitle}</p>}
                    </div>
                    {headerAction && <div>{headerAction}</div>}
                </div>
            )}

            <div className={paddingStyles[padding]}>{children}</div>

            {footer && (
                <div className="px-4 sm:px-5 py-3 bg-[color:var(--soft-surface)] border-t border-[color:var(--border)] rounded-b-[12px] flex items-center justify-between text-[13px]">
                    {footer}
                </div>
            )}
        </div>
    );
};

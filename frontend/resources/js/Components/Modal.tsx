import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';

export interface ModalProps {
    isOpen: boolean;
    onClose: () => void;
    title?: string;
    description?: string;
    icon?: React.ReactNode;
    children: React.ReactNode;
    footer?: React.ReactNode;
    maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl' | 'popup';
}

const maxWidthStyles = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '3xl': 'max-w-3xl',
    '4xl': 'max-w-4xl',
    '5xl': 'max-w-5xl',
    popup: 'max-w-[620px]',
};

export const Modal: React.FC<ModalProps> = ({
    isOpen,
    onClose,
    title,
    description,
    icon,
    children,
    footer,
    maxWidth = 'md',
}) => {
    const dialogRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && isOpen) {
                onClose();
            }
        };

        if (isOpen) {
            document.body.style.overflow = 'hidden';
            window.addEventListener('keydown', handleKeyDown);
        } else {
            document.body.style.overflow = '';
        }

        return () => {
            document.body.style.overflow = '';
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, onClose]);

    return (
        <AnimatePresence>
            {isOpen && (
                <div className="fixed inset-0 z-50 overflow-y-auto">
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.16 }}
                        className="fixed inset-0 bg-[#0F171E]/60 backdrop-blur-[4px]"
                        onClick={onClose}
                        aria-hidden="true"
                    />

                    {/* Modal Dialog */}
                    <div className="min-h-full flex items-center justify-center p-4 text-center sm:p-5">
                        <motion.div
                            ref={dialogRef}
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby={title ? 'modal-title' : undefined}
                            initial={{ opacity: 0, scale: 0.96, y: 12 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.96, y: 12 }}
                            transition={{ type: 'spring', damping: 26, stiffness: 380 }}
                            className={`relative w-full ${maxWidthStyles[maxWidth]} max-h-[90vh] flex flex-col transform overflow-hidden rounded-[16px] bg-[color:var(--card)] text-[color:var(--text)] text-left border border-[color:var(--border-strong)] shadow-[0_24px_60px_-15px_rgba(15,23,42,0.28)] dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.72)] my-4`}
                        >
                            {/* Header */}
                            {(title || description) && (
                                <div className="px-5 sm:px-6 py-4 border-b border-[color:var(--border)] bg-[color:var(--soft-surface)]/45 flex items-start justify-between gap-3">
                                    <div className="flex items-start gap-3 min-w-0">
                                        {icon && (
                                            <div className="w-9 h-9 rounded-[10px] bg-[color:var(--primary)]/12 border border-[color:var(--primary)]/25 text-[color:var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                                                {icon}
                                            </div>
                                        )}
                                        <div className="min-w-0">
                                            {title && (
                                                <h3 id="modal-title" className="font-heading text-base font-semibold text-[color:var(--text)] leading-snug">
                                                    {title}
                                                </h3>
                                            )}
                                            {description && (
                                                <p className="text-[0.8125rem] text-[color:var(--muted)] mt-0.5 leading-normal">
                                                    {description}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={onClose}
                                        className="text-[color:var(--muted)] hover:text-[color:var(--text)] min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[10px] hover:bg-[color:var(--soft-surface)] transition cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2 shrink-0"
                                        aria-label="Close modal"
                                    >
                                        <X className="w-[18px] h-[18px] stroke-[2px]" />
                                    </button>
                                </div>
                            )}

                            {/* Body */}
                            <div className="px-5 sm:px-6 py-5 text-sm text-[color:var(--text)] overflow-y-auto flex-1">{children}</div>

                            {/* Footer */}
                            {footer && (
                                <div className="px-5 sm:px-6 py-3.5 bg-[color:var(--soft-surface)] border-t border-[color:var(--border)] flex items-center justify-end gap-2.5 rounded-b-[16px]">
                                    {footer}
                                </div>
                            )}
                        </motion.div>
                    </div>
                </div>
            )}
        </AnimatePresence>
    );
};

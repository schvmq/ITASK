import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import { modalOverlayVariant, modalPanelVariant } from '@/animations';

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
                    {/* Frosted Scrim */}
                    <motion.div
                        variants={modalOverlayVariant}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                        className="fixed inset-0 backdrop-blur-[3px]"
                        style={{ backgroundColor: 'var(--overlay-scrim)' }}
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
                            variants={modalPanelVariant}
                            initial="hidden"
                            animate="visible"
                            exit="exit"
                            className={`bg-[color:var(--surface)] border border-[color:var(--border)] rounded-[20px] shadow-[var(--shadow-modal)] relative w-full ${maxWidthStyles[maxWidth]} max-h-[90vh] flex flex-col transform overflow-hidden text-[color:var(--text)] text-left my-4`}
                        >
                            {/* Header */}
                            {(title || description) && (
                                <div className="px-5 sm:px-6 py-4 border-b border-[color:var(--border)] bg-[color:var(--card-surface)] flex items-start justify-between gap-3">
                                    <div className="flex items-start gap-3 min-w-0">
                                        {icon && (
                                            <div className="w-9 h-9 rounded-[12px] bg-[color:var(--primary)]/14 border border-[color:var(--primary)]/28 text-[color:var(--accent-text)] flex items-center justify-center shrink-0 mt-0.5">
                                                {icon}
                                            </div>
                                        )}
                                        <div className="min-w-0">
                                            {title && (
                                                <h3 id="modal-title" className="font-heading text-base font-semibold tracking-[-0.015em] text-[color:var(--text)] leading-snug">
                                                    {title}
                                                </h3>
                                            )}
                                            {description && (
                                                <p className="text-[0.8125rem] text-[color:var(--muted)] mt-0.5 leading-normal max-w-[65ch]">
                                                    {description}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={onClose}
                                        className="text-[color:var(--muted)] hover:text-[color:var(--text)] min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-[color:var(--soft-surface)] transition cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-2 shrink-0"
                                        aria-label="Close modal"
                                    >
                                        <X className="w-[18px] h-[18px] stroke-[2px]" />
                                    </button>
                                </div>
                            )}

                            {/* Body */}
                            <div className="px-5 sm:px-6 py-5 text-sm text-[color:var(--text)] overflow-y-auto flex-1">
                                {children}
                            </div>

                            {/* Footer */}
                            {footer && (
                                <div className="px-5 sm:px-6 py-3.5 bg-[color:var(--card-surface)] border-t border-[color:var(--border)] flex items-center justify-end gap-2.5 rounded-b-[20px]">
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

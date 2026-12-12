import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface SearchableUserOption {
    id: number;
    name: string;
    email?: string;
    note?: string | null;
}

interface SearchableUserSelectProps {
    users: SearchableUserOption[];
    value: number | null | undefined;
    onChange: (userId: number) => void;
    placeholder?: string;
    showEmail?: boolean;
    className?: string;
    buttonClassName?: string;
}

export const SearchableUserSelect: React.FC<SearchableUserSelectProps> = ({
    users,
    value,
    onChange,
    placeholder = '-- Select User --',
    showEmail = false,
    className = '',
    buttonClassName = '',
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number }>({
        top: 0,
        left: 0,
        width: 260,
    });

    const triggerRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);

    const selectedUser = useMemo(
        () => users.find((u) => Number(u.id) === Number(value)) ?? null,
        [users, value]
    );

    const filteredUsers = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return users;
        return users.filter(
            (u) =>
                u.name.toLowerCase().includes(q) ||
                (u.email && u.email.toLowerCase().includes(q))
        );
    }, [users, query]);

    const updatePosition = () => {
        const el = triggerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const minWidth = Math.max(rect.width, 260);
        const maxLeft = Math.max(8, window.innerWidth - minWidth - 8);
        setMenuPos({
            top: rect.bottom + 4,
            left: Math.min(rect.left, maxLeft),
            width: minWidth,
        });
    };

    useLayoutEffect(() => {
        if (!isOpen) return;
        updatePosition();
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) return;
        setQuery('');
        const focusTimer = setTimeout(() => searchInputRef.current?.focus({ preventScroll: true }), 10);

        const handleOutsideClick = (e: MouseEvent) => {
            const target = e.target as Node;
            if (
                triggerRef.current?.contains(target) ||
                menuRef.current?.contains(target)
            ) {
                return;
            }
            setIsOpen(false);
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsOpen(false);
        };

        const handleReposition = () => updatePosition();

        document.addEventListener('mousedown', handleOutsideClick);
        document.addEventListener('keydown', handleKeyDown);
        window.addEventListener('scroll', handleReposition, true);
        window.addEventListener('resize', handleReposition);

        return () => {
            clearTimeout(focusTimer);
            document.removeEventListener('mousedown', handleOutsideClick);
            document.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('scroll', handleReposition, true);
            window.removeEventListener('resize', handleReposition);
        };
    }, [isOpen]);

    return (
        <div className={`relative ${className}`}>
            <button
                ref={triggerRef}
                type="button"
                onClick={() => {
                    if (!isOpen) {
                        updatePosition();
                    }
                    setIsOpen((prev) => !prev);
                }}
                className={`w-full flex items-center justify-between gap-1.5 px-3 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] text-[0.8125rem] text-left hover:border-[color:var(--primary)] transition-colors cursor-pointer focus:outline-none focus:ring-1 focus:ring-[color:var(--primary)] ${buttonClassName}`}
            >
                <span className={`truncate ${selectedUser ? 'font-medium text-[color:var(--text)]' : 'text-slate-400 dark:text-slate-500'}`}>
                    {selectedUser
                        ? showEmail && selectedUser.email
                            ? `${selectedUser.name} (${selectedUser.email})`
                            : selectedUser.name
                        : placeholder}
                </span>
                <span className="flex items-center gap-1 shrink-0">
                    {selectedUser && (
                        <span
                            role="button"
                            tabIndex={-1}
                            title="Clear selection"
                            onClick={(e) => {
                                e.stopPropagation();
                                onChange(0);
                            }}
                            className="p-0.5 rounded hover:bg-[color:var(--soft-surface)] text-[color:var(--muted)] hover:text-[color:var(--text)]"
                        >
                            <X className="w-3 h-3" />
                        </span>
                    )}
                    <ChevronDown className="w-3.5 h-3.5 text-[color:var(--muted)]" />
                </span>
            </button>

            {isOpen &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div
                        ref={menuRef}
                        style={{
                            position: 'fixed',
                            top: menuPos.top,
                            left: menuPos.left,
                            width: menuPos.width,
                            zIndex: 9999,
                        }}
                        className="rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] shadow-xl overflow-hidden"
                    >
                        <div className="p-2 border-b border-[color:var(--border)] bg-[color:var(--soft-surface)]/50">
                            <div className="relative flex items-center">
                                <Search className="w-3.5 h-3.5 text-[color:var(--muted)] absolute left-2.5 pointer-events-none" />
                                <input
                                    ref={searchInputRef}
                                    type="text"
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' && filteredUsers.length > 0) {
                                            e.preventDefault();
                                            onChange(filteredUsers[0].id);
                                            setIsOpen(false);
                                        }
                                    }}
                                    placeholder="Search by name..."
                                    className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] placeholder:text-slate-400 dark:placeholder:text-slate-500 text-[0.8125rem] focus:outline-none focus:border-[color:var(--primary)]"
                                />
                                {query && (
                                    <button
                                        type="button"
                                        onClick={() => setQuery('')}
                                        className="absolute right-2 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                    >
                                        <X className="w-3 h-3" />
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="max-h-56 overflow-y-auto py-1">
                            <button
                                type="button"
                                onClick={() => {
                                    onChange(0);
                                    setIsOpen(false);
                                }}
                                className="w-full px-3 py-2 text-left text-[0.8125rem] text-slate-400 dark:text-slate-500 hover:bg-[color:var(--soft-surface)] cursor-pointer"
                            >
                                {placeholder}
                            </button>

                            {filteredUsers.length === 0 ? (
                                <div className="px-3 py-3 text-center text-[0.8125rem] text-slate-400 dark:text-slate-500">
                                    No matching accounts found
                                </div>
                            ) : (
                                filteredUsers.map((u) => {
                                    const isSelected = Number(u.id) === Number(value);
                                    return (
                                        <button
                                            key={u.id}
                                            type="button"
                                            onClick={() => {
                                                onChange(u.id);
                                                setIsOpen(false);
                                            }}
                                            className={`w-full px-3 py-2 text-left text-[0.8125rem] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                                isSelected
                                                    ? 'bg-[color:var(--primary)]/10 text-[color:var(--primary)] font-semibold'
                                                    : 'text-[color:var(--text)] hover:bg-[color:var(--soft-surface)]'
                                            }`}
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="truncate">
                                                    {u.name}
                                                    {u.note && (
                                                        <span className="ml-1.5 text-xs font-normal text-slate-400 dark:text-slate-500">
                                                            ({u.note})
                                                        </span>
                                                    )}
                                                </div>
                                                {showEmail && u.email && (
                                                    <div className="text-xs text-slate-400 dark:text-slate-500 truncate">
                                                        {u.email}
                                                    </div>
                                                )}
                                            </div>
                                            {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </div>,
                    document.body
                )}
        </div>
    );
};

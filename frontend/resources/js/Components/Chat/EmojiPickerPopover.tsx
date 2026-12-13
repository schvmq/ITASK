import React, { useMemo, useState } from 'react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { Search, Smile, X } from 'lucide-react';

interface EmojiPickerPopoverProps {
    onSelectEmoji: (emoji: string) => void;
    disabled?: boolean;
}

interface EmojiEntry {
    char: string;
    label: string;
    category: 'Smileys' | 'Reactions' | 'Events';
}

const EMOJI_CATALOG: EmojiEntry[] = [
    // Smileys
    { char: '😀', label: 'grinning happy smile', category: 'Smileys' },
    { char: '😃', label: 'smiley cheerful', category: 'Smileys' },
    { char: '😄', label: 'laugh joy', category: 'Smileys' },
    { char: '😁', label: 'beaming grin', category: 'Smileys' },
    { char: '😅', label: 'sweat grin relief', category: 'Smileys' },
    { char: '😂', label: 'tears joy lol haha', category: 'Smileys' },
    { char: '😊', label: 'blush warm smile', category: 'Smileys' },
    { char: '🙂', label: 'slightly smiling', category: 'Smileys' },
    { char: '😉', label: 'wink', category: 'Smileys' },
    { char: '😍', label: 'heart eyes love', category: 'Smileys' },
    { char: '🤩', label: 'star struck amazed', category: 'Smileys' },
    { char: '🤔', label: 'thinking hmm', category: 'Smileys' },
    { char: '😮', label: 'surprised wow', category: 'Smileys' },
    { char: '🥳', label: 'party celebrate', category: 'Smileys' },
    { char: '😎', label: 'cool sunglasses', category: 'Smileys' },
    { char: '😢', label: 'sad crying', category: 'Smileys' },
    // Reactions
    { char: '👍', label: 'thumbs up approve ok like', category: 'Reactions' },
    { char: '👎', label: 'thumbs down no', category: 'Reactions' },
    { char: '👏', label: 'clap applause congrats', category: 'Reactions' },
    { char: '🙌', label: 'raising hands hooray', category: 'Reactions' },
    { char: '🤝', label: 'handshake deal agreed', category: 'Reactions' },
    { char: '🙏', label: 'please thank you thanks', category: 'Reactions' },
    { char: '💪', label: 'strong muscle power', category: 'Reactions' },
    { char: '👌', label: 'ok hand perfect', category: 'Reactions' },
    { char: '👋', label: 'wave hello hi bye', category: 'Reactions' },
    { char: '❤️', label: 'heart love appreciate', category: 'Reactions' },
    { char: '💯', label: '100 percent perfect', category: 'Reactions' },
    { char: '👀', label: 'eyes looking review', category: 'Reactions' },
    // Events & Work
    { char: '🎉', label: 'party popper celebration done', category: 'Events' },
    { char: '✨', label: 'sparkles shine new', category: 'Events' },
    { char: '🔥', label: 'fire lit awesome', category: 'Events' },
    { char: '✅', label: 'check done complete approved', category: 'Events' },
    { char: '🚀', label: 'rocket launch ship', category: 'Events' },
    { char: '💡', label: 'idea lightbulb tip', category: 'Events' },
    { char: '📌', label: 'pin notice important', category: 'Events' },
    { char: '📅', label: 'calendar schedule date', category: 'Events' },
    { char: '⏰', label: 'alarm deadline reminder time', category: 'Events' },
    { char: '📝', label: 'memo note write minutes', category: 'Events' },
    { char: '📎', label: 'paperclip attachment file', category: 'Events' },
    { char: '🏆', label: 'trophy win award', category: 'Events' },
];

const DEFAULT_RECENT = ['👍', '❤️', '😂', '👏', '🎉', '🙏', '✅', '🔥'];

export const EmojiPickerPopover: React.FC<EmojiPickerPopoverProps> = ({
    onSelectEmoji,
    disabled = false,
}) => {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [activeCategory, setActiveCategory] = useState<'All' | 'Smileys' | 'Reactions' | 'Events'>('All');
    const [recent, setRecent] = useState<string[]>(() => {
        if (typeof window === 'undefined') return DEFAULT_RECENT;
        try {
            const raw = localStorage.getItem('itask_recent_emojis');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(0, 8);
            }
        } catch {
            // ignore
        }
        return DEFAULT_RECENT;
    });

    const filteredEmojis = useMemo(() => {
        const q = search.trim().toLowerCase();
        return EMOJI_CATALOG.filter((item) => {
            if (activeCategory !== 'All' && item.category !== activeCategory) return false;
            if (!q) return true;
            return item.label.includes(q) || item.char === q;
        });
    }, [search, activeCategory]);

    const handlePick = (emoji: string) => {
        onSelectEmoji(emoji);
        const updated = [emoji, ...recent.filter((e) => e !== emoji)].slice(0, 8);
        setRecent(updated);
        try {
            localStorage.setItem('itask_recent_emojis', JSON.stringify(updated));
        } catch {
            // ignore
        }
        setOpen(false);
    };

    return (
        <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
            <PopoverPrimitive.Trigger asChild>
                <button
                    type="button"
                    disabled={disabled}
                    className="msg-touch-target p-2.5 rounded-xl border border-[color:var(--border)] bg-[color:var(--soft-surface)] hover:bg-[color:var(--card)] text-[color:var(--muted)] hover:text-[color:var(--text)] transition-colors cursor-pointer disabled:opacity-50 shrink-0 msg-interactive"
                    aria-label="Insert emoji"
                    title="Emoji picker"
                >
                    <Smile className="w-4 h-4" />
                </button>
            </PopoverPrimitive.Trigger>

            <PopoverPrimitive.Portal>
                <PopoverPrimitive.Content
                    align="end"
                    side="top"
                    sideOffset={8}
                    collisionPadding={12}
                    className="z-[95] w-[290px] rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] shadow-xl outline-none overflow-hidden"
                >
                    {/* Search Input */}
                    <div className="p-2 border-b border-[color:var(--border)] bg-[color:var(--soft-surface)]/40 space-y-2">
                        <div className="relative flex items-center">
                            <Search className="w-3.5 h-3.5 text-[color:var(--muted)] absolute left-2.5 pointer-events-none" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search emoji..."
                                autoFocus
                                className="w-full h-7 pl-7 pr-6 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-xs text-[color:var(--text)] placeholder:text-[color:var(--muted)] focus:outline-none focus:border-[color:var(--accent)]"
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch('')}
                                    aria-label="Clear emoji search"
                                    className="absolute right-2 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            )}
                        </div>

                        <div className="flex items-center gap-1">
                            {(['All', 'Smileys', 'Reactions', 'Events'] as const).map((cat) => (
                                <button
                                    key={cat}
                                    type="button"
                                    onClick={() => setActiveCategory(cat)}
                                    className={`flex-1 py-1 rounded-md text-[0.6875rem] font-medium transition-colors cursor-pointer ${
                                        activeCategory === cat
                                            ? 'bg-[color:var(--accent)] text-white font-semibold'
                                            : 'text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--card)]'
                                    }`}
                                >
                                    {cat}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="p-2.5 max-h-[240px] overflow-y-auto space-y-2.5">
                        {!search.trim() && activeCategory === 'All' && (
                            <div>
                                <p className="text-[0.625rem] font-semibold uppercase tracking-wider text-[color:var(--muted)] px-1 mb-1">
                                    Frequently used
                                </p>
                                <div className="grid grid-cols-8 gap-1">
                                    {recent.map((emoji) => (
                                        <button
                                            key={`recent-${emoji}`}
                                            type="button"
                                            onClick={() => handlePick(emoji)}
                                            className="h-8 rounded-md hover:bg-[color:var(--soft-surface)] flex items-center justify-center text-base transition-transform hover:scale-110 cursor-pointer"
                                        >
                                            {emoji}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div>
                            {!search.trim() && activeCategory === 'All' && (
                                <p className="text-[0.625rem] font-semibold uppercase tracking-wider text-[color:var(--muted)] px-1 mb-1">
                                    All emojis
                                </p>
                            )}
                            {filteredEmojis.length === 0 ? (
                                <p className="py-5 text-center text-xs text-[color:var(--muted)]">
                                    No matching emojis
                                </p>
                            ) : (
                                <div className="grid grid-cols-8 gap-1">
                                    {filteredEmojis.map((item) => (
                                        <button
                                            key={`${item.category}-${item.char}`}
                                            type="button"
                                            title={item.label}
                                            onClick={() => handlePick(item.char)}
                                            className="h-8 rounded-md hover:bg-[color:var(--soft-surface)] flex items-center justify-center text-base transition-transform hover:scale-110 cursor-pointer"
                                        >
                                            {item.char}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </PopoverPrimitive.Content>
            </PopoverPrimitive.Portal>
        </PopoverPrimitive.Root>
    );
};

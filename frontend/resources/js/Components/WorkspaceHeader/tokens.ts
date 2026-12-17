/**
 * Shared sizing and spacing tokens for the unified Option C WorkspaceHeader system.
 * Editing these values updates Event, Committee, and Deliverable headers together.
 */
export const WORKSPACE_HEADER_TOKENS = {
    shell: 'bg-[color:var(--background)] border-b border-[color:var(--border)]',
    outerWithTabs: 'w-full px-4 sm:px-6 pt-4 pb-0',
    outerNoTabs: 'w-full px-4 sm:px-6 pt-4 pb-4',

    titleRow: 'flex items-start justify-between gap-4',
    titleGroup: 'flex items-center gap-2.5 min-w-0 flex-1 flex-wrap',
    titleText:
        'text-[1.375rem] sm:text-[1.5rem] font-bold tracking-tight text-[color:var(--text)] leading-tight truncate',
    statusPill:
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs sm:text-[0.8125rem] font-semibold border shrink-0 leading-snug',
    statusDot: 'w-2 h-2 rounded-full shrink-0',

    propertiesBlock: 'mt-3',
    propertiesGrid: 'grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-2.5',
    propertyColumn: 'space-y-2.5 min-w-0',
    propertyRow: 'flex items-center gap-3 min-w-0 leading-[1.3]',
    propertyRowMultiline: 'flex items-start gap-3 min-w-0 leading-[1.35]',
    propertyLabelGroup: 'inline-flex items-center gap-2 w-[124px] shrink-0',
    propertyLabelGroupMultiline:
        'inline-flex items-center gap-2 w-[124px] shrink-0 pt-0.5',
    propertyIcon: 'w-4 h-4 text-[color:var(--muted)] shrink-0',
    propertyLabel: 'text-[0.8125rem] font-normal text-[color:var(--muted)] truncate',
    propertyValue: 'text-sm font-medium text-[color:var(--text)] min-w-0 flex-1 truncate',
    propertyValueMultiline:
        'text-sm font-normal text-[color:var(--muted)] min-w-0 flex-1 line-clamp-2',

    descriptionFallback:
        'mt-2.5 text-sm font-normal text-[color:var(--muted)] line-clamp-2 leading-[1.35]',

    progressBlock: 'relative group/prog mt-3.5 w-full',
    progressHeaderRow:
        'flex items-center justify-between gap-4 flex-wrap text-[0.8125rem] leading-tight',
    progressLabel: 'font-medium text-[color:var(--muted)]',
    progressRightGroup: 'flex items-center gap-4 flex-wrap shrink-0',
    progressLegend:
        'hidden sm:inline-flex items-center gap-3 text-xs leading-none text-[color:var(--muted)]',
    progressLegendItem: 'inline-flex items-center gap-1.5',
    progressLegendDot: 'w-2 h-2 rounded-full shrink-0',
    progressPercentage: 'font-semibold text-[color:var(--text)] tabular-nums',
    progressTrack:
        'mt-2 w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex',

    tabsWrapper: 'mt-3',
    tabsNav: 'flex items-center gap-5 sm:gap-6 overflow-x-auto',
    tabButtonBase:
        'py-2.5 px-0.5 text-sm leading-tight border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0',
    tabButtonActive:
        'border-[color:var(--primary)] text-[color:var(--primary)] font-semibold',
    tabButtonInactive:
        'border-transparent text-[color:var(--muted)] hover:text-[color:var(--text)] font-medium',
    tabBadgeBase:
        'text-xs font-semibold px-1.5 py-0.5 leading-none rounded-full border tabular-nums',
    tabBadgeActive:
        'bg-orange-50 dark:bg-orange-950/40 text-[color:var(--primary)] border-orange-200 dark:border-orange-800/50',
    tabBadgeInactive:
        'bg-[color:var(--soft-surface)] text-[color:var(--muted)] border-[color:var(--border)]',
} as const;

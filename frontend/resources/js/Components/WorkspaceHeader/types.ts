import type React from 'react';

export interface StatusSegmentCounts {
    completed: number;
    underReview: number;
    inProgress: number;
    returned?: number;
    toDo: number;
    total: number;
    unitLabel: string;
}

export interface WorkspaceHeaderBadge {
    label: string;
    pillClassName: string;
    dotClassName?: string;
}

export interface WorkspaceHeaderPropertyItem {
    key: string;
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    value: React.ReactNode;
    title?: string;
    column?: 'left' | 'right';
    multiline?: boolean;
}

export interface WorkspaceHeaderTabItem {
    key: string;
    label: string;
    count?: number;
}

export interface WorkspaceHeaderProps {
    title: string;
    badge?: WorkspaceHeaderBadge | null;
    primaryAction?: React.ReactNode;
    overflowMenu?: React.ReactNode;
    topBanners?: React.ReactNode;
    properties: WorkspaceHeaderPropertyItem[];
    description?: string | null;
    progress: {
        label: string;
        percentage: number;
        segments?: StatusSegmentCounts;
    };
    tabs?: WorkspaceHeaderTabItem[];
    activeTab?: string;
    onSelectTab?: (key: string) => void;
}

import React from 'react';
import { Badge } from '@/Components/Badge';
import { MyTask } from './types';

export function getDaysDiff(dueDateStr: string | null): number | null {
    if (!dueDateStr) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const parts = dueDateStr.split('-');
    if (parts.length !== 3) return null;
    const dueDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    dueDate.setHours(0, 0, 0, 0);

    const diffTime = dueDate.getTime() - today.getTime();
    return Math.round(diffTime / (1000 * 60 * 60 * 24));
}

export function renderDaysBadge(task: MyTask, isDone: boolean) {
    if (isDone) {
        return <Badge variant="accent">Completed</Badge>;
    }

    const diffDays = getDaysDiff(task.due_date);
    if (diffDays === null) {
        return <span className="text-[12px] text-[color:var(--muted)]">—</span>;
    }

    if (diffDays < 0 || task.is_overdue) {
        return (
            <Badge variant="danger">
                {Math.abs(diffDays)}d overdue
            </Badge>
        );
    }

    if (diffDays === 0) {
        return <Badge variant="secondary">Due today</Badge>;
    }

    if (diffDays <= 7) {
        return <Badge variant="secondary">{diffDays}d left</Badge>;
    }

    return (
        <span className="text-[12px] text-[color:var(--muted)] tabular-nums">
            {diffDays}d
        </span>
    );
}

export function renderPriorityBadge(priority?: string) {
    const p = (priority || 'Medium').toLowerCase();
    if (p === 'urgent') {
        return <Badge variant="danger">Urgent</Badge>;
    }
    if (p === 'high') {
        return <Badge variant="secondary">High</Badge>;
    }
    if (p === 'medium') {
        return <Badge variant="soft">Medium</Badge>;
    }
    return <Badge variant="soft">Low</Badge>;
}

export function getHierarchyRank(task: MyTask, isDone: boolean): number {
    if (isDone) return 7;
    const diff = getDaysDiff(task.due_date);
    if (task.is_overdue || (diff !== null && diff < 0)) return 1;
    if (task.status === 'Returned') return 2;
    if (diff === 0) return 3;
    if (task.status === 'Under Review') return 4;
    if (task.is_approaching || (diff !== null && diff <= 7)) return 5;
    return 6;
}

export const KANBAN_COLUMNS = [
    { id: 'To Do', title: 'To Do', color: 'border-slate-500/30' },
    { id: 'In Progress', title: 'In Progress', color: 'border-blue-500/30' },
    { id: 'Under Review', title: 'Under Review', color: 'border-amber-500/30' },
    { id: 'Returned', title: 'Returned', color: 'border-rose-500/30' },
    { id: 'Completed', title: 'Completed', color: 'border-emerald-500/30' },
];

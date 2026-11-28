import React, { useState, useMemo, useCallback, useRef } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import { motion, AnimatePresence } from 'motion/react';
import { staggerContainer, cardVariant, rowVariant } from '@/animations';
import { AppLayout } from '@/Layouts/AppLayout';
import {
    Search,
    X,
    CheckSquare,
    AlertCircle,
    Clock,
    Filter,
    Calendar,
    FolderOpen,
    CheckCircle2,
    ClipboardCheck,
    List,
    LayoutGrid,
    ExternalLink,
    Flag,
    AlertTriangle,
    Layers,
    Tag,
    ChevronRight,
    Plus,
    Paperclip,
    UploadCloud,
    Download,
    Trash2,
} from 'lucide-react';
import { Button } from '@/Components/Button';
import { Badge } from '@/Components/Badge';
import { Card } from '@/Components/Card';
import { Checkbox } from '@/Components/Checkbox';
import { Modal } from '@/Components/Modal';
import { Pagination } from '@/Components/Pagination';
import { EmptyState } from '@/Components/EmptyState';
import { getProgressBarGradient, calculateProgressPercentage } from '@/lib/progress';
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetDescription,
} from '@/Components/ui/sheet';

// ─── Types ────────────────────────────────────────────────────────────────────

interface TaskProject {
    id: string;
    title: string;
    status: string;
}

interface TaskCommittee {
    id: string;
    name: string;
}

interface TaskActivity {
    id: string;
    title: string;
    status: string;
    due_date_formatted: string | null;
}

interface ChecklistItem {
    id: string;
    content: string;
    is_completed: boolean;
    order: number;
}

interface TaskEvidenceItem {
    id: string;
    original_name: string;
    file_size_formatted: string;
    remarks?: string | null;
    uploaded_at?: string | null;
    download_url: string;
    can?: {
        delete?: boolean;
    };
}

interface MyTask {
    id: string;
    title: string;
    description: string | null;
    status: string;
    priority?: string;
    due_date: string | null;
    due_date_formatted: string | null;
    requires_review: boolean;
    is_overdue: boolean;
    is_approaching: boolean;
    is_mine: boolean;
    assignee: { id: number; name: string } | null;
    project: TaskProject;
    committee: TaskCommittee;
    activity: TaskActivity;
    checklist_total: number;
    checklist_completed: number;
    checklist_items?: ChecklistItem[];
    evidences?: TaskEvidenceItem[];
    can?: {
        uploadEvidence?: boolean;
    };
    action_url: string;
}

interface TaskStats {
    total: number;
    todo: number;
    in_progress: number;
    under_review: number;
    completed: number;
    returned: number;
    overdue: number;
}

interface MyTasksIndexProps {
    tasks: MyTask[];
    stats: TaskStats;
    roleContext: 'leader' | 'staff' | 'member';
}

function getDaysDiff(dueDateStr: string | null): number | null {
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

function renderDaysBadge(task: MyTask, isDone: boolean) {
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

function renderPriorityBadge(priority?: string) {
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

function getHierarchyRank(task: MyTask, isDone: boolean): number {
    if (isDone) return 7;
    const diff = getDaysDiff(task.due_date);
    if (task.is_overdue || (diff !== null && diff < 0)) return 1;
    if (task.status === 'Returned') return 2;
    if (diff === 0) return 3;
    if (task.status === 'Under Review') return 4;
    if (task.is_approaching || (diff !== null && diff <= 7)) return 5;
    return 6;
}

const KANBAN_COLUMNS = [
    { id: 'To Do', title: 'To Do', color: 'border-slate-500/30' },
    { id: 'In Progress', title: 'In Progress', color: 'border-blue-500/30' },
    { id: 'Under Review', title: 'Under Review', color: 'border-amber-500/30' },
    { id: 'Returned', title: 'Returned', color: 'border-rose-500/30' },
    { id: 'Completed', title: 'Completed', color: 'border-emerald-500/30' },
];

export default function MyTasksIndex({ tasks = [], stats, roleContext }: MyTasksIndexProps) {
    const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
    const initialStatus = searchParams.get('status') || 'ALL';
    const initialProject = searchParams.get('project') || 'ALL';
    const initialPriority = searchParams.get('priority') || 'ALL';
    const initialDueDate = searchParams.get('due') || 'ALL';
    const initialView = (searchParams.get('view') as 'list' | 'board') || 'list';
    const initialGroup = searchParams.get('group') || 'hierarchy';
    const initialSearch = searchParams.get('q') || '';
    const initialPage = parseInt(searchParams.get('page') || '1', 10);
    const initialSize = parseInt(searchParams.get('size') || '10', 10);

    const [viewMode, setViewMode] = useState<'list' | 'board'>(initialView);
    const [statusFilter, setStatusFilter] = useState<string>(initialStatus);
    const [projectFilter, setProjectFilter] = useState<string>(initialProject);
    const [priorityFilter, setPriorityFilter] = useState<string>(initialPriority);
    const [dueDateFilter, setDueDateFilter] = useState<string>(initialDueDate);
    const [groupBy, setGroupBy] = useState<string>(initialGroup);
    const [searchTerm, setSearchTerm] = useState<string>(initialSearch);
    const [currentPage, setCurrentPage] = useState<number>(Number.isInteger(initialPage) && initialPage > 0 ? initialPage : 1);
    const [pageSize, setPageSize] = useState<number>([10, 25, 50].includes(initialSize) ? initialSize : 10);

    // Selected task for slide-over detail Sheet
    const [selectedTask, setSelectedTask] = useState<MyTask | null>(null);
    const [isUploadingEvidence, setIsUploadingEvidence] = useState(false);
    const [evidenceRemarks, setEvidenceRemarks] = useState('');
    const [evidenceError, setEvidenceError] = useState<string | null>(null);
    const [statusGateError, setStatusGateError] = useState<string | null>(null);
    const evidenceFileInputRef = useRef<HTMLInputElement | null>(null);

    const activeSelectedTask = useMemo(() => {
        if (!selectedTask) return null;
        return tasks.find((t) => t.id === selectedTask.id) ?? selectedTask;
    }, [selectedTask, tasks]);

    const handleUploadTaskEvidence = (task: MyTask, file: File) => {
        if (!file || isUploadingEvidence) return;
        setIsUploadingEvidence(true);
        setEvidenceError(null);
        setStatusGateError(null);
        router.post(
            `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}/tasks/${task.id}/evidence`,
            {
                file,
                remarks: evidenceRemarks.trim() || null,
            },
            {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    setEvidenceRemarks('');
                },
                onError: (errors) => {
                    const first = Object.values(errors)[0];
                    setEvidenceError(first ? String(first) : 'Failed to upload evidence.');
                },
                onFinish: () => {
                    setIsUploadingEvidence(false);
                    if (evidenceFileInputRef.current) {
                        evidenceFileInputRef.current.value = '';
                    }
                },
            }
        );
    };

    const handleDeleteTaskEvidence = (task: MyTask, evidenceId: string) => {
        setEvidenceError(null);
        router.delete(
            `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}/tasks/${task.id}/evidence/${evidenceId}`,
            {
                preserveScroll: true,
            }
        );
    };

    // Track locally completing tasks for optimistic UI
    const [completingTaskIds, setCompletingTaskIds] = useState<Set<string>>(new Set());
    const [locallyCompletedTaskIds, setLocallyCompletedTaskIds] = useState<Set<string>>(new Set());
    const [locallyUncompletedTaskIds, setLocallyUncompletedTaskIds] = useState<Set<string>>(new Set());
    const [listGateError, setListGateError] = useState<{ task: MyTask; message: string } | null>(null);
    const [taskPendingUncomplete, setTaskPendingUncomplete] = useState<MyTask | null>(null);

    // Local checklist status map: checklistId -> boolean
    const [checklistLocalState, setChecklistLocalState] = useState<Record<string, boolean>>({});

    const isTaskCompleted = useCallback((taskId: string, initialStatus: string) => {
        const idStr = String(taskId);
        if (locallyCompletedTaskIds.has(idStr)) return true;
        if (locallyUncompletedTaskIds.has(idStr)) return false;
        return initialStatus === 'Completed';
    }, [locallyCompletedTaskIds, locallyUncompletedTaskIds]);

    const updateUrlParams = useCallback(
        (newView: 'list' | 'board', newStatus: string, newProject: string, newPriority: string, newDue: string, newGroup: string, newQuery: string, newPage: number, newSize: number) => {
            if (typeof window === 'undefined') return;
            const url = new URL(window.location.href);
            if (newView !== 'list') url.searchParams.set('view', newView); else url.searchParams.delete('view');
            if (newStatus !== 'ALL') url.searchParams.set('status', newStatus); else url.searchParams.delete('status');
            if (newProject !== 'ALL') url.searchParams.set('project', newProject); else url.searchParams.delete('project');
            if (newPriority !== 'ALL') url.searchParams.set('priority', newPriority); else url.searchParams.delete('priority');
            if (newDue !== 'ALL') url.searchParams.set('due', newDue); else url.searchParams.delete('due');
            if (newGroup !== 'hierarchy') url.searchParams.set('group', newGroup); else url.searchParams.delete('group');
            if (newQuery) url.searchParams.set('q', newQuery); else url.searchParams.delete('q');
            url.searchParams.set('page', String(newPage));
            url.searchParams.set('size', String(newSize));
            window.history.replaceState({}, '', url.toString());
        },
        []
    );

    const handleViewToggle = (mode: 'list' | 'board') => {
        setViewMode(mode);
        updateUrlParams(mode, statusFilter, projectFilter, priorityFilter, dueDateFilter, groupBy, searchTerm, currentPage, pageSize);
    };

    const handleStatusFilterChange = (status: string) => {
        setStatusFilter(status);
        setCurrentPage(1);
        updateUrlParams(viewMode, status, projectFilter, priorityFilter, dueDateFilter, groupBy, searchTerm, 1, pageSize);
    };

    const handleProjectFilterChange = (proj: string) => {
        setProjectFilter(proj);
        setCurrentPage(1);
        updateUrlParams(viewMode, statusFilter, proj, priorityFilter, dueDateFilter, groupBy, searchTerm, 1, pageSize);
    };

    const handlePriorityFilterChange = (pri: string) => {
        setPriorityFilter(pri);
        setCurrentPage(1);
        updateUrlParams(viewMode, statusFilter, projectFilter, pri, dueDateFilter, groupBy, searchTerm, 1, pageSize);
    };

    const handleDueDateFilterChange = (due: string) => {
        setDueDateFilter(due);
        setCurrentPage(1);
        updateUrlParams(viewMode, statusFilter, projectFilter, priorityFilter, due, groupBy, searchTerm, 1, pageSize);
    };

    const handleGroupByChange = (grp: string) => {
        setGroupBy(grp);
        updateUrlParams(viewMode, statusFilter, projectFilter, priorityFilter, dueDateFilter, grp, searchTerm, currentPage, pageSize);
    };

    const handleSearchChange = (query: string) => {
        setSearchTerm(query);
        setCurrentPage(1);
        updateUrlParams(viewMode, statusFilter, projectFilter, priorityFilter, dueDateFilter, groupBy, query, 1, pageSize);
    };

    const handlePageChange = (page: number) => {
        setCurrentPage(page);
        updateUrlParams(viewMode, statusFilter, projectFilter, priorityFilter, dueDateFilter, groupBy, searchTerm, page, pageSize);
    };

    const handlePageSizeChange = (size: number) => {
        setPageSize(size);
        setCurrentPage(1);
        updateUrlParams(viewMode, statusFilter, projectFilter, priorityFilter, dueDateFilter, groupBy, searchTerm, 1, size);
    };

    // Derive project options
    const projectOptions = useMemo(() => {
        const map = new Map<string, string>();
        tasks.forEach((t) => map.set(t.project.id, t.project.title));
        return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
    }, [tasks]);

    // Universal Task Completion Toggle
    const handleToggleTaskCompletion = (task: MyTask, confirmedUncomplete = false) => {
        if (!task.is_mine) {
            router.visit(task.action_url);
            return;
        }

        const isDone = isTaskCompleted(task.id, task.status);
        setListGateError(null);

        if (!isDone && task.requires_review && (task.evidences?.length ?? 0) === 0) {
            setListGateError({
                task,
                message: `Cannot check off "${task.title}" yet — attach at least 1 Evidence / MOV file in Details before submitting for review.`,
            });
            return;
        }
        if (task.status === 'Under Review') {
            setListGateError({
                task,
                message: `"${task.title}" is currently under Chairperson review and cannot be checked off until reviewed.`,
            });
            return;
        }
        if (isDone && !confirmedUncomplete) {
            setTaskPendingUncomplete(task);
            return;
        }

        if (isDone) {
            setLocallyCompletedTaskIds((prev) => {
                const next = new Set(prev);
                next.delete(task.id);
                return next;
            });
            setLocallyUncompletedTaskIds((prev) => new Set(prev).add(task.id));
        } else {
            setLocallyUncompletedTaskIds((prev) => {
                const next = new Set(prev);
                next.delete(task.id);
                return next;
            });
            setLocallyCompletedTaskIds((prev) => new Set(prev).add(task.id));
        }

        const newCompleting = new Set(completingTaskIds);
        newCompleting.add(task.id);
        setCompletingTaskIds(newCompleting);

        if (!isDone && task.requires_review) {
            router.post(
                `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}/tasks/${task.id}/submit`,
                {},
                {
                    preserveScroll: true,
                    onError: () => {
                        setLocallyCompletedTaskIds((prev) => {
                            const next = new Set(prev);
                            next.delete(task.id);
                            return next;
                        });
                        setLocallyUncompletedTaskIds((prev) => new Set(prev).add(task.id));
                    },
                    onFinish: () => {
                        setCompletingTaskIds((prev) => {
                            const next = new Set(prev);
                            next.delete(task.id);
                            return next;
                        });
                    },
                }
            );
        } else {
            const nextStatus = isDone ? 'In Progress' : 'Completed';
            router.patch(
                `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}/tasks/${task.id}`,
                { status: nextStatus },
                {
                    preserveScroll: true,
                    onError: () => {
                        if (isDone) {
                            setLocallyCompletedTaskIds((prev) => new Set(prev).add(task.id));
                            setLocallyUncompletedTaskIds((prev) => {
                                const next = new Set(prev);
                                next.delete(task.id);
                                return next;
                            });
                        } else {
                            setLocallyCompletedTaskIds((prev) => {
                                const next = new Set(prev);
                                next.delete(task.id);
                                return next;
                            });
                            setLocallyUncompletedTaskIds((prev) => new Set(prev).add(task.id));
                        }
                    },
                    onFinish: () => {
                        setCompletingTaskIds((prev) => {
                            const next = new Set(prev);
                            next.delete(task.id);
                            return next;
                        });
                    },
                }
            );
        }
    };

    // Change task status directly (used in slide-over Sheet)
    const handleChangeTaskStatus = (task: MyTask, newStatus: string) => {
        if (!task.is_mine) return;
        setStatusGateError(null);

        if (task.requires_review && (newStatus === 'Under Review' || newStatus === 'Completed')) {
            if ((task.evidences?.length ?? 0) === 0) {
                setStatusGateError('Please attach at least one Evidence / MOV file below before submitting this task for review.');
                return;
            }
        }

        if (newStatus === 'Under Review' || (newStatus === 'Completed' && task.requires_review)) {
            router.post(
                `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}/tasks/${task.id}/submit`,
                {},
                {
                    preserveScroll: true,
                    onSuccess: () => {
                        if (selectedTask?.id === task.id) {
                            setSelectedTask({ ...selectedTask, status: 'Under Review' });
                        }
                    },
                    onError: (errors) => {
                        const first = Object.values(errors)[0];
                        if (first) setStatusGateError(String(first));
                    },
                }
            );
        } else {
            router.patch(
                `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}/tasks/${task.id}`,
                { status: newStatus },
                {
                    preserveScroll: true,
                    onSuccess: () => {
                        if (selectedTask?.id === task.id) {
                            setSelectedTask({ ...selectedTask, status: newStatus });
                        }
                    },
                    onError: (errors) => {
                        const first = Object.values(errors)[0];
                        if (first) setStatusGateError(String(first));
                    },
                }
            );
        }
    };

    // Toggle Checklist item inside Sheet
    const handleToggleChecklistItem = (task: MyTask, item: ChecklistItem) => {
        const currentVal = checklistLocalState[item.id] !== undefined ? checklistLocalState[item.id] : item.is_completed;
        const nextVal = !currentVal;

        setChecklistLocalState((prev) => ({ ...prev, [item.id]: nextVal }));

        router.patch(
            `/projects/${task.project.id}/committees/${task.committee.id}/activities/${task.activity.id}/tasks/${task.id}/checklist/${item.id}`,
            {
                is_completed: nextVal,
                content: item.content,
                order: item.order,
            },
            {
                preserveScroll: true,
                onError: () => {
                    setChecklistLocalState((prev) => ({ ...prev, [item.id]: currentVal }));
                },
            }
        );
    };

    // ── Reactive Progress Bar & Metrics Calculations ──
    const completedTasksCount = useMemo(() => {
        return tasks.filter((t) => isTaskCompleted(t.id, t.status)).length;
    }, [tasks, isTaskCompleted]);

    const totalTasksCount = tasks.length;
    const percentDone = calculateProgressPercentage(completedTasksCount, totalTasksCount);

    const overdueCount = useMemo(() => {
        return tasks.filter((t) => {
            if (isTaskCompleted(t.id, t.status)) return false;
            const diff = getDaysDiff(t.due_date);
            return t.is_overdue || (diff !== null && diff < 0);
        }).length;
    }, [tasks, isTaskCompleted]);

    const returnedCount = useMemo(() => {
        return tasks.filter((t) => !isTaskCompleted(t.id, t.status) && t.status === 'Returned').length;
    }, [tasks, isTaskCompleted]);

    const dueTodayCount = useMemo(() => {
        return tasks.filter((t) => {
            if (isTaskCompleted(t.id, t.status)) return false;
            const diff = getDaysDiff(t.due_date);
            return diff === 0;
        }).length;
    }, [tasks, isTaskCompleted]);

    const inReviewCount = useMemo(() => {
        return tasks.filter((t) => !isTaskCompleted(t.id, t.status) && t.status === 'Under Review').length;
    }, [tasks, isTaskCompleted]);

    const dueThisWeekCount = useMemo(() => {
        return tasks.filter((t) => {
            if (isTaskCompleted(t.id, t.status)) return false;
            const diff = getDaysDiff(t.due_date);
            return diff !== null && diff > 0 && diff <= 7;
        }).length;
    }, [tasks, isTaskCompleted]);

    // Hierarchy ordered tasks for quick checklist
    const hierarchyOrderedTasks = useMemo(() => {
        return [...tasks].sort((a, b) => {
            const aDone = isTaskCompleted(a.id, a.status);
            const bDone = isTaskCompleted(b.id, b.status);
            if (aDone !== bDone) return aDone ? 1 : -1;

            const rankDiff = getHierarchyRank(a, aDone) - getHierarchyRank(b, bDone);
            if (rankDiff !== 0) return rankDiff;

            return (a.due_date || '9999-99-99').localeCompare(b.due_date || '9999-99-99');
        });
    }, [tasks, isTaskCompleted]);

    // Filter tasks based on search, project, status, priority, and due date
    const filteredTasks = useMemo(() => {
        return tasks.filter((task) => {
            if (projectFilter !== 'ALL' && task.project.id !== projectFilter) {
                return false;
            }

            const isDone = isTaskCompleted(task.id, task.status);
            if (statusFilter !== 'ALL') {
                if (statusFilter === 'ACTIVE' && isDone) return false;
                if (statusFilter === 'Completed' && !isDone) return false;
                if (statusFilter !== 'ACTIVE' && statusFilter !== 'Completed' && task.status !== statusFilter) return false;
            }

            if (priorityFilter !== 'ALL') {
                const p = (task.priority || 'Medium').toLowerCase();
                if (p !== priorityFilter.toLowerCase()) return false;
            }

            if (dueDateFilter !== 'ALL') {
                const diff = getDaysDiff(task.due_date);
                if (dueDateFilter === 'overdue' && !(task.is_overdue || (diff !== null && diff < 0))) return false;
                if (dueDateFilter === 'today' && diff !== 0) return false;
                if (dueDateFilter === 'this_week' && !(diff !== null && diff > 0 && diff <= 7)) return false;
                if (dueDateFilter === 'later' && !(diff === null || diff > 7)) return false;
            }

            if (searchTerm.trim() !== '') {
                const query = searchTerm.toLowerCase();
                const matchesTask = task.title.toLowerCase().includes(query);
                const matchesDesc = (task.description || '').toLowerCase().includes(query);
                const matchesActivity = task.activity.title.toLowerCase().includes(query);
                const matchesCommittee = task.committee.name.toLowerCase().includes(query);
                const matchesProject = task.project.title.toLowerCase().includes(query);
                if (!matchesTask && !matchesDesc && !matchesActivity && !matchesCommittee && !matchesProject) {
                    return false;
                }
            }

            return true;
        });
    }, [tasks, projectFilter, statusFilter, priorityFilter, dueDateFilter, searchTerm, isTaskCompleted]);

    // Pagination calculations
    const totalItems = filteredTasks.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safePage = Math.min(currentPage, Math.max(1, totalPages));

    const paginatedTasks = useMemo(() => {
        if (viewMode === 'board') return filteredTasks;
        const start = (safePage - 1) * pageSize;
        return filteredTasks.slice(start, start + pageSize);
    }, [filteredTasks, safePage, pageSize, viewMode]);

    // Grouping tasks for List View based on groupBy
    const groupedListTasks = useMemo(() => {
        if (groupBy === 'priority') {
            const groups: { [key: string]: MyTask[] } = {
                Urgent: [],
                High: [],
                Medium: [],
                Low: [],
            };
            paginatedTasks.forEach((t) => {
                const p = t.priority || 'Medium';
                if (!groups[p]) groups[p] = [];
                groups[p].push(t);
            });
            return Object.entries(groups)
                .map(([name, tList]) => ({ id: name, title: `${name} Priority`, tasks: tList }))
                .filter((g) => g.tasks.length > 0);
        }

        if (groupBy === 'project') {
            const map = new Map<string, { title: string; tasks: MyTask[] }>();
            paginatedTasks.forEach((t) => {
                if (!map.has(t.project.id)) {
                    map.set(t.project.id, { title: t.project.title, tasks: [] });
                }
                map.get(t.project.id)!.tasks.push(t);
            });
            return Array.from(map.entries()).map(([id, val]) => ({ id, title: val.title, tasks: val.tasks }));
        }

        if (groupBy === 'status') {
            const groups: { [key: string]: MyTask[] } = {
                'To Do': [],
                'In Progress': [],
                'Under Review': [],
                Returned: [],
                Completed: [],
            };
            paginatedTasks.forEach((t) => {
                const st = isTaskCompleted(t.id, t.status) ? 'Completed' : t.status;
                if (!groups[st]) groups[st] = [];
                groups[st].push(t);
            });
            return Object.entries(groups)
                .map(([name, tList]) => ({ id: name, title: name, tasks: tList }))
                .filter((g) => g.tasks.length > 0);
        }

        if (groupBy === 'due_date') {
            const overdue: MyTask[] = [];
            const today: MyTask[] = [];
            const thisWeek: MyTask[] = [];
            const later: MyTask[] = [];
            const completed: MyTask[] = [];

            paginatedTasks.forEach((t) => {
                if (isTaskCompleted(t.id, t.status)) {
                    completed.push(t);
                    return;
                }
                const diff = getDaysDiff(t.due_date);
                if (t.is_overdue || (diff !== null && diff < 0)) overdue.push(t);
                else if (diff === 0) today.push(t);
                else if (diff !== null && diff <= 7) thisWeek.push(t);
                else later.push(t);
            });

            return [
                { id: 'overdue', title: 'Overdue', tasks: overdue },
                { id: 'today', title: 'Due Today', tasks: today },
                { id: 'this_week', title: 'Due This Week', tasks: thisWeek },
                { id: 'later', title: 'Later', tasks: later },
                { id: 'completed', title: 'Completed', tasks: completed },
            ].filter((g) => g.tasks.length > 0);
        }

        // Default Hierarchy grouping
        const overdue: MyTask[] = [];
        const returned: MyTask[] = [];
        const today: MyTask[] = [];
        const inReview: MyTask[] = [];
        const thisWeek: MyTask[] = [];
        const later: MyTask[] = [];
        const completed: MyTask[] = [];

        paginatedTasks.forEach((task) => {
            const isDone = isTaskCompleted(task.id, task.status);
            if (isDone) {
                completed.push(task);
                return;
            }
            if (task.status === 'Returned') {
                returned.push(task);
                return;
            }
            if (task.status === 'Under Review') {
                inReview.push(task);
                return;
            }
            const diff = getDaysDiff(task.due_date);
            if (diff === null) {
                later.push(task);
            } else if (diff < 0 || task.is_overdue) {
                overdue.push(task);
            } else if (diff === 0) {
                today.push(task);
            } else if (diff <= 7) {
                thisWeek.push(task);
            } else {
                later.push(task);
            }
        });

        return [
            { id: 'overdue', title: 'Overdue (Critical)', tasks: overdue },
            { id: 'returned', title: 'Revision Required', tasks: returned },
            { id: 'today', title: 'Due Today', tasks: today },
            { id: 'under_review', title: 'Under Review', tasks: inReview },
            { id: 'this_week', title: 'Due This Week', tasks: thisWeek },
            { id: 'later', title: 'Later & Active', tasks: later },
            ...(completed.length > 0 ? [{ id: 'completed', title: 'Completed', tasks: completed }] : []),
        ].filter((group) => group.tasks.length > 0);
    }, [paginatedTasks, isTaskCompleted, groupBy]);

    return (
        <AppLayout hidePageHeadingBanner={true}>
            <Head title="My Tasks" />

            <div className="space-y-6">
                {/* ══ 1. Page Header with List vs Board View Toggle ══ */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[color:var(--border)]">
                    <div>
                        <h1 className="text-[26px] font-bold text-[color:var(--text)] tracking-tight">
                            My Tasks
                        </h1>
                        <p className="text-[14px] text-[color:var(--muted)] mt-1">
                            Your personal task hub across all events. Track deadlines, checklists, and submit deliverables.
                        </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 flex-wrap">
                        {/* List vs Board Toggle Buttons */}
                        <div className="inline-flex items-center p-1 rounded-lg bg-[color:var(--soft-surface)] border border-[color:var(--border)]" role="tablist">
                            <button
                                type="button"
                                onClick={() => handleViewToggle('list')}
                                className={`flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-semibold rounded-md transition-colors cursor-pointer ${
                                    viewMode === 'list'
                                        ? 'bg-[color:var(--surface)] text-[color:var(--text)] shadow-xs border border-[color:var(--border)]'
                                        : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                }`}
                                aria-label="List View"
                                data-testid="tasks-list-view-btn"
                            >
                                <List className="w-4 h-4 stroke-[2]" />
                                <span>List</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => handleViewToggle('board')}
                                className={`flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-semibold rounded-md transition-colors cursor-pointer ${
                                    viewMode === 'board'
                                        ? 'bg-[color:var(--surface)] text-[color:var(--text)] shadow-xs border border-[color:var(--border)]'
                                        : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                }`}
                                aria-label="Board Kanban View"
                                data-testid="tasks-board-view-btn"
                            >
                                <LayoutGrid className="w-4 h-4 stroke-[2]" />
                                <span>Board</span>
                            </button>
                        </div>

                        <Link href="/calendar">
                            <Button variant="secondary" size="md">
                                <Calendar className="w-4 h-4 mr-1.5" strokeWidth={2} />
                                <span>Calendar view</span>
                            </Button>
                        </Link>
                    </div>
                </div>

                {/* ══ 2. Overall Task Progress Bar & Interactive Checklist Card ══ */}
                <Card className="p-5 sm:p-6 space-y-4 sm:space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[color:var(--border)]">
                        <div>
                            <div className="flex items-center gap-2">
                                <ClipboardCheck className="w-5 h-5 text-[color:var(--primary)]" />
                                <h2 className="text-[17px] font-bold text-[color:var(--text)]">
                                    Overall Task Progress
                                </h2>
                            </div>
                            <p className="text-[13px] text-[color:var(--muted)] mt-0.5">
                                Track the completion of your assigned tasks across all events.
                            </p>
                            {totalTasksCount === 0 && (
                                <p className="text-[12px] text-[color:var(--muted)]/80 italic mt-0.5">
                                    No assigned tasks yet.
                                </p>
                            )}
                        </div>
                        <div className="sm:text-right shrink-0">
                            <motion.span
                                key={percentDone}
                                initial={{ scale: 1.15 }}
                                animate={{ scale: 1 }}
                                transition={{ type: 'spring', damping: 15 }}
                                className="text-[18px] font-bold text-[color:var(--text)] tabular-nums block"
                            >
                                {totalTasksCount === 0 ? '0%' : `${percentDone}% done`}
                            </motion.span>
                            <span className="text-[12px] font-medium text-[color:var(--muted)] tabular-nums">
                                {completedTasksCount} of {totalTasksCount} tasks completed
                            </span>
                        </div>
                    </div>

                    {/* Progress Bar (10-30% Red, 40-70% Yellow, Green Complete) */}
                    <div className="py-1">
                        {(() => {
                            const myStyles = getProgressBarGradient(percentDone, totalTasksCount > 0 && percentDone >= 100);
                            return (
                                <div className="w-full h-3 rounded-full bg-[color:var(--soft-surface)] border border-[color:var(--border)] overflow-hidden shadow-inner p-[1px]">
                                    <motion.div
                                        className={`h-full rounded-full transition-all ${myStyles.barGradient} ${myStyles.shadow}`}
                                        initial={{ width: 0 }}
                                        animate={{ width: `${percentDone > 0 ? Math.max(3, percentDone) : 0}%` }}
                                        transition={{ type: 'spring', stiffness: 220, damping: 26 }}
                                        role="progressbar"
                                        aria-valuenow={percentDone}
                                        aria-valuemin={0}
                                        aria-valuemax={100}
                                    />
                                </div>
                            );
                        })()}
                    </div>

                    {/* Hierarchy of Importance Metric Badges */}
                    <motion.div
                        variants={staggerContainer}
                        initial="hidden"
                        animate="visible"
                        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3"
                    >
                        <motion.div variants={cardVariant} whileHover={{ y: -2 }} className="p-3 rounded-[8px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-center">
                            <span className="text-[11px] font-medium text-[color:var(--muted)] block">1. Overdue</span>
                            <span className="text-[14px] font-bold text-[color:var(--status-danger-text)] tabular-nums">
                                {overdueCount}
                            </span>
                        </motion.div>

                        <motion.div variants={cardVariant} whileHover={{ y: -2 }} className="p-3 rounded-[8px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-center">
                            <span className="text-[11px] font-medium text-[color:var(--muted)] block">2. Revision</span>
                            <span className="text-[14px] font-bold text-rose-600 tabular-nums">
                                {returnedCount}
                            </span>
                        </motion.div>

                        <motion.div variants={cardVariant} whileHover={{ y: -2 }} className="p-3 rounded-[8px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-center">
                            <span className="text-[11px] font-medium text-[color:var(--muted)] block">3. Due Today</span>
                            <span className="text-[14px] font-bold text-amber-600 tabular-nums">
                                {dueTodayCount}
                            </span>
                        </motion.div>

                        <motion.div variants={cardVariant} whileHover={{ y: -2 }} className="p-3 rounded-[8px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-center">
                            <span className="text-[11px] font-medium text-[color:var(--muted)] block">4. In Review</span>
                            <span className="text-[14px] font-bold text-purple-600 tabular-nums">
                                {inReviewCount}
                            </span>
                        </motion.div>

                        <motion.div variants={cardVariant} whileHover={{ y: -2 }} className="p-3 rounded-[8px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-center">
                            <span className="text-[11px] font-medium text-[color:var(--muted)] block">5. Due This Week</span>
                            <span className="text-[14px] font-bold text-[color:var(--text)] tabular-nums">
                                {dueThisWeekCount}
                            </span>
                        </motion.div>

                        <motion.div variants={cardVariant} whileHover={{ y: -2 }} className="p-3 rounded-[8px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-center">
                            <span className="text-[11px] font-medium text-[color:var(--muted)] block">Completed</span>
                            <span className="text-[14px] font-bold text-[color:var(--status-success-text)] tabular-nums">
                                {completedTasksCount}
                            </span>
                        </motion.div>
                    </motion.div>
                </Card>

                {/* ══ 3. Unified Assigned Tasks Container ══ */}
                <Card className="p-5 sm:p-6 space-y-4 sm:space-y-5">
                    {/* Section Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
                        <div className="flex items-center gap-2">
                            <List className="w-5 h-5 text-[color:var(--primary)]" />
                            <h2 className="text-[17px] font-bold text-[color:var(--text)]">
                                Assigned Tasks
                            </h2>
                        </div>
                        <span className="text-[12px] font-medium text-[color:var(--muted)] tabular-nums">
                            Showing {filteredTasks.length} {filteredTasks.length === 1 ? 'task' : 'tasks'}
                        </span>
                    </div>

                    {/* Search and Filter Controls */}
                    <div className="space-y-3.5 sm:space-y-4 pb-4 sm:pb-5 border-b border-[color:var(--border)]">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3 sm:gap-3.5">
                            {/* Search Input */}
                            <div className="relative lg:col-span-2">
                                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--muted)] pointer-events-none" />
                                <input
                                    type="text"
                                    placeholder="Search tasks, deliverables, events..."
                                    value={searchTerm}
                                    onChange={(e) => handleSearchChange(e.target.value)}
                                    className="w-full pl-9 pr-8 py-2 text-[13px] bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] placeholder:text-[color:var(--muted)] focus-visible:outline-2 focus-visible:outline-[color:var(--primary)] transition-colors"
                                />
                                {searchTerm && (
                                    <button
                                        type="button"
                                        onClick={() => handleSearchChange('')}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                        aria-label="Clear search"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                )}
                            </div>

                            {/* Project Filter */}
                            <div>
                                <select
                                    value={projectFilter}
                                    onChange={(e) => handleProjectFilterChange(e.target.value)}
                                    className="w-full py-2 px-3 text-[13px] bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] focus-visible:outline-2 focus-visible:outline-[color:var(--primary)] transition-colors cursor-pointer"
                                    aria-label="Filter by event"
                                >
                                    <option value="ALL">All events ({projectOptions.length})</option>
                                    {projectOptions.map((proj) => (
                                        <option key={proj.id} value={proj.id}>
                                            {proj.title}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Status Filter */}
                            <div>
                                <select
                                    value={statusFilter}
                                    onChange={(e) => handleStatusFilterChange(e.target.value)}
                                    className="w-full py-2 px-3 text-[13px] bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] focus-visible:outline-2 focus-visible:outline-[color:var(--primary)] transition-colors cursor-pointer"
                                    aria-label="Filter by status"
                                >
                                    <option value="ALL">All statuses</option>
                                    <option value="ACTIVE">All active</option>
                                    <option value="To Do">To Do</option>
                                    <option value="In Progress">In Progress</option>
                                    <option value="Under Review">Under Review</option>
                                    <option value="Returned">Returned</option>
                                    <option value="Completed">Completed</option>
                                </select>
                            </div>

                            {/* Priority Filter */}
                            <div>
                                <select
                                    value={priorityFilter}
                                    onChange={(e) => handlePriorityFilterChange(e.target.value)}
                                    className="w-full py-2 px-3 text-[13px] bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] focus-visible:outline-2 focus-visible:outline-[color:var(--primary)] transition-colors cursor-pointer"
                                    aria-label="Filter by priority"
                                >
                                    <option value="ALL">All priorities</option>
                                    <option value="Urgent">Urgent</option>
                                    <option value="High">High</option>
                                    <option value="Medium">Medium</option>
                                    <option value="Low">Low</option>
                                </select>
                            </div>

                            {/* Due Date Filter */}
                            <div>
                                <select
                                    value={dueDateFilter}
                                    onChange={(e) => handleDueDateFilterChange(e.target.value)}
                                    className="w-full py-2 px-3 text-[13px] bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] focus-visible:outline-2 focus-visible:outline-[color:var(--primary)] transition-colors cursor-pointer"
                                    aria-label="Filter by due date"
                                >
                                    <option value="ALL">All due dates</option>
                                    <option value="overdue">Overdue</option>
                                    <option value="today">Due today</option>
                                    <option value="this_week">Due this week</option>
                                    <option value="later">Later</option>
                                </select>
                            </div>
                        </div>

                        {/* Grouping Controls (When in List View) */}
                        {viewMode === 'list' && (
                            <div className="flex items-center justify-between gap-3 text-[12px] text-[color:var(--muted)] flex-wrap pt-0.5">
                                <div className="flex items-center gap-2">
                                    <span className="font-semibold text-[color:var(--text)]">Group by:</span>
                                    <div className="inline-flex rounded-md border border-[color:var(--border)] bg-[color:var(--soft-surface)] p-0.5">
                                        {(['hierarchy', 'due_date', 'priority', 'project', 'status'] as const).map((grp) => (
                                            <button
                                                key={grp}
                                                type="button"
                                                onClick={() => handleGroupByChange(grp)}
                                                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                                                    groupBy === grp
                                                        ? 'bg-[color:var(--surface)] text-[color:var(--text)] shadow-xs'
                                                        : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                                }`}
                                            >
                                                {grp === 'hierarchy' ? 'Hierarchy' : grp === 'due_date' ? 'Due Date' : grp === 'priority' ? 'Priority' : grp === 'project' ? 'Event' : 'Status'}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Task Results or Empty State */}
                    {totalItems === 0 ? (
                        <div className="py-8 sm:py-10">
                            <EmptyState
                                className="border-0 bg-transparent p-0 shadow-none"
                                title={totalTasksCount === 0 ? 'No assigned tasks yet' : 'No tasks found'}
                                description={
                                    totalTasksCount === 0
                                        ? 'You currently have no tasks assigned to you across any events.'
                                        : 'No tasks matched your active filter criteria. Try adjusting your search or filters.'
                                }
                                actionLabel={
                                    totalTasksCount > 0 && (searchTerm || projectFilter !== 'ALL' || statusFilter !== 'ALL' || priorityFilter !== 'ALL' || dueDateFilter !== 'ALL')
                                        ? 'Reset filters'
                                        : undefined
                                }
                                onAction={
                                    totalTasksCount > 0 && (searchTerm || projectFilter !== 'ALL' || statusFilter !== 'ALL' || priorityFilter !== 'ALL' || dueDateFilter !== 'ALL')
                                        ? () => {
                                              setStatusFilter('ALL');
                                              setProjectFilter('ALL');
                                              setPriorityFilter('ALL');
                                              setDueDateFilter('ALL');
                                              setSearchTerm('');
                                              updateUrlParams(viewMode, 'ALL', 'ALL', 'ALL', 'ALL', groupBy, '', 1, pageSize);
                                          }
                                        : undefined
                                }
                            />
                        </div>
                    ) : viewMode === 'board' ? (
                        /* ══════ KANBAN BOARD VIEW ══════ */
                        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3.5 items-start">
                            {KANBAN_COLUMNS.map((col) => {
                                const colTasks = filteredTasks.filter((t) => {
                                    const isDone = isTaskCompleted(t.id, t.status);
                                    if (col.id === 'Completed') return isDone;
                                    if (isDone) return false;
                                    return t.status === col.id;
                                });

                                return (
                                    <div
                                        key={col.id}
                                        className={`rounded-xl border ${col.color} bg-[color:var(--soft-surface)]/60 p-3 flex flex-col min-h-[420px] shadow-xs`}
                                    >
                                        {/* Column Header */}
                                        <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-[color:var(--border)]">
                                            <div className="flex items-center gap-2">
                                                <h3 className="text-[13px] font-bold text-[color:var(--text)]">
                                                    {col.title}
                                                </h3>
                                                <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-[color:var(--card)] text-[color:var(--muted)] border border-[color:var(--border)] tabular-nums">
                                                    {colTasks.length}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Column Cards */}
                                        <div className="space-y-2.5 flex-1 overflow-y-auto">
                                            {colTasks.length === 0 ? (
                                                <div className="py-8 text-center text-[12px] text-[color:var(--muted)]">
                                                    No tasks
                                                </div>
                                            ) : (
                                                colTasks.map((task) => {
                                                    const isDone = isTaskCompleted(task.id, task.status);
                                                    return (
                                                        <motion.div
                                                            key={`kanban-${task.id}`}
                                                            layout
                                                            whileHover={{ y: -2 }}
                                                            onClick={() => setSelectedTask(task)}
                                                            className="p-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] hover:border-[color:var(--primary)] hover:shadow-xs cursor-pointer transition-all space-y-2"
                                                        >
                                                            {/* Top tag & priority */}
                                                            <div className="flex items-center justify-between gap-2">
                                                                <span className="text-[11px] font-semibold text-[color:var(--muted)] truncate">
                                                                    {task.project.title}
                                                                </span>
                                                                <div className="shrink-0 flex items-center gap-1.5">
                                                                    {renderPriorityBadge(task.priority)}
                                                                </div>
                                                            </div>

                                                            {/* Task Title */}
                                                            <h4 className={`text-[13px] font-bold text-[color:var(--text)] line-clamp-2 ${isDone ? 'line-through opacity-70' : ''}`}>
                                                                {task.title}
                                                            </h4>

                                                            {/* Activity / committee breadcrumb */}
                                                            <p className="text-[11px] text-[color:var(--muted)] truncate">
                                                                {task.committee.name} · {task.activity.title}
                                                            </p>

                                                            {/* Footer: Due date, checklist ratio */}
                                                            <div className="pt-2 border-t border-[color:var(--border)] flex items-center justify-between text-[11px] text-[color:var(--muted)]">
                                                                <div className="flex items-center gap-1">
                                                                    {renderDaysBadge(task, isDone)}
                                                                </div>

                                                                {task.checklist_total > 0 && (
                                                                    <div className="flex items-center gap-1 tabular-nums font-medium text-[color:var(--muted)]">
                                                                        <CheckSquare className="w-3 h-3 text-[color:var(--primary)]" />
                                                                        <span>
                                                                            {task.checklist_completed}/{task.checklist_total}
                                                                        </span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </motion.div>
                                                    );
                                                })
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        /* ══════ LIST VIEW ══════ */
                        <div className="space-y-6 pt-4">
                            {listGateError && (
                                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex items-start gap-2.5">
                                        <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                                        <p className="text-[13px] font-medium text-rose-800 dark:text-rose-200">
                                            {listGateError.message}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="secondary"
                                            onClick={() => {
                                                setSelectedTask(listGateError.task);
                                                setListGateError(null);
                                            }}
                                        >
                                            Open Details
                                        </Button>
                                        <button
                                            type="button"
                                            onClick={() => setListGateError(null)}
                                            className="p-1 text-rose-500 hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer"
                                            aria-label="Dismiss error"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            )}
                            {groupedListTasks.map((group) => (
                                <div key={group.id} className="space-y-2">
                                    {/* Group Header */}
                                    <div className="flex items-center justify-between pb-2 border-b border-[color:var(--border)]">
                                        <div className="flex items-center gap-2">
                                            <h3 className="text-[15px] font-bold text-[color:var(--text)]">
                                                {group.title}
                                            </h3>
                                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)] tabular-nums">
                                                {group.tasks.length}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Task Rows */}
                                    <motion.div
                                        variants={staggerContainer}
                                        initial="hidden"
                                        animate="visible"
                                        className="divide-y divide-[color:var(--border)]"
                                    >
                                        <AnimatePresence mode="popLayout">
                                            {group.tasks.map((task) => {
                                                const isCompleting = completingTaskIds.has(task.id);
                                                const isCompleted = isTaskCompleted(task.id, task.status);
                                                const missingRequiredEvidence =
                                                    !isCompleted &&
                                                    task.requires_review &&
                                                    (task.evidences?.length ?? 0) === 0;
                                                const isLockedForReview = task.status === 'Under Review';
                                                const isCheckboxDisabled = !task.is_mine;

                                                return (
                                                    <motion.div
                                                        key={task.id}
                                                        variants={rowVariant}
                                                        layout
                                                        whileHover={{ x: 2 }}
                                                        className={`py-3 first:pt-1 last:pb-1 flex items-start gap-3 transition-opacity ${
                                                            isCompleting ? 'opacity-40 pointer-events-none' : ''
                                                        }`}
                                                    >
                                                        {/* Inline Completion Checkbox */}
                                                        <div
                                                            className={`pt-0.5 shrink-0 ${missingRequiredEvidence || isLockedForReview ? 'opacity-60' : ''}`}
                                                            title={
                                                                !task.is_mine
                                                                    ? `Assigned to ${task.assignee?.name || 'team member'} — view details to manage`
                                                                    : missingRequiredEvidence
                                                                    ? 'Attach Evidence / MOV in Details before checking off this task'
                                                                    : isLockedForReview
                                                                    ? 'Task is currently under review'
                                                                    : undefined
                                                            }
                                                        >
                                                            <Checkbox
                                                                checked={isCompleted}
                                                                disabled={isCheckboxDisabled}
                                                                onChange={() => {
                                                                    if (!isCheckboxDisabled) {
                                                                        handleToggleTaskCompletion(task);
                                                                    }
                                                                }}
                                                                aria-label={`Mark task ${task.title} as ${isCompleted ? 'incomplete' : 'completed'}`}
                                                            />
                                                        </div>

                                                        {/* Task Details */}
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex items-center justify-between gap-3 flex-wrap">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setSelectedTask(task)}
                                                                    className={`text-[14px] font-semibold text-[color:var(--text)] hover:text-[color:var(--primary)] text-left transition-colors truncate cursor-pointer ${
                                                                        isCompleted ? 'line-through text-[color:var(--muted)]' : ''
                                                                    }`}
                                                                >
                                                                    {task.title}
                                                                </button>

                                                                <div className="flex items-center gap-2 shrink-0">
                                                                    {renderPriorityBadge(task.priority)}
                                                                    {!isCompleted && renderDaysBadge(task, isCompleted)}
                                                                    <Badge variant={isCompleted ? 'accent' : task.status === 'Under Review' ? 'secondary' : task.status === 'Returned' ? 'danger' : 'soft'}>
                                                                        {isCompleted ? 'Completed' : task.status}
                                                                    </Badge>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setSelectedTask(task)}
                                                                        className="px-2.5 py-1 text-[11px] font-semibold text-[color:var(--text)] hover:text-[color:var(--primary)] rounded-[6px] border border-[color:var(--border)] bg-[color:var(--card)] hover:border-[color:var(--primary)]/50 transition-colors cursor-pointer"
                                                                    >
                                                                        Details
                                                                    </button>
                                                                </div>
                                                            </div>

                                                            <div className="flex items-center gap-2 text-[12px] text-[color:var(--muted)] mt-1 flex-wrap">
                                                                <span className="font-medium text-[color:var(--text)]">
                                                                    {task.project.title}
                                                                </span>
                                                                <span>·</span>
                                                                <span>{task.committee.name}</span>
                                                                <span>·</span>
                                                                <span>{task.activity.title}</span>
                                                                {task.checklist_total > 0 && (
                                                                    <>
                                                                        <span>·</span>
                                                                        <span className="font-medium tabular-nums">
                                                                            {task.checklist_completed}/{task.checklist_total} subtasks
                                                                        </span>
                                                                    </>
                                                                )}
                                                                {task.due_date_formatted && (
                                                                    <>
                                                                        <span>·</span>
                                                                        <span className="tabular-nums">Due {task.due_date_formatted}</span>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </motion.div>
                                                );
                                            })}
                                        </AnimatePresence>
                                    </motion.div>
                                </div>
                            ))}

                            {/* Pagination for List View */}
                            <div className="pt-4 border-t border-[color:var(--border)] flex justify-center w-full">
                                <Pagination
                                    currentPage={safePage}
                                    totalPages={totalPages}
                                    totalItems={totalItems}
                                    pageSize={pageSize}
                                    onPageChange={handlePageChange}
                                    onPageSizeChange={handlePageSizeChange}
                                    pageSizeOptions={[10, 25, 50]}
                                />
                            </div>
                        </div>
                    )}
                </Card>
            </div>

            {/* ══ 5. Slide-Over Task Detail Panel (Sheet) ══ */}
            <Sheet
                open={!!activeSelectedTask}
                onOpenChange={(open) => {
                    if (!open) {
                        setSelectedTask(null);
                        setEvidenceError(null);
                        setStatusGateError(null);
                        setEvidenceRemarks('');
                    }
                }}
            >
                <SheetContent
                    side="right"
                    className="sm:max-w-lg w-full bg-[color:var(--surface)] text-[color:var(--text)] border-l border-[color:var(--border)] p-6 overflow-y-auto space-y-6 shadow-2xl"
                >
                    {activeSelectedTask && (
                        <>
                            <SheetHeader className="p-0 border-b border-[color:var(--border)] pb-4 space-y-2">
                                <div className="flex items-center gap-2 text-[12px] text-[color:var(--muted)] flex-wrap">
                                    <span className="font-semibold text-[color:var(--primary)]">{activeSelectedTask.project.title}</span>
                                    <ChevronRight className="w-3.5 h-3.5" />
                                    <span>{activeSelectedTask.committee.name}</span>
                                    <ChevronRight className="w-3.5 h-3.5" />
                                    <span>{activeSelectedTask.activity.title}</span>
                                </div>
                                <SheetTitle className="text-[20px] font-bold text-[color:var(--text)] leading-snug">
                                    {activeSelectedTask.title}
                                </SheetTitle>
                                <SheetDescription className="text-[12px] text-[color:var(--muted)] flex items-center gap-2 pt-1">
                                    <span>Status: <strong className="text-[color:var(--text)]">{activeSelectedTask.status}</strong></span>
                                    <span>·</span>
                                    <span>Priority: <strong className="text-[color:var(--text)]">{activeSelectedTask.priority || 'Medium'}</strong></span>
                                </SheetDescription>
                            </SheetHeader>

                            {/* Status and Action Buttons */}
                            <div className="p-4 rounded-xl bg-[color:var(--soft-surface)] border border-[color:var(--border)] space-y-3">
                                <div className="flex items-center justify-between">
                                    <label className="text-[13px] font-semibold text-[color:var(--text)]">
                                        Update Task Status
                                    </label>
                                    {activeSelectedTask.requires_review && (
                                        <Badge variant="secondary">Requires Review</Badge>
                                    )}
                                </div>

                                {activeSelectedTask.status === 'Under Review' ? (
                                    <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2">
                                        <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                                        <span>
                                            <strong>Under Chairperson Review</strong> — awaiting approval or revision feedback.
                                        </span>
                                    </div>
                                ) : (
                                    <div className="space-y-2.5">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            {(activeSelectedTask.requires_review
                                                ? ['To Do', 'In Progress']
                                                : ['To Do', 'In Progress', 'Completed']
                                            ).map((st) => (
                                                <button
                                                    key={st}
                                                    type="button"
                                                    disabled={!activeSelectedTask.is_mine}
                                                    onClick={() => handleChangeTaskStatus(activeSelectedTask, st)}
                                                    className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-all cursor-pointer ${
                                                        activeSelectedTask.status === st
                                                            ? 'bg-[color:var(--primary)] text-white shadow-xs'
                                                            : 'bg-[color:var(--surface)] text-[color:var(--text)] border border-[color:var(--border)] hover:bg-[color:var(--soft-surface)]'
                                                    } ${!activeSelectedTask.is_mine ? 'opacity-50 cursor-not-allowed' : ''}`}
                                                >
                                                    {st}
                                                </button>
                                            ))}

                                            {activeSelectedTask.requires_review && (
                                                <button
                                                    type="button"
                                                    disabled={
                                                        !activeSelectedTask.is_mine ||
                                                        (activeSelectedTask.evidences?.length ?? 0) === 0
                                                    }
                                                    onClick={() => handleChangeTaskStatus(activeSelectedTask, 'Under Review')}
                                                    className="px-3 py-1.5 rounded-lg text-[12px] font-semibold bg-purple-600 text-white hover:bg-purple-700 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                                                >
                                                    Submit for Review
                                                </button>
                                            )}
                                        </div>

                                        {activeSelectedTask.requires_review && (activeSelectedTask.evidences?.length ?? 0) === 0 && (
                                            <p className="text-[11px] text-amber-700 dark:text-amber-300">
                                                Attach at least one Evidence / MOV file below before submitting for review.
                                            </p>
                                        )}

                                        {statusGateError && (
                                            <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                                                {statusGateError}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Task Metadata */}
                            <div className="grid grid-cols-2 gap-3 text-[13px]">
                                <div className="p-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)]">
                                    <span className="text-[11px] font-medium text-[color:var(--muted)] block">Due Date</span>
                                    <span className="font-semibold text-[color:var(--text)] mt-0.5 block">
                                        {activeSelectedTask.due_date_formatted || 'No deadline'}
                                    </span>
                                </div>

                                <div className="p-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)]">
                                    <span className="text-[11px] font-medium text-[color:var(--muted)] block">Assignee</span>
                                    <span className="font-semibold text-[color:var(--text)] mt-0.5 block">
                                        {activeSelectedTask.assignee?.name || 'Assigned to you'}
                                    </span>
                                </div>
                            </div>

                            {/* Description */}
                            <div className="space-y-2">
                                <h4 className="text-[13px] font-bold text-[color:var(--text)]">Description</h4>
                                <div className="p-3.5 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)] text-[13px] text-[color:var(--text)] leading-relaxed">
                                    {activeSelectedTask.description ? (
                                        activeSelectedTask.description
                                    ) : (
                                        <span className="text-[color:var(--muted)] italic">No description provided for this task.</span>
                                    )}
                                </div>
                            </div>

                            {/* Subtasks / Checklist Items */}
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-[13px] font-bold text-[color:var(--text)] flex items-center gap-1.5">
                                        <CheckSquare className="w-4 h-4 text-[color:var(--primary)]" />
                                        <span>Checklist & Subtasks</span>
                                    </h4>
                                    <span className="text-[11px] font-medium text-[color:var(--muted)]">
                                        {(activeSelectedTask.checklist_items || []).filter((it) => checklistLocalState[it.id] !== undefined ? checklistLocalState[it.id] : it.is_completed).length} of {(activeSelectedTask.checklist_items || []).length} completed
                                    </span>
                                </div>

                                {(activeSelectedTask.checklist_items || []).length === 0 ? (
                                    <div className="py-4 text-center text-[12px] text-[color:var(--muted)] border border-dashed border-[color:var(--border)] rounded-lg">
                                        No checklist items on this task.
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {(activeSelectedTask.checklist_items || []).map((item) => {
                                            const isChecked = checklistLocalState[item.id] !== undefined ? checklistLocalState[item.id] : item.is_completed;
                                            return (
                                                <div
                                                    key={item.id}
                                                    className="p-2.5 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)] flex items-center gap-3 text-[13px]"
                                                >
                                                    <Checkbox
                                                        checked={isChecked}
                                                        onChange={() => handleToggleChecklistItem(activeSelectedTask, item)}
                                                        aria-label={item.content}
                                                    />
                                                    <span className={`flex-1 text-[color:var(--text)] ${isChecked ? 'line-through text-[color:var(--muted)]' : ''}`}>
                                                        {item.content}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* Evidence / MOV Section */}
                            <div className="space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <h4 className="text-[13px] font-bold text-[color:var(--text)] flex items-center gap-1.5 flex-wrap">
                                        <Paperclip className="w-4 h-4 text-[color:var(--primary)]" />
                                        <span>Evidence / MOV</span>
                                        {activeSelectedTask.requires_review ? (
                                            <>
                                                <span className="text-rose-500 font-bold">*</span>
                                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                                                    Required
                                                </span>
                                            </>
                                        ) : (
                                            <span className="text-[12px] font-medium text-[color:var(--muted)]">(Optional)</span>
                                        )}
                                    </h4>
                                    <span className="text-[11px] font-medium text-[color:var(--muted)] tabular-nums shrink-0">
                                        {(activeSelectedTask.evidences || []).length}{' '}
                                        {(activeSelectedTask.evidences || []).length === 1 ? 'file' : 'files'}
                                    </span>
                                </div>

                                {activeSelectedTask.can?.uploadEvidence && activeSelectedTask.status !== 'Under Review' && (
                                    <div
                                        className={`p-3 rounded-xl border space-y-2 ${
                                            activeSelectedTask.requires_review && (activeSelectedTask.evidences || []).length === 0
                                                ? 'border-2 border-dashed border-[color:var(--primary)]/45 bg-[color:var(--primary)]/5'
                                                : 'border-[color:var(--border)] bg-[color:var(--soft-surface)]/50'
                                        }`}
                                    >
                                        <p className="text-[12px] font-semibold text-[color:var(--text)]">
                                            Upload Supporting Evidence{' '}
                                            {activeSelectedTask.requires_review ? (
                                                <span className="text-rose-500 font-bold">*</span>
                                            ) : (
                                                <span className="text-[color:var(--muted)] font-normal">(Optional)</span>
                                            )}
                                        </p>
                                        <input
                                            type="text"
                                            value={evidenceRemarks}
                                            onChange={(e) => setEvidenceRemarks(e.target.value)}
                                            placeholder="Optional remarks for this evidence..."
                                            className="w-full px-2.5 py-1.5 rounded-md text-xs bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] focus:outline-none focus:border-[color:var(--primary)]"
                                        />
                                        <input
                                            ref={evidenceFileInputRef}
                                            type="file"
                                            onChange={(e) => {
                                                const f = e.target.files?.[0];
                                                if (f) handleUploadTaskEvidence(activeSelectedTask, f);
                                            }}
                                            className="hidden"
                                        />
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            size="sm"
                                            disabled={isUploadingEvidence}
                                            onClick={() => evidenceFileInputRef.current?.click()}
                                            className="w-full justify-center"
                                        >
                                            <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                                            <span>{isUploadingEvidence ? 'Uploading Evidence...' : 'Upload Evidence / MOV'}</span>
                                        </Button>
                                        {evidenceError && (
                                            <p className="text-[11px] text-rose-600 dark:text-rose-400">{evidenceError}</p>
                                        )}
                                    </div>
                                )}

                                {(activeSelectedTask.evidences || []).length > 0 ? (
                                    <div className="space-y-2">
                                        {(activeSelectedTask.evidences || []).map((ev) => (
                                            <div
                                                key={ev.id}
                                                className="p-2.5 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)] flex items-center justify-between gap-2 text-xs"
                                            >
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-[color:var(--text)] truncate">
                                                        {ev.original_name}
                                                    </p>
                                                    <p className="text-[11px] text-[color:var(--muted)]">
                                                        {ev.file_size_formatted}
                                                        {ev.remarks ? ` · "${ev.remarks}"` : ''}
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    <a
                                                        href={ev.download_url}
                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[color:var(--border)] bg-[color:var(--card)] text-[11px] font-medium text-[color:var(--text)] hover:border-[color:var(--primary)]"
                                                    >
                                                        <Download className="w-3 h-3" />
                                                        <span>Download</span>
                                                    </a>
                                                    {ev.can?.delete && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteTaskEvidence(activeSelectedTask, ev.id)}
                                                            className="p-1 rounded text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                                            title="Remove evidence"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="py-3.5 text-center text-[12px] text-[color:var(--muted)] border border-dashed border-[color:var(--border)] rounded-lg">
                                        No evidence uploaded yet.
                                    </div>
                                )}
                            </div>

                            {/* Full Activity Link */}
                            <div className="pt-4 border-t border-[color:var(--border)] flex items-center justify-between">
                                <Link
                                    href={activeSelectedTask.action_url}
                                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[color:var(--primary)] hover:underline"
                                >
                                    <span>Open Deliverable Workspace</span>
                                    <ExternalLink className="w-4 h-4" />
                                </Link>

                                <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => setSelectedTask(null)}
                                >
                                    Close
                                </Button>
                            </div>
                        </>
                    )}
                </SheetContent>
            </Sheet>

            {/* Uncheck / Reopen Completed Task Confirmation Modal */}
            <Modal
                isOpen={Boolean(taskPendingUncomplete)}
                onClose={() => setTaskPendingUncomplete(null)}
                title="Reopen Completed Task?"
                description="Confirm moving this completed task back to In Progress."
                maxWidth="md"
            >
                {taskPendingUncomplete && (
                    <div className="space-y-4 pt-1">
                        <p className="text-[13px] text-[color:var(--text)] leading-relaxed">
                            Are you sure you want to uncheck{' '}
                            <span className="font-semibold">"{taskPendingUncomplete.title}"</span>{' '}
                            and mark it as <span className="font-semibold">In Progress</span>?
                        </p>
                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[color:var(--border)]">
                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => setTaskPendingUncomplete(null)}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={() => {
                                    const targetTask = taskPendingUncomplete;
                                    setTaskPendingUncomplete(null);
                                    handleToggleTaskCompletion(targetTask, true);
                                }}
                            >
                                Yes, Reopen Task
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>
        </AppLayout>
    );
}

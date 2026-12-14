import React, { useState, useRef, useEffect } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { PageProps } from '@/types';
import axios from 'axios';
import { AppLayout } from '@/Layouts/AppLayout';
import { Button } from '@/Components/Button';
import { Badge } from '@/Components/Badge';
import { Card } from '@/Components/Card';
import { Checkbox } from '@/Components/Checkbox';
import { FilterPopover } from '@/Components/FilterPopover';
import { StatusProgressBar } from '@/Components/StatusProgressBar';
import { SearchableUserSelect } from '@/Components/SearchableUserSelect';
import { LoaderGooeyBlobs } from '@/Components/ui/loaders-gooey-blobs';
import { ExtractionProgress } from '@/lib/loading';
import { SPRING_UI, staggerContainer, surfaceRiseVariant } from '@/animations';
import {
    FileText,
    UploadCloud,
    CheckCircle2,
    AlertTriangle,
    Users,
    Briefcase,
    Sparkles,
    Check,
    ChevronDown,
    ChevronRight,
    ShieldCheck,
    RefreshCw,
    UserCheck,
    FileCheck,
    Plus,
    Trash2,
    Pencil,
    Eye,
    Search,
    ScanLine,
    MapPin,
    ChevronLeft,
    Columns2,
    LayoutList,
    ArrowRight,
    ListChecks,
    Undo2,
    X,
} from 'lucide-react';

interface AutoExpandTextareaProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    className?: string;
}

function AutoExpandTextarea({ value, onChange, placeholder, className = '' }: AutoExpandTextareaProps) {
    const ref = useRef<HTMLTextAreaElement>(null);

    const resize = () => {
        const el = ref.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${el.scrollHeight}px`;
    };

    useEffect(() => {
        resize();
    }, [value]);

    useEffect(() => {
        window.addEventListener('resize', resize);
        return () => window.removeEventListener('resize', resize);
    }, []);

    return (
        <textarea
            ref={ref}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault();
            }}
            placeholder={placeholder}
            className={className}
        />
    );
}

export interface SourceTrace {
    page?: number;
    line?: number;
    snippet?: string;
}

export interface ExtractionPageLine {
    line: number;
    text: string;
}

export interface ExtractionPage {
    page: number;
    line_count: number;
    lines: ExtractionPageLine[];
}

export interface ExtractionMeta {
    method: string;
    method_label: string;
    parser_mode: string;
    detected_format?: string;
    role_translations_count?: number;
    page_count: number;
    warnings: string[];
    pages: ExtractionPage[];
}

export interface CandidateUser {
    id: number;
    name: string;
    email: string;
    score?: number;
}

export interface MatchedPersonnel {
    name: string;
    user_id: number | null;
    matched_name?: string | null;
    matched_email?: string | null;
    matched: boolean;
    confidence: 'exact' | 'high' | 'unmatched';
    candidates?: CandidateUser[];
    source_trace?: SourceTrace | null;
    source_role_label?: string | null;
    system_role?: string | null;
    translation_reason?: string | null;
}

export interface DeliverableItem {
    title: string;
    description: string;
    due_date?: string | null;
    selected: boolean;
    source_trace?: SourceTrace | null;
}

export interface SuggestedTaskItem {
    title: string;
    description?: string;
    deliverable_title?: string | null;
    assigned_user_id: number | null;
    assigned_name?: string;
    assignment_basis?: string;
    priority: 'Low' | 'Medium' | 'High';
    due_date?: string | null;
    requires_review?: boolean;
    selected: boolean;
}

export interface CommitteeStructure {
    name: string;
    description?: string;
    source_trace?: SourceTrace | null;
    chairperson: MatchedPersonnel;
    co_chairs: MatchedPersonnel[];
    members: MatchedPersonnel[];
    suggested_deliverables?: DeliverableItem[];
    suggested_tasks?: SuggestedTaskItem[];
}

export interface ParsedSOData {
    so_number: string;
    event_title: string;
    event_description?: string;
    submission_deadline: string;
    overall_chair: MatchedPersonnel;
    event_co_chairs: MatchedPersonnel[];
    committees: CommitteeStructure[];
    suggested_deliverables: DeliverableItem[];
    all_candidates?: CandidateUser[];
    field_traces?: {
        so_number?: SourceTrace | null;
        event_title?: SourceTrace | null;
        event_description?: SourceTrace | null;
        submission_deadline?: SourceTrace | null;
    };
    extraction_meta?: ExtractionMeta;
}

interface SmartSOImportProps {
    users: CandidateUser[];
    currentUser: { id: number; name: string; email: string };
}

export default function SmartSOImport({ users = [], currentUser }: SmartSOImportProps) {
    const { flash } = usePage<PageProps>().props;
    const duplicateConflict = flash?.duplicate_conflict;
    const fileInputRef = useRef<HTMLInputElement>(null);
    const traceInspectorRef = useRef<HTMLDivElement>(null);
    const confirmSectionRef = useRef<HTMLDivElement>(null);
    const traceLineRefs = useRef<Record<string, HTMLDivElement | null>>({});
    const [isParsing, setIsParsing] = useState(false);
    const [isDraggingFile, setIsDraggingFile] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [parsedData, setParsedData] = useState<ParsedSOData | null>(null);
    const [tempFilePath, setTempFilePath] = useState<string | null>(null);
    const [originalFileName, setOriginalFileName] = useState<string | null>(null);
    const [expandedCommittees, setExpandedCommittees] = useState<Record<number, boolean>>({
        0: true,
        1: true,
    });
    const [allowDuplicateAssignments, setAllowDuplicateAssignments] = useState(false);
    const [editingCommitteeIndex, setEditingCommitteeIndex] = useState<number | null>(null);
    const [showTraceInspector, setShowTraceInspector] = useState(false);
    const [activeTracePage, setActiveTracePage] = useState(1);
    const [highlightedTrace, setHighlightedTrace] = useState<SourceTrace | null>(null);
    const [traceSearchQuery, setTraceSearchQuery] = useState('');
    const [committeeSortMode, setCommitteeSortMode] = useState<'all' | 'review_first' | 'name_asc' | 'size_desc' | 'document'>('all');
    const [committeeStatusFilter, setCommitteeStatusFilter] = useState<string[]>([]);
    const [committeeSearch, setCommitteeSearch] = useState('');
    const [committeeViewMode, setCommitteeViewMode] = useState<'focused' | 'list'>('focused');
    const [selectedCommitteeIndex, setSelectedCommitteeIndex] = useState<number>(0);
    const [activeReviewSection, setActiveReviewSection] = useState<'overview' | 'committees'>('overview');
    const [committeeInnerTab, setCommitteeInnerTab] = useState<'people' | 'deliverables' | 'tasks'>('people');
    const prefersReducedMotion = useReducedMotion();
    const [removedCommitteeHistory, setRemovedCommitteeHistory] = useState<
        Array<{ committee: CommitteeStructure; index: number; wasExpanded: boolean }>
    >([]);

    useEffect(() => {
        if (!showTraceInspector || !highlightedTrace?.page || !highlightedTrace?.line) return;
        const key = `${highlightedTrace.page}:${highlightedTrace.line}`;
        const el = traceLineRefs.current[key];
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }, [showTraceInspector, activeTracePage, highlightedTrace]);

    const handleJumpToTrace = (trace?: SourceTrace | null) => {
        if (!trace?.page) return;
        setShowTraceInspector(true);
        setActiveTracePage(trace.page);
        setHighlightedTrace(trace);
        setTraceSearchQuery('');
        setTimeout(() => {
            traceInspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 60);
    };

    const renderTracePill = (trace?: SourceTrace | null, labelPrefix?: string) => {
        if (!trace?.page) return null;
        const badgeText = trace.line ? `P${trace.page}·L${trace.line}` : `Page ${trace.page}`;
        const titleText = trace.snippet
            ? `Source trace (${badgeText}): ${trace.snippet}`
            : `Inspect source at Page ${trace.page}`;

        return (
            <button
                type="button"
                onClick={(e) => {
                    e.stopPropagation();
                    handleJumpToTrace(trace);
                }}
                title={titleText}
                aria-label={`${labelPrefix ? labelPrefix + ' ' : ''}Source trace ${badgeText}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200/75 dark:border-slate-700/65 bg-transparent hover:bg-emerald-500/10 hover:border-emerald-500/40 text-xs font-mono font-normal text-slate-400 dark:text-slate-500 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[color:var(--primary)]"
            >
                <MapPin className="w-3 h-3 shrink-0 opacity-75" />
                <span>{badgeText}</span>
            </button>
        );
    };

    const handleUpdateCommitteeField = (
        cIndex: number,
        patch: Partial<Pick<CommitteeStructure, 'name' | 'description'>>
    ) => {
        if (!parsedData) return;
        const updatedCommittees = [...parsedData.committees];
        updatedCommittees[cIndex] = {
            ...updatedCommittees[cIndex],
            ...patch,
        };
        setParsedData({ ...parsedData, committees: updatedCommittees });
    };

    const reindexMap = (
        map: Record<number, boolean>,
        transform: (idx: number) => number | null
    ): Record<number, boolean> => {
        const next: Record<number, boolean> = {};
        Object.entries(map).forEach(([k, val]) => {
            const mapped = transform(Number(k));
            if (mapped !== null) next[mapped] = val;
        });
        return next;
    };

    const handleRemoveCommittee = (cIndex: number) => {
        if (!parsedData || parsedData.committees.length <= 1) return;
        const target = parsedData.committees[cIndex];
        if (!target) return;

        const updatedCommittees = parsedData.committees.filter((_, idx) => idx !== cIndex);
        const wasExpanded = Boolean(expandedCommittees[cIndex]);

        setRemovedCommitteeHistory(prev => [
            ...prev,
            { committee: target, index: cIndex, wasExpanded },
        ]);
        setParsedData({ ...parsedData, committees: updatedCommittees });
        setExpandedCommittees(prev =>
            reindexMap(prev, idx => (idx === cIndex ? null : idx > cIndex ? idx - 1 : idx))
        );
        setEditingCommitteeIndex(prev =>
            prev === null || prev === cIndex ? null : prev > cIndex ? prev - 1 : prev
        );
        setSelectedCommitteeIndex(prev => {
            if (prev === cIndex) {
                const neighbor = sortedCommitteeMeta.entries[activeCommitteePos + 1]
                    ?? sortedCommitteeMeta.entries[activeCommitteePos - 1];
                if (neighbor) {
                    return neighbor.originalIndex > cIndex
                        ? neighbor.originalIndex - 1
                        : neighbor.originalIndex;
                }
                return Math.max(0, Math.min(cIndex, updatedCommittees.length - 1));
            }
            return prev > cIndex ? prev - 1 : prev;
        });
    };

    const handleUndoRemoveCommittee = () => {
        if (!parsedData || removedCommitteeHistory.length === 0) return;
        const lastRemoved = removedCommitteeHistory[removedCommitteeHistory.length - 1];
        const insertAt = Math.max(0, Math.min(lastRemoved.index, parsedData.committees.length));

        const updatedCommittees = [...parsedData.committees];
        updatedCommittees.splice(insertAt, 0, lastRemoved.committee);

        setParsedData({ ...parsedData, committees: updatedCommittees });
        setRemovedCommitteeHistory(prev => prev.slice(0, -1));
        setExpandedCommittees(prev => ({
            ...reindexMap(prev, idx => (idx >= insertAt ? idx + 1 : idx)),
            [insertAt]: lastRemoved.wasExpanded,
        }));
        setEditingCommitteeIndex(prev => (prev !== null && prev >= insertAt ? prev + 1 : prev));
        setSelectedCommitteeIndex(insertAt);
    };

    const candidateList = parsedData?.all_candidates && parsedData.all_candidates.length > 0
        ? parsedData.all_candidates
        : users;

    const applyParsedResult = (data: ParsedSOData, filePath: string | null, fileName: string) => {
        setParsedData(data);
        setTempFilePath(filePath);
        setOriginalFileName(fileName);
        setShowTraceInspector(false);
        setActiveTracePage(1);
        setHighlightedTrace(null);
        setTraceSearchQuery('');
        setAllowDuplicateAssignments(false);
        setExpandedCommittees({ 0: true, 1: true });
        setSelectedCommitteeIndex(0);
        setActiveReviewSection('overview');
        setCommitteeInnerTab('people');
        setRemovedCommitteeHistory([]);
        setCommitteeSearch('');
        setCommitteeStatusFilter([]);
    };

    const renderRoleTranslationBadge = (person: MatchedPersonnel, defaultSystemRole: string) => {
        const sysRole = person.system_role || defaultSystemRole;
        const srcLabel = person.source_role_label?.trim();
        const isTranslated = Boolean(srcLabel && srcLabel.toLowerCase() !== sysRole.toLowerCase());

        if (!isTranslated) {
            return null;
        }

        return (
            <span
                title={person.translation_reason || `Mapped to ${sysRole}`}
                className="inline-flex flex-wrap items-center gap-1 max-w-full px-2.5 py-0.5 rounded-full text-xs font-medium border leading-snug bg-[color:var(--status-info-bg)] text-[color:var(--status-info-text)] border-[color:var(--status-info-border)]"
            >
                <span className="break-words">{srcLabel}</span>
                <ArrowRight className="w-3 h-3 shrink-0" />
                <span className="font-semibold">{sysRole}</span>
            </span>
        );
    };

    const renderMatchStatusIcon = (person: MatchedPersonnel) => {
        if (person.matched) {
            const label = person.matched_name ? `Matched: ${person.matched_name}` : 'Matched account';
            return (
                <span
                    title={label}
                    aria-label={label}
                    className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-500 text-white shrink-0"
                >
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
            );
        }

        return (
            <span
                title="Unlinked account — select a registered account below"
                aria-label="Unlinked account"
                className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-xs font-medium shrink-0"
            >
                Unlinked
            </span>
        );
    };

    const handleMoveCommitteeRole = (
        cIndex: number,
        fromRole: 'chairperson' | 'co_chair' | 'member',
        itemIndex: number,
        toRole: 'chairperson' | 'co_chair' | 'member'
    ) => {
        if (!parsedData || fromRole === toRole) return;
        const updated = [...parsedData.committees];
        const comm = {
            ...updated[cIndex],
            co_chairs: [...updated[cIndex].co_chairs],
            members: [...updated[cIndex].members],
        };

        let moving: MatchedPersonnel | null = null;
        if (fromRole === 'chairperson') {
            moving = comm.chairperson;
            comm.chairperson = {
                name: '',
                user_id: null,
                matched_name: null,
                matched_email: null,
                matched: false,
                confidence: 'unmatched',
            };
        } else if (fromRole === 'co_chair') {
            moving = comm.co_chairs.splice(itemIndex, 1)[0] || null;
        } else {
            moving = comm.members.splice(itemIndex, 1)[0] || null;
        }

        if (!moving || !moving.name.trim()) return;

        const systemRoleMap = {
            chairperson: 'Committee Chairperson',
            co_chair: 'Committee Co-Chair',
            member: 'Committee Member',
        } as const;

        const patched: MatchedPersonnel = {
            ...moving,
            system_role: systemRoleMap[toRole],
            translation_reason: moving.source_role_label
                ? `Reassigned from "${moving.source_role_label}" to ${systemRoleMap[toRole]}`
                : `Reassigned to ${systemRoleMap[toRole]}`,
        };

        if (toRole === 'chairperson') {
            if (comm.chairperson.name.trim()) {
                comm.co_chairs.unshift({
                    ...comm.chairperson,
                    system_role: 'Committee Co-Chair',
                });
            }
            comm.chairperson = patched;
        } else if (toRole === 'co_chair') {
            comm.co_chairs.push(patched);
        } else {
            comm.members.push(patched);
        }

        updated[cIndex] = comm;
        setParsedData({ ...parsedData, committees: updated });
    };

    const parseSelectedFile = async (file: File) => {
        if (file.size > 20 * 1024 * 1024) {
            setErrorMsg('File exceeds the 20MB upload limit. Please compress or split the document.');
            return;
        }

        setIsParsing(true);
        setErrorMsg(null);

        const formData = new FormData();
        formData.append('file', file);

        const steps = [
            'Uploading S.O. document',
            'Extracting structure & translating roles',
            'Matching faculty accounts & deliverables',
        ];
        ExtractionProgress.start(steps, 'Extracting Special Order', () => {
            void parseSelectedFile(file);
        });
        ExtractionProgress.setDetail(`Preparing ${file.name}…`, 0);

        let movedToExtractionStep = false;

        try {
            const res = await axios.post('/projects/smart-import/parse', formData, {
                headers: { Accept: 'application/json' },
                onUploadProgress: (progressEvent) => {
                    const total = progressEvent.total || file.size || 0;
                    if (total > 0) {
                        const fraction = Math.min(1, progressEvent.loaded / total);
                        const pct = Math.round(fraction * 100);
                        ExtractionProgress.setDetail(`Uploading ${file.name} (${pct}%)`, fraction);
                        if (fraction >= 1 && !movedToExtractionStep) {
                            movedToExtractionStep = true;
                            ExtractionProgress.setStep(
                                1,
                                'Reading document pages, committees & deliverables…'
                            );
                        }
                    }
                },
            });

            if (!movedToExtractionStep) {
                ExtractionProgress.setStep(1, 'Reading document pages, committees & deliverables…');
            }

            const result = res.data;
            if (result.success && result.data) {
                const parsed = result.data as ParsedSOData;
                const commCount = parsed.committees?.length ?? 0;
                const roleCount =
                    1 +
                    (parsed.event_co_chairs?.length ?? 0) +
                    (parsed.committees || []).reduce(
                        (sum, c) =>
                            sum + 1 + (c.co_chairs?.length ?? 0) + (c.members?.length ?? 0),
                        0
                    );
                ExtractionProgress.setStep(
                    2,
                    `Matched ${roleCount} role entries across ${commCount} committees`
                );
                applyParsedResult(parsed, result.temp_file_path || null, result.original_name || file.name);
                ExtractionProgress.finish(
                    `Extracted ${parsed.so_number || 'Special Order'} (${commCount} committees)`
                );
            } else {
                const msg = result.message || result.error || 'Unable to parse document. Please try again.';
                setErrorMsg(msg);
                ExtractionProgress.fail(msg);
            }
        } catch (err: any) {
            const msg = err?.response?.status === 413
                ? 'Uploaded file exceeds the server payload size limit (max 20MB).'
                : (err?.response?.data?.message || err?.response?.data?.error || err?.message || 'Error uploading Special Order document.');
            setErrorMsg(msg);
            ExtractionProgress.fail(msg);
        } finally {
            setIsParsing(false);
        }
    };

    // Handle Upload & Parse
    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        await parseSelectedFile(file);
        e.target.value = '';
    };

    // Load Sample S.O. No. 755
    const handleLoadSample = async () => {
        setIsParsing(true);
        setErrorMsg(null);

        ExtractionProgress.start(
            ['Loading Sample S.O. No. 755', 'Matching faculty accounts & deliverables'],
            'Extracting Sample S.O.',
            () => {
                void handleLoadSample();
            }
        );

        try {
            const res = await axios.post(
                '/projects/smart-import/parse',
                { sample: true },
                { headers: { Accept: 'application/json' } }
            );

            const result = res.data;
            if (result.success && result.data) {
                const parsed = result.data as ParsedSOData;
                const commCount = parsed.committees?.length ?? 0;
                ExtractionProgress.setStep(1, `Prepared ${commCount} committees & MOV tasks`);
                applyParsedResult(parsed, null, 'Special_Order_No_755_s2025.pdf');
                ExtractionProgress.finish('Sample Special Order loaded');
            } else {
                const msg = result.message || result.error || 'Failed to load sample document.';
                setErrorMsg(msg);
                ExtractionProgress.fail(msg);
            }
        } catch (err: any) {
            const msg =
                err?.response?.data?.message ||
                err?.response?.data?.error ||
                err?.message ||
                'Error loading sample document.';
            setErrorMsg(msg);
            ExtractionProgress.fail(msg);
        } finally {
            setIsParsing(false);
        }
    };

    // Toggle Committee Expansion
    const toggleCommitteeExpand = (index: number) => {
        setExpandedCommittees(prev => ({
            ...prev,
            [index]: !prev[index],
        }));
    };

    const normalizePersonName = (name?: string | null) =>
        (name || '').trim().toLowerCase().replace(/\s+/g, ' ');

    const propagatePersonMatch = (personName: string, userId: number) => {
        if (!parsedData) return;
        const targetName = normalizePersonName(personName);
        const matchedUser = candidateList.find((u) => u.id === userId);
        const applyMatch = (p: MatchedPersonnel): MatchedPersonnel => {
            if (normalizePersonName(p.name) !== targetName) {
                return p;
            }
            return {
                ...p,
                user_id: userId || null,
                matched_name: matchedUser?.name ?? null,
                matched_email: matchedUser?.email ?? null,
                matched: Boolean(userId),
                confidence: userId ? 'high' : 'unmatched',
            };
        };

        setParsedData({
            ...parsedData,
            overall_chair: applyMatch(parsedData.overall_chair),
            event_co_chairs: parsedData.event_co_chairs.map(applyMatch),
            committees: parsedData.committees.map((comm) => ({
                ...comm,
                chairperson: applyMatch(comm.chairperson),
                co_chairs: comm.co_chairs.map(applyMatch),
                members: comm.members.map(applyMatch),
            })),
        });
    };

    // Update Overall Chair User ID
    const handleOverallChairChange = (userId: number) => {
        if (!parsedData) return;
        propagatePersonMatch(parsedData.overall_chair.name, userId);
    };

    // Update Event Co-Chair User ID
    const handleEventCoChairChange = (index: number, userId: number) => {
        if (!parsedData) return;
        const target = parsedData.event_co_chairs[index];
        if (!target) return;

        if (!target.name || target.name === 'Added Co-Chair') {
            const matchedUser = candidateList.find((u) => u.id === userId);
            const updated = [...parsedData.event_co_chairs];
            updated[index] = {
                ...target,
                name: matchedUser?.name || 'Added Co-Chair',
                user_id: userId || null,
                matched_name: matchedUser?.name ?? null,
                matched_email: matchedUser?.email ?? null,
                matched: Boolean(userId),
                confidence: userId ? 'high' : 'unmatched',
            };
            setParsedData({ ...parsedData, event_co_chairs: updated });
            return;
        }
        propagatePersonMatch(target.name, userId);
    };

    const handleAddEventCoChair = () => {
        if (!parsedData) return;
        setParsedData({
            ...parsedData,
            event_co_chairs: [
                ...parsedData.event_co_chairs,
                {
                    name: 'Added Co-Chair',
                    user_id: null,
                    matched_name: null,
                    matched_email: null,
                    matched: false,
                    confidence: 'unmatched',
                },
            ],
        });
    };

    const handleRemoveEventCoChair = (index: number) => {
        if (!parsedData) return;
        setParsedData({
            ...parsedData,
            event_co_chairs: parsedData.event_co_chairs.filter((_, idx) => idx !== index),
        });
    };

    // Update Committee Chairperson User ID
    const handleCommitteeChairChange = (cIndex: number, userId: number) => {
        if (!parsedData) return;
        const target = parsedData.committees[cIndex]?.chairperson;
        if (target) propagatePersonMatch(target.name, userId);
    };

    // Update Committee Co-Chair User ID
    const handleCommitteeCoChairChange = (cIndex: number, coChairIndex: number, userId: number) => {
        if (!parsedData) return;
        const target = parsedData.committees[cIndex]?.co_chairs[coChairIndex];
        if (!target) return;

        if (!target.name || target.name === 'Added Co-Chair') {
            const matchedUser = candidateList.find((u) => u.id === userId);
            const updatedCommittees = [...parsedData.committees];
            const updatedCoChairs = [...updatedCommittees[cIndex].co_chairs];
            updatedCoChairs[coChairIndex] = {
                ...target,
                name: matchedUser?.name || 'Added Co-Chair',
                user_id: userId || null,
                matched_name: matchedUser?.name ?? null,
                matched_email: matchedUser?.email ?? null,
                matched: Boolean(userId),
                confidence: userId ? 'high' : 'unmatched',
            };
            updatedCommittees[cIndex] = {
                ...updatedCommittees[cIndex],
                co_chairs: updatedCoChairs,
            };
            setParsedData({ ...parsedData, committees: updatedCommittees });
            return;
        }
        propagatePersonMatch(target.name, userId);
    };

    const handleAddCommitteeCoChair = (cIndex: number) => {
        if (!parsedData) return;
        const updatedCommittees = [...parsedData.committees];
        const current = updatedCommittees[cIndex];
        updatedCommittees[cIndex] = {
            ...current,
            co_chairs: [
                ...current.co_chairs,
                {
                    name: 'Added Co-Chair',
                    user_id: null,
                    matched_name: null,
                    matched_email: null,
                    matched: false,
                    confidence: 'unmatched',
                },
            ],
        };
        setParsedData({ ...parsedData, committees: updatedCommittees });
    };

    const handleRemoveCommitteeCoChair = (cIndex: number, coChairIndex: number) => {
        if (!parsedData) return;
        const updatedCommittees = [...parsedData.committees];
        const current = updatedCommittees[cIndex];
        updatedCommittees[cIndex] = {
            ...current,
            co_chairs: current.co_chairs.filter((_, idx) => idx !== coChairIndex),
        };
        setParsedData({ ...parsedData, committees: updatedCommittees });
    };

    // Update Committee Member User ID
    const handleCommitteeMemberChange = (cIndex: number, memberIndex: number, userId: number) => {
        if (!parsedData) return;
        const target = parsedData.committees[cIndex]?.members[memberIndex];
        if (!target) return;

        if (!target.name || target.name === 'Added Member') {
            const matchedUser = candidateList.find((u) => u.id === userId);
            const updatedCommittees = [...parsedData.committees];
            const updatedMembers = [...updatedCommittees[cIndex].members];
            updatedMembers[memberIndex] = {
                ...target,
                name: matchedUser?.name || 'Added Member',
                user_id: userId || null,
                matched_name: matchedUser?.name ?? null,
                matched_email: matchedUser?.email ?? null,
                matched: Boolean(userId),
                confidence: userId ? 'high' : 'unmatched',
            };
            updatedCommittees[cIndex] = {
                ...updatedCommittees[cIndex],
                members: updatedMembers,
            };
            setParsedData({ ...parsedData, committees: updatedCommittees });
            return;
        }
        propagatePersonMatch(target.name, userId);
    };

    const handleAddCommitteeMember = (cIndex: number) => {
        if (!parsedData) return;
        const updatedCommittees = [...parsedData.committees];
        const current = updatedCommittees[cIndex];
        updatedCommittees[cIndex] = {
            ...current,
            members: [
                ...current.members,
                {
                    name: 'Added Member',
                    user_id: null,
                    matched_name: null,
                    matched_email: null,
                    matched: false,
                    confidence: 'unmatched',
                },
            ],
        };
        setParsedData({ ...parsedData, committees: updatedCommittees });
    };

    const handleRemoveCommitteeMember = (cIndex: number, memberIndex: number) => {
        if (!parsedData) return;
        const updatedCommittees = [...parsedData.committees];
        const current = updatedCommittees[cIndex];
        updatedCommittees[cIndex] = {
            ...current,
            members: current.members.filter((_, idx) => idx !== memberIndex),
        };
        setParsedData({ ...parsedData, committees: updatedCommittees });
    };

    // Toggle / Modify / Add / Remove Deliverables for Committee
    const getCommitteeDeliverables = (cIndex: number): DeliverableItem[] => {
        if (!parsedData) return [];
        const currentCommittee = parsedData.committees[cIndex];
        return currentCommittee.suggested_deliverables || parsedData.suggested_deliverables || [];
    };

    const setCommitteeDeliverables = (cIndex: number, nextDelivs: DeliverableItem[]) => {
        if (!parsedData) return;
        const updatedCommittees = [...parsedData.committees];
        updatedCommittees[cIndex] = {
            ...updatedCommittees[cIndex],
            suggested_deliverables: nextDelivs,
        };
        setParsedData({
            ...parsedData,
            committees: updatedCommittees,
        });
    };

    const handleToggleDeliverable = (cIndex: number, dIndex: number) => {
        const delivs = [...getCommitteeDeliverables(cIndex)];
        if (!delivs[dIndex]) return;
        delivs[dIndex] = { ...delivs[dIndex], selected: !delivs[dIndex].selected };
        setCommitteeDeliverables(cIndex, delivs);
    };

    const handleUpdateDeliverable = (cIndex: number, dIndex: number, patch: Partial<DeliverableItem>) => {
        const delivs = [...getCommitteeDeliverables(cIndex)];
        if (!delivs[dIndex]) return;
        delivs[dIndex] = { ...delivs[dIndex], ...patch };
        setCommitteeDeliverables(cIndex, delivs);
    };

    const handleAddDeliverable = (cIndex: number) => {
        const delivs = [...getCommitteeDeliverables(cIndex)];
        delivs.push({
            title: '',
            description: '',
            due_date: '',
            selected: true,
        });
        setCommitteeDeliverables(cIndex, delivs);
    };

    const handleRemoveDeliverable = (cIndex: number, dIndex: number) => {
        const delivs = getCommitteeDeliverables(cIndex).filter((_, idx) => idx !== dIndex);
        setCommitteeDeliverables(cIndex, delivs);
    };

    // Toggle / Modify / Add / Remove Initial Assigned Tasks for Committee
    const getCommitteeTasks = (cIndex: number): SuggestedTaskItem[] => {
        if (!parsedData) return [];
        return parsedData.committees[cIndex]?.suggested_tasks || [];
    };

    const setCommitteeTasks = (cIndex: number, nextTasks: SuggestedTaskItem[]) => {
        if (!parsedData) return;
        const updatedCommittees = [...parsedData.committees];
        updatedCommittees[cIndex] = {
            ...updatedCommittees[cIndex],
            suggested_tasks: nextTasks,
        };
        setParsedData({
            ...parsedData,
            committees: updatedCommittees,
        });
    };

    const handleToggleTask = (cIndex: number, tIndex: number) => {
        const tasks = [...getCommitteeTasks(cIndex)];
        if (!tasks[tIndex]) return;
        tasks[tIndex] = { ...tasks[tIndex], selected: !tasks[tIndex].selected };
        setCommitteeTasks(cIndex, tasks);
    };

    const handleUpdateTask = (cIndex: number, tIndex: number, patch: Partial<SuggestedTaskItem>) => {
        const tasks = [...getCommitteeTasks(cIndex)];
        if (!tasks[tIndex]) return;
        tasks[tIndex] = { ...tasks[tIndex], ...patch };
        setCommitteeTasks(cIndex, tasks);
    };

    const handleAddTask = (cIndex: number) => {
        const comm = parsedData?.committees[cIndex];
        const delivs = getCommitteeDeliverables(cIndex);
        const firstDeliv = delivs.find((d) => d.selected && d.title.trim()) || delivs[0];
        const defaultAssignee =
            comm?.members.find((m) => m.user_id) ||
            comm?.co_chairs.find((co) => co.user_id) ||
            (comm?.chairperson.user_id ? comm.chairperson : null);

        const tasks = [...getCommitteeTasks(cIndex)];
        tasks.push({
            title: '',
            description: '',
            deliverable_title: firstDeliv?.title || null,
            assigned_user_id: defaultAssignee?.user_id || null,
            assigned_name: defaultAssignee?.matched_name || defaultAssignee?.name || 'Unassigned',
            assignment_basis: defaultAssignee?.source_role_label || 'Committee Member',
            priority: 'Medium',
            due_date: parsedData?.submission_deadline || null,
            requires_review: true,
            selected: true,
        });
        setCommitteeTasks(cIndex, tasks);
    };

    const handleRemoveTask = (cIndex: number, tIndex: number) => {
        const tasks = getCommitteeTasks(cIndex).filter((_, idx) => idx !== tIndex);
        setCommitteeTasks(cIndex, tasks);
    };

    // Confirm & Submit
    const handleConfirmImport = async () => {
        if (!parsedData) return;

        // Validation safeguard: Event Chairperson must have an assigned account
        if (!parsedData.overall_chair.user_id) {
            setErrorMsg('Please select a registered account for the Event Chairperson before continuing.');
            confirmSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }

        if (duplicateConflicts.length > 0 && !allowDuplicateAssignments) {
            const first = duplicateConflicts[0];
            setErrorMsg(
                `${first.userName} is assigned to multiple different S.O. names (${first.personNames.join(', ')}). Check "Allow assigning the same account to multiple S.O. names" above or reassign one of them.`
            );
            confirmSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }

        setIsSubmitting(true);
        setErrorMsg(null);

        const payload = {
            so_number: parsedData.so_number,
            event_title: parsedData.event_title,
            event_description: parsedData.event_description || '',
            submission_deadline: parsedData.submission_deadline,
            overall_chair_user_id: parsedData.overall_chair.user_id,
            event_co_chair_user_ids: parsedData.event_co_chairs
                .map(c => c.user_id)
                .filter((id): id is number => typeof id === 'number' && id > 0),
            temp_file_path: tempFilePath,
            original_name: originalFileName,
            committees: parsedData.committees.map(c => ({
                name: c.name,
                description: c.description,
                chairperson_user_id: c.chairperson.user_id,
                co_chair_user_ids: c.co_chairs
                    .map(co => co.user_id)
                    .filter((id): id is number => typeof id === 'number' && id > 0),
                member_user_ids: c.members
                    .map(m => m.user_id)
                    .filter((id): id is number => typeof id === 'number' && id > 0),
                deliverables: (c.suggested_deliverables || parsedData.suggested_deliverables || [])
                    .filter(d => d.title.trim() !== '')
                    .map(d => ({
                        title: d.title.trim(),
                        description: d.description,
                        due_date: d.due_date || null,
                        selected: d.selected,
                    })),
                tasks: (c.suggested_tasks || [])
                    .filter(t => t.title.trim() !== '')
                    .map(t => ({
                        title: t.title.trim(),
                        description: t.description || '',
                        deliverable_title: t.deliverable_title || null,
                        assigned_user_id: t.assigned_user_id || null,
                        priority: t.priority || 'Medium',
                        due_date: t.due_date || null,
                        requires_review: t.requires_review ?? true,
                        selected: t.selected,
                    })),
            })),
        };

        const committeeCount = payload.committees.length;
        const assignedCount =
            1 +
            payload.event_co_chair_user_ids.length +
            payload.committees.reduce(
                (sum, comm) =>
                    sum +
                    (comm.chairperson_user_id ? 1 : 0) +
                    comm.co_chair_user_ids.length +
                    comm.member_user_ids.length,
                0
            );

        ExtractionProgress.start(
            [
                'Submitting reviewed S.O. payload',
                'Creating event, committees & assigning roles',
                'Finalizing deliverables & workspaces',
            ],
            'Creating Event from S.O.',
            () => {
                void handleConfirmImport();
            }
        );

        let movedToServerStep = false;

        try {
            const res = await axios.post('/projects/smart-import/confirm', payload, {
                headers: { Accept: 'application/json' },
                onUploadProgress: (progressEvent) => {
                    const total = progressEvent.total || 0;
                    if (total > 0) {
                        const fraction = Math.min(1, progressEvent.loaded / total);
                        ExtractionProgress.setDetail(
                            `Sending ${committeeCount} committees & ${assignedCount} role assignments…`,
                            fraction
                        );
                        if (fraction >= 1 && !movedToServerStep) {
                            movedToServerStep = true;
                            ExtractionProgress.setStep(
                                1,
                                `Creating "${payload.event_title}" & assigning ${assignedCount} roles…`
                            );
                        }
                    }
                },
            });

            if (!movedToServerStep) {
                ExtractionProgress.setStep(
                    1,
                    `Creating "${payload.event_title}" & assigning ${assignedCount} roles…`
                );
            }

            if (res.data?.success && res.data?.redirect_url) {
                ExtractionProgress.setStep(
                    2,
                    `Created ${committeeCount} committees & assigned ${assignedCount} roles`
                );
                ExtractionProgress.finish('Event created successfully');
                router.visit(res.data.redirect_url);
            } else {
                const msg = res.data?.message || 'Failed to create event structure.';
                setErrorMsg(msg);
                ExtractionProgress.fail(msg);
            }
        } catch (err: any) {
            const errData = err?.response?.data;
            const validationErrors = errData?.errors
                ? Object.values(errData.errors).flat().join(', ')
                : null;
            const msg =
                errData?.message ||
                validationErrors ||
                err?.message ||
                'Failed to create event structure.';
            setErrorMsg(msg);
            ExtractionProgress.fail(msg);
        } finally {
            setIsSubmitting(false);
        }
    };

    // Calculate match stats
    const stats = React.useMemo(() => {
        if (!parsedData) return { total: 0, matched: 0, unmatched: 0 };
        let total = 0;
        let matched = 0;

        // Overall Chair
        total++;
        if (parsedData.overall_chair.user_id) matched++;

        // Event Co-Chairs
        parsedData.event_co_chairs.forEach(c => {
            total++;
            if (c.user_id) matched++;
        });

        // Committees
        parsedData.committees.forEach(comm => {
            total++;
            if (comm.chairperson.user_id) matched++;

            comm.co_chairs.forEach(co => {
                total++;
                if (co.user_id) matched++;
            });

            comm.members.forEach(m => {
                total++;
                if (m.user_id) matched++;
            });
        });

        return {
            total,
            matched,
            unmatched: total - matched,
        };
    }, [parsedData]);

    // Detect if the same registered user account is assigned to 2+ different S.O. person names
    const { userToNamesMap, duplicateConflicts } = React.useMemo(() => {
        const map = new Map<number, string[]>();
        if (!parsedData) return { userToNamesMap: map, duplicateConflicts: [] as Array<{ userId: number; userName: string; personNames: string[] }> };

        const record = (p?: MatchedPersonnel) => {
            if (!p?.user_id || !p.name) return;
            const existing = map.get(p.user_id) || [];
            const norm = normalizePersonName(p.name);
            if (!existing.some((n) => normalizePersonName(n) === norm)) {
                map.set(p.user_id, [...existing, p.name]);
            }
        };

        record(parsedData.overall_chair);
        parsedData.event_co_chairs.forEach(record);
        parsedData.committees.forEach((comm) => {
            record(comm.chairperson);
            comm.co_chairs.forEach(record);
            comm.members.forEach(record);
        });

        const conflicts: Array<{ userId: number; userName: string; personNames: string[] }> = [];
        map.forEach((personNames, userId) => {
            if (personNames.length > 1) {
                const u = candidateList.find((c) => c.id === userId);
                conflicts.push({
                    userId,
                    userName: u?.name || `User #${userId}`,
                    personNames,
                });
            }
        });

        return { userToNamesMap: map, duplicateConflicts: conflicts };
    }, [parsedData, candidateList]);

    const getOtherAssignedName = (userId: number, currentPersonName: string): string | null => {
        const names = userToNamesMap.get(userId);
        if (!names) return null;
        const currNorm = normalizePersonName(currentPersonName);
        const other = names.find((n) => normalizePersonName(n) !== currNorm);
        return other || null;
    };

    const sortedCommitteeMeta = React.useMemo(() => {
        if (!parsedData) {
            return {
                allCount: 0,
                needsReviewCount: 0,
                readyCount: 0,
                entries: [] as Array<{
                    committee: CommitteeStructure;
                    originalIndex: number;
                    totalPeople: number;
                    unmatchedCount: number;
                    isReady: boolean;
                    selectedDelivsCount: number;
                }>,
            };
        }

        const isNumberedHeading = (name: string) =>
            /^(?:criterion|area|committee\s+#?\d+|\d+[.)])/i.test(name.trim());

        const mapped = parsedData.committees.map((committee, originalIndex) => {
            const chairMissing = committee.chairperson.name.trim() !== '' && !committee.chairperson.user_id;
            const coUnmatched = committee.co_chairs.filter(c => !c.user_id).length;
            const memUnmatched = committee.members.filter(m => !m.user_id).length;
            const unmatchedCount = (chairMissing ? 1 : 0) + coUnmatched + memUnmatched;
            const totalPeople =
                (committee.chairperson.name.trim() !== '' ? 1 : 0)
                + committee.co_chairs.length
                + committee.members.length;
            const delivs = committee.suggested_deliverables || parsedData.suggested_deliverables || [];
            const selectedDelivsCount = delivs.filter(d => d.selected).length;

            return {
                committee,
                originalIndex,
                totalPeople,
                unmatchedCount,
                isReady: unmatchedCount === 0 && Boolean(committee.chairperson.user_id),
                selectedDelivsCount,
            };
        });

        const needsReviewCount = mapped.filter(e => !e.isReady).length;
        const readyCount = mapped.filter(e => e.isReady).length;

        const q = committeeSearch.trim().toLowerCase();
        const filtered = mapped.filter(entry => {
            if (committeeStatusFilter.length > 0) {
                const wantsNeedsReview = committeeStatusFilter.includes('needs_review');
                const wantsReady = committeeStatusFilter.includes('ready');
                const matchesStatus =
                    (wantsNeedsReview && !entry.isReady) ||
                    (wantsReady && entry.isReady);
                if (!matchesStatus) return false;
            }
            if (!q) return true;

            const c = entry.committee;
            if (c.name.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q)) return true;
            if (c.chairperson.name.toLowerCase().includes(q)) return true;
            if (c.co_chairs.some(co => co.name.toLowerCase().includes(q))) return true;
            if (c.members.some(m => m.name.toLowerCase().includes(q))) return true;
            return false;
        });

        const sorted = [...filtered].sort((a, b) => {
            if (committeeSortMode === 'document') {
                return a.originalIndex - b.originalIndex;
            }
            if (committeeSortMode === 'review_first') {
                if (a.unmatchedCount !== b.unmatchedCount) return b.unmatchedCount - a.unmatchedCount;
                if (a.isReady !== b.isReady) return a.isReady ? 1 : -1;
                return a.originalIndex - b.originalIndex;
            }
            if (committeeSortMode === 'size_desc') {
                if (a.totalPeople !== b.totalPeople) return b.totalPeople - a.totalPeople;
                return a.committee.name.localeCompare(b.committee.name, undefined, { numeric: true, sensitivity: 'base' });
            }
            if (committeeSortMode === 'name_asc') {
                return a.committee.name.localeCompare(b.committee.name, undefined, { numeric: true, sensitivity: 'base' });
            }
            // Default: 'all' (Numbered Criteria / Areas first cleanly sorted numerically, then other groups A-Z)
            const aNum = isNumberedHeading(a.committee.name);
            const bNum = isNumberedHeading(b.committee.name);
            if (aNum !== bNum) return aNum ? -1 : 1;
            return a.committee.name.localeCompare(b.committee.name, undefined, { numeric: true, sensitivity: 'base' });
        });

        return {
            allCount: mapped.length,
            needsReviewCount,
            readyCount,
            entries: sorted,
        };
    }, [parsedData, committeeSearch, committeeStatusFilter, committeeSortMode]);

    const activeCommitteePos = React.useMemo(() => {
        if (sortedCommitteeMeta.entries.length === 0) return -1;
        const found = sortedCommitteeMeta.entries.findIndex(e => e.originalIndex === selectedCommitteeIndex);
        return found >= 0 ? found : 0;
    }, [sortedCommitteeMeta.entries, selectedCommitteeIndex]);

    const activeCommitteeEntry = activeCommitteePos >= 0 ? sortedCommitteeMeta.entries[activeCommitteePos] : null;

    const renderCommitteeCard = (committee: CommitteeStructure, cIndex: number, alwaysExpanded = false, displayOrderNumber?: number) => {
        if (!parsedData) return null;
        const isExpanded = alwaysExpanded ? true : (expandedCommittees[cIndex] ?? false);
        const delivs = committee.suggested_deliverables || parsedData.suggested_deliverables || [];
        const selectedDelivsCount = delivs.filter(d => d.selected).length;
        const tasks = committee.suggested_tasks || [];
        const selectedTasksCount = tasks.filter(t => t.selected).length;
        const peopleCount =
            (committee.chairperson.name.trim() !== '' ? 1 : 0) +
            committee.co_chairs.length +
            committee.members.length;

        return (
            <Card key={cIndex} padding="none" className="overflow-hidden border-[color:var(--border)] bg-[color:var(--surface)] transition-all">
                {/* Clean Committee Header */}
                <div
                    role={alwaysExpanded ? undefined : 'button'}
                    tabIndex={alwaysExpanded ? undefined : 0}
                    onClick={alwaysExpanded ? undefined : () => toggleCommitteeExpand(cIndex)}
                    onKeyDown={alwaysExpanded ? undefined : e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleCommitteeExpand(cIndex);
                        }
                    }}
                    aria-expanded={alwaysExpanded ? undefined : isExpanded}
                    aria-controls={alwaysExpanded ? undefined : `committee-body-${cIndex}`}
                    className={`w-full text-left px-5 py-4 bg-[color:var(--surface)] ${alwaysExpanded ? '' : 'hover:bg-[color:var(--card-surface)] cursor-pointer'} transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[color:var(--border)] focus-visible:outline-3 focus-visible:outline-[color:var(--accent)] focus-visible:outline-offset-[-2px]`}
                >
                    <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                        <span className="w-7 h-7 rounded-full bg-[#0F171E] dark:bg-[#F3F4F6] text-white dark:text-[#0F171E] font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                            {displayOrderNumber ?? cIndex + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                            {editingCommitteeIndex === cIndex ? (
                                <div
                                    className="flex items-center gap-1.5"
                                    onClick={e => e.stopPropagation()}
                                >
                                    <input
                                        type="text"
                                        value={committee.name}
                                        onChange={e => handleUpdateCommitteeField(cIndex, { name: e.target.value })}
                                        onKeyDown={e => {
                                            if (e.key === 'Enter' || e.key === 'Escape') {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                setEditingCommitteeIndex(null);
                                            }
                                        }}
                                        onBlur={() => setEditingCommitteeIndex(null)}
                                        placeholder="Committee name..."
                                        autoFocus
                                        className="w-full max-w-md px-3 py-1.5 rounded-[10px] border border-[color:var(--accent)] bg-[color:var(--surface)] text-[color:var(--text)] text-[0.9375rem] font-semibold focus:outline-none"
                                    />
                                    <button
                                        type="button"
                                        onClick={e => {
                                            e.stopPropagation();
                                            setEditingCommitteeIndex(null);
                                        }}
                                        title="Save committee name"
                                        className="p-1.5 rounded-full bg-[color:var(--status-success-bg)] text-[color:var(--status-success-text)] cursor-pointer shrink-0"
                                    >
                                        <Check className="w-4 h-4" />
                                    </button>
                                </div>
                            ) : (
                                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                    <h3 className="font-heading text-[1rem] font-bold text-[color:var(--text)] tracking-[-0.015em] break-words">
                                        {committee.name || 'Untitled Committee'}
                                    </h3>
                                    {renderTracePill(committee.source_trace, committee.name)}
                                    <button
                                        type="button"
                                        onClick={e => {
                                            e.stopPropagation();
                                            setEditingCommitteeIndex(cIndex);
                                        }}
                                        title="Edit committee name"
                                        aria-label={`Edit ${committee.name}`}
                                        className="p-1 rounded-full text-[color:var(--muted)] hover:text-[color:var(--accent)] hover:bg-[color:var(--soft-surface)] transition-colors cursor-pointer shrink-0"
                                    >
                                        <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            )}
                            <p className="text-xs text-[color:var(--muted)] mt-0.5 truncate">
                                Chair: <span className="font-semibold text-[color:var(--text)]">{committee.chairperson.name || 'Unassigned'}</span> · {committee.co_chairs.length} Co-Chairs · {committee.members.length} Members
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <button
                            type="button"
                            onClick={e => {
                                e.stopPropagation();
                                handleRemoveCommittee(cIndex);
                            }}
                            disabled={parsedData.committees.length <= 1}
                            title={
                                parsedData.committees.length <= 1
                                    ? 'At least one committee is required'
                                    : `Remove ${committee.name || 'Untitled Committee'}`
                            }
                            aria-label={`Delete committee ${committee.name || 'Untitled Committee'}`}
                            className="p-1.5 rounded-full text-[color:var(--muted)] hover:text-[color:var(--status-danger-text)] hover:bg-[color:var(--status-danger-bg)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                        {!alwaysExpanded && (
                            isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-[color:var(--muted)]" />
                            ) : (
                                <ChevronRight className="w-4 h-4 text-[color:var(--muted)]" />
                            )
                        )}
                    </div>
                </div>

                {/* Organized Tabbed Committee Body */}
                {isExpanded && (
                    <div id={`committee-body-${cIndex}`} className="bg-[color:var(--surface)]">
                        {/* Clean Inner Tab Switcher: People | Deliverables | Tasks */}
                        <div className="px-5 py-2.5 border-b border-[color:var(--border)] bg-[color:var(--card-surface)] flex items-center justify-between gap-3 flex-wrap">
                            <div
                                className="inline-flex items-center gap-1 p-1 rounded-full bg-[color:var(--surface)] border border-[color:var(--border)]"
                                role="tablist"
                                aria-label="Committee sections"
                            >
                                {(
                                    [
                                        { id: 'people', label: 'People', count: peopleCount },
                                        { id: 'deliverables', label: 'Deliverables', count: selectedDelivsCount },
                                        { id: 'tasks', label: 'Tasks', count: selectedTasksCount },
                                    ] as const
                                ).map((tab) => {
                                    const active = committeeInnerTab === tab.id;
                                    return (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            role="tab"
                                            aria-selected={active}
                                            onClick={() => setCommitteeInnerTab(tab.id)}
                                            className={`relative px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                                                active
                                                    ? 'text-white dark:text-[#0F171E]'
                                                    : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                            }`}
                                        >
                                            {active && (
                                                <motion.span
                                                    layoutId={alwaysExpanded ? 'so-committee-inner-tab' : `so-committee-inner-tab-${cIndex}`}
                                                    transition={SPRING_UI}
                                                    className="absolute inset-0 rounded-full bg-[#0F171E] dark:bg-[#F3F4F6] pointer-events-none"
                                                />
                                            )}
                                            <span className="relative z-10">{tab.label}</span>
                                            <span
                                                className={`relative z-10 font-mono text-[0.65625rem] tabular-nums ${
                                                    active ? 'text-white/80 dark:text-[#0F171E]/75' : 'text-[color:var(--muted)]'
                                                }`}
                                            >
                                                {tab.count}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>

                            {committeeInnerTab === 'people' && (
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => handleAddCommitteeCoChair(cIndex)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] hover:border-[color:var(--accent)] text-xs font-semibold text-[color:var(--text)] hover:text-[color:var(--accent)] cursor-pointer transition-colors"
                                    >
                                        <Plus className="w-3.5 h-3.5" />
                                        <span>Co-Chair</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleAddCommitteeMember(cIndex)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] hover:border-[color:var(--accent)] text-xs font-semibold text-[color:var(--text)] hover:text-[color:var(--accent)] cursor-pointer transition-colors"
                                    >
                                        <Plus className="w-3.5 h-3.5" />
                                        <span>Member</span>
                                    </button>
                                </div>
                            )}

                            {committeeInnerTab === 'deliverables' && (
                                <button
                                    type="button"
                                    onClick={() => handleAddDeliverable(cIndex)}
                                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] hover:border-[color:var(--accent)] text-xs font-semibold text-[color:var(--text)] hover:text-[color:var(--accent)] cursor-pointer transition-colors"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Add Deliverable</span>
                                </button>
                            )}

                            {committeeInnerTab === 'tasks' && (
                                <button
                                    type="button"
                                    onClick={() => handleAddTask(cIndex)}
                                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] hover:border-[color:var(--accent)] text-xs font-semibold text-[color:var(--text)] hover:text-[color:var(--accent)] cursor-pointer transition-colors"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Add Task</span>
                                </button>
                            )}
                        </div>

                        {/* TAB 1: PEOPLE (Description + Chair + Co-Chairs + Members) */}
                        {committeeInnerTab === 'people' && (
                            <div className="divide-y divide-[color:var(--border)]">
                                {/* Optional Scope / Description */}
                                <div className="px-5 py-3.5">
                                    <label className="block font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)] mb-1.5">
                                        COMMITTEE SCOPE (OPTIONAL)
                                    </label>
                                    <input
                                        type="text"
                                        value={committee.description || ''}
                                        onChange={e => handleUpdateCommitteeField(cIndex, { description: e.target.value })}
                                        placeholder="Add a brief description for this committee..."
                                        className="w-full px-3 py-2 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--card-surface)] focus:bg-[color:var(--surface)] text-[color:var(--text)] placeholder:text-[color:var(--muted)] text-sm focus:outline-none focus:border-[color:var(--accent)] transition-colors"
                                    />
                                </div>

                                {/* Chairperson & Co-Chairs */}
                                <div className="px-5 py-4 grid grid-cols-1 md:grid-cols-2 gap-5">
                                    {/* Chairperson */}
                                    <div className="space-y-2.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                                CHAIRPERSON
                                            </span>
                                            {committee.chairperson.name.trim() !== '' && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleMoveCommitteeRole(cIndex, 'chairperson', 0, 'co_chair')}
                                                    className="text-xs font-medium text-[color:var(--muted)] hover:text-[color:var(--accent)] hover:underline cursor-pointer"
                                                >
                                                    Move to Co-Chair
                                                </button>
                                            )}
                                        </div>

                                        <div className="p-3 rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] space-y-2">
                                            <div className="flex items-center flex-wrap gap-1.5">
                                                <span className="text-sm font-semibold text-[color:var(--text)] break-words">
                                                    {committee.chairperson.name || 'Unassigned'}
                                                </span>
                                                {committee.chairperson.name.trim() !== '' && renderMatchStatusIcon(committee.chairperson)}
                                                {renderTracePill(committee.chairperson.source_trace, 'Chairperson')}
                                            </div>
                                            {renderRoleTranslationBadge(committee.chairperson, 'Committee Chairperson')}
                                            <SearchableUserSelect
                                                users={candidateList}
                                                value={committee.chairperson.user_id}
                                                onChange={userId => handleCommitteeChairChange(cIndex, userId)}
                                                placeholder="Select Chairperson account..."
                                                buttonClassName="bg-[color:var(--surface)]"
                                            />
                                        </div>
                                    </div>

                                    {/* Co-Chairs */}
                                    <div className="space-y-2.5">
                                        <span className="block font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                            CO-CHAIRS ({committee.co_chairs.length})
                                        </span>

                                        {committee.co_chairs.length === 0 ? (
                                            <div className="p-3.5 rounded-[12px] border border-dashed border-[color:var(--border)] text-xs text-[color:var(--muted)]">
                                                No committee co-chairs listed.
                                            </div>
                                        ) : (
                                            <div className="space-y-2">
                                                {committee.co_chairs.map((coChair, coIdx) => {
                                                    const translatedRole = renderRoleTranslationBadge(coChair, 'Committee Co-Chair');
                                                    return (
                                                        <div key={coIdx} className="p-3 rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] space-y-2">
                                                            <div className="flex items-start justify-between gap-2">
                                                                <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                                                                    <span className="text-[0.8125rem] font-semibold text-[color:var(--text)] break-words">
                                                                        {coChair.name}
                                                                    </span>
                                                                    {renderMatchStatusIcon(coChair)}
                                                                    {renderTracePill(coChair.source_trace, coChair.name)}
                                                                </div>
                                                                <div className="flex items-center gap-2 shrink-0">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleMoveCommitteeRole(cIndex, 'co_chair', coIdx, 'chairperson')}
                                                                        className="text-[0.6875rem] font-semibold text-[color:var(--muted)] hover:text-[color:var(--accent)] cursor-pointer"
                                                                        title="Promote to Committee Chair"
                                                                    >
                                                                        Chair
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleMoveCommitteeRole(cIndex, 'co_chair', coIdx, 'member')}
                                                                        className="text-[0.6875rem] font-semibold text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                                                        title="Move to Committee Member"
                                                                    >
                                                                        Member
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleRemoveCommitteeCoChair(cIndex, coIdx)}
                                                                        title="Remove committee co-chair"
                                                                        aria-label={`Remove ${coChair.name}`}
                                                                        className="p-1 rounded-full text-[color:var(--muted)] hover:text-[color:var(--status-danger-text)] hover:bg-[color:var(--status-danger-bg)] transition-colors cursor-pointer"
                                                                    >
                                                                        <Trash2 className="w-3.5 h-3.5" />
                                                                    </button>
                                                                </div>
                                                            </div>
                                                            {translatedRole}
                                                            <SearchableUserSelect
                                                                users={candidateList}
                                                                value={coChair.user_id}
                                                                onChange={userId => handleCommitteeCoChairChange(cIndex, coIdx, userId)}
                                                                placeholder="Select account..."
                                                                className="w-full"
                                                                buttonClassName="bg-[color:var(--surface)]"
                                                            />
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Members List (Clean 2-Column Rows) */}
                                <div className="px-5 py-4 space-y-3">
                                    <span className="block font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                        MEMBERS ({committee.members.length})
                                    </span>

                                    {committee.members.length === 0 ? (
                                        <p className="text-xs text-[color:var(--muted)]">
                                            No committee members listed yet.
                                        </p>
                                    ) : (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                            {committee.members.map((member, mIdx) => {
                                                const translatedRole = renderRoleTranslationBadge(member, 'Committee Member');
                                                return (
                                                    <div key={mIdx} className="p-3 rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] space-y-2">
                                                        <div className="flex items-start justify-between gap-2">
                                                            <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                                                                <span className="text-[0.8125rem] font-semibold text-[color:var(--text)] break-words" title={member.name}>
                                                                    {member.name}
                                                                </span>
                                                                {renderMatchStatusIcon(member)}
                                                                {renderTracePill(member.source_trace, member.name)}
                                                            </div>
                                                            <div className="flex items-center gap-1.5 shrink-0">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleMoveCommitteeRole(cIndex, 'member', mIdx, 'co_chair')}
                                                                    className="text-[0.6875rem] font-medium text-[color:var(--muted)] hover:text-[color:var(--accent)] cursor-pointer"
                                                                    title="Promote to Co-Chair"
                                                                >
                                                                    Co-Chair
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleRemoveCommitteeMember(cIndex, mIdx)}
                                                                    title="Remove member"
                                                                    aria-label={`Remove ${member.name}`}
                                                                    className="p-1 rounded-full text-[color:var(--muted)] hover:text-[color:var(--status-danger-text)] hover:bg-[color:var(--status-danger-bg)] transition-colors cursor-pointer"
                                                                >
                                                                    <Trash2 className="w-3.5 h-3.5" />
                                                                </button>
                                                            </div>
                                                        </div>

                                                        {translatedRole}

                                                        <SearchableUserSelect
                                                            users={candidateList.map(u => {
                                                                const otherName = getOtherAssignedName(u.id, member.name);
                                                                return {
                                                                    ...u,
                                                                    note: otherName ? `assigned to ${otherName}` : null,
                                                                };
                                                            })}
                                                            value={member.user_id}
                                                            onChange={userId => handleCommitteeMemberChange(cIndex, mIdx, userId)}
                                                            placeholder="Select account..."
                                                            buttonClassName="bg-[color:var(--surface)]"
                                                        />
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* TAB 2: DELIVERABLES (Clean Single-Column Checklist) */}
                        {committeeInnerTab === 'deliverables' && (
                            <div className="p-5 space-y-2.5">
                                {delivs.length === 0 ? (
                                    <div className="py-6 text-center text-xs text-[color:var(--muted)] border border-dashed border-[color:var(--border)] rounded-[12px]">
                                        No deliverables extracted for this committee yet.
                                    </div>
                                ) : (
                                    delivs.map((deliv, dIdx) => (
                                        <div
                                            key={dIdx}
                                            className={`p-3.5 rounded-[14px] border flex items-start gap-3 transition-all ${
                                                deliv.selected
                                                    ? 'border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-2xs)]'
                                                    : 'border-[color:var(--border)] bg-[color:var(--card-surface)] opacity-65'
                                            }`}
                                        >
                                            <div className="pt-1 shrink-0">
                                                <Checkbox
                                                    checked={deliv.selected}
                                                    onChange={() => handleToggleDeliverable(cIndex, dIdx)}
                                                    aria-label={`Include deliverable ${deliv.title || dIdx + 1}`}
                                                />
                                            </div>
                                            <div className="flex-1 min-w-0 space-y-2">
                                                <div className="flex items-start gap-2">
                                                    <AutoExpandTextarea
                                                        value={deliv.title}
                                                        onChange={(val) => handleUpdateDeliverable(cIndex, dIdx, { title: val })}
                                                        placeholder="Deliverable title..."
                                                        className="w-full px-3 py-1.5 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--card-surface)] focus:bg-[color:var(--surface)] text-[color:var(--text)] placeholder:text-[color:var(--muted)] text-sm font-semibold leading-snug resize-none overflow-hidden focus:outline-none focus:border-[color:var(--accent)]"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveDeliverable(cIndex, dIdx)}
                                                        title="Remove deliverable"
                                                        aria-label={`Remove deliverable ${deliv.title || dIdx + 1}`}
                                                        className="p-1.5 rounded-full text-[color:var(--muted)] hover:text-[color:var(--status-danger-text)] hover:bg-[color:var(--status-danger-bg)] transition-colors cursor-pointer shrink-0"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>

                                                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                                    <input
                                                        type="text"
                                                        value={
                                                            deliv.description === 'Deliverable extracted from Special Order.'
                                                                ? ''
                                                                : deliv.description
                                                        }
                                                        onChange={e => handleUpdateDeliverable(cIndex, dIdx, { description: e.target.value })}
                                                        placeholder="Notes or details (optional)..."
                                                        className="flex-1 px-3 py-1.5 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--card-surface)] focus:bg-[color:var(--surface)] text-[color:var(--text)] placeholder:text-[color:var(--muted)] text-xs focus:outline-none focus:border-[color:var(--accent)]"
                                                    />
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <input
                                                            type="date"
                                                            value={deliv.due_date || ''}
                                                            onChange={e => handleUpdateDeliverable(cIndex, dIdx, { due_date: e.target.value })}
                                                            aria-label="Deliverable deadline"
                                                            className="w-[8.75rem] px-2.5 py-1.5 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--card-surface)] text-[color:var(--text)] text-xs focus:outline-none focus:border-[color:var(--accent)]"
                                                        />
                                                        {renderTracePill(deliv.source_trace, deliv.title)}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        )}

                        {/* TAB 3: INITIAL TASKS (Clean Neutral Surface Rows) */}
                        {committeeInnerTab === 'tasks' && (
                            <div className="p-5 space-y-2.5">
                                {tasks.length === 0 ? (
                                    <div className="py-6 text-center text-xs text-[color:var(--muted)] border border-dashed border-[color:var(--border)] rounded-[12px]">
                                        No initial tasks queued for this committee. Click “Add Task” to pre-assign work.
                                    </div>
                                ) : (
                                    tasks.map((taskItem, tIdx) => (
                                        <div
                                            key={tIdx}
                                            className={`p-3.5 rounded-[14px] border flex items-start gap-3 transition-all ${
                                                taskItem.selected
                                                    ? 'border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-2xs)]'
                                                    : 'border-[color:var(--border)] bg-[color:var(--card-surface)] opacity-65'
                                            }`}
                                        >
                                            <div className="pt-1 shrink-0">
                                                <Checkbox
                                                    checked={taskItem.selected}
                                                    onChange={() => handleToggleTask(cIndex, tIdx)}
                                                    aria-label={`Include task ${taskItem.title || tIdx + 1}`}
                                                />
                                            </div>
                                            <div className="flex-1 min-w-0 space-y-2.5">
                                                <div className="flex items-center gap-2">
                                                    <input
                                                        type="text"
                                                        value={taskItem.title}
                                                        onChange={e => handleUpdateTask(cIndex, tIdx, { title: e.target.value })}
                                                        placeholder="Initial task title..."
                                                        className="w-full px-3 py-1.5 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--card-surface)] focus:bg-[color:var(--surface)] text-[color:var(--text)] text-sm font-semibold focus:outline-none focus:border-[color:var(--accent)]"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveTask(cIndex, tIdx)}
                                                        title="Remove task"
                                                        aria-label={`Remove task ${taskItem.title || tIdx + 1}`}
                                                        className="p-1.5 rounded-full text-[color:var(--muted)] hover:text-[color:var(--status-danger-text)] hover:bg-[color:var(--status-danger-bg)] transition-colors cursor-pointer shrink-0"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>

                                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                                    <div>
                                                        <label className="block font-mono text-[0.625rem] uppercase tracking-[0.08em] text-[color:var(--muted)] mb-1">
                                                            Assignee
                                                        </label>
                                                        <SearchableUserSelect
                                                            users={candidateList}
                                                            value={taskItem.assigned_user_id}
                                                            onChange={uid => {
                                                                const matched = candidateList.find(u => u.id === uid);
                                                                handleUpdateTask(cIndex, tIdx, {
                                                                    assigned_user_id: uid || null,
                                                                    assigned_name: matched?.name || 'Unassigned',
                                                                });
                                                            }}
                                                            placeholder="Select assignee..."
                                                            buttonClassName="py-1.5 text-xs bg-[color:var(--card-surface)]"
                                                        />
                                                    </div>

                                                    <div>
                                                        <label className="block font-mono text-[0.625rem] uppercase tracking-[0.08em] text-[color:var(--muted)] mb-1">
                                                            Deliverable
                                                        </label>
                                                        <select
                                                            value={taskItem.deliverable_title || ''}
                                                            onChange={e => handleUpdateTask(cIndex, tIdx, { deliverable_title: e.target.value || null })}
                                                            className="w-full px-2.5 py-1.5 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--card-surface)] text-[color:var(--text)] text-xs focus:outline-none focus:border-[color:var(--accent)]"
                                                        >
                                                            <option value="">First committee deliverable</option>
                                                            {delivs.filter(d => d.title.trim()).map((d, idx) => (
                                                                <option key={idx} value={d.title}>
                                                                    {d.title}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>

                                                    <div>
                                                        <label className="block font-mono text-[0.625rem] uppercase tracking-[0.08em] text-[color:var(--muted)] mb-1">
                                                            Priority
                                                        </label>
                                                        <select
                                                            value={taskItem.priority}
                                                            onChange={e => handleUpdateTask(cIndex, tIdx, { priority: e.target.value as 'Low' | 'Medium' | 'High' })}
                                                            className="w-full px-2.5 py-1.5 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--card-surface)] text-[color:var(--text)] text-xs focus:outline-none focus:border-[color:var(--accent)]"
                                                        >
                                                            <option value="High">High</option>
                                                            <option value="Medium">Medium</option>
                                                            <option value="Low">Low</option>
                                                        </select>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        )}
                    </div>
                )}
            </Card>
        );
    };

    const totalSelectedDeliverables = parsedData
        ? parsedData.committees.reduce(
              (sum, c) =>
                  sum +
                  (c.suggested_deliverables || parsedData.suggested_deliverables || []).filter(
                      (d) => d.selected
                  ).length,
              0
          )
        : 0;

    const totalSelectedTasks = parsedData
        ? parsedData.committees.reduce(
              (sum, c) => sum + (c.suggested_tasks || []).filter((t) => t.selected).length,
              0
          )
        : 0;

    return (
        <AppLayout hidePageHeadingBanner>
            <Head title="Smart S.O. Import" />
            <div className="itask-home-dotfield" aria-hidden="true" />

            <motion.div
                variants={staggerContainer}
                initial="hidden"
                animate="visible"
                className="relative z-10 w-full space-y-5 pt-2 pb-12"
            >
                {/* ── Unified Minimal Page Header & Compact Stepper ── */}
                <motion.div
                    variants={surfaceRiseVariant}
                    className="flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                    <div className="min-w-0">
                        <h1 className="font-heading text-2xl sm:text-[1.75rem] font-bold text-[color:var(--text)] tracking-[-0.03em] leading-tight">
                            Smart S.O. Import
                        </h1>
                        <p className="text-[0.84375rem] text-[color:var(--muted)] mt-1 truncate">
                            {parsedData
                                ? `Reviewing ${originalFileName || parsedData.so_number || 'extracted Special Order'}`
                                : 'Upload a Special Order to automatically extract committees, roles, and deliverables.'}
                        </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                        {/* Compact Stepper Pill */}
                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[color:var(--surface)] border border-[color:var(--border)] shadow-[var(--shadow-2xs)] text-xs">
                            {[
                                { n: '1', label: 'Upload', done: Boolean(parsedData), active: !parsedData },
                                { n: '2', label: 'Review', done: false, active: Boolean(parsedData) && !isSubmitting },
                                { n: '3', label: 'Create', done: false, active: isSubmitting },
                            ].map((s, idx) => (
                                <React.Fragment key={s.n}>
                                    <span className="inline-flex items-center gap-1.5">
                                        <span
                                            className={`w-5 h-5 rounded-full font-mono text-[0.6875rem] font-bold flex items-center justify-center ${
                                                s.done
                                                    ? 'bg-[#126B46] text-white'
                                                    : s.active
                                                      ? 'bg-[#C94A0C] text-white'
                                                      : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)]'
                                            }`}
                                        >
                                            {s.done ? <Check className="w-3 h-3 stroke-[3]" /> : s.n}
                                        </span>
                                        <span
                                            className={
                                                s.active || s.done
                                                    ? 'font-semibold text-[color:var(--text)]'
                                                    : 'text-[color:var(--muted)]'
                                            }
                                        >
                                            {s.label}
                                        </span>
                                    </span>
                                    {idx < 2 && <ChevronRight className="w-3.5 h-3.5 text-[color:var(--border-strong)]" />}
                                </React.Fragment>
                            ))}
                        </div>

                        {parsedData && (
                            <>
                                {parsedData.extraction_meta && (
                                    <button
                                        type="button"
                                        aria-expanded={showTraceInspector}
                                        aria-controls="so-trace-inspector"
                                        onClick={() => setShowTraceInspector(prev => !prev)}
                                        className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                                            showTraceInspector
                                                ? 'bg-[#0F171E] dark:bg-[#F3F4F6] text-white dark:text-[#0F171E] border-transparent'
                                                : 'bg-[color:var(--surface)] border-[color:var(--border)] text-[color:var(--text)] hover:border-[color:var(--border-strong)]'
                                        }`}
                                    >
                                        <Eye className="w-3.5 h-3.5" />
                                        <span>{showTraceInspector ? 'Hide Source' : 'Source Trace'}</span>
                                    </button>
                                )}

                                <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => {
                                        setParsedData(null);
                                        setTempFilePath(null);
                                        setRemovedCommitteeHistory([]);
                                    }}
                                    leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                                >
                                    Upload another
                                </Button>
                            </>
                        )}
                    </div>
                </motion.div>

                {(errorMsg || duplicateConflict) && (
                    <div className="p-4 rounded-[16px] bg-[color:var(--status-danger-bg)] border border-[color:var(--status-danger-border)] text-[color:var(--status-danger-text)] text-sm flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                            <p className="font-semibold">{duplicateConflict ? 'Duplicate Event Blocked' : 'Notice'}</p>
                            <p className="text-xs leading-relaxed">{duplicateConflict?.message || errorMsg}</p>
                            {duplicateConflict?.url && (
                                <Link
                                    href={duplicateConflict.url}
                                    className="inline-flex items-center gap-1 text-xs font-semibold underline"
                                >
                                    Open existing event: {duplicateConflict.title || 'View event'} →
                                </Link>
                            )}
                        </div>
                    </div>
                )}

                {/* ═══════════════════════════════════════════════════
                    PHASE 1: CLEAN UPLOAD STAGE
                ═══════════════════════════════════════════════════ */}
                {!parsedData && (
                    <motion.div
                        variants={surfaceRiseVariant}
                        className="grid grid-cols-1 lg:grid-cols-[1.45fr_1fr] gap-5 items-stretch"
                    >
                        {/* Left: Drag-and-Drop Document Dropzone */}
                        <div
                            onDragOver={(e) => {
                                e.preventDefault();
                                setIsDraggingFile(true);
                            }}
                            onDragLeave={() => setIsDraggingFile(false)}
                            onDrop={(e) => {
                                e.preventDefault();
                                setIsDraggingFile(false);
                                const file = e.dataTransfer.files?.[0];
                                if (file) parseSelectedFile(file);
                            }}
                            className={`rounded-[22px] border-2 border-dashed p-8 sm:p-10 flex flex-col justify-center text-center transition-colors shadow-[var(--glass-shadow)] ${
                                isDraggingFile
                                    ? 'border-[#C94A0C] bg-[color:var(--accent-soft)]/50'
                                    : 'border-[color:var(--border-strong)] bg-[color:var(--surface)] hover:border-[#C94A0C]/60'
                            }`}
                        >
                            <div className="max-w-md mx-auto space-y-5">
                                <div className="w-14 h-14 rounded-2xl bg-[color:var(--accent-soft)] text-[color:var(--accent)] flex items-center justify-center mx-auto">
                                    {isParsing ? (
                                        <LoaderGooeyBlobs size={7} color="var(--accent)" />
                                    ) : (
                                        <UploadCloud className="w-7 h-7 stroke-[1.8]" />
                                    )}
                                </div>

                                <div className="space-y-1.5">
                                    <h2 className="font-heading text-lg font-bold text-[color:var(--text)] tracking-[-0.02em]">
                                        Drop a Special Order or Memo here
                                    </h2>
                                    <p className="text-sm text-[color:var(--muted)] leading-relaxed">
                                        PDF, scanned image (OCR), DOCX, or TXT up to 20MB. Every extracted role and deliverable links back to its page and line.
                                    </p>
                                </div>

                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".pdf,.png,.jpg,.jpeg,.docx,.txt"
                                    onChange={handleFileUpload}
                                    className="hidden"
                                />

                                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                                    <Button
                                        variant="primary"
                                        size="md"
                                        className="w-full sm:w-auto"
                                        isLoading={isParsing}
                                        disabled={isParsing}
                                        onClick={() => fileInputRef.current?.click()}
                                        leftIcon={!isParsing ? <FileText className="w-4 h-4" /> : undefined}
                                    >
                                        {isParsing ? 'Analyzing S.O....' : 'Select S.O. Document'}
                                    </Button>

                                    <Button
                                        variant="secondary"
                                        size="md"
                                        disabled={isParsing}
                                        onClick={handleLoadSample}
                                        className="w-full sm:w-auto"
                                        leftIcon={<Sparkles className="w-4 h-4 text-[color:var(--accent)]" />}
                                    >
                                        Try Sample S.O. 755
                                    </Button>
                                </div>

                                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                                    {['PDF', 'Scanned OCR', 'DOCX', 'PNG / JPG', 'TXT'].map((fmt) => (
                                        <span
                                            key={fmt}
                                            className="px-2.5 py-0.5 rounded-full bg-[color:var(--card-surface)] border border-[color:var(--border)] font-mono text-[0.6875rem] text-[color:var(--muted)]"
                                        >
                                            {fmt}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Right: Clean Role Mapping Quick Reference */}
                        <Card padding="lg" className="flex flex-col justify-between space-y-5">
                            <div className="space-y-3">
                                <p className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--accent-text)]">
                                    AUTOMATIC ROLE MAPPING
                                </p>
                                <h3 className="font-heading text-base font-bold text-[color:var(--text)] tracking-[-0.015em]">
                                    Document titles map cleanly into iTasks roles
                                </h3>

                                <div className="space-y-2 pt-1">
                                    {[
                                        { source: 'Project Director / Over-all Chair', target: 'Event Chairperson' },
                                        { source: 'TWG Head / Focal / Cluster Lead', target: 'Committee Chair' },
                                        { source: 'Assistant Head / Sub-Chair', target: 'Committee Co-Chair' },
                                        { source: 'Secretariat / Support Staff', target: 'Committee Member' },
                                    ].map((row) => (
                                        <div
                                            key={row.source}
                                            className="px-3.5 py-2.5 rounded-[12px] bg-[color:var(--card-surface)] border border-[color:var(--border)] flex items-center justify-between gap-2 text-xs"
                                        >
                                            <span className="text-[color:var(--muted)] truncate">{row.source}</span>
                                            <ArrowRight className="w-3.5 h-3.5 text-[color:var(--accent)] shrink-0" />
                                            <span className="font-semibold text-[color:var(--text)] shrink-0">{row.target}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="pt-3 border-t border-[color:var(--border)] flex items-center justify-between gap-2 text-xs text-[color:var(--muted)] flex-wrap">
                                <span className="inline-flex items-center gap-1.5">
                                    <ShieldCheck className="w-3.5 h-3.5 text-[#126B46]" />
                                    Editable before import
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <MapPin className="w-3.5 h-3.5 text-[color:var(--accent)]" />
                                    Page &amp; line source trace
                                </span>
                            </div>
                        </Card>
                    </motion.div>
                )}

                {/* ═══════════════════════════════════════════════════
                    PHASE 2: CLEAN, ORGANIZED EXTRACTED S.O. REVIEW
                ═══════════════════════════════════════════════════ */}
                {parsedData && (
                    <div className="space-y-5">
                        {/* ── 1. Compact Single-Card Summary Strip ── */}
                        <div ref={traceInspectorRef}>
                            <Card padding="none" className="overflow-hidden border-[color:var(--border)] bg-[color:var(--surface)]">
                                <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-[color:var(--border)]">
                                    <div className="px-5 py-3.5 min-w-0">
                                        <span className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)] block">
                                            S.O. NUMBER
                                        </span>
                                        <p className="text-sm font-bold text-[color:var(--text)] mt-1 truncate" title={parsedData.so_number}>
                                            {parsedData.so_number || 'Unnumbered Order'}
                                        </p>
                                        <p className="font-mono text-[0.6875rem] text-[color:var(--muted)] mt-0.5 truncate">
                                            {parsedData.extraction_meta?.page_count
                                                ? `${parsedData.extraction_meta.page_count} ${parsedData.extraction_meta.page_count === 1 ? 'page' : 'pages'}`
                                                : 'Extracted'}
                                        </p>
                                    </div>

                                    <div className="px-5 py-3.5">
                                        <span className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)] block">
                                            COMMITTEES
                                        </span>
                                        <p className="text-xl font-bold font-mono tabular-nums text-[color:var(--text)] mt-0.5">
                                            {parsedData.committees.length}
                                        </p>
                                        <p className="text-xs text-[color:var(--muted)]">
                                            {sortedCommitteeMeta.readyCount}/{parsedData.committees.length} ready
                                        </p>
                                    </div>

                                    <div className="px-5 py-3.5">
                                        <span className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)] block">
                                            WORK ITEMS
                                        </span>
                                        <p className="text-xl font-bold font-mono tabular-nums text-[color:var(--text)] mt-0.5">
                                            {totalSelectedDeliverables}
                                            <span className="text-xs font-sans font-medium text-[color:var(--muted)] ml-1.5">
                                                deliverables
                                            </span>
                                        </p>
                                        <p className="text-xs text-[color:var(--muted)]">
                                            {totalSelectedTasks} initial {totalSelectedTasks === 1 ? 'task' : 'tasks'}
                                        </p>
                                    </div>

                                    <div className="px-5 py-3.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                                ACCOUNTS LINKED
                                            </span>
                                            <span className="font-mono text-xs font-bold tabular-nums text-[color:var(--text)]">
                                                {stats.matched}/{stats.total}
                                            </span>
                                        </div>
                                        <div className="mt-2">
                                            <StatusProgressBar
                                                progress={stats.total > 0 ? Math.round((stats.matched / stats.total) * 100) : 0}
                                                isCompleted={stats.unmatched === 0 && stats.total > 0}
                                                size="sm"
                                                ariaLabel="Mapped S.O. personnel percentage"
                                            />
                                        </div>
                                        <p className="text-xs mt-1.5">
                                            {stats.unmatched > 0 ? (
                                                <span className="text-[color:var(--accent-text)] font-medium">
                                                    {stats.unmatched} unlinked
                                                </span>
                                            ) : (
                                                <span className="text-[#126B46] dark:text-emerald-400 font-medium">
                                                    All accounts matched
                                                </span>
                                            )}
                                        </p>
                                    </div>
                                </div>

                                {parsedData.extraction_meta?.warnings && parsedData.extraction_meta.warnings.length > 0 && (
                                    <div className="px-5 py-2.5 border-t border-[color:var(--border)] bg-[color:var(--status-neutral-bg)] text-xs text-[color:var(--status-neutral-text)] flex flex-wrap items-center gap-x-4 gap-y-1">
                                        {parsedData.extraction_meta.warnings.map((warn, wIdx) => (
                                            <span key={wIdx} className="inline-flex items-center gap-1.5">
                                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                                <span>{warn}</span>
                                            </span>
                                        ))}
                                    </div>
                                )}

                                {/* Collapsible Document Source Trace Drawer */}
                                <AnimatePresence>
                                    {showTraceInspector && parsedData.extraction_meta && (
                                        <motion.div
                                            id="so-trace-inspector"
                                            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                                            animate={{ opacity: 1, height: 'auto' }}
                                            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                                            transition={{ duration: 0.22, ease: 'easeOut' }}
                                            className="overflow-hidden border-t border-[color:var(--border)] bg-[color:var(--card-surface)]"
                                        >
                                            <div className="p-4 sm:p-5 space-y-3">
                                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                                    <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Document Pages">
                                                        <span className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)] mr-1">
                                                            SOURCE TRACE
                                                        </span>
                                                        {(parsedData.extraction_meta.pages || []).map((p) => {
                                                            const isSelected = activeTracePage === p.page && traceSearchQuery.trim() === '';
                                                            return (
                                                                <button
                                                                    key={p.page}
                                                                    type="button"
                                                                    role="tab"
                                                                    aria-selected={isSelected}
                                                                    onClick={() => {
                                                                        setActiveTracePage(p.page);
                                                                        setTraceSearchQuery('');
                                                                    }}
                                                                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                                                                        isSelected
                                                                            ? 'bg-[#0F171E] dark:bg-[#F3F4F6] text-white dark:text-[#0F171E] border-transparent'
                                                                            : 'bg-[color:var(--surface)] text-[color:var(--text)] border-[color:var(--border)] hover:border-[color:var(--border-strong)]'
                                                                    }`}
                                                                >
                                                                    Page {p.page}
                                                                </button>
                                                            );
                                                        })}
                                                    </div>

                                                    <div className="relative w-full sm:w-64">
                                                        <Search className="w-3.5 h-3.5 text-[color:var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                                        <input
                                                            type="search"
                                                            value={traceSearchQuery}
                                                            onChange={(e) => setTraceSearchQuery(e.target.value)}
                                                            placeholder="Search extracted lines..."
                                                            aria-label="Search extracted document lines"
                                                            className="w-full pl-8 pr-3 py-1.5 rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] text-xs text-[color:var(--text)] focus:outline-none focus:border-[color:var(--accent)]"
                                                        />
                                                    </div>
                                                </div>

                                                <div className="max-h-64 overflow-y-auto rounded-[12px] border border-[color:var(--border)] bg-[color:var(--surface)] p-2 font-mono text-xs space-y-0.5">
                                                    {(() => {
                                                        const q = traceSearchQuery.trim().toLowerCase();
                                                        const allPages = parsedData.extraction_meta?.pages || [];
                                                        const rowsToRender = q !== ''
                                                            ? allPages.flatMap(p =>
                                                                p.lines
                                                                    .filter(l => l.text.toLowerCase().includes(q))
                                                                    .map(l => ({ page: p.page, line: l.line, text: l.text }))
                                                            )
                                                            : (allPages.find(p => p.page === activeTracePage)?.lines || []).map(l => ({
                                                                page: activeTracePage,
                                                                line: l.line,
                                                                text: l.text,
                                                            }));

                                                        if (rowsToRender.length === 0) {
                                                            return (
                                                                <div className="p-4 text-center text-[color:var(--muted)] font-sans text-xs">
                                                                    {q !== '' ? `No lines match "${traceSearchQuery}".` : 'No readable lines recorded for this page.'}
                                                                </div>
                                                            );
                                                        }

                                                        return rowsToRender.map((row) => {
                                                            const rowKey = `${row.page}:${row.line}`;
                                                            const isHighlighted =
                                                                highlightedTrace?.page === row.page && highlightedTrace?.line === row.line;

                                                            return (
                                                                <div
                                                                    key={rowKey}
                                                                    ref={(el) => {
                                                                        traceLineRefs.current[rowKey] = el;
                                                                    }}
                                                                    className={`flex items-start gap-2.5 px-2.5 py-1 rounded-[6px] transition-colors ${
                                                                        isHighlighted
                                                                            ? 'bg-[color:var(--accent-soft)] text-[color:var(--text)] font-semibold ring-1 ring-[color:var(--accent)]/40'
                                                                            : 'hover:bg-[color:var(--card-surface)] text-[color:var(--text)]'
                                                                    }`}
                                                                >
                                                                    <span className="text-[0.6875rem] text-[color:var(--muted)] select-none shrink-0 w-16 pt-0.5">
                                                                        P{row.page}·L{row.line}
                                                                    </span>
                                                                    <span className="break-words whitespace-pre-wrap flex-1">
                                                                        {row.text}
                                                                    </span>
                                                                </div>
                                                            );
                                                        });
                                                    })()}
                                                </div>
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </Card>
                        </div>

                        {/* ── 2. Clean Primary Workspace Switcher: Event & Leadership | Committees ── */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div
                                className="inline-flex items-center p-1 rounded-full bg-[color:var(--surface)] border border-[color:var(--border)] shadow-[var(--shadow-2xs)] gap-1 self-start"
                                role="tablist"
                                aria-label="S.O. review sections"
                            >
                                {(
                                    [
                                        {
                                            id: 'overview',
                                            label: 'Event & Leadership',
                                            statusDot: parsedData.overall_chair.user_id ? 'bg-[#126B46]' : 'bg-[#C94A0C]',
                                        },
                                        {
                                            id: 'committees',
                                            label: `Committees (${parsedData.committees.length})`,
                                            statusDot:
                                                sortedCommitteeMeta.needsReviewCount === 0
                                                    ? 'bg-[#126B46]'
                                                    : 'bg-[#C94A0C]',
                                        },
                                    ] as const
                                ).map((tab) => {
                                    const active = activeReviewSection === tab.id;
                                    return (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            role="tab"
                                            aria-selected={active}
                                            onClick={() => setActiveReviewSection(tab.id)}
                                            className={`relative px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 ${
                                                active
                                                    ? 'text-white dark:text-[#0F171E]'
                                                    : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                            }`}
                                        >
                                            {active && (
                                                <motion.span
                                                    layoutId="so-review-section-pill"
                                                    transition={SPRING_UI}
                                                    className="absolute inset-0 rounded-full bg-[#0F171E] dark:bg-[#F3F4F6] pointer-events-none"
                                                />
                                            )}
                                            <span className={`relative z-10 w-1.5 h-1.5 rounded-full ${tab.statusDot}`} />
                                            <span className="relative z-10">{tab.label}</span>
                                        </button>
                                    );
                                })}
                            </div>

                            {activeReviewSection === 'overview' && (
                                <button
                                    type="button"
                                    onClick={() => setActiveReviewSection('committees')}
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[color:var(--accent-text)] hover:underline cursor-pointer self-start sm:self-center"
                                >
                                    <span>Next: Review {parsedData.committees.length} committees</span>
                                    <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>

                        {/* ── SECTION A: EVENT & EXECUTIVE LEADERSHIP ── */}
                        {activeReviewSection === 'overview' && (
                            <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-5 items-start">
                                {/* Left: Event Metadata */}
                                <Card padding="none" className="overflow-hidden border-[color:var(--border)] bg-[color:var(--surface)]">
                                    <div className="px-5 py-3.5 border-b border-[color:var(--border)] flex items-center justify-between gap-2">
                                        <span className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                            EVENT DETAILS
                                        </span>
                                        <span className="font-mono text-[0.6875rem] text-[color:var(--muted)]">
                                            Editable
                                        </span>
                                    </div>

                                    <div className="p-5 space-y-4">
                                        <div className="space-y-1.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <label className="text-xs font-semibold text-[color:var(--text)]">
                                                    Event title
                                                </label>
                                                {renderTracePill(parsedData.field_traces?.event_title, 'Event Title')}
                                            </div>
                                            <input
                                                type="text"
                                                value={parsedData.event_title}
                                                onChange={e => setParsedData({ ...parsedData, event_title: e.target.value })}
                                                placeholder="Enter event title..."
                                                className="w-full px-3.5 py-2.5 rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] focus:bg-[color:var(--surface)] text-[color:var(--text)] placeholder:text-[color:var(--muted)] text-sm font-semibold focus:border-[color:var(--accent)] focus:outline-none transition-colors"
                                            />
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                            <div className="space-y-1.5">
                                                <div className="flex items-center justify-between gap-1">
                                                    <label className="text-xs font-semibold text-[color:var(--text)]">
                                                        Special Order No.
                                                    </label>
                                                    {renderTracePill(parsedData.field_traces?.so_number, 'S.O. Number')}
                                                </div>
                                                <input
                                                    type="text"
                                                    value={parsedData.so_number}
                                                    onChange={e => setParsedData({ ...parsedData, so_number: e.target.value })}
                                                    placeholder="S.O. No. ..."
                                                    className="w-full px-3.5 py-2.5 rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] focus:bg-[color:var(--surface)] text-[color:var(--text)] placeholder:text-[color:var(--muted)] text-sm font-medium focus:border-[color:var(--accent)] focus:outline-none transition-colors"
                                                />
                                            </div>

                                            <div className="space-y-1.5">
                                                <div className="flex items-center justify-between gap-1">
                                                    <label className="text-xs font-semibold text-[color:var(--text)]">
                                                        Target deadline
                                                    </label>
                                                    {renderTracePill(parsedData.field_traces?.submission_deadline, 'Target Deadline')}
                                                </div>
                                                <input
                                                    type="date"
                                                    value={parsedData.submission_deadline}
                                                    onChange={e => setParsedData({ ...parsedData, submission_deadline: e.target.value })}
                                                    className="w-full px-3.5 py-2.5 rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] focus:bg-[color:var(--surface)] text-[color:var(--text)] text-sm font-medium focus:border-[color:var(--accent)] focus:outline-none transition-colors"
                                                />
                                            </div>
                                        </div>

                                        <div className="space-y-1.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <label className="text-xs font-semibold text-[color:var(--text)]">
                                                    Event description
                                                </label>
                                                {renderTracePill(parsedData.field_traces?.event_description, 'Event Description')}
                                            </div>
                                            <textarea
                                                rows={3}
                                                value={parsedData.event_description || ''}
                                                onChange={e => setParsedData({ ...parsedData, event_description: e.target.value })}
                                                placeholder="Summary of event scope and purpose..."
                                                className="w-full px-3.5 py-2.5 rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] focus:bg-[color:var(--surface)] text-[color:var(--text)] text-sm leading-relaxed focus:border-[color:var(--accent)] focus:outline-none transition-colors resize-none"
                                            />
                                        </div>
                                    </div>
                                </Card>

                                {/* Right: Executive Leadership (Chairperson + Event Co-Chairs) */}
                                <Card padding="none" className="overflow-hidden border-[color:var(--border)] bg-[color:var(--surface)]">
                                    <div className="px-5 py-3.5 border-b border-[color:var(--border)] flex items-center justify-between gap-2">
                                        <span className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                            EXECUTIVE LEADERSHIP
                                        </span>
                                        <button
                                            type="button"
                                            onClick={handleAddEventCoChair}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] hover:border-[color:var(--accent)] text-xs font-semibold text-[color:var(--text)] hover:text-[color:var(--accent)] cursor-pointer transition-colors"
                                        >
                                            <Plus className="w-3.5 h-3.5" />
                                            <span>Add Co-Chair</span>
                                        </button>
                                    </div>

                                    <div className="divide-y divide-[color:var(--border)]">
                                        {/* Event Chairperson */}
                                        <div className="p-5 space-y-2.5">
                                            <span className="block font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                                EVENT CHAIRPERSON
                                            </span>
                                            <div className="flex items-center flex-wrap gap-1.5">
                                                <span className="text-sm font-semibold text-[color:var(--text)] break-words">
                                                    {parsedData.overall_chair.name || 'No Chairperson Listed'}
                                                </span>
                                                {parsedData.overall_chair.name.trim() !== '' && renderMatchStatusIcon(parsedData.overall_chair)}
                                                {renderTracePill(parsedData.overall_chair.source_trace, 'Event Chairperson')}
                                            </div>
                                            {renderRoleTranslationBadge(parsedData.overall_chair, 'Event Chairperson')}
                                            <SearchableUserSelect
                                                users={candidateList}
                                                value={parsedData.overall_chair.user_id}
                                                onChange={handleOverallChairChange}
                                                placeholder="Select Chairperson account..."
                                                className="w-full"
                                                buttonClassName="bg-[color:var(--card-surface)]"
                                            />
                                        </div>

                                        {/* Event Co-Chairs */}
                                        <div className="p-5 space-y-3">
                                            <span className="block font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                                EVENT CO-CHAIRS ({parsedData.event_co_chairs.length})
                                            </span>

                                            {parsedData.event_co_chairs.length === 0 ? (
                                                <p className="text-xs text-[color:var(--muted)]">
                                                    No event co-chairs listed.
                                                </p>
                                            ) : (
                                                <div className="space-y-2.5">
                                                    {parsedData.event_co_chairs.map((coChair, idx) => {
                                                        const translatedRole = renderRoleTranslationBadge(coChair, 'Event Co-Chair');
                                                        return (
                                                            <div key={idx} className="p-3 rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card-surface)] space-y-2">
                                                                <div className="flex items-start justify-between gap-2">
                                                                    <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                                                                        <span className="text-[0.8125rem] font-semibold text-[color:var(--text)] break-words">
                                                                            {coChair.name}
                                                                        </span>
                                                                        {renderMatchStatusIcon(coChair)}
                                                                        {renderTracePill(coChair.source_trace, coChair.name)}
                                                                    </div>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleRemoveEventCoChair(idx)}
                                                                        title="Remove event co-chair"
                                                                        aria-label={`Remove ${coChair.name}`}
                                                                        className="p-1 rounded-full text-[color:var(--muted)] hover:text-[color:var(--status-danger-text)] hover:bg-[color:var(--status-danger-bg)] transition-colors cursor-pointer shrink-0"
                                                                    >
                                                                        <Trash2 className="w-3.5 h-3.5" />
                                                                    </button>
                                                                </div>

                                                                {translatedRole}

                                                                <SearchableUserSelect
                                                                    users={candidateList}
                                                                    value={coChair.user_id}
                                                                    onChange={userId => handleEventCoChairChange(idx, userId)}
                                                                    placeholder="Select account..."
                                                                    className="w-full"
                                                                    buttonClassName="bg-[color:var(--surface)]"
                                                                />
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </Card>
                            </div>
                        )}

                        {/* ── SECTION B: ORGANIZED COMMITTEE WORKSPACE ── */}
                        {activeReviewSection === 'committees' && (
                            <div className="space-y-4">
                                {/* Clean Filter & View Toolbar */}
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="relative flex-1 min-w-[220px] max-w-md">
                                        <Search className="w-4 h-4 text-[color:var(--muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            type="text"
                                            value={committeeSearch}
                                            onChange={(e) => setCommitteeSearch(e.target.value)}
                                            placeholder="Search committee or member..."
                                            aria-label="Search committees or personnel"
                                            className="w-full pl-9 pr-8 py-2 text-xs bg-[color:var(--surface)] border border-[color:var(--border)] text-[color:var(--text)] rounded-full focus:border-[color:var(--accent)] focus:outline-none"
                                        />
                                        {committeeSearch && (
                                            <button
                                                type="button"
                                                onClick={() => setCommitteeSearch('')}
                                                aria-label="Clear search"
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-2 flex-wrap">
                                        <FilterPopover
                                            align="right"
                                            label="Filter & Sort"
                                            onReset={() => {
                                                setCommitteeStatusFilter([]);
                                                setCommitteeSortMode('all');
                                            }}
                                            groups={[
                                                {
                                                    key: 'status',
                                                    label: 'Review Status',
                                                    values: committeeStatusFilter,
                                                    onMultiChange: setCommitteeStatusFilter,
                                                    options: [
                                                        { value: 'all', label: 'All', count: sortedCommitteeMeta.allCount },
                                                        { value: 'needs_review', label: 'Needs Review', count: sortedCommitteeMeta.needsReviewCount },
                                                        { value: 'ready', label: 'Ready', count: sortedCommitteeMeta.readyCount },
                                                    ],
                                                },
                                                {
                                                    key: 'sort',
                                                    label: 'Sort Order',
                                                    value: committeeSortMode,
                                                    multiple: false,
                                                    onChange: (val) =>
                                                        setCommitteeSortMode(
                                                            val as 'all' | 'review_first' | 'name_asc' | 'size_desc' | 'document'
                                                        ),
                                                    options: [
                                                        { value: 'all', label: 'Smart Natural Order' },
                                                        { value: 'review_first', label: 'Needs Review First' },
                                                        { value: 'name_asc', label: 'Name (A to Z)' },
                                                        { value: 'size_desc', label: 'Most Personnel' },
                                                        { value: 'document', label: 'Original S.O. Order' },
                                                    ],
                                                },
                                            ]}
                                        />

                                        {/* View Switcher */}
                                        <div className="inline-flex items-center rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] p-0.5" role="group" aria-label="Committee View Mode">
                                            <button
                                                type="button"
                                                aria-pressed={committeeViewMode === 'focused'}
                                                onClick={() => setCommitteeViewMode('focused')}
                                                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                                    committeeViewMode === 'focused'
                                                        ? 'bg-[#0F171E] dark:bg-[#F3F4F6] text-white dark:text-[#0F171E]'
                                                        : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                                }`}
                                            >
                                                <Columns2 className="w-3.5 h-3.5" />
                                                <span>Focused</span>
                                            </button>
                                            <button
                                                type="button"
                                                aria-pressed={committeeViewMode === 'list'}
                                                onClick={() => setCommitteeViewMode('list')}
                                                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                                    committeeViewMode === 'list'
                                                        ? 'bg-[#0F171E] dark:bg-[#F3F4F6] text-white dark:text-[#0F171E]'
                                                        : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                                }`}
                                            >
                                                <LayoutList className="w-3.5 h-3.5" />
                                                <span>All List</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {removedCommitteeHistory.length > 0 && (() => {
                                    const latestRemoved = removedCommitteeHistory[removedCommitteeHistory.length - 1];
                                    return (
                                        <div
                                            role="status"
                                            className="flex items-center justify-between gap-3 px-4 py-3 rounded-[14px] border border-[color:var(--status-neutral-border)] bg-[color:var(--status-neutral-bg)] text-xs"
                                        >
                                            <span className="text-[color:var(--text)] truncate">
                                                Removed{' '}
                                                <strong>{latestRemoved.committee.name || 'Untitled Committee'}</strong>
                                                {removedCommitteeHistory.length > 1 ? ` (${removedCommitteeHistory.length} removed)` : ''}.
                                            </span>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={handleUndoRemoveCommittee}
                                                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[color:var(--surface)] border border-[color:var(--border)] text-xs font-semibold text-[color:var(--accent-text)] hover:border-[color:var(--accent)] cursor-pointer transition-colors"
                                                >
                                                    <Undo2 className="w-3.5 h-3.5" />
                                                    <span>Undo</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setRemovedCommitteeHistory([])}
                                                    title="Dismiss"
                                                    aria-label="Dismiss undo notice"
                                                    className="p-1 rounded-full text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                                >
                                                    <X className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })()}

                                {sortedCommitteeMeta.entries.length === 0 ? (
                                    <Card padding="lg" className="text-center border-[color:var(--border)] space-y-2">
                                        <p className="text-sm font-semibold text-[color:var(--text)]">
                                            No committees match the current filter.
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setCommitteeStatusFilter([]);
                                                setCommitteeSearch('');
                                            }}
                                            className="text-xs font-semibold text-[color:var(--accent-text)] hover:underline cursor-pointer"
                                        >
                                            Reset filters
                                        </button>
                                    </Card>
                                ) : committeeViewMode === 'focused' && activeCommitteeEntry ? (
                                    /* ── Master-Detail Focused View ── */
                                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                                        {/* Left Committee Directory */}
                                        <div className="lg:col-span-4 rounded-[18px] border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--glass-shadow)] lg:sticky lg:top-[4.75rem] overflow-hidden flex flex-col lg:max-h-[calc(100vh-6rem)]">
                                            <div className="px-4 py-3 border-b border-[color:var(--border)] flex items-center justify-between">
                                                <span className="font-mono text-[0.65625rem] font-semibold uppercase tracking-[0.09em] text-[color:var(--muted)]">
                                                    COMMITTEES ({sortedCommitteeMeta.entries.length})
                                                </span>
                                                <span className="font-mono text-[0.6875rem] text-[color:var(--muted)]">
                                                    {activeCommitteePos + 1} / {sortedCommitteeMeta.entries.length}
                                                </span>
                                            </div>

                                            <div className="p-2 space-y-1 overflow-y-auto flex-1">
                                                {sortedCommitteeMeta.entries.map((entry, idx) => {
                                                    const isSelected = entry.originalIndex === activeCommitteeEntry.originalIndex;
                                                    return (
                                                        <button
                                                            key={entry.originalIndex}
                                                            type="button"
                                                            aria-current={isSelected ? 'true' : undefined}
                                                            onClick={() => setSelectedCommitteeIndex(entry.originalIndex)}
                                                            className={`w-full text-left px-3 py-2.5 rounded-[12px] border transition-all cursor-pointer flex items-start gap-2.5 ${
                                                                isSelected
                                                                    ? 'border-[color:var(--accent)]/40 bg-[color:var(--accent-soft)]/55'
                                                                    : 'border-transparent hover:bg-[color:var(--card-surface)]'
                                                            }`}
                                                        >
                                                            <span
                                                                className={`w-6 h-6 rounded-full font-mono text-[0.6875rem] font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                                                                    isSelected
                                                                        ? 'bg-[#C94A0C] text-white'
                                                                        : 'bg-[color:var(--card-surface)] text-[color:var(--muted)] border border-[color:var(--border)]'
                                                                }`}
                                                            >
                                                                {idx + 1}
                                                            </span>

                                                            <div className="min-w-0 flex-1 space-y-0.5">
                                                                <p className="text-[0.8125rem] font-semibold text-[color:var(--text)] line-clamp-1">
                                                                    {entry.committee.name || 'Untitled Committee'}
                                                                </p>
                                                                <div className="flex items-center justify-between gap-2 text-[0.6875rem]">
                                                                    <span className="text-[color:var(--muted)] truncate">
                                                                        {entry.totalPeople} people · {entry.selectedDelivsCount} deliv
                                                                    </span>
                                                                    {entry.isReady ? (
                                                                        <span className="text-[#126B46] dark:text-emerald-400 font-semibold shrink-0">
                                                                            Ready
                                                                        </span>
                                                                    ) : (
                                                                        <span className="text-[color:var(--accent-text)] font-semibold shrink-0">
                                                                            {entry.unmatchedCount > 0 ? `${entry.unmatchedCount} unlinked` : 'No chair'}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        {/* Right Active Committee Panel */}
                                        <div className="lg:col-span-8 space-y-3">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-mono text-[0.6875rem] text-[color:var(--muted)]">
                                                    Committee {activeCommitteePos + 1} of {sortedCommitteeMeta.entries.length}
                                                </span>
                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        disabled={activeCommitteePos <= 0}
                                                        onClick={() => {
                                                            const prev = sortedCommitteeMeta.entries[activeCommitteePos - 1];
                                                            if (prev) setSelectedCommitteeIndex(prev.originalIndex);
                                                        }}
                                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] text-xs font-semibold text-[color:var(--text)] hover:border-[color:var(--border-strong)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                                                    >
                                                        <ChevronLeft className="w-3.5 h-3.5" />
                                                        <span>Prev</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={activeCommitteePos >= sortedCommitteeMeta.entries.length - 1}
                                                        onClick={() => {
                                                            const next = sortedCommitteeMeta.entries[activeCommitteePos + 1];
                                                            if (next) setSelectedCommitteeIndex(next.originalIndex);
                                                        }}
                                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[color:var(--border)] bg-[color:var(--surface)] text-xs font-semibold text-[color:var(--text)] hover:border-[color:var(--border-strong)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                                                    >
                                                        <span>Next</span>
                                                        <ChevronRight className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>

                                            {renderCommitteeCard(
                                                activeCommitteeEntry.committee,
                                                activeCommitteeEntry.originalIndex,
                                                true,
                                                activeCommitteePos + 1
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    /* ── Stacked All-List View ── */
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-end gap-2.5 text-xs">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const allExpanded: Record<number, boolean> = {};
                                                    parsedData.committees.forEach((_, i) => (allExpanded[i] = true));
                                                    setExpandedCommittees(allExpanded);
                                                }}
                                                className="font-semibold text-[color:var(--accent-text)] hover:underline cursor-pointer"
                                            >
                                                Expand all
                                            </button>
                                            <span className="text-[color:var(--border-strong)]">·</span>
                                            <button
                                                type="button"
                                                onClick={() => setExpandedCommittees({})}
                                                className="font-semibold text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer"
                                            >
                                                Collapse all
                                            </button>
                                        </div>

                                        {sortedCommitteeMeta.entries.map((entry, idx) =>
                                            renderCommitteeCard(entry.committee, entry.originalIndex, false, idx + 1)
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* ── Duplicate Account Assignment Warning (Fallback Safeguard) ── */}
                        {duplicateConflicts.length > 0 && (
                            <Card padding="sm" className="border-[color:var(--status-neutral-border)] bg-[color:var(--status-neutral-bg)] space-y-2">
                                <div className="flex items-start gap-2.5">
                                    <AlertTriangle className="w-4 h-4 text-[color:var(--status-neutral-text)] shrink-0 mt-0.5" />
                                    <div className="space-y-1.5 text-xs">
                                        <p className="font-bold text-[color:var(--status-neutral-text)]">
                                            Same account assigned to multiple S.O. names
                                        </p>
                                        <ul className="list-disc pl-4 space-y-0.5 text-[color:var(--text)]">
                                            {duplicateConflicts.map((c) => (
                                                <li key={c.userId}>
                                                    <strong>{c.userName}</strong>: {c.personNames.join(', ')}
                                                </li>
                                            ))}
                                        </ul>
                                        <div className="pt-1">
                                            <Checkbox
                                                label="Allow assigning the same account to multiple S.O. names"
                                                checked={allowDuplicateAssignments}
                                                onChange={(e) => {
                                                    setAllowDuplicateAssignments(e.target.checked);
                                                    if (e.target.checked) setErrorMsg(null);
                                                }}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </Card>
                        )}

                        {/* ── 3. Clean Confirmation Bar ── */}
                        <div ref={confirmSectionRef}>
                            <Card padding="none" className="border-[color:var(--border)] bg-[color:var(--surface)]">
                                <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div className="space-y-1 min-w-0">
                                        <div className="flex items-center gap-2 text-sm font-bold text-[color:var(--text)]">
                                            <ShieldCheck className="w-4 h-4 text-[#126B46] shrink-0" />
                                            <span>Ready to create event</span>
                                        </div>
                                        <p className="text-xs text-[color:var(--muted)]">
                                            {parsedData.committees.length} committees · {totalSelectedDeliverables} deliverables · {totalSelectedTasks} tasks
                                        </p>
                                        {!parsedData.overall_chair.user_id && (
                                            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[color:var(--accent-text)]">
                                                <span className="font-medium">
                                                    Event Chairperson account is required.
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setParsedData((prev) =>
                                                            prev
                                                                ? {
                                                                      ...prev,
                                                                      overall_chair: {
                                                                          ...prev.overall_chair,
                                                                          user_id: currentUser.id,
                                                                          matched_name: currentUser.name,
                                                                          matched_email: currentUser.email,
                                                                          matched: true,
                                                                          confidence: 'exact',
                                                                      },
                                                                  }
                                                                : prev
                                                        );
                                                        setErrorMsg(null);
                                                    }}
                                                    className="px-2.5 py-1 rounded-full bg-[color:var(--accent-soft)] border border-[color:var(--accent)]/30 font-semibold cursor-pointer hover:bg-[color:var(--accent)] hover:text-white transition-colors"
                                                >
                                                    Assign {currentUser.name}
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-2.5 shrink-0">
                                        <Button
                                            variant="secondary"
                                            size="md"
                                            onClick={() => {
                                                setParsedData(null);
                                                setRemovedCommitteeHistory([]);
                                            }}
                                            disabled={isSubmitting}
                                        >
                                            Cancel
                                        </Button>

                                        <Button
                                            variant="primary"
                                            size="md"
                                            onClick={handleConfirmImport}
                                            isLoading={isSubmitting}
                                            disabled={isSubmitting || !parsedData.overall_chair.user_id || parsedData.committees.length === 0}
                                            leftIcon={!isSubmitting ? <CheckCircle2 className="w-4 h-4" /> : undefined}
                                        >
                                            {isSubmitting ? 'Creating Event...' : 'Confirm & Create Event'}
                                        </Button>
                                    </div>
                                </div>
                            </Card>
                        </div>
                    </div>
                )}
            </motion.div>
        </AppLayout>
    );
}


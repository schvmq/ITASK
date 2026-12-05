import React, { useState, useRef, useEffect } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { PageProps } from '@/types';
import axios from 'axios';
import { AppLayout } from '@/Layouts/AppLayout';
import { Button } from '@/Components/Button';
import { Badge } from '@/Components/Badge';
import { Card } from '@/Components/Card';
import { SearchableUserSelect } from '@/Components/SearchableUserSelect';
import {
    FileText,
    UploadCloud,
    CheckCircle2,
    AlertTriangle,
    Users,
    Briefcase,
    Calendar,
    ArrowLeft,
    Sparkles,
    Check,
    ChevronDown,
    ChevronRight,
    ShieldCheck,
    RefreshCw,
    FolderPlus,
    UserCheck,
    UserX,
    FileCheck,
    HelpCircle,
    Plus,
    Trash2,
    Pencil,
    Eye,
    Search,
    ScanLine,
    MapPin,
    ArrowUpDown,
    ChevronLeft,
    Columns2,
    LayoutList
} from 'lucide-react';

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
}

export interface DeliverableItem {
    title: string;
    description: string;
    due_date?: string | null;
    selected: boolean;
    source_trace?: SourceTrace | null;
}

export interface CommitteeStructure {
    name: string;
    description?: string;
    source_trace?: SourceTrace | null;
    chairperson: MatchedPersonnel;
    co_chairs: MatchedPersonnel[];
    members: MatchedPersonnel[];
    suggested_deliverables?: DeliverableItem[];
}

export interface ParsedSOData {
    so_number: string;
    event_title: string;
    submission_deadline: string;
    overall_chair: MatchedPersonnel;
    event_co_chairs: MatchedPersonnel[];
    committees: CommitteeStructure[];
    suggested_deliverables: DeliverableItem[];
    all_candidates?: CandidateUser[];
    field_traces?: {
        so_number?: SourceTrace | null;
        event_title?: SourceTrace | null;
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
    const traceLineRefs = useRef<Record<string, HTMLDivElement | null>>({});
    const [isParsing, setIsParsing] = useState(false);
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
    const [committeeSortMode, setCommitteeSortMode] = useState<'natural' | 'review_first' | 'name_asc' | 'size_desc' | 'document'>('natural');
    const [committeeStatusFilter, setCommitteeStatusFilter] = useState<'all' | 'needs_review' | 'ready'>('all');
    const [committeeSearch, setCommitteeSearch] = useState('');
    const [committeeViewMode, setCommitteeViewMode] = useState<'focused' | 'list'>('focused');
    const [selectedCommitteeIndex, setSelectedCommitteeIndex] = useState<number>(0);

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
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[color:var(--border)] bg-[color:var(--card)] hover:border-emerald-500/60 hover:text-emerald-600 dark:hover:text-emerald-400 text-[10px] font-mono text-[color:var(--muted)] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[color:var(--primary)]"
            >
                <MapPin className="w-2.5 h-2.5 shrink-0" />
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
        setCommitteeSearch('');
        setCommitteeStatusFilter('all');
    };

    // Handle Upload & Parse
    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsParsing(true);
        setErrorMsg(null);

        const formData = new FormData();
        formData.append('file', file);

        try {
            const res = await axios.post('/projects/smart-import/parse', formData, {
                headers: { Accept: 'application/json' },
            });

            const result = res.data;
            if (result.success && result.data) {
                applyParsedResult(result.data, result.temp_file_path || null, result.original_name || file.name);
            } else {
                setErrorMsg(result.message || result.error || 'Unable to parse document. Please try again.');
            }
        } catch (err: any) {
            const msg = err?.response?.data?.message || err?.response?.data?.error || err?.message;
            setErrorMsg(msg || 'Error uploading Special Order document.');
        } finally {
            setIsParsing(false);
            e.target.value = '';
        }
    };

    // Load Sample S.O. No. 755
    const handleLoadSample = async () => {
        setIsParsing(true);
        setErrorMsg(null);

        try {
            const res = await axios.post(
                '/projects/smart-import/parse',
                { sample: true },
                { headers: { Accept: 'application/json' } }
            );

            const result = res.data;
            if (result.success && result.data) {
                applyParsedResult(result.data, null, 'Special_Order_No_755_s2025.pdf');
            } else {
                setErrorMsg(result.message || result.error || 'Failed to load sample document.');
            }
        } catch (err: any) {
            const msg = err?.response?.data?.message || err?.response?.data?.error || err?.message;
            setErrorMsg(msg || 'Error loading sample document.');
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

    // Confirm & Submit
    const handleConfirmImport = () => {
        if (!parsedData) return;

        // Validation safeguard: Event Chairperson must have an assigned account
        if (!parsedData.overall_chair.user_id) {
            setErrorMsg('Please select a registered account for the Event Chairperson before continuing.');
            return;
        }

        if (duplicateConflicts.length > 0 && !allowDuplicateAssignments) {
            const first = duplicateConflicts[0];
            setErrorMsg(
                `${first.userName} is assigned to multiple different S.O. names (${first.personNames.join(', ')}). Please resolve the duplicate or check "Allow assigning the same account to multiple S.O. names" below.`
            );
            return;
        }

        setIsSubmitting(true);
        setErrorMsg(null);

        const payload = {
            so_number: parsedData.so_number,
            event_title: parsedData.event_title,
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
            })),
        };

        router.post('/projects/smart-import/confirm', payload, {
            onError: (errors) => {
                setIsSubmitting(false);
                setErrorMsg(Object.values(errors).flat().join(', ') || 'Failed to create event structure.');
            },
        });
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
            if (committeeStatusFilter === 'needs_review' && entry.isReady) return false;
            if (committeeStatusFilter === 'ready' && !entry.isReady) return false;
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
            // Default: 'natural' (Numbered Criteria / Areas first cleanly sorted numerically, then other groups A-Z)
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

        return (
            <Card key={cIndex} className="overflow-hidden border-[color:var(--border)] transition-all">
                {/* Committee Header */}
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
                    className={`w-full text-left p-4 bg-[color:var(--soft-surface)]/60 ${alwaysExpanded ? '' : 'hover:bg-[color:var(--soft-surface)] cursor-pointer'} transition-colors flex items-center justify-between gap-3 border-b border-[color:var(--border)] focus-visible:outline-3 focus-visible:outline-[color:var(--primary)] focus-visible:outline-offset-[-2px]`}
                >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-7 h-7 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-xs shrink-0">
                            {displayOrderNumber ?? cIndex + 1}
                        </div>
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
                                        className="w-full max-w-md px-2.5 py-1 rounded-md border border-[color:var(--primary)] bg-[color:var(--card)] text-[color:var(--text)] text-sm font-bold focus:outline-none"
                                    />
                                    <button
                                        type="button"
                                        onClick={e => {
                                            e.stopPropagation();
                                            setEditingCommitteeIndex(null);
                                        }}
                                        title="Save committee name"
                                        className="p-1 rounded bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 cursor-pointer shrink-0"
                                    >
                                        <Check className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            ) : (
                                <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                                    <h3 className="text-sm font-bold text-[color:var(--text)] truncate">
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
                                        className="p-1 rounded text-[color:var(--muted)] hover:text-[color:var(--primary)] hover:bg-[color:var(--card)] transition-colors cursor-pointer shrink-0"
                                    >
                                        <Pencil className="w-3 h-3" />
                                    </button>
                                </div>
                            )}
                            <p className="text-xs text-[color:var(--muted)] truncate mt-0.5">
                                Chair: {committee.chairperson.name || 'Unassigned'} &bull; {committee.co_chairs.length} Co-Chairs &bull; {committee.members.length} Members
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                        <Badge variant="secondary" className="text-xs">
                            {selectedDelivsCount} Deliverables
                        </Badge>
                        {!alwaysExpanded && (
                            isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-[color:var(--muted)]" />
                            ) : (
                                <ChevronRight className="w-4 h-4 text-[color:var(--muted)]" />
                            )
                        )}
                    </div>
                </div>

                {/* Committee Body */}
                {isExpanded && (
                    <div id={`committee-body-${cIndex}`} className="p-5 space-y-5 bg-[color:var(--card)]">
                        {/* Description */}
                        <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-[color:var(--muted)] uppercase tracking-wider">
                                Committee Description (Optional)
                            </label>
                            <input
                                type="text"
                                value={committee.description || ''}
                                onChange={e => handleUpdateCommitteeField(cIndex, { description: e.target.value })}
                                placeholder="Add or edit committee description..."
                                className="w-full px-2.5 py-1.5 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)]/50 text-[color:var(--text)] text-xs focus:outline-none focus:border-[color:var(--primary)]"
                            />
                        </div>

                        {/* Roles Layout: Chair & Co-Chairs */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Chairperson */}
                            <div className="p-3.5 rounded-xl border border-[color:var(--border)] bg-[color:var(--soft-surface)] space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                                            Committee Chairperson
                                        </span>
                                        {renderTracePill(committee.chairperson.source_trace, 'Chairperson')}
                                    </div>
                                    {committee.chairperson.matched ? (
                                        <span className="text-[11px] text-emerald-500 font-medium">✓ Matched</span>
                                    ) : (
                                        <span className="text-[11px] text-amber-500 font-medium">⚠ Review Needed</span>
                                    )}
                                </div>
                                <div className="text-sm font-semibold text-[color:var(--text)]">
                                    {committee.chairperson.name || 'No Chairperson Listed'}
                                </div>
                                <SearchableUserSelect
                                    users={candidateList}
                                    value={committee.chairperson.user_id}
                                    onChange={userId => handleCommitteeChairChange(cIndex, userId)}
                                    placeholder="-- Assign Chairperson Account --"
                                    showEmail
                                />
                            </div>

                            {/* Co-Chairs */}
                            <div className="p-3.5 rounded-xl border border-[color:var(--border)] bg-[color:var(--soft-surface)] space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold text-[color:var(--text)] uppercase tracking-wider">
                                        Committee Co-Chairs ({committee.co_chairs.length})
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => handleAddCommitteeCoChair(cIndex)}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[color:var(--border)] bg-[color:var(--card)] hover:border-[color:var(--primary)] text-[color:var(--primary)] text-[11px] font-semibold cursor-pointer transition-colors"
                                    >
                                        <Plus className="w-3 h-3" />
                                        <span>Add Co-Chair</span>
                                    </button>
                                </div>

                                <div className="space-y-2">
                                    {committee.co_chairs.length === 0 ? (
                                        <p className="text-[11px] text-[color:var(--muted)] italic">
                                            No committee co-chairs assigned.
                                        </p>
                                    ) : (
                                        committee.co_chairs.map((coChair, coIdx) => (
                                            <div key={coIdx} className="flex items-center justify-between gap-2 text-xs">
                                                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                                    <span className="font-medium text-[color:var(--text)] truncate">
                                                        {coChair.name}
                                                    </span>
                                                    {renderTracePill(coChair.source_trace, coChair.name)}
                                                </div>
                                                <SearchableUserSelect
                                                    users={candidateList}
                                                    value={coChair.user_id}
                                                    onChange={userId => handleCommitteeCoChairChange(cIndex, coIdx, userId)}
                                                    placeholder="-- Select User --"
                                                    className="w-44 shrink-0"
                                                    buttonClassName="py-1 text-[11px]"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveCommitteeCoChair(cIndex, coIdx)}
                                                    title="Remove committee co-chair"
                                                    aria-label={`Remove ${coChair.name}`}
                                                    className="p-1 rounded text-[color:var(--muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Committee Members */}
                        <div className="p-3.5 rounded-xl border border-[color:var(--border)] bg-[color:var(--soft-surface)] space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-[color:var(--muted)] uppercase tracking-wider">
                                    Committee Members ({committee.members.length})
                                </span>
                                <div className="flex items-center gap-2">
                                    <span className="text-[11px] text-[color:var(--muted)] hidden sm:inline">
                                        Assign registered accounts
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => handleAddCommitteeMember(cIndex)}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[color:var(--border)] bg-[color:var(--card)] hover:border-[color:var(--primary)] text-[color:var(--primary)] text-[11px] font-semibold cursor-pointer transition-colors"
                                    >
                                        <Plus className="w-3 h-3" />
                                        <span>Add Member</span>
                                    </button>
                                </div>
                            </div>

                            {committee.members.length === 0 ? (
                                <p className="text-[11px] text-[color:var(--muted)] italic pt-1">
                                    No committee members assigned. Click &ldquo;Add Member&rdquo; to add one.
                                </p>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 pt-1">
                                    {committee.members.map((member, mIdx) => (
                                        <div key={mIdx} className="p-2.5 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] space-y-1.5 text-xs">
                                            <div className="flex items-center justify-between gap-1">
                                                <div className="flex items-center gap-1 min-w-0 flex-1">
                                                    <span className="font-semibold text-[color:var(--text)] truncate" title={member.name}>
                                                        {member.name}
                                                    </span>
                                                    {renderTracePill(member.source_trace, member.name)}
                                                </div>
                                                <div className="flex items-center gap-1 shrink-0">
                                                    {member.matched ? (
                                                        <span className="text-emerald-500 text-[10px]">✓</span>
                                                    ) : (
                                                        <span className="text-amber-500 text-[10px]">?</span>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveCommitteeMember(cIndex, mIdx)}
                                                        title="Remove member"
                                                        aria-label={`Remove ${member.name}`}
                                                        className="p-0.5 rounded text-[color:var(--muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                                    >
                                                        <Trash2 className="w-3 h-3" />
                                                    </button>
                                                </div>
                                            </div>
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
                                                placeholder="-- Assign Member --"
                                                buttonClassName="py-1 text-[11px] bg-[color:var(--soft-surface)]"
                                            />
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Proposed Deliverables for this Committee */}
                        <div className="p-3.5 rounded-xl border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)]/50 space-y-2.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                                    <FileCheck className="w-3.5 h-3.5" />
                                    Suggested Deliverables
                                </span>
                                <div className="flex items-center gap-2">
                                    <span className="text-[11px] text-[color:var(--muted)] hidden sm:inline">
                                        Checked items become committee activities
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => handleAddDeliverable(cIndex)}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[color:var(--border)] bg-[color:var(--card)] hover:border-emerald-500 text-emerald-600 dark:text-emerald-400 text-[11px] font-semibold cursor-pointer transition-colors"
                                    >
                                        <Plus className="w-3 h-3" />
                                        <span>Add Deliverable</span>
                                    </button>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                                {delivs.map((deliv, dIdx) => (
                                    <div
                                        key={dIdx}
                                        className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 transition-all ${
                                            deliv.selected
                                                ? 'border-emerald-500/40 bg-emerald-500/5 text-[color:var(--text)]'
                                                : 'border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--muted)] opacity-75'
                                        }`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={deliv.selected}
                                            onChange={() => handleToggleDeliverable(cIndex, dIdx)}
                                            className="mt-1.5 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                                        />
                                        <div className="flex-1 min-w-0 space-y-1.5">
                                            <div className="flex items-center gap-1.5">
                                                <input
                                                    type="text"
                                                    value={deliv.title}
                                                    onChange={e => handleUpdateDeliverable(cIndex, dIdx, { title: e.target.value })}
                                                    placeholder="Deliverable title..."
                                                    className="w-full px-2 py-1 rounded border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] text-xs font-semibold focus:outline-none focus:border-emerald-500"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveDeliverable(cIndex, dIdx)}
                                                    title="Remove deliverable"
                                                    aria-label={`Remove deliverable ${deliv.title || dIdx + 1}`}
                                                    className="p-1 rounded text-[color:var(--muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                            <input
                                                type="text"
                                                value={deliv.description}
                                                onChange={e => handleUpdateDeliverable(cIndex, dIdx, { description: e.target.value })}
                                                placeholder="Description (optional)..."
                                                className="w-full px-2 py-1 rounded border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--muted)] text-[11px] focus:outline-none focus:border-emerald-500"
                                            />
                                            <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
                                                <div className="flex items-center gap-2">
                                                    <label className="text-[10px] font-medium text-[color:var(--muted)] shrink-0">
                                                        Deadline (optional):
                                                    </label>
                                                    <input
                                                        type="date"
                                                        value={deliv.due_date || ''}
                                                        onChange={e => handleUpdateDeliverable(cIndex, dIdx, { due_date: e.target.value })}
                                                        className="px-2 py-0.5 rounded border border-[color:var(--border)] bg-[color:var(--card)] text-[color:var(--text)] text-[11px] focus:outline-none focus:border-emerald-500"
                                                    />
                                                </div>
                                                {renderTracePill(deliv.source_trace, deliv.title)}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </Card>
        );
    };

    return (
        <AppLayout
            title="Smart S.O. Import (Optional Helper)"
            subtitle="Optionally convert an existing institutional Special Order document into structured committees and deliverables—or create events directly in the Events workspace."
            breadcrumbs={[
                { label: 'Events', href: '/projects' },
                { label: 'Smart S.O. Import' },
            ]}
        >
            <Head title="Smart S.O. Import" />

            <div className="max-w-6xl mx-auto space-y-6 pb-12">
                {parsedData && (
                    <div className="flex items-center justify-end gap-2 pb-2">
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                                setParsedData(null);
                                setTempFilePath(null);
                            }}
                            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                        >
                            Re-upload / Reset
                        </Button>
                    </div>
                )}

                {(errorMsg || duplicateConflict) && (
                    <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-sm flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                        <div className="space-y-1.5">
                            <p className="font-semibold">{duplicateConflict ? 'Duplicate Event Blocked' : 'Notice'}</p>
                            <p>{duplicateConflict?.message || errorMsg}</p>
                            {duplicateConflict?.url && (
                                <Link
                                    href={duplicateConflict.url}
                                    className="inline-flex items-center gap-1 text-xs font-semibold underline text-rose-700 dark:text-rose-300"
                                >
                                    Open existing event: {duplicateConflict.title || 'View event'} →
                                </Link>
                            )}
                        </div>
                    </div>
                )}

                {/* ═══════════════════════════════════════════════════
                    PHASE 1: UPLOAD & EXTRACTION DROPZONE
                ═══════════════════════════════════════════════════ */}
                {!parsedData && (
                    <div className="space-y-6">
                        <Card className="p-8 border-dashed border-2 border-[color:var(--border)] hover:border-emerald-500/50 transition-all text-center">
                            <div className="max-w-md mx-auto space-y-4">
                                <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto shadow-inner">
                                    <UploadCloud className="w-8 h-8" />
                                </div>
                                <div>
                                    <h3 className="text-lg font-bold text-[color:var(--text)]">
                                        Upload University Special Order (PDF, Scanned Image, DOCX, TXT)
                                    </h3>
                                    <p className="text-xs text-[color:var(--muted)] mt-1">
                                        Drop any Special Order document, including scanned PDFs or images (PDF, PNG, JPG, DOCX, TXT up to 20MB). Every extracted item traces back to its exact page and line.
                                    </p>
                                </div>

                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".pdf,.png,.jpg,.jpeg,.docx,.txt"
                                    onChange={handleFileUpload}
                                    className="hidden"
                                />

                                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                                    <Button
                                        variant="primary"
                                        size="md"
                                        className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20 w-full sm:w-auto"
                                        disabled={isParsing}
                                        onClick={() => fileInputRef.current?.click()}
                                        leftIcon={isParsing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                                    >
                                        {isParsing ? 'Parsing Document...' : 'Select S.O. Document'}
                                    </Button>

                                    <span className="text-xs text-[color:var(--muted)] font-medium">or</span>

                                    <Button
                                        variant="secondary"
                                        size="md"
                                        disabled={isParsing}
                                        onClick={handleLoadSample}
                                        className="w-full sm:w-auto border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                                        leftIcon={<Sparkles className="w-4 h-4 text-emerald-500" />}
                                    >
                                        Load Sample S.O. No. 755
                                    </Button>
                                </div>
                            </div>
                        </Card>

                        {/* Informational Guidelines Card */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <Card className="p-4 space-y-2 border-[color:var(--border)]">
                                <div className="flex items-center gap-2 text-sm font-semibold text-[color:var(--text)]">
                                    <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                                    <span>Human Verification</span>
                                </div>
                                <p className="text-xs text-[color:var(--muted)] leading-relaxed">
                                    Extraction is never committed blind. The Event Chairperson reviews every extracted personnel mapping and committee deliverable before saving.
                                </p>
                            </Card>

                            <Card className="p-4 space-y-2 border-[color:var(--border)]">
                                <div className="flex items-center gap-2 text-sm font-semibold text-[color:var(--text)]">
                                    <Users className="w-4 h-4 text-blue-500 shrink-0" />
                                    <span>Dual Roles Preserved</span>
                                </div>
                                <p className="text-xs text-[color:var(--muted)] leading-relaxed">
                                    Personnel serving simultaneously as Event Co-Chairs and Committee Chairpersons have both designations preserved accurately.
                                </p>
                            </Card>

                            <Card className="p-4 space-y-2 border-[color:var(--border)]">
                                <div className="flex items-center gap-2 text-sm font-semibold text-[color:var(--text)]">
                                    <FileCheck className="w-4 h-4 text-purple-500 shrink-0" />
                                    <span>Official Documentation</span>
                                </div>
                                <p className="text-xs text-[color:var(--muted)] leading-relaxed">
                                    The uploaded Special Order document is securely stored as the event's permanent Project Approval Document.
                                </p>
                            </Card>
                        </div>
                    </div>
                )}

                {/* ═══════════════════════════════════════════════════
                    PHASE 2: REVIEW & CONFIRMATION SCREEN
                ═══════════════════════════════════════════════════ */}
                {parsedData && (
                    <div className="space-y-6">
                        {/* ── Top Metric Stats Bar (matching PDF Page 3) ── */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <Card className="p-4 bg-[color:var(--card)] border-[color:var(--border)] shadow-sm">
                                <div className="text-xs text-[color:var(--muted)] uppercase font-semibold tracking-wider">
                                    Document Reference
                                </div>
                                <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1 truncate" title={parsedData.so_number}>
                                    {parsedData.so_number}
                                </div>
                                <div className="text-[11px] text-[color:var(--muted)] mt-0.5">
                                    Status: Draft Verification
                                </div>
                            </Card>

                            <Card className="p-4 bg-[color:var(--card)] border-[color:var(--border)] shadow-sm">
                                <div className="text-xs text-[color:var(--muted)] uppercase font-semibold tracking-wider">
                                    Committees / Groups
                                </div>
                                <div className="text-2xl font-black text-[color:var(--text)] mt-1">
                                    {parsedData.committees.length}
                                </div>
                                <div className="text-[11px] text-[color:var(--muted)] mt-0.5">
                                    {parsedData.committees.length} extracted committee group{parsedData.committees.length === 1 ? '' : 's'}
                                </div>
                            </Card>

                            <Card className="p-4 bg-[color:var(--card)] border-[color:var(--border)] shadow-sm">
                                <div className="text-xs text-[color:var(--muted)] uppercase font-semibold tracking-wider">
                                    Event Co-Chairs
                                </div>
                                <div className="text-2xl font-black text-[color:var(--text)] mt-1">
                                    {parsedData.event_co_chairs.length}
                                </div>
                                <div className="text-[11px] text-[color:var(--muted)] mt-0.5">
                                    Executive leadership team
                                </div>
                            </Card>

                            <Card className="p-4 bg-[color:var(--card)] border-[color:var(--border)] shadow-sm">
                                <div className="text-xs text-[color:var(--muted)] uppercase font-semibold tracking-wider">
                                    Personnel Matching
                                </div>
                                <div className="text-2xl font-black mt-1 flex items-center gap-1.5">
                                    <span className="text-emerald-500">{stats.matched}</span>
                                    <span className="text-[color:var(--muted)] text-sm font-normal">/ {stats.total}</span>
                                </div>
                                <div className="text-[11px] text-[color:var(--muted)] mt-0.5">
                                    {stats.unmatched > 0 ? (
                                        <span className="text-amber-500 font-medium">{stats.unmatched} require account selection</span>
                                    ) : (
                                        <span className="text-emerald-500 font-medium">All accounts mapped</span>
                                    )}
                                </div>
                            </Card>
                        </div>

                        {/* ── Extraction Provenance & Document Trace Inspector ── */}
                        {parsedData.extraction_meta && (
                            <div ref={traceInspectorRef}>
                                <Card className="p-4 border-[color:var(--border)] bg-[color:var(--card)] space-y-3">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex items-start sm:items-center gap-3">
                                        <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                                            <ScanLine className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-sm font-bold text-[color:var(--text)]">
                                                    Document Extraction &amp; Source Trace
                                                </span>
                                                <Badge variant="secondary" className="text-[11px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                                    {parsedData.extraction_meta.method_label}
                                                </Badge>
                                                <Badge variant="secondary" className="text-[11px]">
                                                    {parsedData.extraction_meta.page_count} {parsedData.extraction_meta.page_count === 1 ? 'Page' : 'Pages'}
                                                </Badge>
                                            </div>
                                            <p className="text-xs text-[color:var(--muted)] mt-0.5">
                                                Click any <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">P#·L#</span> badge below to highlight its exact source line in the Special Order.
                                            </p>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        aria-expanded={showTraceInspector}
                                        aria-controls="so-trace-inspector"
                                        onClick={() => setShowTraceInspector(prev => !prev)}
                                        className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)] hover:border-emerald-500/60 text-xs font-semibold text-[color:var(--text)] transition-colors cursor-pointer shrink-0 focus-visible:outline-3 focus-visible:outline-[color:var(--primary)]"
                                    >
                                        <Eye className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                        <span>{showTraceInspector ? 'Hide Document Trace' : 'Inspect Document Trace'}</span>
                                        {showTraceInspector ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                    </button>
                                </div>

                                {parsedData.extraction_meta.warnings && parsedData.extraction_meta.warnings.length > 0 && (
                                    <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                                        {parsedData.extraction_meta.warnings.map((warn, wIdx) => (
                                            <div key={wIdx} className="flex items-start gap-2">
                                                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                                <span>{warn}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {showTraceInspector && (
                                    <div id="so-trace-inspector" className="pt-2 border-t border-[color:var(--border)] space-y-3">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Document Pages">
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
                                                            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                                                isSelected
                                                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                                                    : 'bg-[color:var(--soft-surface)] text-[color:var(--text)] border-[color:var(--border)] hover:border-emerald-500/50'
                                                            }`}
                                                        >
                                                            Page {p.page} ({p.line_count})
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
                                                    placeholder="Search extracted S.O. lines..."
                                                    aria-label="Search extracted document lines"
                                                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)] text-xs text-[color:var(--text)] focus:outline-none focus:border-emerald-500"
                                                />
                                            </div>
                                        </div>

                                        <div className="max-h-72 overflow-y-auto rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)]/60 p-2 font-mono text-xs space-y-0.5">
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
                                                            {q !== '' ? `No extracted lines match "${traceSearchQuery}".` : 'No readable lines recorded for this page.'}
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
                                                            className={`flex items-start gap-2.5 px-2.5 py-1 rounded transition-colors ${
                                                                isHighlighted
                                                                    ? 'bg-emerald-500/15 ring-1 ring-emerald-500/50 text-[color:var(--text)] font-semibold'
                                                                    : 'hover:bg-[color:var(--card)] text-[color:var(--text)]'
                                                            }`}
                                                        >
                                                            <span className="text-[10px] text-[color:var(--muted)] select-none shrink-0 w-16 pt-0.5">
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
                                )}
                                </Card>
                            </div>
                        )}

                        {/* ── Event Details & Executive Leadership Card ── */}
                        <Card className="p-6 space-y-6 border-[color:var(--border)]">
                            <div className="flex items-center justify-between pb-3 border-b border-[color:var(--border)]">
                                <div className="flex items-center gap-2">
                                    <Briefcase className="w-5 h-5 text-emerald-500" />
                                    <h2 className="text-lg font-bold text-[color:var(--text)]">
                                        Event & Executive Leadership
                                    </h2>
                                </div>
                                <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                    S.O. Extracted
                                </Badge>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <label className="text-xs font-semibold text-[color:var(--muted)] uppercase tracking-wider">
                                            Event Title
                                        </label>
                                        {renderTracePill(parsedData.field_traces?.event_title, 'Event Title')}
                                    </div>
                                    <input
                                        type="text"
                                        value={parsedData.event_title}
                                        onChange={e => setParsedData({ ...parsedData, event_title: e.target.value })}
                                        className="w-full px-3 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] text-[color:var(--text)] text-sm font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between gap-1">
                                            <label className="text-xs font-semibold text-[color:var(--muted)] uppercase tracking-wider">
                                                S.O. Number
                                            </label>
                                            {renderTracePill(parsedData.field_traces?.so_number, 'S.O. Number')}
                                        </div>
                                        <input
                                            type="text"
                                            value={parsedData.so_number}
                                            onChange={e => setParsedData({ ...parsedData, so_number: e.target.value })}
                                            className="w-full px-3 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] text-[color:var(--text)] text-sm font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between gap-1">
                                            <label className="text-xs font-semibold text-[color:var(--muted)] uppercase tracking-wider">
                                                Target Deadline
                                            </label>
                                            {renderTracePill(parsedData.field_traces?.submission_deadline, 'Target Deadline')}
                                        </div>
                                        <input
                                            type="date"
                                            value={parsedData.submission_deadline}
                                            onChange={e => setParsedData({ ...parsedData, submission_deadline: e.target.value })}
                                            className="w-full px-3 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--bg)] text-[color:var(--text)] text-sm font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Overall Chair & Event Co-Chairs */}
                            <div className="pt-2 space-y-4">
                                {/* Overall Chair */}
                                <div className="p-4 rounded-xl bg-[color:var(--bg)] border border-[color:var(--border)] space-y-2">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                                                    Event Chairperson
                                                </span>
                                                {renderTracePill(parsedData.overall_chair.source_trace, 'Event Chairperson')}
                                            </div>
                                            <div className="text-sm font-semibold text-[color:var(--text)] mt-0.5">
                                                {parsedData.overall_chair.name}
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            {parsedData.overall_chair.matched ? (
                                                <Badge variant="success" className="flex items-center gap-1">
                                                    <UserCheck className="w-3 h-3" />
                                                    <span>Matched: {parsedData.overall_chair.matched_name}</span>
                                                </Badge>
                                            ) : (
                                                <Badge variant="warning" className="flex items-center gap-1 bg-amber-500/10 text-amber-600 border border-amber-500/30">
                                                    <AlertTriangle className="w-3 h-3" />
                                                    <span>Requires Verification</span>
                                                </Badge>
                                            )}

                                            <SearchableUserSelect
                                                users={candidateList}
                                                value={parsedData.overall_chair.user_id}
                                                onChange={handleOverallChairChange}
                                                placeholder="-- Assign iTasks Account --"
                                                showEmail
                                                className="w-64"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Event Co-Chairs */}
                                <div className="space-y-2">
                                    <div className="text-xs font-semibold text-[color:var(--muted)] uppercase tracking-wider flex items-center justify-between gap-2">
                                        <span>Event Co-Chairs ({parsedData.event_co_chairs.length})</span>
                                        <button
                                            type="button"
                                            onClick={handleAddEventCoChair}
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[color:var(--border)] bg-[color:var(--card)] hover:border-[color:var(--primary)] text-[color:var(--primary)] text-[11px] font-semibold normal-case tracking-normal cursor-pointer transition-colors"
                                        >
                                            <Plus className="w-3 h-3" />
                                            <span>Add Co-Chair</span>
                                        </button>
                                    </div>

                                    {parsedData.event_co_chairs.length === 0 ? (
                                        <p className="text-xs text-[color:var(--muted)] italic py-1">
                                            No event co-chairs listed. Click &ldquo;Add Co-Chair&rdquo; to designate one.
                                        </p>
                                    ) : (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                            {parsedData.event_co_chairs.map((coChair, idx) => (
                                                <div key={idx} className="p-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface)] flex items-center justify-between gap-2 text-xs">
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center gap-1.5 min-w-0">
                                                            <div className="font-semibold text-[color:var(--text)] truncate">
                                                                {coChair.name}
                                                            </div>
                                                            {renderTracePill(coChair.source_trace, coChair.name)}
                                                        </div>
                                                        <div className="text-[11px] text-[color:var(--muted)] flex items-center gap-1 mt-0.5">
                                                            {coChair.matched ? (
                                                                <span className="text-emerald-500 font-medium">✓ {coChair.matched_name}</span>
                                                            ) : (
                                                                <span className="text-amber-500">Unlinked account</span>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <SearchableUserSelect
                                                        users={candidateList}
                                                        value={coChair.user_id}
                                                        onChange={userId => handleEventCoChairChange(idx, userId)}
                                                        placeholder="-- Assign User --"
                                                        className="w-44 shrink-0"
                                                        buttonClassName="py-1 text-[11px]"
                                                    />

                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveEventCoChair(idx)}
                                                        title="Remove event co-chair"
                                                        aria-label={`Remove ${coChair.name}`}
                                                        className="p-1 rounded text-[color:var(--muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </Card>

                        {/* ── Sorted Committee Structures Workspace ── */}
                        <div className="space-y-4">
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-lg font-bold text-[color:var(--text)] flex items-center gap-2">
                                        <Users className="w-5 h-5 text-indigo-500" />
                                        Sorted Committee Workspace ({parsedData.committees.length})
                                    </h2>
                                    <p className="text-xs text-[color:var(--muted)] mt-0.5">
                                        Committees are sorted into an organized directory so you can verify one group at a time without endless scrolling.
                                    </p>
                                </div>

                                {/* View Switcher */}
                                <div className="inline-flex items-center rounded-xl border border-[color:var(--border)] bg-[color:var(--soft-surface)] p-1 self-start lg:self-auto" role="group" aria-label="Committee View Mode">
                                    <button
                                        type="button"
                                        aria-pressed={committeeViewMode === 'focused'}
                                        onClick={() => setCommitteeViewMode('focused')}
                                        className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                            committeeViewMode === 'focused'
                                                ? 'bg-[color:var(--card)] text-[color:var(--text)] shadow-sm border border-[color:var(--border)]'
                                                : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                        }`}
                                    >
                                        <Columns2 className="w-3.5 h-3.5" />
                                        <span>Focused Panel</span>
                                    </button>
                                    <button
                                        type="button"
                                        aria-pressed={committeeViewMode === 'list'}
                                        onClick={() => setCommitteeViewMode('list')}
                                        className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                            committeeViewMode === 'list'
                                                ? 'bg-[color:var(--card)] text-[color:var(--text)] shadow-sm border border-[color:var(--border)]'
                                                : 'text-[color:var(--muted)] hover:text-[color:var(--text)]'
                                        }`}
                                    >
                                        <LayoutList className="w-3.5 h-3.5" />
                                        <span>All List</span>
                                    </button>
                                </div>
                            </div>

                            {/* Sort, Status Filter & Search Bar */}
                            <Card className="p-3.5 border-[color:var(--border)] bg-[color:var(--card)]">
                                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                                    {/* Filter Tabs */}
                                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter committees by status">
                                        {[
                                            { id: 'all', label: `All (${sortedCommitteeMeta.allCount})` },
                                            { id: 'needs_review', label: `Needs Review (${sortedCommitteeMeta.needsReviewCount})` },
                                            { id: 'ready', label: `Ready (${sortedCommitteeMeta.readyCount})` },
                                        ].map(tab => {
                                            const active = committeeStatusFilter === tab.id;
                                            return (
                                                <button
                                                    key={tab.id}
                                                    type="button"
                                                    aria-pressed={active}
                                                    onClick={() => setCommitteeStatusFilter(tab.id as 'all' | 'needs_review' | 'ready')}
                                                    className={`min-h-[38px] px-3 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                                        active
                                                            ? 'bg-emerald-600 text-white border-emerald-600'
                                                            : 'bg-[color:var(--soft-surface)] text-[color:var(--text)] border-[color:var(--border)] hover:border-emerald-500/50'
                                                    }`}
                                                >
                                                    {tab.label}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {/* Search + Sort Select */}
                                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                        <div className="relative">
                                            <Search className="w-3.5 h-3.5 text-[color:var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                            <input
                                                type="search"
                                                value={committeeSearch}
                                                onChange={(e) => setCommitteeSearch(e.target.value)}
                                                placeholder="Search committee or member..."
                                                aria-label="Search committees or personnel"
                                                className="w-full sm:w-56 pl-8 pr-3 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)] text-xs text-[color:var(--text)] focus:outline-none focus:border-emerald-500"
                                            />
                                        </div>

                                        <div className="flex items-center gap-1.5">
                                            <ArrowUpDown className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                                            <select
                                                aria-label="Sort committees by"
                                                value={committeeSortMode}
                                                onChange={(e) => setCommitteeSortMode(e.target.value as 'natural' | 'review_first' | 'name_asc' | 'size_desc' | 'document')}
                                                className="px-2.5 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--soft-surface)] text-xs font-semibold text-[color:var(--text)] focus:outline-none focus:border-emerald-500 cursor-pointer"
                                            >
                                                <option value="natural">Sort: Smart Natural Order</option>
                                                <option value="review_first">Sort: Needs Review First</option>
                                                <option value="name_asc">Sort: Name (A to Z)</option>
                                                <option value="size_desc">Sort: Most Personnel</option>
                                                <option value="document">Sort: Original S.O. Order</option>
                                            </select>
                                        </div>
                                    </div>
                                </div>
                            </Card>

                            {sortedCommitteeMeta.entries.length === 0 ? (
                                <Card className="p-8 text-center border-[color:var(--border)] space-y-2">
                                    <p className="text-sm font-semibold text-[color:var(--text)]">
                                        No committees match the current filter.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setCommitteeStatusFilter('all');
                                            setCommitteeSearch('');
                                        }}
                                        className="text-xs font-semibold text-[color:var(--primary)] hover:underline cursor-pointer"
                                    >
                                        Reset filter &amp; show all committees
                                    </button>
                                </Card>
                            ) : committeeViewMode === 'focused' && activeCommitteeEntry ? (
                                /* ── Master-Detail Focused View (Zero Long Scroll!) ── */
                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                                    {/* Left Sorted Committee Directory Rail */}
                                    <Card className="lg:col-span-4 p-2.5 border-[color:var(--border)] bg-[color:var(--card)] lg:sticky lg:top-4 space-y-1.5 max-h-[640px] overflow-y-auto">
                                        <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[color:var(--muted)] flex items-center justify-between">
                                            <span>Committees ({sortedCommitteeMeta.entries.length})</span>
                                            <span>Click to open</span>
                                        </div>

                                        {sortedCommitteeMeta.entries.map((entry, idx) => {
                                            const isSelected = entry.originalIndex === activeCommitteeEntry.originalIndex;
                                            return (
                                                <button
                                                    key={entry.originalIndex}
                                                    type="button"
                                                    aria-current={isSelected ? 'true' : undefined}
                                                    onClick={() => setSelectedCommitteeIndex(entry.originalIndex)}
                                                    className={`w-full min-h-[44px] text-left p-2.5 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 focus-visible:outline-2 focus-visible:outline-[color:var(--primary)] ${
                                                        isSelected
                                                            ? 'border-emerald-500/60 bg-emerald-500/10 shadow-sm'
                                                            : 'border-transparent hover:border-[color:var(--border)] hover:bg-[color:var(--soft-surface)]'
                                                    }`}
                                                >
                                                    <span
                                                        className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                                                            isSelected
                                                                ? 'bg-emerald-600 text-white'
                                                                : 'bg-[color:var(--soft-surface)] text-[color:var(--muted)] border border-[color:var(--border)]'
                                                        }`}
                                                    >
                                                        {idx + 1}
                                                    </span>

                                                    <div className="min-w-0 flex-1 space-y-1">
                                                        <div className="text-xs font-bold text-[color:var(--text)] line-clamp-2 leading-snug">
                                                            {entry.committee.name || 'Untitled Committee'}
                                                        </div>
                                                        <div className="flex items-center justify-between gap-1.5 text-[11px]">
                                                            <span className="text-[color:var(--muted)] truncate">
                                                                {entry.totalPeople} {entry.totalPeople === 1 ? 'person' : 'people'}
                                                                {entry.committee.source_trace?.page ? ` · P${entry.committee.source_trace.page}` : ''}
                                                            </span>
                                                            {entry.isReady ? (
                                                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold shrink-0">
                                                                    ✓ Ready
                                                                </span>
                                                            ) : (
                                                                <span className="text-amber-600 dark:text-amber-400 font-semibold shrink-0">
                                                                    {entry.unmatchedCount > 0 ? `${entry.unmatchedCount} unlinked` : 'Needs Chair'}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </Card>

                                    {/* Right Focused Active Committee Panel */}
                                    <div className="lg:col-span-8 space-y-3">
                                        <div className="flex items-center justify-between gap-2 px-1">
                                            <span className="text-xs font-semibold text-[color:var(--muted)]">
                                                Committee <strong className="text-[color:var(--text)]">{activeCommitteePos + 1}</strong> of{' '}
                                                <strong className="text-[color:var(--text)]">{sortedCommitteeMeta.entries.length}</strong>
                                            </span>

                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    disabled={activeCommitteePos <= 0}
                                                    onClick={() => {
                                                        const prev = sortedCommitteeMeta.entries[activeCommitteePos - 1];
                                                        if (prev) setSelectedCommitteeIndex(prev.originalIndex);
                                                    }}
                                                    className="min-h-[44px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-xs font-semibold text-[color:var(--text)] hover:border-[color:var(--primary)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                                                >
                                                    <ChevronLeft className="w-3.5 h-3.5" />
                                                    <span>Previous</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={activeCommitteePos >= sortedCommitteeMeta.entries.length - 1}
                                                    onClick={() => {
                                                        const next = sortedCommitteeMeta.entries[activeCommitteePos + 1];
                                                        if (next) setSelectedCommitteeIndex(next.originalIndex);
                                                    }}
                                                    className="min-h-[44px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] text-xs font-semibold text-[color:var(--text)] hover:border-[color:var(--primary)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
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
                                /* ── Sorted Stacked All-List View ── */
                                <div className="space-y-3">
                                    <div className="flex items-center justify-end gap-2">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const allExpanded: Record<number, boolean> = {};
                                                parsedData.committees.forEach((_, i) => (allExpanded[i] = true));
                                                setExpandedCommittees(allExpanded);
                                            }}
                                            className="text-xs text-[color:var(--primary)] hover:underline cursor-pointer"
                                        >
                                            Expand all
                                        </button>
                                        <span className="text-[color:var(--border)]">|</span>
                                        <button
                                            type="button"
                                            onClick={() => setExpandedCommittees({})}
                                            className="text-xs text-[color:var(--muted)] hover:underline cursor-pointer"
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

                        {/* ── Duplicate Account Assignment Warning (Fallback Safeguard) ── */}
                        {duplicateConflicts.length > 0 && (
                            <Card className="p-4 border-amber-500/40 bg-amber-500/5 space-y-2.5">
                                <div className="flex items-start gap-2.5">
                                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                                    <div className="space-y-1 text-xs">
                                        <p className="font-bold text-amber-800 dark:text-amber-300">
                                            Same User Account Assigned to Multiple Different Names
                                        </p>
                                        <ul className="list-disc pl-4 space-y-0.5 text-amber-700 dark:text-amber-400">
                                            {duplicateConflicts.map((c) => (
                                                <li key={c.userId}>
                                                    <strong>{c.userName}</strong> is assigned to: {c.personNames.join(', ')}
                                                </li>
                                            ))}
                                        </ul>
                                        <label className="inline-flex items-center gap-2 pt-1 cursor-pointer select-none font-medium text-[color:var(--text)]">
                                            <input
                                                type="checkbox"
                                                checked={allowDuplicateAssignments}
                                                onChange={(e) => {
                                                    setAllowDuplicateAssignments(e.target.checked);
                                                    if (e.target.checked) setErrorMsg(null);
                                                }}
                                                className="rounded border-[color:var(--border)] text-amber-600 focus:ring-amber-500"
                                            />
                                            <span>Allow assigning the same account to multiple S.O. names</span>
                                        </label>
                                    </div>
                                </div>
                            </Card>
                        )}

                        {/* ── Action & Confirmation Bar ── */}
                        <Card className="p-6 border-[color:var(--border)] bg-gradient-to-r from-emerald-500/5 via-[color:var(--card)] to-[color:var(--primary)]/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1">
                                <div className="flex items-center gap-2 text-sm font-bold text-[color:var(--text)]">
                                    <ShieldCheck className="w-4 h-4 text-emerald-500" />
                                    <span>Ready to Generate Event Structure</span>
                                </div>
                                <p className="text-xs text-[color:var(--muted)]">
                                    Will create Project, {parsedData.committees.length} Committees, {parsedData.event_co_chairs.length} Event Co-Chairs, and linked deliverables cleanly.
                                </p>
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                                <Button
                                    variant="secondary"
                                    size="md"
                                    onClick={() => setParsedData(null)}
                                    disabled={isSubmitting}
                                >
                                    Cancel
                                </Button>

                                <Button
                                    variant="primary"
                                    size="md"
                                    onClick={handleConfirmImport}
                                    disabled={isSubmitting || !parsedData.overall_chair.user_id}
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6 shadow-lg shadow-emerald-600/20"
                                    leftIcon={isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                                >
                                    {isSubmitting ? 'Creating Structure...' : 'Confirm & Create Event Structure'}
                                </Button>
                            </div>
                        </Card>
                    </div>
                )}
            </div>
        </AppLayout>
    );
}


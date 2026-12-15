import React, { Suspense, lazy, useMemo, useRef, useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { AppLayout } from '@/Layouts/AppLayout';
import { Button } from '@/Components/Button';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import OverviewTab from './workspace/OverviewTab';
import CommitteesTab from './workspace/CommitteesTab';
import ProjectHeader from './workspace/ProjectHeader';
import {
    buildEventParticipants,
    type ProjectShowProps,
    type TabKey,
} from './workspace/types';

export type {
    DocumentItem,
    SharedCommitteeFileItem,
    CommitteeItem,
    PersonnelItem,
    MemberOverviewTask,
    MemberOverviewItem,
    ProjectActivityItem,
    ProjectTaskItem,
    ProjectData,
    ProjectShowProps,
} from './workspace/types';

const MembersTab = lazy(() => import('./workspace/MembersTab'));
const FilesTab = lazy(() => import('./workspace/FilesTab'));
const ChatTab = lazy(() => import('./workspace/ChatTab'));
const GanttTimeline = lazy(() =>
    import('@/Components/GanttTimeline').then((m) => ({ default: m.GanttTimeline }))
);
const WorkspaceCalendarPanel = lazy(() =>
    import('@/Components/WorkspaceCalendarPanel').then((m) => ({ default: m.WorkspaceCalendarPanel }))
);

const EditProjectModal = lazy(() =>
    import('./workspace/modals/EditProjectModal').then((m) => ({ default: m.EditProjectModal }))
);
const ArchiveProjectModal = lazy(() =>
    import('./workspace/modals/EditProjectModal').then((m) => ({ default: m.ArchiveProjectModal }))
);
const DeleteEventModal = lazy(() =>
    import('@/Components/DeleteEventModal').then((m) => ({ default: m.DeleteEventModal }))
);
const TransferChairModal = lazy(() => import('./workspace/modals/TransferChairModal'));
const ManageMembersModal = lazy(() => import('./workspace/modals/ManageMembersModal'));

const TAB_FALLBACK = (
    <div className="py-10 text-center text-sm text-[color:var(--muted)]">Loading section...</div>
);

export default function ProjectShow({
    project: initialProject,
    timeline: propTimeline,
    calendarEvents = [],
    initialTab = 'overview',
}: ProjectShowProps) {
    const [activeTab, setActiveTab] = useState<TabKey>(() => {
        const initRole = (initialProject?.role || '').toLowerCase();
        const hasEventWideView = Boolean(
            initialProject?.can?.viewMembers ||
                initRole === 'chairperson' ||
                initRole.includes('leader') ||
                initialProject?.is_event_co_chair
        );
        if (initialTab === 'deliverables' || initialTab === 'tasks') return 'committees';
        if (initialTab === 'timeline') return 'gantt';
        if (!hasEventWideView && (!initialTab || initialTab === 'overview' || initialTab === 'members')) {
            return 'committees';
        }
        const validTabs: TabKey[] = ['overview', 'committees', 'members', 'gantt', 'calendar', 'files', 'chat'];
        return validTabs.includes(initialTab as TabKey) ? (initialTab as TabKey) : 'overview';
    });

    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
    const [isMembersModalOpen, setIsMembersModalOpen] = useState(false);
    const [isTransferResponding, setIsTransferResponding] = useState(false);
    const [isInlineAttachingFile, setIsInlineAttachingFile] = useState(false);

    const docFileInputRef = useRef<HTMLInputElement>(null);

    const {
        data: docData,
        setData: setDocData,
        post: submitDocument,
        processing: docProcessing,
        errors: docErrors,
        reset: resetDocForm,
        clearErrors: clearDocErrors,
    } = useForm<{ document: File | null; original_name: string }>({
        document: null,
        original_name: '',
    });

    if (!initialProject) {
        return (
            <AppLayout title="Event Not Found" subtitle="Event Workspace">
                <Head title="Event Not Found" />
                <div className="py-16 text-center space-y-4">
                    <div className="w-12 h-12 rounded-full bg-[color:var(--status-danger-bg)] text-[color:var(--status-danger-text)] flex items-center justify-center mx-auto">
                        <AlertCircle className="w-6 h-6" />
                    </div>
                    <h2 className="text-xl font-bold text-[color:var(--text)]">Event not found</h2>
                    <p className="text-sm text-[color:var(--muted)] max-w-sm mx-auto">
                        This event could not be found or you do not have permission to view it.
                    </p>
                    <Link href="/projects">
                        <Button variant="primary" size="md">
                            <ArrowLeft className="w-4 h-4 mr-1.5" />
                            <span>Back to events</span>
                        </Button>
                    </Link>
                </div>
            </AppLayout>
        );
    }

    const normalizedRole = (initialProject.role || '').toLowerCase();
    const isLeader = normalizedRole === 'chairperson' || normalizedRole.includes('leader');
    const isStaff = normalizedRole === 'committee chair' || normalizedRole.includes('staff');
    const canCreateCommittee = Boolean(initialProject.can?.createCommittee || isLeader);
    const canViewMembers = Boolean(initialProject.can?.viewMembers || isLeader || initialProject.is_event_co_chair);
    const allCommittees = Array.isArray(initialProject.committees) ? initialProject.committees : [];
    const safeCalendarEvents = Array.isArray(calendarEvents) ? calendarEvents : [];

    const scopedCommittees = useMemo(() => {
        const list = canViewMembers ? allCommittees : allCommittees.filter((c) => c.can?.view !== false);
        const roleRank = (role?: string | null) =>
            role === 'Committee Chair' ? 3 : role === 'Co-Chair' ? 2 : role === 'Member' ? 1 : 0;

        const primaryId = initialProject.userCommittee?.id ? String(initialProject.userCommittee.id) : null;
        return [...list].sort((a, b) => {
            const aView = a.can?.view !== false ? 1 : 0;
            const bView = b.can?.view !== false ? 1 : 0;
            if (aView !== bView) return bView - aView;
            const rankDiff = roleRank(b.myRole) - roleRank(a.myRole);
            if (rankDiff !== 0) return rankDiff;
            const aPrimary = primaryId && String(a.id) === primaryId ? 1 : 0;
            const bPrimary = primaryId && String(b.id) === primaryId ? 1 : 0;
            return bPrimary - aPrimary;
        });
    }, [allCommittees, canViewMembers, initialProject.userCommittee]);

    const canViewGantt = Boolean(
        initialProject.can?.viewGantt ??
            (canViewMembers || scopedCommittees.some((c) => Boolean(c.can?.update || c.can?.createActivity)))
    );
    const effectiveTab: TabKey =
        (!canViewMembers && (activeTab === 'overview' || activeTab === 'members')) ||
        (!canViewGantt && activeTab === 'gantt')
            ? 'committees'
            : activeTab;

    const allDeliverables = Array.isArray(initialProject.activities) ? initialProject.activities : [];
    const allDocuments = Array.isArray(initialProject.documents) ? initialProject.documents : [];
    const sharedFiles = Array.isArray(initialProject.sharedFiles) ? initialProject.sharedFiles : [];
    const allMemberOverview = Array.isArray(initialProject.memberOverview) ? initialProject.memberOverview : [];
    const timelineData = propTimeline || initialProject.timeline || null;

    const pageProps = usePage().props as any;
    const globalAvailableUsers: Array<{ id: number; name: string; email: string }> = pageProps?.available_users || [];

    const allEventParticipants = useMemo(
        () => buildEventParticipants(initialProject, isLeader),
        [initialProject, isLeader]
    );

    const handleCancelTransfer = () => {
        if (!initialProject.pendingTransfer) return;
        if (!confirm('Are you sure you want to cancel this Chairperson transfer invitation?')) return;
        setIsTransferResponding(true);
        router.post(
            `/projects/${initialProject.id}/transfers/${initialProject.pendingTransfer.id}/cancel`,
            {},
            { preserveScroll: true, onFinish: () => setIsTransferResponding(false) }
        );
    };

    const handleAcceptTransfer = () => {
        if (!initialProject.pendingTransfer) return;
        setIsTransferResponding(true);
        router.post(
            `/projects/${initialProject.id}/transfers/${initialProject.pendingTransfer.id}/accept`,
            {},
            { preserveScroll: true, onFinish: () => setIsTransferResponding(false) }
        );
    };

    const handleDeclineTransfer = () => {
        if (!initialProject.pendingTransfer) return;
        setIsTransferResponding(true);
        router.post(
            `/projects/${initialProject.id}/transfers/${initialProject.pendingTransfer.id}/decline`,
            {},
            { preserveScroll: true, onFinish: () => setIsTransferResponding(false) }
        );
    };

    const handleTriggerAttachFile = () => {
        setActiveTab('files');
        resetDocForm();
        clearDocErrors();
        setIsInlineAttachingFile(true);
        docFileInputRef.current?.click();
    };

    const handleUploadDocumentSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!docData.document || docProcessing) return;
        submitDocument(`/projects/${initialProject.id}/documents`, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                setIsInlineAttachingFile(false);
                resetDocForm();
                if (docFileInputRef.current) docFileInputRef.current.value = '';
            },
        });
    };

    const tabs: { key: TabKey; label: string; count?: number }[] = [
        ...(canViewMembers ? [{ key: 'overview' as TabKey, label: 'Overview' }] : []),
        { key: 'committees', label: 'Committees', count: scopedCommittees.length },
        ...(canViewMembers ? [{ key: 'members' as TabKey, label: 'Members', count: allMemberOverview.length }] : []),
        ...(canViewGantt ? [{ key: 'gantt' as TabKey, label: 'Gantt' }] : []),
        { key: 'calendar', label: 'Calendar', count: safeCalendarEvents.length > 0 ? safeCalendarEvents.length : undefined },
        { key: 'files', label: 'Files', count: allDocuments.length + sharedFiles.length },
        { key: 'chat', label: 'Chat' },
    ];

    return (
        <AppLayout
            hidePageHeadingBanner={true}
            hideNavigationChrome={true}
            currentProject={{
                id: String(initialProject.id),
                title: initialProject.title,
                role: initialProject.role || undefined,
                status: initialProject.status,
            }}
            breadcrumbs={[
                { label: 'Events', href: '/projects' },
                { label: initialProject.title },
            ]}
        >
            <Head title={initialProject.title} />

            <div className="-mx-4 sm:-mx-6 -mt-6">
                <ProjectHeader
                    project={initialProject}
                    scopedCommitteesCount={scopedCommittees.length}
                    participantsCount={allEventParticipants.length}
                    isLeader={isLeader}
                    canCreateCommittee={canCreateCommittee}
                    isTransferResponding={isTransferResponding}
                    tabs={tabs}
                    effectiveTab={effectiveTab}
                    onSelectTab={setActiveTab}
                    onAcceptTransfer={handleAcceptTransfer}
                    onDeclineTransfer={handleDeclineTransfer}
                    onCancelTransfer={handleCancelTransfer}
                    onTriggerAttachFile={handleTriggerAttachFile}
                    onOpenMembersModal={() => setIsMembersModalOpen(true)}
                    onOpenTransferModal={() => setIsTransferModalOpen(true)}
                    onOpenEditModal={() => setIsEditModalOpen(true)}
                    onOpenArchiveModal={() => setIsArchiveModalOpen(true)}
                    onOpenDeleteModal={() => setIsDeleteModalOpen(true)}
                />

                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-12 space-y-6">
                    {effectiveTab === 'overview' && canViewMembers && (
                        <OverviewTab
                            projectId={initialProject.id}
                            allCommittees={allCommittees}
                            scopedCommittees={scopedCommittees}
                            allDeliverables={allDeliverables}
                            allDocuments={allDocuments}
                            sharedFiles={sharedFiles}
                            onViewCommittees={() => setActiveTab('committees')}
                        />
                    )}

                    {effectiveTab === 'committees' && (
                        <CommitteesTab
                            project={initialProject}
                            scopedCommittees={scopedCommittees}
                            canCreateCommittee={canCreateCommittee}
                            isLeader={isLeader}
                            globalAvailableUsers={globalAvailableUsers}
                        />
                    )}

                    {effectiveTab === 'chat' && (
                        <Suspense fallback={TAB_FALLBACK}>
                            <ChatTab projectId={initialProject.id} canOpenProjectChat={isLeader || isStaff} />
                        </Suspense>
                    )}

                    {initialProject.can?.uploadDocument && (
                        <input
                            type="file"
                            ref={docFileInputRef}
                            className="hidden"
                            onChange={(e) => {
                                const f = e.target.files?.[0] || null;
                                if (!f) return;
                                setDocData('document', f);
                                if (!docData.original_name) {
                                    setDocData('original_name', f.name.replace(/\.[^/.]+$/, ''));
                                }
                                setIsInlineAttachingFile(true);
                            }}
                        />
                    )}

                    {effectiveTab === 'files' && (
                        <Suspense fallback={TAB_FALLBACK}>
                            <FilesTab
                                allDocuments={allDocuments}
                                sharedFiles={sharedFiles}
                                canUploadDocument={Boolean(initialProject.can?.uploadDocument)}
                                isInlineAttachingFile={isInlineAttachingFile}
                                setIsInlineAttachingFile={setIsInlineAttachingFile}
                                docData={docData}
                                setDocData={setDocData}
                                docProcessing={docProcessing}
                                docErrors={docErrors}
                                onTriggerAttachFile={handleTriggerAttachFile}
                                onOpenFilePicker={() => docFileInputRef.current?.click()}
                                onUploadDocumentSubmit={handleUploadDocumentSubmit}
                                onCancelAttach={() => {
                                    setIsInlineAttachingFile(false);
                                    resetDocForm();
                                    clearDocErrors();
                                    if (docFileInputRef.current) docFileInputRef.current.value = '';
                                }}
                            />
                        </Suspense>
                    )}

                    {effectiveTab === 'gantt' && canViewGantt && (
                        <Suspense fallback={TAB_FALLBACK}>
                            <div className="space-y-4">
                                <GanttTimeline timeline={timelineData} />
                            </div>
                        </Suspense>
                    )}

                    {effectiveTab === 'calendar' && (
                        <Suspense fallback={TAB_FALLBACK}>
                            <WorkspaceCalendarPanel
                                events={safeCalendarEvents}
                                emptyTitle="No event deadlines scheduled for this day."
                            />
                        </Suspense>
                    )}

                    {effectiveTab === 'members' && canViewMembers && (
                        <Suspense fallback={TAB_FALLBACK}>
                            <MembersTab allMemberOverview={allMemberOverview} />
                        </Suspense>
                    )}
                </div>
            </div>

            {isEditModalOpen && (
                <Suspense fallback={null}>
                    <EditProjectModal
                        isOpen={isEditModalOpen}
                        onClose={() => setIsEditModalOpen(false)}
                        project={initialProject}
                    />
                </Suspense>
            )}

            {isArchiveModalOpen && (
                <Suspense fallback={null}>
                    <ArchiveProjectModal
                        isOpen={isArchiveModalOpen}
                        onClose={() => setIsArchiveModalOpen(false)}
                        project={initialProject}
                    />
                </Suspense>
            )}

            {isDeleteModalOpen && (
                <Suspense fallback={null}>
                    <DeleteEventModal
                        isOpen={isDeleteModalOpen}
                        onClose={() => setIsDeleteModalOpen(false)}
                        event={initialProject}
                    />
                </Suspense>
            )}

            {isTransferModalOpen && (
                <Suspense fallback={null}>
                    <TransferChairModal
                        isOpen={isTransferModalOpen}
                        onClose={() => setIsTransferModalOpen(false)}
                        projectId={initialProject.id}
                        transferCandidates={initialProject.transferCandidates || []}
                    />
                </Suspense>
            )}

            {isMembersModalOpen && (
                <Suspense fallback={null}>
                    <ManageMembersModal
                        isOpen={isMembersModalOpen}
                        onClose={() => setIsMembersModalOpen(false)}
                        project={initialProject}
                        isLeader={isLeader}
                        allEventParticipants={allEventParticipants}
                    />
                </Suspense>
            )}
        </AppLayout>
    );
}

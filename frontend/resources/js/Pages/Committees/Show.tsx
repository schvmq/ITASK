import React, { Suspense, lazy, useMemo, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { PageProps } from '@/types';
import { AppLayout } from '@/Layouts/AppLayout';
import { AlertTriangle, ArrowLeft, Bell, X } from 'lucide-react';
import TasksTab from './workspace/TasksTab';
import CommitteeHeader from './workspace/CommitteeHeader';
import {
    getTaskReminderRecipients,
    type CommitteeShowProps,
    type CommitteeTabKey,
    type CommitteeTaskItem,
    type MemberItem,
} from './workspace/types';

export type {
    CommitteeActivityItem,
    CommitteeData,
    CommitteeTaskEvidenceItem,
    CommitteeTaskItem,
    CommitteeChatInfo,
    CommitteeShowProps,
} from './workspace/types';

const DeliverablesTab = lazy(() => import('./workspace/DeliverablesTab'));
const FilesTab = lazy(() => import('./workspace/FilesTab'));
const ChatTab = lazy(() => import('./workspace/ChatTab'));
const MembersTab = lazy(() => import('./workspace/MembersTab'));
const GanttTimeline = lazy(() =>
    import('@/Components/GanttTimeline').then((m) => ({ default: m.GanttTimeline }))
);
const WorkspaceCalendarPanel = lazy(() =>
    import('@/Components/WorkspaceCalendarPanel').then((m) => ({ default: m.WorkspaceCalendarPanel }))
);

const AssignMembersModal = lazy(() => import('./workspace/modals/AssignMembersModal'));
const CoChairModal = lazy(() => import('./workspace/modals/CoChairModal'));
const RemindTasksModal = lazy(() => import('./workspace/modals/RemindTasksModal'));
const CommitteeTaskModal = lazy(() => import('./workspace/modals/CommitteeTaskModal'));
const EditCommitteeModal = lazy(() =>
    import('./workspace/modals/EditAndDeleteCommitteeModals').then((m) => ({ default: m.EditCommitteeModal }))
);
const DeleteCommitteeModal = lazy(() =>
    import('./workspace/modals/EditAndDeleteCommitteeModals').then((m) => ({ default: m.DeleteCommitteeModal }))
);
const StaffAssignmentModal = lazy(() =>
    import('./workspace/modals/StaffAndRemoveModals').then((m) => ({ default: m.StaffAssignmentModal }))
);
const UnassignStaffModal = lazy(() =>
    import('./workspace/modals/StaffAndRemoveModals').then((m) => ({ default: m.UnassignStaffModal }))
);
const RemoveMemberModal = lazy(() =>
    import('./workspace/modals/StaffAndRemoveModals').then((m) => ({ default: m.RemoveMemberModal }))
);

const TAB_FALLBACK = (
    <div className="py-10 text-center text-sm text-[color:var(--muted)]">Loading view...</div>
);

export default function CommitteeShow({
    project,
    committee,
    committeeRole = 'Member',
    tasks = [],
    eligibleAssignees = [],
    timeline = null,
    calendarEvents = [],
    committeeFiles = [],
    committeeChat,
    initialTab = 'tasks',
    availableMembers = [],
    availableStaff = [],
    skillCatalog = [],
}: CommitteeShowProps) {
    const pageProps = usePage<PageProps & { flash?: { duplicate_conflict?: any } }>().props;
    const { auth } = pageProps;
    const duplicateConflict = pageProps.flash?.duplicate_conflict ?? null;
    const currentUserId = auth?.user?.id;
    const isPlainMember = committeeRole === 'Member';
    const isCommitteeChairUser = Boolean(currentUserId && committee?.head?.id === currentUserId);
    const canManageCommitteeMembers = Boolean(committee?.can?.manageMembers && isCommitteeChairUser);

    if (!committee) {
        return (
            <AppLayout title="Committee Not Found" subtitle="Committee Workspace">
                <Head title="Committee Not Found — ITASK" />
                <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
                    <div className="w-14 h-14 rounded-full bg-rose-100 dark:bg-rose-950/40 flex items-center justify-center text-rose-600 dark:text-rose-400 mb-4">
                        <AlertTriangle className="w-7 h-7" />
                    </div>
                    <h2 className="text-lg font-bold text-[color:var(--text)]">Committee Not Found</h2>
                    <p className="text-xs text-[color:var(--muted)] max-w-sm mt-2 mb-6 leading-relaxed">
                        This committee could not be found or you do not have permission to view it.
                    </p>
                    <Link
                        href={`/projects/${project?.id ?? ''}`}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white shadow-xs transition-colors bg-[color:var(--primary)] hover:opacity-90"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Back to Event
                    </Link>
                </div>
            </AppLayout>
        );
    }

    const [activeTab, setActiveTab] = useState<CommitteeTabKey>(() => {
        const valid: CommitteeTabKey[] = ['tasks', 'deliverables', 'gantt', 'calendar', 'files', 'chat', 'members'];
        if (isPlainMember && initialTab === 'gantt') return 'tasks';
        return valid.includes(initialTab as CommitteeTabKey) ? (initialTab as CommitteeTabKey) : 'tasks';
    });

    const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
    const [isUnassignStaffModalOpen, setIsUnassignStaffModalOpen] = useState(false);
    const [isCoChairModalOpen, setIsCoChairModalOpen] = useState(false);
    const [isRemindModalOpen, setIsRemindModalOpen] = useState(false);
    const [memberToRemove, setMemberToRemove] = useState<MemberItem | null>(null);
    const [viewingTask, setViewingTask] = useState<CommitteeTaskItem | null>(null);
    const [openAddActivityTrigger, setOpenAddActivityTrigger] = useState(0);

    const [coChairProcessing, setCoChairProcessing] = useState(false);
    const [coChairError, setCoChairError] = useState<string | null>(null);
    const [updatingAssigneeTaskId, setUpdatingAssigneeTaskId] = useState<string | null>(null);
    const [bulkRemindProcessing, setBulkRemindProcessing] = useState(false);
    const [bulkReminderFeedback, setBulkReminderFeedback] = useState<{
        type: 'success' | 'info' | 'error';
        message: string;
    } | null>(null);

    const safeTasks = Array.isArray(tasks) ? tasks : [];
    const safeCalendarEvents = Array.isArray(calendarEvents) ? calendarEvents : [];
    const safeCommitteeFiles = Array.isArray(committeeFiles) ? committeeFiles : [];

    const remindableTasks = useMemo(
        () =>
            safeTasks.filter(
                (t) =>
                    (t.status === 'To Do' || t.status === 'In Progress') &&
                    getTaskReminderRecipients(t, currentUserId).length > 0
            ),
        [safeTasks, currentUserId]
    );
    const incompleteRemindableCount = remindableTasks.length;

    const handleDesignateCoChair = (userId: number) => {
        setCoChairProcessing(true);
        setCoChairError(null);
        router.post(
            `/projects/${project.id}/committees/${committee.id}/co-chairs`,
            { user_id: userId },
            {
                preserveScroll: true,
                onSuccess: () => setCoChairProcessing(false),
                onError: (errs) => {
                    setCoChairProcessing(false);
                    setCoChairError(errs.user_id || 'Failed to designate Co-Chair.');
                },
                onFinish: () => setCoChairProcessing(false),
            }
        );
    };

    const handleRemoveCoChair = (userId: number) => {
        setCoChairProcessing(true);
        router.delete(`/projects/${project.id}/committees/${committee.id}/co-chairs/${userId}`, {
            preserveScroll: true,
            onFinish: () => setCoChairProcessing(false),
        });
    };

    const handleInlineAssignTask = (
        task: Pick<CommitteeTaskItem, 'id' | 'activity'>,
        nextAssigneeIds: number[]
    ): Promise<void> => {
        setUpdatingAssigneeTaskId(String(task.id));
        return new Promise((resolve) => {
            router.patch(
                `/projects/${project.id}/committees/${committee.id}/activities/${task.activity.id}/tasks/${task.id}`,
                {
                    assigned_to: nextAssigneeIds[0] ?? null,
                    assignee_ids: nextAssigneeIds,
                },
                {
                    preserveScroll: true,
                    onSuccess: () => setBulkReminderFeedback(null),
                    onFinish: () => {
                        setUpdatingAssigneeTaskId(null);
                        resolve();
                    },
                }
            );
        });
    };

    const handleOpenInlineCreateActivity = () => {
        setActiveTab('deliverables');
        setOpenAddActivityTrigger((n) => n + 1);
    };

    const hasDeliverables = (committee.activities || []).length > 0;
    const committeeTabs: { key: CommitteeTabKey; label: string; count?: number }[] = [
        { key: 'tasks', label: 'Tasks', count: safeTasks.length },
        { key: 'deliverables', label: 'Deliverables', count: (committee.activities || []).length },
        ...(isPlainMember ? [] : [{ key: 'gantt' as CommitteeTabKey, label: 'Gantt' }]),
        { key: 'calendar', label: 'Calendar', count: safeCalendarEvents.length > 0 ? safeCalendarEvents.length : undefined },
        { key: 'files', label: 'Files', count: safeCommitteeFiles.length },
        { key: 'chat', label: 'Chat' },
        { key: 'members', label: 'Members', count: committee.members.length },
    ];

    return (
        <AppLayout
            hidePageHeadingBanner={true}
            hideNavigationChrome={true}
            currentProject={{
                id: project.id,
                title: project.title,
                role: project.role ?? committeeRole,
                status: project.status,
            }}
            breadcrumbs={[
                { label: 'Events', href: '/projects' },
                { label: project.title, href: `/projects/${project.id}` },
                { label: committee.name },
            ]}
        >
            <Head title={`${committee.name} — ${project.title} — ITASK`} />

            <div className="-mx-4 sm:-mx-6 -mt-6">
                <CommitteeHeader
                    committee={committee}
                    committeeRole={committeeRole}
                    canManageCommitteeMembers={canManageCommitteeMembers}
                    hasDeliverables={hasDeliverables}
                    bulkRemindProcessing={bulkRemindProcessing}
                    incompleteRemindableCount={incompleteRemindableCount}
                    tabs={committeeTabs}
                    activeTab={activeTab}
                    onSelectTab={setActiveTab}
                    onOpenInlineCreateActivity={handleOpenInlineCreateActivity}
                    onOpenAssignModal={() => setIsAssignModalOpen(true)}
                    onOpenCoChairModal={() => {
                        setCoChairError(null);
                        setIsCoChairModalOpen(true);
                    }}
                    onOpenRemindModal={() => setIsRemindModalOpen(true)}
                    onOpenEditModal={() => setIsEditModalOpen(true)}
                    onOpenStaffModal={() => setIsStaffModalOpen(true)}
                    onOpenDeleteModal={() => setIsDeleteModalOpen(true)}
                />

                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 pb-10 space-y-4">
                    {bulkReminderFeedback && (
                        <div
                            className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs font-medium ${
                                bulkReminderFeedback.type === 'error'
                                    ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-200'
                                    : bulkReminderFeedback.type === 'info'
                                        ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/50 text-amber-800 dark:text-amber-200'
                                        : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-200'
                            }`}
                        >
                            <div className="flex items-center gap-2">
                                <Bell className="w-3.5 h-3.5 shrink-0" />
                                <span>{bulkReminderFeedback.message}</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setBulkReminderFeedback(null)}
                                className="opacity-70 hover:opacity-100 cursor-pointer"
                                aria-label="Dismiss reminder notice"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    )}

                    {activeTab === 'tasks' && (
                        <TasksTab
                            projectId={project.id}
                            committee={committee}
                            tasks={safeTasks}
                            eligibleAssignees={eligibleAssignees}
                            skillCatalog={skillCatalog}
                            duplicateConflict={duplicateConflict}
                            updatingAssigneeTaskId={updatingAssigneeTaskId}
                            onInlineAssignTask={handleInlineAssignTask}
                            onOpenTaskModal={setViewingTask}
                            onOpenInlineCreateActivity={handleOpenInlineCreateActivity}
                        />
                    )}

                    {activeTab === 'deliverables' && (
                        <Suspense fallback={TAB_FALLBACK}>
                            <DeliverablesTab
                                projectId={project.id}
                                committee={committee}
                                openAddTrigger={openAddActivityTrigger}
                                onReminderFeedback={setBulkReminderFeedback}
                            />
                        </Suspense>
                    )}

                    {activeTab === 'gantt' && !isPlainMember && (
                        <Suspense fallback={TAB_FALLBACK}>
                            <div className="space-y-4">
                                <GanttTimeline timeline={timeline} />
                            </div>
                        </Suspense>
                    )}

                    {activeTab === 'calendar' && (
                        <Suspense fallback={TAB_FALLBACK}>
                            <WorkspaceCalendarPanel
                                events={safeCalendarEvents}
                                showProjectDeadlineFilter={false}
                                emptyTitle="No committee deadlines scheduled for this day."
                            />
                        </Suspense>
                    )}

                    {activeTab === 'files' && (
                        <Suspense fallback={TAB_FALLBACK}>
                            <FilesTab committeeFiles={safeCommitteeFiles} />
                        </Suspense>
                    )}

                    {activeTab === 'chat' && (
                        <Suspense fallback={TAB_FALLBACK}>
                            <ChatTab committeeChat={committeeChat} />
                        </Suspense>
                    )}

                    {activeTab === 'members' && (
                        <Suspense fallback={TAB_FALLBACK}>
                            <MembersTab
                                committee={committee}
                                currentUserId={currentUserId}
                                canManageCommitteeMembers={canManageCommitteeMembers}
                                coChairProcessing={coChairProcessing}
                                onOpenCoChairModal={() => {
                                    setCoChairError(null);
                                    setIsCoChairModalOpen(true);
                                }}
                                onOpenAssignModal={() => setIsAssignModalOpen(true)}
                                onDesignateCoChair={handleDesignateCoChair}
                                onRemoveCoChair={handleRemoveCoChair}
                                onOpenRemoveMemberModal={setMemberToRemove}
                            />
                        </Suspense>
                    )}
                </div>
            </div>

            {isAssignModalOpen && (
                <Suspense fallback={null}>
                    <AssignMembersModal
                        isOpen={isAssignModalOpen}
                        onClose={() => setIsAssignModalOpen(false)}
                        projectId={project.id}
                        committee={committee}
                        availableMembers={availableMembers}
                        skillCatalog={skillCatalog}
                    />
                </Suspense>
            )}

            {memberToRemove && (
                <Suspense fallback={null}>
                    <RemoveMemberModal
                        member={memberToRemove}
                        onClose={() => setMemberToRemove(null)}
                        projectId={project.id}
                        committee={committee}
                    />
                </Suspense>
            )}

            {isStaffModalOpen && (
                <Suspense fallback={null}>
                    <StaffAssignmentModal
                        isOpen={isStaffModalOpen}
                        onClose={() => setIsStaffModalOpen(false)}
                        onOpenUnassign={() => setIsUnassignStaffModalOpen(true)}
                        projectId={project.id}
                        committee={committee}
                        availableStaff={availableStaff}
                    />
                </Suspense>
            )}

            {isUnassignStaffModalOpen && (
                <Suspense fallback={null}>
                    <UnassignStaffModal
                        isOpen={isUnassignStaffModalOpen}
                        onClose={() => setIsUnassignStaffModalOpen(false)}
                        projectId={project.id}
                        committee={committee}
                    />
                </Suspense>
            )}

            {isEditModalOpen && (
                <Suspense fallback={null}>
                    <EditCommitteeModal
                        isOpen={isEditModalOpen}
                        onClose={() => setIsEditModalOpen(false)}
                        projectId={project.id}
                        committee={committee}
                        availableStaff={availableStaff}
                    />
                </Suspense>
            )}

            {isDeleteModalOpen && (
                <Suspense fallback={null}>
                    <DeleteCommitteeModal
                        isOpen={isDeleteModalOpen}
                        onClose={() => setIsDeleteModalOpen(false)}
                        projectId={project.id}
                        projectTitle={project.title}
                        committee={committee}
                    />
                </Suspense>
            )}

            {isCoChairModalOpen && (
                <Suspense fallback={null}>
                    <CoChairModal
                        isOpen={isCoChairModalOpen}
                        onClose={() => setIsCoChairModalOpen(false)}
                        committee={committee}
                        coChairProcessing={coChairProcessing}
                        coChairError={coChairError}
                        onDesignate={handleDesignateCoChair}
                        onRemove={handleRemoveCoChair}
                    />
                </Suspense>
            )}

            {isRemindModalOpen && (
                <Suspense fallback={null}>
                    <RemindTasksModal
                        isOpen={isRemindModalOpen}
                        onClose={() => setIsRemindModalOpen(false)}
                        projectId={project.id}
                        committeeId={committee.id}
                        currentUserId={currentUserId}
                        remindableTasks={remindableTasks}
                        bulkRemindProcessing={bulkRemindProcessing}
                        setBulkRemindProcessing={setBulkRemindProcessing}
                        onSuccessFeedback={setBulkReminderFeedback}
                    />
                </Suspense>
            )}

            {viewingTask && (
                <Suspense fallback={null}>
                    <CommitteeTaskModal
                        projectId={project.id}
                        committeeId={committee.id}
                        committeeName={committee.name}
                        task={viewingTask}
                        tasks={tasks}
                        eligibleAssignees={eligibleAssignees}
                        onClose={() => setViewingTask(null)}
                        onAssigneesChange={handleInlineAssignTask}
                    />
                </Suspense>
            )}
        </AppLayout>
    );
}

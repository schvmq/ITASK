import React, { useState, useMemo } from 'react';
import { useForm, router, usePage } from '@inertiajs/react';
import { Modal } from '@/Components/Modal';
import { FormField } from '@/Components/FormField';
import { Label } from '@/Components/Label';
import { InputError } from '@/Components/InputError';
import { Button } from '@/Components/Button';

interface CreateCommitteeModalProps {
    isOpen: boolean;
    onClose: () => void;
    projectId?: string;
    projects?: Array<{ id: string; title: string }>;
}

export function CreateCommitteeModal({
    isOpen,
    onClose,
    projectId,
    projects = [],
}: CreateCommitteeModalProps) {
    const pageProps = usePage().props as any;
    const authUser = pageProps?.auth?.user;

    const [selectedProjectId, setSelectedProjectId] = useState<string>(projectId || (projects[0]?.id ?? ''));

    const { data, setData, post, processing, errors, reset } = useForm({
        name: '',
        description: '',
        user_id: '',
        co_chair_id: '',
    });

    const activeProjectId = projectId || selectedProjectId;

    // Strictly scope committee role candidates to participants involved in the active event
    const { chairCandidates, coChairCandidates } = useMemo(() => {
        const activeProject =
            pageProps?.project && String(pageProps.project.id) === String(activeProjectId)
                ? pageProps.project
                : null;

        if (!activeProject) {
            return { chairCandidates: [], coChairCandidates: [] };
        }

        const leaderId = activeProject?.leader?.id || activeProject?.creator?.id || authUser?.id;
        const chairSeen = new Set<number>();
        const coChairSeen = new Set<number>();
        if (leaderId) {
            chairSeen.add(Number(leaderId));
            coChairSeen.add(Number(leaderId));
        }

        const chairs: Array<{ id: number; name: string; email: string; label: string }> = [];
        const coChairs: Array<{ id: number; name: string; email: string; label: string }> = [];

        (activeProject?.eventCoChairs || []).forEach((u: any) => {
            const uid = Number(u.id);
            const item = { id: uid, name: u.name, email: u.email, label: `${u.name} (${u.email}) — Event Co-Chair` };
            if (!chairSeen.has(uid)) {
                chairSeen.add(uid);
                chairs.push(item);
            }
            if (!coChairSeen.has(uid)) {
                coChairSeen.add(uid);
                coChairs.push(item);
            }
        });

        (activeProject?.projectStaff || []).forEach((u: any) => {
            const uid = Number(u.id);
            const item = { id: uid, name: u.name, email: u.email, label: `${u.name} (${u.email}) — Committee Chair` };
            if (!chairSeen.has(uid)) {
                chairSeen.add(uid);
                chairs.push(item);
            }
            if (!coChairSeen.has(uid)) {
                coChairSeen.add(uid);
                coChairs.push(item);
            }
        });

        (activeProject?.projectMembers || []).forEach((u: any) => {
            const uid = Number(u.id);
            if (!coChairSeen.has(uid)) {
                coChairSeen.add(uid);
                coChairs.push({ id: uid, name: u.name, email: u.email, label: `${u.name} (${u.email}) — Member` });
            }
        });

        return {
            chairCandidates: chairs.sort((a, b) => a.name.localeCompare(b.name)),
            coChairCandidates: coChairs.sort((a, b) => a.name.localeCompare(b.name)),
        };
    }, [pageProps?.project, activeProjectId, authUser]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeProjectId) {
            router.visit('/projects');
            onClose();
            return;
        }

        post(`/projects/${activeProjectId}/committees`, {
            preserveScroll: true,
            onSuccess: () => {
                reset();
                onClose();
            },
        });
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => !processing && onClose()}
            title="Create Committee"
            description="Add a working committee and optionally assign chairpersons."
            maxWidth="md"
        >
            <form onSubmit={handleSubmit} className="space-y-4">
                {!projectId && projects.length > 0 && (
                    <div>
                        <Label>Event</Label>
                        <select
                            value={activeProjectId}
                            onChange={(e) => setSelectedProjectId(e.target.value)}
                            className="w-full mt-1 p-2.5 text-[14px] bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] focus:outline-none focus:border-[color:var(--primary)]"
                        >
                            {projects.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.title}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                <FormField
                    label="Committee name"
                    name="name"
                    value={data.name}
                    onChange={(e) => setData('name', e.target.value)}
                    error={errors.name}
                    placeholder="e.g. Technical Documentation, Logistics, Frontend"
                    required
                />

                <div>
                    <Label>Description</Label>
                    <textarea
                        rows={3}
                        value={data.description}
                        onChange={(e) => setData('description', e.target.value)}
                        placeholder="Brief overview of committee scope and responsibilities"
                        className="w-full mt-1 p-2 text-[14px] bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] focus:outline-none focus:border-[color:var(--primary)]"
                    />
                    <InputError message={errors.description} />
                </div>

                <div className="space-y-4 pt-1 border-t border-[color:var(--border)]">
                    <div>
                        <Label htmlFor="modal-committee-chair">Chairperson (Optional)</Label>
                        <select
                            id="modal-committee-chair"
                            value={data.user_id}
                            onChange={(e) => setData('user_id', e.target.value)}
                            className="w-full mt-1 p-2 text-[14px] bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] focus:outline-none focus:border-[color:var(--primary)] cursor-pointer"
                        >
                            <option value="">-- None (Assign later) --</option>
                            {chairCandidates.map((u) => (
                                <option
                                    key={u.id}
                                    value={u.id}
                                    disabled={String(u.id) === String(data.co_chair_id)}
                                >
                                    {u.label} {String(u.id) === String(data.co_chair_id) ? '(Selected as Co-Chair)' : ''}
                                </option>
                            ))}
                        </select>
                        <InputError message={errors.user_id} />
                    </div>

                    <div>
                        <Label htmlFor="modal-committee-cochair">Co-Chair (Optional)</Label>
                        <select
                            id="modal-committee-cochair"
                            value={data.co_chair_id}
                            onChange={(e) => setData('co_chair_id', e.target.value)}
                            className="w-full mt-1 p-2 text-[14px] bg-[color:var(--soft-surface)] text-[color:var(--text)] border border-[color:var(--border)] rounded-[8px] focus:outline-none focus:border-[color:var(--primary)] cursor-pointer"
                        >
                            <option value="">-- None (Assign later) --</option>
                            {coChairCandidates.map((u) => (
                                <option
                                    key={u.id}
                                    value={u.id}
                                    disabled={String(u.id) === String(data.user_id)}
                                >
                                    {u.label} {String(u.id) === String(data.user_id) ? '(Selected as Chairperson)' : ''}
                                </option>
                            ))}
                        </select>
                        <InputError message={errors.co_chair_id} />
                    </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[color:var(--border)]">
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={onClose}
                        disabled={processing}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        variant="primary"
                        isLoading={processing}
                    >
                        Create committee
                    </Button>
                </div>
            </form>
        </Modal>
    );
}

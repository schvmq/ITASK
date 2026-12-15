import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import axios from 'axios';
import { Card } from '@/Components/Card';
import { Badge } from '@/Components/Badge';
import { Button } from '@/Components/Button';
import { Download, Paperclip, Share2 } from 'lucide-react';
import type { CommitteeTaskEvidenceItem } from './types';

interface FilesTabProps {
    committeeFiles: CommitteeTaskEvidenceItem[];
}

/**
 * Committee Files & Evidence (MOVs) tab with event-wide share toggle.
 */
export default function FilesTab({ committeeFiles }: FilesTabProps) {
    const [togglingShareId, setTogglingShareId] = useState<string | null>(null);
    const [shareFeedback, setShareFeedback] = useState<string | null>(null);

    const handleToggleFileShare = async (file: CommitteeTaskEvidenceItem) => {
        if (!file.can.toggleShare || togglingShareId === file.id) return;
        setTogglingShareId(file.id);
        setShareFeedback(null);
        try {
            const res = await axios.patch(
                file.share_url,
                { is_shared_event_wide: !file.is_shared_event_wide },
                { headers: { Accept: 'application/json' } }
            );
            setShareFeedback(res.data?.message || 'File sharing updated.');
            router.reload({ only: ['committeeFiles', 'tasks'] });
        } catch (err: any) {
            setShareFeedback(err?.response?.data?.message || 'Unable to update file sharing permission.');
        } finally {
            setTogglingShareId(null);
        }
    };

    return (
        <Card padding="none" className="p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[color:var(--border)]">
                <div>
                    <h2 className="text-[0.9375rem] font-bold text-[color:var(--text)]">
                        Committee Files &amp; Evidence (MOVs)
                    </h2>
                    <p className="text-xs text-[color:var(--muted)] mt-0.5">
                        Files uploaded inside this committee’s tasks stay private unless the Committee Chair shares them event-wide.
                    </p>
                </div>
                {shareFeedback && (
                    <span className="text-xs font-medium text-[color:var(--primary)]">
                        {shareFeedback}
                    </span>
                )}
            </div>

            {committeeFiles.length === 0 ? (
                <div className="py-6 px-4 text-center rounded-lg border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)]/40 space-y-1.5">
                    <Paperclip className="w-6 h-6 text-slate-400 dark:text-slate-500 mx-auto" />
                    <p className="text-sm font-semibold text-[color:var(--text)]">No committee files uploaded yet</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        Task evidence / Means of Verification (MOV) files uploaded inside this committee appear here.
                    </p>
                </div>
            ) : (
                <div className="divide-y divide-[color:var(--border)]">
                    {committeeFiles.map((file) => (
                        <div key={file.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                                <div className="w-9 h-9 rounded-[6px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] flex items-center justify-center text-[color:var(--primary)] shrink-0">
                                    <Paperclip className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-sm font-semibold text-[color:var(--text)] truncate">
                                            {file.original_name}
                                        </span>
                                        {file.is_shared_event_wide && (
                                            <Badge variant="accent">Shared Event-Wide</Badge>
                                        )}
                                    </div>
                                    <p className="text-xs text-[color:var(--muted)] mt-0.5">
                                        {file.file_size_formatted} · {file.activity_title} › {file.task_title}
                                        {file.uploader ? ` · By ${file.uploader.name}` : ''}
                                    </p>
                                    {file.remarks && (
                                        <p className="text-[0.6875rem] text-[color:var(--muted)] italic mt-0.5">
                                            {file.remarks}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                                {file.can.toggleShare && (
                                    <Button
                                        type="button"
                                        variant={file.is_shared_event_wide ? 'secondary' : 'outline'}
                                        size="sm"
                                        disabled={togglingShareId === file.id}
                                        onClick={() => handleToggleFileShare(file)}
                                        className="cursor-pointer"
                                    >
                                        <Share2 className="w-3.5 h-3.5 mr-1.5" />
                                        <span>{file.is_shared_event_wide ? 'Make Private' : 'Share Event-Wide'}</span>
                                    </Button>
                                )}
                                <a href={file.download_url} download={file.original_name}>
                                    <Button type="button" variant="outline" size="sm" className="cursor-pointer">
                                        <Download className="w-3.5 h-3.5 mr-1.5" />
                                        <span>Download</span>
                                    </Button>
                                </a>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </Card>
    );
}

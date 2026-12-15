import React, { useMemo, useState } from 'react';
import { Card } from '@/Components/Card';
import { Badge } from '@/Components/Badge';
import { Button } from '@/Components/Button';
import { InputError } from '@/Components/InputError';
import { Pagination } from '@/Components/Pagination';
import { Download, FileText, Paperclip, Upload, X } from 'lucide-react';
import { formatFileSize, type DocumentItem, type SharedCommitteeFileItem } from './types';

interface FilesTabProps {
    allDocuments: DocumentItem[];
    sharedFiles: SharedCommitteeFileItem[];
    canUploadDocument: boolean;
    isInlineAttachingFile: boolean;
    setIsInlineAttachingFile: (open: boolean) => void;
    docData: { document: File | null; original_name: string };
    setDocData: (field: 'document' | 'original_name', value: File | string | null) => void;
    docProcessing: boolean;
    docErrors: { document?: string; original_name?: string };
    onTriggerAttachFile: () => void;
    onOpenFilePicker: () => void;
    onUploadDocumentSubmit: (e: React.FormEvent) => void;
    onCancelAttach: () => void;
}

/**
 * Stacked Event Files and Shared Committee MOVs tab with client-side pagination
 * and inline file upload form.
 */
export default function FilesTab({
    allDocuments,
    sharedFiles,
    canUploadDocument,
    isInlineAttachingFile,
    docData,
    setDocData,
    docProcessing,
    docErrors,
    onTriggerAttachFile,
    onOpenFilePicker,
    onUploadDocumentSubmit,
    onCancelAttach,
}: FilesTabProps) {
    const [filesPage, setFilesPage] = useState(1);
    const [filesPageSize, setFilesPageSize] = useState(5);
    const [sharedFilesPage, setSharedFilesPage] = useState(1);
    const [sharedFilesPageSize, setSharedFilesPageSize] = useState(5);

    const totalFiles = allDocuments.length;
    const totalFilesPages = Math.max(1, Math.ceil(totalFiles / filesPageSize));
    const safeFilesPage = Math.min(filesPage, Math.max(1, totalFilesPages));
    const paginatedDocuments = useMemo(() => {
        const start = (safeFilesPage - 1) * filesPageSize;
        return allDocuments.slice(start, start + filesPageSize);
    }, [allDocuments, safeFilesPage, filesPageSize]);

    const totalSharedFiles = sharedFiles.length;
    const totalSharedFilesPages = Math.max(1, Math.ceil(totalSharedFiles / sharedFilesPageSize));
    const safeSharedFilesPage = Math.min(sharedFilesPage, Math.max(1, totalSharedFilesPages));
    const paginatedSharedFiles = useMemo(() => {
        const start = (safeSharedFilesPage - 1) * sharedFilesPageSize;
        return sharedFiles.slice(start, start + sharedFilesPageSize);
    }, [sharedFiles, safeSharedFilesPage, sharedFilesPageSize]);

    return (
        <div className="space-y-4">
            <Card padding="none" className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[color:var(--border)]">
                    <div className="min-w-0">
                        <h2 className="text-[0.9375rem] font-bold text-[color:var(--text)]">Event files</h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Appointment letters, activity designs, and charters
                        </p>
                    </div>
                    {canUploadDocument && (
                        <Button
                            variant="primary"
                            size="sm"
                            onClick={onTriggerAttachFile}
                            className="shrink-0 cursor-pointer"
                        >
                            <Upload className="w-3.5 h-3.5 mr-1.5" strokeWidth={2} />
                            <span>Attach file</span>
                        </Button>
                    )}
                </div>

                {isInlineAttachingFile && canUploadDocument && (
                    <form
                        onSubmit={onUploadDocumentSubmit}
                        className="rounded-[10px] border-2 border-slate-800 dark:border-slate-400 bg-[color:var(--soft-surface)]/40 p-3 space-y-2"
                    >
                        <div className="flex items-center gap-2">
                            <input
                                type="text"
                                value={docData.original_name}
                                onChange={(e) => setDocData('original_name', e.target.value)}
                                placeholder="Document title..."
                                required
                                className="itask-borderless-input flex-1 min-w-0 bg-transparent text-sm font-semibold text-[color:var(--text)] placeholder:text-slate-400"
                            />
                            <button
                                type="submit"
                                disabled={docProcessing || !docData.document || !docData.original_name.trim()}
                                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
                                    docData.document && docData.original_name.trim() && !docProcessing
                                        ? 'bg-[color:var(--primary)] text-white hover:opacity-90'
                                        : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                                }`}
                            >
                                {docProcessing ? 'Uploading...' : 'Upload ↵'}
                            </button>
                            <button
                                type="button"
                                disabled={docProcessing}
                                onClick={onCancelAttach}
                                aria-label="Cancel file attachment"
                                className="p-1 rounded text-slate-400 hover:text-[color:var(--text)] cursor-pointer shrink-0"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <InputError message={docErrors.original_name} />

                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <button
                                type="button"
                                onClick={onOpenFilePicker}
                                className="inline-flex items-center gap-1.5 font-medium text-[color:var(--primary)] hover:underline cursor-pointer truncate"
                            >
                                <Upload className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">
                                    {docData.document
                                        ? `${docData.document.name} (${formatFileSize(docData.document.size)})`
                                        : 'Choose file (PDF, DOCX, or Image, max 10MB)...'}
                                </span>
                            </button>
                        </div>
                        <InputError message={docErrors.document} />
                    </form>
                )}

                {allDocuments.length === 0 && !isInlineAttachingFile ? (
                    <div className="py-6 px-4 text-center rounded-lg border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)]/40 space-y-2">
                        <FileText className="w-6 h-6 text-slate-400 dark:text-slate-500 mx-auto" />
                        <p className="text-sm font-semibold text-[color:var(--text)]">No documents attached</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Event documents and uploaded files appear here.
                        </p>
                        {canUploadDocument && (
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={onTriggerAttachFile}
                                className="mt-1 cursor-pointer"
                            >
                                Attach first document
                            </Button>
                        )}
                    </div>
                ) : allDocuments.length > 0 ? (
                    <div className="divide-y divide-[color:var(--border)]">
                        {paginatedDocuments.map((doc) => (
                            <div key={doc.id} className="py-2.5 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-8 h-8 rounded-[6px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] flex items-center justify-center text-[color:var(--primary)] shrink-0">
                                        <FileText className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-sm font-semibold text-[color:var(--text)] truncate">
                                            {doc.original_name}
                                        </p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                            {formatFileSize(doc.file_size)} · {doc.uploaded_at || 'upon creation'}
                                        </p>
                                    </div>
                                </div>

                                {doc.download_url && (
                                    <a
                                        href={doc.download_url}
                                        download={doc.original_name}
                                        className="shrink-0"
                                    >
                                        <Button variant="outline" size="sm" className="cursor-pointer">
                                            <Download className="w-3.5 h-3.5" />
                                        </Button>
                                    </a>
                                )}
                            </div>
                        ))}
                    </div>
                ) : null}

                {totalFiles > 0 && (
                    <div className="pt-2.5 border-t border-[color:var(--border)] w-full">
                        <Pagination
                            compact
                            currentPage={safeFilesPage}
                            totalPages={totalFilesPages}
                            totalItems={totalFiles}
                            pageSize={filesPageSize}
                            onPageChange={setFilesPage}
                            onPageSizeChange={(newSize) => {
                                setFilesPageSize(newSize);
                                setFilesPage(1);
                            }}
                            pageSizeOptions={[5, 10, 25]}
                        />
                    </div>
                )}
            </Card>

            <Card padding="none" className="p-4 space-y-3">
                <div className="pb-2.5 border-b border-[color:var(--border)]">
                    <h2 className="text-[0.9375rem] font-bold text-[color:var(--text)]">Shared committee files</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Read-only MOVs shared event-wide by Committee Chairs
                    </p>
                </div>

                {sharedFiles.length === 0 ? (
                    <div className="py-6 px-4 text-center rounded-lg border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)]/40 space-y-1.5">
                        <Paperclip className="w-6 h-6 text-slate-400 dark:text-slate-500 mx-auto" />
                        <p className="text-sm font-semibold text-[color:var(--text)]">No shared committee files</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Files shared event-wide from a committee workspace appear here.
                        </p>
                    </div>
                ) : (
                    <div className="divide-y divide-[color:var(--border)]">
                        {paginatedSharedFiles.map((file) => (
                            <div key={file.id} className="py-2.5 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-8 h-8 rounded-[6px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] flex items-center justify-center text-emerald-600 shrink-0">
                                        <Paperclip className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <p className="text-sm font-semibold text-[color:var(--text)] truncate">
                                                {file.original_name}
                                            </p>
                                            {file.committee_name && (
                                                <Badge variant="soft">{file.committee_name}</Badge>
                                            )}
                                        </div>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                            {file.file_size_formatted || formatFileSize(file.file_size)}
                                            {file.uploader_name ? ` · ${file.uploader_name}` : ''}
                                            {file.shared_at ? ` · ${file.shared_at}` : ''}
                                        </p>
                                        {file.remarks && (
                                            <p className="text-[0.6875rem] text-slate-500 dark:text-slate-400 italic mt-0.5">
                                                {file.remarks}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <a
                                    href={file.download_url}
                                    download={file.original_name}
                                    className="shrink-0"
                                >
                                    <Button variant="outline" size="sm" className="cursor-pointer">
                                        <Download className="w-3.5 h-3.5" />
                                    </Button>
                                </a>
                            </div>
                        ))}
                    </div>
                )}

                {totalSharedFiles > 0 && (
                    <div className="pt-2.5 border-t border-[color:var(--border)] w-full">
                        <Pagination
                            compact
                            currentPage={safeSharedFilesPage}
                            totalPages={totalSharedFilesPages}
                            totalItems={totalSharedFiles}
                            pageSize={sharedFilesPageSize}
                            onPageChange={setSharedFilesPage}
                            onPageSizeChange={(newSize) => {
                                setSharedFilesPageSize(newSize);
                                setSharedFilesPage(1);
                            }}
                            pageSizeOptions={[5, 10, 25]}
                        />
                    </div>
                )}
            </Card>
        </div>
    );
}

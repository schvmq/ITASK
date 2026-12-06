import React, { useRef, useState } from 'react';
import axios from 'axios';
import {
    AlertCircle,
    CheckCircle2,
    FileCheck,
    FileText,
    UploadCloud,
} from 'lucide-react';
import { Button } from '@/Components/Button';
import { CvProfileData } from '@/types/skills';

interface CvUploadCardProps {
    userId?: number;
    initialProfile: CvProfileData;
    ollamaActive: boolean;
}

const MAX_CV_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_CV_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.docx', '.txt'];

/**
 * Standalone Resume / CV upload card for extracting CV skills and credentials.
 */
export function CvUploadCard({
    userId,
    initialProfile,
    ollamaActive,
}: CvUploadCardProps) {
    const [profile, setProfile] = useState<CvProfileData>(initialProfile);
    const [isUploading, setIsUploading] = useState(false);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const inputRef = useRef<HTMLInputElement | null>(null);

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !userId) return;

        const lowerName = file.name.toLowerCase();
        if (!ALLOWED_CV_EXTENSIONS.some((ext) => lowerName.endsWith(ext))) {
            setErrorMessage('Unsupported CV format. Please upload PDF, PNG, JPG, DOCX, or TXT.');
            e.target.value = '';
            return;
        }

        if (file.size > MAX_CV_FILE_BYTES) {
            setErrorMessage('CV file exceeds the 10 MB limit.');
            e.target.value = '';
            return;
        }

        setIsUploading(true);
        setStatusMessage(null);
        setErrorMessage(null);

        const formData = new FormData();
        formData.append('resume', file);

        try {
            const res = await axios.post(`/users/${userId}/resume`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            const uploaded = res.data?.resume ?? res.data;
            setProfile((prev) => ({
                ...prev,
                has_resume: true,
                original_name: uploaded?.original_name ?? file.name,
                extracted_skills: uploaded?.skills ?? uploaded?.extracted_skills ?? [],
                certifications: uploaded?.certifications ?? [],
                experience_summary: uploaded?.experience_summary ?? null,
                eligibility_status: uploaded?.eligibility_status ?? prev.eligibility_status,
            }));
            setStatusMessage(`CV "${file.name}" scanned and attached to your profile.`);
        } catch (err: any) {
            setErrorMessage(
                err.response?.data?.message || 'Unable to process CV upload right now.'
            );
        } finally {
            setIsUploading(false);
            e.target.value = '';
        }
    };

    return (
        <section
            aria-label="Resume / CV Upload"
            className="rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-5 space-y-4"
        >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[color:var(--border)] pb-3">
                <div>
                    <h2 className="text-sm font-bold text-[color:var(--text)]">
                        Resume / CV Attachment (Optional)
                    </h2>
                    <p className="text-[11px] text-[color:var(--muted)]">
                        Upload your CV so committee chairs can review your credentials alongside your 18-skill ratings.
                    </p>
                </div>
                <span className="text-[11px] font-medium text-[color:var(--muted)]">
                    {ollamaActive ? '● AI Screening Ready' : '● Heuristic Matching'}
                </span>
            </div>

            {statusMessage && (
                <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{statusMessage}</span>
                </div>
            )}

            {errorMessage && (
                <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMessage}</span>
                </div>
            )}

            <div className="p-3.5 rounded-lg border border-dashed border-[color:var(--border)] bg-[color:var(--soft-surface)]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                    {profile.has_resume ? (
                        <FileCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : (
                        <FileText className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                    )}
                    <div className="min-w-0">
                        <p className="text-xs font-medium text-[color:var(--text)] truncate">
                            {profile.has_resume
                                ? profile.original_name || 'CV attached'
                                : 'No CV uploaded (18-skill ratings are sufficient)'}
                        </p>
                        <p className="text-[11px] text-[color:var(--muted)]">
                            PDF, DOCX, PNG, JPG, or TXT up to 10 MB
                        </p>
                    </div>
                </div>
                <input
                    ref={inputRef}
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.docx,.txt"
                    onChange={handleFileSelect}
                    className="hidden"
                />
                <Button
                    type="button"
                    variant="secondary"
                    onClick={() => inputRef.current?.click()}
                    disabled={isUploading || !userId}
                    className="shrink-0 self-start sm:self-auto"
                >
                    <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                    {isUploading ? 'Scanning...' : profile.has_resume ? 'Replace CV' : 'Upload CV'}
                </Button>
            </div>

            {profile.has_resume && profile.extracted_skills.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] font-medium text-[color:var(--muted)] mr-1">
                        Extracted CV Skills:
                    </span>
                    {profile.extracted_skills.slice(0, 8).map((skill) => (
                        <span
                            key={skill}
                            className="px-2 py-0.5 rounded-md text-[11px] bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)]"
                        >
                            {skill}
                        </span>
                    ))}
                </div>
            )}
        </section>
    );
}

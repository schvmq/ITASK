import React, { useRef, useState } from 'react';
import axios from 'axios';
import {
    AlertCircle,
    Award,
    CheckCircle2,
    FileCheck,
    FileText,
    UploadCloud,
} from 'lucide-react';
import { Button } from '@/Components/Button';
import { ProfileResumeSummary } from '@/types/skills';
import { GlobalSpinner } from '@/lib/loading';

interface CvUploadCardProps {
    currentUserId?: number;
    profile: ProfileResumeSummary;
    ollamaActive?: boolean;
    onProfileUpdated: (profile: ProfileResumeSummary) => void;
    embedded?: boolean;
}

const MAX_CV_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_CV_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.docx', '.txt'];

/**
 * Standalone or embedded Resume / CV upload section for extracting CV skills and credentials.
 */
export function CvUploadCard({
    currentUserId,
    profile,
    ollamaActive = false,
    onProfileUpdated,
    embedded = false,
}: CvUploadCardProps) {
    const [isUploadingCv, setIsUploadingCv] = useState(false);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const cvInputRef = useRef<HTMLInputElement | null>(null);

    const handleCvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !currentUserId) return;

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

        setIsUploadingCv(true);
        setStatusMessage(null);
        setErrorMessage(null);

        const formData = new FormData();
        formData.append('resume', file);

        try {
            const res = await GlobalSpinner.wrap(
                axios.post(`/users/${currentUserId}/resume`, formData, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                }),
                'Uploading and analyzing CV...'
            );
            const uploaded = res.data?.resume ?? res.data;
            const nextProfile: ProfileResumeSummary = {
                ...profile,
                has_resume: true,
                original_name: uploaded?.original_name ?? file.name,
                extracted_skills:
                    uploaded?.skills ?? uploaded?.extracted_skills ?? profile.extracted_skills ?? [],
                cv_certifications: uploaded?.certifications ?? profile.cv_certifications ?? [],
                experience_summary:
                    uploaded?.experience_summary ?? profile.experience_summary ?? null,
                eligibility_status:
                    uploaded?.eligibility_status ?? profile.eligibility_status ?? null,
            };
            onProfileUpdated(nextProfile);
            setStatusMessage(`CV "${file.name}" uploaded and attached to your profile.`);
        } catch (err: any) {
            setErrorMessage(
                err.response?.data?.message || 'Unable to process CV upload right now.'
            );
        } finally {
            setIsUploadingCv(false);
            e.target.value = '';
        }
    };

    const extractedSkills = profile.extracted_skills ?? [];
    const cvCerts = profile.cv_certifications ?? [];

    return (
        <section
            aria-label="Resume / CV Upload"
            className={
                embedded
                    ? 'pt-4 border-t border-[color:var(--border)] space-y-3'
                    : 'rounded-[12px] border border-[color:var(--border)] bg-[color:var(--card)] p-4 sm:p-5 space-y-3.5'
            }
        >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                    <h2 className="text-sm font-bold text-[color:var(--text)]">
                        Resume / CV Attachment (Optional)
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        Your 18 standardized competency ratings drive deterministic recommendations; a CV adds optional background context.
                    </p>
                </div>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0">
                    {ollamaActive ? 'AI Screening Ready' : 'Heuristic Matching'}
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

            <div className="px-3.5 py-2.5 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--soft-surface)]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                    {profile.has_resume ? (
                        <FileCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                        <FileText className="w-4 h-4 text-[color:var(--muted)] shrink-0" />
                    )}
                    <div className="min-w-0">
                        <p className="text-[0.8125rem] font-medium text-[color:var(--text)] truncate">
                            {profile.has_resume
                                ? profile.original_name || 'CV attached'
                                : 'No CV uploaded (18-skill ratings are sufficient)'}
                        </p>
                        <p className="text-xs text-[color:var(--muted)]">
                            PDF, DOCX, PNG, JPG, or TXT up to 10 MB
                        </p>
                    </div>
                </div>
                <input
                    ref={cvInputRef}
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.docx,.txt"
                    onChange={handleCvUpload}
                    className="hidden"
                />
                <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => cvInputRef.current?.click()}
                    disabled={isUploadingCv || !currentUserId}
                    className="shrink-0 self-start sm:self-auto cursor-pointer"
                >
                    <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                    {isUploadingCv ? 'Uploading...' : profile.has_resume ? 'Replace CV' : 'Upload CV'}
                </Button>
            </div>

            {extractedSkills.length > 0 && (
                <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-[color:var(--muted)] uppercase tracking-wider">
                        Extracted CV Keywords
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                        {extractedSkills.slice(0, 12).map((skill) => (
                            <span
                                key={skill}
                                className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)]"
                            >
                                {skill}
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {cvCerts.length > 0 && (
                <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-[color:var(--muted)] uppercase tracking-wider">
                        Detected Certifications
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                        {cvCerts.slice(0, 6).map((cert) => (
                            <span
                                key={cert}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[color:var(--soft-surface)] border border-[color:var(--border)] text-[color:var(--text)]"
                            >
                                <Award className="w-3 h-3 text-[color:var(--primary)]" />
                                {cert}
                            </span>
                        ))}
                    </div>
                </div>
            )}
        </section>
    );
}

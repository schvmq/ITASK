import React, { useState } from 'react';
import {
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
} from '@/Components/ui/dropdown-menu';
import {
    Archive,
    ArrowRightLeft,
    Check,
    Copy,
    Edit3,
    KeyRound,
    Trash2,
    Upload,
    Users,
} from 'lucide-react';
import type { ProjectData } from './types';

interface ProjectHeaderMenuProps {
    project: ProjectData;
    participantsCount: number;
    isLeader: boolean;
    canCreateCommittee: boolean;
    onTriggerAttachFile: () => void;
    onOpenMembersModal: () => void;
    onOpenTransferModal: () => void;
    onOpenEditModal: () => void;
    onOpenArchiveModal: () => void;
    onOpenDeleteModal: () => void;
}

export default function ProjectHeaderMenu({
    project,
    participantsCount,
    isLeader,
    canCreateCommittee,
    onTriggerAttachFile,
    onOpenMembersModal,
    onOpenTransferModal,
    onOpenEditModal,
    onOpenArchiveModal,
    onOpenDeleteModal,
}: ProjectHeaderMenuProps) {
    const [copiedJoinCode, setCopiedJoinCode] = useState(false);

    return (
        <DropdownMenuContent
            align="end"
            className="w-56 bg-[color:var(--card)] border border-[color:var(--border)] text-[color:var(--text)] shadow-lg"
        >
            {project.join_code && (
                <>
                    <DropdownMenuItem
                        onClick={(e) => {
                            e.preventDefault();
                            navigator.clipboard?.writeText(project.join_code!);
                            setCopiedJoinCode(true);
                            setTimeout(() => setCopiedJoinCode(false), 1800);
                        }}
                        className="text-xs cursor-pointer flex items-center justify-between gap-2"
                    >
                        <span className="inline-flex items-center gap-2 min-w-0">
                            <KeyRound className="w-3.5 h-3.5 text-[color:var(--primary)] shrink-0" />
                            <span className="font-mono font-semibold truncate">{project.join_code}</span>
                        </span>
                        {copiedJoinCode ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : (
                            <Copy className="w-3.5 h-3.5 text-[color:var(--muted)] shrink-0" />
                        )}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator className="bg-[color:var(--border)]" />
                </>
            )}
            {canCreateCommittee && project.can?.uploadDocument && (
                <DropdownMenuItem onClick={onTriggerAttachFile} className="text-xs cursor-pointer">
                    <Upload className="w-3.5 h-3.5 mr-2" />
                    Attach file
                </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={onOpenMembersModal} className="text-xs cursor-pointer">
                <Users className="w-3.5 h-3.5 mr-2" />
                Event Members ({participantsCount})
            </DropdownMenuItem>
            {isLeader && (
                <>
                    <DropdownMenuSeparator className="bg-[color:var(--border)]" />
                    <DropdownMenuItem
                        onClick={onOpenTransferModal}
                        className="text-xs text-blue-600 dark:text-blue-400 cursor-pointer"
                    >
                        <ArrowRightLeft className="w-3.5 h-3.5 mr-2" />
                        Transfer Chairperson
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={onOpenEditModal} className="text-xs cursor-pointer">
                        <Edit3 className="w-3.5 h-3.5 mr-2" />
                        Edit event
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        onClick={onOpenArchiveModal}
                        className="text-xs text-rose-600 dark:text-rose-400 cursor-pointer"
                    >
                        <Archive className="w-3.5 h-3.5 mr-2" />
                        Archive event
                    </DropdownMenuItem>
                    {project.can?.delete && (
                        <DropdownMenuItem
                            onClick={onOpenDeleteModal}
                            className="text-xs text-rose-600 dark:text-rose-400 cursor-pointer"
                        >
                            <Trash2 className="w-3.5 h-3.5 mr-2" />
                            Delete event
                        </DropdownMenuItem>
                    )}
                </>
            )}
        </DropdownMenuContent>
    );
}

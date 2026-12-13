export type PermissionAction =
    | 'view_tabs'
    | 'create_project'
    | 'edit_project'
    | 'delete_project'
    | 'invite_members'
    | 'remove_members'
    | 'create_tasks'
    | 'assign_tasks'
    | 'edit_own_task'
    | 'edit_others_task'
    | 'review_tasks'
    | 'send_messages';

export interface CanResult {
    allowed: boolean;
    reason?: string;
}

export interface UserLike {
    id?: number | string;
    name?: string;
    email?: string;
    is_admin?: boolean;
    primaryRole?: string;
    role?: string;
    userRoles?: string[];
}

function normalizeCanonicalRole(role?: string | null): 'Chairperson' | 'Committee Chair' | 'Co-Chair' | 'Member' | 'System Administrator' {
    const raw = (role || '').trim().toLowerCase();
    if (raw === 'system administrator' || raw === 'admin') return 'System Administrator';
    if (raw === 'chairperson' || raw === 'project leader' || raw === 'overall chair' || raw === 'overall chairperson') {
        return 'Chairperson';
    }
    if (raw === 'committee chair' || raw === 'project staff' || raw === 'project committee') {
        return 'Committee Chair';
    }
    if (raw === 'co-chair' || raw === 'event co-chair' || raw === 'committee co-chair' || raw.includes('co-chair')) {
        return 'Co-Chair';
    }
    return 'Member';
}

/**
 * Centralized authorization check for UI action gating across canonical roles:
 * Chairperson, Committee Chair, Co-Chair, Member, System Administrator.
 */
export function can(
    user: UserLike | null | undefined,
    action: PermissionAction,
    resource?: any
): CanResult {
    if (!user) {
        return { allowed: false, reason: 'You must be signed in to perform this action.' };
    }

    if (user.is_admin) {
        if (action === 'view_tabs') {
            return { allowed: true };
        }
        return {
            allowed: false,
            reason: 'System Administrators manage accounts and system settings only; event operations belong to faculty personnel.',
        };
    }

    const currentRole = normalizeCanonicalRole(user.primaryRole || user.role || 'Member');
    const allNormalized = Array.isArray(user.userRoles)
        ? user.userRoles.map((r) => normalizeCanonicalRole(r))
        : [currentRole];
    const hasChairRole = currentRole === 'Chairperson' || allNormalized.includes('Chairperson');
    const isCommitteeChair = currentRole === 'Committee Chair' || allNormalized.includes('Committee Chair');
    const isCoChair = currentRole === 'Co-Chair';

    switch (action) {
        case 'view_tabs':
            return { allowed: true };

        case 'create_project':
            return { allowed: true };

        case 'edit_project':
        case 'delete_project': {
            if (hasChairRole) {
                if (resource && resource.created_by && Number(resource.created_by) !== Number(user.id)) {
                    return { allowed: false, reason: 'Only the event Chairperson can manage this event.' };
                }
                return { allowed: true };
            }
            return {
                allowed: false,
                reason: 'Only the Event Chairperson can modify or delete events.',
            };
        }

        case 'invite_members':
        case 'remove_members': {
            if (hasChairRole || isCommitteeChair) {
                return { allowed: true };
            }
            return {
                allowed: false,
                reason: 'Only the Event Chairperson or owning Committee Chair can manage committee membership.',
            };
        }

        case 'create_tasks':
        case 'review_tasks': {
            if (isCommitteeChair) {
                return { allowed: true };
            }
            if (isCoChair) {
                return {
                    allowed: false,
                    reason: 'Committee Co-Chairs assist with task assignment and progress follow-ups; only the owning Committee Chair creates or reviews tasks.',
                };
            }
            if (hasChairRole) {
                return {
                    allowed: false,
                    reason: 'Committee Chairs create and review tasks inside their committee.',
                };
            }
            return {
                allowed: false,
                reason: 'Only the owning Committee Chair can create or review committee tasks.',
            };
        }

        case 'assign_tasks': {
            if (isCommitteeChair || isCoChair) {
                return { allowed: true };
            }
            if (hasChairRole) {
                return {
                    allowed: false,
                    reason: 'Committee Chairs and Committee Co-Chairs manage task assignment inside their committee.',
                };
            }
            return {
                allowed: false,
                reason: 'Only the owning Committee Chair or Committee Co-Chair can assign committee tasks.',
            };
        }

        case 'edit_own_task':
            return { allowed: true };

        case 'edit_others_task': {
            if (isCommitteeChair) {
                return { allowed: true };
            }
            return {
                allowed: false,
                reason: 'Only the owning Committee Chair can modify another member’s task.',
            };
        }

        case 'send_messages':
            return { allowed: true };

        default:
            return { allowed: true };
    }
}

<?php

namespace App\Services\Authorization;

class RoleRegistry
{
    public const ROLE_CHAIRPERSON = 'Chairperson';
    public const ROLE_COMMITTEE_CHAIR = 'Committee Chair';
    public const ROLE_CO_CHAIR = 'Co-Chair';
    public const ROLE_MEMBER = 'Member';
    public const ROLE_SYSTEM_ADMIN = 'System Administrator';

    // Legacy constant names preserved as aliases pointing to canonical values
    public const ROLE_PROJECT_LEADER = self::ROLE_CHAIRPERSON;
    public const ROLE_PROJECT_COMMITTEE = self::ROLE_COMMITTEE_CHAIR;
    public const ROLE_COMMITTEE_STAFF = self::ROLE_MEMBER;
    public const ROLE_PROJECT_STAFF = self::ROLE_COMMITTEE_CHAIR;
    public const ROLE_PROJECT_MEMBER = self::ROLE_MEMBER;

    public const PROJECT_ROLES = [
        self::ROLE_CHAIRPERSON,
        self::ROLE_COMMITTEE_CHAIR,
        self::ROLE_MEMBER,
    ];

    /**
     * Normalize legacy or UI role labels to canonical stored role strings.
     */
    public static function normalizeRole(?string $role): ?string
    {
        if ($role === null) {
            return null;
        }

        return match (trim($role)) {
            'Project Leader', 'Overall Chair', 'Chairperson' => self::ROLE_CHAIRPERSON,
            'Project Committee', 'Project Staff', 'Committee Chair', 'Committee Chairperson' => self::ROLE_COMMITTEE_CHAIR,
            'Co-Chair', 'Co-Chairperson', 'Event Co-Chair', 'Committee Co-Chair' => self::ROLE_CO_CHAIR,
            'Committee Staff', 'Project Member', 'Member' => self::ROLE_MEMBER,
            'System Administrator' => self::ROLE_SYSTEM_ADMIN,
            '' => null,
            default => $role,
        };
    }

    /**
     * Check if a role string is a valid assignable project role.
     */
    public static function isValidProjectRole(?string $role): bool
    {
        return in_array(self::normalizeRole($role), self::PROJECT_ROLES, true);
    }
}

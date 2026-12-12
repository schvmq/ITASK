import React from 'react';
import {
    SkillsEligibilityWorkspace,
    UnifiedSkillsEligibilityProps,
} from '@/Components/Profile/SkillsEligibilityWorkspace';

export default function ProfileSettingsPage(props: UnifiedSkillsEligibilityProps) {
    return <SkillsEligibilityWorkspace defaultTab="account" {...props} />;
}

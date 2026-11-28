import React from 'react';
import {
    SkillsEligibilityWorkspace,
    UnifiedSkillsEligibilityProps,
} from '@/Components/Profile/SkillsEligibilityWorkspace';

export default function EligibilityProfile(props: UnifiedSkillsEligibilityProps) {
    return <SkillsEligibilityWorkspace {...props} defaultTab="skills" />;
}

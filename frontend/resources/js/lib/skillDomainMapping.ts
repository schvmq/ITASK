import { SkillCategoryItem } from '@/types/skills';

/**
 * Maps each of the 6 eligibility competency domains to the standardized
 * skill codes in `StandardizedSkillsSeeder` that inform it.
 */
export const DOMAIN_TO_SKILL_CODES: Record<string, string[]> = {
    quality_assurance: [
        'criteria_and_evidence_review',
        'supporting_document_compilation_and_organization',
    ],
    documentation_secretariat: [
        'report_writing',
        'document_editing_and_formatting',
        'data_tabulation_and_summary',
        'official_correspondence',
        'meeting_minutes',
    ],
    logistics_operations: [
        'event_and_activity_planning',
        'logistics_arrangement',
        'external_and_office_coordination',
    ],
    leadership_facilitation: [
        'event_and_activity_planning',
        'external_and_office_coordination',
        'presenting_and_responding_to_queries',
        'program_hosting',
    ],
    media_creative: [
        'publicity_and_information_dissemination',
        'graphic_design_and_layout',
        'event_photography',
        'video_recording',
        'video_editing',
    ],
    technical_engineering: [
        'event_technical_support',
        'data_tabulation_and_summary',
    ],
};

/**
 * Converts the user's 0–4 standardized skill ratings into the 1–5 competency
 * domain ratings expected by `MemberResume` / `OllamaResumeScreeningService`.
 */
export function deriveDomainRatingsFromSkills(
    categories: SkillCategoryItem[],
    ratingsMap: Record<number, number | null>,
    fallbackSaved?: Record<string, number>
): Record<string, number> {
    const codeToRating = new Map<string, number>();

    for (const category of categories) {
        for (const skill of category.skills) {
            const val = ratingsMap[skill.id];
            if (typeof val === 'number' && !Number.isNaN(val)) {
                codeToRating.set(skill.code, val);
            }
        }
    }

    const derived: Record<string, number> = {};

    for (const [domainSlug, skillCodes] of Object.entries(DOMAIN_TO_SKILL_CODES)) {
        const values = skillCodes
            .map((code) => codeToRating.get(code))
            .filter((v): v is number => typeof v === 'number');

        if (values.length > 0) {
            const avg = values.reduce((sum, v) => sum + v, 0) / values.length;
            // Convert 0..4 skill scale to 1..5 eligibility domain scale
            derived[domainSlug] = Math.min(5, Math.max(1, Math.round(avg) + 1));
        } else {
            const prev = fallbackSaved?.[domainSlug];
            derived[domainSlug] =
                typeof prev === 'number' && prev >= 1 && prev <= 5 ? Math.round(prev) : 3;
        }
    }

    return derived;
}

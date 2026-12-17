<?php

namespace App\Services\Skills;

use App\Models\Skill;
use App\Models\SkillCategory;
use App\Models\User;
use App\Models\UserSkillRating;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class SkillProfileService
{
    /**
     * Retrieve the standardized catalog along with the user's current ratings and completion status.
     */
    public function getProfileData(User $user): array
    {
        $categories = SkillCategory::with(['skills' => fn ($q) => $q->orderBy('display_order')])
            ->orderBy('display_order')
            ->get();

        $userRatings = $user->skillRatings->keyBy('skill_id');
        $totalSkills = Skill::count();
        $isCatalogValid = ($totalSkills === 18);
        $ratedCount = UserSkillRating::where('user_id', $user->id)
            ->whereIn('skill_id', Skill::select('id'))
            ->count();

        $formattedCategories = $categories->map(function (SkillCategory $category) use ($userRatings) {
            return [
                'id' => $category->id,
                'name' => $category->name,
                'display_order' => $category->display_order,
                'skills' => $category->skills->map(function (Skill $skill) use ($userRatings) {
                    $userRating = $userRatings->get($skill->id);
                    return [
                        'id' => $skill->id,
                        'category_id' => $skill->category_id,
                        'code' => $skill->code,
                        'name' => $skill->name,
                        'statement' => $skill->statement,
                        'display_order' => $skill->display_order,
                        'user_rating' => $userRating !== null ? (int) $userRating->rating : null,
                    ];
                })->values()->all(),
            ];
        })->values()->all();

        $isCompleted = ($isCatalogValid && $ratedCount >= 18);

        return [
            'categories' => $formattedCategories,
            'total_skills' => $totalSkills,
            'rated_count' => $ratedCount,
            'is_completed' => $isCompleted,
            'is_acknowledged' => $user->hasAcknowledgedSkillOnboarding(),
            'skill_onboarding_acknowledged_at' => $user->skill_onboarding_acknowledged_at?->toIso8601String(),
            'skill_assessment_completed_at' => $user->skill_assessment_completed_at?->toIso8601String(),
        ];
    }

    /**
     * Update user skill ratings partially or fully and recalculate completion status.
     *
     * @param User $user
     * @param array $ratings Array of items: ['skill_id' => int, 'rating' => ?int]
     * @return array Updated profile data summary
     */
    public function updateRatings(User $user, array $ratings): array
    {
        return DB::transaction(function () use ($user, $ratings) {
            // Lock user record for update to prevent concurrent race conditions
            $lockedUser = User::where('id', $user->id)->lockForUpdate()->first();

            foreach ($ratings as $item) {
                $skillId = (int) $item['skill_id'];
                $ratingValue = $item['rating'] ?? null;

                if ($ratingValue === null) {
                    // Explicitly clearing a rating back to Unrated
                    UserSkillRating::where('user_id', $lockedUser->id)
                        ->where('skill_id', $skillId)
                        ->delete();
                } else {
                    // Rating between 0 and 4
                    UserSkillRating::updateOrCreate(
                        [
                            'user_id' => $lockedUser->id,
                            'skill_id' => $skillId,
                        ],
                        [
                            'rating' => (int) $ratingValue,
                        ]
                    );
                }
            }

            // Standardized catalog must contain exactly 18 skills to be complete
            $totalSkills = Skill::count();
            $hasCompleteCatalog = ($totalSkills === 18);

            // Count persisted ratings that belong to valid standardized skills
            $validRatedCount = UserSkillRating::where('user_id', $lockedUser->id)
                ->whereIn('skill_id', Skill::select('id'))
                ->count();

            $isNowComplete = ($hasCompleteCatalog && $validRatedCount === 18);
            $now = now();
            $userUpdates = [];

            // Maintain onboarding acknowledgement if not set
            if ($lockedUser->skill_onboarding_acknowledged_at === null) {
                $userUpdates['skill_onboarding_acknowledged_at'] = $now;
            }

            if ($isNowComplete) {
                // When an incomplete assessment becomes complete, set timestamp.
                // When an already complete assessment remains complete, PRESERVE existing timestamp.
                if ($lockedUser->skill_assessment_completed_at === null) {
                    $userUpdates['skill_assessment_completed_at'] = $now;
                }
            } else {
                // When a rating is cleared and the assessment becomes incomplete, reset timestamp to null.
                if ($lockedUser->skill_assessment_completed_at !== null) {
                    $userUpdates['skill_assessment_completed_at'] = null;
                }
            }

            if (!empty($userUpdates)) {
                $lockedUser->forceFill($userUpdates)->save();
            }

            $user->refresh();

            return $this->getProfileData($lockedUser);
        });
    }

    /**
     * Acknowledge onboarding (e.g. Complete Later), saving any submitted ratings.
     */
    public function acknowledgeOnboarding(User $user, ?array $pendingRatings = null): array
    {
        return DB::transaction(function () use ($user, $pendingRatings) {
            $lockedUser = User::where('id', $user->id)->lockForUpdate()->first();

            if (!empty($pendingRatings)) {
                $this->updateRatings($lockedUser, $pendingRatings);
            }

            if ($lockedUser->skill_onboarding_acknowledged_at === null) {
                $lockedUser->forceFill(['skill_onboarding_acknowledged_at' => now()])->save();
            }

            $user->refresh();

            return $this->getProfileData($lockedUser);
        });
    }

    /**
     * Ensure every existing non-admin user holds baseline proficiency ratings across all 18 standardized skills
     * while preserving already-submitted individual ratings and differentiating primary competency strengths.
     *
     * @param  bool  $rebalance  When true, refreshes non-admin user profiles with evenly distributed domain archetypes.
     * @return array{users_processed: int, users_updated: int, ratings_created: int}
     */
    public function backfillMissingUserSkills(bool $rebalance = false): array
    {
        $skills = Skill::query()->orderBy('display_order')->get();
        if ($skills->isEmpty()) {
            return [
                'users_processed' => 0,
                'users_updated' => 0,
                'ratings_created' => 0,
            ];
        }

        $archetypes = [
            'documentation_lead' => [
                'criteria_and_evidence_review' => 4,
                'supporting_document_compilation_and_organization' => 4,
                'report_writing' => 4,
                'document_editing_and_formatting' => 4,
                'data_tabulation_and_summary' => 3,
                'official_correspondence' => 4,
                'meeting_minutes' => 4,
                'event_and_activity_planning' => 2,
                'logistics_arrangement' => 2,
                'external_and_office_coordination' => 3,
                'presenting_and_responding_to_queries' => 3,
                'program_hosting' => 2,
                'publicity_and_information_dissemination' => 2,
                'graphic_design_and_layout' => 2,
                'event_photography' => 1,
                'video_recording' => 1,
                'video_editing' => 1,
                'event_technical_support' => 2,
            ],
            'logistics_lead' => [
                'criteria_and_evidence_review' => 2,
                'supporting_document_compilation_and_organization' => 2,
                'report_writing' => 2,
                'document_editing_and_formatting' => 2,
                'data_tabulation_and_summary' => 3,
                'official_correspondence' => 3,
                'meeting_minutes' => 2,
                'event_and_activity_planning' => 4,
                'logistics_arrangement' => 4,
                'external_and_office_coordination' => 4,
                'presenting_and_responding_to_queries' => 3,
                'program_hosting' => 3,
                'publicity_and_information_dissemination' => 3,
                'graphic_design_and_layout' => 2,
                'event_photography' => 2,
                'video_recording' => 2,
                'video_editing' => 1,
                'event_technical_support' => 3,
            ],
            'accreditation_lead' => [
                'criteria_and_evidence_review' => 4,
                'supporting_document_compilation_and_organization' => 4,
                'report_writing' => 4,
                'document_editing_and_formatting' => 3,
                'data_tabulation_and_summary' => 4,
                'official_correspondence' => 3,
                'meeting_minutes' => 3,
                'event_and_activity_planning' => 3,
                'logistics_arrangement' => 2,
                'external_and_office_coordination' => 4,
                'presenting_and_responding_to_queries' => 4,
                'program_hosting' => 2,
                'publicity_and_information_dissemination' => 2,
                'graphic_design_and_layout' => 2,
                'event_photography' => 1,
                'video_recording' => 1,
                'video_editing' => 1,
                'event_technical_support' => 2,
            ],
            'media_lead' => [
                'criteria_and_evidence_review' => 2,
                'supporting_document_compilation_and_organization' => 2,
                'report_writing' => 2,
                'document_editing_and_formatting' => 3,
                'data_tabulation_and_summary' => 2,
                'official_correspondence' => 2,
                'meeting_minutes' => 2,
                'event_and_activity_planning' => 3,
                'logistics_arrangement' => 2,
                'external_and_office_coordination' => 2,
                'presenting_and_responding_to_queries' => 3,
                'program_hosting' => 3,
                'publicity_and_information_dissemination' => 4,
                'graphic_design_and_layout' => 4,
                'event_photography' => 4,
                'video_recording' => 4,
                'video_editing' => 4,
                'event_technical_support' => 3,
            ],
            'technical_lead' => [
                'criteria_and_evidence_review' => 3,
                'supporting_document_compilation_and_organization' => 2,
                'report_writing' => 3,
                'document_editing_and_formatting' => 2,
                'data_tabulation_and_summary' => 4,
                'official_correspondence' => 2,
                'meeting_minutes' => 2,
                'event_and_activity_planning' => 3,
                'logistics_arrangement' => 3,
                'external_and_office_coordination' => 3,
                'presenting_and_responding_to_queries' => 4,
                'program_hosting' => 2,
                'publicity_and_information_dissemination' => 2,
                'graphic_design_and_layout' => 3,
                'event_photography' => 2,
                'video_recording' => 3,
                'video_editing' => 3,
                'event_technical_support' => 4,
            ],
            'hosting_outreach_lead' => [
                'criteria_and_evidence_review' => 2,
                'supporting_document_compilation_and_organization' => 2,
                'report_writing' => 3,
                'document_editing_and_formatting' => 3,
                'data_tabulation_and_summary' => 2,
                'official_correspondence' => 4,
                'meeting_minutes' => 3,
                'event_and_activity_planning' => 4,
                'logistics_arrangement' => 3,
                'external_and_office_coordination' => 4,
                'presenting_and_responding_to_queries' => 4,
                'program_hosting' => 4,
                'publicity_and_information_dissemination' => 4,
                'graphic_design_and_layout' => 2,
                'event_photography' => 2,
                'video_recording' => 2,
                'video_editing' => 2,
                'event_technical_support' => 2,
            ],
        ];
        $archetypeKeys = array_keys($archetypes);

        $users = User::query()
            ->where('is_admin', false)
            ->orderBy('id')
            ->get();

        $usersUpdated = 0;
        $ratingsCreated = 0;
        $skillIds = $skills->pluck('id')->all();

        DB::transaction(function () use ($users, $skills, $skillIds, $archetypes, $archetypeKeys, $rebalance, &$usersUpdated, &$ratingsCreated) {
            foreach ($users as $index => $user) {
                $existingSkillIds = UserSkillRating::where('user_id', $user->id)
                    ->whereIn('skill_id', $skillIds)
                    ->pluck('skill_id')
                    ->all();

                $missingSkills = $rebalance ? $skills : $skills->whereNotIn('id', $existingSkillIds);
                $contextText = strtolower(trim(($user->position_title ?? '') . ' ' . ($user->department ?? '')));

                $archetypeKey = $archetypeKeys[$index % count($archetypeKeys)];
                if (str_contains($contextText, 'logistics') || str_contains($contextText, 'operations') || str_contains($contextText, 'venue')) {
                    $archetypeKey = 'logistics_lead';
                } elseif (str_contains($contextText, 'media') || str_contains($contextText, 'creative') || str_contains($contextText, 'design')) {
                    $archetypeKey = 'media_lead';
                } elseif (str_contains($contextText, 'documentation') || str_contains($contextText, 'secretariat')) {
                    $archetypeKey = 'documentation_lead';
                } elseif (str_contains($contextText, 'information systems') || str_contains($contextText, 'technical') || str_contains($contextText, 'engr')) {
                    $archetypeKey = 'technical_lead';
                } elseif (str_contains($contextText, 'host') || str_contains($contextText, 'outreach') || str_contains($contextText, 'external')) {
                    $archetypeKey = 'hosting_outreach_lead';
                } elseif (str_contains($contextText, 'accreditation') || str_contains($contextText, 'quality') || str_contains($contextText, 'dean')) {
                    $archetypeKey = 'accreditation_lead';
                }

                $weights = $archetypes[$archetypeKey];
                $touchedUser = false;

                foreach ($missingSkills as $skill) {
                    $baseRating = max(1, (int) ($weights[$skill->code] ?? 2));
                    if ($rebalance) {
                        UserSkillRating::updateOrCreate(
                            ['user_id' => $user->id, 'skill_id' => $skill->id],
                            ['rating' => $baseRating]
                        );
                    } else {
                        UserSkillRating::firstOrCreate(
                            ['user_id' => $user->id, 'skill_id' => $skill->id],
                            ['rating' => $baseRating]
                        );
                    }
                    $ratingsCreated++;
                    $touchedUser = true;
                }

                $now = now();
                $updates = [];
                if ($user->skill_onboarding_acknowledged_at === null) {
                    $updates['skill_onboarding_acknowledged_at'] = $now;
                }
                if ($skills->count() === 18 && $user->skill_assessment_completed_at === null) {
                    $updates['skill_assessment_completed_at'] = $now;
                }

                if (! empty($updates)) {
                    $user->forceFill($updates)->save();
                    $touchedUser = true;
                }

                if ($touchedUser) {
                    $usersUpdated++;
                }
            }
        });

        return [
            'users_processed' => $users->count(),
            'users_updated' => $usersUpdated,
            'ratings_created' => $ratingsCreated,
        ];
    }

    /**
     * Retrieve the standardized 18-skill catalog for requirement pickers.
     *
     * @return array<int, array<string, mixed>>
     */
    public function getSkillCatalog(): array
    {
        $cached = Cache::get('skill_catalog_v1');
        if (is_array($cached) && ! empty($cached)) {
            return $cached;
        }

        $catalog = Skill::with('category:id,name')
            ->orderBy('display_order')
            ->get()
            ->map(fn (Skill $s) => [
                'id' => (int) $s->id,
                'code' => $s->code,
                'name' => $s->name,
                'statement' => $s->statement,
                'category_name' => $s->category?->name ?? 'General',
            ])
            ->values()
            ->all();

        if (! empty($catalog)) {
            Cache::put('skill_catalog_v1', $catalog, 3600);
        }

        return $catalog;
    }

    /**
     * Retrieve the skill catalog grouped by category for frontend pickers (cached for 1 hour).
     *
     * @return array<int, array{id: int, name: string, skills: array<int, array{id: int, code: string, name: string, statement: ?string}>}>
     */
    public function getCatalogForPicker(): array
    {
        return Cache::remember('skill_catalog_picker_v1', 3600, function () {
            return SkillCategory::with(['skills' => fn ($q) => $q->orderBy('display_order')])
                ->orderBy('display_order')
                ->get()
                ->map(fn (SkillCategory $cat) => [
                    'id' => $cat->id,
                    'name' => $cat->name,
                    'skills' => $cat->skills->map(fn (Skill $skill) => [
                        'id' => $skill->id,
                        'code' => $skill->code,
                        'name' => $skill->name,
                        'statement' => $skill->statement,
                    ])->values()->all(),
                ])
                ->values()
                ->all();
        });
    }

    /**
     * Replace explicit skill requirements for a deliverable (Activity).
     *
     * @param array<int|string> $skillIds
     */
    public function syncDeliverableSkillRequirements(\App\Models\Activity $activity, array $skillIds, int $minimumRating = 2): void
    {
        $cleanIds = array_values(array_unique(array_filter(array_map('intval', $skillIds), fn ($id) => $id > 0)));
        DB::transaction(function () use ($activity, $cleanIds, $minimumRating) {
            \App\Models\DeliverableSkillRequirement::where('activity_id', $activity->id)->delete();
            foreach ($cleanIds as $skillId) {
                \App\Models\DeliverableSkillRequirement::create([
                    'activity_id' => $activity->id,
                    'skill_id' => $skillId,
                    'minimum_rating' => max(1, min(4, $minimumRating)),
                ]);
            }
        });
    }

    /**
     * Replace explicit skill requirements for a task.
     *
     * @param array<int|string> $skillIds
     */
    public function syncTaskSkillRequirements(\App\Models\Task $task, array $skillIds, int $minimumRating = 2): void
    {
        $cleanIds = array_values(array_unique(array_filter(array_map('intval', $skillIds), fn ($id) => $id > 0)));
        DB::transaction(function () use ($task, $cleanIds, $minimumRating) {
            \App\Models\TaskSkillRequirement::where('task_id', $task->id)->delete();
            foreach ($cleanIds as $skillId) {
                \App\Models\TaskSkillRequirement::create([
                    'task_id' => $task->id,
                    'skill_id' => $skillId,
                    'minimum_rating' => max(1, min(4, $minimumRating)),
                ]);
            }
        });
    }
}

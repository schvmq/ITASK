<?php

namespace App\Console\Commands;

use App\Models\Skill;
use App\Services\Skills\SkillProfileService;
use Database\Seeders\StandardizedSkillsSeeder;
use Illuminate\Console\Command;

class BackfillUserEligibilitySkillsCommand extends Command
{
    /**
     * The name and signature of the console command.
     */
    protected $signature = 'skills:backfill-existing {--rebalance : Rebalance existing non-admin users across diverse default skill archetypes}';

    /**
     * The console command description.
     */
    protected $description = 'Apply all 18 standardized eligibility skills to every existing non-admin user missing ratings.';

    public function handle(SkillProfileService $profileService): int
    {
        if (Skill::count() < 18) {
            $this->call(StandardizedSkillsSeeder::class);
        }

        $result = $profileService->backfillMissingUserSkills((bool) $this->option('rebalance'));

        $this->info(sprintf(
            'Processed %d users, updated %d accounts, created %d standardized skill ratings.',
            $result['users_processed'],
            $result['users_updated'],
            $result['ratings_created']
        ));

        return self::SUCCESS;
    }
}

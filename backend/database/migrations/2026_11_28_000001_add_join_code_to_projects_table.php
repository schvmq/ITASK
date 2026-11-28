<?php

use App\Models\Project;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->string('join_code', 16)->nullable()->unique()->after('status');
        });

        // Backfill existing projects (including soft-deleted) with unique join codes
        $existingIds = DB::table('projects')->whereNull('join_code')->pluck('id');
        foreach ($existingIds as $id) {
            DB::table('projects')
                ->where('id', $id)
                ->update(['join_code' => Project::generateUniqueJoinCode()]);
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->dropUnique(['join_code']);
            $table->dropColumn('join_code');
        });
    }
};

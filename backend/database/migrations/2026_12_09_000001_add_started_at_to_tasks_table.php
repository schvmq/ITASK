<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('tasks') && ! Schema::hasColumn('tasks', 'started_at')) {
            Schema::table('tasks', function (Blueprint $table) {
                $table->timestamp('started_at')->nullable()->after('status');
            });

            DB::table('tasks')
                ->whereNull('started_at')
                ->where('status', '!=', 'To Do')
                ->update([
                    'started_at' => DB::raw('COALESCE(updated_at, created_at)'),
                ]);
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('tasks') && Schema::hasColumn('tasks', 'started_at')) {
            Schema::table('tasks', function (Blueprint $table) {
                $table->dropColumn('started_at');
            });
        }
    }
};

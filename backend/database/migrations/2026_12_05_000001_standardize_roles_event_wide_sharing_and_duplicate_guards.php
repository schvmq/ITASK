<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private function normalizeValue(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $collapsed = preg_replace('/\s+/u', ' ', trim($value));
        $normalized = mb_strtolower($collapsed ?? '');

        return $normalized === '' ? null : $normalized;
    }

    public function up(): void
    {
        // 1. Projects normalization & S.O. number columns + active partial unique constraints
        Schema::table('projects', function (Blueprint $table) {
            if (! Schema::hasColumn('projects', 'normalized_title')) {
                $table->string('normalized_title', 255)->nullable()->after('title');
            }
            if (! Schema::hasColumn('projects', 'so_number')) {
                $table->string('so_number', 120)->nullable()->after('normalized_title');
            }
            if (! Schema::hasColumn('projects', 'normalized_so_number')) {
                $table->string('normalized_so_number', 120)->nullable()->after('so_number');
            }
        });

        $seenActiveTitles = [];
        DB::table('projects')
            ->orderBy('id')
            ->get(['id', 'title', 'status', 'deleted_at', 'so_number'])
            ->each(function ($row) use (&$seenActiveTitles) {
                $normalizedTitle = $this->normalizeValue($row->title) ?? ('event-' . $row->id);
                $isActive = $row->deleted_at === null && $row->status !== 'Archived';

                if ($isActive) {
                    if (isset($seenActiveTitles[$normalizedTitle])) {
                        $normalizedTitle .= ' #' . $row->id;
                    }
                    $seenActiveTitles[$normalizedTitle] = true;
                }

                DB::table('projects')
                    ->where('id', $row->id)
                    ->update([
                        'normalized_title' => $normalizedTitle,
                        'normalized_so_number' => $this->normalizeValue($row->so_number),
                    ]);
            });

        if (Schema::getConnection()->getDriverName() === 'pgsql') {
            DB::statement(
                "CREATE UNIQUE INDEX IF NOT EXISTS projects_active_normalized_title_unique ON projects (normalized_title) WHERE deleted_at IS NULL AND status <> 'Archived'"
            );
            DB::statement(
                "CREATE UNIQUE INDEX IF NOT EXISTS projects_active_normalized_so_unique ON projects (normalized_so_number) WHERE normalized_so_number IS NOT NULL AND deleted_at IS NULL AND status <> 'Archived'"
            );
        }

        // 2. Tasks normalized_title column & committee/activity lookup index
        Schema::table('tasks', function (Blueprint $table) {
            if (! Schema::hasColumn('tasks', 'normalized_title')) {
                $table->string('normalized_title', 255)->nullable()->after('title');
            }
            $table->index(['activity_id', 'normalized_title'], 'tasks_activity_normalized_title_idx');
        });

        DB::table('tasks')
            ->orderBy('id')
            ->get(['id', 'title'])
            ->each(function ($row) {
                DB::table('tasks')
                    ->where('id', $row->id)
                    ->update([
                        'normalized_title' => $this->normalizeValue($row->title),
                    ]);
            });

        // 3. Task evidences event-wide sharing columns
        Schema::table('task_evidences', function (Blueprint $table) {
            if (! Schema::hasColumn('task_evidences', 'is_shared_event_wide')) {
                $table->boolean('is_shared_event_wide')->default(false)->after('remarks');
                $table->foreignId('shared_by')->nullable()->after('is_shared_event_wide')->constrained('users')->nullOnDelete();
                $table->timestamp('shared_at')->nullable()->after('shared_by');
                $table->index('is_shared_event_wide', 'task_evidences_shared_idx');
            }
        });

        // 4. Backfill canonical role names in project_role_assignments
        DB::table('project_role_assignments')->where('role', 'Project Leader')->update(['role' => 'Chairperson']);
        DB::table('project_role_assignments')->whereIn('role', ['Project Committee', 'Project Staff'])->update(['role' => 'Committee Chair']);
        DB::table('project_role_assignments')->whereIn('role', ['Committee Staff', 'Project Member'])->update(['role' => 'Member']);
    }

    public function down(): void
    {
        DB::table('project_role_assignments')->where('role', 'Chairperson')->update(['role' => 'Project Leader']);
        DB::table('project_role_assignments')->where('role', 'Committee Chair')->update(['role' => 'Project Staff']);
        DB::table('project_role_assignments')->where('role', 'Member')->update(['role' => 'Project Member']);

        if (Schema::getConnection()->getDriverName() === 'pgsql') {
            DB::statement('DROP INDEX IF EXISTS projects_active_normalized_title_unique');
            DB::statement('DROP INDEX IF EXISTS projects_active_normalized_so_unique');
        }

        Schema::table('task_evidences', function (Blueprint $table) {
            if (Schema::hasColumn('task_evidences', 'is_shared_event_wide')) {
                $table->dropIndex('task_evidences_shared_idx');
                $table->dropForeign(['shared_by']);
                $table->dropColumn(['is_shared_event_wide', 'shared_by', 'shared_at']);
            }
        });

        Schema::table('tasks', function (Blueprint $table) {
            if (Schema::hasColumn('tasks', 'normalized_title')) {
                $table->dropIndex('tasks_activity_normalized_title_idx');
                $table->dropColumn('normalized_title');
            }
        });

        Schema::table('projects', function (Blueprint $table) {
            foreach (['normalized_title', 'so_number', 'normalized_so_number'] as $col) {
                if (Schema::hasColumn('projects', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};

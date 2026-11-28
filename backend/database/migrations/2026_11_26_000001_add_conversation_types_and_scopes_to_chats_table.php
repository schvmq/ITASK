<?php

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
        // 1. Ensure committees has a unique constraint on (project_id, id) for composite foreign key referencing
        $hasCommitteeCompositeUnique = DB::select(
            "SELECT 1 FROM pg_constraint WHERE conname = 'committees_project_id_id_unique'"
        );
        if (empty($hasCommitteeCompositeUnique)) {
            DB::statement('ALTER TABLE committees ADD CONSTRAINT committees_project_id_id_unique UNIQUE (project_id, id)');
        }

        // 2. Add columns to chats table and adjust indexes
        Schema::table('chats', function (Blueprint $table) {
            $table->string('type', 20)->default('event')->after('project_id');
            $table->unsignedBigInteger('committee_id')->nullable()->after('type');
            $table->unsignedBigInteger('direct_user1_id')->nullable()->after('committee_id');
            $table->unsignedBigInteger('direct_user2_id')->nullable()->after('direct_user1_id');

            // Drop the old global unique constraint on project_id
            $table->dropUnique('chats_project_id_unique');

            // Foreign keys with RESTRICT to prevent accidental hard deletion of active entities while chats exist
            $table->foreign('direct_user1_id', 'chats_direct_user1_id_foreign')
                ->references('id')
                ->on('users')
                ->onDelete('restrict');

            $table->foreign('direct_user2_id', 'chats_direct_user2_id_foreign')
                ->references('id')
                ->on('users')
                ->onDelete('restrict');
        });

        // 3. Composite foreign key guaranteeing committee strictly belongs to the chat's project
        DB::statement('ALTER TABLE chats ADD CONSTRAINT chats_project_committee_foreign FOREIGN KEY (project_id, committee_id) REFERENCES committees (project_id, id) ON DELETE RESTRICT');

        // 4. PostgreSQL CHECK constraint enforcing valid scope combinations and normalized direct participants
        DB::statement("ALTER TABLE chats ADD CONSTRAINT chats_scope_valid_check CHECK (
            (
                type = 'event'
                AND committee_id IS NULL
                AND direct_user1_id IS NULL
                AND direct_user2_id IS NULL
            )
            OR
            (
                type = 'committee'
                AND committee_id IS NOT NULL
                AND direct_user1_id IS NULL
                AND direct_user2_id IS NULL
            )
            OR
            (
                type = 'direct'
                AND committee_id IS NULL
                AND direct_user1_id IS NOT NULL
                AND direct_user2_id IS NOT NULL
                AND direct_user1_id < direct_user2_id
            )
        )");

        // 5. Partial unique indexes preventing duplicate active conversations per type
        DB::statement("CREATE UNIQUE INDEX chats_event_active_unique ON chats (project_id) WHERE type = 'event' AND deleted_at IS NULL");
        DB::statement("CREATE UNIQUE INDEX chats_committee_active_unique ON chats (project_id, committee_id) WHERE type = 'committee' AND deleted_at IS NULL");
        DB::statement("CREATE UNIQUE INDEX chats_direct_active_unique ON chats (project_id, direct_user1_id, direct_user2_id) WHERE type = 'direct' AND deleted_at IS NULL");

        // Indexes for fast lookup
        Schema::table('chats', function (Blueprint $table) {
            $table->index('committee_id', 'chats_committee_id_index');
            $table->index(['direct_user1_id', 'direct_user2_id'], 'chats_direct_users_index');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Safe rollback check: abort if committee or private conversations exist
        $hasNonEventChats = DB::table('chats')->where('type', '!=', 'event')->exists();
        if ($hasNonEventChats) {
            throw new \RuntimeException(
                'Cannot safely rollback chat migration: committee or private conversation records exist. Manual data migration is required.'
            );
        }

        // Drop partial unique indexes
        DB::statement('DROP INDEX IF EXISTS chats_event_active_unique');
        DB::statement('DROP INDEX IF EXISTS chats_committee_active_unique');
        DB::statement('DROP INDEX IF EXISTS chats_direct_active_unique');

        // Drop CHECK constraint
        DB::statement('ALTER TABLE chats DROP CONSTRAINT IF EXISTS chats_scope_valid_check');

        // Drop composite foreign key
        DB::statement('ALTER TABLE chats DROP CONSTRAINT IF EXISTS chats_project_committee_foreign');

        Schema::table('chats', function (Blueprint $table) {
            $table->dropIndex('chats_direct_users_index');
            $table->dropIndex('chats_committee_id_index');

            $table->dropForeign('chats_direct_user2_id_foreign');
            $table->dropForeign('chats_direct_user1_id_foreign');

            $table->dropColumn(['direct_user2_id', 'direct_user1_id', 'committee_id', 'type']);

            // Re-apply unique project_id
            $table->unique('project_id', 'chats_project_id_unique');
        });

        DB::statement('ALTER TABLE committees DROP CONSTRAINT IF EXISTS committees_project_id_id_unique');
    }
};

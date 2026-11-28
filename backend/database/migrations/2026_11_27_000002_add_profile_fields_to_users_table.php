<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('avatar_path')->nullable()->after('email');
            $table->string('position_title', 120)->nullable()->after('avatar_path');
            $table->string('department', 120)->nullable()->after('position_title');
            $table->string('phone', 40)->nullable()->after('department');
            $table->text('bio')->nullable()->after('phone');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'avatar_path',
                'position_title',
                'department',
                'phone',
                'bio',
            ]);
        });
    }
};

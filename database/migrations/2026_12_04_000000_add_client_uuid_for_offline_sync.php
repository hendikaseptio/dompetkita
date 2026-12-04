<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        foreach (['transactions', 'wallets', 'categories'] as $table) {
            Schema::table($table, function (Blueprint $table) {
                $table->uuid('client_uuid')->nullable()->unique()->after('id');
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        foreach (['transactions', 'wallets', 'categories'] as $table) {
            Schema::table($table, function (Blueprint $table) {
                $table->dropUnique([$table->getTable().'_client_uuid_unique']);
                $table->dropColumn('client_uuid');
            });
        }
    }
};

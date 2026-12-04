<?php

use App\Models\Category;
use App\Models\Transaction;
use App\Models\User;
use App\Models\Wallet;
use App\Services\FamilyService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;

uses(RefreshDatabase::class);

test('replaying a transaction with the same client_uuid does not duplicate it', function () {
    $user = User::factory()->create();
    $family = app(FamilyService::class)->createFamily($user, 'Keluarga Test');

    $wallet = Wallet::create([
        'family_id' => $family->id,
        'name' => 'Bank BCA',
        'type' => 'bank',
        'balance' => 1000000,
    ]);

    $category = Category::where('family_id', $family->id)->where('type', 'expense')->first();

    $payload = [
        'type' => 'expense',
        'amount' => 100000,
        'paid_by' => $user->id,
        'transaction_date' => now()->toDateString(),
        'category_id' => $category->id,
        'wallet_from_id' => $wallet->id,
        'note' => 'Belanja Offline',
        'client_uuid' => (string) Str::uuid(),
    ];

    $this->actingAs($user)->post(route('transactions.store'), $payload)->assertStatus(302);
    $this->actingAs($user)->post(route('transactions.store'), $payload)->assertStatus(302);

    expect(Transaction::where('family_id', $family->id)->count())->toBe(1)
        ->and($wallet->fresh()->balance)->toBe('900000.00');
});

test('replaying a wallet creation with the same client_uuid does not duplicate it', function () {
    $user = User::factory()->create();
    $family = app(FamilyService::class)->createFamily($user, 'Keluarga Test');

    $payload = [
        'name' => 'Dompet Offline',
        'type' => 'cash',
        'balance' => 50000,
        'client_uuid' => (string) Str::uuid(),
    ];

    $this->actingAs($user)->post(route('wallets.store'), $payload)->assertStatus(302);
    $this->actingAs($user)->post(route('wallets.store'), $payload)->assertStatus(302);

    expect(Wallet::where('family_id', $family->id)->where('name', 'Dompet Offline')->count())->toBe(1);
});

test('replaying a category creation with the same client_uuid does not duplicate it', function () {
    $user = User::factory()->create();
    $family = app(FamilyService::class)->createFamily($user, 'Keluarga Test');

    $payload = [
        'name' => 'Kopi Online',
        'type' => 'expense',
        'icon' => 'Coffee',
        'color' => '#10B981',
        'client_uuid' => (string) Str::uuid(),
    ];

    $this->actingAs($user)->post(route('categories.store'), $payload)->assertStatus(302);
    $this->actingAs($user)->post(route('categories.store'), $payload)->assertStatus(302);

    expect(Category::where('family_id', $family->id)->where('name', 'Kopi Online')->count())->toBe(1);
});

test('stores still work without a client_uuid (normal online submission)', function () {
    $user = User::factory()->create();
    $family = app(FamilyService::class)->createFamily($user, 'Keluarga Test');

    $wallet = Wallet::create([
        'family_id' => $family->id,
        'name' => 'Tunai',
        'type' => 'cash',
        'balance' => 100000,
    ]);

    $category = Category::where('family_id', $family->id)->where('type', 'expense')->first();

    $this->actingAs($user)->post(route('transactions.store'), [
        'type' => 'expense',
        'amount' => 10000,
        'paid_by' => $user->id,
        'transaction_date' => now()->toDateString(),
        'category_id' => $category->id,
        'wallet_from_id' => $wallet->id,
    ])->assertStatus(302);

    $this->actingAs($user)->post(route('wallets.store'), [
        'name' => 'GoPay',
        'type' => 'digital',
        'balance' => 25000,
    ])->assertStatus(302);

    expect(Transaction::where('family_id', $family->id)->count())->toBe(1)
        ->and(Wallet::where('family_id', $family->id)->count())->toBe(2);
});

test('client_uuid must be a valid uuid when provided', function () {
    $user = User::factory()->create();
    $family = app(FamilyService::class)->createFamily($user, 'Keluarga Test');

    $wallet = Wallet::create([
        'family_id' => $family->id,
        'name' => 'Tunai',
        'type' => 'cash',
        'balance' => 100000,
    ]);

    $category = Category::where('family_id', $family->id)->where('type', 'expense')->first();

    $this->actingAs($user)->post(route('transactions.store'), [
        'type' => 'expense',
        'amount' => 10000,
        'paid_by' => $user->id,
        'transaction_date' => now()->toDateString(),
        'category_id' => $category->id,
        'wallet_from_id' => $wallet->id,
        'client_uuid' => 'not-a-uuid',
    ])->assertSessionHasErrors('client_uuid');

    expect(Transaction::where('family_id', $family->id)->count())->toBe(0);
});

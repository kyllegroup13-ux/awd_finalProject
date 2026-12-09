<?php

use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\patch;

test('active owners can view their cashier accounts', function () {
    $owner = User::factory()->create([
        'role' => 'owner',
        'status' => 'Active',
    ]);
    $cashier = User::factory()->create([
        'name' => 'Sam Cashier',
        'role' => 'cashier',
        'status' => 'Active',
    ]);

    actingAs($owner)
        ->get(route('owner.cashiers.index'))
        ->assertOk()
        ->assertInertia(fn (AssertableInertia $page) => $page
            ->component('owner/cashiers')
            ->has('cashiers', 1)
            ->where('cashiers.0.id', $cashier->id)
            ->where('cashiers.0.name', 'Sam Cashier')
        );
});

test('owners can create an active cashier account and receive a flash message', function () {
    $owner = User::factory()->create([
        'role' => 'owner',
        'status' => 'Active',
    ]);

    actingAs($owner)
        ->post(route('owner.cashiers.store'), [
            'name' => 'New Cashier',
            'email' => 'new.cashier@example.com',
            'password' => 'SecurePass123',
            'password_confirmation' => 'SecurePass123',
        ])
        ->assertRedirect(route('owner.cashiers.index'))
        ->assertSessionHas('success', 'Cashier account created successfully.');

    $cashier = User::query()->where('email', 'new.cashier@example.com')->firstOrFail();

    expect($cashier->role)->toBe('cashier')
        ->and($cashier->status)->toBe('Active')
        ->and(Hash::check('SecurePass123', $cashier->password))->toBeTrue();

    actingAs($owner)
        ->get(route('owner.cashiers.index'))
        ->assertInertia(fn (AssertableInertia $page) => $page
            ->where('flash.success', 'Cashier account created successfully.')
        );
});

test('owners can deactivate and reactivate a cashier transaction dashboard', function () {
    $owner = User::factory()->create([
        'role' => 'owner',
        'status' => 'Active',
    ]);
    $cashier = User::factory()->create([
        'role' => 'cashier',
        'status' => 'Active',
    ]);

    actingAs($owner)
        ->patch(route('owner.cashiers.update-status', $cashier), [
            'status' => 'Inactive',
        ])
        ->assertRedirect(route('owner.cashiers.index'));

    expect(
        User::query()
            ->where('id', $cashier->id)
            ->where('status', 'Inactive')
            ->exists()
    )->toBeTrue();

    actingAs($cashier->fresh())
        ->get(route('cashier.sales'))
        ->assertForbidden();

    actingAs($owner)
        ->patch(route('owner.cashiers.update-status', $cashier), [
            'status' => 'Active',
        ])
        ->assertRedirect(route('owner.cashiers.index'));

    expect(
        User::query()
            ->where('id', $cashier->id)
            ->where('status', 'Active')
            ->exists()
    )->toBeTrue();

    actingAs($cashier->fresh())
        ->get(route('cashier.sales'))
        ->assertOk();
});

test('owners can reset a cashier password', function () {
    $owner = User::factory()->create([
        'role' => 'owner',
        'status' => 'Active',
    ]);
    $cashier = User::factory()->create([
        'role' => 'cashier',
        'status' => 'Active',
        'password' => 'InitialPass123',
    ]);

    actingAs($owner)
        ->patch(route('owner.cashiers.update-password', $cashier), [
            'password' => 'NewSecurePass123',
            'password_confirmation' => 'NewSecurePass123',
        ])
        ->assertRedirect(route('owner.cashiers.index'))
        ->assertSessionHas('success', 'Cashier password updated successfully.');

    expect(Hash::check('NewSecurePass123', $cashier->fresh()->password))->toBeTrue()
        ->and(Hash::check('InitialPass123', $cashier->fresh()->password))->toBeFalse();
});

test('cashier password reset rejects a weak password and leaves the password unchanged', function () {
    $owner = User::factory()->create([
        'role' => 'owner',
        'status' => 'Active',
    ]);
    $cashier = User::factory()->create([
        'role' => 'cashier',
        'password' => 'InitialPass123',
    ]);
    $originalPassword = $cashier->password;

    actingAs($owner)
        ->from(route('owner.cashiers.index'))
        ->patch(route('owner.cashiers.update-password', $cashier), [
            'password' => 'short1',
            'password_confirmation' => 'short1',
        ])
        ->assertSessionHasErrors('password')
        ->assertRedirect(route('owner.cashiers.index'));

    expect($cashier->fresh()->password)->toBe($originalPassword);
});

test('cashier password reset requires matching password confirmation', function () {
    $owner = User::factory()->create([
        'role' => 'owner',
        'status' => 'Active',
    ]);
    $cashier = User::factory()->create([
        'role' => 'cashier',
        'password' => 'InitialPass123',
    ]);
    $originalPassword = $cashier->password;

    actingAs($owner)
        ->from(route('owner.cashiers.index'))
        ->patch(route('owner.cashiers.update-password', $cashier), [
            'password' => 'NewSecurePass123',
            'password_confirmation' => 'DifferentPass123',
        ])
        ->assertSessionHasErrors('password')
        ->assertRedirect(route('owner.cashiers.index'));

    expect($cashier->fresh()->password)->toBe($originalPassword);
});

test('guests cannot reset a cashier password', function () {
    $cashier = User::factory()->create([
        'role' => 'cashier',
        'password' => 'InitialPass123',
    ]);
    $originalPassword = $cashier->password;

    patch(route('owner.cashiers.update-password', $cashier), [
        'password' => 'NewSecurePass123',
        'password_confirmation' => 'NewSecurePass123',
    ])
        ->assertRedirect(route('login'));

    expect($cashier->fresh()->password)->toBe($originalPassword);
});

test('cashiers cannot reset another cashier password', function () {
    $cashier = User::factory()->create([
        'role' => 'cashier',
        'status' => 'Active',
    ]);
    $targetCashier = User::factory()->create([
        'role' => 'cashier',
        'password' => 'InitialPass123',
    ]);
    $originalPassword = $targetCashier->password;

    actingAs($cashier)
        ->patch(route('owner.cashiers.update-password', $targetCashier), [
            'password' => 'NewSecurePass123',
            'password_confirmation' => 'NewSecurePass123',
        ])
        ->assertForbidden();

    expect($targetCashier->fresh()->password)->toBe($originalPassword);
});

test('cashiers cannot open the cashier management page', function () {
    $cashier = User::factory()->create([
        'role' => 'cashier',
        'status' => 'Active',
    ]);

    actingAs($cashier)
        ->get(route('owner.cashiers.index'))
        ->assertForbidden();
});

test('owners cannot change the status of another owner through cashier management', function () {
    $owner = User::factory()->create([
        'role' => 'owner',
        'status' => 'Active',
    ]);

    actingAs($owner)
        ->patch(route('owner.cashiers.update-status', $owner), [
            'status' => 'Inactive',
        ])
        ->assertNotFound();

    expect(
        User::query()
            ->where('id', $owner->id)
            ->where('role', 'owner')
            ->where('status', 'Active')
            ->exists()
    )->toBeTrue();
});

test('owners cannot reset the password of another owner through cashier management', function () {
    $owner = User::factory()->create([
        'role' => 'owner',
        'status' => 'Active',
        'password' => 'InitialPass123',
    ]);
    $originalPassword = $owner->password;

    actingAs($owner)
        ->patch(route('owner.cashiers.update-password', $owner), [
            'password' => 'NewSecurePass123',
            'password_confirmation' => 'NewSecurePass123',
        ])
        ->assertNotFound();

    expect($owner->fresh()->password)->toBe($originalPassword);
});

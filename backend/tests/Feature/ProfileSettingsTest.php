<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ProfileSettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_verified_user_can_view_unified_profile_settings_page(): void
    {
        $user = User::factory()->create([
            'name' => 'Faculty Member',
            'email' => 'faculty@carsu.edu.ph',
            'email_verified_at' => now(),
        ]);

        $response = $this->actingAs($user)->get(route('profile.edit'));

        $response->assertStatus(200);
        $response->assertInertia(fn (Assert $page) => $page
            ->component('Profile/Settings')
            ->where('account.name', 'Faculty Member')
            ->where('account.email', 'faculty@carsu.edu.ph')
            ->has('categories')
            ->has('profile')
            ->where('profile.has_resume', false)
        );
    }

    public function test_user_can_update_profile_information(): void
    {
        $user = User::factory()->create([
            'name' => 'Old Name',
            'email' => 'member@carsu.edu.ph',
            'email_verified_at' => now(),
        ]);

        $response = $this->actingAs($user)
            ->from(route('profile.edit'))
            ->patch(route('profile.update'), [
                'name' => 'Updated Name',
                'position_title' => 'Assistant Professor',
                'department' => 'CCIS',
                'phone' => '09171234567',
                'bio' => 'Accreditation and systems lead.',
            ]);

        $response->assertRedirect(route('profile.edit'));
        $fresh = $user->fresh();
        $this->assertSame('Updated Name', $fresh->name);
        $this->assertSame('Assistant Professor', $fresh->position_title);
        $this->assertSame('CCIS', $fresh->department);
        $this->assertSame('09171234567', $fresh->phone);
        $this->assertSame('Accreditation and systems lead.', $fresh->bio);
    }

    public function test_user_can_upload_view_and_remove_profile_picture(): void
    {
        Storage::fake('local');

        $user = User::factory()->create([
            'email' => 'avatar@carsu.edu.ph',
            'email_verified_at' => now(),
        ]);

        $pngStub = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
        $file = UploadedFile::fake()->createWithContent('avatar.png', $pngStub);

        $uploadResponse = $this->actingAs($user)
            ->from(route('profile.edit'))
            ->post(route('profile.avatar.update'), ['avatar' => $file]);

        $uploadResponse->assertRedirect(route('profile.edit'));
        $fresh = $user->fresh();
        $this->assertNotNull($fresh->avatar_path);
        Storage::disk('local')->assertExists($fresh->avatar_path);

        $this->actingAs($user)
            ->get(route('profile.avatar', ['user' => $user->id]))
            ->assertOk();

        $deleteResponse = $this->actingAs($user)
            ->from(route('profile.edit'))
            ->delete(route('profile.avatar.destroy'));

        $deleteResponse->assertRedirect(route('profile.edit'));
        $this->assertNull($user->fresh()->avatar_path);
        Storage::disk('local')->assertMissing($fresh->avatar_path);
    }

    public function test_user_can_update_password_with_valid_current_password(): void
    {
        $user = User::factory()->create([
            'email' => 'secure@carsu.edu.ph',
            'password' => Hash::make('OldPassword123!'),
            'email_verified_at' => now(),
        ]);

        $response = $this->actingAs($user)
            ->from(route('profile.edit'))
            ->put(route('profile.password.update'), [
                'current_password' => 'OldPassword123!',
                'password' => 'NewPassword456!',
                'password_confirmation' => 'NewPassword456!',
            ]);

        $response->assertRedirect(route('profile.edit'));
        $this->assertTrue(Hash::check('NewPassword456!', $user->fresh()->password));
    }

    public function test_verified_user_can_view_settings_tab_via_profile_settings_route(): void
    {
        $user = User::factory()->create([
            'email' => 'settings@carsu.edu.ph',
            'email_verified_at' => now(),
        ]);

        $response = $this->actingAs($user)->get(route('profile.settings'));

        $response->assertStatus(200);
        $response->assertInertia(fn (Assert $page) => $page
            ->component('Profile/Settings')
            ->where('defaultTab', 'settings')
            ->where('account.email', 'settings@carsu.edu.ph')
        );
    }
}

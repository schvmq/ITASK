<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\AI\OllamaResumeScreeningService;
use App\Services\Skills\SkillProfileService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ProfileController extends Controller
{
    public function __construct(
        protected SkillProfileService $skillProfileService,
        protected OllamaResumeScreeningService $screeningService
    ) {}

    /**
     * Render the unified User Profile page (Account + Skills & CV + Settings).
     */
    public function edit(Request $request): Response
    {
        return $this->renderProfilePage($request, 'account');
    }

    /**
     * Render the Settings tab of the unified User Profile & Settings page.
     */
    public function settings(Request $request): Response
    {
        return $this->renderProfilePage($request, 'settings');
    }

    /**
     * Shared Inertia renderer for Profile and Settings views.
     */
    protected function renderProfilePage(Request $request, string $defaultTab): Response
    {
        $user = $request->user();
        $skillProfileData = $this->skillProfileService->getProfileData($user);
        $eligibilityData = $this->screeningService->getProfileWorkspaceData($user);

        return Inertia::render('Profile/Settings', array_merge(
            $skillProfileData,
            $eligibilityData,
            [
                'defaultTab' => $defaultTab,
                'account' => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'avatar_url' => $user->avatar_url,
                    'position_title' => $user->position_title,
                    'department' => $user->department,
                    'phone' => $user->phone,
                    'bio' => $user->bio,
                    'email_verified_at' => $user->email_verified_at?->toIso8601String(),
                    'is_admin' => $user->isAdmin(),
                    'created_at' => $user->created_at?->toIso8601String(),
                ],
            ]
        ));
    }

    /**
     * Update the authenticated user's basic profile information.
     */
    public function update(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'position_title' => ['nullable', 'string', 'max:120'],
            'department' => ['nullable', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:40'],
            'bio' => ['nullable', 'string', 'max:500'],
        ]);

        $request->user()->update([
            'name' => trim($validated['name']),
            'position_title' => isset($validated['position_title']) ? trim($validated['position_title']) ?: null : null,
            'department' => isset($validated['department']) ? trim($validated['department']) ?: null : null,
            'phone' => isset($validated['phone']) ? trim($validated['phone']) ?: null : null,
            'bio' => isset($validated['bio']) ? trim($validated['bio']) ?: null : null,
        ]);

        return back()->with('status', 'Profile information updated.');
    }

    /**
     * Upload or replace the authenticated user's profile picture.
     */
    public function updateAvatar(Request $request): RedirectResponse
    {
        $request->validate([
            'avatar' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ]);

        $user = $request->user();
        $oldPath = $user->avatar_path;

        $path = $request->file('avatar')->store("avatars/{$user->id}", 'local');

        $user->update(['avatar_path' => $path]);

        if ($oldPath && $oldPath !== $path && Storage::disk('local')->exists($oldPath)) {
            Storage::disk('local')->delete($oldPath);
        }

        return back()->with('status', 'Profile picture updated.');
    }

    /**
     * Remove the authenticated user's profile picture.
     */
    public function destroyAvatar(Request $request): RedirectResponse
    {
        $user = $request->user();
        $oldPath = $user->avatar_path;

        $user->update(['avatar_path' => null]);

        if ($oldPath && Storage::disk('local')->exists($oldPath)) {
            Storage::disk('local')->delete($oldPath);
        }

        return back()->with('status', 'Profile picture removed.');
    }

    /**
     * Stream a user's stored profile picture.
     */
    public function showAvatar(User $user): StreamedResponse
    {
        if (! $user->avatar_path || ! Storage::disk('local')->exists($user->avatar_path)) {
            abort(404);
        }

        return Storage::disk('local')->response($user->avatar_path);
    }

    /**
     * Update the authenticated user's password.
     */
    public function updatePassword(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => ['required', Password::defaults(), 'confirmed'],
        ]);

        $request->user()->update([
            'password' => Hash::make($validated['password']),
        ]);

        return back()->with('status', 'Password updated successfully.');
    }
}

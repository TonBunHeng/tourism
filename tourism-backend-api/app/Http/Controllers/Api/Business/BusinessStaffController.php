<?php

namespace App\Http\Controllers\Api\Business;

use App\Http\Controllers\Controller;
use App\Models\Business;
use App\Models\BusinessMember;
use App\Models\User;
use App\Services\AuditLogger;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class BusinessStaffController extends Controller
{
    use ApiResponse;

    /**
     * List business staff members.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $businessId = $request->input('business_id');

        $query = BusinessMember::with(['user', 'business']);

        if (!$user->isAdmin()) {
            $query->whereHas('business', function ($q) use ($user) {
                $q->where('owner_id', $user->id)
                  ->orWhereHas('members', fn ($mq) => $mq->where('user_id', $user->id)->where('role', BusinessMember::ROLE_BUSINESS_MANAGER));
            });
        }

        if ($businessId) {
            $query->where('business_id', $businessId);
        }

        $members = $query->latest()->get();

        return $this->successResponse([
            'members' => $members->map(fn (BusinessMember $m) => $this->formatMember($m)),
        ], 'Business staff members retrieved.');
    }

    /**
     * Add a staff member to a business.
     */
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $businessId = $request->input('business_id');

        if ($businessId !== null && $businessId !== '') {
            $business = Business::find($businessId);
        } else {
            $business = Business::where('owner_id', $user->id)->first();
        }

        if (!$business) {
            return $this->errorResponse('Business not found.', 404);
        }

        if ($business->owner_id !== $user->id && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized to manage staff for this business.', 403);
        }

        $email = strtolower(trim((string) $request->input('email', '')));
        if (!$email) {
            return $this->errorResponse('Employee email is required.', 422);
        }

        $targetUser = User::where('email', $email)->first();
        if (!$targetUser) {
            // Create user account if not yet registered
            $name = trim((string) $request->input('name')) ?: explode('@', $email)[0];
            $targetUser = User::create([
                'name' => $name,
                'email' => $email,
                'phone' => $request->input('phone'),
                'password_hash' => Hash::make($request->input('password', 'StaffPassword123!')),
                'role' => User::ROLE_USER,
                'status' => 'Active',
                'verified' => true,
            ]);
        }

        $rawRole = $request->input('role') ?? $request->input('business_role');
        $role = $this->normalizeStaffRole($rawRole);
        $permissions = $request->input('permissions', ['manage_bookings', 'scan_tickets']);

        $member = BusinessMember::updateOrCreate(
            ['business_id' => $business->id, 'user_id' => $targetUser->id],
            [
                'role' => $role,
                'permissions' => is_array($permissions) ? $permissions : ['manage_bookings', 'scan_tickets'],
                'is_active' => true,
            ]
        );

        $member->load(['user', 'business']);

        AuditLogger::log(
            action: 'staff_added',
            entityType: 'BusinessMember',
            entityId: $member->id,
            description: "Added employee {$targetUser->name} ({$role}) to {$business->name}.",
            newValues: $member->toArray(),
            userId: $user->id
        );

        return $this->createdResponse([
            'member' => $this->formatMember($member),
        ], "Employee '{$targetUser->name}' assigned as {$role} successfully.");
    }

    /**
     * Update member permissions or role.
     */
    public function update(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        $member = BusinessMember::with(['business', 'user'])->find($id);

        if (!$member) {
            return $this->errorResponse('Staff member not found.', 404);
        }

        if ($member->business->owner_id !== $user->id && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized to edit this staff member.', 403);
        }

        $updates = [];
        if ($request->has('role') || $request->has('business_role')) {
            $updates['role'] = $this->normalizeStaffRole($request->input('role') ?? $request->input('business_role'));
        }
        if ($request->has('permissions')) {
            $updates['permissions'] = $request->input('permissions');
        }
        if ($request->has('is_active')) {
            $updates['is_active'] = (bool) $request->input('is_active');
        }

        $member->update($updates);
        $member->refresh()->load(['user', 'business']);

        return $this->successResponse([
            'member' => $this->formatMember($member),
        ], 'Staff member updated successfully.');
    }

    /**
     * Remove employee from business.
     */
    public function destroy(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        $member = BusinessMember::with('business')->find($id);

        if (!$member) {
            return $this->errorResponse('Staff member not found.', 404);
        }

        if ($member->business->owner_id !== $user->id && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized.', 403);
        }

        $member->delete();

        return $this->successResponse(null, 'Employee removed from business staff.');
    }

    /**
     * Normalize incoming staff role aliases into BusinessMember constants.
     */
    protected function normalizeStaffRole(?string $role): string
    {
        $cleaned = strtolower(trim((string) $role));
        if ($cleaned === '' || $cleaned === 'hotel_staff') {
            return BusinessMember::ROLE_HOTEL_STAFF;
        }

        return match ($cleaned) {
            'manager', 'business_manager' => BusinessMember::ROLE_BUSINESS_MANAGER,
            default => $cleaned,
        };
    }

    /**
     * Format a BusinessMember record consistently for API responses.
     */
    protected function formatMember(BusinessMember $member): array
    {
        return [
            'id' => $member->id,
            'business_id' => $member->business_id,
            'business_name' => $member->business?->name,
            'user_id' => $member->user_id,
            'name' => $member->user?->name,
            'email' => $member->user?->email,
            'phone' => $member->user?->phone,
            'role' => $member->role,
            'business_role' => $member->role,
            'permissions' => $member->permissions,
            'is_active' => $member->is_active,
            'joined_at' => $member->created_at?->toIso8601String(),
        ];
    }
}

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
            'members' => $members->map(fn ($m) => [
                'id' => $m->id,
                'business_id' => $m->business_id,
                'business_name' => $m->business?->name,
                'user_id' => $m->user_id,
                'name' => $m->user?->name,
                'email' => $m->user?->email,
                'phone' => $m->user?->phone,
                'role' => $m->role,
                'permissions' => $m->permissions,
                'is_active' => $m->is_active,
                'joined_at' => $m->created_at?->toIso8601String(),
            ]),
        ], 'Business staff members retrieved.');
    }

    /**
     * Add a staff member to a business.
     */
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $businessId = $request->input('business_id');

        $business = Business::find($businessId);
        if (!$business) {
            return $this->errorResponse('Business not found.', 404);
        }

        if ($business->owner_id !== $user->id && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized to manage staff for this business.', 403);
        }

        $email = strtolower(trim($request->input('email', '')));
        if (!$email) {
            return $this->errorResponse('Employee email is required.', 422);
        }

        $targetUser = User::where('email', $email)->first();
        if (!$targetUser) {
            // Create user account if not yet registered
            $name = $request->input('name') ?: explode('@', $email)[0];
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

        $role = $request->input('role', BusinessMember::ROLE_HOTEL_STAFF);
        $permissions = $request->input('permissions', ['manage_bookings', 'scan_tickets']);

        $member = BusinessMember::updateOrCreate(
            ['business_id' => $business->id, 'user_id' => $targetUser->id],
            [
                'role' => $role,
                'permissions' => $permissions,
                'is_active' => true,
            ]
        );

        AuditLogger::log(
            action: 'staff_added',
            entityType: 'BusinessMember',
            entityId: $member->id,
            description: "Added employee {$targetUser->name} ({$role}) to {$business->name}.",
            newValues: $member->toArray(),
            userId: $user->id
        );

        return $this->createdResponse([
            'member' => [
                'id' => $member->id,
                'business_id' => $member->business_id,
                'user_id' => $targetUser->id,
                'name' => $targetUser->name,
                'email' => $targetUser->email,
                'phone' => $targetUser->phone,
                'role' => $member->role,
                'permissions' => $member->permissions,
                'is_active' => $member->is_active,
            ],
        ], "Employee '{$targetUser->name}' assigned as {$role} successfully.");
    }

    /**
     * Update member permissions or role.
     */
    public function update(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        $member = BusinessMember::with('business')->find($id);

        if (!$member) {
            return $this->errorResponse('Staff member not found.', 404);
        }

        if ($member->business->owner_id !== $user->id && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized to edit this staff member.', 403);
        }

        $updates = [];
        if ($request->has('role')) $updates['role'] = $request->input('role');
        if ($request->has('permissions')) $updates['permissions'] = $request->input('permissions');
        if ($request->has('is_active')) $updates['is_active'] = (bool) $request->input('is_active');

        $member->update($updates);

        return $this->successResponse([
            'member' => $member,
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
}

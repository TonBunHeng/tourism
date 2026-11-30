<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Business\AdminBusinessStatusRequest;
use App\Http\Requests\Business\StoreBusinessRequest;
use App\Http\Requests\Business\UpdateBusinessRequest;
use App\Http\Resources\BusinessDetailResource;
use App\Http\Resources\BusinessResource;
use App\Models\Business;
use App\Models\BusinessImage;
use App\Models\Category;
use App\Models\Notification;
use App\Models\Province;
use App\Services\AuditLogger;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminBusinessController extends Controller
{
    use ApiResponse;

    /**
     * List all businesses for Admin management.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Business::with(['owner', 'category', 'province', 'services', 'images'])
            ->withCount(['images', 'services', 'reviews']);

        if ($request->has('verification_status')) {
            $query->where('verification_status', $request->input('verification_status'));
        }

        if ($request->has('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($request->has('category_id')) {
            $query->where('category_id', $request->input('category_id'));
        }

        if ($request->has('province_id')) {
            $query->where('province_id', $request->input('province_id'));
        }

        if ($search = $request->input('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('description', 'like', "%{$search}%")
                  ->orWhere('phone', 'like', "%{$search}%")
                  ->orWhere('email', 'like', "%{$search}%")
                  ->orWhereHas('owner', function ($oq) use ($search) {
                      $oq->where('name', 'like', "%{$search}%")
                         ->orWhere('email', 'like', "%{$search}%");
                  });
            });
        }

        $perPage = min((int) $request->input('per_page', 15), 100);
        $businesses = $query->latest()->paginate($perPage);

        $pendingCount = Business::where('verification_status', 'pending')->count();
        $approvedCount = Business::where('verification_status', 'approved')->count();
        $suspendedCount = Business::where('status', 'suspended')->count();
        $rejectedCount = Business::where('verification_status', 'rejected')->count();
        $totalCount = Business::count();

        return $this->successResponse([
            'businesses' => BusinessResource::collection($businesses),
            'verification_stats' => [
                'pending' => $pendingCount,
                'approved' => $approvedCount,
                'suspended' => $suspendedCount,
                'rejected' => $rejectedCount,
                'total' => $totalCount,
            ],
            'pagination' => [
                'current_page' => $businesses->currentPage(),
                'last_page' => $businesses->lastPage(),
                'per_page' => $businesses->perPage(),
                'total' => $businesses->total(),
            ],
        ], 'Businesses retrieved successfully for administration.');
    }

    /**
     * Create a new business directly by Administrator.
     */
    public function store(StoreBusinessRequest $request): JsonResponse
    {
        $admin = $request->user();
        $validated = $this->prepareAdminPayload($request->validated(), $request, $admin, true);

        $validated['owner_id'] = $request->input('owner_id', $admin->id);

        $business = Business::create($validated);
        $this->syncCoverImage($business, $request);
        $business->load(['owner', 'category', 'province', 'images', 'services', 'hours', 'promotions']);

        AuditLogger::log(
            action: 'business.admin_created',
            entityType: 'Business',
            entityId: $business->id,
            description: "Business '{$business->name}' was created directly by administrator {$admin->name}.",
            newValues: $business->toArray()
        );

        return $this->successResponse(
            new BusinessDetailResource($business),
            'Business registered and approved successfully by administrator.',
            201
        );
    }

    /**
     * Show single business for Admin review.
     */
    public function show(Request $request, $id): JsonResponse
    {
        $business = Business::with(['owner', 'category', 'province', 'images', 'services', 'hours', 'promotions', 'verifiedBy'])->find($id);

        if (!$business) {
            return $this->errorResponse('Business not found.', 404);
        }

        return $this->successResponse(
            new BusinessDetailResource($business),
            'Business retrieved successfully.'
        );
    }

    /**
     * Update business details by Admin.
     */
    public function update(UpdateBusinessRequest $request, $id): JsonResponse
    {
        $business = Business::find($id);

        if (!$business) {
            return $this->errorResponse('Business not found.', 404);
        }

        $admin = $request->user();
        $oldValues = $business->toArray();

        $validated = $this->prepareAdminPayload($request->validated(), $request, $admin, false, $business);

        $business->update($validated);
        $this->syncCoverImage($business, $request);
        $business->load(['owner', 'category', 'province', 'images', 'services', 'hours', 'promotions']);

        AuditLogger::log(
            action: 'business.admin_updated',
            entityType: 'Business',
            entityId: $business->id,
            description: "Business '{$business->name}' was updated by administrator {$admin->name}.",
            oldValues: $oldValues,
            newValues: $business->toArray()
        );

        return $this->successResponse(
            new BusinessDetailResource($business),
            'Business updated successfully by administrator.'
        );
    }

    /**
     * Resolve category/province names, price tier alias, and verification/status fields for admin mutations.
     */
    private function prepareAdminPayload(array $validated, Request $request, $admin, bool $isCreate, ?Business $existing = null): array
    {
        unset($validated['cover_image_url'], $validated['image']);

        if (empty($validated['category_id']) && ($catName = $request->input('category_name'))) {
            $category = Category::whereRaw('LOWER(name) = ?', [strtolower(trim((string) $catName))])->first();
            if ($category) {
                $validated['category_id'] = $category->id;
            }
        }

        if (empty($validated['province_id']) && ($provName = $request->input('province'))) {
            $provinceName = is_array($provName) ? ($provName['name'] ?? null) : $provName;
            if ($provinceName) {
                $province = Province::whereRaw('LOWER(name) = ?', [strtolower(trim((string) $provinceName))])->first();
                if ($province) {
                    $validated['province_id'] = $province->id;
                }
            }
        }

        if (!array_key_exists('price_range', $validated) && $request->has('price_tier')) {
            $validated['price_range'] = $request->input('price_tier') ?: null;
        }

        $requestedVerification = $request->input('verification_status');
        if ($isCreate) {
            if ($requestedVerification === 'suspended') {
                $validated['status'] = 'suspended';
                $validated['verification_status'] = 'approved';
            } elseif (in_array($requestedVerification, ['pending', 'approved', 'rejected'], true)) {
                $validated['verification_status'] = $requestedVerification;
                $validated['status'] = $request->input('status', 'active');
            } else {
                $validated['verification_status'] = 'approved';
                $validated['status'] = $request->input('status', 'active');
            }

            if ($validated['verification_status'] === 'approved') {
                $validated['verified_at'] = now();
                $validated['verified_by'] = $admin->id;
            }
        } elseif ($requestedVerification !== null) {
            if ($requestedVerification === 'suspended') {
                $validated['status'] = 'suspended';
            } elseif (in_array($requestedVerification, ['pending', 'approved', 'rejected'], true)) {
                $validated['verification_status'] = $requestedVerification;
                if ($existing && $existing->status === 'suspended' && !$request->has('status')) {
                    $validated['status'] = 'active';
                }
                if ($requestedVerification === 'approved') {
                    $validated['verified_at'] = $existing?->verified_at ?? now();
                    $validated['verified_by'] = $existing?->verified_by ?? $admin->id;
                    $validated['rejection_reason'] = null;
                }
            }
        }

        return $validated;
    }

    /**
     * Create, update, or clear the business cover image when supplied by admin form.
     */
    private function syncCoverImage(Business $business, Request $request): void
    {
        if (!$request->has('cover_image_url') && !$request->has('image')) {
            return;
        }

        $imageUrl = trim((string) ($request->input('cover_image_url') ?? $request->input('image') ?? ''));
        $currentCover = $business->images()->where('is_cover', true)->first();

        if ($imageUrl === '') {
            if ($currentCover) {
                $currentCover->update(['is_cover' => false]);
            }
            return;
        }

        if ($currentCover) {
            if ($currentCover->image_url !== $imageUrl) {
                $currentCover->update(['image_url' => $imageUrl]);
            }
            return;
        }

        $business->images()->update(['is_cover' => false]);
        BusinessImage::create([
            'business_id' => $business->id,
            'image_url' => $imageUrl,
            'is_cover' => true,
            'display_order' => 0,
        ]);
    }

    /**
     * Delete business by Admin.
     */
    public function destroy(Request $request, $id): JsonResponse
    {
        $business = Business::find($id);

        if (!$business) {
            return $this->errorResponse('Business not found.', 404);
        }

        $admin = $request->user();
        $businessName = $business->name;
        $businessId = $business->id;
        $oldValues = $business->toArray();

        $business->delete();

        AuditLogger::log(
            action: 'business.admin_deleted',
            entityType: 'Business',
            entityId: $businessId,
            description: "Business '{$businessName}' was deleted by administrator {$admin->name}.",
            oldValues: $oldValues
        );

        return $this->successResponse(null, "Business '{$businessName}' deleted successfully.");
    }

    /**
     * Approve business.
     */
    public function approve(AdminBusinessStatusRequest $request, $id): JsonResponse
    {
        $business = Business::find($id);

        if (!$business) {
            return $this->errorResponse('Business not found.', 404);
        }

        $admin = $request->user();
        $oldValues = $business->toArray();

        $business->update([
            'verification_status' => 'approved',
            'verified_at' => now(),
            'verified_by' => $admin->id,
            'rejection_reason' => null,
            'status' => 'active',
        ]);

        $business->load(['owner', 'category', 'province']);

        // Log audit
        AuditLogger::log(
            action: 'business.approved',
            entityType: 'Business',
            entityId: $business->id,
            description: "Business '{$business->name}' was approved by administrator {$admin->name}.",
            oldValues: $oldValues,
            newValues: $business->toArray()
        );

        // Notify Business Owner
        if ($business->owner_id) {
            Notification::createNotification([
                'user_id' => $business->owner_id,
                'type' => 'business_approved',
                'category' => 'Business',
                'title' => 'Business Approved!',
                'description' => "Congratulations! Your business '{$business->name}' has been verified and approved by the tourism board.",
                'link' => "/business/businesses/{$business->id}",
                'data' => [
                    'business_id' => $business->id,
                    'business_name' => $business->name,
                    'status' => 'approved',
                ],
            ]);
        }

        return $this->successResponse(
            new BusinessDetailResource($business),
            "Business '{$business->name}' has been approved and is now public."
        );
    }

    /**
     * Reject business.
     */
    public function reject(AdminBusinessStatusRequest $request, $id): JsonResponse
    {
        $business = Business::find($id);

        if (!$business) {
            return $this->errorResponse('Business not found.', 404);
        }

        $admin = $request->user();
        $reason = $request->input('rejection_reason') ?? $request->input('reason') ?? 'Requirements not satisfied.';
        $oldValues = $business->toArray();

        $business->update([
            'verification_status' => 'rejected',
            'rejection_reason' => $reason,
        ]);

        $business->load(['owner', 'category', 'province']);

        AuditLogger::log(
            action: 'business.rejected',
            entityType: 'Business',
            entityId: $business->id,
            description: "Business '{$business->name}' was rejected by administrator {$admin->name}. Reason: {$reason}",
            oldValues: $oldValues,
            newValues: $business->toArray()
        );

        // Notify Business Owner
        if ($business->owner_id) {
            Notification::createNotification([
                'user_id' => $business->owner_id,
                'type' => 'business_rejected',
                'category' => 'Business',
                'title' => 'Business Verification Update',
                'description' => "Your business '{$business->name}' could not be approved at this time. Reason: {$reason}",
                'link' => "/business/businesses/{$business->id}",
                'data' => [
                    'business_id' => $business->id,
                    'business_name' => $business->name,
                    'reason' => $reason,
                ],
            ]);
        }

        return $this->successResponse(
            new BusinessDetailResource($business),
            "Business '{$business->name}' has been rejected."
        );
    }

    /**
     * Suspend business.
     */
    public function suspend(AdminBusinessStatusRequest $request, $id): JsonResponse
    {
        $business = Business::find($id);

        if (!$business) {
            return $this->errorResponse('Business not found.', 404);
        }

        $admin = $request->user();
        $reason = $request->input('reason') ?? 'Administrative suspension.';
        $oldValues = $business->toArray();

        $business->update([
            'status' => 'suspended',
        ]);

        $business->load(['owner', 'category', 'province']);

        AuditLogger::log(
            action: 'business.suspended',
            entityType: 'Business',
            entityId: $business->id,
            description: "Business '{$business->name}' was suspended by administrator {$admin->name}. Reason: {$reason}",
            oldValues: $oldValues,
            newValues: $business->toArray()
        );

        // Notify Business Owner
        if ($business->owner_id) {
            Notification::createNotification([
                'user_id' => $business->owner_id,
                'type' => 'business_suspended',
                'category' => 'Business',
                'title' => 'Business Suspended',
                'description' => "Your business '{$business->name}' has been suspended. Reason: {$reason}",
                'link' => "/business/businesses/{$business->id}",
                'data' => [
                    'business_id' => $business->id,
                    'reason' => $reason,
                ],
            ]);
        }

        return $this->successResponse(
            new BusinessDetailResource($business),
            "Business '{$business->name}' has been suspended."
        );
    }

    /**
     * Activate business.
     */
    public function activate(AdminBusinessStatusRequest $request, $id): JsonResponse
    {
        $business = Business::find($id);

        if (!$business) {
            return $this->errorResponse('Business not found.', 404);
        }

        $admin = $request->user();
        $oldValues = $business->toArray();

        $business->update([
            'status' => 'active',
        ]);

        $business->load(['owner', 'category', 'province']);

        AuditLogger::log(
            action: 'business.activated',
            entityType: 'Business',
            entityId: $business->id,
            description: "Business '{$business->name}' was activated by administrator {$admin->name}.",
            oldValues: $oldValues,
            newValues: $business->toArray()
        );

        return $this->successResponse(
            new BusinessDetailResource($business),
            "Business '{$business->name}' is now active."
        );
    }
}

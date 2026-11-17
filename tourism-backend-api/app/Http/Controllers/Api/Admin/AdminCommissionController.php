<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\CommissionSetting;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminCommissionController extends Controller
{
    use ApiResponse;

    /**
     * List all platform commission settings & category rules.
     */
    public function index(): JsonResponse
    {
        $settings = CommissionSetting::with(['category', 'business'])->get();
        $categories = Category::select('id', 'name')->get();

        return $this->successResponse([
            'settings' => $settings,
            'categories' => $categories,
        ], 'Commission configurations retrieved.');
    }

    /**
     * Create or update commission setting.
     */
    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'name' => 'required|string|max:100',
            'scope' => 'required|string|in:platform_default,category,business',
            'rate_percentage' => 'required|numeric|min:0|max:100',
            'fixed_fee' => 'nullable|numeric|min:0',
            'category_id' => 'nullable|integer',
            'business_id' => 'nullable|integer',
        ]);

        $setting = CommissionSetting::create([
            'name' => $request->input('name'),
            'scope' => $request->input('scope'),
            'category_id' => $request->input('category_id'),
            'business_id' => $request->input('business_id'),
            'rate_percentage' => (float) $request->input('rate_percentage'),
            'fixed_fee' => (float) $request->input('fixed_fee', 0.00),
            'is_active' => (bool) $request->input('is_active', true),
        ]);

        return $this->createdResponse($setting, 'Commission setting created successfully.');
    }

    /**
     * Update existing commission setting.
     */
    public function update(Request $request, int|string $id): JsonResponse
    {
        $setting = CommissionSetting::find($id);

        if (!$setting) {
            return $this->errorResponse('Commission setting not found.', 404);
        }

        $request->validate([
            'name' => 'sometimes|string|max:100',
            'rate_percentage' => 'sometimes|numeric|min:0|max:100',
            'fixed_fee' => 'sometimes|numeric|min:0',
            'is_active' => 'sometimes|boolean',
        ]);

        $setting->update($request->only(['name', 'rate_percentage', 'fixed_fee', 'is_active']));

        return $this->successResponse($setting, 'Commission configuration updated.');
    }
}

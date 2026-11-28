<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\SystemSettingResource;
use App\Models\SystemSetting;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SystemSettingController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->isAdmin()) {
            return $this->errorResponse('Access denied. Administrator privileges required.', 403);
        }

        $group = $request->query('group');
        $query = SystemSetting::query();

        if ($group) {
            $query->where('setting_group', $group);
        }

        $settings = $query->get();

        return $this->successResponse(SystemSettingResource::collection($settings), 'System settings retrieved.');
    }

    /**
     * Return non-sensitive UI appearance and branding settings for all authenticated admin staff.
     */
    public function appearance(Request $request): JsonResponse
    {
        $appearanceKeys = [
            'theme',
            'sidebarStyle',
            'sidebar_style',
            'compactSidebar',
            'compact_sidebar',
            'fontSize',
            'font_size',
            'fontFamily',
            'font_family',
            'appName',
            'app_name',
            'siteName',
            'site_name',
            'logoUrl',
            'logo_url',
            'faviconUrl',
            'favicon_url',
        ];

        $settings = SystemSetting::whereIn('setting_key', $appearanceKeys)->get();

        return $this->successResponse(SystemSettingResource::collection($settings), 'Appearance settings retrieved.');
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->isAdmin()) {
            return $this->errorResponse('Access denied. Administrator privileges required.', 403);
        }
        $validated = $request->validate([
            'settings' => 'required|array',
            'settings.*.key' => 'required|string|max:100',
            'settings.*.value' => 'nullable',
            'settings.*.group' => 'nullable|string|max:50',
            'settings.*.description' => 'nullable|string|max:255',
        ]);

        foreach ($validated['settings'] as $item) {
            $rawVal = $item['value'] ?? null;
            $valStr = null;
            if ($rawVal !== null) {
                if (is_bool($rawVal)) {
                    $valStr = $rawVal ? 'true' : 'false';
                } elseif (is_array($rawVal)) {
                    $valStr = json_encode($rawVal);
                } else {
                    $valStr = (string)$rawVal;
                }
            }

            SystemSetting::updateOrCreate(
                ['setting_key' => $item['key']],
                [
                    'setting_value' => $valStr,
                    'setting_group' => $item['group'] ?? 'general',
                    'description' => $item['description'] ?? null,
                ]
            );
        }

        $settings = SystemSetting::all();

        return $this->successResponse(SystemSettingResource::collection($settings), 'System settings updated successfully.');
    }
}

<?php

namespace App\Http\Controllers\Api\Travel;

use App\Http\Controllers\Controller;
use App\Models\SupportItem;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TravelSupportController extends Controller
{
    use ApiResponse;

    /**
     * Publicly return active Help Center & Support items grouped by section (about, hotlines, faqs).
     */
    public function index(Request $request): JsonResponse
    {
        SupportItem::seedDefaultsIfEmpty();

        $query = SupportItem::where('is_active', true);

        if ($type = $request->query('type')) {
            if (in_array($type, SupportItem::TYPES, true)) {
                $query->where('type', $type);
            }
        }

        if ($category = $request->query('category')) {
            if ($category !== 'All') {
                $query->where('category', $category);
            }
        }

        $items = $query
            ->orderBy('sort_order', 'asc')
            ->orderBy('id', 'asc')
            ->get();

        $about = $items->where('type', SupportItem::TYPE_ABOUT)->values();
        $hotlines = $items->where('type', SupportItem::TYPE_HOTLINE)->values();
        $faqs = $items->where('type', SupportItem::TYPE_FAQ)->values();

        $categories = $items
            ->pluck('category')
            ->filter()
            ->unique()
            ->values();

        return $this->successResponse([
            'about' => $about,
            'hotlines' => $hotlines,
            'faqs' => $faqs,
            'categories' => $categories,
        ], 'Help Center & Support content retrieved successfully.');
    }
}

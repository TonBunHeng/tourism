<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\SupportInquiry;
use App\Models\SupportItem;
use App\Services\AuditLogger;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminSupportController extends Controller
{
    use ApiResponse;

    /**
     * List Help Center & Support items (About, FAQs, Emergency Hotlines) with pagination and filters.
     */
    public function index(Request $request): JsonResponse
    {
        SupportItem::seedDefaultsIfEmpty();

        $query = SupportItem::query();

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

        if ($request->filled('status')) {
            $status = strtolower((string) $request->query('status'));
            if ($status === 'active') {
                $query->where('is_active', true);
            } elseif ($status === 'inactive') {
                $query->where('is_active', false);
            }
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('title', 'like', "%{$search}%")
                    ->orWhere('subtitle', 'like', "%{$search}%")
                    ->orWhere('content', 'like', "%{$search}%")
                    ->orWhere('category', 'like', "%{$search}%")
                    ->orWhere('tag', 'like', "%{$search}%")
                    ->orWhere('dial_number', 'like', "%{$search}%");
            });
        }

        $perPage = max(1, min(100, (int) $request->query('per_page', 15)));
        $items = $query
            ->orderBy('sort_order', 'asc')
            ->orderBy('id', 'asc')
            ->paginate($perPage);

        $summary = [
            'about_count' => SupportItem::where('type', SupportItem::TYPE_ABOUT)->count(),
            'faqs_count' => SupportItem::where('type', SupportItem::TYPE_FAQ)->count(),
            'hotlines_count' => SupportItem::where('type', SupportItem::TYPE_HOTLINE)->count(),
            'active_count' => SupportItem::where('is_active', true)->count(),
            'open_inquiries_count' => SupportInquiry::where('status', SupportInquiry::STATUS_OPEN)->count(),
            'total_inquiries_count' => SupportInquiry::count(),
        ];

        return $this->successResponse($items->items(), 'Help Center & Support items retrieved successfully.', 200, [
            'total' => $items->total(),
            'per_page' => $items->perPage(),
            'current_page' => $items->currentPage(),
            'last_page' => $items->lastPage(),
            'summary' => $summary,
        ]);
    }

    /**
     * Create a new Help Center & Support item (About, FAQ, or Hotline).
     */
    public function store(Request $request): JsonResponse
    {
        SupportItem::ensureTablesExist();

        $validated = $this->validateItem($request, false);
        $validated['is_active'] = $validated['is_active'] ?? true;
        $validated['sort_order'] = $validated['sort_order'] ?? 0;

        $item = SupportItem::create($validated);

        AuditLogger::log(
            'support_item_created',
            'SupportItem',
            $item->id,
            "Created Help Center {$item->type}: {$item->title}",
            null,
            $item->only(['type', 'title', 'category', 'is_active'])
        );

        return $this->createdResponse($item, 'Help Center & Support item created successfully.');
    }

    /**
     * Show a single Help Center & Support item.
     */
    public function show(string $id): JsonResponse
    {
        $item = SupportItem::find($id);
        if (!$item) {
            return $this->notFoundResponse('Help Center & Support item not found.');
        }

        return $this->successResponse($item, 'Help Center & Support item retrieved successfully.');
    }

    /**
     * Update an existing Help Center & Support item.
     */
    public function update(Request $request, string $id): JsonResponse
    {
        $item = SupportItem::find($id);
        if (!$item) {
            return $this->notFoundResponse('Help Center & Support item not found.');
        }

        $oldValues = $item->only(['type', 'title', 'category', 'is_active']);
        $validated = $this->validateItem($request, true);
        $item->update($validated);

        AuditLogger::log(
            'support_item_updated',
            'SupportItem',
            $item->id,
            "Updated Help Center {$item->type}: {$item->title}",
            $oldValues,
            $item->only(['type', 'title', 'category', 'is_active'])
        );

        return $this->successResponse($item->fresh(), 'Help Center & Support item updated successfully.');
    }

    /**
     * Permanently delete a Help Center & Support item.
     */
    public function destroy(string $id): JsonResponse
    {
        $item = SupportItem::find($id);
        if (!$item) {
            return $this->notFoundResponse('Help Center & Support item not found.');
        }

        $snapshot = $item->only(['type', 'title', 'category']);
        $item->delete();

        AuditLogger::log(
            'support_item_deleted',
            'SupportItem',
            (int) $id,
            "Deleted Help Center {$snapshot['type']}: {$snapshot['title']}",
            $snapshot,
            null
        );

        return $this->successResponse(null, 'Help Center & Support item deleted successfully.');
    }

    /**
     * List submitted traveler inquiries with search and status filtering.
     */
    public function inquiries(Request $request): JsonResponse
    {
        SupportItem::ensureTablesExist();

        $query = SupportInquiry::query();

        if ($status = $request->query('status')) {
            if (in_array($status, SupportInquiry::STATUSES, true)) {
                $query->where('status', $status);
            }
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('ticket_code', 'like', "%{$search}%")
                    ->orWhere('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('subject', 'like', "%{$search}%")
                    ->orWhere('message', 'like', "%{$search}%");
            });
        }

        $perPage = max(1, min(100, (int) $request->query('per_page', 15)));
        $inquiries = $query->orderByDesc('created_at')->orderByDesc('id')->paginate($perPage);

        return $this->successResponse($inquiries->items(), 'Support inquiries retrieved successfully.', 200, [
            'total' => $inquiries->total(),
            'per_page' => $inquiries->perPage(),
            'current_page' => $inquiries->currentPage(),
            'last_page' => $inquiries->lastPage(),
        ]);
    }

    /**
     * Update support inquiry status or administrator resolution notes.
     */
    public function updateInquiry(Request $request, string $id): JsonResponse
    {
        $inquiry = SupportInquiry::find($id);
        if (!$inquiry) {
            return $this->notFoundResponse('Support inquiry not found.');
        }

        $validated = $request->validate([
            'status' => ['sometimes', 'required', Rule::in(SupportInquiry::STATUSES)],
            'admin_notes' => 'nullable|string|max:2000',
        ]);

        if (isset($validated['status'])) {
            $validated['resolved_at'] = in_array($validated['status'], [
                SupportInquiry::STATUS_RESOLVED,
                SupportInquiry::STATUS_CLOSED,
            ], true)
                ? now()
                : null;
        }

        $inquiry->update($validated);

        AuditLogger::log(
            'support_inquiry_updated',
            'SupportInquiry',
            $inquiry->id,
            "Updated inquiry {$inquiry->ticket_code} status to {$inquiry->status}"
        );

        return $this->successResponse($inquiry->fresh(), 'Support inquiry updated successfully.');
    }

    /**
     * Delete a support inquiry record.
     */
    public function destroyInquiry(string $id): JsonResponse
    {
        $inquiry = SupportInquiry::find($id);
        if (!$inquiry) {
            return $this->notFoundResponse('Support inquiry not found.');
        }

        $ticketCode = $inquiry->ticket_code;
        $inquiry->delete();

        AuditLogger::log(
            'support_inquiry_deleted',
            'SupportInquiry',
            (int) $id,
            "Deleted support inquiry {$ticketCode}"
        );

        return $this->successResponse(null, 'Support inquiry deleted successfully.');
    }

    /**
     * Shared validation rules for Help Center item creation and updates.
     *
     * @return array<string, mixed>
     */
    private function validateItem(Request $request, bool $isUpdate): array
    {
        $req = $isUpdate ? 'sometimes|required' : 'required';

        return $request->validate([
            'type' => [$req, Rule::in(SupportItem::TYPES)],
            'title' => "{$req}|string|max:255",
            'subtitle' => 'nullable|string|max:255',
            'category' => "{$req}|string|max:100",
            'content' => "{$req}|string|max:5000",
            'tag' => 'nullable|string|max:100',
            'dial_number' => 'nullable|string|max:50',
            'full_number' => 'nullable|string|max:100',
            'hours' => 'nullable|string|max:100',
            'location' => 'nullable|string|max:150',
            'image_url' => 'nullable|string|max:500',
            'sort_order' => 'nullable|integer|min:0|max:9999',
            'is_active' => 'nullable|boolean',
        ]);
    }
}

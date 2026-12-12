<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Models\Business;
use App\Models\User;
use App\Services\AnnouncementDispatcher;
use App\Services\AuditLogger;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;

class AdminAnnouncementController extends Controller
{
    use ApiResponse;

    private const MAX_SPECIFIC_USERS = 500;

    public function __construct(private AnnouncementDispatcher $dispatcher)
    {
    }

    /**
     * Announcement history with filters and summary stats.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Announcement::query()->with('creator:id,name');

        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        if ($request->filled('category') && $request->category !== 'all') {
            $query->where('category', $request->category);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('title', 'like', "%{$search}%")
                  ->orWhere('message', 'like', "%{$search}%");
            });
        }

        $perPage = min(50, max(1, (int) $request->query('per_page', 10)));
        $page = $query->orderByDesc('created_at')->orderByDesc('id')->paginate($perPage);

        $businessIds = collect($page->items())
            ->map(fn (Announcement $a) => $a->audience_filter['business_id'] ?? null)
            ->filter()
            ->unique()
            ->values();
        $businessNames = $businessIds->isEmpty()
            ? collect()
            : Business::whereIn('id', $businessIds)->pluck('name', 'id');

        $items = collect($page->items())->map(fn (Announcement $a) => $this->present($a, $businessNames));

        $stats = [
            'total' => Announcement::count(),
            'sent' => Announcement::where('status', Announcement::STATUS_SENT)->count(),
            'scheduled' => Announcement::where('status', Announcement::STATUS_SCHEDULED)->count(),
            'recipients' => (int) Announcement::where('status', Announcement::STATUS_SENT)->sum('recipients_count'),
        ];

        return response()->json([
            'success' => true,
            'data' => $items,
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
                'stats' => $stats,
            ],
        ]);
    }

    /**
     * How many users an announcement would reach, before it is sent.
     */
    public function preview(Request $request): JsonResponse
    {
        $validated = $request->validate($this->audienceRules() + [
            'category' => ['required', Rule::in(Announcement::CATEGORIES)],
        ]);

        return $this->successResponse(
            $this->dispatcher->preview(
                $validated['audience'],
                $this->buildFilter($validated),
                $validated['category']
            ),
            'Audience preview calculated.'
        );
    }

    /**
     * Search businesses or users for the audience pickers.
     */
    public function lookup(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'type' => ['required', Rule::in(['business', 'user'])],
            'search' => ['nullable', 'string', 'max:100'],
        ]);
        $search = trim((string) ($validated['search'] ?? ''));

        if ($validated['type'] === 'business') {
            $results = Business::query()
                ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
                ->orderBy('name')
                ->limit(20)
                ->get(['id', 'name']);
        } else {
            $results = User::query()
                ->where('status', 'Active')
                ->when($search !== '', function ($q) use ($search) {
                    $q->where(function ($inner) use ($search) {
                        $inner->where('name', 'like', "%{$search}%")
                              ->orWhere('email', 'like', "%{$search}%");
                    });
                })
                ->orderBy('name')
                ->limit(20)
                ->get(['id', 'name', 'email', 'role']);
        }

        return $this->successResponse($results, 'Lookup results.');
    }

    /**
     * Send an announcement now, or schedule it for later.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate($this->audienceRules() + [
            'title' => ['required', 'string', 'max:150'],
            'message' => ['required', 'string', 'max:2000'],
            'category' => ['required', Rule::in(Announcement::CATEGORIES)],
            'link' => ['nullable', 'string', 'max:255'],
            'send_email' => ['nullable', 'boolean'],
            'scheduled_at' => ['nullable', 'date', 'after:now'],
        ]);

        $filter = $this->buildFilter($validated);
        $scheduledAt = !empty($validated['scheduled_at']) ? Carbon::parse($validated['scheduled_at']) : null;

        $preview = $this->dispatcher->preview($validated['audience'], $filter, $validated['category']);
        if ($preview['deliverable'] === 0) {
            return $this->errorResponse('No active users match this audience.', 422);
        }

        $announcement = Announcement::create([
            'title' => $validated['title'],
            'message' => $validated['message'],
            'category' => $validated['category'],
            'link' => $validated['link'] ?? null,
            'audience' => $validated['audience'],
            'audience_filter' => $filter ?: null,
            'send_email' => (bool) ($validated['send_email'] ?? false),
            'status' => Announcement::STATUS_SCHEDULED,
            'scheduled_at' => $scheduledAt ?? now(),
            'created_by' => $request->user()?->id,
        ]);

        if ($scheduledAt === null) {
            $announcement = $this->dispatcher->dispatch($announcement);
        }

        AuditLogger::log(
            $scheduledAt ? 'announcement_scheduled' : 'announcement_sent',
            'Announcement',
            $announcement->id,
            ($scheduledAt ? 'Scheduled' : 'Sent') . " announcement \"{$announcement->title}\" to {$announcement->audience}",
            null,
            [
                'audience' => $announcement->audience,
                'audience_filter' => $announcement->audience_filter,
                'category' => $announcement->category,
                'send_email' => $announcement->send_email,
                'scheduled_at' => $announcement->scheduled_at?->toIso8601String(),
                'recipients_count' => $announcement->recipients_count,
            ]
        );

        if ($announcement->status === Announcement::STATUS_FAILED) {
            return $this->errorResponse('The announcement could not be delivered. Please try again.', 500, [
                'announcement' => $this->present($announcement->load('creator:id,name')),
            ]);
        }

        return $this->createdResponse(
            $this->present($announcement->load('creator:id,name')),
            $scheduledAt ? 'Announcement scheduled.' : 'Announcement sent.'
        );
    }

    /**
     * Cancel a scheduled announcement that has not gone out yet.
     */
    public function cancel(int $id): JsonResponse
    {
        $updated = Announcement::where('id', $id)
            ->where('status', Announcement::STATUS_SCHEDULED)
            ->update(['status' => Announcement::STATUS_CANCELLED, 'updated_at' => now()]);

        if ($updated === 0) {
            return $this->errorResponse('Only scheduled announcements can be cancelled.', 422);
        }

        $announcement = Announcement::with('creator:id,name')->findOrFail($id);
        AuditLogger::log('announcement_cancelled', 'Announcement', $announcement->id, "Cancelled scheduled announcement \"{$announcement->title}\"");

        return $this->successResponse($this->present($announcement), 'Announcement cancelled.');
    }

    /**
     * Remove a sent announcement from every recipient's inbox.
     */
    public function recall(int $id): JsonResponse
    {
        $announcement = Announcement::with('creator:id,name')->findOrFail($id);

        if ($announcement->status !== Announcement::STATUS_SENT) {
            return $this->errorResponse('Only sent announcements can be recalled.', 422);
        }

        $removed = $this->dispatcher->recall($announcement);
        $announcement->forceFill(['status' => Announcement::STATUS_CANCELLED])->save();

        AuditLogger::log(
            'announcement_recalled',
            'Announcement',
            $announcement->id,
            "Recalled announcement \"{$announcement->title}\" ({$removed} notifications removed)"
        );

        return $this->successResponse(
            $this->present($announcement) + ['removed_count' => $removed],
            'Announcement recalled from user inboxes.'
        );
    }

    private function audienceRules(): array
    {
        return [
            'audience' => ['required', Rule::in(Announcement::AUDIENCES)],
            'business_id' => ['required_if:audience,business_customers', 'nullable', 'integer', 'exists:businesses,id'],
            'user_ids' => ['required_if:audience,specific_users', 'nullable', 'array', 'max:' . self::MAX_SPECIFIC_USERS],
            'user_ids.*' => ['integer', 'distinct'],
        ];
    }

    private function buildFilter(array $validated): array
    {
        return match ($validated['audience']) {
            'business_customers' => ['business_id' => (int) $validated['business_id']],
            'specific_users' => ['user_ids' => array_values(array_map('intval', $validated['user_ids'] ?? []))],
            default => [],
        };
    }

    private function present(Announcement $a, $businessNames = null): array
    {
        $filter = $a->audience_filter ?? [];
        $businessId = $filter['business_id'] ?? null;
        $businessName = null;
        if ($businessId) {
            $businessName = $businessNames?->get($businessId) ?? Business::where('id', $businessId)->value('name');
        }

        return [
            'id' => $a->id,
            'title' => $a->title,
            'message' => $a->message,
            'category' => $a->category,
            'link' => $a->link,
            'audience' => $a->audience,
            'audience_filter' => $filter,
            'business_name' => $businessName,
            'user_count' => isset($filter['user_ids']) ? count($filter['user_ids']) : null,
            'send_email' => $a->send_email,
            'status' => $a->status,
            'scheduled_at' => $a->scheduled_at?->toIso8601String(),
            'sent_at' => $a->sent_at?->toIso8601String(),
            'recipients_count' => $a->recipients_count,
            'skipped_count' => $a->skipped_count,
            'emailed_count' => $a->emailed_count,
            'failure_reason' => $a->failure_reason,
            'created_by' => $a->creator ? ['id' => $a->creator->id, 'name' => $a->creator->name] : null,
            'created_at' => $a->created_at?->toIso8601String(),
        ];
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ReportExport;
use App\Models\ReportTemplate;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\Reports\ReportExporter;
use App\Traits\ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Server-side report exports (complete files), their history, and saved export templates.
 * Datasets and detailed reports need the "reports" permission; audit-log exports need "tracking".
 */
class ReportExportController extends Controller
{
    use ApiResponse;

    public function __construct(private ReportExporter $exporter)
    {
    }

    // ---------------------------------------------------------------------
    // Exports and history
    // ---------------------------------------------------------------------

    /** Report history: the user's own exports (every export for a super admin). */
    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'kind' => ['nullable', Rule::in(array_keys(ReportExporter::KINDS))],
            'status' => 'nullable|in:processing,ready,failed,expired',
            'per_page' => 'nullable|integer|min:1|max:100',
        ]);
        $user = $request->user();

        $query = $this->visibleExports($user)
            ->with(['user:id,name', 'template:id,name'])
            ->when($request->filled('kind'), fn ($q) => $q->where('kind', $request->kind))
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->status))
            ->latest('id');

        $page = $query->paginate((int) $request->input('per_page', 10));

        return $this->successResponse(
            collect($page->items())->map(fn ($e) => $this->present($e, $user))->values(),
            'Report history retrieved successfully.',
            200,
            [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
                'kinds' => ReportExporter::kindsFor($user),
                'retention_days' => ReportExport::RETENTION_DAYS,
            ]
        );
    }

    /** Creates an export (from settings or from a template) and generates its file. */
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $request->validate([
            'template_id' => 'nullable|integer',
            'kind' => ['required_without:template_id', Rule::in(array_keys(ReportExporter::KINDS))],
            'format' => ['nullable', Rule::in(ReportExporter::FORMATS)],
            'name' => 'nullable|string|max:150',
            'params' => 'nullable|array',
        ]);

        $template = null;
        if ($request->filled('template_id')) {
            $template = $this->visibleTemplates($user)->find($request->integer('template_id'));
            if (! $template) {
                return $this->errorResponse('Template not found.', 404);
            }
        }

        $kind = $template?->kind ?? $request->input('kind');
        $format = $request->input('format') ?? $template?->format ?? 'xlsx';
        if (! ReportExporter::canUseKind($user, $kind)) {
            return $this->errorResponse('Access denied. You do not have permission to export this report.', 403);
        }

        $params = ReportExporter::normalize($kind, $format, $template?->params ?? (array) $request->input('params', []));
        $name = trim((string) $request->input('name', '')) ?: ($template?->name ?? ReportExporter::defaultName($kind, $params));

        $export = ReportExport::create([
            'user_id' => $user->id,
            'template_id' => $template?->id,
            'name' => Str::limit($name, 150, '…'),
            'kind' => $kind,
            'format' => $format,
            'params' => $params,
            'status' => 'processing',
        ]);
        $template?->update(['last_used_at' => now()]);

        $export = $this->exporter->run($export, $user);

        return $export->status === 'ready'
            ? $this->successResponse($this->present($export->load(['user:id,name', 'template:id,name']), $user), 'Export generated successfully.', 201)
            : $this->errorResponse($export->error ?? 'The export failed.', 500, ['export' => $this->present($export, $user)]);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $export = $this->visibleExports($request->user())->with(['user:id,name', 'template:id,name'])->find($id);
        return $export
            ? $this->successResponse($this->present($export, $request->user()), 'Export retrieved successfully.')
            : $this->errorResponse('Export not found.', 404);
    }

    /** Generates the same export again with today's data. */
    public function rerun(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $source = $this->visibleExports($user)->find($id);
        if (! $source) {
            return $this->errorResponse('Export not found.', 404);
        }

        $export = ReportExport::create([
            'user_id' => $user->id,
            'template_id' => $source->template_id,
            'name' => $source->name,
            'kind' => $source->kind,
            'format' => $source->format,
            'params' => ReportExporter::normalize($source->kind, $source->format, $source->params),
            'status' => 'processing',
        ]);
        $export = $this->exporter->run($export, $user);

        return $export->status === 'ready'
            ? $this->successResponse($this->present($export->load(['user:id,name', 'template:id,name']), $user), 'Export generated successfully.', 201)
            : $this->errorResponse($export->error ?? 'The export failed.', 500, ['export' => $this->present($export, $user)]);
    }

    public function download(Request $request, int $id): BinaryFileResponse|JsonResponse
    {
        $export = $this->visibleExports($request->user())->find($id);
        if (! $export) {
            return $this->errorResponse('Export not found.', 404);
        }
        $disk = Storage::disk('local');
        if ($export->status !== 'ready' || $export->expires_at?->isPast() || ! $export->file_path || ! $disk->exists($export->file_path)) {
            return $this->errorResponse('This file is no longer available. Run the export again.', 410);
        }

        AuditLogger::log('report.downloaded', 'ReportExport', $export->id, sprintf('Downloaded "%s"', $export->name));

        return response()->download($disk->path($export->file_path), $this->fileName($export), [
            'Content-Type' => $export->format === 'csv'
                ? 'text/csv; charset=UTF-8'
                : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Cache-Control' => 'no-store, private',
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $export = $this->visibleExports($request->user())->find($id);
        if (! $export) {
            return $this->errorResponse('Export not found.', 404);
        }
        if ($export->file_path) {
            Storage::disk('local')->delete($export->file_path);
        }
        $export->delete();
        AuditLogger::log('report.export_deleted', 'ReportExport', $id, sprintf('Deleted export "%s"', $export->name));

        return $this->successResponse(null, 'Export deleted.');
    }

    // ---------------------------------------------------------------------
    // Templates
    // ---------------------------------------------------------------------

    /** The user's own templates and those shared with everyone who can use their kind. */
    public function templates(Request $request): JsonResponse
    {
        $user = $request->user();
        $templates = $this->visibleTemplates($user)
            ->with('user:id,name')
            ->orderByRaw('user_id = ? desc', [$user->id])
            ->orderBy('name')
            ->get()
            ->map(fn ($t) => $this->presentTemplate($t, $user));

        return $this->successResponse($templates, 'Report templates retrieved successfully.');
    }

    public function storeTemplate(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $this->validateTemplate($request);
        if (! ReportExporter::canUseKind($user, $data['kind'])) {
            return $this->errorResponse('Access denied. You do not have permission to use this report type.', 403);
        }

        $template = ReportTemplate::create($data + ['user_id' => $user->id]);
        AuditLogger::log('report.template_created', 'ReportTemplate', $template->id, sprintf('Created report template "%s"', $template->name));

        return $this->successResponse($this->presentTemplate($template->load('user:id,name'), $user), 'Template saved.', 201);
    }

    public function updateTemplate(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $template = $this->visibleTemplates($user)->find($id);
        if (! $template) {
            return $this->errorResponse('Template not found.', 404);
        }
        if (! $this->canManage($template, $user)) {
            return $this->errorResponse('Only the person who made this template can change it.', 403);
        }

        $data = $this->validateTemplate($request);
        if (! ReportExporter::canUseKind($user, $data['kind'])) {
            return $this->errorResponse('Access denied. You do not have permission to use this report type.', 403);
        }
        $template->update($data);
        AuditLogger::log('report.template_updated', 'ReportTemplate', $template->id, sprintf('Updated report template "%s"', $template->name));

        return $this->successResponse($this->presentTemplate($template->load('user:id,name'), $user), 'Template updated.');
    }

    public function destroyTemplate(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $template = $this->visibleTemplates($user)->find($id);
        if (! $template) {
            return $this->errorResponse('Template not found.', 404);
        }
        if (! $this->canManage($template, $user)) {
            return $this->errorResponse('Only the person who made this template can delete it.', 403);
        }
        $template->delete();
        AuditLogger::log('report.template_deleted', 'ReportTemplate', $id, sprintf('Deleted report template "%s"', $template->name));

        return $this->successResponse(null, 'Template deleted.');
    }

    // ---------------------------------------------------------------------

    private function visibleExports(User $user): Builder
    {
        return ReportExport::query()
            ->whereIn('kind', ReportExporter::kindsFor($user))
            ->when(! $user->isSuperAdmin(), fn ($q) => $q->where('user_id', $user->id));
    }

    private function visibleTemplates(User $user): Builder
    {
        return ReportTemplate::query()
            ->whereIn('kind', ReportExporter::kindsFor($user))
            ->where(fn ($q) => $q->where('user_id', $user->id)->orWhere('is_shared', true));
    }

    private function canManage(ReportTemplate $template, User $user): bool
    {
        return $template->user_id === $user->id || $user->isSuperAdmin();
    }

    private function validateTemplate(Request $request): array
    {
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'description' => 'nullable|string|max:255',
            'kind' => ['required', Rule::in(array_keys(ReportExporter::KINDS))],
            'format' => ['nullable', Rule::in(ReportExporter::FORMATS)],
            'params' => 'nullable|array',
            'is_shared' => 'nullable|boolean',
        ]);
        $data['format'] ??= 'xlsx';
        $data['is_shared'] = (bool) ($data['is_shared'] ?? false);
        $data['params'] = ReportExporter::normalize($data['kind'], $data['format'], $data['params'] ?? []);

        return $data;
    }

    private function fileName(ReportExport $export): string
    {
        $slug = Str::slug(Str::limit($export->name, 80, '')) ?: 'report';
        return "{$slug}-" . $export->created_at->format('Y-m-d') . ".{$export->format}";
    }

    private function present(ReportExport $e, User $user): array
    {
        $available = $e->status === 'ready' && ! $e->expires_at?->isPast() && $e->file_path && Storage::disk('local')->exists($e->file_path);

        return [
            'id' => $e->id,
            'name' => $e->name,
            'kind' => $e->kind,
            'format' => $e->format,
            'params' => $e->params,
            'filters_label' => ReportExporter::describeFilters($e->kind, $e->params ?? []),
            'status' => $e->status === 'ready' && ! $available ? 'expired' : $e->status,
            'row_count' => $e->row_count,
            'sheets' => $e->sheets,
            'file_name' => $available ? $this->fileName($e) : null,
            'file_size' => $e->file_size,
            'duration_ms' => $e->duration_ms,
            'error' => $e->error,
            'created_at' => $e->created_at?->toIso8601String(),
            'completed_at' => $e->completed_at?->toIso8601String(),
            'expires_at' => $e->expires_at?->toIso8601String(),
            'user' => $e->user ? ['id' => $e->user->id, 'name' => $e->user->name] : null,
            'template' => $e->template ? ['id' => $e->template->id, 'name' => $e->template->name] : null,
            'is_mine' => $e->user_id === $user->id,
        ];
    }

    private function presentTemplate(ReportTemplate $t, User $user): array
    {
        return [
            'id' => $t->id,
            'name' => $t->name,
            'description' => $t->description,
            'kind' => $t->kind,
            'format' => $t->format,
            'params' => $t->params,
            'filters_label' => ReportExporter::describeFilters($t->kind, $t->params ?? []),
            'is_shared' => $t->is_shared,
            'last_used_at' => $t->last_used_at?->toIso8601String(),
            'created_at' => $t->created_at?->toIso8601String(),
            'user' => $t->user ? ['id' => $t->user->id, 'name' => $t->user->name] : null,
            'can_manage' => $this->canManage($t, $user),
        ];
    }
}

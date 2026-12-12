<?php

namespace App\Services\Reports;

use App\Models\AuditLog;
use App\Models\ReportExport;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\Reports\Export\DatasetExports;
use App\Services\Reports\Export\SheetWriter;
use Carbon\Carbon;
use Generator;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Builds report files on the server: complete (no client-side row limits), recorded in
 * the report history and in the audit log.
 *
 * Kinds: "datasets" (raw records), "insights" (the detailed report sections) and
 * "audit" (the audit log, as filtered on the Users Tracking page).
 */
class ReportExporter
{
    /** Kind => the permission needed to create, see and download it. */
    public const KINDS = ['datasets' => 'reports', 'insights' => 'reports', 'audit' => 'tracking'];

    public const KIND_LABELS = ['datasets' => 'Datasets', 'insights' => 'Detailed report', 'audit' => 'Audit log'];

    public const FORMATS = ['xlsx', 'csv'];

    private const RANGE_KEYS = ['range', 'from', 'to'];

    private const LOCATION_KEYS = ['province_id', 'business_id', 'category_id', 'booking_type'];

    private const AUDIT_KEYS = ['role', 'action', 'entity_type', 'user_id', 'search', 'period'];

    /** The Users Tracking page's quick periods (rolling windows, as on that page). */
    private const AUDIT_PERIODS = ['today' => 'Today', '7d' => 'Past 7 days', '30d' => 'Past 30 days'];

    private const DISK = 'local';

    public function __construct(private ReportInsights $insights)
    {
    }

    public static function canUseKind(User $user, string $kind): bool
    {
        return isset(self::KINDS[$kind]) && ($user->isSuperAdmin() || $user->hasAnyPermission([self::KINDS[$kind]]));
    }

    /** Kinds this user may export (and see in the history). */
    public static function kindsFor(User $user): array
    {
        return array_values(array_filter(array_keys(self::KINDS), fn ($k) => self::canUseKind($user, $k)));
    }

    /**
     * Checks the settings of an export and keeps only the ones its kind uses.
     *
     * @throws ValidationException
     */
    public static function normalize(string $kind, string $format, array $params): array
    {
        $rules = [
            'range' => 'nullable|string|max:20',
            'from' => 'nullable|date_format:Y-m-d',
            'to' => 'nullable|date_format:Y-m-d|after_or_equal:from',
        ];
        $keep = self::RANGE_KEYS;

        if ($kind === 'datasets') {
            $rules += [
                'datasets' => 'required|array|min:1',
                'datasets.*' => 'string|distinct|in:' . implode(',', DatasetExports::keys()),
                'status' => 'nullable|in:all,active,pending,other',
                'province_id' => 'nullable|integer|min:1',
                'business_id' => 'nullable|integer|min:1',
                'category_id' => 'nullable|integer|min:1',
                'booking_type' => 'nullable|string|max:40',
            ];
            $keep = array_merge($keep, ['datasets', 'status'], self::LOCATION_KEYS);
        } elseif ($kind === 'insights') {
            $rules += [
                'sections' => 'required|array|min:1',
                'sections.*' => 'string|distinct|in:' . implode(',', ReportInsights::SECTIONS),
                'province_id' => 'nullable|integer|min:1',
                'business_id' => 'nullable|integer|min:1',
                'category_id' => 'nullable|integer|min:1',
                'booking_type' => 'nullable|string|max:40',
            ];
            $keep = array_merge($keep, ['sections'], self::LOCATION_KEYS);
        } else {
            $rules += Arr::only(AuditLogFilters::rules(), self::AUDIT_KEYS);
            $keep = array_merge($keep, self::AUDIT_KEYS);
        }

        $clean = Validator::make($params, $rules)->validate();
        // Empty values and "all" filter choices mean "no filter". ("all" stays a valid range.)
        $clean = array_filter(
            Arr::only($clean, $keep),
            fn ($v, $k) => $v !== null && $v !== '' && $v !== [] && ($k === 'range' || $v !== 'all'),
            ARRAY_FILTER_USE_BOTH
        );
        $clean['range'] ??= 'this_month';
        if (isset($clean['datasets'])) {
            // Keep the standard order whatever order they were picked in.
            $clean['datasets'] = array_values(array_intersect(DatasetExports::keys(), $clean['datasets']));
        }
        if (isset($clean['sections'])) {
            $clean['sections'] = array_values(array_intersect(ReportInsights::SECTIONS, $clean['sections']));
        }

        // Resolves the period now so a bad range is refused before anything is recorded.
        ReportQuery::fromParams(Arr::only($clean, array_merge(self::RANGE_KEYS, self::LOCATION_KEYS)));

        if ($format === 'csv') {
            $sheets = match ($kind) {
                'datasets' => count($clean['datasets']),
                'insights' => 2, // a section is several tables
                'audit' => 1,
            };
            if ($sheets !== 1) {
                throw ValidationException::withMessages([
                    'format' => $kind === 'insights'
                        ? 'Detailed reports have several tables. Choose Excel.'
                        : 'A CSV file holds one dataset. Choose one dataset or Excel.',
                ]);
            }
        }

        return $clean;
    }

    /** A readable default name, such as "Bookings, Payments · This Month". */
    public static function defaultName(string $kind, array $params): string
    {
        $what = match ($kind) {
            'datasets' => count($params['datasets']) === count(DatasetExports::LABELS)
                ? 'All datasets'
                : implode(', ', array_map(fn ($k) => DatasetExports::LABELS[$k], $params['datasets'])),
            'insights' => 'Detailed report: ' . implode(', ', array_map('ucfirst', $params['sections'])),
            'audit' => 'Audit log',
        };
        if ($kind === 'audit' && isset($params['period'])) {
            return "{$what} · " . self::AUDIT_PERIODS[$params['period']];
        }
        $range = ($params['range'] ?? '') === 'custom'
            ? ($params['from'] ?? '?') . ' to ' . ($params['to'] ?? '?')
            : Str::of($params['range'] ?? 'this_month')->replace('_', ' ')->title();

        return Str::limit("{$what} · {$range}", 150, '…');
    }

    /** Generates the file of a "processing" export and marks it ready (or failed). */
    public function run(ReportExport $export, User $user): ReportExport
    {
        $started = microtime(true);
        $dir = 'report-exports/' . now()->format('Y/m');
        $relative = sprintf('%s/%d-%s.%s', $dir, $export->id, Str::slug(Str::limit($export->name, 60, '')) ?: 'report', $export->format);
        $disk = Storage::disk(self::DISK);
        $disk->makeDirectory($dir);
        $absolute = $disk->path($relative);

        try {
            @set_time_limit(300);
            $params = $export->params;
            $rq = ReportQuery::fromParams(Arr::only($params, array_merge(self::RANGE_KEYS, ['status'], self::LOCATION_KEYS)));
            $writer = SheetWriter::for($export->format, $absolute);
            $notes = [];

            $sheets = match ($export->kind) {
                'datasets' => $this->writeDatasets($writer, $rq, $params['datasets'], $notes),
                'insights' => $this->writeInsights($writer, $rq, $params['sections'], $notes),
                'audit' => $this->writeAudit($writer, $rq, $params),
            };
            // A large dataset can span several Excel sheets. Record each physical sheet.
            $sheets = array_merge(...array_map(
                fn ($sheet) => array_map(
                    fn ($part) => $part + Arr::only($sheet, ['key']),
                    $sheet['parts'] ?? [$sheet]
                ),
                $sheets
            ));

            if ($export->format === 'xlsx') {
                $writer->addSheet('Report info', [
                    ['key' => 'field', 'label' => 'Field', 'type' => 'string', 'width' => 26, 'style' => 'label'],
                    ['key' => 'value', 'label' => 'Value', 'type' => 'text', 'width' => 90],
                ], $this->infoRows($export, $user, $rq, $sheets, $notes), ['freeze' => false, 'filter' => false, 'first' => true]);
            }
            $writer->close();

            $export->update([
                'status' => 'ready',
                'row_count' => array_sum(array_column($sheets, 'rows')),
                'sheets' => $sheets,
                'file_path' => $relative,
                'file_size' => filesize($absolute) ?: null,
                'duration_ms' => (int) round((microtime(true) - $started) * 1000),
                'completed_at' => now(),
                'expires_at' => now()->addDays(ReportExport::RETENTION_DAYS),
                'error' => null,
            ]);

            AuditLogger::log(
                'report.exported',
                'ReportExport',
                $export->id,
                sprintf('Exported "%s" (%s, %s rows)', $export->name, strtoupper($export->format), number_format($export->row_count)),
                null,
                ['kind' => $export->kind, 'format' => $export->format, 'params' => $export->params, 'rows' => $export->row_count]
            );
        } catch (Throwable $e) {
            @unlink($absolute);
            Log::error('Report export failed', ['export_id' => $export->id, 'error' => $e->getMessage()]);
            $export->update([
                'status' => 'failed',
                'error' => $e instanceof ValidationException
                    ? Str::limit(collect($e->errors())->flatten()->first() ?? 'Invalid export settings.', 250)
                    : 'The file could not be generated. Try again, or narrow the period.',
                'duration_ms' => (int) round((microtime(true) - $started) * 1000),
                'completed_at' => now(),
            ]);
        }

        return $export->refresh();
    }

    // ---------------------------------------------------------------------
    // Sheets
    // ---------------------------------------------------------------------

    private function writeDatasets(SheetWriter $writer, ReportQuery $rq, array $datasets, array &$notes): array
    {
        $sheets = [];
        foreach ($datasets as $key) {
            $rows = DatasetExports::rows($key, $rq);
            if ($rows === null) {
                $notes[] = DatasetExports::LABELS[$key] . ' left out: this dataset cannot be narrowed by the chosen filters.';
                continue;
            }
            $sheets[] = $writer->addSheet(DatasetExports::LABELS[$key], DatasetExports::columns($key), $rows) + ['key' => $key];
        }
        if ($sheets === []) {
            $sheets[] = $writer->addSheet('No data', [['key' => 'note', 'label' => 'Note', 'type' => 'text', 'width' => 80]], [
                ['note' => 'None of the chosen datasets can be narrowed by the chosen filters.'],
            ], ['filter' => false]);
        }
        return $sheets;
    }

    private function writeInsights(SheetWriter $writer, ReportQuery $rq, array $sections, array &$notes): array
    {
        $sheets = [];
        foreach ($sections as $section) {
            $data = $this->insights->section($section, $rq);
            $title = ucfirst($section);
            if (! ($data['available'] ?? true)) {
                $notes[] = "{$title} left out: not available with the chosen filters.";
                continue;
            }
            unset($data['section'], $data['range'], $data['available']);

            $summary = [];
            $tables = [];
            $this->flatten($data, '', $summary, $tables, $notes, $title);

            if ($summary !== []) {
                $sheets[] = $writer->addSheet("{$title} summary", [
                    ['key' => 'metric', 'label' => 'Metric', 'type' => 'string', 'width' => 34],
                    ['key' => 'value', 'label' => 'Value', 'type' => 'number', 'width' => 18],
                ], $summary, ['filter' => false]) + ['key' => $section];
            }
            foreach ($tables as $name => $rows) {
                $sheets[] = $writer->addSheet("{$title} - {$name}", self::inferColumns($rows), $rows) + ['key' => $section];
            }
        }
        return $sheets;
    }

    /**
     * Splits a section's data into scalar metrics (one summary sheet) and lists of rows
     * (one sheet each). Nested objects are walked with their path as a prefix.
     */
    private function flatten(array $data, string $prefix, array &$summary, array &$tables, array &$notes, string $title): void
    {
        foreach ($data as $key => $value) {
            $path = $prefix === '' ? (string) $key : "{$prefix} {$key}";
            if ($value === null) {
                if ($prefix === '' || ! str_starts_with($prefix, 'summary')) {
                    $notes[] = "{$title}: " . self::humanize($path) . ' not available with the chosen filters.';
                }
                continue;
            }
            if (! is_array($value)) {
                $summary[] = ['metric' => self::humanize(preg_replace('/^summary ?/', '', $path) ?: $path), 'value' => $value];
                continue;
            }
            if ($value === []) {
                $tables[self::humanize($path)] = [];
                continue;
            }
            if (array_is_list($value)) {
                if (is_array($value[0])) {
                    $tables[self::humanize($path)] = array_map(
                        fn ($row) => array_map(fn ($v) => is_array($v) ? json_encode($v, JSON_UNESCAPED_UNICODE) : $v, $row),
                        $value
                    );
                } else {
                    $summary[] = ['metric' => self::humanize($path), 'value' => implode(', ', $value)];
                }
                continue;
            }
            $this->flatten($value, $path, $summary, $tables, $notes, $title);
        }
    }

    /** Column definitions for a list of rows, with types guessed from keys and values. */
    private static function inferColumns(array $rows): array
    {
        $keys = [];
        foreach ($rows as $row) {
            foreach (array_keys($row) as $k) {
                $keys[$k] = true;
            }
        }
        if ($keys === []) {
            return [['key' => 'note', 'label' => 'No rows in this period', 'type' => 'string']];
        }

        $money = '/(amount|revenue|value|commission|refunds|payouts|owed|business_share|price)/';
        $percent = '/(_rate$|^rate$|share_of|from_previous|_pct$|percent)/';

        return array_map(function ($k) use ($rows, $money, $percent) {
            $values = array_filter(array_column($rows, $k), fn ($v) => $v !== null && $v !== '');
            $numeric = $values !== [] && count(array_filter($values, 'is_numeric')) === count($values);
            $type = match (true) {
                ! $numeric => 'string',
                $k === 'id' || str_ends_with($k, '_id') => 'id',
                (bool) preg_match($percent, $k) => 'percent',
                (bool) preg_match($money, $k) => 'money',
                count(array_filter($values, 'is_int')) === count($values) => 'int',
                default => 'number',
            };
            $label = self::humanize($k) . ($type === 'percent' ? ' (%)' : '');
            return ['key' => $k, 'label' => $label, 'type' => $type];
        }, array_keys($keys));
    }

    private function writeAudit(SheetWriter $writer, ReportQuery $rq, array $params): array
    {
        $query = AuditLog::query();
        AuditLogFilters::apply($query, Arr::only($params, self::AUDIT_KEYS));
        if (isset($params['period'])) {
            // From the Users Tracking page: its rolling period, so the file matches the list.
            AuditLogFilters::applyDates($query, ['period' => $params['period']]);
        } elseif ($rq->rangeKey !== 'all') {
            $query->whereBetween('created_at', $rq->between());
        }
        $query->select('id', 'created_at', 'user_id', 'user_name', 'user_role', 'action', 'entity_type', 'entity_id',
            'description', 'ip_address', 'old_values', 'new_values');

        $rows = (function () use ($query): Generator {
            foreach ($query->lazyByIdDesc(1000) as $log) {
                yield [
                    'id' => $log->id,
                    'created_at' => $log->created_at,
                    'user' => $log->user_name ?: ($log->user_id ? "User #{$log->user_id}" : 'System'),
                    'role' => Str::of(User::normalizeRole((string) $log->user_role))->replace('_', ' ')->title()->toString(),
                    'action' => $log->action,
                    'entity_type' => $log->entity_type,
                    'entity_id' => $log->entity_id,
                    'description' => $log->description,
                    'ip_address' => $log->ip_address,
                    'old_values' => $log->old_values ?: null,
                    'new_values' => $log->new_values ?: null,
                ];
            }
        })();

        return [$writer->addSheet('Audit log', [
            ['key' => 'id', 'label' => 'ID', 'type' => 'id', 'width' => 8],
            ['key' => 'created_at', 'label' => 'Time', 'type' => 'datetime'],
            ['key' => 'user', 'label' => 'User', 'type' => 'string', 'width' => 22],
            ['key' => 'role', 'label' => 'Role', 'type' => 'string', 'width' => 18],
            ['key' => 'action', 'label' => 'Action', 'type' => 'string', 'width' => 26],
            ['key' => 'entity_type', 'label' => 'Entity', 'type' => 'string', 'width' => 18],
            ['key' => 'entity_id', 'label' => 'Entity ID', 'type' => 'id'],
            ['key' => 'description', 'label' => 'Description', 'type' => 'text', 'width' => 50],
            ['key' => 'ip_address', 'label' => 'IP address', 'type' => 'string', 'width' => 16],
            ['key' => 'old_values', 'label' => 'Before', 'type' => 'text', 'width' => 40],
            ['key' => 'new_values', 'label' => 'After', 'type' => 'text', 'width' => 40],
        ], $rows) + ['key' => 'audit']];
    }

    /** The "Report info" sheet: what the file holds and how it was made. */
    private function infoRows(ReportExport $export, User $user, ReportQuery $rq, array $sheets, array $notes): array
    {
        $p = $export->params;
        $rows = [
            ['field' => 'Report', 'value' => $export->name],
            ['field' => 'Type', 'value' => self::KIND_LABELS[$export->kind]],
            ['field' => 'Period', 'value' => match (true) {
                isset($p['period']) => self::AUDIT_PERIODS[$p['period']],
                $rq->rangeKey === 'all' => 'All time',
                default => $rq->start->format('j M Y') . ' – ' . $rq->end->format('j M Y'),
            }],
            ['field' => 'Filters', 'value' => self::describeFilters($export->kind, $p) ?: 'None'],
            ['field' => 'Generated by', 'value' => $user->name . ' (' . Str::of(User::normalizeRole($user->role))->replace('_', ' ')->title() . ')'],
            ['field' => 'Generated at', 'value' => Carbon::now()->format('j M Y, H:i') . ' (' . config('app.timezone') . ')'],
        ];
        foreach ($sheets as $sheet) {
            $rows[] = [
                'field' => 'Sheet: ' . $sheet['name'],
                'value' => number_format($sheet['rows']) . ' rows' . ($sheet['truncated'] ? ' (cut at ' . number_format(SheetWriter::MAX_ROWS) . ' rows: narrow the period)' : ''),
            ];
        }
        if ($export->kind === 'datasets' && in_array('payouts', $p['datasets'], true)) {
            $notes[] = 'Bank account numbers show only their last 4 digits.';
        }
        if ($export->kind === 'datasets') {
            $notes[] = 'Rows are records created in the period. Amounts are in the currency shown on each row.';
        }
        foreach ($notes as $note) {
            $rows[] = ['field' => 'Note', 'value' => $note];
        }
        return $rows;
    }

    public static function describeFilters(string $kind, array $p): string
    {
        $parts = [];
        if (! empty($p['status'])) {
            $parts[] = 'Status: ' . ucfirst($p['status']);
        }
        $lookup = fn (string $table, $id) => DB::table($table)->where('id', $id)->value('name') ?? "#{$id}";
        if (! empty($p['province_id'])) {
            $parts[] = 'Province: ' . $lookup('provinces', $p['province_id']);
        }
        if (! empty($p['business_id'])) {
            $parts[] = 'Business: ' . $lookup('businesses', $p['business_id']);
        }
        if (! empty($p['category_id'])) {
            $parts[] = 'Category: ' . $lookup('categories', $p['category_id']);
        }
        if (! empty($p['booking_type'])) {
            $parts[] = 'Booking type: ' . ucfirst($p['booking_type']);
        }
        if ($kind === 'audit') {
            foreach (['role' => 'Role', 'action' => 'Action', 'entity_type' => 'Entity', 'user_id' => 'User ID', 'search' => 'Search'] as $k => $label) {
                if (! empty($p[$k])) {
                    $parts[] = "{$label}: {$p[$k]}";
                }
            }
        }
        return implode('; ', $parts);
    }

    private static function humanize(string $key): string
    {
        $text = Str::of($key)->replace(['_', '.'], ' ')->squish()->lower()->ucfirst()->toString();
        return preg_replace('/\b(\d+) (\d+)\b/', '$1–$2', $text) ?? $text;
    }
}

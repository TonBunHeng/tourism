<?php

namespace App\Services\Reports;

use Carbon\Carbon;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * The date range and filters of one report request, plus the query helpers every
 * report section shares (scoped table queries, status groups, time buckets).
 */
class ReportQuery
{
    /**
     * Datasets the report can chart. "active" statuses are counted as active / settled,
     * "pending" as waiting, anything else (cancelled, inactive, completed events…) as other.
     * Status matching is case-insensitive.
     */
    public const DATASETS = [
        'places' => ['table' => 'places', 'active' => ['active'], 'pending' => ['pending']],
        'events' => ['table' => 'events', 'active' => ['upcoming', 'ongoing', 'scheduled'], 'pending' => []],
        'users' => ['table' => 'users', 'active' => ['active'], 'pending' => []],
        'reviews' => ['table' => 'reviews', 'active' => ['approved'], 'pending' => ['pending', 'flagged']],
        'categories' => ['table' => 'categories', 'active' => ['active'], 'pending' => []],
        'bookings' => ['table' => 'bookings', 'active' => ['confirmed', 'completed'], 'pending' => ['pending']],
        'tours' => ['table' => 'tours', 'active' => ['active'], 'pending' => ['pending', 'draft']],
        'payments' => ['table' => 'payments', 'active' => ['paid'], 'pending' => ['pending']],
        'payouts' => ['table' => 'payouts', 'active' => ['approved', 'completed'], 'pending' => ['pending']],
    ];

    /**
     * Which filters each table can honour. A table that cannot honour an active
     * filter is left out of the report instead of being shown unfiltered.
     */
    public const SCOPES = [
        'places' => ['table' => 'places', 'filters' => ['province_id', 'category_id']],
        'events' => ['table' => 'events', 'filters' => ['province_id', 'business_id']],
        'tours' => ['table' => 'tours', 'filters' => ['province_id']],
        'users' => ['table' => 'users', 'filters' => []],
        'categories' => ['table' => 'categories', 'filters' => ['category_id']],
        'reviews' => ['table' => 'reviews', 'filters' => ['province_id', 'business_id', 'category_id']],
        'bookings' => ['table' => 'bookings', 'filters' => ['province_id', 'business_id', 'category_id', 'booking_type']],
        'payments' => ['table' => 'payments', 'filters' => ['province_id', 'business_id', 'category_id', 'booking_type']],
        'payouts' => ['table' => 'payouts', 'filters' => ['province_id', 'business_id', 'category_id']],
        'commission' => ['table' => 'commission_transactions', 'filters' => ['province_id', 'business_id', 'category_id', 'booking_type']],
        'refunds' => ['table' => 'refunds', 'filters' => ['province_id', 'business_id', 'category_id', 'booking_type']],
        'favorites' => ['table' => 'favorites', 'filters' => ['province_id', 'category_id']],
    ];

    public const FILTER_KEYS = ['province_id', 'business_id', 'category_id', 'booking_type'];

    /** Old "timeframe" values still accepted, mapped to range presets. */
    private const LEGACY_TIMEFRAMES = ['day' => 'today', 'week' => '7d', 'month' => 'this_month', 'year' => 'this_year'];

    /** Readable names for stored payment_method values. Unknown values are title-cased. */
    private const PAYMENT_METHOD_LABELS = [
        'abapay_khqr' => 'ABA KHQR',
        'khqr' => 'KHQR / Bakong',
        'bakong' => 'KHQR / Bakong',
        'aba_payway' => 'ABA PayWay',
        'acleda' => 'ACLEDA',
        'card' => 'Debit & Credit Cards',
        'cards' => 'Debit & Credit Cards',
        'credit_card' => 'Debit & Credit Cards',
        'cash' => 'Cash',
    ];

    public function __construct(
        public readonly Carbon $now,
        public readonly string $rangeKey,
        public readonly Carbon $start,
        public readonly Carbon $end,
        public readonly ?Carbon $prevStart,
        public readonly ?Carbon $prevEnd,
        /** @var array{status:?string, province_id:?int, business_id:?int, category_id:?int, booking_type:?string} */
        public readonly array $filters,
    ) {
    }

    public static function rules(): array
    {
        return [
            'range' => 'nullable|string|max:20',
            'timeframe' => 'nullable|string|max:20',
            'from' => 'nullable|date_format:Y-m-d',
            'to' => 'nullable|date_format:Y-m-d|after_or_equal:from',
            'compare' => 'nullable|in:0,1,true,false',
            'dataset' => 'nullable|string|max:30',
            'status' => 'nullable|string|max:20',
            'province_id' => 'nullable|integer|min:1',
            'business_id' => 'nullable|integer|min:1',
            'category_id' => 'nullable|integer|min:1',
            'booking_type' => 'nullable|string|max:40',
        ];
    }

    /** Validates the request and resolves its range and filters. */
    public static function fromRequest(Request $request): self
    {
        $request->validate(self::rules());
        $now = Carbon::now();
        [$key, $start, $end, $prevStart, $prevEnd] = self::resolveRange($request, $now);

        return new self($now, $key, $start, $end, $prevStart, $prevEnd, self::resolveFilters($request));
    }

    /** Same as fromRequest() for stored parameters (export templates and history). */
    public static function fromParams(array $params): self
    {
        $params = array_filter($params, fn ($v) => $v !== null && $v !== '' && ! is_array($v));
        return self::fromRequest(Request::create('/', 'GET', $params));
    }

    /** The same filters over another period (used for the previous-period comparison). */
    public function forPeriod(Carbon $start, Carbon $end): self
    {
        return new self($this->now, $this->rangeKey, $start, $end, null, null, $this->filters);
    }

    public function hasPrevious(): bool
    {
        return $this->prevStart !== null;
    }

    /** True when a location / business / category / booking-type filter is set. */
    public function narrowed(): bool
    {
        foreach (self::FILTER_KEYS as $name) {
            if ($this->filters[$name] !== null) {
                return true;
            }
        }
        return false;
    }

    /** [start, end] of the range, for whereBetween. */
    public function between(): array
    {
        return [$this->start, $this->end];
    }

    // ---------------------------------------------------------------------
    // Range and filters
    // ---------------------------------------------------------------------

    /**
     * Turns the range query into start / end and the previous period to compare with.
     * "To date" presets (this month, this year…) compare with the same stretch of the
     * previous month / year; rolling and custom ranges compare with the equal-length
     * period right before.
     *
     * @return array{0:string, 1:Carbon, 2:Carbon, 3:?Carbon, 4:?Carbon}
     */
    private static function resolveRange(Request $request, Carbon $now): array
    {
        $key = strtolower(trim((string) $request->query('range', '')));
        if ($key === '') {
            $key = strtolower(trim((string) $request->query('timeframe', 'this_year')));
        }
        $key = self::LEGACY_TIMEFRAMES[$key] ?? $key;

        $prevStart = null;
        $prevEnd = null;
        $shiftBack = function (Carbon $start, Carbon $end, callable $shift) use (&$prevStart, &$prevEnd) {
            $prevStart = $shift($start->copy());
            $prevEnd = $shift($end->copy());
        };
        $rolling = function (Carbon $start, int $days) use (&$prevStart, &$prevEnd) {
            $prevStart = $start->copy()->subDays($days);
            $prevEnd = $start->copy()->subSecond();
        };

        switch ($key) {
            case 'today':
                $start = $now->copy()->startOfDay();
                $end = $now->copy();
                $shiftBack($start, $end, fn (Carbon $d) => $d->subDay());
                break;
            case '7d':
                $start = $now->copy()->subDays(6)->startOfDay();
                $end = $now->copy();
                $rolling($start, 7);
                break;
            case '30d':
                $start = $now->copy()->subDays(29)->startOfDay();
                $end = $now->copy();
                $rolling($start, 30);
                break;
            case 'this_month':
                $start = $now->copy()->startOfMonth();
                $end = $now->copy();
                $shiftBack($start, $end, fn (Carbon $d) => $d->subMonthNoOverflow());
                break;
            case 'last_month':
                $start = $now->copy()->startOfMonth()->subMonthNoOverflow();
                $end = $start->copy()->endOfMonth();
                $prevStart = $start->copy()->subMonthNoOverflow();
                $prevEnd = $prevStart->copy()->endOfMonth();
                break;
            case 'this_quarter':
                $start = $now->copy()->startOfQuarter();
                $end = $now->copy();
                $shiftBack($start, $end, fn (Carbon $d) => $d->subMonthsNoOverflow(3));
                break;
            case 'this_year':
                $start = $now->copy()->startOfYear();
                $end = $now->copy();
                $shiftBack($start, $end, fn (Carbon $d) => $d->subYearNoOverflow());
                break;
            case 'last_year':
                $start = $now->copy()->startOfYear()->subYear();
                $end = $start->copy()->endOfYear();
                $prevStart = $start->copy()->subYear();
                $prevEnd = $prevStart->copy()->endOfYear();
                break;
            case 'all':
                $earliest = collect(self::DATASETS)
                    ->map(fn ($d) => DB::table($d['table'])->min('created_at'))
                    ->filter()->min();
                $start = $earliest ? Carbon::parse($earliest)->startOfDay() : $now->copy()->startOfYear();
                $end = $now->copy();
                break;
            case 'custom':
                if (! $request->filled('from') || ! $request->filled('to')) {
                    throw ValidationException::withMessages(['from' => 'A custom range needs both a start and an end date.']);
                }
                $start = Carbon::createFromFormat('Y-m-d', $request->query('from'))->startOfDay();
                $end = Carbon::createFromFormat('Y-m-d', $request->query('to'))->endOfDay();
                if ($start->diffInDays($end, true) > 366 * 10) {
                    throw ValidationException::withMessages(['to' => 'A custom range can cover at most 10 years.']);
                }
                $rolling($start, (int) ceil($start->diffInDays($end, true)));
                break;
            default:
                if (! preg_match('/^\d{4}$/', $key)) {
                    throw ValidationException::withMessages(['range' => 'Unknown date range.']);
                }
                $start = Carbon::create((int) $key, 1, 1, 0, 0, 0);
                $end = $start->copy()->endOfYear();
                $prevStart = $start->copy()->subYear();
                $prevEnd = $prevStart->copy()->endOfYear();
        }

        return [$key, $start, $end, $prevStart, $prevEnd];
    }

    private static function resolveFilters(Request $request): array
    {
        $status = strtolower(trim((string) $request->query('status', '')));
        $status = match ($status) {
            'active', 'pending', 'other' => $status,
            'archived', 'inactive' => 'other',
            default => null,
        };
        $int = fn (string $name) => $request->filled($name) ? (int) $request->query($name) : null;
        $bookingType = strtolower(trim((string) $request->query('booking_type', '')));

        return [
            'status' => $status,
            'province_id' => $int('province_id'),
            'business_id' => $int('business_id'),
            'category_id' => $int('category_id'),
            'booking_type' => in_array($bookingType, ['', 'all'], true) ? null : $bookingType,
        ];
    }

    // ---------------------------------------------------------------------
    // Queries
    // ---------------------------------------------------------------------

    /**
     * Query on one table (aliased "t") narrowed by the location / business / category /
     * booking-type filters. Null when the table cannot honour an active filter.
     */
    public function scoped(string $key): ?Builder
    {
        $f = $this->filters;
        $supports = self::SCOPES[$key]['filters'];
        foreach (self::FILTER_KEYS as $name) {
            if ($f[$name] !== null && ! in_array($name, $supports, true)) {
                return null;
            }
        }

        $q = DB::table(self::SCOPES[$key]['table'] . ' as t');
        $businesses = fn (string $col, $val) => DB::table('businesses')->select('id')->where($col, $val);
        $places = fn (string $col, $val) => DB::table('places')->select('id')->where($col, $val);
        $bookingsWhere = fn (callable $narrow) => tap(DB::table('bookings')->select('id'), $narrow);

        $linkedToBusiness = in_array($key, ['bookings', 'payments', 'payouts', 'commission'], true);

        if ($f['province_id'] !== null) {
            $v = $f['province_id'];
            match (true) {
                in_array($key, ['places', 'events', 'tours'], true) => $q->where('t.province_id', $v),
                $key === 'favorites' => $q->whereIn('t.place_id', $places('province_id', $v)),
                $key === 'reviews' => $q->where(fn ($w) => $w
                    ->whereIn('t.place_id', $places('province_id', $v))
                    ->orWhereIn('t.business_id', $businesses('province_id', $v))),
                $linkedToBusiness => $q->whereIn('t.business_id', $businesses('province_id', $v)),
                $key === 'refunds' => $q->whereIn('t.booking_id', $bookingsWhere(fn ($b) => $b->whereIn('business_id', $businesses('province_id', $v)))),
            };
        }

        if ($f['category_id'] !== null) {
            $v = $f['category_id'];
            match (true) {
                $key === 'places' => $q->where('t.category_id', $v),
                $key === 'categories' => $q->where('t.id', $v),
                $key === 'favorites' => $q->whereIn('t.place_id', $places('category_id', $v)),
                $key === 'reviews' => $q->where(fn ($w) => $w
                    ->whereIn('t.place_id', $places('category_id', $v))
                    ->orWhereIn('t.business_id', $businesses('category_id', $v))),
                $linkedToBusiness => $q->whereIn('t.business_id', $businesses('category_id', $v)),
                $key === 'refunds' => $q->whereIn('t.booking_id', $bookingsWhere(fn ($b) => $b->whereIn('business_id', $businesses('category_id', $v)))),
            };
        }

        if ($f['business_id'] !== null) {
            $v = $f['business_id'];
            $key === 'refunds'
                ? $q->whereIn('t.booking_id', $bookingsWhere(fn ($b) => $b->where('business_id', $v)))
                : $q->where('t.business_id', $v);
        }

        if ($f['booking_type'] !== null) {
            $v = $f['booking_type'];
            $key === 'bookings'
                ? $q->where(DB::raw('LOWER(t.booking_type)'), $v)
                : $q->whereIn('t.booking_id', $bookingsWhere(fn ($b) => $b->where(DB::raw('LOWER(booking_type)'), $v)));
        }

        return $q;
    }

    /** Scoped query limited to rows created in the range. */
    public function scopedInRange(string $key, string $column = 't.created_at'): ?Builder
    {
        $q = $this->scoped($key);
        return $q?->whereBetween($column, $this->between());
    }

    /** Keeps only rows whose status falls in the chosen group (active, pending or other). */
    public function applyStatusFilter(Builder $q, string $key, ?string $status = null): void
    {
        $status ??= $this->filters['status'];
        if ($status === null) {
            return;
        }
        $active = self::DATASETS[$key]['active'];
        $pending = self::DATASETS[$key]['pending'];
        $column = DB::raw('LOWER(t.status)');

        if ($status === 'other') {
            $known = array_merge($active, $pending);
            $q->where(fn ($w) => $w->whereNull('t.status')->orWhereNotIn($column, $known));
            return;
        }
        $values = $status === 'active' ? $active : $pending;
        $values ? $q->whereIn($column, $values) : $q->whereRaw('1 = 0');
    }

    public function classifyStatus(string $datasetKey, ?string $status): string
    {
        $s = strtolower(trim((string) $status));
        if (in_array($s, self::DATASETS[$datasetKey]['active'], true)) {
            return 'active';
        }
        if (in_array($s, self::DATASETS[$datasetKey]['pending'], true)) {
            return 'pending';
        }
        return 'other';
    }

    public static function paymentMethodLabel(?string $method): string
    {
        $key = strtolower(trim((string) $method));
        if ($key === '') {
            return 'Unknown';
        }
        return self::PAYMENT_METHOD_LABELS[$key] ?? ucwords(str_replace('_', ' ', $key));
    }

    // ---------------------------------------------------------------------
    // Time buckets
    // ---------------------------------------------------------------------

    /**
     * Time buckets sized to the range: 4-hour blocks for one day, days up to ~6 weeks,
     * weeks up to ~6 months, months up to 3 years, years beyond that.
     *
     * @return array{0: array<int, array{label:string, start:int, end:int}>, 1: string}
     */
    public function buckets(?Carbon $start = null, ?Carbon $end = null): array
    {
        $start ??= $this->start;
        $end ??= $this->end;
        $spanDays = ($end->getTimestamp() - $start->getTimestamp()) / 86400;
        $buckets = [];

        if ($spanDays <= 1) {
            // Whole day in 4-hour blocks; later blocks simply stay empty.
            $day = $start->copy()->startOfDay();
            foreach ([0, 4, 8, 12, 16, 20] as $h) {
                $from = $day->copy()->setTime($h, 0, 0);
                $buckets[] = ['label' => $from->format('g A'), 'start' => $from->getTimestamp(), 'end' => $from->copy()->addHours(4)->getTimestamp() - 1];
            }
            return [$buckets, 'hour'];
        }

        if ($spanDays <= 45) {
            $granularity = 'day';
            $step = fn (Carbon $c) => $c->copy()->endOfDay();
            $label = fn (Carbon $c) => $c->format('M j');
        } elseif ($spanDays <= 190) {
            $granularity = 'week';
            $step = fn (Carbon $c) => $c->copy()->endOfWeek(Carbon::SUNDAY);
            $label = fn (Carbon $c) => $c->format('M j');
        } elseif ($spanDays <= 1100) {
            $granularity = 'month';
            $multiYear = $start->year !== $end->year;
            $step = fn (Carbon $c) => $c->copy()->endOfMonth();
            $label = fn (Carbon $c) => $c->format($multiYear ? 'M Y' : 'M');
        } else {
            $granularity = 'year';
            $step = fn (Carbon $c) => $c->copy()->endOfYear();
            $label = fn (Carbon $c) => $c->format('Y');
        }

        $cursor = $start->copy();
        while ($cursor->lte($end)) {
            $to = $step($cursor);
            $buckets[] = ['label' => $label($cursor), 'start' => $cursor->getTimestamp(), 'end' => min($to->getTimestamp(), $end->getTimestamp())];
            $cursor = $to->copy()->addSecond()->startOfDay();
        }

        // A year-to-date view still lists all 12 months, so the shape of the year stays readable.
        if ($granularity === 'month' && $start->isSameDay($start->copy()->startOfYear()) && $start->year === $end->year) {
            for ($m = $end->month + 1; $m <= 12; $m++) {
                $from = Carbon::create($start->year, $m, 1);
                $buckets[] = ['label' => $from->format('M'), 'start' => $from->getTimestamp(), 'end' => $from->copy()->endOfMonth()->getTimestamp()];
            }
        }

        return [$buckets, $granularity];
    }

    /** Index of the bucket containing a timestamp, or null when outside all buckets. */
    public function bucketIndex(array $buckets, $value): ?int
    {
        if ($value === null) {
            return null;
        }
        $ts = $value instanceof Carbon ? $value->getTimestamp() : strtotime((string) $value);
        if ($ts === false || $buckets === [] || $ts < $buckets[0]['start']) {
            return null;
        }
        // Buckets are sorted and do not overlap: binary search on the start.
        $lo = 0;
        $hi = count($buckets) - 1;
        while ($lo < $hi) {
            $mid = intdiv($lo + $hi + 1, 2);
            if ($buckets[$mid]['start'] <= $ts) {
                $lo = $mid;
            } else {
                $hi = $mid - 1;
            }
        }
        return $ts <= $buckets[$lo]['end'] ? $lo : null;
    }

    /**
     * Sums values into buckets. $rows yields [timestamp, value] pairs.
     *
     * @return array<int, float>
     */
    public function sumIntoBuckets(array $buckets, iterable $rows): array
    {
        $totals = array_fill(0, count($buckets), 0.0);
        foreach ($rows as [$at, $value]) {
            $idx = $this->bucketIndex($buckets, $at);
            if ($idx !== null) {
                $totals[$idx] += (float) $value;
            }
        }
        return $totals;
    }

    /** Range description returned with every report. */
    public function rangeMeta(string $granularity, bool $compare = true): array
    {
        return [
            'key' => $this->rangeKey,
            'from' => $this->start->toDateString(),
            'to' => $this->end->toDateString(),
            'granularity' => $granularity,
            'previous' => $this->prevStart && $compare ? [
                'from' => $this->prevStart->toDateString(),
                'to' => $this->prevEnd->toDateString(),
            ] : null,
        ];
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\Category;
use App\Models\Favorite;
use App\Models\GalleryComment;
use App\Models\GalleryLike;
use App\Models\LoginAttempt;
use App\Models\Payment;
use App\Models\Province;
use App\Models\Review;
use App\Services\Reports\ReportInsights;
use App\Services\Reports\ReportQuery;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ReportController extends Controller
{
    use ApiResponse;

    private const DATASET_LABELS = [
        'places' => ['Places & Attractions', '#3B82F6'],
        'payments' => ['Payments', '#10B981'],
        'bookings' => ['Bookings & Reservations', '#06B6D4'],
        'events' => ['Events & Festivals', '#8B5CF6'],
        'users' => ['Users & Accounts', '#F59E0B'],
        'reviews' => ['Ratings & Reviews', '#EC4899'],
        'payouts' => ['Payout Settlements', '#6366F1'],
        'tours' => ['Tours', '#14B8A6'],
        'categories' => ['Categories', '#64748B'],
    ];

    private const COLORS = ['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#06B6D4', '#EC4899', '#6366F1', '#64748B'];

    /**
     * Analytics for a date range, optionally compared with the previous period.
     *
     * Query: range (today, 7d, 30d, this_month, last_month, this_quarter, this_year,
     * last_year, all, custom or a 4-digit year), from / to (Y-m-d, for custom),
     * compare (default on), dataset, status (active|pending|other),
     * province_id, business_id, category_id, booking_type.
     */
    public function analytics(Request $request): JsonResponse
    {
        $rq = ReportQuery::fromRequest($request);
        $datasetFilter = strtolower((string) $request->query('dataset', 'all'));
        $compare = ! in_array(strtolower((string) $request->query('compare', '1')), ['0', 'false'], true);

        $chartKeys = [];
        $excluded = [];
        foreach ($this->datasetKeys($datasetFilter) as $key) {
            if ($rq->scoped($key) === null) {
                $excluded[] = $key;
            } else {
                $chartKeys[] = $key;
            }
        }

        // 1. Headline numbers for the range, and the same numbers for the previous period.
        $current = $this->computeKpis($rq);
        $previous = ($compare && $rq->hasPrevious())
            ? $this->computeKpis($rq->forPeriod($rq->prevStart, $rq->prevEnd))
            : null;

        // 2. Records created in the range, split by status, in time buckets.
        [$buckets, $granularity] = $rq->buckets();
        [$recordTrends, $recordTotals, $statusTotals] = $this->buildRecordTrends($rq, $chartKeys, $buckets);
        $trafficData = $this->buildTrafficTrends($rq, $buckets);

        $statusSum = array_sum($statusTotals);
        $pct = fn (int $part, int $whole) => $whole > 0 ? round(($part / $whole) * 100, 1) : 0;
        $statusBreakdown = [
            ['key' => 'active', 'label' => 'Active / Settled', 'count' => $statusTotals['active'], 'percentage' => $pct($statusTotals['active'], $statusSum), 'color' => '#10B981'],
            ['key' => 'pending', 'label' => 'Pending', 'count' => $statusTotals['pending'], 'percentage' => $pct($statusTotals['pending'], $statusSum), 'color' => '#F59E0B'],
            ['key' => 'other', 'label' => 'Other (cancelled, inactive, completed)', 'count' => $statusTotals['other'], 'percentage' => $pct($statusTotals['other'], $statusSum), 'color' => '#9CA3AF'],
        ];

        return $this->successResponse([
            'range' => $rq->rangeMeta($granularity, $compare),
            'filters' => [
                'dataset' => array_key_exists($datasetFilter, ReportQuery::DATASETS) ? $datasetFilter : 'all',
                'status' => $rq->filters['status'],
                'province_id' => $rq->filters['province_id'],
                'business_id' => $rq->filters['business_id'],
                'category_id' => $rq->filters['category_id'],
                'booking_type' => $rq->filters['booking_type'],
                // Datasets left out because they cannot be narrowed by the chosen filters.
                'excluded_datasets' => $excluded,
                // The status filter narrows record charts; money figures already define their own status.
                'status_scope' => 'records',
            ],
            'kpis' => [
                'current' => $current,
                'previous' => $previous,
                'change' => $previous ? $this->kpiChange($current, $previous) : null,
            ],
            'record_totals' => $recordTotals,
            'record_trends' => $recordTrends,
            'traffic_trends' => $trafficData['series'],
            'traffic_summary' => $trafficData['summary'],
            'distribution' => $this->buildDistributions($rq, $recordTotals),
            'status_breakdown' => $statusBreakdown,
        ], 'Report analytics retrieved successfully.');
    }

    /**
     * One detailed report section (payments, bookings, finance, rankings, users, reviews)
     * for the same range and filters as analytics. The status filter does not apply:
     * each section defines its own statuses.
     */
    public function insights(Request $request, ReportInsights $insights): JsonResponse
    {
        $request->validate(['section' => 'required|in:' . implode(',', ReportInsights::SECTIONS)]);
        $rq = ReportQuery::fromRequest($request);

        return $this->successResponse(
            $insights->section($request->query('section'), $rq),
            'Report section retrieved successfully.'
        );
    }

    /** Choices for the report filter dropdowns. */
    public function filterOptions(): JsonResponse
    {
        return $this->successResponse([
            'provinces' => Province::orderBy('name')->get(['id', 'name']),
            'businesses' => DB::table('businesses')->orderBy('name')->get(['id', 'name']),
            'categories' => Category::orderBy('name')->get(['id', 'name']),
            'booking_types' => DB::table('bookings')->whereNotNull('booking_type')
                ->distinct()->orderBy('booking_type')->pluck('booking_type')->values(),
            'statuses' => ['active', 'pending', 'other'],
        ], 'Report filter options retrieved successfully.');
    }

    // ---------------------------------------------------------------------
    // Headline numbers
    // ---------------------------------------------------------------------

    /**
     * Headline numbers for one period. Values are null when the active filters
     * cannot apply to that table (for example users have no province).
     */
    private function computeKpis(ReportQuery $rq): array
    {
        $between = $rq->between();
        $k = [];
        $rate = fn ($part, $whole) => $whole > 0 ? round(($part / $whole) * 100, 1) : null;

        // Bookings created in the period.
        $bookings = $rq->scoped('bookings');
        if ($bookings) {
            $rows = $bookings->whereBetween('t.created_at', $between)
                ->select(DB::raw('LOWER(t.status) as s'), DB::raw('count(*) as c'), DB::raw('COALESCE(SUM(t.total_price), 0) as v'))
                ->groupBy('s')->get()->keyBy('s');
            $count = fn (string $s) => (int) ($rows[$s]->c ?? 0);
            $total = (int) $rows->sum('c');
            $cancelled = $count('cancelled');
            $bookedValue = (float) $rows->reject(fn ($r, $s) => $s === 'cancelled')->sum('v');
            $k += [
                'bookings' => $total,
                'bookings_completed' => $count('completed'),
                'bookings_confirmed' => $count('confirmed'),
                'bookings_pending' => $count('pending'),
                'bookings_cancelled' => $cancelled,
                'booked_value' => round($bookedValue, 2),
                'avg_booking_value' => ($total - $cancelled) > 0 ? round($bookedValue / ($total - $cancelled), 2) : null,
                'cancellation_rate' => $rate($cancelled, $total),
                'completion_rate' => $rate($count('completed'), $total),
            ];
        } else {
            $k += array_fill_keys(['bookings', 'bookings_completed', 'bookings_confirmed', 'bookings_pending', 'bookings_cancelled', 'booked_value', 'avg_booking_value', 'cancellation_rate', 'completion_rate'], null);
        }

        // Payments created in the period; revenue counted on the day it was paid.
        $payments = $rq->scoped('payments');
        if ($payments) {
            $rows = (clone $payments)->whereBetween('t.created_at', $between)
                ->select(DB::raw('LOWER(t.status) as s'), DB::raw('count(*) as c'))
                ->groupBy('s')->pluck('c', 's');
            $total = (int) $rows->sum();
            $paid = (int) ($rows['paid'] ?? 0);
            $pending = (int) ($rows['pending'] ?? 0);
            $revenue = (float) (clone $payments)->where(DB::raw('LOWER(t.status)'), 'paid')
                ->whereBetween(DB::raw('COALESCE(t.paid_at, t.created_at)'), $between)
                ->sum('t.amount');
            $k += [
                'payments' => $total,
                'payments_paid' => $paid,
                'payments_pending' => $pending,
                'payments_failed' => $total - $paid - $pending,
                'payment_success_rate' => $rate($paid, $total),
                'revenue' => round($revenue, 2),
            ];
        } else {
            $k += array_fill_keys(['payments', 'payments_paid', 'payments_pending', 'payments_failed', 'payment_success_rate', 'revenue'], null);
        }

        $commission = $rq->scoped('commission');
        $k['commission'] = $commission
            ? round((float) $commission->whereBetween('t.created_at', $between)
                ->whereNotIn(DB::raw('LOWER(t.status)'), ['reversed', 'cancelled', 'refunded'])
                ->sum('t.commission_amount'), 2)
            : null;

        $refunds = $rq->scoped('refunds');
        if ($refunds) {
            $k['refunds'] = (clone $refunds)->whereBetween('t.created_at', $between)->count();
            $k['refunded_amount'] = round((float) (clone $refunds)
                ->whereIn(DB::raw('LOWER(t.status)'), ['approved', 'processed', 'completed', 'refunded'])
                ->whereBetween(DB::raw('COALESCE(t.processed_at, t.reviewed_at, t.created_at)'), $between)
                ->sum('t.net_refund_amount'), 2);
        } else {
            $k['refunds'] = null;
            $k['refunded_amount'] = null;
        }

        $payouts = $rq->scoped('payouts');
        if ($payouts) {
            $k['payouts'] = (clone $payouts)->whereBetween('t.created_at', $between)->count();
            $k['payouts_disbursed'] = round((float) (clone $payouts)
                ->whereIn(DB::raw('LOWER(t.status)'), ['approved', 'completed'])
                ->whereBetween(DB::raw('COALESCE(t.processed_at, t.approved_at, t.created_at)'), $between)
                ->sum('t.amount'), 2);
            $k['payouts_pending_amount'] = round((float) (clone $payouts)
                ->where(DB::raw('LOWER(t.status)'), 'pending')
                ->whereBetween('t.created_at', $between)
                ->sum('t.amount'), 2);
        } else {
            $k += array_fill_keys(['payouts', 'payouts_disbursed', 'payouts_pending_amount'], null);
        }

        foreach (['users' => 'new_users', 'places' => 'new_places', 'events' => 'new_events', 'tours' => 'new_tours', 'reviews' => 'reviews'] as $table => $name) {
            $q = $rq->scoped($table);
            $k[$name] = $q ? $q->whereBetween('t.created_at', $between)->count() : null;
        }

        $reviews = $rq->scoped('reviews');
        $avg = $reviews ? $reviews->whereBetween('t.created_at', $between)->avg('t.rating') : null;
        $k['avg_rating'] = $avg !== null ? round((float) $avg, 2) : null;

        return $k;
    }

    /**
     * Change against the previous period: percent change for counts and money,
     * percentage-point difference for *_rate values. Null when it cannot be computed
     * (no previous value, or growth from zero).
     */
    private function kpiChange(array $current, array $previous): array
    {
        $change = [];
        foreach ($current as $key => $value) {
            $prev = $previous[$key] ?? null;
            if ($value === null || $prev === null) {
                $change[$key] = null;
            } elseif (str_ends_with($key, '_rate')) {
                $change[$key] = round($value - $prev, 1);
            } elseif ((float) $prev === 0.0) {
                $change[$key] = (float) $value === 0.0 ? 0.0 : null;
            } else {
                $change[$key] = round((($value - $prev) / abs($prev)) * 100, 1);
            }
        }
        return $change;
    }

    // ---------------------------------------------------------------------
    // Charts
    // ---------------------------------------------------------------------

    private function datasetKeys(string $datasetFilter): array
    {
        return array_key_exists($datasetFilter, ReportQuery::DATASETS) ? [$datasetFilter] : array_keys(ReportQuery::DATASETS);
    }

    /**
     * Records created in each bucket for the chosen datasets, split into active /
     * pending / other by current status, plus per-dataset and per-status totals.
     *
     * @return array{0: array, 1: array<string,int>, 2: array{active:int, pending:int, other:int}}
     */
    private function buildRecordTrends(ReportQuery $rq, array $keys, array $buckets): array
    {
        $series = array_map(fn () => ['active' => 0, 'pending' => 0, 'other' => 0], $buckets);
        $totals = [];
        $statusTotals = ['active' => 0, 'pending' => 0, 'other' => 0];

        foreach ($keys as $key) {
            $q = $rq->scopedInRange($key);
            $rq->applyStatusFilter($q, $key);
            $totals[$key] = 0;
            foreach ($q->get(['t.created_at', 't.status']) as $row) {
                $bucket = $rq->classifyStatus($key, $row->status);
                $totals[$key]++;
                $statusTotals[$bucket]++;
                $idx = $rq->bucketIndex($buckets, $row->created_at);
                if ($idx !== null) {
                    $series[$idx][$bucket]++;
                }
            }
        }

        $running = 0;
        $result = [];
        foreach ($buckets as $i => $b) {
            $total = $series[$i]['active'] + $series[$i]['pending'] + $series[$i]['other'];
            $running += $total;
            $result[] = [
                'label' => $b['label'],
                'start' => date('Y-m-d H:i:s', $b['start']),
                'end' => date('Y-m-d H:i:s', $b['end']),
                'total' => $total,
                'active' => $series[$i]['active'],
                'pending' => $series[$i]['pending'],
                'other' => $series[$i]['other'],
                'cumulative' => $running,
            ];
        }
        return [$result, $totals, $statusTotals];
    }

    /** Breakdown charts for the range, each following the same filters. */
    private function buildDistributions(ReportQuery $rq, array $recordTotals): array
    {
        $withShare = function ($rows) {
            $rows = collect($rows)->filter(fn ($r) => $r['count'] > 0)->values();
            $sum = $rows->sum('count');
            return $rows->map(fn ($r, $i) => $r + [
                'percentage' => $sum > 0 ? (int) round(($r['count'] / $sum) * 100) : 0,
                'color' => $r['color'] ?? self::COLORS[$i % count(self::COLORS)],
            ])->values();
        };
        $scoped = function (string $key) use ($rq) {
            $q = $rq->scopedInRange($key);
            if ($q) {
                $rq->applyStatusFilter($q, $key);
            }
            return $q;
        };
        $grouped = function (string $key, string $column, callable $label) use ($scoped, $withShare) {
            $q = $scoped($key);
            if (! $q) {
                return collect();
            }
            $rows = $q->select(DB::raw("$column as k"), DB::raw('count(*) as total'))->groupBy('k')->get()
                ->groupBy(fn ($r) => $label($r->k))
                ->map(fn ($g, $name) => ['name' => (string) $name, 'count' => (int) $g->sum('total')])
                ->sortByDesc('count');
            return $withShare($rows);
        };
        $title = fn ($v) => ucwords(str_replace('_', ' ', strtolower((string) ($v ?: 'unknown'))));

        $all = $withShare(collect($recordTotals)
            ->map(fn ($count, $key) => ['key' => $key, 'name' => self::DATASET_LABELS[$key][0], 'count' => $count, 'color' => self::DATASET_LABELS[$key][1]])
            ->sortByDesc('count'));

        $places = collect();
        if ($q = $scoped('places')) {
            $places = $withShare($q->leftJoin('categories as c', 'c.id', '=', 't.category_id')
                ->select(DB::raw("COALESCE(c.name, 'Uncategorized') as name"), DB::raw('count(*) as total'))
                ->groupByRaw("COALESCE(c.name, 'Uncategorized')")->get()
                ->map(fn ($r) => ['name' => $r->name, 'count' => (int) $r->total])->sortByDesc('count'));
        }

        $reviews = collect();
        if ($q = $scoped('reviews')) {
            $stars = $q->select(DB::raw('ROUND(t.rating) as stars'), DB::raw('count(*) as total'))->groupBy('stars')->pluck('total', 'stars');
            $starColors = [5 => '#10B981', 4 => '#3B82F6', 3 => '#F59E0B', 2 => '#F97316', 1 => '#EF4444'];
            $reviews = $withShare(collect([5, 4, 3, 2, 1])->map(fn ($n) => ['name' => "{$n}-Star", 'count' => (int) ($stars[$n] ?? 0), 'color' => $starColors[$n]]));
        }

        return [
            'all' => $all,
            'payments' => $grouped('payments', 't.payment_method', fn ($m) => ReportQuery::paymentMethodLabel($m)),
            'bookings' => $grouped('bookings', 't.booking_type', $title),
            'payouts' => $grouped('payouts', 't.status', $title),
            'places' => $places,
            'events' => $grouped('events', 't.status', $title),
            'tours' => $grouped('tours', 't.category', $title),
            'users' => $grouped('users', 't.role', fn ($r) => $title($r ?: 'user') . ' Accounts'),
            'reviews' => $reviews,
            'categories' => $grouped('categories', 't.status', $title),
        ];
    }

    /**
     * Platform traffic per bucket: sessions (login attempts + admin actions)
     * and activity (bookings, payments, reviews, favorites, gallery comments and likes).
     * Traffic is platform-wide and does not follow the dataset filters.
     */
    private function buildTrafficTrends(ReportQuery $rq, array $buckets): array
    {
        $between = $rq->between();
        $session = array_fill(0, count($buckets), 0);
        $activity = array_fill(0, count($buckets), 0);

        $tally = function (iterable $timestamps, array &$target) use ($buckets, $rq) {
            foreach ($timestamps as $ts) {
                $idx = $rq->bucketIndex($buckets, $ts);
                if ($idx !== null) {
                    $target[$idx]++;
                }
            }
        };

        $tally(
            LoginAttempt::whereBetween(DB::raw('COALESCE(attempted_at, created_at)'), $between)
                ->get(['attempted_at', 'created_at'])
                ->map(fn ($r) => $r->attempted_at ?? $r->created_at),
            $session
        );
        $tally(AuditLog::whereBetween('created_at', $between)->pluck('created_at'), $session);

        foreach ([Booking::class, Payment::class, Review::class, Favorite::class, GalleryComment::class, GalleryLike::class] as $model) {
            $tally($model::whereBetween('created_at', $between)->pluck('created_at'), $activity);
        }

        $series = [];
        $peakPeriod = null;
        $peakCount = 0;
        foreach ($buckets as $i => $b) {
            $total = $session[$i] + $activity[$i];
            if ($total > $peakCount) {
                $peakCount = $total;
                $peakPeriod = $b['label'];
            }
            $series[] = [
                'label' => $b['label'],
                'sessionTraffic' => $session[$i],
                'activityTraffic' => $activity[$i],
                'totalTraffic' => $total,
            ];
        }

        return [
            'series' => $series,
            'summary' => [
                'total_traffic' => array_sum($session) + array_sum($activity),
                'session_traffic' => array_sum($session),
                'activity_traffic' => array_sum($activity),
                'peak_period' => $peakPeriod,
                'peak_count' => $peakCount,
            ],
        ];
    }
}

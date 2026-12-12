<?php

namespace App\Services\Reports;

use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Detailed report sections. Each follows the request's date range and the
 * province / business / category / booking-type filters. A section (or part of
 * one) whose tables cannot honour the active filters is returned as unavailable
 * instead of unfiltered.
 */
class ReportInsights
{
    public const SECTIONS = ['payments', 'bookings', 'finance', 'rankings', 'users', 'reviews'];

    private const PAID = ['paid'];
    private const SETTLED_PAYOUTS = ['approved', 'completed'];
    private const SETTLED_REFUNDS = ['approved', 'processed', 'completed', 'refunded'];
    private const VOID_COMMISSION = ['reversed', 'cancelled', 'refunded'];
    private const TOP = 10;

    public function section(string $name, ReportQuery $rq): array
    {
        [$buckets, $granularity] = $rq->buckets();

        $data = match ($name) {
            'payments' => $this->payments($rq),
            'bookings' => $this->bookings($rq, $buckets),
            'finance' => $this->finance($rq, $buckets),
            'rankings' => $this->rankings($rq),
            'users' => $this->users($rq, $buckets),
            'reviews' => $this->reviews($rq, $buckets),
        };

        return [
            'section' => $name,
            'range' => $rq->rangeMeta($granularity),
            'available' => $data !== null,
        ] + ($data ?? []);
    }

    // ---------------------------------------------------------------------
    // Payments: success, methods and payments stuck in "pending"
    // ---------------------------------------------------------------------

    private function payments(ReportQuery $rq): ?array
    {
        $q = $rq->scopedInRange('payments');
        if (! $q) {
            return null;
        }

        $byStatus = (clone $q)
            ->select(DB::raw('LOWER(t.status) as s'), DB::raw('count(*) as c'), DB::raw('COALESCE(SUM(t.amount), 0) as a'))
            ->groupBy('s')->get()->keyBy('s');
        $total = (int) $byStatus->sum('c');
        $paid = (int) ($byStatus['paid']->c ?? 0);
        $paidAmount = (float) ($byStatus['paid']->a ?? 0);
        $pending = (int) ($byStatus['pending']->c ?? 0);

        $methods = (clone $q)
            ->select('t.payment_method as m', DB::raw('LOWER(t.status) as s'), DB::raw('count(*) as c'), DB::raw('COALESCE(SUM(t.amount), 0) as a'))
            ->groupBy('m', 's')->get()
            ->groupBy(fn ($r) => ReportQuery::paymentMethodLabel($r->m))
            ->map(function ($rows, $label) {
                $count = (int) $rows->sum('c');
                $paidRows = $rows->filter(fn ($r) => in_array($r->s, self::PAID, true));
                $paidCount = (int) $paidRows->sum('c');
                return [
                    'name' => $label,
                    'payments' => $count,
                    'paid' => $paidCount,
                    'paid_amount' => round((float) $paidRows->sum('a'), 2),
                    'success_rate' => $this->rate($paidCount, $count),
                ];
            })
            ->sortByDesc('payments')->values();

        // Pending for more than a day: most likely abandoned or stuck at the provider.
        $staleCutoff = $rq->now->copy()->subDay();
        $stale = (clone $q)->where(DB::raw('LOWER(t.status)'), 'pending')->where('t.created_at', '<', $staleCutoff);
        $staleSummary = (clone $stale)->selectRaw('count(*) as c, COALESCE(SUM(t.amount), 0) as a')->first();
        $staleList = (clone $stale)
            ->leftJoin('businesses as b', 'b.id', '=', 't.business_id')
            ->orderBy('t.created_at')
            ->limit(self::TOP)
            ->get(['t.id', 't.payment_reference', 't.amount', 't.currency', 't.payment_method', 't.created_at', 'b.name as business'])
            ->map(fn ($r) => [
                'id' => $r->id,
                'reference' => $r->payment_reference,
                'amount' => round((float) $r->amount, 2),
                'currency' => $r->currency,
                'method' => ReportQuery::paymentMethodLabel($r->payment_method),
                'business' => $r->business,
                'created_at' => $r->created_at,
                'hours_pending' => (int) floor(Carbon::parse($r->created_at)->diffInHours($rq->now, true)),
            ]);

        return [
            'summary' => [
                'payments' => $total,
                'paid' => $paid,
                'pending' => $pending,
                'failed' => $total - $paid - $pending,
                'success_rate' => $this->rate($paid, $total),
                'paid_amount' => round($paidAmount, 2),
                'pending_amount' => round((float) ($byStatus['pending']->a ?? 0), 2),
                'avg_paid_amount' => $paid > 0 ? round($paidAmount / $paid, 2) : null,
            ],
            'statuses' => $byStatus->map(fn ($r, $s) => [
                'key' => $s ?: 'unknown',
                'count' => (int) $r->c,
                'amount' => round((float) $r->a, 2),
            ])->sortByDesc('count')->values(),
            'methods' => $methods,
            'stale_pending' => [
                'hours' => 24,
                'count' => (int) ($staleSummary->c ?? 0),
                'amount' => round((float) ($staleSummary->a ?? 0), 2),
                'oldest' => $staleList,
            ],
        ];
    }

    // ---------------------------------------------------------------------
    // Bookings: funnel, mix, lead time and status over time
    // ---------------------------------------------------------------------

    private function bookings(ReportQuery $rq, array $buckets): ?array
    {
        $q = $rq->scopedInRange('bookings');
        if (! $q) {
            return null;
        }

        $byStatus = (clone $q)->select(DB::raw('LOWER(t.status) as s'), DB::raw('count(*) as c'))->groupBy('s')->pluck('c', 's');
        $count = fn (string $s) => (int) ($byStatus[$s] ?? 0);
        $total = (int) $byStatus->sum();
        $confirmedOrLater = $count('confirmed') + $count('completed');
        $hasPaidPayment = fn ($e) => $e->select(DB::raw(1))->from('payments as p')
            ->whereColumn('p.booking_id', 't.id')->where(DB::raw('LOWER(p.status)'), 'paid');
        $paidBookings = (clone $q)->whereExists($hasPaidPayment)->count();
        // Bookings whose own payment_status says "paid" although no paid payment and no paid amount exist.
        $markedPaidWithoutPayment = (clone $q)->where(DB::raw('LOWER(t.payment_status)'), 'paid')
            ->whereNotExists($hasPaidPayment)
            ->where(fn ($w) => $w->whereNull('t.paid_amount')->orWhere('t.paid_amount', '<=', 0))
            ->count();

        $funnel = [
            ['key' => 'created', 'count' => $total],
            ['key' => 'confirmed', 'count' => $confirmedOrLater],
            ['key' => 'completed', 'count' => $count('completed')],
        ];
        foreach ($funnel as $i => &$stage) {
            $stage['share_of_created'] = $this->rate($stage['count'], $total);
            $stage['from_previous'] = $i === 0 ? null : $this->rate($stage['count'], $funnel[$i - 1]['count']);
        }
        unset($stage);

        $byType = (clone $q)
            ->select(
                DB::raw("COALESCE(LOWER(t.booking_type), 'unknown') as type"),
                DB::raw('count(*) as c'),
                DB::raw("SUM(CASE WHEN LOWER(t.status) = 'cancelled' THEN 1 ELSE 0 END) as cancelled"),
                DB::raw("COALESCE(SUM(CASE WHEN LOWER(t.status) <> 'cancelled' THEN t.total_price ELSE 0 END), 0) as v")
            )
            ->groupBy('type')->get()
            ->map(fn ($r) => [
                'type' => $r->type,
                'bookings' => (int) $r->c,
                'cancelled' => (int) $r->cancelled,
                'value' => round((float) $r->v, 2),
                'avg_value' => ((int) $r->c - (int) $r->cancelled) > 0 ? round((float) $r->v / ((int) $r->c - (int) $r->cancelled), 2) : null,
                'cancellation_rate' => $this->rate((int) $r->cancelled, (int) $r->c),
            ])
            ->sortByDesc('bookings')->values();

        // Lead time: days between booking and the date of the service.
        $leadBands = [
            ['key' => 'same_day', 'max' => 0, 'count' => 0],
            ['key' => '1_3', 'max' => 3, 'count' => 0],
            ['key' => '4_7', 'max' => 7, 'count' => 0],
            ['key' => '8_30', 'max' => 30, 'count' => 0],
            ['key' => 'over_30', 'max' => PHP_INT_MAX, 'count' => 0],
        ];
        $leadDays = [];
        $series = array_map(fn () => ['completed' => 0, 'confirmed' => 0, 'pending' => 0, 'cancelled' => 0, 'other' => 0], $buckets);
        $guests = [];
        $rows = (clone $q)->get(['t.created_at', 't.status', 't.number_of_guests', DB::raw('COALESCE(t.check_in_date, t.booking_date) as service_date')]);
        foreach ($rows as $row) {
            $status = strtolower((string) $row->status);
            $idx = $rq->bucketIndex($buckets, $row->created_at);
            if ($idx !== null) {
                $series[$idx][array_key_exists($status, $series[$idx]) ? $status : 'other']++;
            }
            if ($row->number_of_guests !== null) {
                $guests[] = (int) $row->number_of_guests;
            }
            if ($row->service_date && $status !== 'cancelled') {
                $days = (int) Carbon::parse($row->created_at)->startOfDay()->diffInDays(Carbon::parse($row->service_date)->startOfDay(), false);
                if ($days >= 0) {
                    $leadDays[] = $days;
                    foreach ($leadBands as &$band) {
                        if ($days <= $band['max']) {
                            $band['count']++;
                            break;
                        }
                    }
                    unset($band);
                }
            }
        }

        return [
            'summary' => [
                'bookings' => $total,
                'completed' => $count('completed'),
                'confirmed' => $count('confirmed'),
                'pending' => $count('pending'),
                'cancelled' => $count('cancelled'),
                'paid_bookings' => $paidBookings,
                'paid_rate' => $this->rate($paidBookings, $total),
                'marked_paid_without_payment' => $markedPaidWithoutPayment,
                'cancellation_rate' => $this->rate($count('cancelled'), $total),
                'avg_lead_days' => $leadDays ? round(array_sum($leadDays) / count($leadDays), 1) : null,
                'avg_guests' => $guests ? round(array_sum($guests) / count($guests), 1) : null,
            ],
            'funnel' => $funnel,
            'by_type' => $byType,
            'lead_time' => array_map(fn ($b) => ['key' => $b['key'], 'count' => $b['count']], $leadBands),
            'trend' => array_map(fn ($b, $s) => ['label' => $b['label']] + $s, $buckets, $series),
        ];
    }

    // ---------------------------------------------------------------------
    // Finance: money in and out over time, and a statement per business
    // ---------------------------------------------------------------------

    private function finance(ReportQuery $rq, array $buckets): ?array
    {
        $payments = $rq->scoped('payments');
        if (! $payments) {
            return null;
        }

        $revenueSeries = fn (ReportQuery $period, array $b) => $period->sumIntoBuckets($b, $this->paidPayments($period)
            ->get([DB::raw('COALESCE(t.paid_at, t.created_at) as at'), 't.amount'])
            ->map(fn ($r) => [$r->at, $r->amount]));

        $revenue = $revenueSeries($rq, $buckets);

        $commissionRows = ($c = $rq->scopedInRange('commission'))
            ? $c->whereNotIn(DB::raw('LOWER(t.status)'), self::VOID_COMMISSION)->get(['t.created_at', 't.commission_amount', 't.business_net_amount'])
            : null;
        $commission = $commissionRows ? $rq->sumIntoBuckets($buckets, $commissionRows->map(fn ($r) => [$r->created_at, $r->commission_amount])) : null;

        $refunds = ($r = $rq->scoped('refunds'))
            ? $rq->sumIntoBuckets($buckets, $r->whereIn(DB::raw('LOWER(t.status)'), self::SETTLED_REFUNDS)
                ->whereBetween(DB::raw('COALESCE(t.processed_at, t.reviewed_at, t.created_at)'), $rq->between())
                ->get([DB::raw('COALESCE(t.processed_at, t.reviewed_at, t.created_at) as at'), 't.net_refund_amount'])
                ->map(fn ($x) => [$x->at, $x->net_refund_amount]))
            : null;

        $payouts = ($p = $rq->scoped('payouts'))
            ? $rq->sumIntoBuckets($buckets, $this->settledPayouts($p, $rq)
                ->get([DB::raw('COALESCE(t.processed_at, t.approved_at, t.created_at) as at'), 't.amount'])
                ->map(fn ($x) => [$x->at, $x->amount]))
            : null;

        // Previous period revenue, lined up bucket by bucket for a faded comparison line.
        $previousRevenue = null;
        if ($rq->hasPrevious()) {
            $prev = $rq->forPeriod($rq->prevStart, $rq->prevEnd);
            [$prevBuckets] = $prev->buckets();
            $prevValues = $revenueSeries($prev, $prevBuckets);
            $previousRevenue = array_map(fn ($b, $v) => ['label' => $b['label'], 'revenue' => round($v, 2)], $prevBuckets, $prevValues);
        }

        $trend = [];
        foreach ($buckets as $i => $b) {
            $trend[] = [
                'label' => $b['label'],
                'revenue' => round($revenue[$i], 2),
                'previous_revenue' => $previousRevenue[$i]['revenue'] ?? null,
                'previous_label' => $previousRevenue[$i]['label'] ?? null,
                'commission' => $commission ? round($commission[$i], 2) : null,
                'refunds' => $refunds ? round($refunds[$i], 2) : null,
                'payouts' => $payouts ? round($payouts[$i], 2) : null,
            ];
        }

        return [
            'summary' => [
                'revenue' => round(array_sum($revenue), 2),
                'previous_revenue' => $previousRevenue ? round(array_sum(array_column($previousRevenue, 'revenue')), 2) : null,
                'commission' => $commission ? round(array_sum($commission), 2) : null,
                'business_share' => $commissionRows ? round((float) $commissionRows->sum('business_net_amount'), 2) : null,
                'refunds' => $refunds ? round(array_sum($refunds), 2) : null,
                'payouts' => $payouts ? round(array_sum($payouts), 2) : null,
                'owed_to_businesses' => $this->owedToBusinesses($rq),
            ],
            'trend' => $trend,
            'by_business' => $this->businessStatement($rq),
        ];
    }

    /** Paid payments whose payment date falls in the period. */
    private function paidPayments(ReportQuery $rq): Builder
    {
        return $rq->scoped('payments')
            ->whereIn(DB::raw('LOWER(t.status)'), self::PAID)
            ->whereBetween(DB::raw('COALESCE(t.paid_at, t.created_at)'), $rq->between());
    }

    private function settledPayouts(Builder $q, ReportQuery $rq): Builder
    {
        return $q->whereIn(DB::raw('LOWER(t.status)'), self::SETTLED_PAYOUTS)
            ->whereBetween(DB::raw('COALESCE(t.processed_at, t.approved_at, t.created_at)'), $rq->between());
    }

    /**
     * Businesses' earned share (after commission) minus what has been paid out,
     * across all time: the balance the platform still holds for them.
     */
    private function owedToBusinesses(ReportQuery $rq): ?float
    {
        $earned = $rq->scoped('commission');
        $paidOut = $rq->scoped('payouts');
        if (! $earned || ! $paidOut) {
            return null;
        }
        $earnedTotal = (float) $earned->whereNotIn(DB::raw('LOWER(t.status)'), self::VOID_COMMISSION)->sum('t.business_net_amount');
        $paidTotal = (float) $paidOut->whereIn(DB::raw('LOWER(t.status)'), self::SETTLED_PAYOUTS)->sum('t.amount');
        return round($earnedTotal - $paidTotal, 2);
    }

    /** Revenue, commission, business share and payouts per business for the period. */
    private function businessStatement(ReportQuery $rq): array
    {
        $revenue = $this->paidPayments($rq)
            ->select('t.business_id', DB::raw('count(*) as c'), DB::raw('SUM(t.amount) as a'))
            ->groupBy('t.business_id')->get()->keyBy('business_id');

        $commission = ($c = $rq->scopedInRange('commission'))
            ? $c->whereNotIn(DB::raw('LOWER(t.status)'), self::VOID_COMMISSION)
                ->select('t.business_id', DB::raw('SUM(t.commission_amount) as fee'), DB::raw('SUM(t.business_net_amount) as net'))
                ->groupBy('t.business_id')->get()->keyBy('business_id')
            : collect();

        $payouts = ($p = $rq->scoped('payouts'))
            ? $this->settledPayouts($p, $rq)->select('t.business_id', DB::raw('SUM(t.amount) as a'))
                ->groupBy('t.business_id')->pluck('a', 'business_id')
            : collect();

        $ids = $revenue->keys()->merge($commission->keys())->merge($payouts->keys())->filter()->unique();
        $names = DB::table('businesses')->whereIn('id', $ids)->pluck('name', 'id');

        return $ids->map(fn ($id) => [
            'id' => (int) $id,
            'name' => $names[$id] ?? "Business #$id",
            'payments' => (int) ($revenue[$id]->c ?? 0),
            'revenue' => round((float) ($revenue[$id]->a ?? 0), 2),
            'commission' => round((float) ($commission[$id]->fee ?? 0), 2),
            'business_share' => round((float) ($commission[$id]->net ?? 0), 2),
            'payouts' => round((float) ($payouts[$id] ?? 0), 2),
        ])->sortByDesc('revenue')->values()->take(self::TOP * 2)->all();
    }

    // ---------------------------------------------------------------------
    // Rankings: top businesses, places, provinces and categories
    // ---------------------------------------------------------------------

    private function rankings(ReportQuery $rq): array
    {
        return [
            'businesses' => $this->topBusinesses($rq),
            'places' => $this->topPlaces($rq),
            'provinces' => $this->topByBusinessColumn($rq, 'province_id', 'provinces'),
            'categories' => $this->topByBusinessColumn($rq, 'category_id', 'categories'),
        ];
    }

    private function topBusinesses(ReportQuery $rq): ?array
    {
        $bookings = $rq->scopedInRange('bookings');
        if (! $bookings) {
            return null;
        }
        $stats = $bookings
            ->select(
                't.business_id',
                DB::raw('count(*) as c'),
                DB::raw("SUM(CASE WHEN LOWER(t.status) = 'cancelled' THEN 1 ELSE 0 END) as cancelled")
            )
            ->groupBy('t.business_id')->get()->keyBy('business_id');
        $revenue = $this->paidPayments($rq)->select('t.business_id', DB::raw('SUM(t.amount) as a'))
            ->groupBy('t.business_id')->pluck('a', 'business_id');

        $ids = $stats->keys()->merge($revenue->keys())->filter()->unique();
        $info = DB::table('businesses')->whereIn('id', $ids)->get(['id', 'name', 'rating'])->keyBy('id');

        return $ids->map(fn ($id) => [
            'id' => (int) $id,
            'name' => $info[$id]->name ?? "Business #$id",
            'revenue' => round((float) ($revenue[$id] ?? 0), 2),
            'bookings' => (int) ($stats[$id]->c ?? 0),
            'cancellation_rate' => $this->rate((int) ($stats[$id]->cancelled ?? 0), (int) ($stats[$id]->c ?? 0)),
            'rating' => isset($info[$id]->rating) ? round((float) $info[$id]->rating, 1) : null,
        ])->sortBy([['revenue', 'desc'], ['bookings', 'desc']])->values()->take(self::TOP)->all();
    }

    /** Places travellers saved to favourites in the period, with reviews written in it. */
    private function topPlaces(ReportQuery $rq): ?array
    {
        $favorites = $rq->scopedInRange('favorites');
        if (! $favorites) {
            return null;
        }
        $saved = $favorites->select('t.place_id', DB::raw('count(*) as c'))->groupBy('t.place_id')->pluck('c', 'place_id');
        $reviews = ($r = $rq->scopedInRange('reviews'))
            ? $r->whereNotNull('t.place_id')->select('t.place_id', DB::raw('count(*) as c'))->groupBy('t.place_id')->pluck('c', 'place_id')
            : collect();

        $ids = $saved->keys()->merge($reviews->keys())->filter()->unique();
        $info = DB::table('places')->whereIn('id', $ids)->get(['id', 'name', 'rating'])->keyBy('id');

        return $ids->map(fn ($id) => [
            'id' => (int) $id,
            'name' => $info[$id]->name ?? "Place #$id",
            'favorites' => (int) ($saved[$id] ?? 0),
            'reviews' => (int) ($reviews[$id] ?? 0),
            'rating' => isset($info[$id]->rating) ? round((float) $info[$id]->rating, 1) : null,
        ])->sortBy([['favorites', 'desc'], ['reviews', 'desc']])->values()->take(self::TOP)->all();
    }

    /** Bookings and paid revenue grouped by the business's province or category. */
    private function topByBusinessColumn(ReportQuery $rq, string $column, string $table): ?array
    {
        $bookings = $rq->scopedInRange('bookings');
        if (! $bookings) {
            return null;
        }
        $counts = $bookings->join('businesses as bz', 'bz.id', '=', 't.business_id')
            ->select("bz.$column as k", DB::raw('count(*) as c'))
            ->groupBy('k')->pluck('c', 'k');
        $revenue = $this->paidPayments($rq)->join('businesses as bz', 'bz.id', '=', 't.business_id')
            ->select("bz.$column as k", DB::raw('SUM(t.amount) as a'))
            ->groupBy('k')->pluck('a', 'k');

        $ids = $counts->keys()->merge($revenue->keys())->filter()->unique();
        $names = DB::table($table)->whereIn('id', $ids)->pluck('name', 'id');

        return $ids->map(fn ($id) => [
            'id' => (int) $id,
            'name' => $names[$id] ?? 'Unknown',
            'bookings' => (int) ($counts[$id] ?? 0),
            'revenue' => round((float) ($revenue[$id] ?? 0), 2),
        ])->sortBy([['bookings', 'desc'], ['revenue', 'desc']])->values()->take(self::TOP)->all();
    }

    // ---------------------------------------------------------------------
    // Users: growth, activity and repeat customers
    // ---------------------------------------------------------------------

    private function users(ReportQuery $rq, array $buckets): array
    {
        $groupOf = fn (?string $role) => match (User::normalizeRole($role)) {
            User::ROLE_USER => 'tourists',
            User::ROLE_BUSINESS_OWNER => 'business_owners',
            default => 'staff',
        };

        // Accounts have no province or business, so growth figures only exist without those filters.
        $growth = null;
        if (! $rq->narrowed()) {
            $series = array_map(fn () => ['tourists' => 0, 'business_owners' => 0, 'staff' => 0], $buckets);
            $byRole = ['tourists' => 0, 'business_owners' => 0, 'staff' => 0];
            foreach ($rq->scopedInRange('users')->get(['t.created_at', 't.role']) as $user) {
                $group = $groupOf($user->role);
                $byRole[$group]++;
                $idx = $rq->bucketIndex($buckets, $user->created_at);
                if ($idx !== null) {
                    $series[$idx][$group]++;
                }
            }

            $running = DB::table('users')->where('created_at', '<', $rq->start)->count();
            $trend = [];
            foreach ($buckets as $i => $b) {
                $new = array_sum($series[$i]);
                // Buckets after today stay empty instead of repeating the running total.
                $running += $new;
                $trend[] = ['label' => $b['label'], 'total_users' => $b['start'] <= $rq->now->getTimestamp() ? $running : null] + $series[$i];
            }

            $growth = [
                'new_users' => array_sum($byRole),
                'by_role' => $byRole,
                'total_users' => DB::table('users')->where('created_at', '<=', $rq->end)->count(),
                'active_users' => DB::table('users')->whereBetween('last_active_at', $rq->between())->count(),
                'trend' => $trend,
            ];
        }

        // Customers who booked: follows every filter, because bookings carry the business.
        $bookers = null;
        if ($b = $rq->scopedInRange('bookings')) {
            $perUser = $b->whereNotNull('t.user_id')->select('t.user_id', DB::raw('count(*) as c'))->groupBy('t.user_id')->pluck('c', 'user_id');
            $customers = $perUser->count();
            $repeat = $perUser->filter(fn ($c) => $c >= 2)->count();
            $firstTime = $customers > 0
                ? DB::table('bookings')->whereIn('user_id', $perUser->keys())
                    ->select('user_id', DB::raw('MIN(created_at) as first_at'))->groupBy('user_id')->get()
                    ->filter(fn ($r) => Carbon::parse($r->first_at)->gte($rq->start))->count()
                : 0;
            $bookers = [
                'customers' => $customers,
                'repeat_customers' => $repeat,
                'repeat_rate' => $this->rate($repeat, $customers),
                'first_time_customers' => $firstTime,
                'bookings_per_customer' => $customers > 0 ? round($perUser->sum() / $customers, 1) : null,
            ];
        }

        return ['growth' => $growth, 'customers' => $bookers];
    }

    // ---------------------------------------------------------------------
    // Reviews: volume, rating, replies and moderation
    // ---------------------------------------------------------------------

    private function reviews(ReportQuery $rq, array $buckets): ?array
    {
        $q = $rq->scopedInRange('reviews');
        if (! $q) {
            return null;
        }

        $total = (clone $q)->count();
        $avg = (clone $q)->avg('t.rating');
        $stars = (clone $q)->select(DB::raw('ROUND(t.rating) as s'), DB::raw('count(*) as c'))->groupBy('s')->pluck('c', 's');
        $replied = (clone $q)->whereExists(fn ($e) => $e->select(DB::raw(1))->from('review_replies as rr')->whereColumn('rr.review_id', 't.id'))->count();
        $awaiting = (clone $q)->whereIn(DB::raw('LOWER(t.status)'), ['pending', 'flagged'])->count();

        $count = array_fill(0, count($buckets), 0);
        $sum = array_fill(0, count($buckets), 0.0);
        foreach ((clone $q)->get(['t.created_at', 't.rating']) as $row) {
            $idx = $rq->bucketIndex($buckets, $row->created_at);
            if ($idx !== null) {
                $count[$idx]++;
                $sum[$idx] += (float) $row->rating;
            }
        }

        $lowest = (clone $q)->whereNotNull('t.place_id')
            ->join('places as pl', 'pl.id', '=', 't.place_id')
            ->select('pl.id', 'pl.name', DB::raw('AVG(t.rating) as avg_rating'), DB::raw('count(*) as c'))
            ->groupBy('pl.id', 'pl.name')
            ->orderBy('avg_rating')->orderByDesc('c')
            ->limit(5)->get()
            ->map(fn ($r) => ['id' => (int) $r->id, 'name' => $r->name, 'avg_rating' => round((float) $r->avg_rating, 2), 'reviews' => (int) $r->c]);

        return [
            'summary' => [
                'reviews' => $total,
                'avg_rating' => $avg !== null ? round((float) $avg, 2) : null,
                'replied' => $replied,
                'reply_rate' => $this->rate($replied, $total),
                'awaiting_moderation' => $awaiting,
            ],
            'stars' => array_map(fn ($n) => ['stars' => $n, 'count' => (int) ($stars[$n] ?? 0)], [5, 4, 3, 2, 1]),
            'trend' => array_map(fn ($b, $c, $s) => [
                'label' => $b['label'],
                'reviews' => $c,
                'avg_rating' => $c > 0 ? round($s / $c, 2) : null,
            ], $buckets, $count, $sum),
            'lowest_rated_places' => $lowest,
        ];
    }

    private function rate(int|float $part, int|float $whole): ?float
    {
        return $whole > 0 ? round(($part / $whole) * 100, 1) : null;
    }
}

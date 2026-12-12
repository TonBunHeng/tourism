<?php

namespace App\Services\Reports\Export;

use App\Models\User;
use App\Services\Reports\ReportQuery;
use Generator;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * What each dataset sheet holds: its columns, the query (through ReportQuery, so the
 * period, location / business / category / booking-type filters and status group are
 * the same as on the analytics page) and how a row is turned into cells.
 */
class DatasetExports
{
    public const LABELS = [
        'bookings' => 'Bookings',
        'payments' => 'Payments',
        'payouts' => 'Payouts',
        'places' => 'Places',
        'events' => 'Events',
        'tours' => 'Tours',
        'users' => 'Users',
        'reviews' => 'Reviews',
        'categories' => 'Categories',
    ];

    public static function keys(): array
    {
        return array_keys(self::LABELS);
    }

    public static function columns(string $key): array
    {
        $c = fn (string $k, string $label, string $type = 'string', ?int $width = null) => array_filter(
            ['key' => $k, 'label' => $label, 'type' => $type, 'width' => $width],
            fn ($v) => $v !== null
        );

        return match ($key) {
            'bookings' => [
                $c('booking_reference', 'Reference'), $c('created_at', 'Booked at', 'datetime'), $c('service_date', 'Service date', 'date'),
                $c('booking_type', 'Type'), $c('customer_name', 'Customer'), $c('customer_email', 'Customer email'),
                $c('business', 'Business'), $c('province', 'Province'), $c('number_of_guests', 'Guests', 'int'),
                $c('total_price', 'Total price', 'money'), $c('paid_amount', 'Paid amount', 'money'),
                $c('remaining_balance', 'Balance due', 'money'), $c('currency', 'Currency'), $c('status', 'Status'),
                $c('payment_status', 'Payment status'), $c('confirmed_at', 'Confirmed at', 'datetime'),
                $c('completed_at', 'Completed at', 'datetime'), $c('cancelled_at', 'Cancelled at', 'datetime'),
                $c('cancellation_reason', 'Cancellation reason', 'text', 40),
            ],
            'payments' => [
                $c('payment_reference', 'Reference'), $c('created_at', 'Created at', 'datetime'), $c('paid_at', 'Paid at', 'datetime'),
                $c('booking_reference', 'Booking'), $c('customer', 'Customer'), $c('business', 'Business'),
                $c('method', 'Method'), $c('payment_type', 'Payment type'), $c('amount', 'Amount', 'money'),
                $c('currency', 'Currency'), $c('status', 'Status'), $c('provider_tx_id', 'Provider transaction ID'),
            ],
            'payouts' => [
                $c('payout_reference', 'Reference'), $c('created_at', 'Requested at', 'datetime'), $c('business', 'Business'),
                $c('amount', 'Amount', 'money'), $c('currency', 'Currency'), $c('payout_method', 'Method'),
                $c('bank_name', 'Bank'), $c('account_name', 'Account name'), $c('account_number', 'Account number (last 4)'),
                $c('status', 'Status'), $c('approved_at', 'Approved at', 'datetime'), $c('processed_at', 'Processed at', 'datetime'),
                $c('settlement_reference', 'Settlement reference'), $c('rejection_reason', 'Rejection reason', 'text', 40),
            ],
            'places' => [
                $c('id', 'ID', 'id', 8), $c('name', 'Place'), $c('category', 'Category'), $c('province', 'Province'),
                $c('address', 'Address', 'string', 36), $c('rating', 'Rating', 'number'), $c('reviews_count', 'Reviews', 'int'),
                $c('visitors_count', 'Visitors', 'int'), $c('price', 'Entry price', 'money'), $c('is_featured', 'Featured', 'bool'),
                $c('status', 'Status'), $c('created_at', 'Created at', 'datetime'),
            ],
            'events' => [
                $c('id', 'ID', 'id', 8), $c('title', 'Event'), $c('category', 'Category'), $c('location', 'Location', 'string', 30),
                $c('province', 'Province'), $c('business', 'Business'), $c('start_date', 'Starts', 'date'), $c('end_date', 'Ends', 'date'),
                $c('attendees_count', 'Attendees', 'int'), $c('price', 'Price', 'money'), $c('organizer', 'Organizer'),
                $c('status', 'Status'), $c('created_at', 'Created at', 'datetime'),
            ],
            'tours' => [
                $c('id', 'ID', 'id', 8), $c('title', 'Tour'), $c('destination', 'Destination'), $c('province', 'Province'),
                $c('duration', 'Duration'), $c('price', 'Price per person', 'money'), $c('currency', 'Currency'),
                $c('rating', 'Rating', 'number'), $c('reviews_count', 'Reviews', 'int'), $c('category', 'Category'),
                $c('difficulty', 'Difficulty'), $c('max_travelers', 'Max travellers', 'int'), $c('status', 'Status'),
                $c('created_at', 'Created at', 'datetime'),
            ],
            'users' => [
                $c('id', 'ID', 'id', 8), $c('name', 'Name'), $c('email', 'Email', 'string', 30), $c('role', 'Role'),
                $c('status', 'Status'), $c('email_verified', 'Email verified', 'bool'), $c('location', 'Location'),
                $c('created_at', 'Joined at', 'datetime'), $c('last_active_at', 'Last active', 'datetime'),
            ],
            'reviews' => [
                $c('id', 'ID', 'id', 8), $c('created_at', 'Written at', 'datetime'), $c('reviewer', 'Reviewer'),
                $c('place', 'Place'), $c('business', 'Business'), $c('rating', 'Rating', 'number'), $c('title', 'Title', 'string', 30),
                $c('comment', 'Comment', 'text'), $c('status', 'Status'), $c('is_verified', 'Verified stay', 'bool'),
            ],
            'categories' => [
                $c('id', 'ID', 'id', 8), $c('name', 'Category'), $c('description', 'Description', 'text', 50),
                $c('places', 'Places', 'int'), $c('businesses', 'Businesses', 'int'), $c('status', 'Status'),
                $c('created_at', 'Created at', 'datetime'),
            ],
        };
    }

    /**
     * Rows of one dataset for the period and filters, newest first.
     * Null when the dataset cannot honour an active filter (it is left out of the file).
     */
    public static function rows(string $key, ReportQuery $rq): ?Generator
    {
        $q = $rq->rangeKey === 'all' ? $rq->scoped($key) : $rq->scopedInRange($key);
        if ($q === null) {
            return null;
        }
        $rq->applyStatusFilter($q, $key);
        self::select($key, $q);

        return (function () use ($q, $key) {
            foreach ($q->lazyByIdDesc(1000, 't.id', 'id') as $row) {
                yield self::map($key, (array) $row);
            }
        })();
    }

    private static function select(string $key, Builder $q): void
    {
        $business = fn () => $q->leftJoin('businesses as b', 'b.id', '=', 't.business_id');

        match ($key) {
            'bookings' => tap($business(), fn () => $q->leftJoin('provinces as pr', 'pr.id', '=', 'b.province_id'))
                ->select('t.id', 't.booking_reference', 't.created_at', 't.booking_date', 't.check_in_date', 't.booking_type',
                    't.customer_name', 't.customer_email', 'b.name as business', 'pr.name as province', 't.number_of_guests',
                    't.total_price', 't.paid_amount', 't.remaining_balance', 't.currency', 't.status', 't.payment_status',
                    't.confirmed_at', 't.completed_at', 't.cancelled_at', 't.cancellation_reason'),
            'payments' => $business()
                ->leftJoin('bookings as bk', 'bk.id', '=', 't.booking_id')
                ->leftJoin('users as u', 'u.id', '=', 't.user_id')
                ->select('t.id', 't.payment_reference', 't.created_at', 't.paid_at', 'bk.booking_reference',
                    DB::raw('COALESCE(bk.customer_name, u.name) as customer'), 'b.name as business', 't.payment_method',
                    't.payment_type', 't.amount', 't.currency', 't.status', 't.provider_tx_id'),
            'payouts' => $business()
                ->select('t.id', 't.payout_reference', 't.created_at', 'b.name as business', 't.amount', 't.currency',
                    't.payout_method', 't.bank_name', 't.account_name', 't.account_number', 't.status', 't.approved_at',
                    't.processed_at', 't.settlement_reference', 't.rejection_reason'),
            'places' => $q->leftJoin('categories as c', 'c.id', '=', 't.category_id')
                ->leftJoin('provinces as pr', 'pr.id', '=', 't.province_id')
                ->select('t.id', 't.name', 'c.name as category', 'pr.name as province', 't.address', 't.rating',
                    't.reviews_count', 't.visitors_count', 't.price', 't.is_featured', 't.status', 't.created_at'),
            'events' => $business()
                ->leftJoin('provinces as pr', 'pr.id', '=', 't.province_id')
                ->select('t.id', 't.title', 't.category', 't.location', 'pr.name as province', 'b.name as business',
                    't.start_date', 't.end_date', 't.attendees_count', 't.price', 't.organizer', 't.status', 't.created_at'),
            'tours' => $q->leftJoin('provinces as pr', 'pr.id', '=', 't.province_id')
                ->select('t.id', 't.title', 't.destination', DB::raw('COALESCE(pr.name, t.province) as province'), 't.duration',
                    't.price', 't.currency', 't.rating', 't.reviews_count', 't.category', 't.difficulty', 't.max_travelers',
                    't.status', 't.created_at'),
            'users' => $q->select('t.id', 't.name', 't.email', 't.role', 't.status', 't.email_verified_at', 't.location',
                't.created_at', 't.last_active_at'),
            'reviews' => $business()
                ->leftJoin('users as u', 'u.id', '=', 't.user_id')
                ->leftJoin('places as pl', 'pl.id', '=', 't.place_id')
                ->select('t.id', 't.created_at', 'u.name as reviewer', 'pl.name as place', 'b.name as business', 't.rating',
                    't.title', 't.comment', 't.status', 't.is_verified'),
            'categories' => $q->select('t.id', 't.name', 't.description', 't.status', 't.created_at',
                DB::raw('(SELECT COUNT(*) FROM places WHERE places.category_id = t.id) as places'),
                DB::raw('(SELECT COUNT(*) FROM businesses WHERE businesses.category_id = t.id) as businesses')),
        };
    }

    private static function map(string $key, array $r): array
    {
        $label = fn (?string $v) => $v === null || $v === '' ? null : Str::of($v)->replace(['_', '-'], ' ')->title()->toString();

        if (array_key_exists('status', $r)) {
            $r['status'] = $label($r['status']);
        }

        return match ($key) {
            'bookings' => array_merge($r, [
                'service_date' => $r['booking_date'] ?? $r['check_in_date'],
                'booking_type' => $label($r['booking_type']),
                'payment_status' => $label($r['payment_status']),
            ]),
            'payments' => array_merge($r, [
                'method' => ReportQuery::paymentMethodLabel($r['payment_method']),
                'payment_type' => $label($r['payment_type']),
            ]),
            'payouts' => array_merge($r, [
                'payout_method' => $label($r['payout_method']),
                'account_number' => self::maskAccount($r['account_number']),
            ]),
            'users' => array_merge($r, [
                'role' => $label(User::normalizeRole($r['role'])),
                'email_verified' => $r['email_verified_at'] !== null,
            ]),
            default => $r,
        };
    }

    /** Bank account numbers are kept to their last 4 digits in exported files. */
    private static function maskAccount(?string $number): ?string
    {
        $digits = preg_replace('/\s+/', '', (string) $number);
        if ($digits === '') {
            return null;
        }
        return strlen($digits) <= 4 ? '••••' : '••••' . substr($digits, -4);
    }
}

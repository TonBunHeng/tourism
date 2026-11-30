<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Business;
use App\Models\Notification;
use App\Models\Review;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SyncController extends Controller
{
    /**
     * Compute a lightweight change-detection stamp for a table: "{count}:{max_id}:{max_ts}".
     * Detects inserts, updates, and deletes in a single indexed aggregate query.
     */
    private function tableStamp(string $table, string $tsColumn = 'updated_at', ?callable $scope = null): ?string
    {
        try {
            $query = DB::table($table);
            if ($scope) {
                $scope($query);
            }

            $select = "COUNT(*) as c, COALESCE(MAX(id), 0) as mid";
            if ($tsColumn !== '') {
                $select .= ", MAX({$tsColumn}) as mts";
            }

            $row = $query->selectRaw($select)->first();
            if (!$row) {
                return '0:0:';
            }

            return "{$row->c}:{$row->mid}:" . ($row->mts ?? '');
        } catch (\Throwable) {
            return null;
        }
    }

    /**
     * Ultra-lightweight real-time pulse endpoint.
     * Returns timestamps, counters, and entity stamps so all portals sync automatically without page refresh.
     */
    public function pulse(Request $request): JsonResponse
    {
        $user = auth('sanctum')->user() ?? $request->user();
        $unreadCount = 0;

        if ($user) {
            $unreadCount = Notification::where('user_id', $user->id)
                ->where('read', false)
                ->count();
        }

        // Backward-compatible latest timestamps
        $latestBooking = Booking::select('id', 'updated_at')->latest('updated_at')->first();
        $latestReview = Review::select('id', 'updated_at')->latest('updated_at')->first();
        $latestBusiness = Business::select('id', 'updated_at')->latest('updated_at')->first();

        $ownerLatestBookingTime = null;
        $ownerBizIds = collect();
        if ($user && $user->role === 'business_owner') {
            $ownerBizIds = Business::where('owner_id', $user->id)->pluck('id');
            $ownerBooking = Booking::select('id', 'updated_at')
                ->whereIn('business_id', $ownerBizIds)
                ->latest('updated_at')
                ->first();
            $ownerLatestBookingTime = $ownerBooking?->updated_at?->timestamp;
        }

        $userLatestBookingTime = null;
        if ($user) {
            $userBooking = Booking::select('id', 'updated_at')
                ->where('user_id', $user->id)
                ->latest('updated_at')
                ->first();
            $userLatestBookingTime = $userBooking?->updated_at?->timestamp;
        }

        $isAdmin = $user && in_array(User::normalizeRole($user->role), [
            User::ROLE_SUPER_ADMIN,
            User::ROLE_ADMIN,
            User::ROLE_GUIDE_EDITOR,
            'tourism_content_editor',
        ], true);
        $isFullAdmin = $user && $user->isAdmin();

        // Public & shared catalog stamps
        $stamps = [
            'places' => $this->tableStamp('places'),
            'tours' => $this->tableStamp('tours'),
            'events' => $this->tableStamp('events'),
            'categories' => $this->tableStamp('categories'),
            'provinces' => $this->tableStamp('provinces'),
            'guides' => $this->tableStamp('users', 'updated_at', function ($q) {
                $q->where('role', User::ROLE_GUIDE_EDITOR)
                    ->orWhere('role', 'like', '%guide%')
                    ->orWhere('role', 'like', '%editor%');
            }),
            'galleries' => implode('|', array_filter([
                $this->tableStamp('gallery_media'),
                $this->tableStamp('gallery_comments'),
                $this->tableStamp('gallery_comment_reactions'),
                $this->tableStamp('gallery_likes'),
            ])),
            'reviews' => implode('|', array_filter([
                $this->tableStamp('reviews'),
                $this->tableStamp('review_replies'),
            ])),
            'businesses' => implode('|', array_filter([
                $this->tableStamp('businesses'),
                $this->tableStamp('business_services'),
                $this->tableStamp('business_promotions'),
                $this->tableStamp('business_hours'),
                $this->tableStamp('business_images'),
                $this->tableStamp('business_members'),
            ])),
            'settings' => $this->tableStamp('system_settings', 'updated_at'),
            'support' => implode('|', array_filter([
                $this->tableStamp('support_items'),
                $this->tableStamp('support_inquiries'),
            ])),
        ];

        // Authenticated user-scoped stamps
        if ($user) {
            $stamps['notifications'] = $this->tableStamp('notifications', 'updated_at', function ($q) use ($user) {
                $q->where('user_id', $user->id);
            });
            $stamps['user_bookings'] = $this->tableStamp('bookings', 'updated_at', function ($q) use ($user) {
                $q->where('user_id', $user->id);
            });
            $stamps['trips'] = implode('|', array_filter([
                $this->tableStamp('trips', 'updated_at', fn ($q) => $q->where('user_id', $user->id)),
                $this->tableStamp('trip_itineraries'),
            ]));
            $stamps['achievements'] = $this->tableStamp('user_achievements', 'updated_at', function ($q) use ($user) {
                $q->where('user_id', $user->id);
            });
            $stamps['favorites'] = $isAdmin
                ? $this->tableStamp('favorites')
                : $this->tableStamp('favorites', 'updated_at', fn ($q) => $q->where('user_id', $user->id));
            $stamps['payments'] = $isFullAdmin
                ? implode('|', array_filter([
                    $this->tableStamp('payments'),
                    $this->tableStamp('payment_transactions'),
                ]))
                : $this->tableStamp('payments', 'updated_at', fn ($q) => $q->where('user_id', $user->id));
            $stamps['refunds'] = $isFullAdmin
                ? $this->tableStamp('refunds')
                : $this->tableStamp('refunds', 'updated_at', fn ($q) => $q->where('user_id', $user->id));
            $stamps['user_self'] = $this->tableStamp('users', 'updated_at', fn ($q) => $q->where('id', $user->id));
        }

        // Business owner scoped stamps
        if ($user && $user->role === 'business_owner') {
            $stamps['owner_bookings'] = $ownerBizIds->isNotEmpty()
                ? $this->tableStamp('bookings', 'updated_at', fn ($q) => $q->whereIn('business_id', $ownerBizIds))
                : '0:0:';
            $stamps['payouts'] = $ownerBizIds->isNotEmpty()
                ? $this->tableStamp('payouts', 'updated_at', fn ($q) => $q->whereIn('business_id', $ownerBizIds))
                : '0:0:';
        }

        // Admin & staff global stamps
        if ($isAdmin) {
            $stamps['bookings'] = $this->tableStamp('bookings');
            $stamps['deletion_requests'] = $this->tableStamp('deletion_requests');
        }

        if ($isFullAdmin) {
            $stamps['users'] = $this->tableStamp('users');
            $stamps['payouts'] = $this->tableStamp('payouts');
            $stamps['commissions'] = implode('|', array_filter([
                $this->tableStamp('commission_settings'),
                $this->tableStamp('commission_transactions'),
            ]));
            $stamps['security_alerts'] = implode('|', array_filter([
                $this->tableStamp('security_alerts'),
                $this->tableStamp('login_attempts'),
                $this->tableStamp('blocked_ips'),
            ]));
            $stamps['audit_logs'] = $this->tableStamp('audit_logs');
        }

        return response()->json([
            'success' => true,
            'timestamp' => now()->timestamp,
            'unread_notifications' => $unreadCount,
            'latest_booking_id' => $latestBooking?->id,
            'latest_booking_time' => $latestBooking?->updated_at?->timestamp,
            'owner_latest_booking_time' => $ownerLatestBookingTime,
            'user_latest_booking_time' => $userLatestBookingTime,
            'latest_review_id' => $latestReview?->id,
            'latest_review_time' => $latestReview?->updated_at?->timestamp,
            'latest_business_id' => $latestBusiness?->id,
            'latest_business_time' => $latestBusiness?->updated_at?->timestamp,
            'stamps' => $stamps,
        ]);
    }
}

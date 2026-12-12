<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ReviewReplyResource;
use App\Http\Resources\ReviewResource;
use App\Models\Category;
use App\Models\Place;
use App\Models\Review;
use App\Models\ReviewImage;
use App\Models\ReviewReply;
use App\Services\AuditLogger;
use App\Traits\ApiResponse;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ReviewController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = Review::with(['user', 'place.category', 'images', 'replies.user']);

        if ($search = $request->query('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('title', 'like', "%{$search}%")
                  ->orWhere('comment', 'like', "%{$search}%");
            });
        }

        if ($placeId = $request->query('place_id')) {
            $query->where('place_id', $placeId);
        }

        if ($status = $request->query('status')) {
            if ($status !== 'All') {
                $query->where('status', $status);
            }
        }

        if ($rating = $request->query('rating')) {
            if ($rating !== 'All') {
                $query->where('rating', $rating);
            }
        }

        $perPage = (int) $request->query('per_page', 10);
        $reviews = $query->orderBy('id', 'desc')->paginate($perPage);

        return $this->successResponse(ReviewResource::collection($reviews), 'Reviews retrieved successfully.', 200, [
            'total' => $reviews->total(),
            'per_page' => $reviews->perPage(),
            'current_page' => $reviews->currentPage(),
            'last_page' => $reviews->lastPage(),
        ]);
    }

    public function analytics(Request $request): JsonResponse
    {
        $timeframe = $request->query('timeframe', '2026');
        $targetYear = is_numeric($timeframe) ? (int) $timeframe : (int) date('Y');
        $selectedCategory = $request->query('category', 'ALL');
        $selectedRating = $request->query('rating', 'ALL');

        // Base query with active filters (without eager loading for aggregate queries)
        $baseQuery = Review::query();

        if ($timeframe !== 'ALL' && is_numeric($timeframe)) {
            $baseQuery->whereYear('created_at', $targetYear);
        }

        if ($selectedCategory !== 'ALL' && !empty($selectedCategory)) {
            $baseQuery->whereHas('place.category', function ($q) use ($selectedCategory) {
                if (is_numeric($selectedCategory)) {
                    $q->where('id', $selectedCategory);
                } else {
                    $q->where('name', $selectedCategory);
                }
            });
        }

        if ($selectedRating !== 'ALL' && !empty($selectedRating)) {
            if ($selectedRating === 'positive') {
                $baseQuery->where('rating', '>=', 4);
            } elseif ($selectedRating === 'critical') {
                $baseQuery->where('rating', '<=', 3);
            } elseif (is_numeric($selectedRating)) {
                $baseQuery->where('rating', (int) $selectedRating);
            }
        }

        // Fast Overview Stats via SQL Aggregation (1 query instead of full table load)
        $statsRow = (clone $baseQuery)->selectRaw('
            COUNT(*) as total_count,
            COALESCE(AVG(rating), 0) as avg_rating,
            SUM(CASE WHEN rating >= 4 THEN 1 ELSE 0 END) as positive_count,
            SUM(CASE WHEN rating <= 3 THEN 1 ELSE 0 END) as critical_count,
            SUM(CASE WHEN status = "Approved" THEN 1 ELSE 0 END) as verified_count
        ')->first();

        $totalReviews = (int) ($statsRow->total_count ?? 0);
        $avgRating = round((float) ($statsRow->avg_rating ?? 0), 2);
        $posCount = (int) ($statsRow->positive_count ?? 0);
        $criticalCount = (int) ($statsRow->critical_count ?? 0);
        $positiveSentimentPct = $totalReviews > 0 ? round(($posCount / $totalReviews) * 100, 1) : 0.0;
        $criticalSentimentPct = $totalReviews > 0 ? round(($criticalCount / $totalReviews) * 100, 1) : 0.0;
        $verifiedCount = (int) ($statsRow->verified_count ?? 0);
        $verificationPct = $totalReviews > 0 ? round(($verifiedCount / $totalReviews) * 100, 1) : 0.0;

        // Rating Stars breakdown scoped to category & timeframe (1 single GROUP BY query instead of 5)
        $ratingScopeQuery = Review::query();
        if ($timeframe !== 'ALL' && is_numeric($timeframe)) {
            $ratingScopeQuery->whereYear('created_at', $targetYear);
        }
        if ($selectedCategory !== 'ALL' && !empty($selectedCategory)) {
            $ratingScopeQuery->whereHas('place.category', function ($q) use ($selectedCategory) {
                if (is_numeric($selectedCategory)) {
                    $q->where('id', $selectedCategory);
                } else {
                    $q->where('name', $selectedCategory);
                }
            });
        }

        $ratingCounts = (clone $ratingScopeQuery)
            ->selectRaw('rating, COUNT(*) as count')
            ->groupBy('rating')
            ->pluck('count', 'rating');

        $ratingScopeTotal = $ratingCounts->sum();

        $starColors = [
            5 => '#10b981',
            4 => '#3b82f6',
            3 => '#f59e0b',
            2 => '#f97316',
            1 => '#ef4444',
        ];
        $ratingDistribution = [];
        foreach ([5, 4, 3, 2, 1] as $star) {
            $starCount = (int) ($ratingCounts->get($star, 0));
            $ratingDistribution[] = [
                'stars' => $star,
                'rating' => $star,
                'count' => $starCount,
                'total' => $starCount,
                'percentage' => $ratingScopeTotal > 0 ? round(($starCount / $ratingScopeTotal) * 100) : 0,
                'name' => "{$star} Stars",
                'fillColor' => $starColors[$star],
            ];
        }

        // Categories breakdown (1 fast grouped query instead of N category queries)
        $categories = Category::all();
        $categoryColors = ['bg-[#003E83]', 'bg-rose-500', 'bg-emerald-500', 'bg-amber-500', 'bg-purple-500', 'bg-cyan-500', 'bg-indigo-500'];
        $categoryFillColors = ['#003E83', '#f43f5e', '#10b981', '#f59e0b', '#a855f7', '#06b6d4', '#6366f1'];

        $catScopeQuery = Review::query();
        if ($timeframe !== 'ALL' && is_numeric($timeframe)) {
            $catScopeQuery->whereYear('reviews.created_at', $targetYear);
        }
        if ($selectedRating !== 'ALL' && !empty($selectedRating)) {
            if ($selectedRating === 'positive') {
                $catScopeQuery->where('reviews.rating', '>=', 4);
            } elseif ($selectedRating === 'critical') {
                $catScopeQuery->where('reviews.rating', '<=', 3);
            } elseif (is_numeric($selectedRating)) {
                $catScopeQuery->where('reviews.rating', (int) $selectedRating);
            }
        }

        $catCounts = (clone $catScopeQuery)
            ->join('places', 'reviews.place_id', '=', 'places.id')
            ->selectRaw('places.category_id, COUNT(*) as count')
            ->groupBy('places.category_id')
            ->pluck('count', 'places.category_id');

        $catScopeTotal = $catCounts->sum();
        $categoryData = [];
        foreach ($categories as $i => $cat) {
            $catReviewCount = (int) ($catCounts->get($cat->id, 0));
            if ($catReviewCount > 0 || $catScopeTotal === 0) {
                $categoryData[] = [
                    'id' => $cat->id,
                    'name' => $cat->name,
                    'count' => $catReviewCount,
                    'percentage' => $catScopeTotal > 0 ? round(($catReviewCount / $catScopeTotal) * 100) : 0,
                    'color' => $categoryColors[$i % count($categoryColors)],
                    'fillColor' => $categoryFillColors[$i % count($categoryFillColors)],
                ];
            }
        }
        usort($categoryData, fn($a, $b) => $b['count'] <=> $a['count']);

        // Monthly trends (1 fast query with GROUP BY month instead of 36 queries)
        $months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        $monthlyData = [];
        $runningTotal = 0;
        $runningRatingSum = 0;
        $runningRatingCount = 0;

        $monthBaseQuery = Review::query();
        if ($selectedCategory !== 'ALL' && !empty($selectedCategory)) {
            $monthBaseQuery->whereHas('place.category', function ($q) use ($selectedCategory) {
                if (is_numeric($selectedCategory)) {
                    $q->where('id', $selectedCategory);
                } else {
                    $q->where('name', $selectedCategory);
                }
            });
        }
        if ($selectedRating !== 'ALL' && !empty($selectedRating)) {
            if ($selectedRating === 'positive') {
                $monthBaseQuery->where('rating', '>=', 4);
            } elseif ($selectedRating === 'critical') {
                $monthBaseQuery->where('rating', '<=', 3);
            } elseif (is_numeric($selectedRating)) {
                $monthBaseQuery->where('rating', (int) $selectedRating);
            }
        }
        if ($timeframe !== 'ALL' && is_numeric($timeframe)) {
            $monthBaseQuery->whereYear('created_at', $targetYear);
        }

        $isSqlite = DB::connection()->getDriverName() === 'sqlite';
        $monthExpr = $isSqlite ? "CAST(strftime('%m', created_at) AS INTEGER)" : 'MONTH(created_at)';

        $monthlyRows = (clone $monthBaseQuery)
            ->selectRaw("{$monthExpr} as m_num, COUNT(*) as count, COALESCE(SUM(rating), 0) as rating_sum, AVG(rating) as month_avg")
            ->groupBy(DB::raw($monthExpr))
            ->get()
            ->keyBy('m_num');

        foreach ($months as $idx => $mName) {
            $mNum = $idx + 1;
            $row = $monthlyRows->get($mNum);
            $realCount = $row ? (int) $row->count : 0;
            $monthSum = $row ? (float) $row->rating_sum : 0.0;
            $monthAvg = $row && $realCount > 0 ? round((float) $row->month_avg, 2) : null;

            if ($realCount > 0) {
                $runningRatingSum += $monthSum;
                $runningRatingCount += $realCount;
            }
            $runningTotal += $realCount;

            $trajectoryScore = $runningRatingCount > 0 
                ? round($runningRatingSum / $runningRatingCount, 2) 
                : ($totalReviews > 0 ? $avgRating : 5.0);

            $monthlyData[] = [
                'month' => $mName,
                'ratingsCount' => $realCount,
                'totalRatings' => $realCount,
                'count' => $realCount,
                'avgRating' => $trajectoryScore,
                'avg_rating' => $trajectoryScore,
                'monthAvg' => $monthAvg,
                'cumulative' => $runningTotal,
            ];
        }

        // Recent reviews matching active filters (only eager-load relationships for these 20 items!)
        $recentReviews = (clone $baseQuery)
            ->with(['user', 'place.category', 'images'])
            ->orderBy('id', 'desc')
            ->take(20)
            ->get();

        return $this->successResponse([
            'overview' => [
                'total_ratings' => $totalReviews,
                'total' => $totalReviews,
                'avg_rating' => $avgRating,
                'positive_count' => $posCount,
                'critical_count' => $criticalCount,
                'positive_sentiment_pct' => $positiveSentimentPct,
                'critical_sentiment_pct' => $criticalSentimentPct,
                'verification_count' => $verifiedCount,
                'verification_pct' => $verificationPct,
            ],
            'monthly_trends' => $monthlyData,
            'rating_distribution' => $ratingDistribution,
            'category_distribution' => $categoryData,
            'categories' => Category::pluck('name')->toArray(),
            'reviews' => ReviewResource::collection($recentReviews),
            'recent_reviews' => ReviewResource::collection($recentReviews),
        ], 'Ratings analytics retrieved successfully.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'place_id' => 'required|exists:places,id',
            'rating' => 'required|integer|min:1|max:5',
            'title' => 'nullable|string|max:150',
            'comment' => 'required|string',
            'images' => 'nullable|array',
            'images.*' => 'string|max:255',
        ]);

        $review = Review::create([
            'user_id' => $request->user()->id,
            'place_id' => $validated['place_id'],
            'rating' => $validated['rating'],
            'title' => $validated['title'] ?? null,
            'comment' => $validated['comment'],
            'status' => 'Pending',
        ]);

        if (!empty($validated['images'])) {
            foreach ($validated['images'] as $imgUrl) {
                ReviewImage::create([
                    'review_id' => $review->id,
                    'image_url' => $imgUrl,
                ]);
            }
        }

        // Recalculate place rating & reviews count
        $this->updatePlaceRating($validated['place_id']);

        $review->load(['user', 'place', 'images', 'replies.user']);

        AuditLogger::log(
            'review_created',
            'Review',
            $review->id,
            "Created a {$review->rating}-star review for '{$review->place?->name}'",
            null,
            ['place_id' => $review->place_id, 'rating' => $review->rating, 'title' => $review->title]
        );

        return $this->successResponse(new ReviewResource($review), 'Review submitted successfully.', 201);
    }

    public function show(string $id): JsonResponse
    {
        $review = Review::with(['user', 'place', 'images', 'replies.user'])->find($id);

        if (!$review) {
            return $this->errorResponse('Review not found.', 404);
        }

        return $this->successResponse(new ReviewResource($review), 'Review details retrieved successfully.');
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $review = Review::find($id);

        if (!$review) {
            return $this->errorResponse('Review not found.', 404);
        }

        $validated = $request->validate([
            'rating' => 'sometimes|integer|min:1|max:5',
            'title' => 'nullable|string|max:150',
            'comment' => 'sometimes|required|string',
            'status' => ['sometimes', Rule::in(['Approved', 'Pending', 'Rejected', 'Flagged'])],
            'is_verified' => 'sometimes|boolean',
        ]);

        $oldValues = $review->only(array_keys($validated));
        $review->update($validated);
        $this->updatePlaceRating($review->place_id);

        $review->load(['user', 'place', 'images', 'replies.user']);

        AuditLogger::log(
            'review_updated',
            'Review',
            $review->id,
            "Edited review #{$review->id} by {$review->user?->name} on '{$review->place?->name}'",
            $oldValues,
            $validated
        );

        return $this->successResponse(new ReviewResource($review), 'Review updated successfully.');
    }

    public function updateStatus(Request $request, string $id): JsonResponse
    {
        $review = Review::find($id);

        if (!$review) {
            return $this->errorResponse('Review not found.', 404);
        }

        $validated = $request->validate([
            'status' => ['required', Rule::in(['Approved', 'Pending', 'Rejected', 'Flagged'])],
        ]);

        $oldStatus = $review->status;
        $review->update(['status' => $validated['status']]);
        $this->updatePlaceRating($review->place_id);

        $review->load(['user', 'place', 'images', 'replies.user']);

        $action = match ($validated['status']) {
            'Approved' => 'review_approved',
            'Rejected' => 'review_rejected',
            default => 'review_status_updated',
        };
        AuditLogger::log(
            $action,
            'Review',
            $review->id,
            "Changed review #{$review->id} by {$review->user?->name} from {$oldStatus} to {$validated['status']}",
            ['status' => $oldStatus],
            ['status' => $validated['status']]
        );

        return $this->successResponse(new ReviewResource($review), 'Review status updated successfully.');
    }

    public function addReply(Request $request, string $id): JsonResponse
    {
        return $this->reply($request, $id);
    }

    public function reply(Request $request, string $id): JsonResponse
    {
        $review = Review::find($id);

        if (!$review) {
            return $this->errorResponse('Review not found.', 404);
        }

        $validated = $request->validate([
            'comment' => 'required|string',
        ]);

        $reply = ReviewReply::create([
            'review_id' => $review->id,
            'user_id' => $request->user()->id,
            'comment' => $validated['comment'],
        ]);

        $reply->load('user');

        AuditLogger::log(
            'review_reply_created',
            'ReviewReply',
            $reply->id,
            "Replied to review #{$review->id}",
            null,
            ['review_id' => $review->id, 'comment' => mb_substr($validated['comment'], 0, 500)]
        );

        return $this->successResponse(new ReviewReplyResource($reply), 'Reply added successfully.', 201);
    }

    public function destroy(string $id): JsonResponse
    {
        $review = Review::find($id);

        if (!$review) {
            return $this->errorResponse('Review not found.', 404);
        }

        $placeId = $review->place_id;
        $snapshot = [
            'user' => $review->user ? "User#{$review->user->id} {$review->user->name}" : null,
            'place_id' => $placeId,
            'rating' => $review->rating,
            'title' => $review->title,
            'comment' => mb_substr((string) $review->comment, 0, 500),
            'status' => $review->status,
        ];
        $review->delete();

        AuditLogger::log(
            'review_deleted',
            'Review',
            (int) $id,
            "Deleted review #{$id} by " . ($snapshot['user'] ?? 'unknown user'),
            $snapshot,
            null
        );

        $this->updatePlaceRating($placeId);

        return $this->successResponse(null, 'Review deleted successfully.');
    }

    private function updatePlaceRating(int $placeId): void
    {
        $place = Place::find($placeId);
        if ($place) {
            $avgRating = Review::where('place_id', $placeId)->where('status', 'Approved')->avg('rating') ?? 0;
            $count = Review::where('place_id', $placeId)->where('status', 'Approved')->count();
            $place->update([
                'rating' => round($avgRating, 2),
                'reviews_count' => $count,
            ]);
        }
    }
}

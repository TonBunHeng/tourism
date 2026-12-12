<?php

use App\Http\Controllers\Api\Admin\AdminBookingController;
use App\Http\Controllers\Api\Admin\AdminBusinessController;
use App\Http\Controllers\Api\Admin\AdminCommissionController;
use App\Http\Controllers\Api\Admin\AdminPaymentController;
use App\Http\Controllers\Api\Admin\AdminPayoutController;
use App\Http\Controllers\Api\Admin\AdminRefundController;
use App\Http\Controllers\Api\Admin\AdminSupportController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\Business\BusinessBookingController;
use App\Http\Controllers\Api\Business\BusinessFinanceController;
use App\Http\Controllers\Api\Business\BusinessOwnerController;
use App\Http\Controllers\Api\Business\BusinessReportController;
use App\Http\Controllers\Api\Business\BusinessStaffController;
use App\Http\Controllers\Api\CategoryController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\DeletionRequestController;
use App\Http\Controllers\Api\EventController;
use App\Http\Controllers\Api\FavoriteController;
use App\Http\Controllers\Api\GalleryController;
use App\Http\Controllers\Api\Guide\GuideController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\AdminAnnouncementController;
use App\Http\Controllers\Api\PlaceController;
use App\Http\Controllers\Api\ProvinceController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\ReportExportController;
use App\Http\Controllers\Api\ReviewController;
use App\Http\Controllers\Api\SecurityAlertController;
use App\Http\Controllers\Api\SyncController;
use App\Http\Controllers\Api\SystemMaintenanceController;
use App\Http\Controllers\Api\SystemSettingController;
use App\Http\Controllers\Api\AdminGuideController;
use App\Http\Controllers\Api\AdminTourController;
use App\Http\Controllers\Api\Travel\TravelAchievementController;
use App\Http\Controllers\Api\Travel\TravelAiChatController;
use App\Http\Controllers\Api\Travel\TravelAuthController;
use App\Http\Controllers\Api\Travel\TravelBookingController;
use App\Http\Controllers\Api\Travel\TravelBusinessController;
use App\Http\Controllers\Api\Travel\TravelPaymentController;
use App\Http\Controllers\Api\Travel\TravelCategoryController;
use App\Http\Controllers\Api\Travel\TravelContactController;
use App\Http\Controllers\Api\Travel\TravelDeletionRequestController;
use App\Http\Controllers\Api\Travel\TravelEventController;
use App\Http\Controllers\Api\Travel\TravelFavoriteController;
use App\Http\Controllers\Api\Travel\TravelGalleryController;
use App\Http\Controllers\Api\Travel\TravelGuideController;
use App\Http\Controllers\Api\Travel\TravelPlaceController;
use App\Http\Controllers\Api\Travel\TravelProvinceController;
use App\Http\Controllers\Api\Travel\TravelReviewController;
use App\Http\Controllers\Api\Travel\TravelSettingController;
use App\Http\Controllers\Api\Travel\TravelSupportController;
use App\Http\Controllers\Api\Travel\TravelTourController;
use App\Http\Controllers\Api\Travel\TravelTripController;
use App\Http\Controllers\Api\UploadController;
use App\Http\Controllers\Api\UserAchievementController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\UserTrackingController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Global Route Parameter Constraints (Prevents SQL cast errors & injection)
|--------------------------------------------------------------------------
*/
Route::pattern('id', '[0-9]+');
Route::pattern('placeId', '[0-9]+');
Route::pattern('commentId', '[0-9]+');
Route::pattern('itineraryId', '[0-9]+');
Route::pattern('imageId', '[0-9]+');
Route::pattern('serviceId', '[0-9]+');
Route::pattern('promoId', '[0-9]+');
Route::pattern('reviewId', '[0-9]+');
Route::pattern('userId', '[0-9]+');

/*
|--------------------------------------------------------------------------
| Root & Health Check (Minimal metadata to prevent reconnaissance)
|--------------------------------------------------------------------------
*/
Route::get('/', function () {
    return response()->json([
        'success' => true,
        'service' => 'AngkorVerses API Backend',
        'status'  => 'active',
    ]);
});

Route::get('/health', function () {
    return response()->json([
        'success'   => true,
        'message'   => 'AngkorVerses API is operational.',
        'timestamp' => now()->toIso8601String(),
    ]);
});

// Real-Time Sync Pulse (Low-overhead status check for live multi-device synchronization)
Route::get('/sync/pulse', [SyncController::class, 'pulse']);

/*
|--------------------------------------------------------------------------
| Official ABA PayWay Payment System Endpoints (/api/payments/*)
|--------------------------------------------------------------------------
*/
Route::prefix('payments')->group(function () {
    Route::get('/config', function () {
        require_once base_path('payment/PaymentController.php');
        $controller = new \Payment\PaymentController();
        $response = $controller->configInfo();
        return response()->json($response, 200);
    });

    // Payment actions require an authenticated owner (ownership is enforced in the controller).
    Route::middleware('auth:sanctum')->group(function () {
        Route::post('/create', function (\Illuminate\Http\Request $request) {
            require_once base_path('payment/PaymentController.php');
            $controller = new \Payment\PaymentController();
            $userId = $request->user()?->id;
            $response = $controller->create($request->all(), $userId);
            return response()->json($response, ($response['success'] ?? false) ? 201 : 422);
        });

        Route::get('/{id}', function (\Illuminate\Http\Request $request, $id) {
            require_once base_path('payment/PaymentController.php');
            $controller = new \Payment\PaymentController();
            $userId = $request->user()?->id;
            $response = $controller->show($id, $userId);
            return response()->json($response, ($response['success'] ?? false) ? 200 : 404);
        })->where('id', '[0-9]+');

        Route::get('/{id}/status', function (\Illuminate\Http\Request $request, $id) {
            require_once base_path('payment/PaymentController.php');
            $controller = new \Payment\PaymentController();
            $userId = $request->user()?->id;
            $response = $controller->status($id, $userId);
            return response()->json($response, ($response['success'] ?? false) ? 200 : 400);
        })->where('id', '[0-9]+');

        Route::post('/{id}/retry', function (\Illuminate\Http\Request $request, $id) {
            require_once base_path('payment/PaymentController.php');
            $controller = new \Payment\PaymentController();
            $userId = $request->user()?->id;
            $response = $controller->retry($id, $request->all(), $userId);
            return response()->json($response, ($response['success'] ?? false) ? 201 : 422);
        })->where('id', '[0-9]+');
    });

    // Public: ABA PayWay server-to-server callback. Never simulated; settlement requires
    // ABA's check-transaction confirmation.
    Route::post('/webhook', function (\Illuminate\Http\Request $request) {
        require_once base_path('payment/PaymentService.php');
        $service = new \Payment\PaymentService();
        $payload = $request->all();
        $ref = $payload['tran_id'] ?? $payload['payment_reference'] ?? $payload['reference'] ?? null;
        if (!$ref) {
            return response()->json(['status' => 1, 'message' => 'Missing transaction reference.'], 400);
        }
        try {
            $result = $service->verifyAndSettlePayment($ref, $payload);
            return response()->json([
                'status' => 0,
                'message' => 'Webhook processed successfully.',
                'data' => ['payment_status' => $result['payment']['status'] ?? null],
            ], 200);
        } catch (\Exception $e) {
            report($e);
            return response()->json(['status' => 1, 'message' => 'Webhook processing failed.'], 500);
        }
    });
});

$aiThrottle = app()->environment('local') ? 'throttle:120,1' : 'throttle:30,1';

// Root AI aliases
Route::middleware($aiThrottle)->group(function () {
    Route::post('/chat', [TravelAiChatController::class, 'chat']);
    Route::post('/ai/chat', [TravelAiChatController::class, 'chat']);
    Route::get('/ai/status', [TravelAiChatController::class, 'status']);
    Route::match(['get', 'post'], '/ai/suggestions', [TravelAiChatController::class, 'suggestions']);
    Route::match(['get', 'post'], '/ai/chat/suggestions', [TravelAiChatController::class, 'suggestions']);
});

/*
|--------------------------------------------------------------------------
| 1. TRAVEL / USER REST API (/api/travel/*)
| Consumed by Tourist Web (tourism-travel) & Android Mobile App
|--------------------------------------------------------------------------
*/
$travelReadThrottle = app()->environment('local') ? 'throttle:1000,1' : 'throttle:300,1';
$travelAuthThrottle = app()->environment('local') ? 'throttle:1000,1' : 'throttle:60,1';
$travelOAuthThrottle = app()->environment('local') ? 'throttle:1000,1' : 'throttle:120,1';
$travelWriteThrottle = app()->environment('local') ? 'throttle:1000,1' : 'throttle:60,1';

Route::prefix('travel')->group(function () use ($travelReadThrottle, $travelAuthThrottle, $travelOAuthThrottle, $travelWriteThrottle, $aiThrottle) {

    // 1.1 Public Authentication (Rate-Limited against Brute Force)
    Route::middleware($travelAuthThrottle)->group(function () {
        Route::post('/auth/register', [TravelAuthController::class, 'register']);
        Route::post('/auth/login', [TravelAuthController::class, 'login']);
        Route::post('/auth/google', [TravelAuthController::class, 'googleLogin']);
    });

    // OAuth Redirect/Callbacks (Protected by OAuth Throttle, generous for OAuth handshakes)
    Route::middleware($travelOAuthThrottle)->group(function () {
        Route::get('/auth/google/redirect', [TravelAuthController::class, 'redirectToGoogle']);
        Route::get('/auth/google/callback', [TravelAuthController::class, 'handleGoogleCallback']);
    });

    // 1.2 Public Read-Only Directory & Content (Standard API Throttling)
    Route::middleware($travelReadThrottle)->group(function () {
        Route::get('/sync/pulse', [SyncController::class, 'pulse']);

        // Destinations / Places
        Route::get('/places', [TravelPlaceController::class, 'index']);
        Route::get('/places/{id}', [TravelPlaceController::class, 'show']);

        // Businesses & Directory
        Route::get('/businesses', [TravelBusinessController::class, 'index']);
        Route::get('/businesses/{id}', [TravelBusinessController::class, 'show']);
        Route::get('/businesses/{id}/inventory', [TravelBookingController::class, 'inventory']);
        Route::get('/businesses/{id}/services', [TravelBusinessController::class, 'services']);
        Route::get('/businesses/{id}/hours', [TravelBusinessController::class, 'hours']);
        Route::get('/businesses/{id}/gallery', [TravelBusinessController::class, 'gallery']);
        Route::get('/businesses/{id}/promotions', [TravelBusinessController::class, 'promotions']);
        Route::get('/businesses/{id}/events', [TravelBusinessController::class, 'events']);
        Route::get('/businesses/{id}/reviews', [TravelBusinessController::class, 'reviews']);

        // Provinces
        Route::get('/provinces', [TravelProvinceController::class, 'index']);
        Route::get('/provinces/{id}', [TravelProvinceController::class, 'show']);

        // Categories
        Route::get('/categories', [TravelCategoryController::class, 'index']);
        Route::get('/categories/{id}', [TravelCategoryController::class, 'show']);

        // Events & Festivals
        Route::get('/events', [TravelEventController::class, 'index']);
        Route::get('/events/{id}', [TravelEventController::class, 'show']);

        // Gallery / Media (Read)
        Route::get('/galleries', [TravelGalleryController::class, 'index']);
        Route::get('/galleries/{id}', [TravelGalleryController::class, 'show']);
        Route::get('/galleries/{id}/comments', [TravelGalleryController::class, 'comments']);
        Route::get('/galleries/{id}/stream', [TravelGalleryController::class, 'stream']);
        Route::get('/galleries/{id}/media', [TravelGalleryController::class, 'media']);

        // Reviews
        Route::get('/reviews', [TravelReviewController::class, 'index']);
        Route::get('/reviews/{id}', [TravelReviewController::class, 'show']);

        // Achievements / Badges List
        Route::get('/achievements', [TravelAchievementController::class, 'index']);

        // Accredited Tour Guides Directory
        Route::get('/guides', [TravelGuideController::class, 'index']);
        Route::get('/guides/{id}', [TravelGuideController::class, 'show']);

        // Curated Tour Packages Directory
        Route::get('/tours', [TravelTourController::class, 'index']);
        Route::get('/tours/{id}', [TravelTourController::class, 'show']);

        // Safe System Settings & Help Center Content
        Route::get('/settings', [TravelSettingController::class, 'index']);
        Route::get('/support', [TravelSupportController::class, 'index']);

        // Low-cost AI / Utility Read Endpoints
        Route::get('/ai/weather', [TravelAiChatController::class, 'weather']);
        Route::get('/weather', [TravelAiChatController::class, 'weather']);
        Route::get('/ai/events', [TravelAiChatController::class, 'events']);
        Route::get('/ai/currency', [TravelAiChatController::class, 'currency']);
        Route::get('/currency', [TravelAiChatController::class, 'currency']);
        Route::get('/ai/transport', [TravelAiChatController::class, 'transport']);
        Route::get('/transport', [TravelAiChatController::class, 'transport']);
        Route::get('/ai/status', [TravelAiChatController::class, 'status']);
    });

    // Public Inquiries & Visitor Contact
    Route::middleware('throttle:10,1')->group(function () {
        Route::post('/contact', [TravelContactController::class, 'store']);
    });

    // Public Booking Submissions (For both authenticated tourists and guest travelers)
    Route::middleware($travelWriteThrottle)->group(function () {
        Route::post('/bookings', [TravelBookingController::class, 'store']);
        Route::post('/businesses/{id}/bookings', [TravelBookingController::class, 'store']);
        Route::post('/payments/webhook', [TravelPaymentController::class, 'webhook']);
    });

    // Public Gallery View Recording (Strictly throttled to prevent view spoofing)
    Route::middleware('throttle:15,1')->group(function () {
        Route::post('/galleries/{id}/view', [TravelGalleryController::class, 'recordView']);
        Route::post('/galleries/{id}/views', [TravelGalleryController::class, 'recordView']);
    });

    // 1.11 AI Assistant & Compute-Heavy Endpoints
    Route::middleware($aiThrottle)->group(function () {
        Route::post('/ai/chat', [TravelAiChatController::class, 'chat']);
        Route::post('/ai-chat', [TravelAiChatController::class, 'chat']);
        Route::post('/ai/recommendations', [TravelAiChatController::class, 'recommendations']);
        Route::post('/recommendations', [TravelAiChatController::class, 'recommendations']);
        Route::post('/ai/itineraries', [TravelAiChatController::class, 'itineraries']);
        Route::post('/itineraries', [TravelAiChatController::class, 'itineraries']);
        Route::post('/ai/currency/convert', [TravelAiChatController::class, 'convertCurrency']);
        Route::post('/currency/convert', [TravelAiChatController::class, 'convertCurrency']);
        Route::post('/ai/search', [TravelAiChatController::class, 'search']);
        Route::post('/ai/summary', [TravelAiChatController::class, 'summary']);
        Route::match(['get', 'post'], '/ai/suggestions', [TravelAiChatController::class, 'suggestions']);
        Route::match(['get', 'post'], '/ai/chat/suggestions', [TravelAiChatController::class, 'suggestions']);
        Route::match(['get', 'post'], '/suggestions', [TravelAiChatController::class, 'suggestions']);
    });

    // 1.12 Authenticated Tourist Endpoints (Sanctum Auth)
    Route::middleware(['auth:sanctum', $travelAuthThrottle])->group(function () use ($travelWriteThrottle) {

        // Tourist Profile & Password Management
        Route::get('/auth/me', [TravelAuthController::class, 'me']);
        Route::post('/auth/logout', [TravelAuthController::class, 'logout']);
        Route::put('/auth/profile', [TravelAuthController::class, 'updateProfile']);
        Route::put('/auth/password', [TravelAuthController::class, 'updatePassword'])->middleware('throttle:5,1');
        Route::post('/auth/avatar', [TravelAuthController::class, 'uploadAvatar'])->middleware('throttle:10,1');
        Route::delete('/auth/avatar', [TravelAuthController::class, 'deleteAvatar']);

        // Tourist Business Review
        Route::post('/businesses/{id}/reviews', [TravelBusinessController::class, 'storeReview'])->middleware($travelWriteThrottle);

        // Tourist Gallery Interactions
        Route::post('/galleries/{id}/comments', [TravelGalleryController::class, 'storeComment'])->middleware('throttle:15,1');
        Route::post('/galleries/{id}/replies', [TravelGalleryController::class, 'storeComment'])->middleware('throttle:15,1');
        Route::post('/galleries/comments/{commentId}/react', [TravelGalleryController::class, 'reactComment'])->middleware('throttle:30,1');
        Route::post('/galleries/{id}/comments/{commentId}/react', [TravelGalleryController::class, 'reactComment'])->middleware('throttle:30,1');
        Route::delete('/galleries/comments/{commentId}', [TravelGalleryController::class, 'deleteComment']);
        Route::delete('/galleries/{id}/comments/{commentId}', [TravelGalleryController::class, 'deleteComment']);
        Route::post('/galleries/{id}/like', [TravelGalleryController::class, 'toggleLike']);
        Route::post('/galleries/{id}/likes', [TravelGalleryController::class, 'toggleLike']);

        // Tourist Reviews
        Route::post('/reviews', [TravelReviewController::class, 'store'])->middleware($travelWriteThrottle);
        Route::put('/reviews/{id}', [TravelReviewController::class, 'update']);
        Route::delete('/reviews/{id}', [TravelReviewController::class, 'destroy']);

        // Tourist Favorites / Wishlist
        Route::get('/favorites', [TravelFavoriteController::class, 'index']);
        Route::post('/favorites', [TravelFavoriteController::class, 'store']);
        Route::post('/favorites/toggle', [TravelFavoriteController::class, 'toggle']);
        Route::post('/favorites/toggle/{placeId}', [TravelFavoriteController::class, 'toggle']);
        Route::delete('/favorites/{placeId}', [TravelFavoriteController::class, 'destroy']);
        Route::patch('/favorites/{id}/toggle-visited', [TravelFavoriteController::class, 'toggleVisited']);

        // Tourist My Achievements
        Route::get('/achievements/my', [TravelAchievementController::class, 'myAchievements']);

        // Tourist Trip Planner / Itineraries
        Route::get('/trips', [TravelTripController::class, 'index']);
        Route::post('/trips', [TravelTripController::class, 'store']);
        Route::get('/trips/{id}', [TravelTripController::class, 'show']);
        Route::put('/trips/{id}', [TravelTripController::class, 'update']);
        Route::delete('/trips/{id}', [TravelTripController::class, 'destroy']);
        Route::post('/trips/{id}/duplicate', [TravelTripController::class, 'duplicate']);
        Route::post('/trips/{id}/itineraries', [TravelTripController::class, 'addItinerary']);
        Route::delete('/trips/{id}/itineraries/{itineraryId}', [TravelTripController::class, 'deleteItinerary']);
        Route::post('/trips/{id}/reorder', [TravelTripController::class, 'reorderItineraries']);

        // Tourist Bookings with Businesses
        Route::get('/bookings', [TravelBookingController::class, 'index']);
        Route::post('/bookings', [TravelBookingController::class, 'store'])->middleware($travelWriteThrottle);
        Route::post('/businesses/{id}/bookings', [TravelBookingController::class, 'store'])->middleware($travelWriteThrottle);
        Route::get('/bookings/{id}', [TravelBookingController::class, 'show']);
        Route::get('/bookings/{id}/voucher', [TravelBookingController::class, 'voucher']);
        Route::post('/bookings/{id}/cancel', [TravelBookingController::class, 'cancel']);
        Route::put('/bookings/{id}/cancel', [TravelBookingController::class, 'cancel']);
        Route::post('/bookings/{id}/refund-request', [TravelBookingController::class, 'refundRequest']);

        // Tourist Payments & Checkouts (ABA PayWay official module integration)
        Route::get('/payments/config', function () {
            require_once base_path('payment/PaymentController.php');
            $controller = new \Payment\PaymentController();
            return response()->json($controller->configInfo(), 200);
        });
        Route::post('/payments/create', function (\Illuminate\Http\Request $request) {
            require_once base_path('payment/PaymentController.php');
            $controller = new \Payment\PaymentController();
            $userId = $request->user()?->id;
            $response = $controller->create($request->all(), $userId);
            return response()->json($response, ($response['success'] ?? false) ? 201 : 422);
        });
        Route::get('/payments', [TravelPaymentController::class, 'index']);
        Route::post('/bookings/{id}/payments', [TravelPaymentController::class, 'initiate']);
        Route::get('/payments/{id}', [TravelPaymentController::class, 'show']);
        Route::get('/payments/{id}/status', [TravelPaymentController::class, 'verify']);
        Route::post('/payments/{id}/verify', [TravelPaymentController::class, 'verify']);
        Route::post('/payments/{id}/retry', function (\Illuminate\Http\Request $request, $id) {
            require_once base_path('payment/PaymentController.php');
            $controller = new \Payment\PaymentController();
            $userId = $request->user()?->id;
            $response = $controller->retry($id, $request->all(), $userId);
            return response()->json($response, ($response['success'] ?? false) ? 201 : 422);
        });

        // Tourist AI Chat History (Constrained sessionId to alphanumeric/UUID/dash)
        Route::get('/ai/conversations', [TravelAiChatController::class, 'conversations']);
        Route::patch('/ai/conversations/{sessionId}', [TravelAiChatController::class, 'renameConversation'])
            ->where('sessionId', '[a-zA-Z0-9\-_]+');
        Route::get('/ai/conversations/{sessionId}/messages', [TravelAiChatController::class, 'getMessages'])
            ->where('sessionId', '[a-zA-Z0-9\-_]+');
        Route::delete('/ai/conversations/{sessionId}', [TravelAiChatController::class, 'clearConversation'])
            ->where('sessionId', '[a-zA-Z0-9\-_]+');

        // Tourist Deletion & Privacy Requests
        Route::get('/deletion-requests', [TravelDeletionRequestController::class, 'index']);
        Route::post('/deletion-requests', [TravelDeletionRequestController::class, 'store'])->middleware('throttle:5,1');

        // Tourist Notifications & Web Push
        Route::get('/notifications', [NotificationController::class, 'index']);
        Route::get('/notifications/unread-count', [NotificationController::class, 'unreadCount']);
        Route::put('/notifications/{id}/read', [NotificationController::class, 'markAsRead']);
        Route::patch('/notifications/{id}/read', [NotificationController::class, 'markAsRead']);
        Route::post('/notifications/mark-all-read', [NotificationController::class, 'markAllRead']);
        Route::patch('/notifications/read-all', [NotificationController::class, 'markAllRead']);
        Route::post('/notifications/subscribe', [NotificationController::class, 'subscribePush']);
        Route::delete('/notifications/subscribe', [NotificationController::class, 'unsubscribePush']);
        Route::get('/notifications/settings', [NotificationController::class, 'getSettings']);
        Route::put('/notifications/settings', [NotificationController::class, 'updateSettings']);
        Route::get('/notifications/vapid-key', [NotificationController::class, 'vapidPublicKey']);
        Route::delete('/notifications/{id}', [NotificationController::class, 'destroy']);
        Route::delete('/notifications', [NotificationController::class, 'clearAll']);
    });
});

/*
|--------------------------------------------------------------------------
| 2. BUSINESS OWNER REST API (/api/business/*)
| Strictly protected with Sanctum Auth & Business Owner / Admin roles
|--------------------------------------------------------------------------
*/
Route::prefix('business')
    ->middleware(['auth:sanctum', 'role:business_owner,admin,super_admin', $travelAuthThrottle])
    ->group(function () {
        Route::get('/sync/pulse', [SyncController::class, 'pulse']);
        Route::get('/profile', [BusinessOwnerController::class, 'profile']);
        Route::get('/businesses', [BusinessOwnerController::class, 'index']);
        Route::post('/businesses', [BusinessOwnerController::class, 'store']);
        Route::get('/businesses/{id}', [BusinessOwnerController::class, 'show']);
        Route::put('/businesses/{id}', [BusinessOwnerController::class, 'update']);
        Route::delete('/businesses/{id}', [BusinessOwnerController::class, 'destroy']);

        // Images
        Route::get('/businesses/{id}/images', [BusinessOwnerController::class, 'images']);
        Route::post('/businesses/{id}/images', [BusinessOwnerController::class, 'storeImage'])->middleware('throttle:20,1');
        Route::delete('/businesses/{id}/images/{imageId}', [BusinessOwnerController::class, 'destroyImage']);

        // Services
        Route::get('/businesses/{id}/services', [BusinessOwnerController::class, 'services']);
        Route::post('/businesses/{id}/services', [BusinessOwnerController::class, 'storeService']);
        Route::put('/businesses/{id}/services/{serviceId}', [BusinessOwnerController::class, 'updateService']);
        Route::delete('/businesses/{id}/services/{serviceId}', [BusinessOwnerController::class, 'destroyService']);

        // Opening Hours
        Route::get('/businesses/{id}/hours', [BusinessOwnerController::class, 'hours']);
        Route::put('/businesses/{id}/hours', [BusinessOwnerController::class, 'updateHours']);

        // Promotions
        Route::get('/businesses/{id}/promotions', [BusinessOwnerController::class, 'promotions']);
        Route::post('/businesses/{id}/promotions', [BusinessOwnerController::class, 'storePromotion']);
        Route::put('/businesses/{id}/promotions/{promoId}', [BusinessOwnerController::class, 'updatePromotion']);
        Route::delete('/businesses/{id}/promotions/{promoId}', [BusinessOwnerController::class, 'destroyPromotion']);

        // Reviews & Replies
        Route::get('/businesses/{id}/reviews', [BusinessOwnerController::class, 'reviews']);
        Route::post('/businesses/{id}/reviews/{reviewId}/reply', [BusinessOwnerController::class, 'replyReview']);

        // Statistics & Events
        Route::get('/businesses/{id}/statistics', [BusinessOwnerController::class, 'statistics']);
        Route::get('/businesses/{id}/events', [BusinessOwnerController::class, 'events']);
        Route::post('/businesses/{id}/events', [BusinessOwnerController::class, 'storeEvent']);

        // Bookings Management
        Route::get('/bookings', [BusinessBookingController::class, 'index']);
        Route::get('/bookings/statistics', [BusinessBookingController::class, 'statistics']);
        Route::get('/businesses/{id}/bookings', [BusinessBookingController::class, 'businessBookings']);
        Route::get('/bookings/{id}', [BusinessBookingController::class, 'show']);
        Route::post('/bookings/{id}/confirm', [BusinessBookingController::class, 'confirm']);
        Route::put('/bookings/{id}/confirm', [BusinessBookingController::class, 'confirm']);
        Route::post('/bookings/{id}/reject', [BusinessBookingController::class, 'reject']);
        Route::put('/bookings/{id}/reject', [BusinessBookingController::class, 'reject']);
        Route::post('/bookings/{id}/complete', [BusinessBookingController::class, 'complete']);
        Route::put('/bookings/{id}/complete', [BusinessBookingController::class, 'complete']);
        Route::patch('/bookings/{id}/status', [BusinessBookingController::class, 'updateStatus']);
        Route::put('/bookings/{id}/status', [BusinessBookingController::class, 'updateStatus']);
        Route::post('/bookings/{id}/assign', [BusinessBookingController::class, 'assign']);
        Route::put('/bookings/{id}/operational-status', [BusinessBookingController::class, 'updateOperationalStatus']);
        Route::post('/bookings/verify-qr', [BusinessBookingController::class, 'verifyQr']);
        Route::post('/bookings/{id}/refund-review', [BusinessBookingController::class, 'reviewRefund']);

        // Staff Management
        Route::get('/staff', [BusinessStaffController::class, 'index']);
        Route::post('/staff', [BusinessStaffController::class, 'store']);
        Route::put('/staff/{id}', [BusinessStaffController::class, 'update']);
        Route::delete('/staff/{id}', [BusinessStaffController::class, 'destroy']);

        // Financials & Payouts
        Route::get('/finances', [BusinessFinanceController::class, 'overview']);
        Route::get('/payouts', [BusinessFinanceController::class, 'payouts']);
        Route::post('/payouts', [BusinessFinanceController::class, 'requestPayout']);

        // Reports & Export Analytics
        Route::get('/reports', [BusinessReportController::class, 'index']);
        Route::get('/reports/export', [BusinessReportController::class, 'export'])->middleware('throttle:60,1');
        Route::get('/businesses/{id}/reports', [BusinessReportController::class, 'businessReport']);
        Route::get('/businesses/{id}/reports/export', [BusinessReportController::class, 'exportBusiness'])->middleware('throttle:60,1');
    });

/*
|--------------------------------------------------------------------------
| 2.5 GUIDE / EDITOR REST API (/api/guide/*)
| Protected with Sanctum Auth & guide_editor / Admin roles
|--------------------------------------------------------------------------
*/
Route::prefix('guide')
    ->middleware(['auth:sanctum', 'role:guide_editor,admin,super_admin', $travelAuthThrottle])
    ->group(function () {
        Route::get('/dashboard', [GuideController::class, 'dashboard']);

        // Places
        Route::get('/places', [GuideController::class, 'places']);
        Route::post('/places', [GuideController::class, 'storePlace']);
        Route::get('/places/{id}', [GuideController::class, 'showPlace']);
        Route::put('/places/{id}', [GuideController::class, 'updatePlace']);
        Route::delete('/places/{id}', [GuideController::class, 'destroyPlace']);

        // Events
        Route::get('/events', [GuideController::class, 'events']);
        Route::post('/events', [GuideController::class, 'storeEvent']);
        Route::get('/events/{id}', [GuideController::class, 'showEvent']);
        Route::put('/events/{id}', [GuideController::class, 'updateEvent']);
        Route::delete('/events/{id}', [GuideController::class, 'destroyEvent']);

        // Galleries / Media
        Route::get('/galleries', [GuideController::class, 'galleries']);
        Route::post('/galleries', [GuideController::class, 'storeGallery']);
        Route::delete('/galleries/{id}', [GuideController::class, 'destroyGallery']);

        // Reviews & Assistance
        Route::get('/reviews', [GuideController::class, 'reviews']);
        Route::post('/reviews/{id}/reply', [GuideController::class, 'replyReview']);
    });

/*
|--------------------------------------------------------------------------
| 3. ADMIN & MANAGEMENT REST API
| Consumed by tourism-admin (Admin Web Panel)
|--------------------------------------------------------------------------
*/

// Public Auth & Login (Rate-Limited)
$adminAuthThrottle = app()->environment('local') ? 'throttle:1000,1' : 'throttle:60,1';
Route::middleware($adminAuthThrottle)->group(function () {
    Route::get('/auth/login-status', [AuthController::class, 'loginStatus']);
    Route::post('/auth/login', [AuthController::class, 'login'])->name('login');
    Route::post('/auth/register', [AuthController::class, 'register']);
});

// Protected Admin & Management APIs
Route::middleware(['auth:sanctum', 'admin.role'])->group(function () {

    // Authenticated Admin/Staff Profile (Fixed controller consistency & protected by admin.role)
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::put('/auth/profile', [AuthController::class, 'updateProfile']);
    Route::put('/auth/change-password', [AuthController::class, 'changePassword'])->middleware('throttle:5,1');
    Route::put('/auth/password', [AuthController::class, 'changePassword'])->middleware('throttle:5,1');
    Route::post('/auth/avatar', [AuthController::class, 'updateAvatar'])->middleware('throttle:10,1');
    Route::get('/auth/sessions', [AuthController::class, 'sessions']);
    Route::delete('/auth/sessions/{id}', [AuthController::class, 'revokeSession']);

    // Analytics & Dashboard
    Route::middleware('permission:dashboard')->group(function () {
        Route::get('/dashboard', [DashboardController::class, 'index']);
        Route::get('/dashboard/stats', [DashboardController::class, 'index']);
    });
    Route::get('/reports/analytics', [ReportController::class, 'analytics'])->middleware('permission:reports');
    Route::get('/reports/filter-options', [ReportController::class, 'filterOptions'])->middleware('permission:reports');
    Route::get('/reports/insights', [ReportController::class, 'insights'])->middleware('permission:reports');

    // Server-side report exports, report history and saved export templates.
    // Each kind is checked again in the controller (datasets / insights: reports, audit: tracking).
    Route::middleware('permission:reports,tracking')->prefix('reports')->group(function () {
        Route::get('/exports', [ReportExportController::class, 'index']);
        Route::post('/exports', [ReportExportController::class, 'store'])->middleware('throttle:20,1');
        Route::get('/exports/{id}', [ReportExportController::class, 'show'])->whereNumber('id');
        Route::post('/exports/{id}/rerun', [ReportExportController::class, 'rerun'])->whereNumber('id')->middleware('throttle:20,1');
        Route::get('/exports/{id}/download', [ReportExportController::class, 'download'])->whereNumber('id')->middleware('throttle:60,1');
        Route::delete('/exports/{id}', [ReportExportController::class, 'destroy'])->whereNumber('id');
        Route::get('/templates', [ReportExportController::class, 'templates']);
        Route::post('/templates', [ReportExportController::class, 'storeTemplate']);
        Route::put('/templates/{id}', [ReportExportController::class, 'updateTemplate'])->whereNumber('id');
        Route::delete('/templates/{id}', [ReportExportController::class, 'destroyTemplate'])->whereNumber('id');
    });
    Route::get('/reviews/analytics', [ReviewController::class, 'analytics'])->middleware('permission:ratings');
    Route::get('/favorites/analytics', [FavoriteController::class, 'analytics'])->middleware('permission:favorites');

    // File Upload (Throttled to prevent storage exhaustion)
    Route::post('/upload', [UploadController::class, 'upload'])->middleware('throttle:20,1');

    // Places Management (Create/Update; Approve/Reject restricted to Admin+ below)
    Route::middleware('permission:places')->group(function () {
        Route::get('/places', [PlaceController::class, 'index']);
        Route::get('/places/{id}', [PlaceController::class, 'show']);
        Route::post('/places', [PlaceController::class, 'store']);
        Route::put('/places/{id}', [PlaceController::class, 'update']);
    });

    // Categories Management
    Route::middleware('permission:categories')->group(function () {
        Route::get('/categories', [CategoryController::class, 'index']);
        Route::get('/categories/{id}', [CategoryController::class, 'show']);
        Route::post('/categories', [CategoryController::class, 'store']);
        Route::put('/categories/{id}', [CategoryController::class, 'update']);
    });

    // Provinces Management
    Route::middleware('permission:provinces')->group(function () {
        Route::get('/provinces', [ProvinceController::class, 'index']);
        Route::get('/provinces/{id}', [ProvinceController::class, 'show']);
        Route::post('/provinces', [ProvinceController::class, 'store']);
        Route::put('/provinces/{id}', [ProvinceController::class, 'update']);
    });

    // Events Management
    Route::middleware('permission:events')->group(function () {
        Route::get('/events', [EventController::class, 'index']);
        Route::get('/events/{id}', [EventController::class, 'show']);
        Route::post('/events', [EventController::class, 'store']);
        Route::put('/events/{id}', [EventController::class, 'update']);
    });

    // Galleries Management
    Route::middleware('permission:galleries')->group(function () {
        Route::get('/galleries', [GalleryController::class, 'index']);
        Route::get('/galleries/{id}', [GalleryController::class, 'show']);
        Route::post('/galleries', [GalleryController::class, 'store']);
        Route::put('/galleries/{id}', [GalleryController::class, 'update']);
        Route::get('/galleries/{id}/comments', [GalleryController::class, 'comments']);
        Route::post('/galleries/{id}/comments', [GalleryController::class, 'storeComment']);
        Route::post('/galleries/comments/{commentId}/react', [GalleryController::class, 'reactComment']);
        Route::delete('/galleries/comments/{commentId}', [GalleryController::class, 'deleteComment']);
    });

    // Bookings Management
    Route::middleware('permission:bookings')->group(function () {
        Route::get('/bookings', [AdminBookingController::class, 'index']);
        Route::get('/bookings/{id}', [AdminBookingController::class, 'show']);
        Route::put('/bookings/{id}/status', [AdminBookingController::class, 'updateStatus']);
        Route::patch('/bookings/{id}/status', [AdminBookingController::class, 'updateStatus']);
        Route::get('/admin/bookings', [AdminBookingController::class, 'index']);
        Route::get('/admin/bookings/{id}', [AdminBookingController::class, 'show']);
        Route::put('/admin/bookings/{id}/status', [AdminBookingController::class, 'updateStatus']);
        Route::patch('/admin/bookings/{id}/status', [AdminBookingController::class, 'updateStatus']);
    });

    // Accredited Tour Guides Management
    Route::middleware('permission:guides')->group(function () {
        Route::get('/guides', [AdminGuideController::class, 'index']);
        Route::get('/guides/{id}', [AdminGuideController::class, 'show']);
        Route::post('/guides', [AdminGuideController::class, 'store']);
        Route::put('/guides/{id}', [AdminGuideController::class, 'update']);
        Route::get('/admin/guides', [AdminGuideController::class, 'index']);
        Route::get('/admin/guides/{id}', [AdminGuideController::class, 'show']);
        Route::post('/admin/guides', [AdminGuideController::class, 'store']);
        Route::put('/admin/guides/{id}', [AdminGuideController::class, 'update']);
    });

    // Tours Management
    Route::middleware('permission:tours')->group(function () {
        Route::get('/tours', [AdminTourController::class, 'index']);
        Route::get('/tours/{id}', [AdminTourController::class, 'show']);
        Route::post('/tours', [AdminTourController::class, 'store']);
        Route::put('/tours/{id}', [AdminTourController::class, 'update']);
        Route::post('/tours/{id}/toggle-status', [AdminTourController::class, 'toggleStatus']);
    });

    // Reviews Viewing & Replies
    Route::middleware('permission:ratings')->group(function () {
        Route::get('/reviews', [ReviewController::class, 'index']);
        Route::get('/reviews/{id}', [ReviewController::class, 'show']);
        Route::post('/reviews', [ReviewController::class, 'store']);
        Route::put('/reviews/{id}', [ReviewController::class, 'update']);
        Route::post('/reviews/{id}/replies', [ReviewController::class, 'reply']);
    });

    // Favorites Admin Inspection
    Route::middleware('permission:favorites')->group(function () {
        Route::get('/favorites', [FavoriteController::class, 'index']);
        Route::post('/favorites', [FavoriteController::class, 'store']);
        Route::delete('/favorites/{placeId}', [FavoriteController::class, 'destroy']);
        Route::patch('/favorites/{id}/toggle-visited', [FavoriteController::class, 'toggleVisited']);
    });

    // Shared UI Appearance & Branding Settings (Accessible to all authenticated Admin/Staff roles)
    Route::get('/settings/appearance', [SystemSettingController::class, 'appearance']);

    // Help Center & Support Management
    Route::middleware('permission:support')->group(function () {
        Route::prefix('support')->group(function () {
            Route::get('/items', [AdminSupportController::class, 'index']);
            Route::post('/items', [AdminSupportController::class, 'store']);
            Route::get('/items/{id}', [AdminSupportController::class, 'show']);
            Route::put('/items/{id}', [AdminSupportController::class, 'update']);
            Route::get('/inquiries', [AdminSupportController::class, 'inquiries']);
            Route::put('/inquiries/{id}', [AdminSupportController::class, 'updateInquiry']);
        });
        Route::prefix('admin/support')->group(function () {
            Route::get('/items', [AdminSupportController::class, 'index']);
            Route::post('/items', [AdminSupportController::class, 'store']);
            Route::get('/items/{id}', [AdminSupportController::class, 'show']);
            Route::put('/items/{id}', [AdminSupportController::class, 'update']);
            Route::get('/inquiries', [AdminSupportController::class, 'inquiries']);
            Route::put('/inquiries/{id}', [AdminSupportController::class, 'updateInquiry']);
        });
    });

    // Deletion Requests Submission (Super Admin, Admin, and Content Editor can submit)
    Route::post('/deletion-requests', [DeletionRequestController::class, 'store']);

    // Notifications Admin APIs & Web Push
    Route::middleware('permission:notifications')->group(function () {
        Route::get('/notifications', [NotificationController::class, 'index']);
        Route::get('/notifications/unread-count', [NotificationController::class, 'unreadCount']);
        Route::put('/notifications/{id}/read', [NotificationController::class, 'markAsRead']);
        Route::patch('/notifications/{id}/read', [NotificationController::class, 'markAsRead']);
        Route::post('/notifications/mark-all-read', [NotificationController::class, 'markAllRead']);
        Route::patch('/notifications/read-all', [NotificationController::class, 'markAllRead']);
        Route::post('/notifications/subscribe', [NotificationController::class, 'subscribePush']);
        Route::delete('/notifications/subscribe', [NotificationController::class, 'unsubscribePush']);
        Route::get('/notifications/settings', [NotificationController::class, 'getSettings']);
        Route::put('/notifications/settings', [NotificationController::class, 'updateSettings']);
        Route::get('/notifications/vapid-key', [NotificationController::class, 'vapidPublicKey']);
        Route::delete('/notifications/{id}', [NotificationController::class, 'destroy']);
        Route::delete('/notifications', [NotificationController::class, 'clearAll']);
    });

    // Announcements: admin-composed broadcasts to user inboxes (and optionally email)
    Route::prefix('admin/announcements')
        ->middleware(['role:admin,super_admin', 'permission:notifications'])
        ->group(function () {
            Route::get('/', [AdminAnnouncementController::class, 'index']);
            Route::post('/', [AdminAnnouncementController::class, 'store']);
            Route::post('/preview', [AdminAnnouncementController::class, 'preview']);
            Route::get('/lookup', [AdminAnnouncementController::class, 'lookup']);
            Route::post('/{id}/cancel', [AdminAnnouncementController::class, 'cancel'])->whereNumber('id');
            Route::post('/{id}/recall', [AdminAnnouncementController::class, 'recall'])->whereNumber('id');
        });

    /*
    |--------------------------------------------------------------------------
    | 3.1 PRIVILEGED ADMIN OPERATIONS (Permission-gated + Super Admin full access)
    |--------------------------------------------------------------------------
    */
    // Place Approval & Review Moderation (Admin / Super Admin with module permission)
    Route::middleware(['role:admin,super_admin'])->group(function () {
        Route::post('/places/{id}/approve', [PlaceController::class, 'approve'])->middleware('permission:places');
        Route::post('/places/{id}/reject', [PlaceController::class, 'reject'])->middleware('permission:places');
        Route::put('/reviews/{id}/status', [ReviewController::class, 'updateStatus'])->middleware('permission:ratings');

        Route::prefix('support')->middleware('permission:support')->group(function () {
            Route::delete('/items/{id}', [AdminSupportController::class, 'destroy']);
            Route::delete('/inquiries/{id}', [AdminSupportController::class, 'destroyInquiry']);
        });
        Route::prefix('admin/support')->middleware('permission:support')->group(function () {
            Route::delete('/items/{id}', [AdminSupportController::class, 'destroy']);
            Route::delete('/inquiries/{id}', [AdminSupportController::class, 'destroyInquiry']);
        });
    });

    // Businesses Management & Verification Workflow
    Route::middleware('permission:businesses')->group(function () {
        Route::get('/businesses', [AdminBusinessController::class, 'index']);
        Route::post('/businesses', [AdminBusinessController::class, 'store']);
        Route::get('/businesses/{id}', [AdminBusinessController::class, 'show']);
        Route::put('/businesses/{id}', [AdminBusinessController::class, 'update']);
        Route::post('/businesses/{id}/approve', [AdminBusinessController::class, 'approve']);
        Route::post('/businesses/{id}/reject', [AdminBusinessController::class, 'reject']);
        Route::post('/businesses/{id}/suspend', [AdminBusinessController::class, 'suspend']);
        Route::post('/businesses/{id}/activate', [AdminBusinessController::class, 'activate']);

        Route::prefix('admin')->group(function () {
            Route::get('/businesses', [AdminBusinessController::class, 'index']);
            Route::post('/businesses', [AdminBusinessController::class, 'store']);
            Route::get('/businesses/{id}', [AdminBusinessController::class, 'show']);
            Route::put('/businesses/{id}', [AdminBusinessController::class, 'update']);
            Route::post('/businesses/{id}/approve', [AdminBusinessController::class, 'approve']);
            Route::post('/businesses/{id}/reject', [AdminBusinessController::class, 'reject']);
            Route::post('/businesses/{id}/suspend', [AdminBusinessController::class, 'suspend']);
            Route::post('/businesses/{id}/activate', [AdminBusinessController::class, 'activate']);
        });
    });

    // Finance & Payments (Payments, Payouts, Refunds, Commissions)
    Route::middleware('permission:finance')->group(function () {
        Route::get('/payments', [AdminPaymentController::class, 'index']);
        Route::get('/financial-overview', [AdminPaymentController::class, 'financialOverview']);
        Route::get('/payouts', [AdminPayoutController::class, 'index']);
        Route::post('/payouts/{id}/approve', [AdminPayoutController::class, 'approve']);
        Route::post('/payouts/{id}/reject', [AdminPayoutController::class, 'reject']);
        Route::get('/refunds', [AdminRefundController::class, 'index']);
        Route::post('/refunds/{id}/approve', [AdminRefundController::class, 'approve']);
        Route::post('/refunds/{id}/reject', [AdminRefundController::class, 'reject']);
        Route::get('/commissions', [AdminCommissionController::class, 'index']);
        Route::post('/commissions', [AdminCommissionController::class, 'store']);
        Route::put('/commissions/{id}', [AdminCommissionController::class, 'update']);

        Route::prefix('admin')->group(function () {
            Route::get('/payments', [AdminPaymentController::class, 'index']);
            Route::get('/financial-overview', [AdminPaymentController::class, 'financialOverview']);
            Route::get('/payouts', [AdminPayoutController::class, 'index']);
            Route::post('/payouts/{id}/approve', [AdminPayoutController::class, 'approve']);
            Route::post('/payouts/{id}/reject', [AdminPayoutController::class, 'reject']);
            Route::get('/refunds', [AdminRefundController::class, 'index']);
            Route::post('/refunds/{id}/approve', [AdminRefundController::class, 'approve']);
            Route::post('/refunds/{id}/reject', [AdminRefundController::class, 'reject']);
            Route::get('/commissions', [AdminCommissionController::class, 'index']);
            Route::post('/commissions', [AdminCommissionController::class, 'store']);
            Route::put('/commissions/{id}', [AdminCommissionController::class, 'update']);
        });
    });

    // Admin Tours Alias
    Route::prefix('admin')->middleware('permission:tours')->group(function () {
        Route::get('/tours', [AdminTourController::class, 'index']);
        Route::get('/tours/{id}', [AdminTourController::class, 'show']);
        Route::post('/tours', [AdminTourController::class, 'store']);
        Route::put('/tours/{id}', [AdminTourController::class, 'update']);
        Route::post('/tours/{id}/toggle-status', [AdminTourController::class, 'toggleStatus']);
        Route::delete('/tours/{id}', [AdminTourController::class, 'destroy'])->middleware('role:super_admin');
    });

    // User Management & Achievements
    Route::middleware('permission:users')->group(function () {
        Route::get('/users', [UserController::class, 'index']);
        Route::get('/users/active-status', [UserController::class, 'activeStatus']);
        Route::post('/users', [UserController::class, 'store']);
        Route::get('/users/{id}', [UserController::class, 'show']);
        Route::put('/users/{id}', [UserController::class, 'update']);
        Route::put('/users/{id}/status', [UserController::class, 'updateStatus']);

        Route::get('/achievements', [UserAchievementController::class, 'index']);
        Route::get('/users/{userId}/achievements', [UserAchievementController::class, 'userAchievements']);
        Route::put('/achievements/{id}/toggle', [UserAchievementController::class, 'toggleUnlocked']);
    });

    // System Settings & Maintenance Tools
    Route::middleware('permission:settings')->group(function () {
        Route::get('/settings', [SystemSettingController::class, 'index']);
        Route::put('/settings', [SystemSettingController::class, 'update']);

        Route::get('/system/backups', [SystemMaintenanceController::class, 'listBackups']);
        Route::post('/system/backups', [SystemMaintenanceController::class, 'createBackup']);
        Route::get('/system/backups/{filename}/download', [SystemMaintenanceController::class, 'downloadBackup']);
        Route::delete('/system/backups/{filename}', [SystemMaintenanceController::class, 'deleteBackup']);
        Route::post('/system/backups/restore', [SystemMaintenanceController::class, 'restoreBackup']);
        Route::post('/system/maintenance/clear-cache', [SystemMaintenanceController::class, 'clearCache']);
        Route::post('/system/maintenance/purge-temp', [SystemMaintenanceController::class, 'purgeTemp']);
        Route::post('/system/maintenance/optimize-db', [SystemMaintenanceController::class, 'optimizeDb']);
    });

    // Security Alerts Management
    Route::middleware('permission:security')->group(function () {
        Route::get('/security-alerts', [SecurityAlertController::class, 'index']);
        Route::get('/security-alerts/analytics', [SecurityAlertController::class, 'analytics']);
        Route::get('/security-alerts/export', [SecurityAlertController::class, 'exportData']);
        Route::get('/security-alerts/login-attempts', [SecurityAlertController::class, 'loginAttempts']);
        Route::delete('/security-alerts/login-attempts/{id}', [SecurityAlertController::class, 'destroyLoginAttempt']);
        Route::delete('/security-alerts/login-attempts', [SecurityAlertController::class, 'clearLoginAttempts']);
        Route::get('/security-alerts/blocked-ips', [SecurityAlertController::class, 'blockedIps']);
        Route::post('/security-alerts/block-ip', [SecurityAlertController::class, 'blockIp']);
        Route::post('/security-alerts/unblock-ip', [SecurityAlertController::class, 'unblockIp']);
        Route::put('/security-alerts/{id}/read', [SecurityAlertController::class, 'markAsRead']);
        Route::post('/security-alerts/mark-all-read', [SecurityAlertController::class, 'markAllRead']);
        Route::delete('/security-alerts/{id}', [SecurityAlertController::class, 'destroy']);
        Route::delete('/security-alerts', [SecurityAlertController::class, 'clearAll']);
    });

    // User Activity & Action Tracking (Read)
    Route::middleware('permission:tracking')->group(function () {
        Route::get('/user-tracking', [UserTrackingController::class, 'index']);
        Route::get('/user-tracking/stats', [UserTrackingController::class, 'statistics']);
        Route::get('/user-tracking/export', [UserTrackingController::class, 'exportData']);
        Route::get('/user-tracking/{id}', [UserTrackingController::class, 'show']);
    });

    // Deletion Requests Moderation & Inspection
    Route::middleware('permission:deletion_requests')->group(function () {
        Route::get('/deletion-requests/analytics', [DeletionRequestController::class, 'analytics']);
        Route::get('/deletion-requests', [DeletionRequestController::class, 'index']);
        Route::get('/deletion-requests/{id}', [DeletionRequestController::class, 'show']);
        Route::put('/deletion-requests/{id}/status', [DeletionRequestController::class, 'updateStatus']);
    });

    /*
    |--------------------------------------------------------------------------
    | 3.2 DESTRUCTIVE OPERATIONS (Restricted to Super Admin Only)
    |--------------------------------------------------------------------------
    */
    Route::middleware('role:super_admin')->group(function () {
        // Direct permanent deletions
        Route::delete('/places/{id}', [PlaceController::class, 'destroy']);
        Route::delete('/categories/{id}', [CategoryController::class, 'destroy']);
        Route::delete('/provinces/{id}', [ProvinceController::class, 'destroy']);
        Route::delete('/events/{id}', [EventController::class, 'destroy']);
        Route::delete('/galleries/{id}', [GalleryController::class, 'destroy']);
        Route::delete('/businesses/{id}', [AdminBusinessController::class, 'destroy']);
        Route::delete('/admin/businesses/{id}', [AdminBusinessController::class, 'destroy']);
        Route::delete('/bookings/{id}', [AdminBookingController::class, 'destroy']);
        Route::delete('/admin/bookings/{id}', [AdminBookingController::class, 'destroy']);
        Route::delete('/tours/{id}', [AdminTourController::class, 'destroy']);
        Route::delete('/admin/tours/{id}', [AdminTourController::class, 'destroy']);
        Route::delete('/guides/{id}', [AdminGuideController::class, 'destroy']);
        Route::delete('/admin/guides/{id}', [AdminGuideController::class, 'destroy']);
        Route::delete('/reviews/{id}', [ReviewController::class, 'destroy']);
        Route::delete('/users/{id}', [UserController::class, 'destroy']);

        // User Tracking Management & CRUD (Super Admin Only: Create, Update, Delete, Clear)
        Route::post('/user-tracking', [UserTrackingController::class, 'store']);
        Route::put('/user-tracking/{id}', [UserTrackingController::class, 'update']);
        Route::delete('/user-tracking/{id}', [UserTrackingController::class, 'destroy']);
        Route::delete('/user-tracking', [UserTrackingController::class, 'clearAll']);
    });
});
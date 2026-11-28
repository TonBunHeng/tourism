<?php

namespace App\Services;

use App\Models\AttractionTicket;
use App\Models\Booking;
use App\Models\BookingItem;
use App\Models\Business;
use App\Models\BusinessService;
use App\Models\HotelRoom;
use App\Models\Notification;
use App\Models\Place;
use App\Models\RestaurantTable;
use App\Models\Tour;
use App\Models\TransportVehicle;
use App\Models\User;
use App\Services\AuditLogger;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class BookingEngineService
{
    /**
     * Create a service-specific booking.
     */
    public function createBooking(User $tourist, Business $business, array $data): Booking
    {
        return DB::transaction(function () use ($tourist, $business, $data) {
            $bookingType = $data['booking_type'] ?? Booking::TYPE_GENERAL;
            $guests = max(1, (int) ($data['number_of_guests'] ?? 1));
            $unitCount = max(1, (int) ($data['unit_count'] ?? 1));
            $bookingDate = Carbon::parse($data['booking_date'] ?? ($data['check_in_date'] ?? now()));
            $bookingTime = $data['booking_time'] ?? '10:00';

            // Validate service-specific rules and calculate pricing
            $pricing = match ($bookingType) {
                Booking::TYPE_HOTEL => $this->processHotelBooking($business, $data, $bookingDate, $guests, $unitCount),
                Booking::TYPE_RESTAURANT => $this->processRestaurantBooking($business, $data, $bookingDate, $guests),
                Booking::TYPE_TOUR => $this->processTourBooking($business, $data, $bookingDate, $guests),
                Booking::TYPE_TRANSPORT => $this->processTransportBooking($business, $data, $bookingDate, $guests),
                Booking::TYPE_ATTRACTION => $this->processAttractionBooking($business, $data, $bookingDate, $unitCount),
                'guide' => $this->processGuideBooking($business, $data, $bookingDate, $guests, $unitCount),
                'destination' => $this->processDestinationBooking($business, $data, $bookingDate, $guests),
                default => !empty($data['tour_id'])
                    ? $this->processTourBooking($business, $data, $bookingDate, $guests)
                    : (!empty($data['guide_id'])
                        ? $this->processGuideBooking($business, $data, $bookingDate, $guests, $unitCount)
                        : (!empty($data['place_id'])
                            ? $this->processDestinationBooking($business, $data, $bookingDate, $guests)
                            : $this->processGeneralBooking($business, $data, $guests))),
            };

            $totalPrice = (float) $pricing['total_price'];
            $depositAmount = (float) ($pricing['deposit_amount'] ?? 0.00);
            $serviceId = $pricing['service_id'] ?? ($data['service_id'] ?? null);

            // Determine initial status based on business policies & payment requirements
            $initialStatus = $data['status'] ?? Booking::STATUS_PENDING;

            $booking = Booking::create([
                'user_id' => $tourist->id,
                'business_id' => $business->id,
                'booking_type' => $bookingType,
                'service_id' => $serviceId,
                'customer_name' => $data['customer_name'] ?? $tourist->name,
                'customer_email' => $data['customer_email'] ?? $tourist->email,
                'customer_phone' => $data['customer_phone'] ?? $tourist->phone,
                'booking_date' => $bookingDate->toDateString(),
                'booking_time' => $bookingTime,
                'check_in_date' => isset($pricing['check_in_date']) ? Carbon::parse($pricing['check_in_date'])->toDateString() : null,
                'check_out_date' => isset($pricing['check_out_date']) ? Carbon::parse($pricing['check_out_date'])->toDateString() : null,
                'pickup_location' => $data['pickup_location'] ?? null,
                'dropoff_location' => $data['dropoff_location'] ?? null,
                'number_of_guests' => $guests,
                'unit_count' => $unitCount,
                'total_price' => $totalPrice,
                'deposit_amount' => $depositAmount,
                'paid_amount' => 0.00,
                'remaining_balance' => $totalPrice,
                'currency' => $data['currency'] ?? 'USD',
                'status' => $initialStatus,
                'operational_status' => Booking::OP_READY,
                'payment_status' => Booking::PAYMENT_UNPAID,
                'special_requests' => $data['special_requests'] ?? null,
                'cancellation_policy' => $data['cancellation_policy'] ?? 'flexible',
            ]);

            // Create line items
            if (!empty($pricing['items'])) {
                foreach ($pricing['items'] as $item) {
                    BookingItem::create([
                        'booking_id' => $booking->id,
                        'item_type' => $item['item_type'] ?? $bookingType,
                        'item_id' => $item['item_id'] ?? null,
                        'item_name' => $item['item_name'],
                        'quantity' => $item['quantity'] ?? 1,
                        'unit_price' => $item['unit_price'] ?? 0.00,
                        'subtotal' => $item['subtotal'] ?? 0.00,
                        'details' => $item['details'] ?? null,
                    ]);
                }
            }

            // Status transition history
            $booking->transitionToStatus($initialStatus, $tourist->id, 'Booking reservation created by tourist');

            // Notify Business Owner
            if ($business->owner_id) {
                Notification::createNotification([
                    'user_id' => $business->owner_id,
                    'type' => 'booking_received',
                    'category' => 'Booking',
                    'title' => 'New ' . ucfirst($bookingType) . ' Booking Received',
                    'description' => "Booking #{$booking->booking_reference} ({$booking->customer_name}) placed for {$business->name}.",
                    'link' => "/business/bookings",
                    'data' => [
                        'booking_id' => $booking->id,
                        'booking_reference' => $booking->booking_reference,
                        'booking_type' => $bookingType,
                        'total_price' => $totalPrice,
                    ],
                ]);
            }

            // Notify Traveler
            Notification::createNotification([
                'user_id' => $tourist->id,
                'type' => 'booking_created',
                'category' => 'Booking',
                'title' => 'Booking Placed',
                'description' => "Your booking #{$booking->booking_reference} for {$business->name} is {$initialStatus}.",
                'link' => "/bookings",
                'data' => [
                    'booking_id' => $booking->id,
                    'booking_reference' => $booking->booking_reference,
                ],
            ]);

            AuditLogger::log(
                action: 'booking_created',
                entityType: 'Booking',
                entityId: $booking->id,
                description: "Created {$bookingType} booking {$booking->booking_reference} for {$business->name}.",
                newValues: $booking->toArray(),
                userId: $tourist->id
            );

            return $booking;
        });
    }

    private function processHotelBooking(Business $business, array $data, Carbon $bookingDate, int $guests, int $units): array
    {
        $checkIn = Carbon::parse($data['check_in_date'] ?? $bookingDate);
        $checkOut = Carbon::parse($data['check_out_date'] ?? $checkIn->copy()->addDay());

        if ($checkOut->lessThanOrEqualTo($checkIn)) {
            throw new InvalidArgumentException('Check-out date must be after check-in date.');
        }

        $nights = max(1, $checkIn->diffInDays($checkOut));
        $roomId = $data['room_id'] ?? null;
        $room = $roomId ? HotelRoom::where('business_id', $business->id)->find($roomId) : null;

        if (!$room) {
            $room = HotelRoom::where('business_id', $business->id)->where('is_active', true)->first();
        }

        $pricePerNight = $room ? (float) $room->price_per_night : 95.00;
        $subtotal = round($pricePerNight * $nights * $units, 2);

        return [
            'total_price' => $subtotal,
            'deposit_amount' => $subtotal, // Hotels require full or deposit
            'service_id' => null,
            'check_in_date' => $checkIn->toDateString(),
            'check_out_date' => $checkOut->toDateString(),
            'items' => [
                [
                    'item_type' => 'room',
                    'item_id' => $room?->id,
                    'item_name' => ($room?->name ?: 'Deluxe Suite') . " ({$nights} night" . ($nights > 1 ? 's' : '') . ")",
                    'quantity' => $units,
                    'unit_price' => $pricePerNight * $nights,
                    'subtotal' => $subtotal,
                    'details' => [
                        'room_type' => $room?->room_type ?? 'deluxe',
                        'nights' => $nights,
                        'check_in' => $checkIn->toDateString(),
                        'check_out' => $checkOut->toDateString(),
                    ],
                ]
            ],
        ];
    }

    private function processRestaurantBooking(Business $business, array $data, Carbon $bookingDate, int $guests): array
    {
        $tableId = $data['table_id'] ?? null;
        $table = $tableId ? RestaurantTable::where('business_id', $business->id)->find($tableId) : null;

        $deposit = 0.00;
        if ($table && $table->requires_deposit) {
            $deposit = (float) $table->deposit_amount;
        }

        $serviceId = $data['service_id'] ?? null;
        $service = $serviceId ? BusinessService::where('business_id', $business->id)->find($serviceId) : null;
        $totalPrice = $service ? round((float) $service->price * $guests, 2) : $deposit;

        return [
            'total_price' => $totalPrice,
            'deposit_amount' => $deposit,
            'service_id' => $service?->id,
            'items' => [
                [
                    'item_type' => 'table',
                    'item_id' => $table?->id,
                    'item_name' => $service ? $service->name : ('Table Reservation (' . ($table?->table_number ?: 'Standard') . ')'),
                    'quantity' => $guests,
                    'unit_price' => $service ? (float) $service->price : $deposit,
                    'subtotal' => $totalPrice,
                    'details' => [
                        'table_number' => $table?->table_number,
                        'zone' => $table?->location_zone ?? 'indoor',
                    ],
                ]
            ],
        ];
    }

    private function processTourBooking(Business $business, array $data, Carbon $bookingDate, int $guests): array
    {
        $tourId = $data['tour_id'] ?? null;
        $tour = $tourId ? Tour::find($tourId) : null;
        $serviceId = $data['service_id'] ?? null;
        $service = (!$tour && $serviceId) ? BusinessService::where('business_id', $business->id)->find($serviceId) : null;

        $basePrice = $tour ? (float) $tour->price : ($service ? (float) $service->price : 35.00);
        $tier = $data['package_tier'] ?? 'standard';
        $tierAddon = match ($tier) {
            'private' => 25.00,
            'vip' => 50.00,
            default => 0.00,
        };
        $tierLabel = match ($tier) {
            'private' => 'Private Guided',
            'vip' => 'VIP All-Inclusive',
            default => 'Standard Group',
        };

        $unitPrice = round($basePrice + $tierAddon, 2);
        $total = round($unitPrice * $guests, 2);
        $baseTitle = $tour ? $tour->title : ($service ? $service->name : 'Curated Tour Experience');

        return [
            'total_price' => $total,
            'deposit_amount' => $total,
            'service_id' => $service?->id,
            'items' => [
                [
                    'item_type' => 'tour',
                    'item_id' => $tour?->id ?? $service?->id,
                    'item_name' => $tour ? "{$baseTitle} ({$tierLabel})" : $baseTitle,
                    'quantity' => $guests,
                    'unit_price' => $unitPrice,
                    'subtotal' => $total,
                    'details' => [
                        'preferred_language' => $data['preferred_language'] ?? 'English',
                        'package_tier' => $tier,
                        'duration' => $tour?->duration_days ? "{$tour->duration_days} days" : 'Full Day',
                    ],
                ]
            ],
        ];
    }

    private function processGuideBooking(Business $business, array $data, Carbon $bookingDate, int $guests, int $days): array
    {
        $guideId = $data['guide_id'] ?? null;
        $guide = $guideId ? User::find($guideId) : null;
        $dailyRate = $guide
            ? ($guide->daily_rate ? (float) $guide->daily_rate : (float) (38 + (($guide->id % 4) * 5)))
            : 40.00;

        $tier = $data['package_tier'] ?? 'full_day';
        if ($tier === 'half_day') {
            $unitPrice = round($dailyRate * 0.6, 2);
            $billUnits = 1;
            $label = 'Half-Day Highlights Guiding';
        } elseif ($tier === 'multi_day') {
            $unitPrice = $dailyRate;
            $billUnits = max(1, $days);
            $label = "Multi-Day Private Guiding ({$billUnits} day" . ($billUnits > 1 ? 's' : '') . ')';
        } else {
            $unitPrice = $dailyRate;
            $billUnits = 1;
            $label = 'Full-Day Private Guiding';
        }

        $total = round($unitPrice * $billUnits, 2);
        $guideName = $guide ? $guide->name : 'Certified Tour Guide';

        return [
            'total_price' => $total,
            'deposit_amount' => $total,
            'service_id' => null,
            'items' => [
                [
                    'item_type' => 'guide',
                    'item_id' => $guide?->id,
                    'item_name' => "Guide: {$guideName} — {$label}",
                    'quantity' => $billUnits,
                    'unit_price' => $unitPrice,
                    'subtotal' => $total,
                    'details' => [
                        'guide_id' => $guide?->id,
                        'guide_name' => $guideName,
                        'package_tier' => $tier,
                        'preferred_language' => $data['preferred_language'] ?? 'English',
                        'guests' => $guests,
                    ],
                ]
            ],
        ];
    }

    private function processDestinationBooking(Business $business, array $data, Carbon $bookingDate, int $guests): array
    {
        $placeId = $data['place_id'] ?? null;
        $place = $placeId ? Place::find($placeId) : null;
        $entryFee = 0.00;
        if ($place && preg_match('/(\d+(?:\.\d+)?)/', (string) ($place->price ?? ''), $matches)) {
            $entryFee = (float) $matches[1];
        }

        $tier = $data['package_tier'] ?? 'guided_visit';
        [$unitPrice, $label] = match ($tier) {
            'entrance_pass' => [$entryFee > 0 ? $entryFee : 15.00, 'Entrance & Audio Guide Pass'],
            'cultural_tour' => [round($entryFee + 28.00, 2), 'Half-Day Cultural Tour & Docent'],
            'vip_tour' => [round($entryFee + 48.00, 2), 'Private VIP Tour + Hotel Pickup'],
            default => [round($entryFee + 15.00, 2), 'Guided Heritage Visit'],
        };

        $total = round($unitPrice * $guests, 2);
        $placeName = $place ? $place->name : 'Cambodia Heritage Experience';

        return [
            'total_price' => $total,
            'deposit_amount' => $total,
            'service_id' => null,
            'items' => [
                [
                    'item_type' => 'destination',
                    'item_id' => $place?->id,
                    'item_name' => "{$placeName} — {$label}",
                    'quantity' => $guests,
                    'unit_price' => $unitPrice,
                    'subtotal' => $total,
                    'details' => [
                        'place_id' => $place?->id,
                        'place_name' => $placeName,
                        'package_tier' => $tier,
                    ],
                ]
            ],
        ];
    }

    private function processTransportBooking(Business $business, array $data, Carbon $bookingDate, int $guests): array
    {
        $vehicleId = $data['vehicle_id'] ?? null;
        $vehicle = $vehicleId ? TransportVehicle::where('business_id', $business->id)->find($vehicleId) : null;
        if (!$vehicle) {
            $vehicle = TransportVehicle::where('business_id', $business->id)->first();
        }

        $baseRate = $vehicle ? (float) $vehicle->base_rate : 25.00;
        $total = $baseRate;

        return [
            'total_price' => $total,
            'deposit_amount' => $total,
            'service_id' => null,
            'items' => [
                [
                    'item_type' => 'vehicle',
                    'item_id' => $vehicle?->id,
                    'item_name' => $vehicle ? $vehicle->model_name : 'Private Transport Service',
                    'quantity' => 1,
                    'unit_price' => $total,
                    'subtotal' => $total,
                    'details' => [
                        'vehicle_type' => $vehicle?->vehicle_type ?? 'tuk_tuk',
                        'pickup' => $data['pickup_location'] ?? 'Hotel Lobby',
                        'dropoff' => $data['dropoff_location'] ?? 'Angkor Archaeological Park',
                    ],
                ]
            ],
        ];
    }

    private function processAttractionBooking(Business $business, array $data, Carbon $bookingDate, int $units): array
    {
        $ticketId = $data['ticket_id'] ?? null;
        $ticket = $ticketId ? AttractionTicket::where('business_id', $business->id)->find($ticketId) : null;
        if (!$ticket) {
            $ticket = AttractionTicket::where('business_id', $business->id)->first();
        }

        $unitPrice = $ticket ? (float) $ticket->price : 25.00;
        $total = round($unitPrice * $units, 2);

        return [
            'total_price' => $total,
            'deposit_amount' => $total,
            'service_id' => null,
            'items' => [
                [
                    'item_type' => 'ticket',
                    'item_id' => $ticket?->id,
                    'item_name' => $ticket ? $ticket->name : 'Attraction Entrance Ticket',
                    'quantity' => $units,
                    'unit_price' => $unitPrice,
                    'subtotal' => $total,
                    'details' => [
                        'ticket_type' => $ticket?->ticket_type ?? 'adult',
                        'validity_days' => $ticket?->validity_days ?? 1,
                    ],
                ]
            ],
        ];
    }

    private function processGeneralBooking(Business $business, array $data, int $guests): array
    {
        $serviceId = $data['service_id'] ?? null;
        $service = $serviceId ? BusinessService::where('business_id', $business->id)->find($serviceId) : null;
        $price = $service && $service->price ? (float) $service->price : 10.00;
        $total = round($price * $guests, 2);

        return [
            'total_price' => $total,
            'deposit_amount' => $total,
            'service_id' => $service?->id,
            'items' => [
                [
                    'item_type' => 'service',
                    'item_id' => $service?->id,
                    'item_name' => $service ? $service->name : "{$business->name} Experience",
                    'quantity' => $guests,
                    'unit_price' => $price,
                    'subtotal' => $total,
                ]
            ],
        ];
    }
}

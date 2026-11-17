<?php

namespace Database\Seeders;

use App\Models\AttractionTicket;
use App\Models\Booking;
use App\Models\BookingAssignment;
use App\Models\BookingItem;
use App\Models\Business;
use App\Models\BusinessBalance;
use App\Models\BusinessMember;
use App\Models\Category;
use App\Models\CommissionSetting;
use App\Models\CommissionTransaction;
use App\Models\HotelRoom;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Models\Payout;
use App\Models\Refund;
use App\Models\RestaurantTable;
use App\Models\TransportVehicle;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class BookingAndPaymentSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Commission Settings
        CommissionSetting::firstOrCreate(
            ['scope' => 'platform_default'],
            [
                'name' => 'Standard Platform Commission',
                'rate_percentage' => 10.00,
                'fixed_fee' => 0.00,
                'is_active' => true,
            ]
        );

        $hotelCat = Category::where('name', 'like', '%Accommodation%')->orWhere('name', 'like', '%Hotel%')->first();
        if ($hotelCat) {
            CommissionSetting::firstOrCreate(
                ['scope' => 'category', 'category_id' => $hotelCat->id],
                [
                    'name' => 'Hotel & Accommodation Commission',
                    'rate_percentage' => 12.00,
                    'fixed_fee' => 0.00,
                    'is_active' => true,
                ]
            );
        }

        $tourCat = Category::where('name', 'like', '%Tour%')->first();
        if ($tourCat) {
            CommissionSetting::firstOrCreate(
                ['scope' => 'category', 'category_id' => $tourCat->id],
                [
                    'name' => 'Tour & Guide Commission',
                    'rate_percentage' => 8.00,
                    'fixed_fee' => 0.00,
                    'is_active' => true,
                ]
            );
        }

        // 2. Business Staff Users
        $staffUsers = [
            [
                'name' => 'Chanthy Meng',
                'email' => 'manager.chanthy@hospitality.kh',
                'phone' => '+855 12 888 101',
                'role' => User::ROLE_USER,
                'business_role' => BusinessMember::ROLE_BUSINESS_MANAGER,
                'permissions' => ['manage_bookings', 'manage_staff', 'view_finances', 'scan_tickets', 'assign_staff'],
            ],
            [
                'name' => 'Sokha Rith',
                'email' => 'staff.sokha@hospitality.kh',
                'phone' => '+855 12 888 102',
                'role' => User::ROLE_USER,
                'business_role' => BusinessMember::ROLE_HOTEL_STAFF,
                'permissions' => ['manage_bookings', 'scan_tickets'],
            ],
            [
                'name' => 'Sopheap Vanna',
                'email' => 'guide.sopheap@hospitality.kh',
                'phone' => '+855 12 888 103',
                'role' => User::ROLE_GUIDE_EDITOR,
                'business_role' => BusinessMember::ROLE_TOUR_GUIDE,
                'permissions' => ['view_assignments', 'update_status'],
            ],
            [
                'name' => 'Kosal Sambath',
                'email' => 'driver.sambath@hospitality.kh',
                'phone' => '+855 12 888 104',
                'role' => User::ROLE_USER,
                'business_role' => BusinessMember::ROLE_DRIVER,
                'permissions' => ['view_assignments', 'update_status'],
            ],
        ];

        $createdStaff = [];
        foreach ($staffUsers as $su) {
            $u = User::firstOrCreate(
                ['email' => $su['email']],
                [
                    'name' => $su['name'],
                    'phone' => $su['phone'],
                    'password_hash' => Hash::make('password123'),
                    'role' => $su['role'],
                    'status' => 'Active',
                    'verified' => true,
                ]
            );
            $createdStaff[$su['business_role']] = $u;
        }

        // 3. Seed Inventory for Businesses
        $businesses = Business::all();

        foreach ($businesses as $biz) {
            // Assign staff members to business
            foreach ($createdStaff as $bizRole => $staffUser) {
                BusinessMember::firstOrCreate(
                    [
                        'business_id' => $biz->id,
                        'user_id' => $staffUser->id,
                        'role' => $bizRole,
                    ],
                    [
                        'permissions' => match ($bizRole) {
                            BusinessMember::ROLE_BUSINESS_MANAGER => ['all'],
                            BusinessMember::ROLE_HOTEL_STAFF, BusinessMember::ROLE_RESTAURANT_STAFF => ['manage_bookings', 'scan_tickets'],
                            default => ['view_assignments', 'update_status'],
                        },
                        'is_active' => true,
                    ]
                );
            }

            // A. Hotel Rooms
            HotelRoom::firstOrCreate(
                ['business_id' => $biz->id, 'room_type' => 'deluxe'],
                [
                    'name' => 'Deluxe Balcony Suite',
                    'description' => 'Spacious 45sqm suite with private balcony overlooking tropical gardens.',
                    'capacity_guests' => 2,
                    'price_per_night' => 95.00,
                    'currency' => 'USD',
                    'total_units' => 8,
                    'available_units' => 7,
                    'amenities' => ['King Bed', 'Free Wi-Fi', 'Breakfast Included', 'Air Conditioning', 'Bathtub'],
                    'is_active' => true,
                ]
            );

            HotelRoom::firstOrCreate(
                ['business_id' => $biz->id, 'room_type' => 'family'],
                [
                    'name' => 'Khmer Heritage Family Villa',
                    'description' => 'Two-bedroom traditional wooden villa with private plunge pool.',
                    'capacity_guests' => 4,
                    'price_per_night' => 180.00,
                    'currency' => 'USD',
                    'total_units' => 4,
                    'available_units' => 3,
                    'amenities' => ['2 King Beds', 'Plunge Pool', 'Kitchenette', 'Butler Service'],
                    'is_active' => true,
                ]
            );

            // B. Restaurant Tables
            for ($t = 1; $t <= 6; $t++) {
                RestaurantTable::firstOrCreate(
                    ['business_id' => $biz->id, 'table_number' => "T-0{$t}"],
                    [
                        'seating_capacity' => $t <= 3 ? 2 : ($t <= 5 ? 4 : 8),
                        'location_zone' => $t <= 2 ? 'indoor' : ($t <= 4 ? 'terrace' : 'vip'),
                        'requires_deposit' => $t === 6,
                        'deposit_amount' => $t === 6 ? 20.00 : 0.00,
                        'is_available' => true,
                    ]
                );
            }

            // C. Transport Vehicles
            TransportVehicle::firstOrCreate(
                ['business_id' => $biz->id, 'vehicle_type' => 'tuk_tuk'],
                [
                    'model_name' => 'Traditional Cambodian Remorque (Tuk-Tuk)',
                    'license_plate' => 'SR 1A-' . rand(1000, 9999),
                    'max_passengers' => 4,
                    'base_rate' => 15.00,
                    'per_km_rate' => 1.50,
                    'currency' => 'USD',
                    'is_active' => true,
                ]
            );

            TransportVehicle::firstOrCreate(
                ['business_id' => $biz->id, 'vehicle_type' => 'van'],
                [
                    'model_name' => 'Toyota HiAce VIP Minivan (AC)',
                    'license_plate' => 'PP 2B-' . rand(1000, 9999),
                    'max_passengers' => 10,
                    'base_rate' => 45.00,
                    'per_km_rate' => 2.00,
                    'currency' => 'USD',
                    'is_active' => true,
                ]
            );

            // D. Attraction Tickets
            AttractionTicket::firstOrCreate(
                ['business_id' => $biz->id, 'name' => 'Full-Day General Admission Ticket'],
                [
                    'ticket_type' => 'adult',
                    'description' => 'Full access to experiences, cultural performances, and exhibits.',
                    'price' => 25.00,
                    'currency' => 'USD',
                    'validity_days' => 1,
                    'daily_limit' => 200,
                    'is_active' => true,
                ]
            );

            AttractionTicket::firstOrCreate(
                ['business_id' => $biz->id, 'name' => 'VIP Fast-Track & Guided Admission'],
                [
                    'ticket_type' => 'vip',
                    'description' => 'Fast-track priority entry, welcome cocktail, and dedicated host.',
                    'price' => 55.00,
                    'currency' => 'USD',
                    'validity_days' => 1,
                    'daily_limit' => 50,
                    'is_active' => true,
                ]
            );

            // Initialize business balance
            BusinessBalance::getOrCreate($biz->id);
        }

        // 4. Enhance Existing Bookings with QR codes, Payments, Invoices, and Commissions
        $existingBookings = Booking::with('business')->get();

        foreach ($existingBookings as $index => $booking) {
            $biz = $booking->business;
            if (!$biz) continue;

            $total = (float) ($booking->total_price > 0 ? $booking->total_price : 35.00);
            $bookingType = match ($index % 5) {
                0 => Booking::TYPE_HOTEL,
                1 => Booking::TYPE_RESTAURANT,
                2 => Booking::TYPE_TOUR,
                3 => Booking::TYPE_TRANSPORT,
                default => Booking::TYPE_ATTRACTION,
            };

            $isPaid = in_array($booking->status, [Booking::STATUS_CONFIRMED, Booking::STATUS_COMPLETED], true);
            $paymentStatus = $isPaid ? Booking::PAYMENT_PAID : Booking::PAYMENT_UNPAID;
            $paidAmount = $isPaid ? $total : 0.00;
            $remaining = $isPaid ? 0.00 : $total;

            $booking->update([
                'booking_type' => $bookingType,
                'total_price' => $total,
                'paid_amount' => $paidAmount,
                'remaining_balance' => $remaining,
                'payment_status' => $paymentStatus,
                'operational_status' => $booking->status === Booking::STATUS_COMPLETED
                    ? Booking::OP_COMPLETED
                    : ($booking->status === Booking::STATUS_CONFIRMED ? Booking::OP_READY : Booking::OP_ASSIGNED),
                'qr_code_token' => $booking->qr_code_token ?: 'AVBK-' . Str::random(32),
            ]);

            // Add Booking Line Item
            BookingItem::firstOrCreate(
                ['booking_id' => $booking->id],
                [
                    'item_type' => $bookingType,
                    'item_name' => "{$biz->name} - " . ucfirst($bookingType) . " Reservation",
                    'quantity' => $booking->number_of_guests ?: 1,
                    'unit_price' => $total / max(1, $booking->number_of_guests ?: 1),
                    'subtotal' => $total,
                    'details' => [
                        'date' => $booking->booking_date?->format('Y-m-d'),
                        'time' => $booking->booking_time ?: '10:00 AM',
                    ],
                ]
            );

            // If Paid, create Payment, PaymentTransaction, Invoice, Commission
            if ($isPaid) {
                $method = match ($index % 3) {
                    0 => Payment::METHOD_KHQR,
                    1 => Payment::METHOD_ABA_PAYWAY,
                    default => Payment::METHOD_CREDIT_CARD,
                };

                $payment = Payment::firstOrCreate(
                    ['booking_id' => $booking->id],
                    [
                        'payment_reference' => 'PAY-' . date('Ymd') . '-' . strtoupper(Str::random(6)),
                        'user_id' => $booking->user_id,
                        'business_id' => $biz->id,
                        'amount' => $total,
                        'currency' => 'USD',
                        'payment_method' => $method,
                        'payment_type' => 'full',
                        'status' => Payment::STATUS_PAID,
                        'provider_tx_id' => 'TXN-' . strtoupper(Str::random(10)),
                        'paid_at' => $booking->confirmed_at ?? now()->subDays(rand(1, 10)),
                    ]
                );

                PaymentTransaction::firstOrCreate(
                    ['payment_id' => $payment->id],
                    [
                        'transaction_type' => 'charge',
                        'amount' => $total,
                        'currency' => 'USD',
                        'status' => 'success',
                        'provider_reference' => $payment->provider_tx_id,
                        'raw_payload' => ['gateway' => $method, 'verified' => true],
                    ]
                );

                Invoice::firstOrCreate(
                    ['booking_id' => $booking->id],
                    [
                        'invoice_number' => 'INV-' . date('Ymd') . '-' . strtoupper(Str::random(5)),
                        'payment_id' => $payment->id,
                        'user_id' => $booking->user_id,
                        'business_id' => $biz->id,
                        'subtotal' => $total,
                        'tax_amount' => 0.00,
                        'discount_amount' => 0.00,
                        'total_amount' => $total,
                        'currency' => 'USD',
                        'status' => 'paid',
                        'issued_date' => $booking->booking_date ?? now(),
                        'paid_at' => $payment->paid_at,
                    ]
                );

                // Commission
                $rate = CommissionSetting::resolveRate($biz);
                $commAmount = round(($total * $rate) / 100, 2);
                $netBiz = round($total - $commAmount, 2);

                CommissionTransaction::firstOrCreate(
                    ['payment_id' => $payment->id],
                    [
                        'booking_id' => $booking->id,
                        'business_id' => $biz->id,
                        'gross_amount' => $total,
                        'commission_rate' => $rate,
                        'commission_amount' => $commAmount,
                        'business_net_amount' => $netBiz,
                        'currency' => 'USD',
                        'status' => 'settled',
                    ]
                );

                // Update Business Balance
                $bal = BusinessBalance::getOrCreate($biz->id);
                $bal->total_earnings += $netBiz;
                $bal->total_commission_paid += $commAmount;
                $bal->available_balance += $netBiz;
                $bal->save();
            }

            // Assign staff/guide/driver
            $assignedStaff = match ($bookingType) {
                Booking::TYPE_TOUR => $createdStaff[BusinessMember::ROLE_TOUR_GUIDE] ?? null,
                Booking::TYPE_TRANSPORT => $createdStaff[BusinessMember::ROLE_DRIVER] ?? null,
                Booking::TYPE_HOTEL => $createdStaff[BusinessMember::ROLE_HOTEL_STAFF] ?? null,
                default => $createdStaff[BusinessMember::ROLE_BUSINESS_MANAGER] ?? null,
            };

            if ($assignedStaff) {
                BookingAssignment::firstOrCreate(
                    [
                        'booking_id' => $booking->id,
                        'assigned_user_id' => $assignedStaff->id,
                    ],
                    [
                        'assigned_by_user_id' => $biz->owner_id,
                        'role' => $bookingType === Booking::TYPE_TOUR ? 'guide' : ($bookingType === Booking::TYPE_TRANSPORT ? 'driver' : 'staff'),
                        'notes' => 'Assigned for guest welcoming & fulfillment.',
                        'status' => $booking->status === Booking::STATUS_COMPLETED ? 'COMPLETED' : 'ASSIGNED',
                        'assigned_at' => now()->subDays(2),
                    ]
                );
            }
        }

        // 5. Sample Refund and Payout
        $firstBiz = Business::first();
        if ($firstBiz) {
            $firstBal = BusinessBalance::getOrCreate($firstBiz->id);

            // Sample Payout
            if ($firstBal->available_balance > 50) {
                $payoutAmount = 45.00;
                Payout::firstOrCreate(
                    ['payout_reference' => 'PO-20261117-DEMO1'],
                    [
                        'business_id' => $firstBiz->id,
                        'requested_by' => $firstBiz->owner_id,
                        'amount' => $payoutAmount,
                        'currency' => 'USD',
                        'payout_method' => 'bakong',
                        'account_name' => $firstBiz->name,
                        'account_number' => 'angkor_business@aba',
                        'bank_name' => 'ABA Bank / Bakong',
                        'status' => Payout::STATUS_COMPLETED,
                        'approved_by' => User::where('role', 'super_admin')->first()?->id,
                        'settlement_reference' => 'BK-SETTLE-889912',
                        'approved_at' => now()->subDay(),
                        'processed_at' => now()->subDay(),
                    ]
                );

                $firstBal->available_balance -= $payoutAmount;
                $firstBal->total_withdrawn += $payoutAmount;
                $firstBal->save();
            }
        }
    }
}

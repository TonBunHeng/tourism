<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\BookingAssignment;
use App\Models\Business;
use App\Models\BusinessMember;
use App\Models\Notification;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class StaffAssignmentService
{
    /**
     * Assign an employee (guide, driver, staff) to a booking.
     */
    public function assignStaff(Booking $booking, User $assignedStaff, User $assignedBy, string $role = 'staff', ?string $notes = null): BookingAssignment
    {
        return DB::transaction(function () use ($booking, $assignedStaff, $assignedBy, $role, $notes) {
            $assignment = BookingAssignment::create([
                'booking_id' => $booking->id,
                'assigned_user_id' => $assignedStaff->id,
                'assigned_by_user_id' => $assignedBy->id,
                'role' => $role,
                'notes' => $notes,
                'status' => BookingAssignment::STATUS_ASSIGNED,
                'assigned_at' => now(),
            ]);

            $booking->transitionOperationalStatus(
                Booking::OP_ASSIGNED,
                $assignedBy->id,
                "Assigned {$role} {$assignedStaff->name} to booking"
            );

            // Notify assigned employee
            Notification::createNotification([
                'user_id' => $assignedStaff->id,
                'type' => 'assignment_created',
                'category' => 'Booking',
                'title' => 'New Service Assignment',
                'description' => "You have been assigned as {$role} for booking #{$booking->booking_reference}.",
                'link' => "/business/bookings",
                'data' => [
                    'assignment_id' => $assignment->id,
                    'booking_id' => $booking->id,
                    'booking_reference' => $booking->booking_reference,
                    'role' => $role,
                ],
            ]);

            AuditLogger::log(
                action: 'staff_assigned',
                entityType: 'Booking',
                entityId: $booking->id,
                description: "Assigned {$assignedStaff->name} ({$role}) to booking {$booking->booking_reference}.",
                newValues: $assignment->toArray(),
                userId: $assignedBy->id
            );

            return $assignment;
        });
    }

    /**
     * Verify customer QR code token during check-in or ticket entry.
     */
    public function verifyQrCode(string $token, User $staffMember): array
    {
        return DB::transaction(function () use ($token, $staffMember) {
            $booking = Booking::with(['business', 'service', 'items', 'user', 'invoices', 'payments'])
                ->where('qr_code_token', $token)
                ->lockForUpdate()
                ->first();

            if (!$booking) {
                return [
                    'valid' => false,
                    'message' => 'Invalid or unrecognized booking QR code.',
                ];
            }

            // Verify staff member is authorized for this business or is platform admin
            $business = $booking->business;
            if (!$staffMember->isAdmin() && !$business->isOwnerOrMember($staffMember)) {
                return [
                    'valid' => false,
                    'message' => 'Unauthorized: You are not assigned as staff for this business.',
                ];
            }

            // Check if already scanned / checked in
            if ($booking->qr_scanned_at !== null && $booking->operational_status === Booking::OP_CHECKED_IN) {
                return [
                    'valid' => false,
                    'already_scanned' => true,
                    'scanned_at' => $booking->qr_scanned_at->toIso8601String(),
                    'scanned_by' => $booking->qrScanner?->name ?? 'Staff',
                    'message' => "Warning: This QR code was already verified and checked in on {$booking->qr_scanned_at->format('M d, Y H:i')}.",
                    'booking' => $booking,
                ];
            }

            // Mark as checked in
            $booking->update([
                'qr_scanned_at' => now(),
                'qr_scanned_by' => $staffMember->id,
                'operational_status' => Booking::OP_CHECKED_IN,
            ]);

            $booking->transitionOperationalStatus(
                Booking::OP_CHECKED_IN,
                $staffMember->id,
                "QR code verified and customer checked in by {$staffMember->name}"
            );

            // Notify traveler
            Notification::createNotification([
                'user_id' => $booking->user_id,
                'type' => 'booking_checked_in',
                'category' => 'Booking',
                'title' => 'Checked In Successfully!',
                'description' => "Welcome to {$business->name}! Your voucher #{$booking->booking_reference} has been verified.",
                'link' => "/bookings",
                'data' => [
                    'booking_id' => $booking->id,
                    'verified_at' => now()->toIso8601String(),
                ],
            ]);

            AuditLogger::log(
                action: 'qr_code_verified',
                entityType: 'Booking',
                entityId: $booking->id,
                description: "Staff {$staffMember->name} verified QR code for booking {$booking->booking_reference}.",
                userId: $staffMember->id
            );

            return [
                'valid' => true,
                'message' => "Voucher verified successfully! {$booking->customer_name} is now checked in.",
                'booking' => $booking,
            ];
        });
    }
}

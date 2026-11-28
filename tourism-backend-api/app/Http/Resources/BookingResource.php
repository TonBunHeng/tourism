<?php

namespace App\Http\Resources;

use App\Traits\NormalizesMediaUrl;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BookingResource extends JsonResource
{
    use NormalizesMediaUrl;

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'booking_reference' => $this->booking_reference,
            'user_id' => $this->user_id,
            'business_id' => $this->business_id,
            'booking_type' => $this->booking_type ?? 'general',
            'service_id' => $this->service_id,
            'service_name' => $this->whenLoaded('service', fn () => $this->service?->name)
                ?? ($this->relationLoaded('items') ? $this->items->first()?->item_name : null),
            'customer_name' => $this->customer_name,
            'customer_email' => $this->customer_email,
            'customer_phone' => $this->customer_phone,
            'pickup_location' => $this->pickup_location,
            'dropoff_location' => $this->dropoff_location,
            'booking_date' => $this->booking_date?->format('Y-m-d'),
            'booking_time' => $this->booking_time,
            'check_in_date' => $this->check_in_date?->format('Y-m-d'),
            'check_out_date' => $this->check_out_date?->format('Y-m-d'),
            'number_of_guests' => (int) $this->number_of_guests,
            'guests_count' => (int) $this->number_of_guests,
            'unit_count' => (int) ($this->unit_count ?? 1),
            'total_price' => (float) $this->total_price,
            'total_amount' => (float) $this->total_price,
            'deposit_amount' => (float) ($this->deposit_amount ?? 0.00),
            'paid_amount' => (float) ($this->paid_amount ?? 0.00),
            'remaining_balance' => (float) ($this->remaining_balance ?? 0.00),
            'currency' => $this->currency ?? 'USD',
            'status' => $this->status,
            'operational_status' => $this->operational_status ?? 'READY',
            'payment_status' => $this->payment_status ?? 'unpaid',
            'special_requests' => $this->special_requests,
            'cancellation_policy' => $this->cancellation_policy ?? 'flexible',
            'refundable_amount' => (float) ($this->refundable_amount ?? 0.00),
            'cancellation_fee' => (float) ($this->cancellation_fee ?? 0.00),
            'qr_code_token' => $this->qr_code_token,
            'qr_scanned_at' => $this->qr_scanned_at?->toIso8601String(),
            'rejection_reason' => $this->rejection_reason,
            'cancellation_reason' => $this->cancellation_reason,
            'confirmed_at' => $this->confirmed_at?->toIso8601String(),
            'cancelled_at' => $this->cancelled_at?->toIso8601String(),
            'completed_at' => $this->completed_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'user' => $this->whenLoaded('user', fn () => $this->user ? [
                'id' => $this->user->id,
                'name' => $this->user->name,
                'email' => $this->user->email,
                'phone' => $this->user->phone,
                'avatar' => $this->normalizeUrl($this->user->avatar),
            ] : null),
            'business' => $this->whenLoaded('business', fn () => $this->business ? [
                'id' => $this->business->id,
                'name' => $this->business->name,
                'slug' => $this->business->slug,
                'owner_id' => $this->business->owner_id,
                'address' => $this->business->address,
                'phone' => $this->business->phone,
                'email' => $this->business->email,
                'cover_image_url' => $this->normalizeUrl($this->business->cover_image_url),
                'rating' => (float) $this->business->rating,
                'province' => $this->business->province ? [
                    'id' => $this->business->province->id,
                    'name' => $this->business->province->name,
                ] : null,
                'category' => $this->business->category ? [
                    'id' => $this->business->category->id,
                    'name' => $this->business->category->name,
                ] : null,
            ] : null),
            'service' => $this->whenLoaded('service', fn () => $this->service ? [
                'id' => $this->service->id,
                'name' => $this->service->name,
                'description' => $this->service->description,
                'price' => (float) $this->service->price,
                'currency' => $this->service->currency,
                'duration_minutes' => $this->service->duration_minutes,
            ] : null),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($item) => [
                'id' => $item->id,
                'item_type' => $item->item_type,
                'item_id' => $item->item_id,
                'item_name' => $item->item_name,
                'quantity' => $item->quantity,
                'unit_price' => (float) $item->unit_price,
                'subtotal' => (float) $item->subtotal,
                'details' => $item->details,
            ])),
            'assignments' => $this->whenLoaded('assignments', fn () => $this->assignments->map(fn ($as) => [
                'id' => $as->id,
                'role' => $as->role,
                'status' => $as->status,
                'assigned_staff' => $as->assignedUser ? [
                    'id' => $as->assignedUser->id,
                    'name' => $as->assignedUser->name,
                    'phone' => $as->assignedUser->phone,
                    'email' => $as->assignedUser->email,
                ] : null,
                'assigned_at' => $as->assigned_at?->toIso8601String(),
            ])),
            'payments' => $this->whenLoaded('payments', fn () => $this->payments->map(fn ($p) => [
                'id' => $p->id,
                'payment_reference' => $p->payment_reference,
                'amount' => (float) $p->amount,
                'currency' => $p->currency,
                'payment_method' => $p->payment_method,
                'status' => $p->status,
                'paid_at' => $p->paid_at?->toIso8601String(),
            ])),
            'invoices' => $this->whenLoaded('invoices', fn () => $this->invoices->map(fn ($inv) => [
                'id' => $inv->id,
                'invoice_number' => $inv->invoice_number,
                'total_amount' => (float) $inv->total_amount,
                'currency' => $inv->currency,
                'status' => $inv->status,
                'issued_date' => $inv->issued_date?->format('Y-m-d'),
                'paid_at' => $inv->paid_at?->toIso8601String(),
            ])),
            'refunds' => $this->whenLoaded('refunds', fn () => $this->refunds->map(fn ($ref) => [
                'id' => $ref->id,
                'refund_reference' => $ref->refund_reference,
                'amount' => (float) $ref->amount,
                'cancellation_fee' => (float) $ref->cancellation_fee,
                'net_refund_amount' => (float) $ref->net_refund_amount,
                'status' => $ref->status,
                'reason' => $ref->reason,
                'processed_at' => $ref->processed_at?->toIso8601String(),
            ])),
        ];
    }
}

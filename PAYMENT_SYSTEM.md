# ABA PayWay Payment System

How AngkorVerses takes payments for bookings through ABA PayWay.

- **Methods:** ABA KHQR (`abapay_khqr`, works with any Cambodian banking app) and credit/debit card (`cards`, ABA hosted 3-D Secure checkout)
- **Currencies:** USD and KHR
- **Code:** framework-independent PHP in `tourism-backend-api/payment/`, UI in `tourism-travel/src/components/payment/`

## Flow

1. The tourist picks KHQR or card and the app calls `POST /api/payments/create`.
2. **KHQR:** the backend asks ABA for a QR code; the app shows it with a 15-minute countdown and polls the status.
   **Card:** the backend builds a signed payload and redirects to ABA's hosted checkout.
3. ABA calls the webhook. The backend does not trust the webhook body alone: it confirms with ABA's `check-transaction-2` API.
4. On success the payment is marked `paid`, the booking is confirmed, and a check-in QR pass is issued.

The **payment QR** (from ABA, used only to pay) is separate from the **check-in QR** (`bookings.qr_code_token`, e.g. `AV-PASS-12-88B12F`, shown at the venue).

## Backend Files (`tourism-backend-api/payment/`)

| File | Role |
|---|---|
| `config.php` | Gateway URLs, sandbox/production mode, merchant settings, `.env` loading, PDO connection |
| `PaymentService.php` | HMAC-SHA512 signing, transaction IDs (max 20 chars), ABA API calls, idempotency, row-locked settlement |
| `PaymentController.php` | Create, status, retry, ownership checks, JSON responses |
| `webhook.php` | ABA callback endpoint (verifies with ABA, then settles the booking) |

A copy is served from `public/payment` (symlink to `../payment` in production).

## Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/payments/config` | Public | Merchant name, methods, currencies, QR lifetime |
| POST | `/api/payments/create` | Bearer | Start a payment: `booking_id`, `payment_method`, `amount`, `currency` |
| GET | `/api/payments/{id}` | Bearer | Payment details (own payments only) |
| GET | `/api/payments/{id}/status` | Bearer | Re-check with ABA and return status and booking |
| POST | `/api/payments/{id}/retry` | Bearer | New transaction with a fresh 15-minute window |
| POST | `/api/payments/webhook` or `/payment/webhook.php` | ABA server | Payment callback |

## `payments` Table

`payment_reference` (unique, max 20 chars), `booking_id`, `user_id`, `business_id`, `amount`, `currency`, `payment_method`, `status` (`pending`, `processing`, `paid`, `failed`, `expired`, `cancelled`), `provider_tx_id`, `provider_response` (JSON), `idempotency_key`, `paid_at`, `expired_at`.

## Security

- **Signature:** `Base64(HMAC-SHA512(fields concatenated, API_KEY))`.
  - `purchase` / `generate-qr` field order: `req_time`, `merchant_id`, `tran_id`, `amount`, `items`, `shipping`, `firstname`, `lastname`, `email`, `phone`, `type`, `payment_option`, `return_url`, `cancel_url`, `continue_success_url`, `return_params`.
  - `check-transaction-2`: `req_time + merchant_id + tran_id`.
- **No card data** is collected or stored by AngkorVerses; card entry happens on ABA's page.
- **Webhooks are verified** server-to-server before any booking is settled, and duplicate callbacks are ignored.

## Configuration (`tourism-backend-api/.env`)

```env
ABA_PAYWAY_ENV=sandbox                     # or production
ABA_PAYWAY_MERCHANT_ID=
ABA_PAYWAY_API_KEY=
ABA_PAYWAY_BASE_URL=https://checkout-sandbox.payway.com.kh
ABA_PAYWAY_MERCHANT_NAME="AngkorVerses Official"
ABA_PAYWAY_MERCHANT_CITY="SIEM REAP"
ABA_PAYWAY_CALLBACK_URL=https://api.yourdomain.com/payment/webhook.php
ABA_PAYWAY_RETURN_URL=https://travel.yourdomain.com/payment/result
ABA_PAYWAY_CANCEL_URL=https://travel.yourdomain.com/bookings
ABA_PAYWAY_CURRENCY=USD
```

## Going Live

1. Link `public/payment` to `../payment`.
2. Put the live ABA merchant ID and API key in the production `.env`.
3. Check that the webhook URL is reachable over HTTPS (an empty POST returns 400).
4. Register the callback URL with your ABA account representative.
5. Build the frontend with `VITE_API_URL` pointing at the production API.

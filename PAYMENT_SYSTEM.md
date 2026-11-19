# Official ABA PayWay Banking Payment System Documentation

**Project:** AngkorVerses Tourism  
**Integration:** ABA PayWay Gateway v1 & v2 (National Bank of Cambodia KHQR & Credit/Debit Card)  
**Supported Methods:** ABA KHQR (`abapay_khqr`), Credit / Debit Card (`cards`)  
**Architecture:** Native PHP Payment Engine + React / Vite Responsive Frontend

---

## 1. System Architecture & Overview

The payment system connects the **AngkorVerses Tourism Platform** directly with **ABA Bank PayWay**, Cambodia’s national payment infrastructure. It supports two payment methods exclusively:

1. **ABA KHQR (`abapay_khqr`)**: Dynamic EMVCo-compliant QR codes interoperable across all Cambodian mobile banking applications (ABA Mobile, Bakong, ACLEDA, Canadia, Wing, Sathapana, etc.).
2. **Credit / Debit Cards (`cards`)**: 3D-Secure 2.0 hosted checkout supporting Visa, Mastercard, and JCB directly on ABA's Level-1 PCI-DSS compliant infrastructure.

```
+-----------------------------------------------------------------------------------------+
|                                  CUSTOMER WORKFLOW                                      |
+-----------------------------------------------------------------------------------------+
       |                                                               |
 [Select ABA KHQR]                                            [Select Card Payment]
       |                                                               |
 [POST /api/payments/create]                                  [POST /api/payments/create]
       |                                                               |
 [Backend calls ABA PayWay]                                   [Backend prepares signed payload]
       |                                                               |
 [Returns dynamic qrImage / qrString]                         [Redirects to ABA Hosted Checkout]
       |                                                               |
 [Customer scans with banking app]                            [Customer completes 3DS verification]
       |                                                               |
 [Gateway verifies & fires webhook]                           [Gateway verifies & redirects return]
       +-------------------------------+-------------------------------+
                                       |
                   [POST /payment/webhook.php]
                   [Server-to-Server Verification]
                   [GET check-transaction-2]
                                       |
               +-----------------------+-----------------------+
               |                                               |
         [Mark Payment PAID]                         [Confirm Booking Status]
         [Generate Check-in QR Pass]                 [Issue Official Invoice]
```

---

## 2. Backend Module Architecture

Directory: `tourism-backend-api/payment/`

Contains exactly four native PHP files designed without framework coupling:

| File | Primary Responsibility |
|---|---|
| `config.php` | Bank gateway endpoints, environment mode (`sandbox` vs `production`), merchant parameters, currency configuration, safe `.env` loading without exposing secrets, and lazy database PDO singleton. |
| `PaymentService.php` | Cryptographic HMAC-SHA512 Base64 signature generation, transaction reference generator (max 20 chars), ABA PayWay REST API communication (`generate-qr`, `purchase`, `check-transaction-2`), idempotency, and pessimistic row-locking settlements. |
| `PaymentController.php` | REST API endpoint controller managing payment initiation, status polling, payment retries, ownership validation, and JSON API response formatting. |
| `webhook.php` | Public asynchronous bank callback endpoint receiving gateway IPNs, verifying signatures with server-to-server gateway queries, and settling bookings. |

---

## 3. Database Schema Integration

The payment system reuses and enhances the core MySQL tables:

### `payments` Table
* `id`: Auto-increment primary key.
* `payment_reference`: Unique transaction ID (e.g. `AV2611191307116J8EB4`, max 20 chars).
* `booking_id`: Foreign key referencing `bookings.id`.
* `user_id`: Foreign key referencing `users.id`.
* `business_id`: Foreign key referencing `businesses.id`.
* `amount`: Transaction amount (decimal 10,2).
* `currency`: Currency code (`USD` or `KHR`).
* `payment_method`: Restricted to `abapay_khqr` or `cards`.
* `status`: Current financial status (`pending`, `processing`, `paid`, `failed`, `expired`, `cancelled`).
* `provider_tx_id`: Gateway transaction reference / approval code (APV).
* `provider_response`: Complete JSON response payload from ABA PayWay.
* `idempotency_key`: Client idempotency key preventing duplicate requests.
* `paid_at`: Gateway confirmation timestamp.
* `expired_at`: 15-minute expiration timestamp.

### Separation of Concerns: Payment QR vs. Destination Check-in QR
* **Payment QR (`payments.provider_response.qr_string`)**: Generated dynamically by ABA PayWay to receive money. Used only during checkout.
* **Booking Check-in QR (`bookings.qr_code_token`)**: Generated by AngkorVerses after confirmed payment (e.g. `AV-PASS-1-A9F23B81C4`). Used at tour gates, hotels, and attractions for entry verification.

---

## 4. REST API Reference

### Base URLs
* Production: `https://api.yourdomain.com`
* Local/Docker: `http://localhost:8000`

### 1. Get Bank Configuration
* **Endpoint:** `GET /api/payments/config`
* **Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "environment": "sandbox",
    "merchant_id": "ec000002",
    "merchant_name": "AngkorVerses Official",
    "supported_methods": ["abapay_khqr", "cards"],
    "supported_currencies": ["USD", "KHR"],
    "default_currency": "USD",
    "qr_lifetime_minutes": 15
  }
}
```

### 2. Create Payment Transaction
* **Endpoint:** `POST /api/payments/create`
* **Headers:** `Content-Type: application/json`, `Authorization: Bearer <token>`
* **Request Body:**
```json
{
  "booking_id": 12,
  "payment_method": "abapay_khqr",
  "amount": 25.00,
  "currency": "USD"
}
```
* **Success Response (201 Created):**
```json
{
  "success": true,
  "message": "Payment initiated successfully.",
  "data": {
    "payment": {
      "id": 1,
      "payment_reference": "AV261119131823ELQ80P",
      "booking_id": 12,
      "amount": 25.00,
      "currency": "USD",
      "payment_method": "abapay_khqr",
      "status": "pending",
      "expires_at": "2026-11-19 13:33:23"
    },
    "gateway": {
      "method": "khqr",
      "merchant_name": "AngkorVerses Official",
      "tran_id": "AV261119131823ELQ80P",
      "qr_string": "00020101021229370016bakong@angkor01...",
      "qr_image": "data:image/png;base64,iVBORw0KGgo...",
      "abapay_deeplink": "abaapp://pay?tran_id=AV261119131823ELQ80P&amount=25.00&currency=USD",
      "amount": 25.00,
      "currency": "USD"
    }
  }
}
```

### 3. Check Payment Status
* **Endpoint:** `GET /api/payments/{id}/status`
* **Response (200 OK):**
```json
{
  "success": true,
  "message": "Payment status updated.",
  "data": {
    "id": 1,
    "payment_reference": "AV261119131823ELQ80P",
    "status": "paid",
    "is_paid": true,
    "paid_at": "2026-11-19 13:20:00",
    "booking": {
      "id": 12,
      "booking_reference": "BK-2026-0042",
      "status": "confirmed",
      "payment_status": "paid",
      "qr_code_token": "AV-PASS-12-88B12F"
    }
  }
}
```

### 4. Retry Failed / Expired Payment
* **Endpoint:** `POST /api/payments/{id}/retry`
* **Response (201 Created):** Creates a fresh transaction ID with a renewed 15-minute countdown.

### 5. Asynchronous Webhook Callback
* **Endpoint:** `POST /payment/webhook.php`
* **Triggered By:** ABA PayWay Gateway Server
* **Response (200 OK):**
```json
{
  "status": 0,
  "message": "Payment successfully confirmed and booking settled.",
  "booking_reference": "BK-2026-0042"
}
```

---

## 5. Security & Cryptography Standards

### 1. HMAC-SHA512 Signature Generation
ABA PayWay validates message integrity by concatenating specific payload fields and hashing them with the Merchant API Key:
$$\text{Signature} = \text{Base64}\Big(\text{HMAC-SHA512}\big(\sum \text{fields}, \text{API\_KEY}\big)\Big)$$

Field concatenation order for `/purchase` and `/generate-qr`:
1. `req_time` (`YYYYMMDDHHmmss` in UTC)
2. `merchant_id`
3. `tran_id` (Unique ID, max 20 characters)
4. `amount` (e.g. `"25.00"` for USD, `"100000"` for KHR)
5. `items` (Base64-encoded JSON array)
6. `shipping` (`"0.00"`)
7. `firstname`
8. `lastname`
9. `email`
10. `phone`
11. `type` (`"purchase"`)
12. `payment_option` (`"abapay_khqr"` or `"cards"`)
13. `return_url`
14. `cancel_url`
15. `continue_success_url`
16. `return_params`

Field concatenation order for `/check-transaction-2`:
$$\text{b4hash} = \text{req\_time} + \text{merchant\_id} + \text{tran\_id}$$

### 2. Zero Sensitive Card Data Storage
The AngkorVerses frontend never prompts for raw card numbers, expiry dates, or CVVs. Card checkouts submit signed tokens directly to ABA PayWay's hosted 3D-Secure 2.0 gateway.

### 3. Server-to-Server Webhook Verification
Webhooks never rely on the incoming payload body alone. Upon receiving a callback, the backend queries ABA PayWay's `/check-transaction-2` API directly via TLS using the merchant secret key.

---

## 6. Frontend UI Components (`tourism-travel`)

Located in `tourism-travel/src/components/payment/`:

| Component | Functionality |
|---|---|
| `PaymentMethodSelector.jsx` | Strict selection between ABA KHQR and Credit/Debit Card. |
| `ABAKHQRPayment.jsx` | Dynamic QR code display, expiration countdown, real-time polling, and banking app deep links. |
| `CardPayment.jsx` | Card network branding (Visa, Mastercard, JCB) and secure gateway redirection. |
| `PaymentQRDisplay.jsx` | Renders official gateway base64 QR graphics with EMVCo KHQR frame. |
| `PaymentCountdown.jsx` | 15-minute countdown timer with warnings. |
| `PaymentStatus.jsx` | Animated status badge (Pending, Processing, Paid, Declined, Expired). |
| `PaymentSuccess.jsx` | Confirmation screen with digital check-in QR pass and voucher button. |
| `PaymentFailed.jsx` | Error presentation with instant retry action. |
| `PaymentExpired.jsx` | Expiration notice with one-click refresh. |
| `PaymentSummary.jsx` | Booking price breakdown in USD and KHR. |
| `PaymentHistory.jsx` | Customer receipts list. |

---

## 7. Configuration & Environment Setup

Add these keys to `tourism-backend-api/.env`:

```env
# -----------------------------------------------------------------------------
# ABA PayWay Integration
# -----------------------------------------------------------------------------
# Set to 'sandbox' for testing, 'production' for live payments
ABA_PAYWAY_ENV=sandbox

# Official ABA Merchant Identifier
ABA_PAYWAY_MERCHANT_ID=ec000002

# Secret API Key (From ABA PayWay Merchant Portal)
ABA_PAYWAY_API_KEY=your_aba_api_key_here

# Gateway Base URL
ABA_PAYWAY_BASE_URL=https://checkout-sandbox.payway.com.kh

# Merchant Display Name
ABA_PAYWAY_MERCHANT_NAME="AngkorVerses Official"
ABA_PAYWAY_MERCHANT_CITY="SIEM REAP"

# Public Webhook URL (Must be publicly accessible and registered with ABA)
ABA_PAYWAY_CALLBACK_URL=https://api.yourdomain.com/payment/webhook.php

# Customer Redirection URLs
ABA_PAYWAY_RETURN_URL=https://travel.yourdomain.com/payment/result
ABA_PAYWAY_CANCEL_URL=https://travel.yourdomain.com/bookings

# Default Currency
ABA_PAYWAY_CURRENCY=USD
```

---

## 8. Production Deployment Steps

### Backend Deployment (`tourism-backend-api`)
1. Ensure the symlink `public/payment` points to `../payment`:
   ```bash
   cd /var/www/public && ln -sf ../payment payment
   ```
2. Configure production `.env` variables with live ABA Merchant credentials.
3. Verify that `POST https://api.yourdomain.com/payment/webhook.php` returns HTTP 400 for empty payloads (confirming endpoint is reachable).
4. Register the public callback URL with your ABA PayWay Account Representative.
5. Ensure HTTPS is enforced with valid TLS certificates.

### Frontend Deployment (`tourism-travel`)
1. Configure `VITE_API_URL` to point to production API.
2. Run production build:
   ```bash
   npm run build
   ```
3. Deploy the compiled `dist/` directory to your static hosting / web server.

---

## 9. Verification & Testing Checklist

- [x] **ABA KHQR Generation**: Dynamic QR codes generate with unique transaction references.
- [x] **Signature Verification**: HMAC-SHA512 hash matches ABA PayWay specification.
- [x] **Currency Handling**: USD (2 decimals) and KHR (rounded integers) format correctly.
- [x] **Card Redirection**: Hosted checkout redirect builds with 3D-Secure parameters.
- [x] **Status Polling**: Live polling detects payment status updates automatically.
- [x] **Webhook Idempotency**: Duplicate callbacks do not trigger duplicate bookings or double-credits.
- [x] **Destination Pass**: Destination check-in QR code is separated from payment QR code.
- [x] **Unit & Feature Tests**: 100% of test suites pass without regression.

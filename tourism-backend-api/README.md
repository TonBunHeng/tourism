# AngkorVerses Backend API

Central Laravel REST API used by the admin portal (`tourism-admin`), the tourist web app (`tourism-travel`) and the Android app.

- **Stack:** Laravel 13, PHP 8.3+, MySQL, Sanctum bearer tokens, Google OAuth (Socialite)
- **Full endpoint reference:** Swagger UI at `http://localhost:8000/api/documentation`
- **Payments:** see [../PAYMENT_SYSTEM.md](../PAYMENT_SYSTEM.md)

## API Groups

| Prefix | Used by | Auth |
|---|---|---|
| `/api/travel/*` | Tourist web + mobile | Public browsing, Sanctum for user actions |
| `/api/business/*` | Business owner hub | `business_owner`, `admin`, `super_admin` |
| `/api/guide/*` | Content editors | `guide_editor`, `admin`, `super_admin` |
| `/api/*` | Admin portal | `admin.role` middleware, some routes Super Admin only |
| `/api/payments/*` | Checkout | Sanctum (webhook is public) |

### Travel API (`/api/travel`)

| Area | Main endpoints |
|---|---|
| Auth | `auth/register`, `auth/login`, `auth/google`, `auth/me`, `auth/profile`, `auth/password`, `auth/avatar`, `auth/logout` |
| Browse | `places`, `businesses` (+ services, hours, gallery, promotions, events, reviews), `provinces`, `categories`, `events`, `tours`, `guides`, `galleries` |
| User content | `reviews`, `favorites` (toggle, visited), `galleries/{id}/comments`, `galleries/{id}/like` |
| Bookings | `bookings` (guest or user), `bookings/{id}/cancel` |
| Trip planner | `trips` CRUD, `duplicate`, `itineraries`, `reorder` |
| Other | `achievements`, `deletion-requests`, `notifications` (+ web push), `settings`, `contact` |
| AI assistant | `ai/chat`, `ai/recommendations`, `ai/itineraries`, `ai/weather`, `ai/currency`, `ai/transport`, `ai/status` (proxies to `aichatbot` on port 8001) |

### Business Owner API (`/api/business`)

- Manage owned businesses (listings start as `pending` until an admin approves).
- `bookings` list, statistics, confirm, reject, complete.
- `reports` with revenue, trends, top services, customer and rating insights; `reports/export` as CSV or JSON.

### Guide / Editor API (`/api/guide`)

Dashboard, plus CRUD for authored `places` (submitted as `Pending`), `events` and `galleries`, and replies to `reviews`.

### Admin API (`/api`)

Dashboard, users, places (approve/reject), businesses (approve/reject/suspend/activate), bookings, tours, guides, events, galleries, reviews (moderate/reply), reports, security alerts and IP blocking, user tracking (with export), settings, uploads. Permanent deletes and the deletion-request queue are Super Admin only.

## Roles

| Role | Portal | Can do |
|---|---|---|
| `super_admin` | Admin | Everything, including permanent deletes and approving deletion requests |
| `admin` | Admin | Moderation, users, businesses, reports, security |
| `guide_editor` | Admin | Places, events, galleries, categories, provinces |
| `business_owner` | Tourist app `/business/dashboard` | Own businesses, bookings, reports |
| `user` | Tourist app | Browse, review, favorites, trips, AI assistant |

Staff accounts use only `tourism-admin`; tourists and business owners use only `tourism-travel`.

## Moderation Workflows

- **Business listings** and **editor-submitted places** start as pending and appear in the `/api/dashboard` queue for an admin to approve or reject.
- **Deletions:** tourists request account deletion via `POST /api/travel/deletion-requests`; admins and editors deleting content also create a request. Only a Super Admin can approve (permanent delete) or reject.

## Response Format

```json
{ "success": true, "message": "...", "data": {}, "meta": { "total": 50, "per_page": 12, "current_page": 1, "last_page": 5 } }
```

Errors return `"success": false` with a `message` and, for validation, an `errors` object.

## Setup

```bash
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate --seed
php artisan serve --host=0.0.0.0 --port=8000   # or: composer run serve
```

Run tests with `php artisan test`. Seeded login accounts are listed in the [root README](../README.md#seeded-accounts).

## Report exports (Phase 4)

Run `php artisan migrate` to create `report_templates` and `report_exports`. Files are
generated synchronously into the private `local` storage disk. PHP must have `zip`,
`xmlwriter`, and `mbstring` enabled. No queue worker or extra spreadsheet package is needed.

- `GET/POST /api/reports/exports`: history and generation; use `kind` (`datasets`,
  `insights`, `audit`), `format` (`xlsx`, `csv`), and `params`, or a `template_id`.
- `GET/DELETE /api/reports/exports/{id}`: inspect or remove a file and its history row.
- `GET /api/reports/exports/{id}/download`: authenticated download.
- `POST /api/reports/exports/{id}/rerun`: generate a new file using stored settings.
- `GET/POST /api/reports/templates`, `PUT/DELETE /api/reports/templates/{id}`: saved settings.

Raw data streams in database batches of 1,000 rows. Excel starts a continuation sheet
after 200,000 data rows; CSV has no application row cap. Workbooks are limited to 250
sheets and generation has a 300-second PHP time budget; an exceeded limit fails the
export instead of offering a partial file. Detailed reports preserve the Analytics
section's intentional top-N lists and summaries. CSV protects text cells against formula
execution and includes a UTF-8 BOM for Khmer text.

Run Laravel's scheduler (`php artisan schedule:work` locally, or `schedule:run` every
minute in deployment). `reports:prune-exports` runs daily at 02:30 in the configured
application timezone, deleting expired files and retaining their history. Downloads
enforce the 30-day expiry even before cleanup runs. Cleanup also marks requests stuck
in processing for more than an hour as failed. To run cleanup manually:

```bash
php artisan reports:prune-exports
```

Regression checks (SQLite in memory and a fake storage disk; no local data changes):

```bash
php artisan test --filter='ReportExportTest|UserTrackingTest|RolePermissionTest'
```

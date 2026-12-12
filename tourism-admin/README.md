# AngkorVerses Admin Portal

React admin dashboard for staff to manage destinations, moderate reviews and businesses, view reports and monitor security.

- **Stack:** React 19, Vite 8, Tailwind CSS 4, React Router 7, Axios, Recharts, Lucide icons
- **Exports:** complete server-generated Excel/CSV through the Export Center; existing browser PDF/Excel tools use jsPDF and SheetJS
- **Runs on:** http://localhost:5174, talks to the backend API on port 8000

## Setup

```bash
# .env
VITE_API_URL=http://localhost:8000/api

npm install
npm run dev       # port 5174
npm run build     # production build
```

For testing from a phone, use your LAN IP in `VITE_API_URL`.

## Access Levels

Route guards live in [src/routes/AppRoutes.jsx](src/routes/AppRoutes.jsx) and [src/routes/ProtectedRoute.jsx](src/routes/ProtectedRoute.jsx).

| Level | Roles | Pages |
|---|---|---|
| All staff | Super Admin, Admin, Content Editor | Dashboard, Places, Bookings, Tours, Guides, Categories, Provinces, Events, Galleries, Ratings (+ analytics), Favorites (+ analytics), Notifications, Profile |
| Privileged | Super Admin, Admin | Businesses, Users, Reports (+ analytics, PDF/Excel export), Security & IP blocking, Live user tracking, Settings |
| Super Admin only | Super Admin | Deletion requests (approve = permanent delete) |

Staff login accounts are listed in the [root README](../README.md#seeded-accounts).

## Export Center (Phase 4)

Open **Reports & Analytics → Export Center** (`/reports/exports`). Choose raw datasets,
detailed report sections, or the audit log, then a period and filters. Excel supports
multiple sheets; CSV supports a single dataset or the audit log. Large raw datasets
continue onto additional Excel sheets instead of stopping at the table's page limit.
Detailed reports export the same summaries and ranked lists shown in Analytics.

Save settings as private or shared templates. Relative periods are resolved when a
template runs. History supports downloading, rerunning, copying settings and deleting
exports. Files expire after 30 days; expired history remains available to rerun.

Dataset and detailed exports require `reports`; audit exports require `tracking`.
Staff see their own files; super admins can see all files. Shared templates can be run
by staff with the relevant permission; only their creator or a super admin can edit
or delete them. The interface supports English, Khmer, and dark mode; workbook headers
are English, and record text retains its original language.

The Users Tracking Excel action uses this service too. The older Reports PDF/Excel
buttons still use browser-loaded rows (up to 5,000 per dataset); tracking PDF is limited
to 1,000 rows. Use Export Center for complete raw data exports.

Backend migration and file-cleanup setup: [backend README](../tourism-backend-api/README.md#report-exports-phase-4).

## Project Layout

```text
src/
├── components/   # common widgets, layout (sidebar, header), modals
├── context/      # AuthContext, SearchContext, ThemeContext
├── i18n/         # English and Khmer strings
├── layouts/      # Main dashboard shell
├── pages/        # one folder per module (places, ratings, reports, security, ...)
├── routes/       # AppRoutes, ProtectedRoute, PublicRoute
└── services/     # api.js (Axios with bearer token and 401 handling)
```

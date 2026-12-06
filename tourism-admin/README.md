# AngkorVerses Admin Portal

React admin dashboard for staff to manage destinations, moderate reviews and businesses, view reports and monitor security.

- **Stack:** React 19, Vite 8, Tailwind CSS 4, React Router 7, Axios, Recharts, Lucide icons
- **Exports:** PDF (jsPDF, autotable, html2canvas) and Excel (SheetJS)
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

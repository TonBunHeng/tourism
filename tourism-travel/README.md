# AngkorVerses Tourist Web App

React web app for tourists to explore Cambodia, plan trips, book and pay, and chat with the AI travel assistant. Business owners also manage their listings here under `/business`.

- **Stack:** React 19, Vite 8, Tailwind CSS 4, React Router 7, Axios, Leaflet (maps), Lucide icons
- **Runs on:** http://localhost:5175
- **Talks to:** backend API (`/api/travel`, port 8000) and the AI chatbot (port 8001)

## Setup

```bash
# .env (see .env.example)
VITE_API_URL=http://localhost:8000/api/travel
VITE_AI_CHAT_URL=http://localhost:8001
VITE_ADMIN_URL=http://localhost:5174
VITE_GOOGLE_CLIENT_ID=            # for Google sign-in

npm install
npm run dev       # port 5175
npm run build     # production build
```

## Main Pages

| Area | Routes |
|---|---|
| Explore | `/`, `/destinations`, `/places`, `/provinces`, `/categories`, `/events`, `/galleries`, `/businesses`, `/tours`, `/tour-packages`, `/guides`, `/smart-map` |
| My account | `/profile`, `/favorites`, `/trips`, `/bookings`, `/notifications`, `/achievements`, `/support` |
| Payments | `/checkout/:bookingId`, `/payments/:id`, `/payment/result` (ABA KHQR and cards, see [PAYMENT_SYSTEM.md](../PAYMENT_SYSTEM.md)) |
| AI assistant | `/ai-chat` |
| Auth | `/login`, `/register`, `/auth/google/callback` |
| Business owner | `/business/dashboard`, `listings`, `bookings`, `availability`, `reviews`, `reports`, `payouts`, `staff`, `notifications`, `profile`, `settings` |

Test accounts are listed in the [root README](../README.md#seeded-accounts).

## Project Layout

```text
src/
├── components/   # booking, business, chat, common, layout, map, payment
├── context/      # AuthContext, AlertContext, SearchContext
├── pages/        # tourist/, business-owner/, auth/, error/
├── routes/       # route definitions and guards
└── services/     # api.js, travelService, aiChatService, authService, businessOwnerService, ...
```

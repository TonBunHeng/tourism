# AngkorVerses Tourism Platform

Full-stack tourism platform for Cambodia: a Laravel REST API, a React admin portal, a React tourist web app, and a FastAPI AI chatbot.

## Services

| Service | Folder | Port | Stack |
|---|---|---|---|
| Backend API | [tourism-backend-api](tourism-backend-api/README.md) | 8000 | Laravel 13, PHP 8.3+, Sanctum, MySQL |
| Admin Portal | [tourism-admin](tourism-admin/README.md) | 5174 | React 19, Vite 8, Tailwind CSS 4 |
| Tourist Web App | [tourism-travel](tourism-travel/README.md) | 5175 | React 19, Vite 8, Tailwind CSS 4 |
| AI Chatbot | `aichatbot` | 8001 | FastAPI, Gemini, RAG over local datasets |
| Database | MySQL | 3306 | Database `tourism_db` |

Payment integration (ABA PayWay KHQR + cards): see [PAYMENT_SYSTEM.md](PAYMENT_SYSTEM.md).

## First-Time Setup

```bash
# MySQL must be running with database tourism_db
brew services start mysql

# Backend API
cd tourism-backend-api
composer install
cp .env.example .env          # set DB_* and AI_CHAT_API_URL=http://127.0.0.1:8001
php artisan key:generate
php artisan storage:link --relative
php artisan migrate --seed

# Frontends
cd ../tourism-admin && npm install
cd ../tourism-travel && npm install

# AI chatbot
cd ../aichatbot
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env          # set GEMINI_API_KEY
```

## Run (one terminal per service)

Start MySQL first with `brew services run mysql` if it is stopped.

```bash
cd tourism-backend-api && composer run serve
cd tourism-admin       && npm run dev -- --host 0.0.0.0 --port 5174
cd tourism-travel      && npm run dev -- --host 0.0.0.0 --port 5175
cd aichatbot           && DEBUG=true .venv/bin/python run.py
```

Both frontends expect Laravel on port `8000`. If the pages load but API calls fail, check `/api/health` and a database-backed endpoint such as `/api/travel/places` at that port.

## URLs

| What | URL |
|---|---|
| Tourist web app | http://localhost:5175 |
| Business owner hub | http://localhost:5175/business/dashboard |
| Admin portal | http://localhost:5174 |
| API health | http://localhost:8000/api/health |
| API docs (Swagger) | http://localhost:8000/api/documentation |
| Chatbot docs | http://localhost:8001/docs |

From a phone on the same Wi-Fi, replace `localhost` with your Mac's IP (`ipconfig getifaddr en0`). Both frontends resolve API URLs from the browser host automatically.

## Seeded Accounts

All passwords are `password123`.

| Role | Email | Portal |
|---|---|---|
| Super Admin | `admin@tourism.gov.kh` | Admin (5174) |
| Admin | `staff.admin@tourism.gov.kh` | Admin (5174) |
| Content Editor (`guide_editor`) | `sopheaktra@tourism.gov.kh` | Admin (5174) |
| Business Owner | `owner@angkor-restaurant.com` | Tourist app `/business/dashboard` |
| Tourist | `vit.vong@example.com` | Tourist app (5175) |

## Useful Commands (in `tourism-backend-api/`)

```bash
php artisan migrate:fresh --seed   # reset and re-seed the database
php artisan optimize:clear         # clear caches
php artisan test                   # run backend tests
```

Chatbot tests: `cd aichatbot && .venv/bin/python -m pytest`

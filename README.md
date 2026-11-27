# AngkorVerses Tourism Portal — Full System

A full-stack tourism management and tourist experience platform for **AngkorVerses — Kingdom of Cambodia**.

The platform consists of a unified Laravel REST API backend, a dedicated React 19 administrative portal, a tourist web application, and a FastAPI RAG AI chatbot microservice.

---

## Component Documentation

- **Backend REST API:** [tourism-backend-api/README.md](tourism-backend-api/README.md) — API reference, RBAC endpoints, database seeders, and moderation workflows.
- **Admin Management Panel:** [tourism-admin/README.md](tourism-admin/README.md) — Administrative dashboards, review moderation, business verification, live user tracking, and security controls.
- **Tourist Web Application:** [tourism-travel/README.md](tourism-travel/README.md) — Tourist exploration, trip planner, business directory, booking system, and AI travel assistant.
- **Payment System Architecture:** [PAYMENT_SYSTEM.md](PAYMENT_SYSTEM.md) — Payment integration and financial workflows.

---

## Project Directory Structure

```text
tourism/
├── README.md                      # Global project documentation & run instructions
├── PAYMENT_SYSTEM.md              # Payment gateway & finance workflow documentation
├── aichatbot/                     # AI Tourism Chatbot Microservice (FastAPI, Python, RAG, Port 8001)
│   ├── .venv/                     # Local Python virtual environment
│   ├── run.py                     # Entrypoint server script
│   ├── app/                       # FastAPI routes, models & RAG orchestrator
│   └── storage/tourism/           # Curated Cambodia tourism datasets & vector storage
├── tourism-backend-api/           # Laravel 13 REST API (PHP 8.4/8.5, Sanctum, MySQL)
├── tourism-admin/                 # Admin Management Web App (React 19, Vite 8, Tailwind CSS v4)
└── tourism-travel/                # Tourist Client Web App (React 19, Vite 8, Tailwind CSS v4)
```

---

## Services & Ports

| Service | Directory | Port | Description |
|---|---|---|---|
| **Backend API** | `tourism-backend-api` | `8000` | Laravel REST API (`php artisan serve`, Sanctum auth, MySQL) |
| **Admin Portal** | `tourism-admin` | `5174` | Admin Management Web App (React 19, Vite, Tailwind CSS v4) |
| **Tourist Portal** | `tourism-travel` | `5175` | Tourist Client Web App (React 19, Vite, Tailwind CSS v4) |
| **AI Chatbot** | `aichatbot` | `8001` | FastAPI + Grounded RAG assistant (`run.py`) |
| **Database** | Local MySQL | `3306` | MySQL database `tourism_db` (`127.0.0.1:3306`) |

---

## First-Time Local Setup

### 1. Database (MySQL)

Ensure local MySQL is running on `127.0.0.1:3306` and database `tourism_db` exists:

```bash
brew services start mysql
```

### 2. Backend API (`tourism-backend-api`)

```bash
cd /Users/bunheng/Desktop/tourism/tourism-backend-api
composer install
# Ensure .env uses DB_CONNECTION=mysql, DB_HOST=127.0.0.1, DB_PORT=3306, DB_DATABASE=tourism_db
# and AI_CHAT_API_URL=http://127.0.0.1:8001
php artisan key:generate
php artisan storage:link --relative
php artisan migrate --seed
```

### 3. Admin Portal (`tourism-admin`)

```bash
cd /Users/bunheng/Desktop/tourism/tourism-admin
npm install
```

### 4. Tourist Web App (`tourism-travel`)

```bash
cd /Users/bunheng/Desktop/tourism/tourism-travel
npm install
```

### 5. AI Chatbot Microservice (`aichatbot`)

```bash
cd /Users/bunheng/Desktop/tourism/aichatbot
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

---

## Run All 4 Services in 4 Terminals

Open 4 separate terminal tabs and run one command per tab:

### Terminal 1 — Backend API (Port `8000`)

```bash
cd /Users/bunheng/Desktop/tourism/tourism-backend-api && php artisan serve --host=0.0.0.0 --port=8000
```

### Terminal 2 — Admin Portal (Port `5174`)

```bash
cd /Users/bunheng/Desktop/tourism/tourism-admin && npm run dev -- --host 0.0.0.0 --port 5174
```

### Terminal 3 — Tourist Web App (Port `5175`)

```bash
cd /Users/bunheng/Desktop/tourism/tourism-travel && npm run dev -- --host 0.0.0.0 --port 5175
```

### Terminal 4 — AI Chatbot (Port `8001`)

```bash
cd /Users/bunheng/Desktop/tourism/aichatbot && DEBUG=true /Users/bunheng/Desktop/tourism/aichatbot/.venv/bin/python run.py
```

---

## Application Access URLs

### Localhost Access (On Host Machine)

- **Tourist Web Application:** http://localhost:5175
- **Business Owner Hub:** http://localhost:5175/business/dashboard
- **Admin Management Panel:** http://localhost:5174
- **Backend API Root:** http://localhost:8000/
- **Backend API Health Check:** http://localhost:8000/api/health
- **AI Chatbot API Docs:** http://localhost:8001/docs
- **AI Chatbot Health Check:** http://localhost:8001/health
- **MySQL Database:** `127.0.0.1:3306` (`tourism_db`, username `root`, empty password)

### Local LAN / Wi-Fi Access (Phones / Other Devices on Same Wi-Fi)

Replace `<YOUR_MAC_IP>` with your current Wi-Fi IP (`ipconfig getifaddr en0`):

- **Tourist Web Application:** `http://<YOUR_MAC_IP>:5175`
- **Business Owner Hub:** `http://<YOUR_MAC_IP>:5175/business/dashboard`
- **Admin Management Panel:** `http://<YOUR_MAC_IP>:5174`
- **Backend API:** `http://<YOUR_MAC_IP>:8000/api`
- **AI Chatbot:** `http://<YOUR_MAC_IP>:8001`

Both frontend apps automatically resolve API and service URLs to match the active browser host across Wi-Fi and LAN networks.

---

## Default Seeded Accounts

All seeded accounts share the default password `password123`:

| Name | Role | Email | Password | Portal |
|---|---|---|---|---|
| **Ton Bunheng** | Super Admin (`super_admin`) | `admin@tourism.gov.kh` | `password123` | Admin Panel (Port `5174`) |
| **Kosal Visal** | Admin (`admin`) | `staff.admin@tourism.gov.kh` | `password123` | Admin Panel (Port `5174`) |
| **Sophal Sopheaktra** | Content Editor / Guide (`guide_editor`) | `sopheaktra@tourism.gov.kh` | `password123` | Admin Panel (Port `5174`) & Guide Portal (`5175`) |
| **Sokha Chanthou** | Business Owner (`business_owner`) | `owner@angkor-restaurant.com` | `password123` | Business Owner Hub (Port `5175/business/dashboard`) |
| **VIT Vong** | Travel User (`user`) | `vit.vong@example.com` | `password123` | Tourist Web App (Port `5175`) |

---

## Useful Artisan & Database Commands

Run commands inside `tourism-backend-api/`:

```bash
# Show database schema and table counts
php artisan db:show

# Reset database and re-seed default data
php artisan migrate:fresh --seed

# Clear Laravel caches
php artisan optimize:clear

# Interactive PHP Tinker
php artisan tinker
```

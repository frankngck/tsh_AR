# TSH Synergy AR — Accounts Receivable Module

A full-stack Accounts Receivable system for TSH Synergy Pte Ltd, built with React + Node.js/Express + MySQL.

---

## Tech Stack

| Layer    | Technology                                      |
|----------|-------------------------------------------------|
| Frontend | React 19, React Router v7, Axios                |
| Backend  | Node.js, Express 5, Sequelize 6                 |
| Database | MySQL 8                                         |
| Auth     | JWT (jsonwebtoken), bcryptjs                    |
| Env      | dotenv                                          |

---

## Project Structure

```
TSH_AR/
├── client/                  # React frontend (Create React App)
│   └── src/
│       ├── api.js           # Axios instance + auth interceptor
│       ├── App.js           # React Router routes
│       ├── components/
│       │   ├── Navbar.js
│       │   └── PrivateRoute.js
│       └── pages/
│           ├── LoginPage.js
│           ├── Dashboard.js
│           ├── CustomerList.js / CustomerForm.js
│           ├── InvoiceList.js / CreateInvoice.js / InvoiceDetail.js
│           ├── RecordPayment.js / PaymentHistory.js
│           └── OutstandingReport.js / AgeingReport.js
├── server/                  # Express backend
│   ├── index.js             # Entry point
│   ├── .env                 # Environment variables
│   ├── models/              # Sequelize models
│   │   ├── index.js         # DB init + associations
│   │   ├── User.js
│   │   ├── Customer.js
│   │   ├── Invoice.js
│   │   ├── InvoiceItem.js
│   │   └── Payment.js
│   ├── middleware/
│   │   └── auth.js          # JWT verification
│   └── routes/
│       ├── auth.js
│       ├── customers.js
│       ├── dashboard.js
│       ├── invoices.js
│       ├── payments.js
│       └── reports.js
└── tsh_ar_schema_v2.sql     # Full database schema
```

---

## Prerequisites

- Node.js 18+
- MySQL 8 running locally (default: root with no password)
- The `tsh_ar` database created and schema applied

---

## Setup

### 1. Database

```sql
mysql -u root < tsh_ar_schema_v2.sql
```

This creates the `tsh_ar` database with all 9 tables and sample data (7 customers, 1 admin user).

### 2. Server

```bash
cd server
npm install
```

Edit `.env` if your MySQL credentials differ:

```
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=
DB_NAME=tsh_ar
JWT_SECRET=tsh_ar_jwt_secret_2026
GST_RATE=0.09
PORT=5000
```

```bash
npm run dev        # development (nodemon)
# or
npm start          # production
```

Server starts on **http://localhost:5000**. Sequelize syncs all models with `alter: true` on startup.

### 3. Client

```bash
cd client
npm install
npm start
```

Client starts on **http://localhost:3000**.

---

## Default Login

| Field    | Value              |
|----------|--------------------|
| Email    | admin@tsh.sg       |
| Password | password123        |

---

## API Endpoints

All endpoints (except `POST /api/auth/login`) require `Authorization: Bearer <token>`.

| Method | Endpoint                     | Description                        |
|--------|------------------------------|------------------------------------|
| POST   | /api/auth/login              | Login, returns JWT                 |
| GET    | /api/dashboard/summary       | Dashboard KPIs and ageing          |
| GET    | /api/customers               | List customers (paginated, search) |
| POST   | /api/customers               | Create customer                    |
| PUT    | /api/customers/:id           | Update customer                    |
| DELETE | /api/customers/:id           | Delete customer (no invoices)      |
| GET    | /api/invoices                | List invoices (paginated, filter)  |
| GET    | /api/invoices/next-number    | Get next invoice number            |
| GET    | /api/invoices/:id            | Invoice detail with line items     |
| POST   | /api/invoices                | Create invoice (transactional)     |
| PUT    | /api/invoices/:id            | Update invoice (DRAFT/SENT only)   |
| DELETE | /api/invoices/:id            | Delete invoice (DRAFT only)        |
| POST   | /api/payments                | Record payment, updates status     |
| GET    | /api/payments                | Payment history with filters       |
| GET    | /api/reports/outstanding     | Outstanding receivables by customer|
| GET    | /api/reports/ageing          | Ageing distribution + trend        |

---

## Features

- **JWT Authentication** — 24-hour tokens, auto-redirect on 401
- **Customer Management** — CRUD with invoice guard on delete
- **Invoice Management** — Auto-numbered (INV-YYYY-NNN), line items, GST @ 9%, DRAFT → SENT → PAID lifecycle
- **Payment Recording** — Bank Transfer / Cheque / GIRO / TT, auto-updates invoice status
- **Payment History** — Filter by customer/method/date, CSV export
- **Reports** — Outstanding receivables by ageing bucket, monthly collection trend, overdue invoice list
- **Dashboard** — Live KPIs: receivables, overdue, MTD collections, active customers

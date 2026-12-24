# Nidaris

[Português](README.pt-BR.md)

<p align="center">
  <img src=".github/assets/banner-nidaris.png" alt="Nidaris: a casa dos seus aluguéis" width="100%">
</p>

**Status:** full stack working: backend (API, authentication, multi-tenancy, migrations, tests, Docker), web dashboard and landing page.

Multi-tenant SaaS for landlords and small property managers to manage properties, clients, contracts, services and notes through a REST API, web dashboard and landing page.

## Screenshots

The interface is in Portuguese, and the data is made up. The first screen shows the rents of the month and what needs attention.

![Home page with the rents of the month](.github/assets/screenshots/home.png)

| Properties by building and type | Services on a board |
|---|---|
| ![Properties by building and type](.github/assets/screenshots/properties.png) | ![Services on a board](.github/assets/screenshots/services.png) |

| Financial reports | Landing page |
|---|---|
| ![Financial reports](.github/assets/screenshots/reports.png) | ![Landing page](.github/assets/screenshots/landing.png) |

## Overview

Nidaris (formerly LocTis) is a project built for independent landlords and small property managers to manage properties, clients and contracts in one place.

Each landlord has an isolated workspace: properties, clients, contracts, services and notes are never shared between accounts.

Every query is scoped to the authenticated landlord's `landlord_id`, and operations that reference other records also verify that those records belong to the same landlord.

The project was developed **backend-first**, with the API and core backend architecture built before integrating the web dashboard.

## How this project was built

### Backend

The **backend was designed and developed by me**, including the API architecture, database models, authentication, multi-tenancy, business rules, migrations, automated tests and Docker environment.

Main technologies:

**FastAPI, PostgreSQL, SQLAlchemy, Alembic, Pydantic, pytest and Docker.**

### Frontend

The dashboard and the landing page are two separate Next.js applications, and the dashboard reads all of its data from the API. The landing page and the sign-in screen use a street of Brazilian house facades. The dashboard keeps the brand colors on a neutral layout built around the rents of the month.

## Goals

This project was built to study concepts used in real backend systems:

* Multi-tenant architecture
* JWT authentication
* Database migrations
* Automated testing
* Dockerized development
* Modular project structure
* Connecting a frontend application to a real API

## Features

### Authentication

* [x] JWT authentication
* [x] Password hashing with bcrypt
* [x] Protected routes
* [x] Landlord registration with email format and password length validation (8 characters to 72 bytes)
* [x] Case-insensitive email
* [x] Limits on login, sign-up and recovery attempts, by account and by network address
* [x] `GET /auth/me`
* [x] Password recovery by email, with a single-use link (needs a Resend account)
* [x] Password change that ends the previous sessions
* [x] Account deletion, with all of its data

### Property Management

* [x] Property CRUD
* [x] Residential and commercial properties
* [x] Custom property fields using JSONB
* [x] Deleting a property also moves its contracts and services to the trash

### Client Management

* [x] Client CRUD
* [x] Optional email and phone
* [x] Duplicate CPF validation per landlord
* [x] Deleting a client also moves its contracts to the trash

### Contract Management

* [x] Contract CRUD
* [x] Contracts by property
* [x] Property ↔ Client relationship
* [x] Rental values and dates
* [x] Cross-tenant ownership validation
* [x] Database constraints for contract dates and values
* [x] No overlapping active contracts for the same property

### Service Management

* [x] Service CRUD
* [x] Services by property
* [x] Services by property and status
* [x] Priority and due date
* [x] Ownership validation when changing the property

### Rent Payments

* [x] Rents of the month calculated from each contract and its due day
* [x] Payments with amount and date, one per contract and month
* [x] Late rents from previous months
* [x] Payment reminder ready to send on WhatsApp
* [x] Property status follows its active contract
* [x] Reminder of the yearly rent adjustment
* [x] Rent receipt to print or send on WhatsApp

### Boards, Archive and Trash

* [x] Boards for properties, clients, contracts and services, with custom columns and drag and drop
* [x] Archive: takes a record out of the lists and keeps its payments in the reports
* [x] Trash: deleting only moves a record there, and restoring brings back what was removed with it
* [x] Actions on several records at once

### Notes

* [x] Notes attached to properties, clients, contracts or services
* [x] Ownership validation
* [x] Hidden while the target record is archived or in the trash, erased with it

### Infrastructure

* [x] PostgreSQL
* [x] Alembic migrations
* [x] Docker / Docker Compose
* [x] Automated tests with pytest
* [x] Pagination and filtering
* [x] Request queue sized to the database connections, so simultaneous access does not stop the API
* [x] Size and time limits for every request

### Frontend

* [x] Authentication connected to the API
* [x] CRUD pages for the main resources
* [x] Search, filters and pagination
* [x] Input masks and validation
* [x] Dashboard using real API data
* [x] Reports on finances, properties, clients, contracts and services, as charts, tables or CSV
* [x] Home page and reports made of blocks that can be moved, resized and hidden
* [x] Search across properties, clients and services
* [x] Excel export (all resources) and import (clients and properties)
* [x] Properties grouped by category, with the units of each condominium together
* [x] Property tax (IPTU) and condominium fees in the monthly charge, by who pays them
* [x] Monthly income tax estimate on rents, based on the Receita Federal table (`backend/app/core/tax.py`, to be reviewed every January)
* [x] Light and dark mode, brightness, text size and animations that can be turned off
* [x] Responsive landing page

## Domain Model

```text
Landlord
│
├── Properties
├── Clients
├── Contracts  (Property ↔ Client)
│   └── Payments  (one per month)
├── Services   (belong to a Property)
└── Notes      (point to any of the above)
```

Every resource belongs to exactly one landlord. This ownership relationship is the foundation of the project's multi-tenant data isolation.

## API

All routes except `/health`, `/auth/register`, `/auth/login`, `/auth/forgot` and `/auth/reset` require:

```http
Authorization: Bearer <token>
```

Interactive documentation:

```text
http://localhost:8000/docs
```

| Resource | Endpoints                                                                                                                                                                                                                                                                                                                 |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth     | `POST /auth/register`, `POST /auth/login`, `POST /auth/forgot`, `POST /auth/reset`, `GET /auth/me`                                                                                                                                                                                                                                                                 |
| Property | `POST /property/register`, `GET /property/get/all`, `GET /property/get/id/{id}`, `GET /property/get/status/{status}`, `PUT /property/update/put/{id}`, `PATCH /property/update/patch/{id}`, `DELETE /property/delete/{id}`                                                                                                |
| Client   | `POST /client/register`, `GET /client/get/all`, `GET /client/get/id/{id}`, `PUT /client/update/put/{id}`, `DELETE /client/delete/{id}`                                                                                                                                                                                    |
| Contract | `POST /contract/register`, `GET /contract/get/all`, `GET /contract/get/id/{id}`, `GET /contract/get/status/{status}`, `GET /contract/get/property/{property_id}`, `PUT /contract/update/put/{id}`, `PATCH /contract/update/patch/{id}`, `POST /contract/renew/{id}`, `DELETE /contract/delete/{id}`                                                    |
| Service  | `POST /service/register`, `GET /service/get/all`, `GET /service/get/id/{id}`, `GET /service/get/status/{status}`, `GET /service/get/property/{property_id}`, `GET /service/get/property/{property_id}/status/{status}`, `PUT /service/update/put/{id}`, `PATCH /service/update/patch/{id}`, `DELETE /service/delete/{id}` |
| Note     | `POST /note/register`, `GET /note/get/all`, `GET /note/get/id/{id}`, `GET /note/get/entity/{entity_type}/{entity_id}`, `PUT /note/update/put/{id}`, `DELETE /note/delete/{id}`                                                                                                                                            |
| Payment  | `POST /payment/register`, `GET /payment/get/all`, `DELETE /payment/delete/{id}`, `POST /payment/register/many`, `POST /payment/undo` |
| Dashboard | `GET /dashboard?month=2026-12-01`, `GET /dashboard/property/{property_id}/rents`, `GET /dashboard/client/{client_id}/rents`, `GET /dashboard/rents?start=2026-01-01&end=2026-12-01` |
| Board    | `GET\|POST /board/columns`, `GET /board/columns/all`, `PUT /board/columns/order`, `PUT\|DELETE /board/columns/{id}`, `POST /board/columns/{id}/sort`, `PATCH /board/{board}/cards`, `PATCH /board/{board}/cards/{id}` |
| Shelf    | `GET\|POST /shelf`, `POST /shelf/restore`, `POST /shelf/purge`, `DELETE /shelf/trash`. Every `DELETE /{entity}/delete/{id}` only moves the record to the trash |
| Account  | `PUT /auth/preferences`, `PUT /auth/password`, `POST /auth/delete` |
| Tax      | `GET /tax?month=2026-12-01` |
| Excel    | `GET /excel/export`, `GET /excel/template`, `POST /excel/import` |

### Pagination

All list endpoints support pagination:

```text
?page=1&limit=24
```

`limit` accepts values between 1 and 100.

Example response:

```json
{
  "items": [],
  "page_atual": 1,
  "page_max": 3,
  "total": 61
}
```

### Filters

List endpoints support resource-specific filters such as status, property, client, type and address.

Filters can be combined with pagination.

## Tech Stack

### Backend

* Python 3
* FastAPI
* SQLAlchemy 2.0
* Pydantic
* PostgreSQL
* Alembic
* Pytest
* Uvicorn

### Frontend

* Next.js
* React
* TypeScript
* Tailwind CSS
* lucide-react

### Infrastructure

* Docker
* Docker Compose

## Project Structure

```text
backend/
├── app/
│   ├── core/
│   │   ├── security.py       # passwords and JWT
│   │   ├── tenant.py         # isolation between landlords
│   │   ├── rent.py           # rents of the month
│   │   ├── tax.py            # income tax estimate
│   │   ├── shelf.py          # archive and trash
│   │   ├── board.py          # board columns and cards
│   │   ├── login_limit.py    # limits on login attempts
│   │   ├── request_queue.py  # queue sized to the database connections
│   │   └── ...
│   ├── models/
│   ├── routes/
│   ├── schemas/
│   ├── database.py
│   └── main.py
├── tests/
├── alembic/
├── demo.py               # sample data for a demo account
├── alembic.ini
├── Dockerfile
└── requirements.txt

frontend/
├── app/
├── components/
└── lib/

landing/
├── app/            # page, metadata and styles
├── content/        # page markup and SVG illustrations
└── public/js/      # scroll-driven scenes
```

## Local Development

### Requirements

* Python 3.12+
* Docker
* Docker Compose

```bash
git clone https://github.com/felipebsa/Nidaris.git
cd Nidaris
```

Copy `.env.example` to `.env` and `backend/.env.example` to `backend/.env`, fill in the values and run:

```bash
docker compose up --build -d
```

The API container applies pending migrations when it starts. The dashboard opens at `http://localhost:3000` and the landing page at `http://localhost:3001`.

To fill a demo account with sample properties, contracts and rents (never in production):

```bash
docker compose exec api python demo.py
```

API:

```text
http://localhost:8000/docs
```

### Frontend

Docker already runs the dashboard. To change its code with live reload, stop that container (`docker compose stop web`) and run:

```bash
cd frontend
npm install
npm run dev
```

Dashboard:

```text
http://localhost:3000
```

### Landing Page

Docker already runs the landing page. To change it with live reload, stop that container (`docker compose stop landing`) and run:

```bash
cd landing
npm install
npm run dev -- -p 3001
```

Landing page:

```text
http://localhost:3001
```

Set `NEXT_PUBLIC_APP_URL` in `landing/` to the dashboard address so that the sign-in and sign-up buttons open it.

## Deployment

The API, the dashboard and the landing page are deployed as three separate services. Deploy them in this order, because each one needs the address of the one before it.

1. Create a PostgreSQL 16 database and copy its connection URL.
2. Deploy the API from `backend/`, using its `Dockerfile`. It applies the migrations on startup and listens on `PORT` (8000 if unset). Use `/health` as the health check.
3. Deploy the dashboard from `frontend/` as a Next.js project.
4. Deploy the landing page from `landing/` as a Next.js project.
5. Set `CORS_ORIGINS` in the API to the dashboard's final address and restart it.

| Service   | Variable              | Value                                                                       |
| --------- | --------------------- | --------------------------------------------------------------------------- |
| API       | `DATABASE_URL`        | Connection URL of the production database                                   |
| API       | `SECRET_KEY`          | New key, at least 32 characters: `python -c "import secrets; print(secrets.token_hex(32))"`         |
| API       | `ALGORITHM`           | `HS256`                                                                     |
| API       | `TOKEN_EXPIRED`       | Session length in minutes                                                   |
| API       | `CORS_ORIGINS`        | Dashboard address, such as `https://app.example.com`, with no trailing slash |
| API       | `RESEND_API_KEY`, `MAIL_FROM`, `APP_URL` | Optional, for password recovery: Resend key, sender on a verified domain and dashboard address |
| API       | `CLIENT_IP_HEADER`    | Only outside Railway: header in which the hosting proxy writes the visitor's address, such as `x-real-ip`. The proxy must discard the value sent by the visitor |
| API       | `ENVIRONMENT`         | Only outside Railway: `production`, which turns off `/docs`                 |
| Dashboard | `NEXT_PUBLIC_API_URL` | API address                                                                 |
| Dashboard | `NEXT_PUBLIC_SITE_URL` | Landing page address, opened by the logo                                    |
| Dashboard | `NEXT_PUBLIC_COOKIE_DOMAIN` | Domain shared with the landing page, such as `example.com`, so that it can greet who is signed in |
| Landing   | `NEXT_PUBLIC_APP_URL` | Dashboard address                                                           |
| Landing   | `NEXT_PUBLIC_SITE_URL` | Landing page address                                                       |

Next.js reads the `NEXT_PUBLIC_` variables during the build, so rebuild after changing them.

## Running the Tests

The tests need their own PostgreSQL database, because they delete and recreate every table. Create an empty one and set its address in `backend/.env.test`:

```text
DATABASE_URL_TEST=postgresql://user:password@localhost:5433/nidaris_test
```

The other variables come from `backend/.env`.

```bash
cd backend
pip install -r requirements-dev.txt
pytest
```

The project currently has **247 tests** covering authentication, sign-up validation, CRUD operations, multi-tenant isolation, business rules, rent payments, taxes, boards, archive and trash, Excel import, pagination and request limits.

Security-related scenarios include:

* cross-tenant read isolation;
* ownership validation on write operations;
* contract date validation;
* ownership validation of related resources.

## Roadmap

* [x] Base project architecture
* [x] Database models
* [x] Authentication
* [x] Multi-tenancy
* [x] CRUD endpoints
* [x] Automated tests
* [x] Docker environment
* [x] Pagination and filtering
* [x] Notes
* [x] Documentation
* [x] Frontend integration
* [x] Landing page
* [x] Payments and received-revenue reports
* [x] Production preparation
* [x] Password recovery
* [x] Archive, trash and boards
* [ ] Email confirmation

## Current Status

The first complete version of Nidaris is working, including:

* JWT authentication
* Multi-tenant data isolation
* Five main resources and notes
* REST API
* PostgreSQL
* Database migrations
* Docker
* Automated tests
* Web dashboard
* Landing page

### Current Limitations

Some features are not part of the current version yet:

* Payments are recorded by hand; there is no bank or Pix integration.
* Reports are calculated in the browser from the full lists.
* Profile editing is not available yet.
* Sign-up checks the email format but does not send a confirmation message.
* The login attempt count is kept in memory, so it resets on restart and is not shared between API instances.
* A contract's status does not change by itself when its end date passes.

### Next Steps

* Event and change history
* Profile editing
* Email confirmation

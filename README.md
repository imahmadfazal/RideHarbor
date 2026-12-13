# RideHarbor

[![build](https://github.com/imahmadfazal/RideHarbor/actions/workflows/build.yml/badge.svg?branch=release/1.0.0)](https://github.com/imahmadfazal/RideHarbor/actions/workflows/build.yml)

RideHarbor is a car rental website for Islamabad. Customers browse the fleet, book a car with
their ID documents, and track their bookings; admins manage cars, bookings and users.
Its **Compare Nearby Prices** feature uses AI to collect the daily prices that nearby rental
companies publish on their websites and shows them next to RideHarbor's, and an **AI Advisor**
recommends the best car for a trip and explains why.

## Features

- Fleet browsing by category (sports, luxury, SUV), search and filters, car detail pages with video and gallery
- Booking with add-ons, renter + guarantor ID upload, confirmation and *My Bookings*
- Sign-in with email/password or Google; customer and admin roles
- Admin panel: dashboard, bookings (approve / cancel), users, fleet, images, media
- **Compare Nearby Prices**: 16 Islamabad companies, distance from your location, model search, pagination, listing detail pages
- **AI price extraction** with an anti-hallucination check (a price is kept only if it is written on the company's page)
- **AI Advisor**: best car for your trip + 2 alternatives, with reasons
- All prices in PKR; dark, light and teal themes

## Screenshots

| Compare Nearby Prices | Listing detail |
|---|---|
| ![Search "civic": every nearby company's Civic price, cheapest first](docs/report-images/compare-search.png) | ![Listing detail with photos, price check and contact buttons](docs/report-images/listing-detail.png) |
| **AI Advisor** | **Admin: Competitor Prices** |
| ![AI Advisor recommendation with reasons](docs/report-images/ai-advisor.png) | ![Admin page with refresh and per-company status](docs/report-images/admin-competitor-prices.png) |

More screenshots: [demo script](docs/demo-script.md) and the user guide.

## Repository layout

| Path | Contents |
|---|---|
| `backend_carRental_Project-main/` | Express 5 + MongoDB API, tests, scripts ([backend README](backend_carRental_Project-main/README.md)) |
| `CarRentalsFrontend-master/` | React 19 + Vite web app |
| `docs/` | Design diagrams, patterns, specifications, test plan, coverage, refactoring report, API docs, user guide |
| `.github/workflows/` | CI (`build.yml`) and release (`release.yml`) pipelines |

## Setup and run (development)

Requirements: **Node.js 20+** and **MongoDB** on `127.0.0.1:27017`.

```bash
# 1. Backend: http://localhost:5000
cd backend_carRental_Project-main
npm install
cp .env.example .env          # set JWT_SECRET; GEMINI_API_KEY optional (free at aistudio.google.com)
npm run seed:cars
npm run seed:companies
npm run compare:import        # demo competitor prices (offline); or: npm run compare:refresh -- --force
npm run dev

# 2. Frontend: http://localhost:5173 (second terminal)
cd CarRentalsFrontend-master
npm install
cp .env.example .env          # VITE_API_URL=http://localhost:5000/api
npm run dev
```

To run a **release package** instead, see [RUNNING.md](RUNNING.md).

## Data storage (persistence)

All data is stored in **MongoDB** (database `car_rental`) and survives restarts:

| Collection | What it stores |
|---|---|
| `users` | accounts (bcrypt-hashed passwords, role) |
| `cars` | RideHarbor fleet (price in PKR/day, photos, quantity, active flag) |
| `bookings` | reservations with a car snapshot, dates, PKR totals, renter / guarantor, status |
| `rentalcompanies` | nearby companies (address, location, phone, website, scrape status) |
| `competitorprices` | AI-extracted, validated prices (model, PKR/day, driver, source URL, photos) |

A **JSON snapshot** of the comparison data (`backend_carRental_Project-main/data/compareSnapshot.json`)
is written with `npm run compare:export` and loaded with `npm run compare:import`. It is a JSON
object `{ exportedAt, companies: [...], prices: [...] }` whose items have exactly the fields
listed for the two collections above.

## Quality

| Command (in `backend_carRental_Project-main`) | What it does |
|---|---|
| `npm test` | 137 unit tests (Node test runner) |
| `npm run test:coverage` | coverage report, fails below 70 % (currently 94.9 % on core logic) |
| `npm run lint` | ESLint static analysis with code-smell rules |
| `npm run lint:duplicates` | duplicated-code check (jscpd) |
| `npm run docs` | generates the API reference into `docs/api/` |

## Documentation

- Design: [architecture, class, sequence and state diagrams](docs/design/README.md)
- [Design patterns](docs/patterns.md) · [Specifications](docs/specifications.md) · [Error handling and logging](docs/error-handling.md) · [Concurrency](docs/concurrency.md)
- [Test plan](docs/test-plan.md) · [Coverage](docs/coverage/README.md) · [Defect log](docs/defects.md)
- [Refactoring report](docs/refactoring-report.md) · [Static analysis reports](docs/quality/)
- [User guide](docs/user-guide.md) · [API reference](docs/api/index.html) · [Changelog](CHANGELOG.md)

## Team

| Name | Roll no. | Contribution |
|---|---|---|
| Ahmad Fazal | 242201 | Development, testing, documentation and release; all commits (GitHub: imahmadfazal) |
| Sufian Saeed | 242287 | |
| Huzaifa Ali | 242277 | |

Course: SE 321 (Software Construction), Fall 2026, Air University Islamabad.

## AI assistance

Parts of this project (including the Compare Nearby Prices feature, tests and documentation)
were written with the help of an AI coding assistant (Claude by Anthropic).

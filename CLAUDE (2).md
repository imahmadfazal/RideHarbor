# CLAUDE.md — RideHarbor: Nearby Rental Price Comparison (AI Feature)

> Read this whole file before doing anything. It is the plan agreed with the project owner.
> The owner is a university student (Air University, E-9 Islamabad). The project will be
> demoed to a teacher. Explain things simply, keep changes clean, and never surprise the
> owner with costs.

---

## 0. Workspace layout

This file sits in a parent folder that contains both projects:

```
RideHarbor/                         ← open THIS folder in VS Code
├── CLAUDE.md                       ← this file
├── backend_carRental_Project-main/ ← Express 5 + MongoDB (Mongoose 9), ES modules
└── CarRentalsFrontend-master/      ← React 19 + Vite 8, React Router 7, Axios, GSAP
```

If the folder names differ, find the two projects and adapt the paths. Don't rename them.

---

## 1. Hard rules (always follow)

1. **Money safety — Google Cloud (the owner is on the Free Trial with a card attached):**
   - The owner must **never click "Upgrade" / "Activate full account"** in Google Cloud.
     Whenever you give Google Cloud setup steps, remind them of this.
   - The Places API key must be **restricted to "Places API (New)" only** (API restrictions).
   - A **daily quota limit** must be set on Places API (New), e.g. 200 requests/day
     (Cloud Console → APIs & Services → Places API (New) → Quotas).
   - Walk the owner through all three steps when the Places key is first set up, and ask
     them to confirm each one is done.
   - In code: Places calls happen **only** from the admin-only refresh action or the
     refresh script, never on every public page load. Results are cached in MongoDB.
2. **API keys live only in the backend `.env`.** Never put any AI or Google key in the
   frontend, in `VITE_*` variables, in git, or in logs. Update `.env.example` with
   placeholder values only.
3. **Currency:** RideHarbor's own car prices **stay in USD**. Do **not** convert the
   site to PKR until the owner explicitly says so. Competitor prices are in PKR. Show
   each in its own currency with clear labels; do not do any automatic conversion.
4. **Don't break existing features.** Don't refactor unrelated code. The issues listed
   in §9 are known; fix them only if the owner asks.
5. **Don't commit or push** unless the owner asks.
6. **New dependencies:** keep them few. Pre-approved: `cheerio`, `express-rate-limit`,
   `robots-parser` (backend). Ask before adding anything else.
7. **Be honest in the UI.** Competitor prices are "as listed on their website", always
   with a source link and a "last updated" time. Never invent a price.
8. Work in the phases in §8. After each phase, stop, summarize what changed in plain
   language, and tell the owner how to test it.

---

## 2. What we're building

### Feature A — "Compare Nearby Prices"
A button on the site → the browser asks for the user's location → the app shows car
rental companies near them (around E-9 Islamabad for the demo) and the daily prices
those companies publish on their websites, all on **one comparison screen**, next to
RideHarbor's own price.

### Feature B — Model search ("Honda Civic")
The user types a car model (e.g. "civic", "prado", "corolla") and sees **every nearby
company that offers that model**, side by side, cheapest first, with distance, rating,
with-driver/self-drive, and Call / WhatsApp buttons.

### How the AI is used
Each company website is different, so instead of writing one scraper per site we:
1. Fetch the company's homepage plus up to 2 likely pricing pages (links whose URL/text
   contains `rent|rate|price|fleet|car|vehicle`), same domain only.
2. Clean the HTML to plain text (cheerio; drop scripts/styles/nav/footer), cap ~15k chars.
   Also read any JSON-LD `offers` / `price` data (some sites have it, e.g. Vaadi Travels).
3. Send the text to an LLM with a strict "extract only what is written" prompt → JSON.
4. Validate, normalize model names, and save to MongoDB.

---

## 3. Research already done (December 2026)

### 3.1 Rental companies near Air University E-9 (from Google Maps)

Air University E-9 is approx **lat 33.7135, lng 73.0258**.

| Name | Area | Lat | Lng | Phone | Google rating |
|---|---|---|---|---|---|
| Al-Sadiq Rent a Car | Paragon Centre, G-9 Markaz | 33.690918 | 73.032402 | +92 51 2851412 | 4.8 (304) |
| EasyRide Rent a Car Islamabad | G-9 Markaz | 33.687913 | 73.032130 | +92 311 0949322 | 5.0 (24) |
| Hassan Rent A Car | Street 2, F-8 Markaz | 33.711577 | 73.039790 | +92 333 5531985 | 4.9 (31) |
| SH Car Rental and Properties | F-8 Markaz | 33.711966 | 73.038341 | +92 314 5679357 | 5.0 (4) |
| Car Book On Rent | F-10 Markaz | 33.693919 | 73.013333 | +92 303 4675848 | — |
| Islamabad Rent a Car | Adnan Plaza, G-10 Markaz | 33.677901 | 73.017005 | +92 333 5935157 | 5.0 (106) |
| RD Motors and Travels | Sardar Arcade, F-11 Markaz | 33.683379 | 72.987313 | +92 334 9555805 | 5.0 (229) |
| Bismillah Rent A Car | F-11 Markaz | 33.684331 | 72.988500 | +92 301 7555675 | 4.9 (145) |
| Hire Rent A Car Islamabad | Centaurs Mall, F-8/4 | 33.707785 | 73.049732 | +92 311 4727119 | 5.0 (54) |
| Signature Rent A Car Islamabad | Al-Rehman Chamber, Blue Area | 33.714814 | 73.067321 | +92 300 5107693 | 5.0 (138) |

Websites for most of these were **not** found; many local shops work by phone/WhatsApp
only. They still appear in results, with a "Call / WhatsApp" button instead of a price.

### 3.2 Islamabad companies that DO publish prices on their websites

These were checked and have readable, plain-text prices (good for AI extraction):

| Company | Website | Notes |
|---|---|---|
| Signature Rent A Car | https://www.signaturesrentacar.com/ (car pages like `/cars/toyota-corolla/`) | Same company as the Blue Area listing above. Corolla PKR 7,000/day with driver (local); Civic listed too. **Best demo site.** |
| Haxn Rent a Car | https://haxnrentacar.com/ | Corolla 5,000, Civic 6,000, BRV 6,000 PKR/day |
| Vaadi Travels | https://vaaditravels.com/rent/rent-car-islamabad | Rates table + JSON-LD offers |
| Pak Tours | https://pak-tours.com/car-rentals/ | With-driver vs self-drive table |
| Al Farooq Rent a Car | https://alfarooqrentacar.com/ | Per-car pages |
| Taiba Rent a Car | https://taibarentacar.pk/ | Per-car pages |
| Sher Brother Pakistan | https://sherbrotherpakistan.com/rent-a-car-islamabad/ | Price tables |

Office coordinates for the companies in this table (except Signature) are **unknown**.
Store them with `location: null` and show "Islamabad (online)" with no distance. Ask the
owner if they want to look up and add addresses later.

Prices change; these numbers are only for sanity-checking the extractor, **not** for
hardcoding.

### 3.3 Local market facts that affect the design
- Most local prices **include a driver**; self-drive is less common → store `withDriver`.
- Some sites list separate **local / outstation** rates → store `rateType`.
- Local fleets are mostly sedans (Corolla, Civic, City), 7-seaters (BR-V), SUVs (Prado,
  Fortuner, Land Cruiser), vans (Hiace/Grand Cabin) and a few luxury cars. Sports cars are
  basically absent. RideHarbor's categories are `sports | luxury | suv`.
- Comparison categories: `sedan | suv | luxury | van | hatchback | 7-seater | sports | other`.
  When the user is browsing a RideHarbor category, map: `suv→suv`, `luxury→luxury`,
  `sports→sports` (and show an "No local companies list sports cars" empty state).

---

## 4. Accounts & keys (free)

| Service | Purpose | Cost | Where |
|---|---|---|---|
| **Google Gemini API** (default) | AI price extraction | Free tier, no card | aistudio.google.com → "Get API key" |
| **Groq** (backup) | AI price extraction | Free tier, no card; over-limit = 429 error, not a charge | console.groq.com |
| **Google Places API (New)** | Find nearby companies + websites | Covered by Google Cloud Free Trial ($300 / 90 days). Follow §1 rule 1. | console.cloud.google.com |

Free-tier AI providers may use the prompts for training. That's acceptable here because
we only send **public website text**. Never send user data (renters, ID cards) to the AI.

### Backend `.env` additions (also add to `.env.example` with placeholders)

```
# AI provider: "gemini" or "groq"
AI_PROVIDER=gemini
GEMINI_API_KEY=
GEMINI_MODEL=            # use a current Gemini "Flash" model; check Google's docs for the name
GROQ_API_KEY=
GROQ_MODEL=              # a current Llama model on Groq; check Groq's docs

# Company source: "static" (hand-made list, default) or "places" (Google Places)
COMPANY_SOURCE=static
GOOGLE_PLACES_API_KEY=
PLACES_SEARCH_RADIUS_M=6000

# Price cache lifetime
PRICE_CACHE_HOURS=24
```

Look up current model names and request formats in the official docs before coding;
don't guess. Make the code work when keys are missing: show a clear message
("AI key not configured") instead of crashing.

---

## 5. Backend design (`backend_carRental_Project-main/`)

Follow the existing MVC style (models / controllers / routes / utils), ES modules,
Express 5 (async errors already go to the error handler).

### 5.1 New models

**`models/RentalCompany.js`**
```
name            String, required
slug            String, unique
area            String              // "G-9 Markaz", "Blue Area", "Islamabad (online)"
location        { lat: Number, lng: Number } | null
phone           String
whatsapp        String              // usually same as phone, digits only for wa.me links
website         String              // "" if none
googlePlaceId   String              // when sourced from Places
rating          Number
ratingCount     Number
source          "static" | "places"
isActive        Boolean, default true
lastScrapedAt   Date
scrapeStatus    "never" | "ok" | "no_website" | "no_prices" | "blocked_by_robots" | "error"
scrapeError     String
timestamps
```

**`models/CompetitorPrice.js`**
```
company         ObjectId → RentalCompany, required
carNameRaw      String              // exactly as written on the site
make            String              // "Honda"
model           String              // "Civic"  (normalized)
variant         String              // "Oriel", "RS", "GLi", "Altis Grande", "" ...
year            Number | null
category        "sedan"|"suv"|"luxury"|"van"|"hatchback"|"7-seater"|"sports"|"other"
pricePerDay     Number, required
currency        String, default "PKR"
withDriver      Boolean | null      // null = site didn't say
rateType        "local"|"outstation"|"daily"|"unknown"
sourceUrl       String, required
extractedAt     Date
```
Index: `{ model: 1 }`, `{ category: 1 }`, `{ company: 1 }`.
When a company is re-scraped, replace that company's old price rows.

### 5.2 New utils / services
- `services/companySource.js` — `getCompanies({ lat, lng })`:
  - `static`: read from DB (seeded by script from §3).
  - `places`: Places API (New) `places:searchNearby`, `includedTypes: ["car_rental"]`,
    circle around lat/lng with `PLACES_SEARCH_RADIUS_M`, field mask limited to what we
    need (id, displayName, formattedAddress, location, rating, userRatingCount,
    nationalPhoneNumber, websiteUri). Upsert into `RentalCompany`.
- `services/siteFetcher.js` — fetch with a 10s timeout, a clear User-Agent
  (`RideHarborStudentProject/1.0`), check **robots.txt** first (`robots-parser`); if
  disallowed, set `scrapeStatus = "blocked_by_robots"` and skip. Max 3 pages per site,
  same domain only. Return cleaned text + JSON-LD blocks.
- `services/aiExtractor.js` — provider switch (Gemini / Groq) behind one function
  `extractPrices({ companyName, url, text })`. Ask for JSON only. Prompt rules:
  - Extract only cars and prices **explicitly written** in the text. Never guess.
  - Return `[]` if no prices are listed.
  - One item per car per rate type; include `withDriver` and `rateType` when stated.
  - Normalize `make`/`model` (e.g. "Corolla GLi" → make Toyota, model Corolla, variant GLi).
- `utils/priceValidation.js` — **anti-hallucination check**: keep an extracted price only
  if that number (allowing "7,000" / "7000" / "7k") actually appears in the source
  text. Also drop prices outside a sane range (e.g. PKR 1,000–500,000/day).
- `utils/normalizeModel.js` — map common spellings/aliases to a canonical model
  ("civic", "Honda Civic Oriel", "civic rs" → model "Civic"; "land cruiser", "LC300",
  "V8" → "Land Cruiser"; "grand cabin" / "hiace" → "Hiace"; etc.). Used both when
  saving and when searching.
- `utils/geo.js` — haversine distance in km.

### 5.3 Routes — `routes/compareRoutes.js`, mounted at `/api/compare`

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/companies?lat=&lng=` | public | Companies sorted by distance (no-location ones last), with scrape status & last updated |
| GET | `/prices?lat=&lng=&category=` | public | Cached prices grouped by company, filtered by category |
| GET | `/search?model=civic&lat=&lng=` | public | All companies' rows for that model, cheapest first, plus distance |
| POST | `/refresh` | **admin only** (`protect, authorize("admin")`) | Re-scrape companies whose cache is older than `PRICE_CACHE_HOURS` (or `?force=true`) |
| GET | `/status` | admin only | Last refresh time, per-company status, which AI provider is configured |

- Public routes **only read from MongoDB**: no live scraping or Places calls.
- Add `express-rate-limit` to `/api/compare` (e.g. 60 req / 15 min per IP; refresh: 5 / hour).
- Validate `lat`/`lng` (numbers, in range). If missing, use E-9 as the default and say so
  in the response (`usedDefaultLocation: true`).
- Also include RideHarbor's own matching cars in the response (from the `Car`
  collection, `isActive: true`), clearly flagged `isRideHarbor: true`, price in **USD**.

### 5.4 Scripts (add npm scripts)
- `scripts/seedCompanies.js` → `npm run seed:companies` — upserts the companies in §3.1 and
  §3.2.
- `scripts/refreshPrices.js` → `npm run compare:refresh` — runs the full scrape + AI
  extraction from the terminal and prints a per-company summary table. **The owner runs
  this the night before the demo.**
- `scripts/exportSnapshot.js` (optional) — dumps current prices to
  `data/compareSnapshot.json` as a backup for demo day if the internet is bad.

---

## 6. Frontend design (`CarRentalsFrontend-master/`)

Match the existing code style: one folder per feature under `src/assets/`, a CSS file per
component, the theme CSS variables in `src/styles/themes.css` (must look right in dark,
light and teal themes), GSAP entrance animations that respect
`prefers-reduced-motion`, and the shared `api` axios instance (`src/utils/api.js`).

### 6.1 New page: `/compare` → `src/assets/ComparePrices/`
- `ComparePricesPage.jsx` (with `Navbar` + `Footer`)
- `LocationButton.jsx` — "📍 Use my location" → `navigator.geolocation.getCurrentPosition`.
  Handle: permission denied, unavailable, timeout → fall back to "Near Air University E-9"
  with a small notice. (Geolocation needs HTTPS or localhost; Vercel is HTTPS.)
- `CategoryTabs` — All / Sedan / SUV / Luxury / Van / 7-Seater.
- `ModelSearchBar.jsx` — text input with suggestions (Corolla, Civic, City, BR-V,
  Prado, Fortuner, Land Cruiser, Hiace) → calls `/api/compare/search`.
- `ComparisonTable.jsx` (desktop) / cards (mobile). Columns:
  Company · Distance · Car · Price/day · With driver? · Rating · Source · Updated · Contact.
  - Cheapest row gets a "Best price" badge.
  - RideHarbor row is pinned and highlighted, price shown as **USD** with a small
    "(USD)" label; competitors show **PKR**. No conversion.
  - Companies without prices show "Price not listed online" + Call / WhatsApp buttons
    (`tel:` and `https://wa.me/<digits>`).
  - Source = external link to the page the price came from (`target="_blank" rel="noopener noreferrer"`).
- Footer disclaimer: "Competitor prices are collected automatically from each company's
  public website using AI and may be out of date. Confirm with the company before booking."
- Loading, empty and error states, like the existing pages (e.g. `MyBookingsPage`).

### 6.2 Entry points
- Add "Compare Prices" to `Navbar`.
- On `Cardetailspage`, add a small "Compare this car nearby" link → `/compare?model=<model>`
  (only when the model plausibly exists locally; otherwise link to the category).
- Route in `App.jsx`: `/compare` is **public** (no login needed).

### 6.3 Admin
- In the admin panel add a "Competitor Prices" page (`/admin/compare`): shows `/status`,
  a "Refresh prices now" button (POST `/refresh`), per-company status (ok / no website /
  no prices / blocked / error) and a toggle to hide a company (`isActive`).

---

## 7. Testing

- Use Node's built-in test runner (`node --test`), no extra dependency. Add
  `"test": "node --test"` to backend `package.json`.
- Unit tests for: `normalizeModel`, `priceValidation` (rejects numbers not in the text),
  `geo` distance, and the price-grouping/sorting logic.
- A manual end-to-end check: seed companies → run `compare:refresh` → open `/compare` →
  search "civic" → verify at least Signature and Haxn appear with their listed prices.
- Run `npm run lint` in the frontend and `npm run build`; fix any new warnings you caused.

---

## 8. Phases (stop and report after each)

1. **Setup**: models, seed script with the §3 data, `.env.example` updates, npm scripts.
   Owner runs `npm run seed:companies`.
2. **Fetching**: `siteFetcher` + robots.txt + text cleaning. A debug script that prints
   cleaned text for one URL so the owner can see it working.
3. **AI extraction**: `aiExtractor` (Gemini first, Groq second), validation, normalization,
   `compare:refresh` script. Test on signaturesrentacar.com and haxnrentacar.com first.
4. **API routes**: `/api/compare/*` with rate limiting and admin-only refresh.
5. **Frontend page**: `/compare` with location, categories, table, contact buttons.
6. **Model search**: search bar + `/search` endpoint + Car Details link.
7. **Admin page**: status + refresh button.
8. **Google Places (optional)**: only after the owner has the key and has confirmed the
   three safety steps in §1. Switch with `COMPANY_SOURCE=places`; keep `static` working.
9. **Demo prep**: run refresh, export snapshot, write a short "How to demo" section in
   the backend README.

---

## 9. Known existing issues (from a full code review). Do NOT fix unless asked

These are for the owner's SCD report ("limitations / future work") and later work:
1. Server trusts client-sent `total` / car `price` in bookings (price tampering).
2. No availability / overbooking check when creating or confirming bookings.
3. No date validation (past dates, return before pickup) on booking page or server.
4. Error handler leaks stack traces unless `NODE_ENV=production`.
5. No rate limiting / security headers on auth routes.
6. JWT stored in localStorage.
7. ID images stored as base64 in MongoDB; `GET /bookings` returns all of them, no pagination.
8. `bookingId` generated client-side, not unique-indexed.
9. `todayDateString()` uses the server's timezone.
10. `migrateToAtlas.js` wipes Atlas collections before copying.
11. No automated tests (the new feature will add the first ones).
12. Stale "No backend yet" comments (BookingIdUpload, BookingConfirmationPage, generateBookingId).
13. Template leftovers: page title "Split Loader Demo", default Vite README, package name
    `my-react-app`, unused `HomePage.Example.jsx`, misspelled folders ("catagory", "cayegory").
14. Newsletter form is a `setTimeout` fake.
15. Duplicated add/edit logic in `AdminCarImagesPage` and `AdminCarsPage`.
16. Frontend has no `.env.example` (`VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID`). (Adding one is fine.)
17. ~157 MB of videos committed in `public/`.

---

## 10. Later (owner will ask separately)
- Convert RideHarbor prices from USD to PKR (**only when the owner says so**).
- An **SCD (Software Construction & Development) report** for the whole project.
- Other AI ideas discussed: natural-language search over RideHarbor's own fleet, an AI
  rental assistant chatbot, AI ID-card verification for admin, AI-written car
  descriptions in the admin car form.

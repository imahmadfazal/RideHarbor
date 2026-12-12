# RideHarbor Backend

Express 5 + MongoDB (Mongoose 9) API for the RideHarbor car rental site, including the
**Compare Nearby Prices** AI feature.

## Run it locally

You need Node.js 20+ and MongoDB running on `127.0.0.1:27017`.

```bash
# backend_carRental_Project-main/
npm install
cp .env.example .env        # then fill in the values (see below)
npm run seed:cars           # only needed on an empty database
npm run seed:companies      # rental companies for the price comparison
npm run dev                 # http://localhost:5000  (or: npm start)

# CarRentalsFrontend-master/
npm install
cp .env.example .env        # VITE_API_URL=http://localhost:5000/api
npm run dev                 # http://localhost:5173
```

Check the API is up: <http://localhost:5000/api/health>

## npm scripts

| Script | What it does |
|---|---|
| `npm run dev` / `npm start` | Start the API (dev restarts on file changes) |
| `npm test` | Unit tests (Node's built-in test runner) |
| `npm run seed:cars` | Upsert RideHarbor's own fleet |
| `npm run seed:companies` | Upsert the nearby rental companies (safe to re-run) |
| `npm run compare:fetch -- <url>` | Show the cleaned text the AI would see for one website (no AI key needed) |
| `npm run compare:refresh` | Scrape + AI-extract prices for companies whose cache is old |
| `npm run compare:refresh -- --force` | Same, for every company |
| `npm run compare:refresh -- --force "--only=signature-rent-a-car,haxn-rent-a-car"` | Just these companies (keep the quotes in PowerShell) |
| `npm run compare:images` | Update car photos only (no AI, no Gemini quota used) |
| `npm run compare:export` | Save all comparison data to `data/compareSnapshot.json` |
| `npm run compare:import` | Load that snapshot back into MongoDB |

## Compare Nearby Prices: how it works

1. `seed:companies` stores 16 Islamabad rental companies (10 near Air University E-9 from
   Google Maps, plus 6 that publish prices online).
2. `compare:refresh` (or **Admin → Competitor Prices → Refresh prices now**) visits each
   company website politely: robots.txt is checked first, at most 3 pages per site, 10 s
   timeout, User-Agent `RideHarborStudentProject/1.0`.
3. The page text is cleaned and sent to an AI (Gemini by default, Groq as a backup) with
   strict "extract only what is written" instructions.
4. **Anti-hallucination check:** a price is saved only if that exact number appears in the
   website text, and only if it is between PKR 1,000 and 500,000/day.
5. Prices are cached in MongoDB. The public `/compare` page only reads that cache; it never
   triggers scraping, AI or Google calls.

RideHarbor prices stay in **USD**; competitor prices are shown in **PKR** as listed. Nothing
is converted.

### API

| Method | Path | Access |
|---|---|---|
| GET | `/api/compare/companies?lat=&lng=` | public |
| GET | `/api/compare/prices?lat=&lng=&category=&page=&limit=` | public (10 cars per page by default, max 50) |
| GET | `/api/compare/search?model=civic&lat=&lng=&page=&limit=` | public (cheapest first, 10 per page) |
| GET | `/api/compare/prices/:id?lat=&lng=` | public (one listing + company, price check, similar listings) |
| POST | `/api/compare/recommend` | public, 10 / 15 min per IP (AI Advisor, see below) |
| POST | `/api/compare/refresh?force=true` | admin |
| GET | `/api/compare/status` | admin |
| PATCH | `/api/compare/companies/:id` `{ "isActive": false }` | admin |

Public routes are limited to 60 requests / 15 min per IP; refresh to 5 / hour. Without
`lat`/`lng`, distances are from Air University E-9 and the response says
`usedDefaultLocation: true`.

### AI Advisor ("which car is best for me, and why?")

On `/compare` the visitor describes the trip: purpose, passengers, budget, driver, car type,
optional model and notes. Then:

1. **Rules** ([utils/recommend.js](utils/recommend.js)) score every saved listing for fit:
   seats, budget, driver, trip type (e.g. SUVs for Murree), distance and Google rating. Listings
   that can't work (too small, over budget, wrong driver type) are removed. The best 8 form
   a shortlist.
2. **The AI** picks the best listing plus up to 2 alternatives from that shortlist and explains
   why in plain English.
3. **Checks:** the AI may only return shortlist ids, and every price it mentions must be a real
   price, the budget, or a difference between them. Otherwise its reason is replaced by the
   rule-based one.
4. **Fallback:** if the AI is unavailable (no key, free limit reached, slow), the rule-based
   pick is shown and labelled "Smart match". AI answers are cached for 30 minutes.

Only the trip needs go to the AI. Emails, phone numbers and links are stripped from the notes.

### Getting a free AI key

- **Gemini (default):** <https://aistudio.google.com> → *Get API key* → put it in `.env` as
  `GEMINI_API_KEY=...`. No card needed.
- **Groq (backup):** <https://console.groq.com> → *API Keys* → `GROQ_API_KEY=...`. No card
  needed; going over the free limit gives a 429 error, never a charge. If **both** keys are
  set, the app switches to the other provider automatically when the first one is busy or out
  of free quota. `AI_PROVIDER` chooses which one is tried first.

Restart the backend after editing `.env`. Keys live **only** in the backend `.env` (which is
git-ignored), never in the frontend.

### Google Places (optional, off by default)

`COMPANY_SOURCE=places` finds companies with Google Places API (New) instead of the
hand-made list. **Before you create the key, you must do these three steps:**

1. **Never click "Upgrade" / "Activate full account"** in Google Cloud. The Free Trial
   then can't charge your card.
2. Restrict the key to **Places API (New)** only (Credentials → your key → API restrictions).
3. Set a **daily quota**, e.g. 200 requests/day (APIs & Services → Places API (New) → Quotas).

Places is only called by the admin refresh, never by public page loads. Switch back with
`COMPANY_SOURCE=static` at any time.

## How to demo

**The night before:**

```bash
npm run seed:companies
npm run compare:refresh -- --force     # prints a summary table per company
npm run compare:export                 # backup in data/compareSnapshot.json
```

Check that the summary shows `ok` for Signature and Haxn. If a site failed, run the
refresh again later; old prices are kept when a website is temporarily down.

**On demo day:**

1. Start MongoDB, the backend (`npm start`) and the frontend (`npm run dev`).
2. If the data is missing (e.g. different laptop), run `npm run compare:import`. It works
   without internet.
3. Open <http://localhost:5173/compare>.
   - Click **📍 Use my location** (allow it in the browser; on refusal it falls back to E-9).
   - Switch categories: *SUV*, *Sedan*, … *Sports* shows "No local companies list sports cars".
   - Search **civic** → every company that lists a Civic, cheapest first, with
     **Best price**, distance, with-driver, source link and Call / WhatsApp buttons.
4. Open a car, e.g. *Toyota Prado* → **Compare this car nearby**.
5. Log in as admin → **Competitor Prices**: AI provider, last refresh, per-company status,
   **Refresh prices now**, and Hide / Show for each company.
6. Point out the safety parts: robots.txt is respected, the anti-hallucination check, the
   source link and "last updated" time on every price, and the disclaimer.

## Tests

```bash
npm test
```

They cover model-name normalization, the anti-hallucination price check, distance
calculation, grouping/sorting/"best price", HTML cleaning and AI-response parsing.

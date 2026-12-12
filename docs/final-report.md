# RideHarbor: Final Project Report

**Course:** SE 321 Software Construction, Fall 2026, Air University Islamabad
**Project:** RideHarbor, a car rental web application with AI-powered price comparison
**Version:** 1.0.0, December 2026

| Team member | Roll no. |
|---|---|
| Ahmad Fazal | 242201 |
| Sufian Saeed | 242287 |
| Huzaifa Ali | 242277 |

---

## 1. Introduction

RideHarbor is a car rental website for Islamabad. Customers browse a fleet of sports, luxury
and SUV cars, book a car with their ID documents and a guarantor, and follow their bookings.
Administrators manage cars, bookings and users.

On top of the booking system we built a feature that makes RideHarbor different from a plain
rental site: **Compare Nearby Prices**. Most local rental companies publish their daily rates
on their own websites, but every site looks different. RideHarbor reads those sites, uses an AI
model to pull out the car names and daily prices, **checks that every price really appears on
the page**, and shows all companies side by side with RideHarbor's own price, sorted by
distance from the customer. An **AI Advisor** then recommends the best car for a trip and
explains why.

This report summarises the design, the patterns we used, how correctness is specified and
tested, how the code was refactored and measured, and how it is built and released.

### 1.1 Scope delivered in v1.0.0

| Area | Features |
|---|---|
| Customer | Fleet by category, search and filters, car detail (video, gallery), booking with add-ons and ID upload, My Bookings, email or Google sign-in |
| Admin | Dashboard (PKR revenue), booking approval, user roles, fleet, images and media management |
| Price comparison | 16 Islamabad companies, distance from the visitor's location, category tabs, model search, 10 results per page, listing detail page, Call / WhatsApp / map links |
| AI | Price extraction from 7 company websites; AI Advisor with validated recommendations |
| Admin (AI) | Refresh competitor prices with live progress, hide / show companies |
| General | All prices in PKR, three colour themes, responsive layout |

<figure class="pair"><img src="report-images/booking-page.png" width="49%" alt="Figure 1. Customer booking page with the PKR price breakdown (left) and the admin dashboard (right)."> <img src="report-images/admin-dashboard.png" width="49%" alt="Figure 1. Customer booking page with the PKR price breakdown (left) and the admin dashboard (right)."><figcaption>Figure 1. Customer booking page with the PKR price breakdown (left) and the admin dashboard (right).</figcaption></figure>

<figure><img src="report-images/compare-search.png" width="74%" alt="Figure 2. Compare Nearby Prices: searching “civic” lists every nearby company’s published Civic price, cheapest first, with distance, driver, rating, source link, update time and Call / WhatsApp buttons."><figcaption>Figure 2. Compare Nearby Prices: searching “civic” lists every nearby company’s published Civic price, cheapest first, with distance, driver, rating, source link, update time and Call / WhatsApp buttons.</figcaption></figure>


### 1.2 Technology

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 8, React Router 7, Axios, GSAP |
| Backend | Node.js 22, Express 5 (ES modules), Mongoose 9 |
| Database | MongoDB |
| AI | Google Gemini API (`gemini-4-hydrogen`), Groq (Llama) as an automatic backup |
| Web reading | cheerio (HTML parsing), robots-parser |
| Quality | Node test runner, c8 coverage, ESLint, jscpd, npm audit, JSDoc |
| CI/CD | GitHub Actions (build + release workflows) |

The course brief allowed any technology; the Java tools it names have direct equivalents here
(JUnit → `node:test`, JaCoCo → c8, Checkstyle/PMD → ESLint, CPD → jscpd, Javadoc → JSDoc,
executable JAR → runnable release package).

---

## 2. Design summary

### 2.1 Architecture

RideHarbor is a two-tier web application. The React client talks to an Express REST API
(`/api/*`) that stores everything in MongoDB.

| Layer | Folder | Responsibility |
|---|---|---|
| View | `src/assets`, `src/admin` | render pages, handle user events |
| Client model state | `src/context` | signed-in user, fleet, theme |
| Routing + cross-cutting | `routes/`, `middleware/` | authentication, roles, rate limits, errors |
| Controller | `controllers/` | validate the request, call services, shape the response |
| Services | `services/` | multi-step workflows with I/O: web, AI, database |
| Domain logic | `utils/` | pure functions: scoring, validation, grouping, distance, pagination |
| Model | `models/` | Mongoose schemas |

<figure><img src="report-images/architecture.png" width="100%" alt="Figure 3. Architecture: React client, Express API layers, MongoDB, and the admin-only connections to competitor websites and the AI."><figcaption>Figure 3. Architecture: React client, Express API layers, MongoDB, and the admin-only connections to competitor websites and the AI.</figcaption></figure>


Two decisions shaped the design:

1. **Public pages only read the database.** Reading competitor websites and calling the AI
   happen only in an admin-triggered refresh or a command-line script. Visitor traffic
   therefore never costs AI quota or money, and pages load quickly.
2. **Nothing from the AI reaches users unchecked.** Every AI answer passes a validation layer:
   prices must be written on the source page, and advisor picks must be real listings.

### 2.2 Domain model

Five MongoDB collections: `users`, `cars`, `bookings`, `rentalcompanies` and
`competitorprices`. A booking stores a *snapshot* of the car, so later fleet edits never change
an existing booking. A `CompetitorPrice` belongs to one `RentalCompany` and records the model,
price (PKR/day), driver, rate type, source URL, photos and extraction time.

### 2.3 Diagrams

The full diagrams are in `docs/design/`. They were drawn from the finished code, so names
match exactly:

- **Class diagram:** entities, the comparison and advisor modules, and the custom exceptions.
- **Sequence diagrams:** booking a car, the admin price refresh, model search, the listing
  detail page and the AI Advisor.
- **State diagrams:** booking status (*pending → confirmed / cancelled*, changed only by an
  admin), company scrape status (*never → fetching → ok / no_prices / error /
  blocked_by_robots / no_website*), the refresh job (*idle ⇄ running*) and car visibility.

<figure class="pair"><img src="report-images/state-booking.png" width="49%" alt="Figure 4. State diagrams: booking status (left) and the price-refresh job (right)."> <img src="report-images/state-refresh-job.png" width="49%" alt="Figure 4. State diagrams: booking status (left) and the price-refresh job (right)."><figcaption>Figure 4. State diagrams: booking status (left) and the price-refresh job (right).</figcaption></figure>

### 2.4 The price comparison pipeline

```
admin clicks "Refresh"  →  for each company with a website:
   robots.txt check → read ≤ 3 pages → clean HTML to text (+ JSON-LD offers, + tagged photos)
   → AI: "extract only prices written in this text" → JSON
   → validate: number must appear in the page, PKR 1,000–500,000
   → normalise model names ("LC300" → Land Cruiser) → replace that company's rows in MongoDB
```

For the Islamabad demo this collected **276 validated prices** from 7 websites. The AI also
"found" prices that were not on the pages (for example a Lamborghini at PKR 800,000 and
invented Prado rates in tests); the validation layer rejected them.

<figure class="pair"><img src="report-images/listing-detail.png" width="49%" alt="Figure 5. Listing detail page with gallery, price check and contact buttons (left); AI Advisor recommendation with reasons (right, rule-based “Smart match” shown, used when the AI does not answer in time)."> <img src="report-images/ai-advisor.png" width="49%" alt="Figure 5. Listing detail page with gallery, price check and contact buttons (left); AI Advisor recommendation with reasons (right, rule-based “Smart match” shown, used when the AI does not answer in time)."><figcaption>Figure 5. Listing detail page with gallery, price check and contact buttons (left); AI Advisor recommendation with reasons (right, rule-based “Smart match” shown, used when the AI does not answer in time).</figcaption></figure>



---

## 3. Design patterns

We documented seven patterns already present in the code, each solving a real problem
(`docs/patterns.md`).

| Pattern | Category | Where | Problem solved |
|---|---|---|---|
| Factory | Creational | `providerSettings()`, `createLogger()` | build a ready AI provider or scoped logger without callers knowing how |
| Singleton (module instance) | Creational | refresh `state`, advice `cache`, `logger` | exactly one refresh job and one cache per server |
| Adapter | Structural | `callGemini()`, `callGroq()` | two vendors with different APIs behind one interface |
| Facade | Structural | `refreshAll()`, `recommend()` | one call hides fetching, AI, validation and saving |
| Strategy | Behavioral | `generateJson()` | choose the AI provider at runtime, fall back when one is busy |
| Chain of Responsibility | Behavioral | Express middleware | rate limit → authenticate → authorise → controller → error handler |
| Observer (MVC) | Behavioral | React Context + `useAuth()`/`useCars()` | views re-render automatically when the model changes |

**MVC:** Mongoose models and the React contexts are the *Model*; React components are the
*View*; Express controllers and the pages' event handlers are the *Controller*. The Observer
link (context subscription) keeps views in sync with the model.

---

## 4. Specifications, exceptions and logging

### 4.1 Design by contract

`utils/contracts.js` provides `requires()` (precondition), `ensures()` (postcondition) and
`invariant()`. A failed check throws `ContractViolationError`. Four critical functions use them:

| Function | Preconditions | Postconditions / invariants |
|---|---|---|
| `paginate` | array input; page and limit integers ≥ 1 | ≤ limit items; 1 ≤ page ≤ totalPages; invariant totalPages ≥ 1 |
| `validateExtractedPrices` | items and pages are arrays | every item kept or rejected; every kept price sane and sourced |
| `rankListings` | array input; limit ≥ 1 | ≤ limit items, sorted by score, one per company + model |
| `requires` / `ensures` / `invariant` | — | specified by their own tests |

Example (`paginate`):

```js
requires(Number.isInteger(page) && page >= 1, "page must be an integer ≥ 1");
...
invariant(totalPages >= 1, "totalPages ≥ 1");
ensures(pageItems.length <= limit, "a page holds at most limit items");
```

### 4.2 Custom exceptions

| Exception | Raised when | Handling |
|---|---|---|
| `ContractViolationError` | a contract fails | HTTP 500 (programming error) |
| `AiNotConfiguredError` | no AI key | HTTP 400 on refresh; advisor falls back to rules |
| `RetryableAiError` | AI busy (429/5xx) or slow | retry with back-off, then switch provider |
| `RobotsBlockedError` | robots.txt forbids reading | company marked `blocked_by_robots` |

No catch block swallows an error silently: each one handles it with a defined fallback and logs
it, converts it to a meaningful HTTP response, or rethrows it with a clearer message. One
failing company never stops a refresh, and if the AI fails the company's old prices are kept.

### 4.3 Logging

All server diagnostics go through `utils/logger.js`, a levelled logger (debug < info < warn <
error, the equivalents of FINE < INFO < WARNING < SEVERE). Lines look like
`2026-12-12T20:39:09Z WARN [advisor] AI recommendation unavailable…`, the level is set with
`LOG_LEVEL`, each module has its own scope, and secrets or personal data are never logged.

---

## 5. Concurrency

The price refresh takes minutes, so it runs as a **background job**: the API answers
`202 Refresh started` immediately and the admin page polls `/api/compare/status` every
4 seconds for live progress, while visitors keep using the site.

| Shared data | Risk | Protection |
|---|---|---|
| refresh job state | two refreshes writing the same companies | atomic check-and-set: `running` is checked and set in one synchronous block (no `await` between), so on Node's event loop exactly one caller wins; `finally` always releases it |
| progress list | a reader sees a half-updated list | `getRefreshState()` returns a copy |
| one company's prices | interleaved delete / insert | companies processed one at a time inside the single job |
| advisor cache | stale advice | synchronous Map access; cleared after each refresh; 30-min expiry |

This is verified by the test `refreshAll_secondCallWhileRunning_isRejectedAndFirstCompletes`.
**Known limitation:** the guard protects one server process; running the CLI refresh at the
same time as the admin refresh is not protected (documented as defect D20).

<figure><img src="report-images/admin-competitor-prices.png" width="74%" alt="Figure 6. Admin → Competitor Prices: AI status, last refresh, refresh controls with live progress, per-company scrape status."><figcaption>Figure 6. Admin → Competitor Prices: AI status, last refresh, refresh controls with live progress, per-company scrape status.</figcaption></figure>


---

## 6. Data persistence

All data lives in MongoDB and survives restarts. The comparison data can also be exported to
and imported from a JSON file (`npm run compare:export` / `compare:import`), whose format is
`{ exportedAt, companies: [...], prices: [...] }`. This is the backup used for an offline demo.

---

## 7. Testing

### 7.1 Strategy

- **137 unit tests** with the Node test runner, named `method_condition_expectedResult`,
  independent of order, running offline in about 3 seconds.
- Network and database are replaced by **test doubles**: a fake `fetch` that answers like
  Gemini, Groq or a company website, and stubbed Mongoose `find()` / `insertMany()`.
- **Black-box** tests come from the requirements (e.g. "an AI price not written on the page is
  dropped"); **white-box** tests cover every branch of the AI client (success, retry on 503,
  fallback to Groq on 429, no retry on a bad key, unknown model, non-JSON error) and of the
  refresh pipeline (success, no website, unreachable, robots-blocked, AI failure, no valid prices).

### 7.2 Test-first evidence

Four modules were developed test-first: the failing test was committed before the code.

| Failing test commit | Implementation commit |
|---|---|
| `test: add failing tests for design-by-contract helpers` | `feat: add design-by-contract helpers` |
| `test: add failing precondition tests for paginate` | `feat: enforce paginate pre/postconditions and invariant` |
| `test: add failing contract tests for validateExtractedPrices` | `feat: enforce contracts in validateExtractedPrices` |
| `test: add failing tests for levelled logger` | `feat: add levelled logger` |

<figure><img src="report-images/test-first.png" width="80%" alt="Figure 7. Git history: each failing-test commit comes before its implementation commit."><figcaption>Figure 7. Git history: each failing-test commit comes before its implementation commit.</figcaption></figure>

### 7.3 Partitions and boundaries (excerpt)

| Input | Valid | Invalid | Boundaries tested |
|---|---|---|---|
| price (PKR/day) | 1,000–500,000 | below / above, NaN | 999, 1,000, 500,000, 500,001 |
| passengers | 1–30 or empty | 0, 31, 2.5 | 0, 1, 30, 31 |
| budget vs price | ≤ budget; ≤ 115 % (penalised) | > 115 % (excluded) | 10,000 / 11,500 / 11,501 |
| latitude | −90…90 | out of range, text | 90, 90.0001, −90 |
| page size | 1–50 | < 1, > 50 | 1, 50, 51 |

### 7.4 Coverage

Measured with c8 over **all** core-logic files (`utils/`, `services/`), including files no test
touches:

| Lines | Branches | Functions | `utils/` | `services/` |
|---|---|---|---|---|
| **94.9 %** | 85.1 % | 97.6 % | 99.5 % | 90.7 % |

The CI build fails if line coverage drops below 70 %.

<figure class="pair"><img src="report-images/coverage.png" width="49%" alt="Figure 8. c8 coverage report for the core logic (left) and the full suite of 137 tests passing (right)."> <img src="report-images/tests-passing.png" width="49%" alt="Figure 8. c8 coverage report for the core logic (left) and the full suite of 137 tests passing (right)."><figcaption>Figure 8. c8 coverage report for the core logic (left) and the full suite of 137 tests passing (right).</figcaption></figure>



### 7.5 Defects

The defect log (`docs/defects.md`) records 10 defects found and fixed, with severity and how
they were found, and 12 open known issues. Examples: the AI model timing out under load (fixed
by switching model and adding retry), car photos matched to the wrong model (caught by a unit
test), and a logger name clash that would have crashed the refresh on errors (caught in code
review, then covered by tests).

---

## 8. Refactoring and code quality

After the feature freeze we ran static analysis, saved the results as the *before* evidence,
and fixed seven smells, one commit each, with the tests green before and after every step.
Three extra safeguards proved behaviour did not change:

1. a **golden-master test** fingerprinting 189,000 scoring results from the original code;
2. **18 real API responses** saved before the first refactoring and compared byte-for-byte
   after each one (identical every time);
3. new tests for `refreshCompany`'s success path before it was refactored.

<figure><img src="report-images/golden-master.png" width="72%" alt="Figure 9. The golden-master test: 189,000 scoring results identical after refactoring."><figcaption>Figure 9. The golden-master test: 189,000 scoring results identical after refactoring.</figcaption></figure>

| Smell | Location | Technique |
|---|---|---|
| Long method + magic numbers | `scoreListing` (76 lines) | Extract Method into 9 scorers; named `SCORE` constants |
| Long method | `recommend` (74 lines) | Extract Method (load, ask AI, fall back, build result) |
| Long method | `refreshCompany` (67 lines) | Extract Method (read site, ask AI, map rows, save) |
| Duplicated code | three rate limiters | factory `perIpLimit()`, plus the non-deprecated import |
| Duplicated code | auth middleware token check | `isBearer()`, `userFromBearer()` |
| Duplicated code | comparison controller set-up | `comparisonContext()` |
| Duplicated code | fleet queries | `listFleet()` + `FLEET_ORDER` |

| Metric | Before | After |
|---|---|---|
| ESLint errors | 1 | 0 |
| ESLint code-smell warnings | 36 | 30 |
| Longest method | 76 lines | 60 lines |
| Duplicated blocks | 3 | 0 |
| Core-logic line coverage | 89.4 % | 92.6 % (94.9 % at release) |

Fourteen dependency advisories (npm audit) remain: fixing them means upgrading libraries, which
is a behaviour-affecting change and is planned separately.

---

## 9. Continuous integration and release

- **CI** (`.github/workflows/build.yml`) runs on every push and pull request: backend lint (errors
  fail the build), the full test suite with the 70 % coverage gate, and the frontend
  production build.
- **Release** (`.github/workflows/release.yml`) runs when a `v*.*.*` tag is pushed: it tests
  again, builds the frontend, assembles `rideharbor-vX.Y.Z.zip` (backend + pre-built
  frontend + run guide + changelog) and publishes a GitHub Release with the notes.
- **Versioning:** semantic versioning; first stable release `v1.0.0`; changes in `CHANGELOG.md`.
- **Branching:** work was done on feature branches (`ci/…`, `docs/…`, `feat/…`, `test/…`,
  `refactor/…`, `chore/…`) with commit messages using `feat:`, `fix:`, `test:`, `refactor:` and `docs:`,
  pushed to a private GitHub repository; `release/1.0.0` holds the released code.
- **Evidence:** the build workflow passed on GitHub (both jobs green), and pushing the tag `v1.0.0`
  made the release workflow test, package and publish **GitHub Release v1.0.0** with
  `rideharbor-v1.0.0.zip` (Figure 10). The package was also installed fresh and run successfully.

<figure class="pair"><img src="report-images/ci-github-actions.png" width="49%" alt="Figure 10. GitHub Actions build run on GitHub, both jobs passed (left); GitHub Release v1.0.0 published by the release workflow (right)."> <img src="report-images/github-release.png" width="49%" alt="Figure 10. GitHub Actions build run on GitHub, both jobs passed (left); GitHub Release v1.0.0 published by the release workflow (right)."><figcaption>Figure 10. GitHub Actions build run on GitHub, both jobs passed (left); GitHub Release v1.0.0 published by the release workflow (right).</figcaption></figure>


---

## 10. Known limitations

- The booking API trusts the client-sent total and has no overbooking or date validation (D11–D13).
- Stack traces in non-production error responses; JWT stored in `localStorage` (D14, D16).
- Pending dependency updates for security advisories (D22).
- The comparison covers one area (Islamabad); other cities need the optional Google Places
  mode, which is implemented but switched off for cost reasons.
- Free-tier AI quota is limited; the advisor falls back to its rule-based pick when it runs out.

---

## 11. Lessons learned

1. **Never trust model output by default.** The AI regularly produced plausible prices that
   were not on the page. A simple, deterministic check (the number must appear in the
   source text) turned an unreliable component into a trustworthy one.
2. **Tests make refactoring safe and fast.** With a golden master and saved API responses,
   long functions could be split confidently. Without tests, the same changes would have been
   guesswork.
3. **Test the error paths, not just the happy path.** The most serious bug we found (a
   name clash that would crash the refresh only when a website failed) was invisible to every
   happy-path test.
4. **Free tiers and rate limits are design constraints.** Hitting the AI quota during testing
   led to caching, a no-AI photo update script, provider fallback and a rule-based fallback.
5. **Keep expensive work away from user requests.** Doing scraping and AI only in a background
   admin job kept pages fast and costs predictable.
6. **Measure before claiming improvement.** Saving the "before" reports first made the
   refactoring results concrete instead of opinions.

---

## 12. Repository guide

| Item | Location |
|---|---|
| Source code | `backend_carRental_Project-main/`, `CarRentalsFrontend-master/` |
| Design diagrams | `docs/design/` |
| Patterns, specifications, error handling, concurrency | `docs/patterns.md`, `docs/specifications.md`, `docs/error-handling.md`, `docs/concurrency.md` |
| Tests, test plan, coverage, defects | `backend_carRental_Project-main/tests/`, `docs/test-plan.md`, `docs/coverage/`, `docs/defects.md` |
| Static analysis, refactoring | `docs/quality/`, `docs/refactoring-report.md` |
| CI / release | `.github/workflows/`, `CHANGELOG.md`, `RUNNING.md` |
| User guide, API reference | `docs/user-guide.md`, `docs/api/` |

*Development tools included an AI coding assistant (Claude by Anthropic), as noted in the README.*

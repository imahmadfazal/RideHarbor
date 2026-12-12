# Code smells and refactoring report

All refactorings were done **after** the feature freeze, on the `refactor/code-smells` branch,
one smell per commit, with the full test suite green before and after every step.

## How behaviour was proven unchanged

1. **Unit tests** (132 → 135) ran after every step.
2. **Golden master** for the scoring logic: `scoreListing_189000Combinations_matchOriginalImplementation`
   fingerprints 189,000 results from the original code; it still matches after the refactoring.
3. **API snapshots**: 18 real HTTP responses (`/cars`, `/cars/admin/all`, `/auth/me` with
   valid / invalid / missing token, `/compare/*`, status, error cases) were saved before the
   first refactoring and compared byte-for-byte after each step: **identical every time**.
4. Before refactoring `refreshCompany`, tests were added for its success path (it had none).

## Tools ("before" and "after" reports in [quality/](quality/))

| Purpose | Tool | Java equivalent |
|---|---|---|
| Style, bugs and code-smell rules (method > 30 lines, complexity > 10, > 4 params, nesting > 4) | ESLint ([eslint.config.js](../backend_carRental_Project-main/eslint.config.js)) | Checkstyle + PMD |
| Duplicated code (≥ 4 lines / 30 tokens) | jscpd | PMD CPD |
| Known vulnerabilities in dependencies | npm audit | SpotBugs / OWASP check |
| Coverage | c8 | JaCoCo |

Run them with `npm run lint`, `npm run lint:duplicates`, `npm audit`, `npm run test:coverage`
in `backend_carRental_Project-main`.

## Metrics

| Metric | Before | After |
|---|---|---|
| ESLint errors | 1 | **0** |
| ESLint code-smell warnings | 36 | **30** |
| — methods over 30 lines | 15 | **11** |
| — functions with complexity > 10 | 18 | **16** |
| Longest method (lines) | 76 (`scoreListing`) | **60** (`syncCompaniesFromPlaces`) |
| Duplicated code blocks | 3 (15 lines) | **0** |
| Dependency advisories (npm audit) | 14 | 14 — not a refactoring; needs a dependency update, see below |
| Line coverage, core logic | 89.4 % | **92.6 %** |
| Unit tests | 109 | **135** |

## Smells and the refactorings applied

### 1. Long method + magic numbers — `scoreListing` ([utils/recommend.js](../backend_carRental_Project-main/utils/recommend.js))

**Problem:** 76 lines, complexity above 30, scoring nine different factors in one function, with
unexplained numbers (`3`, `15`, `10`, `1.15`, `25`, `8`, `4.8`…).
**Techniques:** *Extract Method* (one scorer per factor) and *Replace Magic Number with Symbolic Constant*.

Before:
```js
if (prefs.budget) {
    if (listing.pricePerDay > prefs.budget * 1.15) return null;
    if (listing.pricePerDay <= prefs.budget) {
        const saving = prefs.budget - listing.pricePerDay;
        score += 15 + (saving / prefs.budget) * 10;
        ...
// ...60 more lines of driver, passengers, purpose, model, distance, rating rules
```
After:
```js
export const SCORE = { BUDGET_TOLERANCE: 1.15, WITHIN_BUDGET: 15, BUDGET_SAVING_MAX: 10, MODEL_MATCH: 25, ... };

const SCORERS = [scoreCategory, scoreDriver, scorePassengers, scoreBudget, scorePurpose,
                 scoreModel, scoreDistance, scoreRating, scorePhoto];

export function scoreListing(listing, prefs, priceRange) {
    const reasons = [];
    let score = 0;
    for (const scorer of SCORERS) {
        const points = scorer(listing, prefs, reasons, priceRange);
        if (points === null) return null; // listing ruled out
        score += points;
    }
    return { score: Math.round(score * 10) / 10, reasons };
}
```
Commit: `refactor: split scoreListing into scorers and name its magic numbers`

### 2. Long method — `recommend` ([services/recommender.js](../backend_carRental_Project-main/services/recommender.js))

**Problem:** 74 lines mixing data loading, caching, the AI call, the fallback and response building.
**Technique:** *Extract Method* → `loadData`, `cacheKeyFor`, `noMatchResult`, `askAi`,
`ruleBasedAnswer`, `rideHarborAlternatives`; user-facing notes became named constants.

After (the whole function now reads as the flow):
```js
const { companies, prices, cars } = await loadData();
...
const { answer: aiAnswer, aiNote } = await askAi(ai, prefs, shortlist);
const answer = aiAnswer || ruleBasedAnswer(shortlist);
```
Commit: `refactor: split recommend() into named steps`

### 3. Long method — `refreshCompany` ([services/priceRefresher.js](../backend_carRental_Project-main/services/priceRefresher.js))

**Problem:** 67 lines: reading the site, calling the AI, mapping rows and saving, each with its own
error handling. **Technique:** *Extract Method* → `readWebsite`, `readPricesWithAi`,
`toPriceRow`, `replacePrices`. Tests for the success, no-prices and robots paths were added first.

After:
```js
const { site, failedStatus, error: fetchError } = await readWebsite(company);
if (!site) return { ...summary, status: failedStatus, error: fetchError };
const { candidates, error: aiError } = await readPricesWithAi(company, site);
if (!candidates) return { ...summary, status: "error", error: aiError };
const { kept, rejected } = validateExtractedPrices(candidates, pagesForValidation(site));
const rows = dedupe(kept.map((item) => toPriceRow(item, company, site.pages, extractedAt)));
await replacePrices(company, rows);
```
Commit: `refactor: split refreshCompany into read, extract and save steps`

### 4. Duplicated code — rate limiters ([routes/compareRoutes.js](../backend_carRental_Project-main/routes/compareRoutes.js))

**Problem:** three copies of the same 7-line `rateLimit({...})` block, using a deprecated default
import (warning at every start-up). **Technique:** *Extract Method* (small factory).

Before:
```js
import rateLimit from "express-rate-limit";
const publicLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: "draft-8",
    legacyHeaders: false, message: { message: "Too many requests..." } });
// ...the same block twice more
```
After:
```js
import { rateLimit } from "express-rate-limit";
function perIpLimit(minutes, limit, message) { return rateLimit({ windowMs: minutes * MINUTE_MS, limit, ... }); }
const publicLimiter = perIpLimit(15, 60, "Too many requests. Please wait a few minutes and try again.");
```
Commit: `refactor: build rate limiters with one factory and named import`

### 5. Duplicated code — bearer-token check ([middleware/authMiddleware.js](../backend_carRental_Project-main/middleware/authMiddleware.js))

**Problem:** `protect` and `attachUserIfPresent` both split the header, verified the JWT and
loaded the user (found by jscpd). **Technique:** *Extract Method* → `isBearer`, `userFromBearer`.

Before (in both functions):
```js
const token = header.split(" ")[1];
const decoded = jwt.verify(token, process.env.JWT_SECRET);
const user = await User.findById(decoded.id);
```
After:
```js
const user = await userFromBearer(header);
```
Commit: `refactor: extract shared bearer-token check in auth middleware`

### 6. Duplicated code — comparison set-up ([controllers/compareController.js](../backend_carRental_Project-main/controllers/compareController.js))

**Problem:** four handlers repeated "read location, load active companies, collect ids" (found by
jscpd). **Technique:** *Extract Method* → `comparisonContext(query)`.
```js
const { origin, meta, companies, companyIds } = await comparisonContext(req.query);
```
Commit: `refactor: extract shared comparison context in compareController`

### 7. Duplicated code — fleet query ([controllers/carController.js](../backend_carRental_Project-main/controllers/carController.js))

**Problem:** `getCars` and `getAllCarsAdmin` repeated the same query, sort and availability step
(found by jscpd). **Technique:** *Extract Method* + named sort constant.
```js
const FLEET_ORDER = { category: 1, order: 1, createdAt: 1 };
async function listFleet(filter) { return attachAvailability(await Car.find(filter).sort(FLEET_ORDER).lean()); }
export async function getCars(req, res) { res.json({ cars: await listFleet({ isActive: true }) }); }
```
Commit: `refactor: extract shared fleet query in carController`

## Not changed (and why)

- **Dependency advisories (14, including mongoose / MongoDB driver):** fixing them means upgrading
  library versions (`npm audit fix`), which is a behaviour-affecting change, not a refactoring.
  Planned as a separate, tested update.
- **Remaining long / complex functions** (`syncCompaniesFromPlaces`, `validateCarPayload`,
  `validateBookingPayload`, `fetchSite`, `extractImages`): `syncCompaniesFromPlaces` calls the
  paid Google Places API and cannot be verified without a key; the two validators belong to the
  original booking/fleet code, which has no tests yet. Refactoring them safely needs tests first.
- **Frontend lint errors (12, pre-existing):** mostly React `setState`-in-effect patterns. Fixing them
  changes rendering behaviour and needs UI tests first.

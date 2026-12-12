# Test plan

## Scope and tools

| Item | Choice |
|---|---|
| Unit test framework | Node.js built-in test runner (`node:test` + `node:assert/strict`), the JUnit equivalent |
| Location | `backend_carRental_Project-main/tests/*.test.js` (one file per module) |
| Coverage | c8, `npm run test:coverage` → 92.9 % lines on core logic; the build fails below 70 % ([coverage/README.md](coverage/README.md)) |
| Run | `cd backend_carRental_Project-main && npm test` (also runs in CI on every push / PR) |
| Naming | `method_condition_expectedResult`, e.g. `paginate_pageBelowOne_throwsPreconditionViolation` |
| Independence | No shared mutable state between tests; `beforeEach`/`afterEach` reset env vars, fakes and caches, so tests pass in any order |

**Suite size:** 135 tests, about 3 s, all offline.

**What is tested automatically:** all domain logic in `utils/` and the services in
`services/`. Network and database are replaced by **test doubles** (a fake `fetch`, stubbed
Mongoose `find()`), so the suite runs offline in about 3 seconds.

**Not automated (checked manually, see below):** the React GUI and full HTTP + MongoDB
round trips.

## Test-first evidence

For these modules the failing test was committed **before** the code that makes it pass:

| # | Failing test commit | Implementation commit | Module |
|---|---|---|---|
| 1 | `test: add failing tests for design-by-contract helpers` | `feat: add design-by-contract helpers (requires/ensures/invariant)` | `utils/contracts.js` |
| 2 | `test: add failing precondition tests for paginate` | `feat: enforce paginate pre/postconditions and invariant` | `utils/compareGrouping.js` |
| 3 | `test: add failing contract tests for validateExtractedPrices` | `feat: enforce contracts in validateExtractedPrices` | `utils/priceValidation.js` |
| 4 | `test: add failing tests for levelled logger` | `feat: add levelled logger (debug/info/warn/error)` | `utils/logger.js` |

See them with `git log --oneline --reverse`.

## Partitions and boundary values

| Function / input | Valid partition | Invalid partition | Boundary values tested |
|---|---|---|---|
| `paginate` — `page` | integer ≥ 1 | ≤ 0, not an integer | 0 (throws), 1, last page, last + 1 (clamped) |
| `paginate` — `limit` | integer ≥ 1 | ≤ 0 | 0 (throws), 1, 10 |
| `parsePagination` — `limit` | 1 – 50 | < 1, non-numeric, > 50 | 1, 50, 51 (→ 50), "abc" (→ 10) |
| `parseLocation` — `lat` / `lng` | −90…90 / −180…180 numbers | out of range, missing, non-numeric | 90, 90.0001, −90, 180, −180.0001, "", "abc" |
| `isSanePrice` (PKR/day) | integer 1,000 – 500,000 | < 1,000, > 500,000, NaN | 0, 999, 1,000, 500,000, 500,001 |
| `priceAppearsInText` | number written in the page ("7,000", "7000", "7k", "7.5k") | number not in page | 7,000 vs 700 vs 8,000 |
| `parsePreferences` — `passengers` | whole number 1 – 30, or empty (no limit) | 0, 31, 2.5 | 0, 1, 30, 31 |
| `parsePreferences` — `budget` | 1,000 – 500,000, or empty | < 1,000, > 500,000 | 999, 1,000, 500,000, 500,001 |
| `parsePreferences` — `notes` | free text ≤ 200 chars | emails, phone numbers, links (stripped) | phone with spaces, email, URL |
| `scoreListing` — price vs budget | ≤ budget (kept); ≤ 115 % (kept, penalised) | > 115 % (excluded) | 10,000 / 11,500 / 11,501 for a 10,000 budget |
| `scoreListing` — passengers | capacity ≥ passengers | capacity < passengers | Corolla (4) with 6 passengers → excluded |
| `scoreListing` — driver | listing matches or "not stated" | opposite of the preference | self-drive listing when "with driver" asked |
| `toWhatsappDigits` | Pakistani mobile (`923` + 9 digits) | landline, too short, empty | 12 digits (valid), 11 digits (invalid) |
| `validateExtractedPrices` — input | arrays | non-arrays | `null` items, string pages (throw) |
| `rankListings` — `limit` | integer ≥ 1 | ≤ 0 | 0 (throws), 3, 8 |
| `isStale` — age vs `PRICE_CACHE_HOURS` (24) | younger than 24 h | older, never scraped | 1 h (fresh), 48 h, `null` |

## Black-box and white-box tests

| View | How | Examples |
|---|---|---|
| **Black-box** (from requirements, without reading the code) | Inputs and expected outputs from the feature descriptions | "search *civic* returns all Civic listings cheapest first" (`buildSearchRows_…`), "an AI price not written on the website is dropped" (`priceAppearsInText_numberNotInText_returnsFalse`), boundary tests above |
| **White-box** (every branch / loop path) | Read each `if/else` and write one test per path; checked with c8 branch coverage (86 %) | `generateJson`: success / retry after 503 / fallback to Groq on 429 / no backup / 401 no retry / 404 / non-JSON error body. `refreshCompany`: no website / unreachable / AI failure / robots blocked / no valid prices / success with photos and duplicates. `recommend`: AI valid / AI invents a listing / quota / cache hit / nothing fits |

## Exceptions and specifications

| Behaviour | Test |
|---|---|
| Precondition violations throw `ContractViolationError` | `paginate_…_throwsPreconditionViolation`, `validateExtractedPrices_…_throwsPreconditionViolation`, `rankListings_…_throwsPreconditionViolation` |
| Postconditions hold for valid input | `validateExtractedPrices_anyInput_everyItemIsKeptOrRejected`, `rankListings_validInput_shortlistSortedAndWithinLimit` |
| `AiNotConfiguredError` when no key | `assertAiConfigured_missingKey_throwsAiNotConfiguredError` |
| AI errors become clear messages | `generateJson_badKey_…`, `generateJson_unknownModel_…`, `generateJson_geminiOverLimitNoBackup_…` |
| Invalid AI JSON | `parseAiResponse_badEnumsOrInvalidJson_fallsBackOrThrows` |

## Manual end-to-end checks (run before a release)

| # | Steps | Expected |
|---|---|---|
| E1 | `npm run seed:companies`, `npm run compare:refresh -- --force`, open `/compare`, search **civic** | Signature and Haxn appear with their listed prices, cheapest first, Best price badge |
| E2 | `/compare` → **Use my location** → deny permission | Notice "Using Air University E-9 instead"; distances still shown |
| E3 | Click a row | Detail page with photos, price check, other companies |
| E4 | AI Advisor: Murree, 6 passengers, PKR 20,000, with driver | A 6-seat SUV within budget is recommended, with reasons |
| E5 | Log in as admin → Competitor Prices → Refresh prices now; click again while running | Progress updates; second click rejected ("already running") |
| E6 | Book a car end-to-end, then confirm it as admin | Booking shows in My Bookings with status *confirmed*, price in PKR |
| E7 | Switch dark / light / teal themes on `/compare` | All readable |

Defects found are recorded in [defects.md](defects.md).

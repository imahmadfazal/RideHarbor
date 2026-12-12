# Defect log

Severity: **Critical** (data loss / security) · **High** (feature broken) · **Medium** (wrong
result or bad UX, workaround exists) · **Low** (cosmetic).

## Found and fixed

| ID | Date | Severity | Found by | Defect | Fix |
|---|---|---|---|---|---|
| D1 | 2026-12-11 | High | Manual run | Price refresh failed for most sites: the default Gemini model (`gemini-3.8-flash`) returned 503 "high demand" and timed out. | Default model changed to `gemini-4-hydrogen`; automatic retry with back-off on 429/5xx/timeouts (`aiExtractor.callWithRetries`). |
| D2 | 2026-12-11 | Medium | Manual run | `npm run compare:refresh` printed its summary but never exited (open keep-alive sockets). | `process.exit(0)` after disconnecting (`scripts/refreshPrices.js`). |
| D3 | 2026-12-11 | Medium | Manual run | The same page was read twice when two links redirected to it (Al Farooq), wasting one of the 3 page slots. | Track the final URL after redirects in `siteFetcher.fetchSite`. |
| D4 | 2026-12-11 | Medium | Unit test | "Range Rover **V8**" was normalised to *Land Cruiser* because of the `v8` alias. | Brand-specific models are matched before Land Cruiser (`utils/normalizeModel.js`). |
| D5 | 2026-12-11 | High | Unit test | Car photos were tagged with the wrong model: the heading search climbed into the grid container and used the first card's heading for every photo. | Stop climbing once a container holds more than one image (`extractImages`). |
| D6 | 2026-12-11 | Low | UI review | Year shown twice: "Honda Civic 2022 (2022)". | Append the year only if it isn't already in the name (`ComparisonTable.carLabel`). |
| D7 | 2026-12-11 | Medium | UI review | After addresses were added, the WhatsApp button was pushed off the right edge of the comparison table. | Narrower company column; Call / WhatsApp stacked (`ComparisonTable.css`). |
| D8 | 2026-12-11 | Low | UI review | Advisor reason read "A suv suits…", and all three suggestions came from one company. | Category phrases ("An SUV"); alternatives prefer other companies (`utils/recommend.js`). |
| D9 | 2026-12-11 | Low | Manual run | In PowerShell, `--only=a,b` was split at the comma, so the refresh ran every company. | README documents quoting: `"--only=a,b"`. |
| D10 | 2026-12-13 | High | Code review | After adding the logger, `priceRefresher` had a module-level `log` hidden by the `log` callback parameter, so `log.warn()` inside `refreshCompany` would have crashed whenever a website or the AI failed. | Renamed to `refreshLog`; added tests for every error path (`tests/priceRefresher.test.js`). Fixed before release. |

| D11b | 2026-12-13 | Low | Server log | `express-rate-limit` default import is deprecated (warning at every start-up). | Fixed by refactoring 4 (named import), see [refactoring-report.md](refactoring-report.md). |

## Open (known limitations)

These were found in a code review of the original booking module and are **not fixed** in
v1.0.0, because fixing them changes existing behaviour. They are candidates for v1.1.

| ID | Severity | Defect |
|---|---|---|
| D11 | High (security) | The server trusts the client-sent `total` and car `price` when creating a booking (price tampering possible). |
| D12 | High | No availability / overbooking check when a booking is created or confirmed. |
| D13 | Medium | No date validation on the server (past dates, return before pickup). |
| D14 | Medium (security) | The error handler returns stack traces unless `NODE_ENV=production`. |
| D15 | Medium (security) | No rate limiting or security headers on the auth routes. |
| D16 | Medium (security) | JWT stored in `localStorage`. |
| D17 | Medium | ID-card images are stored as base64 in MongoDB and returned by `GET /bookings` without pagination. |
| D18 | Low | `bookingId` is generated in the browser and not unique-indexed. |
| D19 | Low | `todayDateString()` uses the server's time zone. |
| D20 | Medium | Running `npm run compare:refresh` while the admin page's refresh is running can write the same company twice (see [concurrency.md](concurrency.md)). |
| D21 | Low | AI Advisor: listings whose seat count is unknown (e.g. "Bulletproof Cars") are only penalised, not excluded, so they can be suggested for large groups. |
| D22 | High (security) | 14 dependency advisories (`npm audit`), including mongoose and the MongoDB driver. Fix with a tested dependency update. |

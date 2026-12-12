# Changelog

All notable changes to RideHarbor. Format: [Keep a Changelog](https://keepachangelog.com/);
versions follow [Semantic Versioning](https://semver.org/) (MAJOR.MINOR.PATCH).

## [1.0.0] — 2026-12-13

First stable release.

### Added
- **Compare Nearby Prices** (`/compare`): 16 Islamabad rental companies and the daily prices
  they publish on their own websites, next to RideHarbor's price, with distance from the
  visitor's location (or Air University E-9), category tabs and model search ("civic").
- **AI price extraction**: competitor websites are read politely (robots.txt, ≤ 3 pages) and
  Gemini (or Groq) extracts the prices; an anti-hallucination check keeps only prices that are
  literally written on the page. Admin-only refresh, results cached in MongoDB.
- **AI Advisor**: describe a trip and get the best listing plus two alternatives, with reasons.
  Rules shortlist real listings; the AI chooses and explains; answers are validated; rule-based
  fallback when the AI is unavailable.
- Listing **detail page** with photo gallery, price check against other companies and
  RideHarbor's alternative.
- Company addresses, car photos from company websites, **pagination** (10 per page).
- **Admin → Competitor Prices**: AI status, refresh with live progress, hide / show companies.
- Prices across the site in **PKR**, based on the local market.
- Design-by-contract checks (`utils/contracts.js`), levelled logger (`utils/logger.js`).
- 137 unit tests, 94.9 % line coverage on core logic, CI with a 70 % coverage gate.
- Design, pattern, specification, error-handling, concurrency, test-plan, defect and
  refactoring documentation in `docs/`, and JSDoc API reference in `docs/api/`.

### Changed
- Seven refactorings (long methods, magic numbers, duplicated code) with no behaviour change;
  see `docs/refactoring-report.md`.
- Default AI model `gemini-4-hydrogen`; automatic retry and Gemini → Groq fallback.

### Fixed
- See `docs/defects.md` (D1–D10): AI timeouts, wrong photo matching, duplicate page fetch,
  "Range Rover V8" model mapping, layout issues, refresh script not exiting, and others.
- Start-up deprecation warning from the rate limiter.

### Known issues
- Booking module limitations D11–D19 (e.g. the server trusts the client-sent total; no
  overbooking check) and D20–D22, listed in `docs/defects.md`.

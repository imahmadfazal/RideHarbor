# Error handling and logging

## Custom exceptions

| Exception | Defined in | Thrown when | Handled by |
|---|---|---|---|
| `ContractViolationError` | [utils/contracts.js](../backend_carRental_Project-main/utils/contracts.js) | a precondition, postcondition or invariant fails | Express `errorHandler` → HTTP 500 (programming error) |
| `AiNotConfiguredError` | [services/aiExtractor.js](../backend_carRental_Project-main/services/aiExtractor.js) | no `GEMINI_API_KEY` / `GROQ_API_KEY`, or an unknown `AI_PROVIDER` | `startRefresh` → HTTP 400 "AI key not configured…"; `refreshCompany` → scrape status `error`; advisor → rule-based fallback |
| `RetryableAiError` | [services/aiExtractor.js](../backend_carRental_Project-main/services/aiExtractor.js) | the AI is busy (500/503/504), over its free limit (429) or too slow | `callWithRetries` waits and retries; `generateJson` switches to the backup provider; otherwise reported to the caller |
| `RobotsBlockedError` | [services/siteFetcher.js](../backend_carRental_Project-main/services/siteFetcher.js) | a site's robots.txt disallows reading it | `refreshCompany` → scrape status `blocked_by_robots` (and that company's old prices are removed) |

## Where errors go

- **Express 5** passes errors thrown in async route handlers to the
  [`errorHandler`](../backend_carRental_Project-main/middleware/errorMiddleware.js) middleware, which returns a JSON
  `{ message }` with the right status code.
- **Expected user errors** (bad input, not logged in, not found) are answered directly with
  400 / 401 / 403 / 404 / 409 and a clear message; they are not exceptions.
- **One failing company never stops a price refresh**: `refreshCompany` catches the error,
  records it in `scrapeStatus` / `scrapeError` (shown on the admin page) and continues with
  the next company. If the AI fails, the company's **old prices are kept**.

## Catch-block policy

No catch block silently swallows an error. Each one either:

1. **handles** it with a defined fallback *and logs it*
   (e.g. unreadable robots.txt → treated as "no rules", logged at DEBUG),
2. **converts** it to a meaningful result (e.g. invalid JWT → HTTP 401, logged at DEBUG), or
3. **rethrows** it with a clearer message (e.g. invalid AI JSON → `"The AI did not return valid JSON."`).

## Logging

All server-side diagnostics use the levelled logger in
[utils/logger.js](../backend_carRental_Project-main/utils/logger.js) instead of `console.log`.

| Level | Used for | Example |
|---|---|---|
| `ERROR` (≈ SEVERE) | the operation failed | `[db] MongoDB connection failed`, `[refresh] Refresh stopped` |
| `WARN` (≈ WARNING) | degraded but continuing | `[advisor] AI recommendation unavailable, using rule-based pick`, `[ai] gemini unavailable, switching to groq` |
| `INFO` | normal milestones | `[server] Server running on http://localhost:5000`, refresh progress |
| `DEBUG` (≈ FINE) | expected, handled problems | `[fetch] Skipped malformed JSON-LD block`, `[auth] Rejected bearer token` |

- Line format: `2026-12-13T09:15:02.118Z WARN  [refresh] message {"meta":"…"}`
- Set the minimum level with `LOG_LEVEL=debug|info|warn|error` in the backend `.env` (default `info`).
- Each module logs under its own scope (`logger.child("refresh")`).
- **Never logged:** API keys, JWTs, passwords, ID-card images or other personal data.
- The CLI scripts (`npm run compare:refresh`, `seed:*`) print their **results** to the
  terminal on purpose; that is program output, not logging.

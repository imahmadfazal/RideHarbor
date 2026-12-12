# Concurrency: background price refresh

## The concurrent feature

Refreshing competitor prices reads up to 7 websites and calls the AI for each, which takes
minutes. It therefore runs as a **background job** while the server keeps serving requests:

1. The admin clicks **Refresh prices now** → `POST /api/compare/refresh`.
2. [`startRefresh`](../backend_carRental_Project-main/controllers/compareController.js) starts `refreshAll()` **without
   awaiting it** and immediately answers `202 Refresh started`.
3. The job runs concurrently with all other requests (visitors searching, booking cars).
4. The admin page polls `GET /api/compare/status` every 4 seconds to show live progress
   (`3/7: Haxn Rent a Car`) until the job finishes.

Node.js runs JavaScript on a single event loop, so concurrency here means **interleaving**:
the job pauses at every `await` (network, AI, database) and other requests run in between.
Race conditions are still possible wherever shared state is read and written across an
`await`.

## Shared data and how it is kept safe

| Shared data | Risk | How it is avoided |
|---|---|---|
| Refresh job `state` ([priceRefresher.js](../backend_carRental_Project-main/services/priceRefresher.js#L133)) | Two admins (or a double click) start two refreshes that write the same companies at the same time. | **Mutual exclusion with an atomic check-and-set:** `refreshAll` checks `state.running` and sets it to `true` in the same synchronous block (no `await` between them, lines 151–154). The event loop cannot run another request in the middle, so exactly one caller wins; any other gets `"A refresh is already running"` (HTTP 409). `running` is reset in a `finally` block, so even a crash releases the lock. |
| Progress read by the status endpoint | A reader sees a half-updated results list. | `getRefreshState()` returns a **copy** (`{ ...state, results: [...state.results] }`), so readers never hold a reference to the array the job is appending to. |
| Price rows of one company | Two writers interleave delete/insert for the same company. | Companies are processed **one at a time** inside the job (sequential `for … await`), and only one job can run (see above). |
| Advisor cache ([recommender.js](../backend_carRental_Project-main/services/recommender.js#L32)) | Stale advice after prices change. | Map reads/writes are synchronous (atomic on the event loop); the cache is **cleared when a refresh finishes**, entries expire after 30 min, and size is capped at 100. |
| Free-tier AI quota | Parallel AI calls exceed per-minute limits. | AI calls are made sequentially with a 4 s pause between companies; the advisor is rate-limited to 10 requests / 15 min per IP. |

## Known limitation

The single-run guard protects **one server process**. Running `npm run compare:refresh`
in a terminal *while* the server's background refresh is running starts a second process
with its own guard, and both could rewrite the same company. **Run the CLI refresh only when
the admin page shows no refresh in progress.** A database-level lock document (or a MongoDB
transaction around delete + insert) would remove this limitation in a future version.

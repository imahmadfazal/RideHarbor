# Demo script (10–12 minutes)

**Before the demo (the night before):** start MongoDB, run `npm run compare:refresh -- --force`
in the backend (or `npm run compare:import` if there's no internet), then `npm start` (backend)
and `npm run dev` (frontend). Open http://localhost:5173. Sign in as admin in a second browser
window. Have a terminal open in `backend_carRental_Project-main`.

| Time | Who | What to show | What to say |
|---|---|---|---|
| 0:00–1:00 | Ahmad Fazal | Home page, three themes | "RideHarbor is a car rental site for Islamabad, built with React, Express and MongoDB." |
| 1:00–3:00 | Ahmad Fazal | Pick a car → detail page (video, gallery, PKR price) → **Reserve** → add-ons, ID upload → confirm → *My Bookings* (pending) | Customer flow, prices in PKR, booking starts *pending* |
| 3:00–4:00 | Sufian Saeed | Admin → Bookings → approve the booking; Dashboard revenue | Booking state machine (*pending → confirmed*), role-based access |
| 4:00–6:30 | Sufian Saeed | **Compare Prices** → *Use my location* → SUV tab → page 2 → search **civic** → click a row → detail page | Prices come from each company's own website; AI extracts them; a price is kept only if it is written on the page; source link + "last updated" |
| 6:30–8:00 | Huzaifa Ali | **AI Advisor**: Murree, 6 passengers, PKR 20,000, with driver | Rules shortlist real listings, AI picks and explains, answer is validated; "Smart match" fallback |
| 8:00–9:00 | Huzaifa Ali | Admin → **Competitor Prices** → *Refresh prices now* → progress → click again | Background job; only one refresh can run (concurrency guard) |
| 9:00–10:30 | Huzaifa Ali | Terminal: `npm test` (137 passing), `npm run test:coverage` (94.9 %), `npm run lint` (0 errors) | Testing, test-first commits, coverage gate in CI |
| 10:30–12:00 | Ahmad Fazal | `git log --oneline --graph`, `docs/` folder, GitHub Actions green run, Release v1.0.0 | Branches + pull requests, CI, release package, documentation |

**If the internet is down:** competitor prices come from the database (no internet needed);
the AI Advisor shows its rule-based "Smart match"; skip the live refresh and show the admin
page's last refresh results instead.

**Likely viva questions to prepare:** the pattern you wrote and why (`docs/patterns.md`), one
test and what it proves, one pull request, how a precondition is checked (`paginate`), and how
the refresh is kept thread-safe (`docs/concurrency.md`).

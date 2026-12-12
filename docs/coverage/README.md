# Coverage report

Generated with **c8** (Istanbul format, the Node.js equivalent of JaCoCo):

```bash
cd backend_carRental_Project-main
npm run test:coverage        # text summary + HTML report in coverage/; fails below 70 %
```

**Scope ("core logic"):** `utils/` and `services/`, with `--all` so files that no test
loads are counted too (as 0 %). Excluded, as the brief allows: the React GUI, and the thin
HTTP/database layers (`routes/`, `controllers/`, `models/`, `middleware/`, `scripts/`) that
need a running MongoDB.

| Metric | Result | Target |
|---|---|---|
| **Lines** | **94.9 %** (2201 / 2320) | ≥ 70 % ✅ (enforced in CI) |
| Statements | 94.9 % | |
| Branches | 85.1 % (627 / 737) | |
| Functions | 97.6 % (121 / 124) | |

| Folder | Lines |
|---|---|
| `utils/` | 99.5 % |
| `services/` | 90.7 % |

Least covered by branches: `services/siteFetcher.js` and `services/priceRefresher.js`. The remaining
uncovered lines are mostly Google Places (needs a paid key) and the CLI progress output.

- Screenshots: [coverage-summary.png](coverage-summary.png), [coverage-utils.png](coverage-utils.png), [coverage-services.png](coverage-services.png)
- Full HTML report: open [html/index.html](html/index.html) in a browser
- Plain-text table: [summary.txt](summary.txt)

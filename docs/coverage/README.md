# Coverage report

Generated with **c8** (Istanbul format, the Node.js equivalent of JaCoCo):

```bash
cd backend_carRental_Project-main
npm run test:coverage        # text summary + HTML report in coverage/
```

**Scope ("core logic"):** `utils/` and `services/`, with `--all` so files that no test
loads are counted too (as 0 %). Excluded, as the brief allows: the React GUI, and the thin
HTTP/database layers (`routes/`, `controllers/`, `models/`, `middleware/`, `scripts/`) that
need a running MongoDB.

| Metric | Result | Target |
|---|---|---|
| **Lines** | **89.4 %** (1899 / 2124) | ≥ 70 % ✅ |
| Statements | 89.4 % | |
| Branches | 82.3 % (526 / 639) | |
| Functions | 92.3 % (96 / 104) | |

| Folder | Lines |
|---|---|
| `utils/` | 99.0 % |
| `services/` | 80.5 % |

Least covered: `services/priceRefresher.js` (50 %). `refreshAll()` reads and writes
MongoDB, so it is checked by the manual end-to-end test in the test plan instead.

- Screenshots: [coverage-summary.png](coverage-summary.png), [coverage-utils.png](coverage-utils.png), [coverage-services.png](coverage-services.png)
- Full HTML report: open [html/index.html](html/index.html) in a browser
- Plain-text table: [summary.txt](summary.txt)

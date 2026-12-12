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
| **Lines** | **92.9 %** (2155 / 2320) | ≥ 70 % ✅ (enforced in CI) |
| Statements | 92.9 % | |
| Branches | 86.2 % (617 / 716) | |
| Functions | 95.9 % (118 / 123) | |

| Folder | Lines |
|---|---|
| `utils/` | 99.5 % |
| `services/` | 86.8 % |

Least covered: `services/priceRefresher.js` (77.8 %). `refreshAll()` loads companies from
MongoDB, so it is checked by the manual end-to-end test (E1, E5) in the test plan instead.

- Screenshots: [coverage-summary.png](coverage-summary.png), [coverage-utils.png](coverage-utils.png), [coverage-services.png](coverage-services.png)
- Full HTML report: open [html/index.html](html/index.html) in a browser
- Plain-text table: [summary.txt](summary.txt)

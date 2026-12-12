import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import CompetitorPrice from "../models/CompetitorPrice.js";
import RentalCompany from "../models/RentalCompany.js";
import { refreshCompany, refreshAll, getRefreshState, isStale } from "../services/priceRefresher.js";

// refreshCompany's error paths, run without a database or network:
// global fetch is replaced by a fake, and the company is a plain object
// whose save() just records the call.

const realFetch = globalThis.fetch;
const realDeleteMany = CompetitorPrice.deleteMany;
const realInsertMany = CompetitorPrice.insertMany;
let db; // records the stubbed database writes
const savedEnv = { ...process.env };

function fakeCompany(website) {
    return {
        _id: "c1",
        name: "Test Rent a Car",
        website,
        pricePages: [],
        saves: 0,
        async save() {
            this.saves += 1;
        },
    };
}

beforeEach(() => {
    db = { deleted: [], inserted: [] };
    CompetitorPrice.deleteMany = async (filter) => db.deleted.push(filter);
    CompetitorPrice.insertMany = async (rows) => db.inserted.push(...rows);
    process.env.LOG_LEVEL = "error"; // keep test output quiet
    process.env.AI_PROVIDER = "gemini";
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
});

afterEach(() => {
    CompetitorPrice.deleteMany = realDeleteMany;
    CompetitorPrice.insertMany = realInsertMany;
    globalThis.fetch = realFetch;
    process.env = { ...savedEnv };
});

test("refreshCompany_noWebsite_marksNoWebsite", async () => {
    const company = fakeCompany("");
    const summary = await refreshCompany(company);
    assert.equal(summary.status, "no_website");
    assert.equal(company.scrapeStatus, "no_website");
    assert.equal(company.saves, 1);
});

test("refreshCompany_websiteUnreachable_marksErrorAndKeepsRunning", async () => {
    globalThis.fetch = async () => {
        throw new Error("getaddrinfo ENOTFOUND");
    };
    const company = fakeCompany("https://unreachable.example/");
    const summary = await refreshCompany(company);
    assert.equal(summary.status, "error");
    assert.match(company.scrapeError, /Could not read website/);
    assert.ok(company.lastScrapedAt instanceof Date);
});

test("refreshCompany_aiNotConfigured_marksErrorWithReason", async () => {
    globalThis.fetch = async (url) =>
        String(url).endsWith("/robots.txt")
            ? new Response("", { status: 404 })
            : new Response("<html><body><h1>Rates</h1><p>Corolla 7,000 per day</p></body></html>", {
                  status: 200,
                  headers: { "content-type": "text/html" },
              });
    const company = fakeCompany("https://site.example/");
    const summary = await refreshCompany(company);
    assert.equal(summary.status, "error");
    assert.equal(summary.pages, 1);
    assert.match(company.scrapeError, /AI extraction failed: AI key not configured/);
});

test("isStale_neverScraped_isTrue", () => {
    assert.equal(isStale({ lastScrapedAt: null }), true);
});

test("isStale_scrapedOneHourAgo_isFalseWithDefault24h", () => {
    delete process.env.PRICE_CACHE_HOURS;
    assert.equal(isStale({ lastScrapedAt: new Date(Date.now() - 3600 * 1000) }), false);
});

test("isStale_scrapedTwoDaysAgo_isTrue", () => {
    assert.equal(isStale({ lastScrapedAt: new Date(Date.now() - 48 * 3600 * 1000) }), true);
});

// ---- success and robots paths (AI and site faked, database writes stubbed) ----

const SITE_HTML = `<html><body>
    <div class="card"><img src="/img/toyota-corolla.jpg" alt="Toyota Corolla for rent"><h3>Corolla</h3><p>PKR 7,000 / day</p></div>
    <div class="card"><img src="/img/honda-civic.jpg" alt="Honda Civic"><h3>Civic</h3><p>PKR 9,000 / day</p></div>
</body></html>`;

function fakeSiteAndAi(aiCars, robots = "") {
    globalThis.fetch = async (url) => {
        const u = String(url);
        if (u.endsWith("/robots.txt")) return new Response(robots, { status: robots ? 200 : 404 });
        if (u.includes("googleapis.com")) {
            const text = JSON.stringify({ cars: aiCars });
            return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
        }
        return new Response(SITE_HTML, { status: 200, headers: { "content-type": "text/html" } });
    };
    process.env.GEMINI_API_KEY = "test-key";
}

test("refreshCompany_validPrices_savesRowsWithPhotosAndDropsInventedOnes", async () => {
    fakeSiteAndAi([
        { carNameRaw: "Toyota Corolla", make: "Toyota", model: "Corolla", pricePerDay: 7000, withDriver: true, rateType: "daily", category: "sedan" },
        { carNameRaw: "Toyota Corolla", make: "Toyota", model: "Corolla", pricePerDay: 7000, withDriver: true, rateType: "daily", category: "sedan" },
        { carNameRaw: "Honda Civic", make: "Honda", model: "Civic", pricePerDay: 9000, withDriver: null, rateType: "unknown", category: "sedan" },
        { carNameRaw: "Toyota Prado", make: "Toyota", model: "Prado", pricePerDay: 25000, category: "suv" }, // not on the page
    ]);
    const company = fakeCompany("https://site.example/");
    const summary = await refreshCompany(company);

    assert.equal(summary.status, "ok");
    assert.equal(summary.saved, 2); // duplicate Corolla removed
    assert.equal(summary.rejected, 1); // invented Prado price dropped
    assert.equal(company.scrapeStatus, "ok");
    assert.deepEqual(db.deleted, [{ company: "c1" }]); // old rows replaced
    const corolla = db.inserted.find((r) => r.model === "Corolla");
    assert.equal(corolla.pricePerDay, 7000);
    assert.equal(corolla.currency, "PKR");
    assert.equal(corolla.sourceUrl, "https://site.example/");
    assert.equal(corolla.imageUrl, "https://site.example/img/toyota-corolla.jpg");
    assert.deepEqual(corolla.images, ["https://site.example/img/toyota-corolla.jpg"]);
    assert.ok(corolla.extractedAt instanceof Date);
});

test("refreshCompany_aiFindsNoValidPrices_marksNoPricesAndClearsOldRows", async () => {
    fakeSiteAndAi([{ carNameRaw: "Prado", model: "Prado", pricePerDay: 25000 }]);
    const company = fakeCompany("https://site.example/");
    const summary = await refreshCompany(company);
    assert.equal(summary.status, "no_prices");
    assert.equal(db.inserted.length, 0);
    assert.deepEqual(db.deleted, [{ company: "c1" }]);
});

test("refreshCompany_robotsDisallow_marksBlockedAndDeletesOldPrices", async () => {
    fakeSiteAndAi([], "User-agent: *\nDisallow: /");
    const company = fakeCompany("https://site.example/");
    const summary = await refreshCompany(company);
    assert.equal(summary.status, "blocked_by_robots");
    assert.equal(company.scrapeError, "");
    assert.deepEqual(db.deleted, [{ company: "c1" }]);
});

// ---- concurrency: only one refresh may run at a time ----

test("refreshAll_secondCallWhileRunning_isRejectedAndFirstCompletes", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    const realFind = RentalCompany.find;
    let releaseQuery;
    const queryGate = new Promise((resolve) => (releaseQuery = resolve));
    // The company query stays "in flight" until we release it, so the first
    // refresh is genuinely running when the second one starts.
    RentalCompany.find = () => ({ sort: () => queryGate });
    try {
        const first = refreshAll({ force: true });
        assert.equal(getRefreshState().running, true);

        await assert.rejects(refreshAll({ force: true }), /A refresh is already running/);

        releaseQuery([fakeCompany("")]); // one company without a website: no network, no AI
        const results = await first;
        assert.deepEqual(results.map((r) => r.status), ["no_website"]);
        assert.equal(getRefreshState().running, false);
        assert.equal(getRefreshState().progress, "Done");
    } finally {
        RentalCompany.find = realFind;
    }
});

test("getRefreshState_returnsCopy_callerCannotChangeJobState", () => {
    const snapshot = getRefreshState();
    snapshot.running = true;
    snapshot.results.push({ fake: true });
    assert.equal(getRefreshState().running, false);
    assert.equal(getRefreshState().results.some((r) => r.fake), false);
});

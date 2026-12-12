import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { refreshCompany, isStale } from "../services/priceRefresher.js";

// refreshCompany's error paths, run without a database or network:
// global fetch is replaced by a fake, and the company is a plain object
// whose save() just records the call.

const realFetch = globalThis.fetch;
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
    process.env.LOG_LEVEL = "error"; // keep test output quiet
    process.env.AI_PROVIDER = "gemini";
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
});

afterEach(() => {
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

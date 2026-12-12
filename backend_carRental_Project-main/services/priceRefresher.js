import RentalCompany from "../models/RentalCompany.js";
import CompetitorPrice, { COMPARE_CATEGORIES } from "../models/CompetitorPrice.js";
import { fetchSite, buildAiInput, pagesForValidation, findImagesForModel, RobotsBlockedError } from "./siteFetcher.js";
import { extractPrices, assertAiConfigured, getAiConfig } from "./aiExtractor.js";
import { getCompanySource, syncCompaniesFromPlaces } from "./companySource.js";
import { validateExtractedPrices } from "../utils/priceValidation.js";
import { normalizeExtractedCar } from "../utils/normalizeModel.js";
import { clearRecommendationCache } from "./recommender.js";
import { logger } from "../utils/logger.js";

// Named refreshLog (not "log") because refreshCompany/refreshAll take a
// progress callback parameter called `log`.
const refreshLog = logger.child("refresh");

// The full "scrape + AI extract + validate + save" pipeline. Used by
// both the admin "Refresh prices now" button and `npm run compare:refresh`.

// Small pause between AI calls so we stay well under free-tier
// requests-per-minute limits.
const DELAY_BETWEEN_COMPANIES_MS = 4_000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * How long saved prices count as fresh (PRICE_CACHE_HOURS, default 24).
 * @returns {number}
 */
export function cacheHours() {
    const hours = Number(process.env.PRICE_CACHE_HOURS);
    return Number.isFinite(hours) && hours > 0 ? hours : 24;
}

/**
 * Whether a company's prices are older than the cache lifetime (or were never collected).
 * @param {{lastScrapedAt: Date|null}} company
 * @param {number} [now] current time in ms (for tests)
 * @returns {boolean}
 */
export function isStale(company, now = Date.now()) {
    if (!company.lastScrapedAt) return true;
    return now - new Date(company.lastScrapedAt).getTime() > cacheHours() * 3600 * 1000;
}

/** Removes duplicate rows (same car, price, driver and rate type). */
function dedupe(rows) {
    const seen = new Set();
    return rows.filter((row) => {
        const key = [row.model, row.variant, row.pricePerDay, row.withDriver, row.rateType].join("|").toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

async function saveStatus(company, scrapeStatus, scrapeError = "") {
    company.scrapeStatus = scrapeStatus;
    company.scrapeError = scrapeError.slice(0, 500);
    company.lastScrapedAt = new Date();
    await company.save();
}

/** Builds the database row for one validated price. */
function toPriceRow(item, company, pages, extractedAt) {
    const canonical = normalizeExtractedCar(item, COMPARE_CATEGORIES);
    const images = findImagesForModel(pages, canonical.model, item.sourceUrl);
    return {
        company: company._id,
        carNameRaw: item.carNameRaw || `${item.make} ${item.model}`.trim(),
        make: canonical.make,
        model: canonical.model,
        variant: item.variant,
        year: item.year,
        category: canonical.category,
        pricePerDay: item.pricePerDay,
        currency: "PKR",
        withDriver: item.withDriver,
        rateType: item.rateType,
        sourceUrl: item.sourceUrl,
        imageUrl: images[0] || "",
        images,
        extractedAt,
    };
}

/**
 * Reads the company's website.
 * @returns {Promise<{site: object}|{failedStatus: string, error: string}>}
 */
async function readWebsite(company) {
    try {
        return { site: await fetchSite(company.website, company.pricePages) };
    } catch (err) {
        const blocked = err instanceof RobotsBlockedError;
        const status = blocked ? "blocked_by_robots" : "error";
        refreshLog.warn(`${company.name}: website not read (${status})`, err);
        await saveStatus(company, status, blocked ? "" : `Could not read website: ${err.message}`);
        // On a fetch error keep the old (cached) prices: stale but real.
        // If robots.txt now forbids reading the site, its old prices are removed.
        if (blocked) await CompetitorPrice.deleteMany({ company: company._id });
        return { failedStatus: status, error: err.message };
    }
}

/**
 * Asks the AI for the prices written on the site.
 * @returns {Promise<{candidates: Array}|{error: string}>}
 */
async function readPricesWithAi(company, site) {
    try {
        return {
            candidates: await extractPrices({ companyName: company.name, url: company.website, text: buildAiInput(site) }),
        };
    } catch (err) {
        refreshLog.warn(`${company.name}: AI extraction failed, keeping old prices`, err);
        await saveStatus(company, "error", `AI extraction failed: ${err.message}`);
        return { error: err.message };
    }
}

/** Replaces this company's old price rows with the fresh ones. */
async function replacePrices(company, rows) {
    await CompetitorPrice.deleteMany({ company: company._id });
    if (rows.length > 0) await CompetitorPrice.insertMany(rows);
}

/**
 * Re-scrapes one company. Returns a summary object. Never throws for
 * per-company problems — they're recorded in scrapeStatus instead.
 *
 * @param {object} company RentalCompany document
 * @param {function(string): void} [log] progress printer (the CLI prints it)
 * @returns {Promise<{name: string, status: string, saved: number, rejected: number, pages: number, error: string}>}
 */
export async function refreshCompany(company, log = () => {}) {
    const summary = { name: company.name, status: "", saved: 0, rejected: 0, pages: 0, error: "" };

    if (!company.website) {
        await saveStatus(company, "no_website");
        summary.status = "no_website";
        return summary;
    }

    const { site, failedStatus, error: fetchError } = await readWebsite(company);
    if (!site) return { ...summary, status: failedStatus, error: fetchError };
    summary.pages = site.pages.length;
    log(`  read ${site.pages.length} page(s): ${site.pages.map((p) => p.url).join(", ")}`);

    const { candidates, error: aiError } = await readPricesWithAi(company, site);
    if (!candidates) return { ...summary, status: "error", error: aiError };

    const { kept, rejected } = validateExtractedPrices(candidates, pagesForValidation(site));
    summary.rejected = rejected.length;
    for (const { item, reason } of rejected) {
        log(`  dropped "${item.carNameRaw || item.model}" ${item.pricePerDay} (${reason})`);
    }

    const extractedAt = new Date();
    const rows = dedupe(kept.map((item) => toPriceRow(item, company, site.pages, extractedAt)));
    await replacePrices(company, rows);

    summary.saved = rows.length;
    summary.status = rows.length > 0 ? "ok" : "no_prices";
    await saveStatus(company, summary.status);
    return summary;
}

// In-memory state of the current / last refresh, shown on the admin page.
const state = {
    running: false,
    startedAt: null,
    finishedAt: null,
    progress: "",
    results: [],
    error: "",
};

/**
 * Snapshot (copy) of the current / last refresh job, for the admin status page.
 * @returns {{running: boolean, startedAt: Date|null, finishedAt: Date|null, progress: string, results: Array, error: string}}
 */
export function getRefreshState() {
    return { ...state, results: [...state.results] };
}

/**
 * Refreshes every active company whose cache is stale (or all of them
 * with force). Only one refresh can run at a time.
 */
export async function refreshAll({ force = false, only = null, log = () => {} } = {}) {
    if (state.running) throw new Error("A refresh is already running.");
    assertAiConfigured(); // fail fast with "AI key not configured"

    Object.assign(state, {
        running: true,
        startedAt: new Date(),
        finishedAt: null,
        progress: "Starting…",
        results: [],
        error: "",
    });

    try {
        if (getCompanySource() === "places") {
            state.progress = "Finding nearby companies on Google Places…";
            const found = await syncCompaniesFromPlaces();
            log(`Google Places: ${found} compan${found === 1 ? "y" : "ies"} found.`);
        }

        const filter = { isActive: true };
        if (only) filter.slug = { $in: only };
        const companies = await RentalCompany.find(filter).sort({ name: 1 });
        const due = companies.filter((company) => force || isStale(company));

        log(`AI provider: ${getAiConfig().provider} (${getAiConfig().model})`);
        log(`${due.length} of ${companies.length} compan${companies.length === 1 ? "y" : "ies"} need refreshing${force ? " (forced)" : ""}.`);

        for (const [index, company] of due.entries()) {
            state.progress = `${index + 1}/${due.length}: ${company.name}`;
            log(`\n[${index + 1}/${due.length}] ${company.name}${company.website ? ` — ${company.website}` : ""}`);

            const summary = await refreshCompany(company, log);
            state.results.push(summary);
            log(`  → ${summary.status}${summary.saved ? `, ${summary.saved} price(s) saved` : ""}${summary.error ? ` (${summary.error})` : ""}`);

            const nextNeedsAi = due.slice(index + 1).some((next) => next.website);
            if (company.website && nextNeedsAi) await sleep(DELAY_BETWEEN_COMPANIES_MS);
        }

        state.progress = "Done";
        clearRecommendationCache(); // prices changed: old advice is stale
        return state.results;
    } catch (err) {
        refreshLog.error("Refresh stopped", err);
        state.error = err.message;
        throw err;
    } finally {
        state.running = false;
        state.finishedAt = new Date();
    }
}

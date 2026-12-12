import { requires, ensures } from "./contracts.js";

// Anti-hallucination guard for AI-extracted prices.
//
// An LLM can invent a plausible-looking number. So we only keep a
// price if that exact number is actually written somewhere in the text
// we sent it (accepting the usual ways of writing it: "7,000", "7000",
// "7k", "7.5k", "Rs.7000/-"), and only if it's in a sane daily range.

/**
 * Lowest believable daily rental price (PKR).
 */
export const MIN_DAILY_PKR = 1000;
/**
 * Highest believable daily rental price (PKR).
 */
export const MAX_DAILY_PKR = 500000;

/** Every number written in the text, as plain integers (7,000 → 7000, 7k → 7000). */
export function extractNumbers(text) {
    const numbers = new Set();
    // Digits with optional thousands separators (both 7,000 and the
    // South-Asian 1,00,000 style), optional decimals, optional "k".
    const pattern = /(\d+(?:,\d+)*(?:\.\d+)?)\s*(k\b)?/gi;

    for (const match of String(text || "").matchAll(pattern)) {
        const value = Number(match[1].replace(/,/g, ""));
        if (!Number.isFinite(value)) continue;
        numbers.add(match[2] ? Math.round(value * 1000) : value);
    }
    return numbers;
}

/** Is this price inside the believable PKR/day range? */
export function isSanePrice(price) {
    return Number.isFinite(price) && price >= MIN_DAILY_PKR && price <= MAX_DAILY_PKR;
}

/** True if `price` is written somewhere in `text`. */
export function priceAppearsInText(price, text) {
    return extractNumbers(text).has(Number(price));
}

/**
 * Keeps only items whose pricePerDay is sane AND literally present in
 * one of the source pages. Each kept item gets `sourceUrl` set to the
 * first page that contains the number, which is more trustworthy than
 * whatever URL the model claims.
 *
 * pages: [{ url, text }]
 * returns { kept: [...], rejected: [{ item, reason }] }
 *
 * Contract:
 *  - pre:  items and pages are arrays
 *  - post: every item ends up either kept or rejected (none lost, none duplicated)
 *  - post: every kept price is within the sane PKR range and was found in a page
 *
 * @param {Array<{pricePerDay: number}>} items candidate prices from the AI
 * @param {Array<{url: string, text: string}>} pages the source pages' text
 * @returns {{kept: Array, rejected: Array<{item: object, reason: string}>}}
 * @throws {ContractViolationError} when a precondition fails
 */
export function validateExtractedPrices(items, pages) {
    requires(Array.isArray(items), "items must be an array");
    requires(Array.isArray(pages), "pages must be an array of { url, text }");

    const pageNumbers = pages.map((page) => ({ url: page.url, numbers: extractNumbers(page.text) }));
    const kept = [];
    const rejected = [];

    for (const item of items) {
        const price = Number(item.pricePerDay);
        if (!Number.isInteger(price) || !isSanePrice(price)) {
            rejected.push({ item, reason: "out_of_range" });
            continue;
        }
        const page = pageNumbers.find((p) => p.numbers.has(price));
        if (!page) {
            rejected.push({ item, reason: "not_in_source_text" });
            continue;
        }
        kept.push({ ...item, pricePerDay: price, sourceUrl: page.url });
    }

    ensures(kept.length + rejected.length === items.length, "every item is either kept or rejected");
    ensures(kept.every((k) => isSanePrice(k.pricePerDay) && k.sourceUrl), "kept prices are sane and have a source page");
    return { kept, rejected };
}

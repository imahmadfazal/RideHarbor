import * as cheerio from "cheerio";
import robotsParser from "robots-parser";
import { normalizeModel } from "../utils/normalizeModel.js";
import { logger } from "../utils/logger.js";

const log = logger.child("fetch");

// Polite, minimal website reader for competitor price pages:
//   - identifies itself with a clear User-Agent
//   - respects robots.txt
//   - reads at most MAX_PAGES pages, same site only
//   - 10 second timeout per request
// Returns plain text (for the AI) plus any JSON-LD price data.

/**
 * User-Agent sent to competitor websites so site owners can identify the project.
 */
export const USER_AGENT = "RideHarborStudentProject/1.0";
const TIMEOUT_MS = 10_000;
const MAX_PAGES = 3;
const MAX_CHARS_PER_PAGE = 8_000;
/**
 * Maximum characters of website text sent to the AI per company.
 */
export const MAX_TOTAL_CHARS = 15_000;
const PRICE_LINK = /rent|rate|price|fleet|car|vehicle/i;
// Pages that list many cars / rates at once are worth more than a
// single car's page, since we can only read a few pages per site.
const RATE_PAGE = /rates?\b|price|pricing|tariff/i;
const LISTING_PATH = /^\/(cars?|fleet|vehicles?|our-cars|our-fleet|car-rentals?|rentals?|rates?)\/?$/i;
const LISTING_LABEL = /^(our |all |view all |see all )?(cars|fleet|vehicles)$/i;
const CITY_PAGE = /islamabad/i;
const SKIP_LINK = /\.(jpe?g|png|gif|webp|svg|pdf|zip|mp4)(\?|$)|wp-login|\/feed\/?$|#|mailto:|tel:|whatsapp|wa\.me/i;

/**
 * Thrown when a site's robots.txt does not allow reading its homepage.
 */
export class RobotsBlockedError extends Error {
    constructor(url) {
        super(`robots.txt disallows ${url}`);
        this.name = "RobotsBlockedError";
    }
}

async function httpGet(url) {
    const res = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml,text/plain;q=0.9" },
        redirect: "follow",
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return res;
}

/** "www.example.com" and "example.com" count as the same site. */
function sameSite(a, b) {
    const host = (url) => new URL(url).hostname.replace(/^www\./, "");
    return host(a) === host(b);
}

/**
 * Loads robots.txt for the site. A missing / unreadable robots.txt
 * means "allowed" (the standard convention).
 */
async function loadRobots(siteUrl) {
    const robotsUrl = new URL("/robots.txt", siteUrl).href;
    try {
        const res = await httpGet(robotsUrl);
        if (!res.ok) return null;
        return robotsParser(robotsUrl, await res.text());
    } catch (err) {
        // Unreachable robots.txt counts as "no rules" (standard convention).
        log.debug(`robots.txt unreadable for ${siteUrl}`, err);
        return null;
    }
}

function isAllowed(robots, url) {
    if (!robots) return true;
    // robots-parser returns undefined for URLs on another host; we
    // never fetch those anyway.
    return robots.isAllowed(url, USER_AGENT) !== false;
}

/** Pulls offers / prices out of <script type="application/ld+json"> blocks. */
function extractJsonLd($) {
    const found = [];

    const walk = (node) => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) return node.forEach(walk);

        const offers = node.offers;
        if (offers && (node.name || node.model)) {
            const list = Array.isArray(offers) ? offers : [offers];
            for (const offer of list) {
                const price = offer?.price ?? offer?.lowPrice ?? offer?.priceSpecification?.price;
                if (price !== undefined) {
                    found.push({
                        name: node.name || node.model,
                        price,
                        currency: offer.priceCurrency || offer?.priceSpecification?.priceCurrency || "",
                        unit: offer?.priceSpecification?.unitText || offer?.priceSpecification?.referenceQuantity?.unitText || "",
                    });
                }
            }
        }
        Object.values(node).forEach(walk);
    };

    $('script[type="application/ld+json"]').each((_, el) => {
        try {
            walk(JSON.parse($(el).contents().text()));
        } catch (err) {
            // Malformed JSON-LD is common: skip that block, keep the others.
            log.debug("Skipped malformed JSON-LD block", err);
        }
    });
    return found;
}

const SKIP_IMAGE = /logo|icon|favicon|avatar|whatsapp|payment|flag|placeholder|loader|spinner|badge|banner|background|\bbg\b|sprite|gravatar|emoji/i;

/** First (or only) URL from a srcset value. */
function firstFromSrcset(srcset) {
    return String(srcset || "").split(",")[0]?.trim().split(/\s+/)[0] || "";
}

/** Readable words from an image file name: "/up/honda-civic_rs-2.jpg" → "honda civic rs 2". */
function fileWords(url) {
    try {
        const name = decodeURIComponent(new URL(url).pathname.split("/").pop() || "");
        return name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_+.]+/g, " ");
    } catch {
        return "";
    }
}

/**
 * Car photos on the page, each tagged with the car model it shows.
 * The model is read from (in order of trust) the image's alt/title
 * text, the card heading next to it, the link around it, and finally
 * the file name. Images we can't tie to a model are ignored.
 * Must run before the page is stripped for text.
 */
export function extractImages($, baseUrl) {
    const images = [];
    const seen = new Set();

    $("img").each((_, el) => {
        const img = $(el);
        if (img.closest("nav, header, footer").length > 0) return;

        const raw =
            img.attr("data-src") ||
            img.attr("data-lazy-src") ||
            img.attr("data-original") ||
            firstFromSrcset(img.attr("data-srcset")) ||
            (String(img.attr("src") || "").startsWith("data:") ? firstFromSrcset(img.attr("srcset")) : img.attr("src")) ||
            firstFromSrcset(img.attr("srcset"));
        if (!raw || raw.startsWith("data:")) return;

        let url;
        try {
            url = new URL(raw, baseUrl).href;
        } catch {
            return;
        }
        if (!/^https?:/.test(url) || /\.(svg|gif)(\?|$)/i.test(url) || SKIP_IMAGE.test(url) || seen.has(url)) return;
        const width = Number(img.attr("width"));
        if (width && width < 120) return;

        // Card heading: the nearest h2–h5 within this image's own card.
        // Stop climbing once a container holds other images too — that's
        // a grid of cards, and its first heading belongs to another car.
        let heading = "";
        let parent = img.parent();
        for (let level = 0; level < 4 && parent.length && !heading; level++) {
            if (parent.find("img").length > 1) break;
            heading = parent.find("h2, h3, h4, h5").first().text().trim();
            parent = parent.parent();
        }
        const link = img.closest("a");
        const linkText = link.length ? `${link.attr("href") || ""} ${link.text()}`.replace(/[-_/]+/g, " ") : "";

        const candidates = [`${img.attr("alt") || ""} ${img.attr("title") || ""}`, heading, linkText, fileWords(url)];
        for (const text of candidates) {
            if (SKIP_IMAGE.test(text)) continue;
            const match = normalizeModel(text);
            if (match) {
                seen.add(url);
                images.push({ url, model: match.model });
                break;
            }
        }
    });
    return images;
}

/** Turns HTML into readable text, keeping line/table structure. */
export function htmlToText(html, baseUrl = "") {
    const $ = cheerio.load(html);
    const jsonLd = extractJsonLd($);
    const images = baseUrl ? extractImages($, baseUrl) : [];

    $("script, style, noscript, svg, iframe, nav, footer, form, link, meta").remove();
    $("br").replaceWith("\n");
    $("td, th").append(" | ");
    $("p, div, li, tr, h1, h2, h3, h4, h5, h6, section, article, table, header").append("\n");

    const text = $("body").text() || $.root().text();
    const cleaned = text
        .split("\n")
        .map((line) => line.replace(/\s+/g, " ").replace(/(\s*\|\s*)+$/, "").trim())
        .filter((line) => line.length > 0 && line !== "|")
        // Drop consecutive duplicate lines (menus repeated by page builders).
        .filter((line, i, all) => line !== all[i - 1])
        .join("\n");

    return { text: cleaned, jsonLd, images, $ };
}

/** Likely pricing pages linked from the homepage, best guesses first. */
function findPriceLinks($, baseUrl) {
    const links = new Map();
    $("a[href]").each((_, el) => {
        const href = $(el).attr("href");
        const label = $(el).text().trim();
        if (!href || SKIP_LINK.test(href)) return;
        let url;
        try {
            url = new URL(href, baseUrl);
        } catch {
            return;
        }
        if (!/^https?:$/.test(url.protocol) || !sameSite(url.href, baseUrl)) return;
        url.hash = "";
        const key = url.href.replace(/\/$/, "");
        if (key === baseUrl.replace(/\/$/, "")) return;

        const haystack = `${url.pathname} ${label}`;
        if (!PRICE_LINK.test(haystack)) return;
        let score = 1;
        if (CITY_PAGE.test(url.pathname)) score = 2;
        if (RATE_PAGE.test(haystack) || LISTING_PATH.test(url.pathname) || LISTING_LABEL.test(label)) score = 3;
        links.set(key, Math.max(links.get(key) || 0, score));
    });
    // Best score first; among equals, shorter (more general) URLs first.
    return [...links.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)
        .map(([url]) => url);
}

async function fetchPage(url) {
    const res = await httpGet(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const type = res.headers.get("content-type") || "";
    if (!/html|text\/plain/i.test(type)) throw new Error(`Not an HTML page (${type}) at ${url}`);
    return { finalUrl: res.url || url, html: await res.text() };
}

/**
 * Reads a company's site: the homepage, any known price pages, and
 * discovered price-looking links, up to MAX_PAGES pages total.
 *
 * returns {
 *   pages:  [{ url, text, images }], // cleaned text + model-tagged photos per page
 *   jsonLd: [{ name, price, ... }], // structured offers, if any
 *   skipped: [{ url, reason }]
 * }
 * throws RobotsBlockedError if robots.txt forbids the homepage.
 */
export async function fetchSite(website, extraPages = []) {
    const home = new URL(website).href;
    const robots = await loadRobots(home);
    if (!isAllowed(robots, home)) throw new RobotsBlockedError(home);

    const queue = [home];
    for (const page of extraPages) {
        try {
            const url = new URL(page, home).href;
            if (sameSite(url, home)) queue.push(url);
        } catch (err) {
            // A malformed configured price page is skipped; the homepage is still read.
            log.warn(`Skipped invalid price page URL "${page}"`, err);
        }
    }

    const pages = [];
    const jsonLd = [];
    const skipped = [];
    const seen = new Set();
    let discovered = false;

    while (queue.length > 0 && pages.length < MAX_PAGES) {
        const url = queue.shift();
        const key = url.replace(/\/$/, "");
        if (seen.has(key)) continue;
        seen.add(key);

        if (!isAllowed(robots, url)) {
            skipped.push({ url, reason: "blocked_by_robots" });
            continue;
        }

        try {
            const { finalUrl, html } = await fetchPage(url);
            // Two different links can redirect to the same page.
            const finalKey = finalUrl.replace(/\/$/, "");
            if (finalKey !== key && seen.has(finalKey)) continue;
            seen.add(finalKey);

            const { text, jsonLd: blocks, images, $ } = htmlToText(html, finalUrl);
            pages.push({ url: finalUrl, text: text.slice(0, MAX_CHARS_PER_PAGE), images });
            jsonLd.push(...blocks);

            // Discover price links from the first page we managed to read.
            if (!discovered) {
                discovered = true;
                for (const link of findPriceLinks($, finalUrl)) {
                    if (!seen.has(link)) queue.push(link);
                }
            }
        } catch (err) {
            if (url === home && pages.length === 0 && queue.length === 0) throw err;
            skipped.push({ url, reason: err.message });
        }
    }

    if (pages.length === 0) {
        throw new Error(skipped[0]?.reason || "No pages could be read.");
    }

    return { pages, jsonLd, skipped };
}

/**
 * Builds the single text block sent to the AI, capped at
 * MAX_TOTAL_CHARS, with a clear header per page.
 */
export function buildAiInput({ pages, jsonLd }) {
    let out = "";
    if (jsonLd.length > 0) {
        out += `=== STRUCTURED DATA (JSON-LD offers) ===\n${JSON.stringify(jsonLd).slice(0, 3000)}\n\n`;
    }
    for (const page of pages) {
        const block = `=== PAGE: ${page.url} ===\n${page.text}\n\n`;
        if (out.length + block.length > MAX_TOTAL_CHARS) {
            out += block.slice(0, Math.max(0, MAX_TOTAL_CHARS - out.length));
            break;
        }
        out += block;
    }
    return out.trim();
}

/**
 * The pages used for anti-hallucination checks. JSON-LD counts as a
 * source too, attributed to the homepage it came from.
 */
/**
 * Picks a photo for a car model: one from the page the price came
 * from if possible, otherwise from any page of the same site.
 */
export function findImageForModel(pages, model, sourceUrl) {
    return findImagesForModel(pages, model, sourceUrl, 1)[0] || "";
}

/**
 * Up to `max` photos of a model from the site, photos from the price's
 * own page first. Used for the gallery on the car detail page.
 */
export function findImagesForModel(pages, model, sourceUrl, max = 6) {
    if (!model) return [];
    const ordered = [...pages].sort((a, b) => (b.url === sourceUrl) - (a.url === sourceUrl));
    const urls = [];
    for (const page of ordered) {
        for (const img of page.images || []) {
            if (img.model === model && !urls.includes(img.url)) urls.push(img.url);
            if (urls.length >= max) return urls;
        }
    }
    return urls;
}

/**
 * The pages used by the anti-hallucination check. JSON-LD offers count as a source too, attributed to the homepage.
 * @param {{pages: Array<{url: string, text: string}>, jsonLd: Array}} site
 * @returns {Array<{url: string, text: string}>}
 */
export function pagesForValidation({ pages, jsonLd }) {
    if (jsonLd.length === 0) return pages;
    return [...pages, { url: pages[0].url, text: JSON.stringify(jsonLd) }];
}

import { distanceTo } from "./geo.js";
import { normalizeModel } from "./normalizeModel.js";
import { requires, ensures, invariant } from "./contracts.js";

// Pure helpers for shaping comparison results. Kept free of database
// calls so they can be unit-tested with plain objects.

/** Public-safe view of a RentalCompany plus its distance from `origin`. */
export function toPublicCompany(company, origin) {
    return {
        id: String(company._id),
        name: company.name,
        area: company.location ? company.area : company.area || "Islamabad (online)",
        distanceKm: distanceTo(origin, company.location),
        location: company.location ? { lat: company.location.lat, lng: company.location.lng } : null,
        phone: company.phone || "",
        whatsapp: company.whatsapp || "",
        website: company.website || "",
        rating: company.rating ?? null,
        ratingCount: company.ratingCount ?? null,
        lastScrapedAt: company.lastScrapedAt || null,
        scrapeStatus: company.scrapeStatus || "never",
    };
}

/** Nearest first; companies with no known location go last, then by name. */
export function compareByDistance(a, b) {
    if (a.distanceKm === null && b.distanceKm !== null) return 1;
    if (b.distanceKm === null && a.distanceKm !== null) return -1;
    if (a.distanceKm !== b.distanceKm) return (a.distanceKm ?? 0) - (b.distanceKm ?? 0);
    return a.name.localeCompare(b.name);
}

function toPublicPrice(price) {
    return {
        id: String(price._id),
        carNameRaw: price.carNameRaw,
        make: price.make,
        model: price.model,
        variant: price.variant,
        year: price.year ?? null,
        category: price.category,
        pricePerDay: price.pricePerDay,
        currency: price.currency || "PKR",
        withDriver: price.withDriver ?? null,
        rateType: price.rateType || "unknown",
        sourceUrl: price.sourceUrl,
        imageUrl: price.imageUrl || "",
        images: price.images?.length ? price.images : price.imageUrl ? [price.imageUrl] : [],
        extractedAt: price.extractedAt,
        isBestPrice: false,
    };
}

/** Flags the single cheapest PKR row (ties: all of them) as best price. */
export function markBestPrice(rows, getPrice = (row) => row.pricePerDay) {
    const pkrRows = rows.filter((row) => (row.currency || "PKR") === "PKR");
    if (pkrRows.length === 0) return rows;
    const min = Math.min(...pkrRows.map(getPrice));
    for (const row of pkrRows) {
        if (getPrice(row) === min) row.isBestPrice = true;
    }
    return rows;
}

/**
 * Groups price rows under their company. Returns only companies that
 * have at least one matching price, each with its prices cheapest
 * first; nearest company first. The single cheapest row overall is
 * flagged isBestPrice.
 */
export function groupPricesByCompany(prices, companies, origin) {
    const byId = new Map();
    for (const company of companies) {
        byId.set(String(company._id), { company: toPublicCompany(company, origin), prices: [] });
    }

    for (const price of prices) {
        const entry = byId.get(String(price.company));
        if (entry) entry.prices.push(toPublicPrice(price));
    }

    const allRows = [];
    const groups = [];
    for (const entry of byId.values()) {
        if (entry.prices.length === 0) continue;
        entry.prices.sort((a, b) => a.pricePerDay - b.pricePerDay);
        entry.minPrice = entry.prices[0].pricePerDay;
        allRows.push(...entry.prices);
        groups.push(entry);
    }
    markBestPrice(allRows);

    groups.sort((a, b) => compareByDistance(a.company, b.company) || a.minPrice - b.minPrice);
    return groups;
}

/** Companies that have no price rows at all (phone / WhatsApp only). */
export function contactOnlyCompanies(companies, companyIdsWithPrices, origin) {
    const withPrices = new Set([...companyIdsWithPrices].map(String));
    return companies
        .filter((company) => !withPrices.has(String(company._id)))
        .map((company) => toPublicCompany(company, origin))
        .sort(compareByDistance);
}

/**
 * Flat rows for model search: one row per price, each carrying its
 * company. Cheapest first, then nearest.
 */
export function buildSearchRows(prices, companies, origin) {
    const byId = new Map(companies.map((company) => [String(company._id), toPublicCompany(company, origin)]));
    const rows = [];
    for (const price of prices) {
        const company = byId.get(String(price.company));
        if (company) rows.push({ ...toPublicPrice(price), company });
    }
    rows.sort((a, b) => a.pricePerDay - b.pricePerDay || compareByDistance(a.company, b.company));
    return markBestPrice(rows);
}

/**
 * Market summary for one model across companies (PKR rows only):
 * how many listings / companies, cheapest, dearest and average price.
 */
export function modelPriceStats(rows) {
    const pkr = rows.filter((row) => (row.currency || "PKR") === "PKR");
    if (pkr.length === 0) return null;
    const prices = pkr.map((row) => row.pricePerDay);
    return {
        listings: pkr.length,
        companies: new Set(pkr.map((row) => String(row.company?.id ?? row.company))).size,
        min: Math.min(...prices),
        max: Math.max(...prices),
        average: Math.round(prices.reduce((sum, p) => sum + p, 0) / prices.length),
    };
}

/**
 * Cars per page when the client doesn't ask for a page size.
 */
export const DEFAULT_PAGE_SIZE = 10;
/**
 * Largest page size a client may request.
 */
export const MAX_PAGE_SIZE = 50;

/** Reads ?page=&limit= safely: page ≥ 1, 1 ≤ limit ≤ 50, default 10. */
export function parsePagination(query = {}) {
    const page = Number.parseInt(query.page, 10);
    const limit = Number.parseInt(query.limit, 10);
    return {
        page: Number.isInteger(page) && page >= 1 ? page : 1,
        limit: Number.isInteger(limit) && limit >= 1 ? Math.min(limit, MAX_PAGE_SIZE) : DEFAULT_PAGE_SIZE,
    };
}

/**
 * Returns one page of `items`. A page past the end is clamped to the
 * last page, so a stale link never shows an empty result.
 *
 * Contract:
 *  - pre:  items is an array; page and limit are integers ≥ 1
 *  - post: the page holds at most `limit` items, and 1 ≤ page ≤ totalPages
 *  - invariant: totalPages ≥ 1 (an empty list is one empty page)
 *
 * @param {Array} items the full, already sorted list
 * @param {{page: number, limit: number}} options requested page and page size
 * @returns {{items: Array, pagination: {page: number, limit: number, totalItems: number, totalPages: number}}}
 * @throws {ContractViolationError} when a precondition fails
 */
export function paginate(items, { page, limit }) {
    requires(Array.isArray(items), "items must be an array");
    requires(Number.isInteger(page) && page >= 1, "page must be an integer ≥ 1");
    requires(Number.isInteger(limit) && limit >= 1, "limit must be an integer ≥ 1");

    const totalItems = items.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const current = Math.min(page, totalPages);
    const start = (current - 1) * limit;
    const pageItems = items.slice(start, start + limit);

    invariant(totalPages >= 1, "totalPages ≥ 1");
    ensures(pageItems.length <= limit, "a page holds at most limit items");
    ensures(current >= 1 && current <= totalPages, "1 ≤ page ≤ totalPages");
    return {
        items: pageItems,
        pagination: { page: current, limit, totalItems, totalPages },
    };
}

/**
 * Paginates grouped prices by CAR ROWS (10 cars per page, not 10
 * companies), keeping the company order, then regroups the page.
 */
export function paginateGroups(groups, options) {
    const rows = groups.flatMap((group) => group.prices.map((price) => ({ group, price })));
    const { items, pagination } = paginate(rows, options);

    const pageGroups = [];
    for (const { group, price } of items) {
        const last = pageGroups[pageGroups.length - 1];
        if (last && last.company.id === group.company.id) last.prices.push(price);
        else pageGroups.push({ company: group.company, minPrice: group.minPrice, prices: [price] });
    }
    return { groups: pageGroups, pagination };
}

// RideHarbor categories map 1:1 onto comparison categories; everything
// else (sedan, van, ...) RideHarbor doesn't stock.
const RIDEHARBOR_CATEGORY = { suv: "suv", luxury: "luxury", sports: "sports" };

/** RideHarbor's own cars (PKR), flagged so the UI can pin them. */
export function toRideHarborRow(car) {
    const match = normalizeModel(car.name) || normalizeModel(car.id);
    return {
        isRideHarbor: true,
        id: car.id,
        name: car.name,
        model: match?.model || car.name,
        category: car.category,
        pricePerDay: car.price,
        currency: "PKR",
        image: car.image,
        url: `/car/${car.id}`,
    };
}

/**
 * RideHarbor's own cars for a comparison category ("all" returns every car).
 * @param {Array} cars active Car documents
 * @param {string} category comparison category
 * @returns {Array} PKR rows flagged isRideHarbor
 */
export function rideHarborCarsForCategory(cars, category) {
    if (!category || category === "all") return cars.map(toRideHarborRow);
    return cars.filter((car) => RIDEHARBOR_CATEGORY[car.category] === category).map(toRideHarborRow);
}

/**
 * RideHarbor's own cars of one canonical model (e.g. "Prado").
 * @param {Array} cars active Car documents
 * @param {string|null} canonicalModel
 * @returns {Array}
 */
export function rideHarborCarsForModel(cars, canonicalModel) {
    if (!canonicalModel) return [];
    return cars.map(toRideHarborRow).filter((row) => row.model === canonicalModel);
}

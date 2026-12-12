import mongoose from "mongoose";
import RentalCompany from "../models/RentalCompany.js";
import CompetitorPrice, { COMPARE_CATEGORIES } from "../models/CompetitorPrice.js";
import Car from "../models/Car.js";
import { parseLocation, DEFAULT_LOCATION } from "../utils/geo.js";
import { normalizeModel } from "../utils/normalizeModel.js";
import {
    toPublicCompany,
    compareByDistance,
    groupPricesByCompany,
    contactOnlyCompanies,
    buildSearchRows,
    rideHarborCarsForCategory,
    rideHarborCarsForModel,
    parsePagination,
    paginate,
    paginateGroups,
    modelPriceStats,
} from "../utils/compareGrouping.js";
import { getAiConfig, assertAiConfigured } from "../services/aiExtractor.js";
import { getCompanySource, isPlacesConfigured } from "../services/companySource.js";
import { refreshAll, getRefreshState, cacheHours } from "../services/priceRefresher.js";
import { recommend } from "../services/recommender.js";
import { parsePreferences } from "../utils/recommend.js";
import { logger } from "../utils/logger.js";

const log = logger.child("compare");

// Public routes here ONLY read from MongoDB. No scraping, no AI and no
// Google Places calls happen on a public request — those run solely
// from the admin-only refresh.

function locationMeta(query) {
    const { point, usedDefaultLocation } = parseLocation(query);
    return {
        origin: point,
        meta: {
            usedDefaultLocation,
            location: usedDefaultLocation ? { ...point, label: DEFAULT_LOCATION.label } : point,
        },
    };
}

async function activeCompanies() {
    return RentalCompany.find({ isActive: true }).lean();
}

/**
 * What every comparison endpoint needs first: the visitor's location
 * (or the E-9 default) and the active companies with their ids.
 * @param {object} query the request's query string
 */
async function comparisonContext(query) {
    const { origin, meta } = locationMeta(query);
    const companies = await activeCompanies();
    return { origin, meta, companies, companyIds: companies.map((c) => c._id) };
}

async function latestExtraction(companyIds) {
    const latest = await CompetitorPrice.findOne({ company: { $in: companyIds } })
        .sort({ extractedAt: -1 })
        .select("extractedAt")
        .lean();
    return latest?.extractedAt || null;
}

/**
 * GET /api/compare/companies?lat=&lng=
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function getCompanies(req, res) {
    const { origin, meta, companies } = await comparisonContext(req.query);

    const counts = await CompetitorPrice.aggregate([
        { $match: { company: { $in: companies.map((c) => c._id) } } },
        { $group: { _id: "$company", count: { $sum: 1 } } },
    ]);
    const countById = new Map(counts.map((row) => [String(row._id), row.count]));

    const list = companies
        .map((company) => ({ ...toPublicCompany(company, origin), priceCount: countById.get(String(company._id)) || 0 }))
        .sort(compareByDistance);

    res.json({ ...meta, companies: list });
}

/**
 * GET /api/compare/prices?lat=&lng=&category=&page=&limit=
 * Paginated by car rows: `limit` (default 10) cars per page. The
 * "Best price" flag is worked out over ALL rows, before paging.
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function getPrices(req, res) {
    const category = String(req.query.category || "all").toLowerCase();
    if (category !== "all" && !COMPARE_CATEGORIES.includes(category)) {
        return res.status(400).json({ message: `category must be "all" or one of: ${COMPARE_CATEGORIES.join(", ")}` });
    }

    const { origin, meta, companies, companyIds } = await comparisonContext(req.query);

    const priceFilter = { company: { $in: companyIds } };
    if (category !== "all") priceFilter.category = category;

    const [prices, idsWithAnyPrice, cars, lastUpdated] = await Promise.all([
        CompetitorPrice.find(priceFilter).lean(),
        CompetitorPrice.distinct("company", { company: { $in: companyIds } }),
        Car.find({ isActive: true }).sort({ category: 1, order: 1 }).lean(),
        latestExtraction(companyIds),
    ]);

    res.json({
        ...meta,
        category,
        currencyNote: "All prices are in PKR per day. Competitor prices are as listed on their own websites.",
        lastUpdated,
        rideHarbor: rideHarborCarsForCategory(cars, category),
        ...paginateGroups(groupPricesByCompany(prices, companies, origin), parsePagination(req.query)),
        contactOnly: contactOnlyCompanies(companies, idsWithAnyPrice, origin),
    });
}

function escapeRegex(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * GET /api/compare/search?model=civic&lat=&lng=&page=&limit=
 * Rows are sorted cheapest first across all pages, then paginated.
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function searchModel(req, res) {
    const query = String(req.query.model || "").trim();
    if (query.length < 2 || query.length > 50) {
        return res.status(400).json({ message: "Type a car model (2–50 characters), e.g. \"civic\"." });
    }

    const { origin, meta, companies, companyIds } = await comparisonContext(req.query);

    // Prefer the canonical model ("LC300" → "Land Cruiser"); otherwise
    // fall back to a plain text match on the stored names.
    const canonical = normalizeModel(query);
    const pattern = new RegExp(escapeRegex(query), "i");
    const priceFilter = canonical
        ? { company: { $in: companyIds }, model: canonical.model }
        : { company: { $in: companyIds }, $or: [{ model: pattern }, { carNameRaw: pattern }, { make: pattern }] };

    const [prices, idsWithAnyPrice, cars] = await Promise.all([
        CompetitorPrice.find(priceFilter).lean(),
        CompetitorPrice.distinct("company", { company: { $in: companyIds } }),
        Car.find({ isActive: true }).lean(),
    ]);

    const { items: rows, pagination } = paginate(buildSearchRows(prices, companies, origin), parsePagination(req.query));

    res.json({
        ...meta,
        query,
        model: canonical?.model || null,
        make: canonical?.make || null,
        category: canonical?.category || null,
        currencyNote: "All prices are in PKR per day. Competitor prices are as listed on their own websites.",
        rideHarbor: rideHarborCarsForModel(cars, canonical?.model),
        rows,
        pagination,
        contactOnly: contactOnlyCompanies(companies, idsWithAnyPrice, origin),
    });
}

/**
 * GET /api/compare/prices/:id?lat=&lng= — public.
 * Everything about one listing for the car detail page: the listing,
 * its company, the same company's other rates for this model, other
 * companies' prices for the same model, a market summary, and
 * RideHarbor's own matching car.
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function getPriceDetail(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "Listing not found." });
    }

    const price = await CompetitorPrice.findById(req.params.id).lean();
    const company = price && (await RentalCompany.findOne({ _id: price.company, isActive: true }).lean());
    if (!price || !company) {
        return res.status(404).json({ message: "Listing not found. Prices may have been refreshed since." });
    }

    const { origin, meta, companies } = await comparisonContext(req.query);

    const [sameModelPrices, cars] = await Promise.all([
        price.model
            ? CompetitorPrice.find({ model: price.model, company: { $in: companies.map((c) => c._id) } }).lean()
            : [],
        Car.find({ isActive: true }).lean(),
    ]);

    // buildSearchRows sorts cheapest first and flags the best price.
    const allRows = buildSearchRows(sameModelPrices.length ? sameModelPrices : [price], companies, origin);
    const listing = allRows.find((row) => row.id === String(price._id)) || buildSearchRows([price], [company], origin)[0];

    res.json({
        ...meta,
        currencyNote: "All prices are in PKR per day. Competitor prices are as listed on their own websites.",
        listing,
        company: toPublicCompany(company, origin),
        sameCompanyRates: allRows.filter((row) => row.company.id === String(company._id) && row.id !== listing.id),
        otherCompanies: allRows.filter((row) => row.company.id !== String(company._id)).slice(0, 12),
        stats: modelPriceStats(allRows),
        rideHarbor: rideHarborCarsForModel(cars, price.model),
    });
}

/**
 * POST /api/compare/recommend — public ("AI Advisor").
 * Body: { purpose, passengers, budget, driver, category, model, notes, lat, lng }
 * Returns the best listing for these needs + up to 2 alternatives, each
 * with a reason. Only trip needs (no personal data) are sent to the AI.
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function getRecommendation(req, res) {
    const { prefs, error } = parsePreferences(req.body || {});
    if (error) return res.status(400).json({ message: error });

    const { origin, meta } = locationMeta(req.body || {});
    const result = await recommend(prefs, origin);
    res.json({ ...meta, preferences: prefs, ...result });
}

/**
 * POST /api/compare/refresh?force=true — admin only.
 * Starts the scrape in the background (it can take a few minutes) and
 * returns immediately; the admin page polls /status for progress.
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function startRefresh(req, res) {
    if (getRefreshState().running) {
        return res.status(409).json({ message: "A refresh is already running." });
    }

    // Tell the admin straight away if no AI key is set, instead of
    // starting a background job that will fail.
    try {
        assertAiConfigured();
    } catch (err) {
        return res.status(400).json({ message: err.message });
    }

    const force = String(req.query.force || "").toLowerCase() === "true";
    refreshAll({ force, log: (line) => log.info(line.trim()) }).catch((err) => log.error("Price refresh failed", err));
    res.status(202).json({ message: "Refresh started.", force, refresh: getRefreshState() });
}

/**
 * GET /api/compare/status — admin only.
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function getStatus(req, res) {
    const companies = await RentalCompany.find().sort({ isActive: -1, name: 1 }).lean();
    const counts = await CompetitorPrice.aggregate([{ $group: { _id: "$company", count: { $sum: 1 } } }]);
    const countById = new Map(counts.map((row) => [String(row._id), row.count]));
    const lastRefresh = companies.reduce((latest, c) => (c.lastScrapedAt && (!latest || c.lastScrapedAt > latest) ? c.lastScrapedAt : latest), null);

    const ai = getAiConfig();
    res.json({
        ai: { provider: ai.provider, model: ai.model, configured: ai.configured },
        companySource: getCompanySource(),
        placesConfigured: isPlacesConfigured(),
        cacheHours: cacheHours(),
        lastRefresh,
        refresh: getRefreshState(),
        totals: {
            companies: companies.length,
            active: companies.filter((c) => c.isActive).length,
            prices: counts.reduce((sum, row) => sum + row.count, 0),
        },
        companies: companies.map((c) => ({
            id: String(c._id),
            name: c.name,
            area: c.area,
            website: c.website,
            source: c.source,
            isActive: c.isActive,
            scrapeStatus: c.scrapeStatus,
            scrapeError: c.scrapeError,
            lastScrapedAt: c.lastScrapedAt,
            priceCount: countById.get(String(c._id)) || 0,
        })),
    });
}

/**
 * PATCH /api/compare/companies/:id — admin only. Show / hide a company.
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function updateCompany(req, res) {
    if (typeof req.body?.isActive !== "boolean") {
        return res.status(400).json({ message: "isActive (true or false) is required." });
    }
    const company = await RentalCompany.findById(req.params.id).catch(() => null);
    if (!company) return res.status(404).json({ message: "Company not found." });

    company.isActive = req.body.isActive;
    await company.save();
    res.json({ company: { id: String(company._id), name: company.name, isActive: company.isActive } });
}

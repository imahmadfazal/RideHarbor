import RentalCompany from "../models/RentalCompany.js";
import CompetitorPrice from "../models/CompetitorPrice.js";
import Car from "../models/Car.js";
import { buildSearchRows, rideHarborCarsForModel, rideHarborCarsForCategory } from "../utils/compareGrouping.js";
import {
    rankListings,
    ruleReason,
    ruleAlternatives,
    buildRecommendPrompt,
    validateAiRecommendation,
    RECOMMEND_SYSTEM_PROMPT,
} from "../utils/recommend.js";
import { generateJson, getAiConfig } from "./aiExtractor.js";
import { logger } from "../utils/logger.js";

const log = logger.child("advisor");

// "AI Advisor": which listing is best for this visitor, and why.
//   1. Rules score every saved listing against the visitor's needs and
//      keep a shortlist of 8 real listings that fit.
//   2. The AI picks the best one + 2 alternatives and explains why in
//      plain language. Its answer is validated: only shortlist ids, and
//      any price it mentions must be real.
//   3. If the AI is unavailable (no key, free limit reached, slow), the
//      rule-based pick and reasons are returned instead, labelled so.
// Only the trip needs and public listing data go to the AI — never any
// personal data.

const AI_TIMEOUT_MS = 25_000;
const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX = 100;
const cache = new Map();

function cacheGet(key) {
    const hit = cache.get(key);
    if (!hit) return null;
    if (Date.now() - hit.at > CACHE_TTL_MS) {
        cache.delete(key);
        return null;
    }
    return hit.value;
}

function cacheSet(key, value) {
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
    cache.set(key, { at: Date.now(), value });
}

/** Clears cached answers (call after prices are refreshed). */
export function clearRecommendationCache() {
    cache.clear();
}

function toCard(item) {
    return {
        id: item.id,
        carNameRaw: item.carNameRaw,
        make: item.make,
        model: item.model,
        variant: item.variant,
        category: item.category,
        pricePerDay: item.pricePerDay,
        currency: item.currency,
        withDriver: item.withDriver,
        rateType: item.rateType,
        imageUrl: item.imageUrl,
        sourceUrl: item.sourceUrl,
        passengers: item.passengers,
        score: item.score,
        reasons: item.reasons,
        company: item.company,
    };
}

const RH_CATEGORY = { suv: "suv", luxury: "luxury", sports: "sports" };

const NOTHING_FITS_MESSAGE =
    "No saved listing fits all of your needs. Try a higher budget, fewer passengers, or 'No preference' for driver or car type.";
const RULE_ADVICE = "Prices change often: call the company to confirm the rate and what's included before you book.";
const AI_NOTES = {
    notConfigured: "No AI key is configured, so this is the rule-based pick.",
    unverified: "The AI's answer couldn't be verified, so this is the rule-based pick.",
    quota: "The AI's free daily limit is used up right now, so this is the rule-based pick.",
    unavailable: "The AI is unavailable right now, so this is the rule-based pick.",
};

/** Active companies, their saved prices and RideHarbor's active fleet. */
async function loadData() {
    const companies = await RentalCompany.find({ isActive: true }).lean();
    const [prices, cars] = await Promise.all([
        CompetitorPrice.find({ company: { $in: companies.map((c) => c._id) } }).lean(),
        Car.find({ isActive: true }).lean(),
    ]);
    return { companies, prices, cars };
}

/** Same question from (roughly) the same place over the same data → same answer. */
function cacheKeyFor(prefs, origin, priceCount) {
    return JSON.stringify({ prefs, lat: origin.lat.toFixed(2), lng: origin.lng.toFixed(2), n: priceCount });
}

/** Result returned when no listing can meet the visitor's needs. */
function noMatchResult(totalListings) {
    return {
        source: "rules",
        topPick: null,
        alternatives: [],
        advice: "",
        matched: 0,
        totalListings,
        message: NOTHING_FITS_MESSAGE,
        rideHarbor: [],
    };
}

/**
 * Asks the AI to choose from the shortlist and validates its answer.
 * @returns {Promise<{answer: object|null, aiNote: string}>} answer is null when the
 *   AI isn't configured, fails, or gives an answer that doesn't pass validation;
 *   aiNote then explains why the rule-based pick is shown.
 */
async function askAi(ai, prefs, shortlist) {
    if (!ai.configured) return { answer: null, aiNote: AI_NOTES.notConfigured };
    try {
        const raw = await generateJson({
            system: RECOMMEND_SYSTEM_PROMPT,
            prompt: buildRecommendPrompt(prefs, shortlist),
            retryDelays: [], // a visitor is waiting: no long retries
            timeoutMs: AI_TIMEOUT_MS,
        });
        const answer = validateAiRecommendation(raw, shortlist, prefs.budget);
        return { answer, aiNote: answer ? "" : AI_NOTES.unverified };
    } catch (err) {
        log.warn("AI recommendation unavailable, using rule-based pick", err);
        return { answer: null, aiNote: /429|limit/i.test(err.message) ? AI_NOTES.quota : AI_NOTES.unavailable };
    }
}

/** The rule-based pick: best-scoring listing plus labelled alternatives. */
function ruleBasedAnswer(shortlist) {
    return {
        topPick: { item: shortlist[0], reason: ruleReason(shortlist[0]) },
        alternatives: ruleAlternatives(shortlist).map(({ item, label }) => ({ item, label, reason: ruleReason(item) })),
        advice: RULE_ADVICE,
    };
}

/** RideHarbor's own car of the same model, else up to 2 of the same category. */
function rideHarborAlternatives(cars, top) {
    const sameModel = rideHarborCarsForModel(cars, top.model);
    if (sameModel.length) return sameModel;
    return RH_CATEGORY[top.category] ? rideHarborCarsForCategory(cars, RH_CATEGORY[top.category]).slice(0, 2) : [];
}

/**
 * Recommends the best listing for these needs, with up to 2 alternatives.
 * @param {object} prefs cleaned preferences from parsePreferences()
 * @param {{lat: number, lng: number}} origin where distances are measured from
 * @returns {Promise<object>} the recommendation (see docs/design/sequence-diagrams.md, flow 5)
 */
export async function recommend(prefs, origin) {
    const { companies, prices, cars } = await loadData();
    const cacheKey = cacheKeyFor(prefs, origin, prices.length);
    const cached = cacheGet(cacheKey);
    if (cached) return { ...cached, cached: true };

    const listings = buildSearchRows(prices, companies, origin);
    const { shortlist, matched } = rankListings(listings, prefs);
    if (shortlist.length === 0) return noMatchResult(listings.length);

    const ai = getAiConfig();
    const { answer: aiAnswer, aiNote } = await askAi(ai, prefs, shortlist);
    const answer = aiAnswer || ruleBasedAnswer(shortlist);
    const top = answer.topPick.item;
    const result = {
        source: aiNote ? "rules" : "ai",
        aiProvider: aiNote ? null : ai.provider,
        aiNote,
        topPick: { listing: toCard(top), reason: answer.topPick.reason },
        alternatives: answer.alternatives.map(({ item, label, reason }) => ({ listing: toCard(item), label, reason })),
        advice: answer.advice,
        matched,
        shortlisted: shortlist.length,
        totalListings: listings.length,
        rideHarbor: rideHarborAlternatives(cars, top),
    };

    // Only cache real AI answers; a rule fallback should retry the AI next time.
    if (result.source === "ai") cacheSet(cacheKey, result);
    return result;
}

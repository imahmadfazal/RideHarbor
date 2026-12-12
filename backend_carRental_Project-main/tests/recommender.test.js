import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import RentalCompany from "../models/RentalCompany.js";
import CompetitorPrice from "../models/CompetitorPrice.js";
import Car from "../models/Car.js";
import { recommend, clearRecommendationCache } from "../services/recommender.js";
import { parsePreferences } from "../utils/recommend.js";

// The AI Advisor service, tested without a database or network:
// the models' find() is stubbed with fixed data and fetch is faked.

const realFetch = globalThis.fetch;
const realFinds = { company: RentalCompany.find, price: CompetitorPrice.find, car: Car.find };
const savedEnv = { ...process.env };
const ORIGIN = { lat: 33.7135, lng: 73.0258 };

const companies = [
    { _id: "c1", name: "Near Co", location: { lat: 33.69, lng: 73.03 }, area: "G-9", rating: 4.9, isActive: true },
    { _id: "c2", name: "Far Co", location: { lat: 33.65, lng: 72.99 }, area: "G-12", isActive: true },
];
const prices = [
    { _id: "p1", company: "c1", model: "Corolla", carNameRaw: "Corolla", category: "sedan", pricePerDay: 6000, withDriver: true, rateType: "local", sourceUrl: "https://near.example" },
    { _id: "p2", company: "c2", model: "Prado", carNameRaw: "Prado", category: "suv", pricePerDay: 15000, withDriver: true, rateType: "outstation", sourceUrl: "https://far.example" },
    { _id: "p3", company: "c2", model: "Alto", carNameRaw: "Alto", category: "hatchback", pricePerDay: 3500, withDriver: true, rateType: "daily", sourceUrl: "https://far.example" },
];
const cars = [{ id: "prado", name: "Toyota Prado", category: "suv", price: 18000, image: "/p.jpg", isActive: true }];

const lean = (data) => () => ({ lean: async () => data });
const geminiReply = (obj) =>
    new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] }), { status: 200 });
let aiCalls;

beforeEach(() => {
    aiCalls = 0;
    clearRecommendationCache();
    RentalCompany.find = lean(companies);
    CompetitorPrice.find = lean(prices);
    Car.find = lean(cars);
    process.env.LOG_LEVEL = "error";
    process.env.AI_PROVIDER = "gemini";
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
});

afterEach(() => {
    RentalCompany.find = realFinds.company;
    CompetitorPrice.find = realFinds.price;
    Car.find = realFinds.car;
    globalThis.fetch = realFetch;
    process.env = { ...savedEnv };
});

function fakeAi(answer) {
    process.env.GEMINI_API_KEY = "test-key";
    globalThis.fetch = async () => {
        aiCalls += 1;
        return typeof answer === "function" ? answer() : geminiReply(answer);
    };
}

test("recommend_noAiKey_returnsRuleBasedPickWithNote", async () => {
    const result = await recommend(parsePreferences({ purpose: "northern", passengers: 5 }).prefs, ORIGIN);
    assert.equal(result.source, "rules");
    assert.match(result.aiNote, /No AI key/);
    assert.equal(result.topPick.listing.model, "Prado"); // only car that fits 5 for mountain roads
    assert.ok(result.topPick.reason.length > 0);
    assert.deepEqual(result.rideHarbor.map((c) => c.id), ["prado"]);
});

test("recommend_aiReturnsValidPick_usesAiAnswer", async () => {
    fakeAi({
        topPick: { id: "p1", reason: "Cheap and close at PKR 6,000 a day." },
        alternatives: [{ id: "p3", label: "Cheaper option", reason: "Only PKR 3,500 a day." }],
        advice: "Call ahead.",
    });
    const result = await recommend(parsePreferences({ purpose: "city", passengers: 2 }).prefs, ORIGIN);
    assert.equal(result.source, "ai");
    assert.equal(result.aiProvider, "gemini");
    assert.equal(result.topPick.listing.id, "p1");
    assert.equal(result.topPick.reason, "Cheap and close at PKR 6,000 a day.");
    assert.equal(result.alternatives[0].listing.id, "p3");
    assert.equal(result.advice, "Call ahead.");
});

test("recommend_aiInventsListing_fallsBackToRules", async () => {
    fakeAi({ topPick: { id: "does-not-exist", reason: "Made up" }, alternatives: [] });
    const result = await recommend(parsePreferences({ purpose: "city" }).prefs, ORIGIN);
    assert.equal(result.source, "rules");
    assert.match(result.aiNote, /couldn't be verified/);
});

test("recommend_aiOverQuota_fallsBackWithQuotaNote", async () => {
    fakeAi(() => new Response(JSON.stringify({ error: { message: "quota" } }), { status: 429 }));
    const result = await recommend(parsePreferences({ purpose: "city" }).prefs, ORIGIN);
    assert.equal(result.source, "rules");
    assert.match(result.aiNote, /free daily limit/);
});

test("recommend_sameQuestionTwice_secondAnswerComesFromCache", async () => {
    fakeAi({ topPick: { id: "p1", reason: "Good pick." }, alternatives: [] });
    const prefs = parsePreferences({ purpose: "city" }).prefs;
    const first = await recommend(prefs, ORIGIN);
    const second = await recommend(prefs, ORIGIN);
    assert.equal(first.cached, undefined);
    assert.equal(second.cached, true);
    assert.equal(aiCalls, 1);
});

test("recommend_nothingFits_returnsNullPickWithAdvice", async () => {
    const result = await recommend(parsePreferences({ passengers: 25 }).prefs, ORIGIN);
    assert.equal(result.topPick, null);
    assert.match(result.message, /No saved listing fits/);
    assert.equal(result.totalListings, 3);
});

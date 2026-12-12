import { test } from "node:test";
import assert from "node:assert/strict";
import {
    parsePreferences,
    scoreListing,
    rankListings,
    passengerCapacity,
    reasonNumbersAreReal,
    validateAiRecommendation,
    ruleAlternatives,
} from "../utils/recommend.js";

const company = (id, distanceKm, rating = null) => ({ id, name: `Co ${id}`, distanceKm, rating });
const listing = (id, model, category, pricePerDay, extra = {}) => ({
    id, model, category, pricePerDay, carNameRaw: model, withDriver: true, rateType: "daily",
    company: company(extra.companyId || id, extra.km ?? null, extra.rating ?? null), ...extra,
});

const corolla = listing("1", "Corolla", "sedan", 6000, { km: 3, rating: 4.9 });
const civic = listing("2", "Civic", "sedan", 9000, { km: 12 });
const prado = listing("3", "Prado", "suv", 15000, { km: 4, rateType: "outstation" });
const hiace = listing("4", "Hiace", "van", 13000, { km: 20 });
const selfDrive = listing("5", "Alto", "hatchback", 4000, { withDriver: false, km: 2 });
const all = [corolla, civic, prado, hiace, selfDrive];

test("parsePreferences validates and strips personal data from notes", () => {
    const { prefs } = parsePreferences({
        purpose: "northern", passengers: "5", budget: "20000", driver: "with", category: "suv", model: "LC300",
        notes: "Call me on 0300 1234567 or a@b.com, see https://x.com — need big boot",
    });
    assert.equal(prefs.passengers, 5);
    assert.equal(prefs.budget, 20000);
    assert.equal(prefs.model, "Land Cruiser");
    assert.doesNotMatch(prefs.notes, /0300|a@b\.com|https/);
    assert.match(prefs.notes, /need big boot/);

    assert.match(parsePreferences({ passengers: "0" }).error, /Passengers/);
    assert.match(parsePreferences({ budget: "50" }).error, /Budget/);
    assert.equal(parsePreferences({ purpose: "moon", driver: "robot" }).prefs.purpose, "");
});

test("passenger capacity by model, then category", () => {
    assert.equal(passengerCapacity({ model: "Hiace", category: "van" }), 12);
    assert.equal(passengerCapacity({ model: "Unknown", category: "7-seater" }), 6);
    assert.equal(passengerCapacity({ model: "Unknown", category: "other" }), null);
});

test("hard filters: too many passengers, wrong driver type, far over budget, wrong category", () => {
    const base = { purpose: "", passengers: null, budget: null, driver: "any", category: "any", model: null };
    assert.equal(scoreListing(corolla, { ...base, passengers: 6 }), null);
    assert.equal(scoreListing(selfDrive, { ...base, driver: "with" }), null);
    assert.equal(scoreListing(corolla, { ...base, driver: "self" }), null);
    assert.equal(scoreListing(civic, { ...base, budget: 7000 }), null); // 9000 > 7000 × 1.15
    assert.equal(scoreListing(prado, { ...base, category: "sedan" }), null);
    assert.ok(scoreListing(civic, { ...base, budget: 8000 })); // 9000 ≤ 8000 × 1.15 → allowed, penalised
});

test("northern trip for 6 with a driver → Prado ranks first", () => {
    const { prefs } = parsePreferences({ purpose: "northern", passengers: 6, driver: "with" });
    const { shortlist } = rankListings(all, prefs);
    assert.equal(shortlist[0].model, "Prado");
    assert.ok(!shortlist.some((i) => i.model === "Corolla")); // only fits 4
});

test("city trip on a budget → cheap nearby sedan wins and reasons mention the budget", () => {
    const { prefs } = parsePreferences({ purpose: "city", passengers: 2, budget: 10000, driver: "with" });
    const { shortlist } = rankListings(all, prefs);
    assert.equal(shortlist[0].model, "Corolla");
    assert.ok(shortlist[0].reasons.some((r) => /under your PKR 10,000 budget/.test(r)));
});

test("asking for a model boosts it to the top", () => {
    const { prefs } = parsePreferences({ model: "civic" });
    assert.equal(rankListings(all, prefs).shortlist[0].model, "Civic");
});

test("shortlist keeps one listing per company+model", () => {
    const twoRates = [listing("a", "Prado", "suv", 15000, { companyId: "x" }), listing("b", "Prado", "suv", 18000, { companyId: "x" })];
    assert.equal(rankListings(twoRates, parsePreferences({}).prefs).shortlist.length, 1);
});

test("reasonNumbersAreReal rejects invented prices, allows real ones and differences", () => {
    const shortlist = [{ pricePerDay: 6000 }, { pricePerDay: 9000 }];
    assert.equal(reasonNumbersAreReal("Only PKR 6,000 a day, PKR 4,000 under your budget", shortlist, 10000), true);
    assert.equal(reasonNumbersAreReal("Just 3,000 more than the Corolla", shortlist, null), true);
    assert.equal(reasonNumbersAreReal("Only PKR 5,500 a day", shortlist, 10000), false);
    assert.equal(reasonNumbersAreReal("Fits 6 people, 3.8 km away", shortlist, null), true); // small numbers ignored
});

test("validateAiRecommendation keeps only real ids and replaces made-up reasons", () => {
    const { shortlist } = rankListings(all, parsePreferences({ purpose: "city" }).prefs);
    const top = shortlist[0];
    const other = shortlist[1];
    const raw = JSON.stringify({
        topPick: { id: top.id, reason: `Great value at PKR ${top.pricePerDay.toLocaleString("en-US")} a day.` },
        alternatives: [
            { id: "fake-id", label: "Invented", reason: "Does not exist" },
            { id: other.id, label: "Cheaper option", reason: "Only PKR 1,234 per day!" }, // invented number
            { id: top.id, label: "Duplicate", reason: "Same as top" },
        ],
        advice: "Confirm by phone.",
    });
    const result = validateAiRecommendation(raw, shortlist, null);
    assert.equal(result.topPick.item.id, top.id);
    assert.match(result.topPick.reason, /Great value/);
    assert.deepEqual(result.alternatives.map((a) => a.item.id), [other.id]);
    assert.doesNotMatch(result.alternatives[0].reason, /1,234/); // replaced by the rule-based reason
    assert.equal(result.advice, "Confirm by phone.");

    assert.equal(validateAiRecommendation(JSON.stringify({ topPick: { id: "nope" } }), shortlist, null), null);
    assert.equal(validateAiRecommendation("not json", shortlist, null), null);
});

test("ruleAlternatives offers a cheaper and a closer option when possible", () => {
    const { shortlist } = rankListings(all, parsePreferences({ purpose: "northern" }).prefs);
    const labels = ruleAlternatives(shortlist).map((a) => a.label);
    assert.ok(labels.length >= 1 && labels.length <= 2);
    assert.ok(labels.includes("Cheaper option"));
});

// ---- specifications (design by contract) ----

test("rankListings_listingsNotAnArray_throwsPreconditionViolation", () => {
    assert.throws(() => rankListings(undefined, parsePreferences({}).prefs), { name: "ContractViolationError" });
});

test("rankListings_limitZero_throwsPreconditionViolation", () => {
    assert.throws(() => rankListings(all, parsePreferences({}).prefs, 0), { name: "ContractViolationError" });
});

test("rankListings_validInput_shortlistSortedAndWithinLimit", () => {
    const { shortlist } = rankListings(all, parsePreferences({ purpose: "city" }).prefs, 3);
    assert.ok(shortlist.length <= 3);
    for (let i = 1; i < shortlist.length; i++) assert.ok(shortlist[i - 1].score >= shortlist[i].score);
});

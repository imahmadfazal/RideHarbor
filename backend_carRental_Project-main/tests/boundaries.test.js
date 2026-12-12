import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLocation } from "../utils/geo.js";
import { parsePagination } from "../utils/compareGrouping.js";
import { parsePreferences, scoreListing } from "../utils/recommend.js";
import { isSanePrice } from "../utils/priceValidation.js";

// Boundary-value tests: for each input, the values on and just outside the
// edge of the valid partition (see docs/test-plan.md).

// ---- parseLocation: lat in [-90, 90], lng in [-180, 180] ----

test("parseLocation_latitudeExactly90_isAccepted", () => {
    assert.equal(parseLocation({ lat: "90", lng: "0" }).usedDefaultLocation, false);
});

test("parseLocation_latitudeJustAbove90_fallsBackToDefault", () => {
    assert.equal(parseLocation({ lat: "90.0001", lng: "0" }).usedDefaultLocation, true);
});

test("parseLocation_latitudeExactlyMinus90_isAccepted", () => {
    assert.equal(parseLocation({ lat: "-90", lng: "0" }).usedDefaultLocation, false);
});

test("parseLocation_longitudeExactly180_isAccepted", () => {
    assert.equal(parseLocation({ lat: "0", lng: "180" }).usedDefaultLocation, false);
});

test("parseLocation_longitudeJustBelowMinus180_fallsBackToDefault", () => {
    assert.equal(parseLocation({ lat: "0", lng: "-180.0001" }).usedDefaultLocation, true);
});

// ---- parsePagination: page ≥ 1, 1 ≤ limit ≤ 50 ----

test("parsePagination_limitExactly50_isKept", () => {
    assert.equal(parsePagination({ limit: "50" }).limit, 50);
});

test("parsePagination_limit51_isCappedAt50", () => {
    assert.equal(parsePagination({ limit: "51" }).limit, 50);
});

test("parsePagination_limitExactly1_isKept", () => {
    assert.equal(parsePagination({ limit: "1" }).limit, 1);
});

test("parsePagination_pageExactly1_isKept", () => {
    assert.equal(parsePagination({ page: "1" }).page, 1);
});

// ---- parsePreferences: passengers 1..30, budget 1,000..500,000 ----

test("parsePreferences_passengersExactly1_isAccepted", () => {
    assert.equal(parsePreferences({ passengers: 1 }).prefs.passengers, 1);
});

test("parsePreferences_passengersExactly30_isAccepted", () => {
    assert.equal(parsePreferences({ passengers: 30 }).prefs.passengers, 30);
});

test("parsePreferences_passengers31_isRejected", () => {
    assert.match(parsePreferences({ passengers: 31 }).error, /Passengers/);
});

test("parsePreferences_passengersNotWholeNumber_isRejected", () => {
    assert.match(parsePreferences({ passengers: 2.5 }).error, /Passengers/);
});

test("parsePreferences_budgetExactly1000_isAccepted", () => {
    assert.equal(parsePreferences({ budget: 1000 }).prefs.budget, 1000);
});

test("parsePreferences_budget999_isRejected", () => {
    assert.match(parsePreferences({ budget: 999 }).error, /Budget/);
});

test("parsePreferences_budgetExactly500000_isAccepted", () => {
    assert.equal(parsePreferences({ budget: 500000 }).prefs.budget, 500000);
});

test("parsePreferences_budget500001_isRejected", () => {
    assert.match(parsePreferences({ budget: 500001 }).error, /Budget/);
});

test("parsePreferences_emptyBudgetAndPassengers_meanNoLimit", () => {
    const { prefs } = parsePreferences({ budget: "", passengers: "" });
    assert.equal(prefs.budget, null);
    assert.equal(prefs.passengers, null);
});

// ---- scoreListing budget partitions: ≤ budget, ≤ 115 % (penalised), > 115 % (excluded) ----

const base = { purpose: "", passengers: null, driver: "any", category: "any", model: null };
const listing = (pricePerDay) => ({ id: "x", model: "Corolla", category: "sedan", pricePerDay, withDriver: true, company: { id: "c", distanceKm: null } });

test("scoreListing_priceExactlyOnBudget_isKeptWithoutPenalty", () => {
    const result = scoreListing(listing(10000), { ...base, budget: 10000 });
    assert.ok(result.reasons.includes("Exactly on your budget"));
});

test("scoreListing_priceExactly115PercentOfBudget_isKeptButPenalised", () => {
    const result = scoreListing(listing(11500), { ...base, budget: 10000 });
    assert.ok(result);
    assert.ok(result.reasons.some((r) => /Slightly over budget/.test(r)));
});

test("scoreListing_priceJustOver115PercentOfBudget_isExcluded", () => {
    assert.equal(scoreListing(listing(11501), { ...base, budget: 10000 }), null);
});

// ---- isSanePrice: integer PKR 1,000..500,000 ----

test("isSanePrice_negativeOrZero_isRejected", () => {
    assert.equal(isSanePrice(0), false);
    assert.equal(isSanePrice(-5000), false);
});

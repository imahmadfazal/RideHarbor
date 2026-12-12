import { test } from "node:test";
import assert from "node:assert/strict";
import { haversineKm, parseLocation, distanceTo, DEFAULT_LOCATION } from "../utils/geo.js";
import {
    groupPricesByCompany,
    buildSearchRows,
    contactOnlyCompanies,
    rideHarborCarsForCategory,
    rideHarborCarsForModel,
} from "../utils/compareGrouping.js";

const E9 = { lat: DEFAULT_LOCATION.lat, lng: DEFAULT_LOCATION.lng };

test("haversineKm_samePoint_returnsZero", () => {
    assert.equal(haversineKm(E9, E9), 0);
});

test("haversineKm_e9ToG9Markaz_isAbout2point6Km", () => {
    const km = haversineKm(E9, { lat: 33.690918, lng: 73.032402 });
    assert.ok(km > 2.3 && km < 2.9, `got ${km}`);
});

test("haversineKm_islamabadToLahore_isAbout270Km", () => {
    const km = haversineKm(E9, { lat: 31.5204, lng: 74.3587 });
    assert.ok(km > 255 && km < 285, `got ${km}`);
});

test("parseLocation_missingOrInvalidInput_fallsBackToE9", () => {
    assert.equal(parseLocation({}).usedDefaultLocation, true);
    assert.equal(parseLocation({ lat: "abc", lng: "73" }).usedDefaultLocation, true);
    assert.equal(parseLocation({ lat: "95", lng: "73" }).usedDefaultLocation, true);
    assert.equal(parseLocation({ lat: "", lng: "" }).usedDefaultLocation, true);

    const ok = parseLocation({ lat: "33.7", lng: "73.05" });
    assert.equal(ok.usedDefaultLocation, false);
    assert.deepEqual(ok.point, { lat: 33.7, lng: 73.05 });
});

test("distanceTo_noLocation_returnsNull", () => {
    assert.equal(distanceTo(E9, null), null);
});

// ---- grouping / sorting ----

const near = { _id: "c1", name: "Near Co", location: { lat: 33.69, lng: 73.03 }, area: "G-9" };
const far = { _id: "c2", name: "Far Co", location: { lat: 33.68, lng: 72.98 }, area: "F-11" };
const online = { _id: "c3", name: "Online Co", location: null, area: "" };
const phoneOnly = { _id: "c4", name: "Phone Co", location: { lat: 33.71, lng: 73.04 }, area: "F-8" };
const companies = [online, far, near, phoneOnly];

const price = (id, company, model, pricePerDay, category = "sedan") => ({
    _id: id, company, model, carNameRaw: model, pricePerDay, category, currency: "PKR", sourceUrl: "https://x",
});

const prices = [
    price("p1", "c1", "Civic", 9000),
    price("p2", "c1", "Corolla", 7000),
    price("p3", "c2", "Civic", 6000),
    price("p4", "c3", "Civic", 5500),
];

test("groupPricesByCompany_mixedCompanies_nearestFirstOnlineLastCheapestFirst", () => {
    const groups = groupPricesByCompany(prices, companies, E9);
    assert.deepEqual(groups.map((g) => g.company.name), ["Near Co", "Far Co", "Online Co"]);
    assert.deepEqual(groups[0].prices.map((p) => p.pricePerDay), [7000, 9000]);
    assert.equal(groups[2].company.distanceKm, null);
    assert.equal(groups[2].company.area, "Islamabad (online)");
});

test("groupPricesByCompany_severalPrices_flagsOnlyCheapestAsBest", () => {
    const groups = groupPricesByCompany(prices, companies, E9);
    const best = groups.flatMap((g) => g.prices).filter((p) => p.isBestPrice);
    assert.deepEqual(best.map((p) => p.pricePerDay), [5500]);
});

test("buildSearchRows_sameModelPrices_cheapestFirstWithCompany", () => {
    const civic = prices.filter((p) => p.model === "Civic");
    const rows = buildSearchRows(civic, companies, E9);
    assert.deepEqual(rows.map((r) => r.pricePerDay), [5500, 6000, 9000]);
    assert.equal(rows[0].company.name, "Online Co");
    assert.equal(rows[0].isBestPrice, true);
    assert.equal(rows[1].isBestPrice, false);
});

test("contactOnlyCompanies_companiesWithoutPrices_returnsOnlyThose", () => {
    const list = contactOnlyCompanies(companies, ["c1", "c2", "c3"], E9);
    assert.deepEqual(list.map((c) => c.name), ["Phone Co"]);
});

test("rideHarborRows_categoryOrModel_returnsPkrRowsForMatches", () => {
    const cars = [
        { id: "prado", name: "Toyota Prado", category: "suv", price: 289, image: "/a.jpg" },
        { id: "audi-r8", name: "Audi R8", category: "sports", price: 299, image: "/b.jpg" },
    ];
    const suv = rideHarborCarsForCategory(cars, "suv");
    assert.equal(suv.length, 1);
    assert.equal(suv[0].currency, "PKR");
    assert.equal(suv[0].isRideHarbor, true);

    assert.equal(rideHarborCarsForCategory(cars, "sedan").length, 0);
    assert.equal(rideHarborCarsForCategory(cars, "all").length, 2);
    assert.deepEqual(rideHarborCarsForModel(cars, "Prado").map((r) => r.id), ["prado"]);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { scoreListing } from "../utils/recommend.js";

// Characterization ("golden master") test for scoreListing.
//
// It scores 300 varied listings against 630 preference combinations
// (189,000 results) and compares a SHA-256 fingerprint of every score and
// every reason with the fingerprint recorded from the original
// implementation. Any refactoring that changes even one score or the order
// of one reason makes this test fail.

// Small deterministic pseudo-random generator, so the inputs are the same on every run.
function lcg(seed) {
    let state = seed;
    return () => {
        state = (state * 1103515245 + 12345) % 2147483648;
        return state / 2147483648;
    };
}
const pick = (rand, values) => values[Math.floor(rand() * values.length)];

function makeListings() {
    const rand = lcg(42);
    return Array.from({ length: 300 }, (_, i) => ({
        id: `l${i}`,
        model: pick(rand, ["Corolla", "Prado", "Hiace", "Alto", "BR-V", "Coaster", "Unknown"]),
        category: pick(rand, ["sedan", "suv", "van", "hatchback", "7-seater", "luxury", "sports", "other"]),
        withDriver: pick(rand, [true, false, null]),
        rateType: pick(rand, ["local", "outstation", "daily", "unknown"]),
        pricePerDay: pick(rand, [3000, 6000, 9000, 10000, 11500, 11501, 15000, 20000, 23000]),
        imageUrl: pick(rand, ["", "https://x/photo.jpg"]),
        company: {
            id: `c${i % 9}`,
            distanceKm: pick(rand, [null, 2.5, 5, 7.3, 10, 15, 20, 31]),
            rating: pick(rand, [null, 4.4, 4.5, 4.7, 4.8, 5]),
        },
    }));
}

/** Every combination of the given option lists (cartesian product), in a fixed order. */
function combinations(options) {
    return Object.entries(options).reduce(
        (combos, [key, values]) => combos.flatMap((combo) => values.map((value) => ({ ...combo, [key]: value }))),
        [{}]
    );
}

function makePreferences() {
    return combinations({
        purpose: ["", "city", "airport", "outstation", "northern", "wedding", "business"],
        driver: ["any", "with", "self"],
        passengers: [null, 1, 4, 6, 13],
        budget: [null, 10000, 20000],
        model: [null, "Prado"],
    }).map((prefs) => ({ ...prefs, category: "any", notes: "" }));
}

function fingerprint() {
    const listings = makeListings();
    const priceRange = { min: 3000, max: 23000 };
    const hash = createHash("sha256");
    for (const prefs of makePreferences()) {
        for (const listing of listings) {
            hash.update(JSON.stringify(scoreListing(listing, prefs, priceRange)));
        }
    }
    return hash.digest("hex");
}

test("scoreListing_189000Combinations_matchOriginalImplementation", () => {
    assert.equal(fingerprint(), "9c306e407c84c1aabd6e227bdac283ef75dfe9902a0d1202bd1ded881973a7a4");
});

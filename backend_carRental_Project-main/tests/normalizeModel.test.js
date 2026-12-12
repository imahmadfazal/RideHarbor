import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeModel, normalizeExtractedCar } from "../utils/normalizeModel.js";
import { COMPARE_CATEGORIES } from "../models/CompetitorPrice.js";

const modelOf = (text) => normalizeModel(text)?.model ?? null;

test("normalizeModel_civicSpellings_returnsCivic", () => {
    for (const text of ["civic", "Honda Civic Oriel", "civic rs", "HONDA CIVIC 1.8 i-VTEC", "Civic Turbo"]) {
        assert.equal(modelOf(text), "Civic", text);
    }
});

test("normalizeModel_landCruiserAliases_returnsLandCruiser", () => {
    for (const text of ["land cruiser", "LC300", "Toyota Land Cruiser V8", "V8", "landcruiser zx"]) {
        assert.equal(modelOf(text), "Land Cruiser", text);
    }
});

test("normalizeModel_landCruiserPrado_returnsPrado", () => {
    assert.equal(modelOf("Toyota Land Cruiser Prado TX"), "Prado");
    assert.equal(modelOf("prado"), "Prado");
});

test("normalizeModel_rangeRoverV8_returnsRangeRover", () => {
    assert.equal(modelOf("Range Rover Sport V8"), "Range Rover");
});

test("normalizeModel_hiaceOrGrandCabin_returnsHiaceVan", () => {
    assert.deepEqual(normalizeModel("Toyota Grand Cabin"), { make: "Toyota", model: "Hiace", category: "van" });
    assert.equal(modelOf("hiace"), "Hiace");
});

test("normalizeModel_corollaVariantsAndCross_distinguishesThem", () => {
    assert.equal(modelOf("Corolla GLi"), "Corolla");
    assert.equal(modelOf("Toyota Corolla Altis Grande 1.8"), "Corolla");
    assert.equal(modelOf("Corolla Cross Hybrid"), "Corolla Cross");
});

test("normalizeModel_brvSpellings_returnsBRV", () => {
    for (const text of ["BRV", "Honda BR-V", "br v"]) assert.equal(modelOf(text), "BR-V", text);
});

test("normalizeModel_rideHarborFleetNames_returnsCanonicalModels", () => {
    assert.equal(modelOf("Toyota Prado"), "Prado");
    assert.equal(modelOf("Toyota Fortuner"), "Fortuner");
    assert.equal(modelOf("Mercedes S-Class"), "S-Class");
    assert.equal(modelOf("Lamborghini Huracán"), "Huracan");
    assert.equal(modelOf("mercedes-amg-gt"), "AMG GT");
});

test("normalizeModel_unknownOrEmptyText_returnsNull", () => {
    assert.equal(normalizeModel("spaceship"), null);
    assert.equal(normalizeModel(""), null);
    assert.equal(normalizeModel(null), null);
});

test("normalizeModel_aliasInsideAnotherWord_doesNotMatch", () => {
    // "cultus" contains no alias like "city"; "capacity" must not match "city".
    assert.equal(modelOf("seating capacity"), null);
});

test("normalizeExtractedCar_unknownModel_fallsBackToAiNames", () => {
    const out = normalizeExtractedCar(
        { make: "chery", model: "tiggo 8", carNameRaw: "Chery Tiggo 8", category: "suv" },
        COMPARE_CATEGORIES
    );
    assert.deepEqual(out, { make: "Chery", model: "Tiggo 8", category: "suv" });

    const bad = normalizeExtractedCar({ model: "mystery", category: "spaceship" }, COMPARE_CATEGORIES);
    assert.equal(bad.category, "other");
});

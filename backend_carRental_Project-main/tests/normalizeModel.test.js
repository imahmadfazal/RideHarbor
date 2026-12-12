import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeModel, normalizeExtractedCar } from "../utils/normalizeModel.js";
import { COMPARE_CATEGORIES } from "../models/CompetitorPrice.js";

const modelOf = (text) => normalizeModel(text)?.model ?? null;

test("Civic spellings all map to Civic", () => {
    for (const text of ["civic", "Honda Civic Oriel", "civic rs", "HONDA CIVIC 1.8 i-VTEC", "Civic Turbo"]) {
        assert.equal(modelOf(text), "Civic", text);
    }
});

test("Land Cruiser aliases", () => {
    for (const text of ["land cruiser", "LC300", "Toyota Land Cruiser V8", "V8", "landcruiser zx"]) {
        assert.equal(modelOf(text), "Land Cruiser", text);
    }
});

test("Prado wins over Land Cruiser", () => {
    assert.equal(modelOf("Toyota Land Cruiser Prado TX"), "Prado");
    assert.equal(modelOf("prado"), "Prado");
});

test("Range Rover V8 is not a Land Cruiser", () => {
    assert.equal(modelOf("Range Rover Sport V8"), "Range Rover");
});

test("Hiace / Grand Cabin are vans", () => {
    assert.deepEqual(normalizeModel("Toyota Grand Cabin"), { make: "Toyota", model: "Hiace", category: "van" });
    assert.equal(modelOf("hiace"), "Hiace");
});

test("Corolla variants and Corolla Cross", () => {
    assert.equal(modelOf("Corolla GLi"), "Corolla");
    assert.equal(modelOf("Toyota Corolla Altis Grande 1.8"), "Corolla");
    assert.equal(modelOf("Corolla Cross Hybrid"), "Corolla Cross");
});

test("BR-V spellings", () => {
    for (const text of ["BRV", "Honda BR-V", "br v"]) assert.equal(modelOf(text), "BR-V", text);
});

test("RideHarbor fleet names normalize", () => {
    assert.equal(modelOf("Toyota Prado"), "Prado");
    assert.equal(modelOf("Toyota Fortuner"), "Fortuner");
    assert.equal(modelOf("Mercedes S-Class"), "S-Class");
    assert.equal(modelOf("Lamborghini Huracán"), "Huracan");
    assert.equal(modelOf("mercedes-amg-gt"), "AMG GT");
});

test("unknown text returns null", () => {
    assert.equal(normalizeModel("spaceship"), null);
    assert.equal(normalizeModel(""), null);
    assert.equal(normalizeModel(null), null);
});

test("whole-word matching (no partial hits)", () => {
    // "cultus" contains no alias like "city"; "capacity" must not match "city".
    assert.equal(modelOf("seating capacity"), null);
});

test("normalizeExtractedCar falls back to the AI's own names", () => {
    const out = normalizeExtractedCar(
        { make: "chery", model: "tiggo 8", carNameRaw: "Chery Tiggo 8", category: "suv" },
        COMPARE_CATEGORIES
    );
    assert.deepEqual(out, { make: "Chery", model: "Tiggo 8", category: "suv" });

    const bad = normalizeExtractedCar({ model: "mystery", category: "spaceship" }, COMPARE_CATEGORIES);
    assert.equal(bad.category, "other");
});

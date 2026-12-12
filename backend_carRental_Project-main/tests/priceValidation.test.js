import { test } from "node:test";
import assert from "node:assert/strict";
import { extractNumbers, priceAppearsInText, validateExtractedPrices, isSanePrice } from "../utils/priceValidation.js";

test("extractNumbers_differentStyles_readsAllAsIntegers", () => {
    const numbers = extractNumbers("Corolla Rs. 7,000/- per day, Civic 6000, BRV 7.5k, Prado 1,00,000 weekly");
    for (const n of [7000, 6000, 7500, 100000]) assert.ok(numbers.has(n), `missing ${n}`);
});

test("priceAppearsInText_kNotation_matchesThousands", () => {
    assert.ok(priceAppearsInText(7000, "Corolla only 7k/day"));
    assert.ok(priceAppearsInText(7000, "Corolla 7 K per day"));
});

test("priceAppearsInText_numberNotInText_returnsFalse", () => {
    assert.equal(priceAppearsInText(8000, "Corolla 7,000 per day"), false);
    assert.equal(priceAppearsInText(700, "Corolla 7,000 per day"), false);
});

test("isSanePrice_boundaryValues_acceptsOnly1000To500000", () => {
    assert.equal(isSanePrice(999), false);
    assert.equal(isSanePrice(1000), true);
    assert.equal(isSanePrice(500000), true);
    assert.equal(isSanePrice(500001), false);
    assert.equal(isSanePrice(NaN), false);
});

test("validateExtractedPrices_mixedItems_keepsRealPricesWithSourcePage", () => {
    const pages = [
        { url: "https://example.com/", text: "Welcome. Call 0300 1234567" },
        { url: "https://example.com/rates", text: "Toyota Corolla | 7,000 | Honda Civic | 6,000" },
    ];
    const items = [
        { model: "Corolla", pricePerDay: 7000 },
        { model: "Civic", pricePerDay: 6000 },
        { model: "Prado", pricePerDay: 25000 }, // invented by the AI
        { model: "Alto", pricePerDay: 500 }, // too cheap to be real
    ];
    const { kept, rejected } = validateExtractedPrices(items, pages);

    assert.deepEqual(kept.map((k) => k.model), ["Corolla", "Civic"]);
    assert.equal(kept[0].sourceUrl, "https://example.com/rates");
    assert.deepEqual(rejected.map((r) => r.reason), ["not_in_source_text", "out_of_range"]);
});

test("validateExtractedPrices_nonIntegerOrMissingPrice_rejectsThem", () => {
    const { kept } = validateExtractedPrices(
        [{ model: "X", pricePerDay: NaN }, { model: "Y", pricePerDay: 7000.5 }],
        [{ url: "u", text: "7000.5 NaN" }]
    );
    assert.equal(kept.length, 0);
});

// ---- specifications (design by contract) ----

test("validateExtractedPrices_itemsNotAnArray_throwsPreconditionViolation", () => {
    assert.throws(() => validateExtractedPrices(null, [{ url: "u", text: "7000" }]), { name: "ContractViolationError" });
});

test("validateExtractedPrices_pagesNotAnArray_throwsPreconditionViolation", () => {
    assert.throws(() => validateExtractedPrices([{ pricePerDay: 7000 }], "7000"), { name: "ContractViolationError" });
});

test("validateExtractedPrices_anyInput_everyItemIsKeptOrRejected", () => {
    const items = [{ pricePerDay: 7000 }, { pricePerDay: 1 }, { pricePerDay: 9999 }];
    const { kept, rejected } = validateExtractedPrices(items, [{ url: "u", text: "Corolla 7,000" }]);
    assert.equal(kept.length + rejected.length, items.length);
});

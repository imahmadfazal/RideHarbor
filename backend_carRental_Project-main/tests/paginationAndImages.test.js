import { test } from "node:test";
import assert from "node:assert/strict";
import * as cheerio from "cheerio";
import { parsePagination, paginate, paginateGroups, modelPriceStats } from "../utils/compareGrouping.js";
import { extractImages, findImageForModel, findImagesForModel } from "../services/siteFetcher.js";

// ---- pagination ----

test("parsePagination: defaults, bad input and the 50 cap", () => {
    assert.deepEqual(parsePagination({}), { page: 1, limit: 10 });
    assert.deepEqual(parsePagination({ page: "3", limit: "5" }), { page: 3, limit: 5 });
    assert.deepEqual(parsePagination({ page: "-2", limit: "abc" }), { page: 1, limit: 10 });
    assert.deepEqual(parsePagination({ page: "1.5", limit: "999" }), { page: 1, limit: 50 });
});

test("paginate: 16 items → page 2 has 6 items", () => {
    const items = Array.from({ length: 16 }, (_, i) => i + 1);
    const first = paginate(items, { page: 1, limit: 10 });
    assert.deepEqual(first.items, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    assert.deepEqual(first.pagination, { page: 1, limit: 10, totalItems: 16, totalPages: 2 });

    const second = paginate(items, { page: 2, limit: 10 });
    assert.deepEqual(second.items, [11, 12, 13, 14, 15, 16]);
});

test("paginate: a page past the end is clamped; empty list is one empty page", () => {
    const result = paginate([1, 2, 3], { page: 9, limit: 10 });
    assert.equal(result.pagination.page, 1);
    assert.deepEqual(result.items, [1, 2, 3]);

    const empty = paginate([], { page: 1, limit: 10 });
    assert.deepEqual(empty.pagination, { page: 1, limit: 10, totalItems: 0, totalPages: 1 });
});

test("paginateGroups pages by CAR rows and keeps company grouping", () => {
    const company = (id) => ({ id, name: id });
    const groups = [
        { company: company("a"), minPrice: 1, prices: [1, 2, 3, 4, 5, 6, 7].map((p) => ({ id: `a${p}` })) },
        { company: company("b"), minPrice: 1, prices: [1, 2, 3, 4, 5, 6].map((p) => ({ id: `b${p}` })) },
    ];
    const page1 = paginateGroups(groups, { page: 1, limit: 10 });
    assert.equal(page1.pagination.totalItems, 13);
    assert.deepEqual(page1.groups.map((g) => [g.company.id, g.prices.length]), [["a", 7], ["b", 3]]);

    const page2 = paginateGroups(groups, { page: 2, limit: 10 });
    assert.deepEqual(page2.groups.map((g) => [g.company.id, g.prices.length]), [["b", 3]]);
    assert.deepEqual(page2.groups[0].prices.map((p) => p.id), ["b4", "b5", "b6"]);
});

// ---- car images ----

const html = `<html><body>
    <header><img src="/logo-civic.png" alt="Honda Civic logo"></header>
    <div class="card"><img src="/up/a1.jpg" alt="Toyota Corolla GLi for rent"><h3>Corolla</h3></div>
    <div class="card"><div><img data-src="/up/b2.webp" src="data:image/gif;base64,AAA"></div><h3>Honda Civic Oriel</h3></div>
    <a href="/cars/toyota-prado/"><img src="/up/c3.jpg"></a>
    <img src="/up/toyota-fortuner-white.jpg">
    <img src="/up/random.jpg" alt="Our happy customers">
    <img src="/icons/whatsapp.png" alt="Prado">
</body></html>`;

test("extractImages tags photos with the car model and skips logos/icons", () => {
    const images = extractImages(cheerio.load(html), "https://example.com/cars/");
    assert.deepEqual(images, [
        { url: "https://example.com/up/a1.jpg", model: "Corolla" }, // alt text
        { url: "https://example.com/up/b2.webp", model: "Civic" }, // lazy-load + card heading
        { url: "https://example.com/up/c3.jpg", model: "Prado" }, // surrounding link
        { url: "https://example.com/up/toyota-fortuner-white.jpg", model: "Fortuner" }, // file name
    ]);
});

test("findImageForModel prefers the page the price came from", () => {
    const pages = [
        { url: "https://x/", images: [{ url: "https://x/home-civic.jpg", model: "Civic" }] },
        { url: "https://x/cars", images: [{ url: "https://x/cars-civic.jpg", model: "Civic" }] },
    ];
    assert.equal(findImageForModel(pages, "Civic", "https://x/cars"), "https://x/cars-civic.jpg");
    assert.equal(findImageForModel(pages, "Civic", "https://x/other"), "https://x/home-civic.jpg");
    assert.equal(findImageForModel(pages, "Prado", "https://x/cars"), "");
});

test("findImagesForModel: own page first, no duplicates, capped", () => {
    const pages = [
        { url: "https://x/", images: [{ url: "https://x/a.jpg", model: "Civic" }, { url: "https://x/p.jpg", model: "Prado" }] },
        { url: "https://x/cars", images: [{ url: "https://x/b.jpg", model: "Civic" }, { url: "https://x/a.jpg", model: "Civic" }] },
    ];
    assert.deepEqual(findImagesForModel(pages, "Civic", "https://x/cars"), ["https://x/b.jpg", "https://x/a.jpg"]);
    assert.deepEqual(findImagesForModel(pages, "Civic", "https://x/cars", 1), ["https://x/b.jpg"]);
    assert.deepEqual(findImagesForModel(pages, "", "https://x/cars"), []);
});

test("modelPriceStats summarises the market for one model", () => {
    const rows = [
        { pricePerDay: 5000, company: { id: "a" } },
        { pricePerDay: 8000, company: { id: "a" } },
        { pricePerDay: 7000, company: { id: "b" } },
        { pricePerDay: 289, currency: "USD", company: { id: "rh" } }, // ignored: not PKR
    ];
    assert.deepEqual(modelPriceStats(rows), { listings: 3, companies: 2, min: 5000, max: 8000, average: 6667 });
    assert.equal(modelPriceStats([]), null);
});

// ---- specifications (design by contract) ----

test("paginate_pageBelowOne_throwsPreconditionViolation", () => {
    assert.throws(() => paginate([1, 2, 3], { page: 0, limit: 10 }), { name: "ContractViolationError" });
});

test("paginate_limitBelowOne_throwsPreconditionViolation", () => {
    assert.throws(() => paginate([1, 2, 3], { page: 1, limit: 0 }), { name: "ContractViolationError" });
});

test("paginate_itemsNotAnArray_throwsPreconditionViolation", () => {
    assert.throws(() => paginate(null, { page: 1, limit: 10 }), { name: "ContractViolationError" });
});

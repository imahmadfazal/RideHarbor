import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText, buildAiInput } from "../services/siteFetcher.js";
import { parseAiResponse } from "../services/aiExtractor.js";

test("htmlToText drops scripts/nav/footer and keeps table rows readable", () => {
    const html = `<html><body>
        <nav>Home | About</nav>
        <script>var secret = 123456;</script>
        <h1>Our Rates</h1>
        <table><tr><td>Toyota Corolla</td><td>Rs. 7,000</td></tr><tr><td>Honda Civic</td><td>Rs. 9,000</td></tr></table>
        <footer>Copyright 2026</footer>
    </body></html>`;
    const { text } = htmlToText(html);
    assert.match(text, /Toyota Corolla \| Rs\. 7,000/);
    assert.match(text, /Honda Civic \| Rs\. 9,000/);
    assert.doesNotMatch(text, /secret|Copyright|About/);
});

test("htmlToText reads JSON-LD offers", () => {
    const html = `<html><head><script type="application/ld+json">
        {"@type":"Product","name":"Toyota Corolla","offers":{"@type":"Offer","price":"7000","priceCurrency":"PKR"}}
    </script></head><body>Hi</body></html>`;
    const { jsonLd } = htmlToText(html);
    assert.deepEqual(jsonLd, [{ name: "Toyota Corolla", price: "7000", currency: "PKR", unit: "" }]);
});

test("buildAiInput labels each page and stays under the cap", () => {
    const big = "x".repeat(20_000);
    const input = buildAiInput({ pages: [{ url: "https://a/", text: "Corolla 7000" }, { url: "https://a/b", text: big }], jsonLd: [] });
    assert.match(input, /=== PAGE: https:\/\/a\/ ===/);
    assert.ok(input.length <= 15_000);
});

test("parseAiResponse accepts {cars:[...]}, fenced JSON, and cleans fields", () => {
    const raw = '```json\n{"cars":[{"carNameRaw":"Corolla GLi","make":"Toyota","model":"Corolla","pricePerDay":"7,000","withDriver":true,"rateType":"local","category":"sedan"},{"carNameRaw":"","model":""}]}\n```';
    const items = parseAiResponse(raw);
    assert.equal(items.length, 1);
    assert.equal(items[0].pricePerDay, 7000);
    assert.equal(items[0].withDriver, true);
    assert.equal(items[0].rateType, "local");
    assert.equal(items[0].currency, "PKR");
});

test("parseAiResponse: bad enum values fall back safely; invalid JSON throws", () => {
    const [item] = parseAiResponse('{"cars":[{"model":"X","pricePerDay":5000,"rateType":"weekly","category":"spaceship","withDriver":"yes"}]}');
    assert.equal(item.rateType, "unknown");
    assert.equal(item.category, "other");
    assert.equal(item.withDriver, null);
    assert.throws(() => parseAiResponse("not json"), /valid JSON/);
});

import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
    getAiConfig,
    assertAiConfigured,
    generateJson,
    extractPrices,
    AiNotConfiguredError,
} from "../services/aiExtractor.js";

// The AI client, tested offline: global fetch is replaced by a fake that
// records each request and answers like Gemini / Groq would.

const realFetch = globalThis.fetch;
const savedEnv = { ...process.env };
let requests;

const geminiReply = (text) =>
    new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
const groqReply = (text) =>
    new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status: 200 });
const errorReply = (status, message = "") =>
    new Response(JSON.stringify({ error: { message } }), { status });

/** Fake fetch: answers from a list of responders, one per call, and records the request. */
function fakeFetch(...responders) {
    let call = 0;
    globalThis.fetch = async (url, options) => {
        requests.push({ url: String(url), options, body: JSON.parse(options.body) });
        const responder = responders[Math.min(call++, responders.length - 1)];
        return responder(String(url));
    };
}

beforeEach(() => {
    requests = [];
    process.env.LOG_LEVEL = "error";
    process.env.AI_PROVIDER = "gemini";
    process.env.GEMINI_API_KEY = "test-gemini-key";
    delete process.env.GEMINI_MODEL;
    delete process.env.GROQ_API_KEY;
    delete process.env.GROQ_MODEL;
});

afterEach(() => {
    globalThis.fetch = realFetch;
    process.env = { ...savedEnv };
});

// ---- configuration ----

test("getAiConfig_geminiWithKey_isConfiguredWithDefaultModel", () => {
    assert.deepEqual(getAiConfig(), { provider: "gemini", model: "gemini-4-hydrogen", configured: true });
});

test("getAiConfig_groqProviderWithoutKey_isNotConfigured", () => {
    process.env.AI_PROVIDER = "groq";
    const config = getAiConfig();
    assert.equal(config.provider, "groq");
    assert.equal(config.model, "llama-3.3-70b-versatile");
    assert.equal(config.configured, false);
});

test("assertAiConfigured_missingKey_throwsAiNotConfiguredError", () => {
    delete process.env.GEMINI_API_KEY;
    assert.throws(() => assertAiConfigured(), (err) => err instanceof AiNotConfiguredError && /GEMINI_API_KEY/.test(err.message));
});

test("assertAiConfigured_unknownProvider_throwsAiNotConfiguredError", () => {
    process.env.AI_PROVIDER = "openai";
    assert.throws(() => assertAiConfigured(), /AI_PROVIDER must be "gemini" or "groq"/);
});

// ---- requests and responses ----

test("generateJson_geminiAnswers_returnsTextAndSendsKeyInHeaderNotUrl", async () => {
    fakeFetch(() => geminiReply('{"ok":true}'));
    const text = await generateJson({ system: "sys", prompt: "hi", retryDelays: [] });

    assert.equal(text, '{"ok":true}');
    assert.equal(requests.length, 1);
    assert.match(requests[0].url, /models\/gemini-4-hydrogen:generateContent$/);
    assert.equal(requests[0].options.headers["x-goog-api-key"], "test-gemini-key");
    assert.doesNotMatch(requests[0].url, /test-gemini-key/);
    assert.equal(requests[0].body.generationConfig.responseMimeType, "application/json");
    assert.equal(requests[0].body.systemInstruction.parts[0].text, "sys");
});

test("generateJson_groqProvider_usesJsonModeChatCompletions", async () => {
    process.env.AI_PROVIDER = "groq";
    process.env.GROQ_API_KEY = "test-groq-key";
    fakeFetch(() => groqReply('{"ok":1}'));
    const text = await generateJson({ system: "sys", prompt: "hi", retryDelays: [] });

    assert.equal(text, '{"ok":1}');
    assert.match(requests[0].url, /api\.groq\.com\/openai\/v1\/chat\/completions$/);
    assert.equal(requests[0].options.headers.Authorization, "Bearer test-groq-key");
    assert.deepEqual(requests[0].body.response_format, { type: "json_object" });
});

test("generateJson_geminiBusyThenOk_retriesAndSucceeds", async () => {
    fakeFetch(() => errorReply(503, "high demand"), () => geminiReply('{"second":true}'));
    const text = await generateJson({ system: "s", prompt: "p", retryDelays: [1] });
    assert.equal(text, '{"second":true}');
    assert.equal(requests.length, 2);
});

test("generateJson_geminiOverLimitAndGroqKeySet_fallsBackToGroq", async () => {
    process.env.GROQ_API_KEY = "test-groq-key";
    fakeFetch((url) => (url.includes("googleapis") ? errorReply(429, "quota") : groqReply('{"from":"groq"}')));
    const text = await generateJson({ system: "s", prompt: "p", retryDelays: [] });
    assert.equal(text, '{"from":"groq"}');
    assert.deepEqual(requests.map((r) => new URL(r.url).hostname), ["generativelanguage.googleapis.com", "api.groq.com"]);
});

test("generateJson_geminiOverLimitNoBackup_throwsFreeTierMessage", async () => {
    fakeFetch(() => errorReply(429));
    await assert.rejects(generateJson({ system: "s", prompt: "p", retryDelays: [] }), /free-tier limit reached \(429\)/);
});

test("generateJson_badKey_throwsWithoutRetryOrFallback", async () => {
    process.env.GROQ_API_KEY = "test-groq-key";
    fakeFetch(() => errorReply(401));
    await assert.rejects(generateJson({ system: "s", prompt: "p", retryDelays: [1, 1] }), /rejected the API key \(401\)/);
    assert.equal(requests.length, 1); // a wrong key is not a temporary problem
});

test("generateJson_unknownModel_throwsModelNotFound", async () => {
    fakeFetch(() => errorReply(404, "models/x is not found"));
    await assert.rejects(generateJson({ system: "s", prompt: "p", retryDelays: [] }), /model not found \(404\)/);
});

test("generateJson_errorBodyNotJson_stillReportsStatus", async () => {
    fakeFetch(() => new Response("<html>Bad gateway</html>", { status: 500 }));
    await assert.rejects(generateJson({ system: "s", prompt: "p", retryDelays: [] }), /busy right now \(500\)/);
});

test("extractPrices_validAiReply_returnsCleanItems", async () => {
    fakeFetch(() =>
        geminiReply('{"cars":[{"carNameRaw":"Corolla GLi","make":"Toyota","model":"Corolla","pricePerDay":"7,000","withDriver":true,"rateType":"local","category":"sedan"}]}')
    );
    const items = await extractPrices({ companyName: "Co", url: "https://co.example/", text: "Corolla 7,000" });
    assert.equal(items.length, 1);
    assert.equal(items[0].pricePerDay, 7000);
    assert.match(requests[0].body.contents[0].parts[0].text, /Company: Co/);
});

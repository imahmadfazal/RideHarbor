import { COMPARE_CATEGORIES, RATE_TYPES } from "../models/CompetitorPrice.js";
import { logger } from "../utils/logger.js";

const log = logger.child("ai");

// One function, extractPrices(), behind which the AI provider can be
// switched with AI_PROVIDER=gemini|groq in .env. Only PUBLIC website
// text is ever sent to the AI — never any user / booking data.

const DEFAULT_MODELS = {
    // AI Studio's current default free model (Dec 2026). Much faster than
    // gemini-3.8-flash, which was returning 503 "high demand" in testing.
    gemini: "gemini-4-hydrogen",
    // Llama model with JSON mode per console.groq.com/docs (Dec 2026).
    groq: "llama-3.3-70b-versatile",
};

const AI_TIMEOUT_MS = 90_000;
// Busy / overloaded / slow responses are usually temporary: retry
// a couple of times with a growing pause before giving up.
const RETRY_DELAYS_MS = [5_000, 20_000];

class RetryableAiError extends Error {}

/**
 * Thrown when no usable AI key / provider is configured in the backend .env.
 */
export class AiNotConfiguredError extends Error {
    constructor(message) {
        super(message);
        this.name = "AiNotConfiguredError";
    }
}

/** Which provider/model is configured, without revealing any key. */
export function getAiConfig() {
    const provider = (process.env.AI_PROVIDER || "gemini").trim().toLowerCase();
    if (provider === "groq") {
        return {
            provider,
            model: process.env.GROQ_MODEL?.trim() || DEFAULT_MODELS.groq,
            configured: Boolean(process.env.GROQ_API_KEY?.trim()),
        };
    }
    if (provider === "gemini") {
        return {
            provider,
            model: process.env.GEMINI_MODEL?.trim() || DEFAULT_MODELS.gemini,
            configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
        };
    }
    return { provider, model: "", configured: false, invalid: true };
}

/** Throws a friendly error if no usable AI key is set. */
export function assertAiConfigured() {
    const config = getAiConfig();
    if (config.invalid) {
        throw new AiNotConfiguredError(`AI_PROVIDER must be "gemini" or "groq" (got "${config.provider}").`);
    }
    if (!config.configured) {
        const keyName = config.provider === "groq" ? "GROQ_API_KEY" : "GEMINI_API_KEY";
        throw new AiNotConfiguredError(`AI key not configured: set ${keyName} in the backend .env file.`);
    }
    return config;
}

/**
 * Instructions sent to the AI for price extraction: only prices written in the text, daily rates only, strict JSON shape.
 */
export const SYSTEM_PROMPT = `You extract car rental prices from the text of a car rental company's website.

Rules:
- Extract ONLY cars and prices that are explicitly written in the text. Never guess, estimate, convert or calculate a price.
- Only include DAILY rates (per day / 24 hours, or a rate table that is clearly the daily rental rate). Skip hourly, weekly, monthly, per-km, airport-transfer, tour-package and security-deposit amounts.
- If no daily prices are listed, return {"cars": []}.
- One item per car per rate type. If a car has separate local and outstation prices, return two items.
- pricePerDay must be a plain integer exactly as written on the site (e.g. "Rs. 7,000/-" -> 7000, "7k" -> 7000). If a range is shown, use the lowest number.
- withDriver: true if the price includes a driver, false if it is self-drive, null if the text does not say.
- rateType: "local" (within the city), "outstation" (out of city), "daily" (a plain per-day price with no local/outstation distinction), or "unknown".
- Normalize make and model: e.g. "Corolla GLi" -> make "Toyota", model "Corolla", variant "GLi"; "Civic Oriel" -> make "Honda", model "Civic", variant "Oriel". carNameRaw is the car name exactly as written.
- category is one of: ${COMPARE_CATEGORIES.join(", ")}.
- year: a number only if written, else null.

Respond with JSON only, in exactly this shape:
{"cars":[{"carNameRaw":"","make":"","model":"","variant":"","year":null,"category":"sedan","pricePerDay":0,"currency":"PKR","withDriver":null,"rateType":"unknown"}]}`;

function buildUserPrompt({ companyName, url, text }) {
    return `Company: ${companyName}\nWebsite: ${url}\n\nWebsite text:\n"""\n${text}\n"""`;
}

/** Throws an Error with a short, human-readable reason for a failed AI call. */
async function failWithReason(res, providerLabel) {
    let detail = "";
    try {
        const body = await res.json();
        detail = body?.error?.message || "";
    } catch (err) {
        // Body wasn't JSON: the status code alone still gives a useful message.
        log.debug(`${providerLabel} error body was not JSON`, err);
    }
    if (res.status === 429) {
        throw new RetryableAiError(`${providerLabel} free-tier limit reached (429). Wait a bit and try again.`);
    }
    if (res.status === 500 || res.status === 503 || res.status === 504) {
        throw new RetryableAiError(`${providerLabel} is busy right now (${res.status}). ${detail}`.trim());
    }
    if (res.status === 401 || res.status === 403) {
        throw new Error(`${providerLabel} rejected the API key (${res.status}). Check the key in .env.`);
    }
    if (res.status === 404) {
        throw new Error(`${providerLabel} model not found (404). Check the model name in .env. ${detail}`.trim());
    }
    throw new Error(`${providerLabel} request failed (${res.status}). ${detail}`.trim());
}

async function callGemini({ model, system, prompt, timeoutMs = AI_TIMEOUT_MS }) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            // Key goes in a header, never in the URL, so it can't end up in logs.
            "x-goog-api-key": process.env.GEMINI_API_KEY.trim(),
        },
        body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json" },
        }),
        signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) await failWithReason(res, "Gemini");

    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    return parts.map((part) => part.text || "").join("");
}

async function callGroq({ model, system, prompt, timeoutMs = AI_TIMEOUT_MS }) {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${process.env.GROQ_API_KEY.trim()}`,
        },
        body: JSON.stringify({
            model,
            temperature: 0,
            response_format: { type: "json_object" },
            messages: [
                { role: "system", content: system },
                { role: "user", content: prompt },
            ],
        }),
        signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) await failWithReason(res, "Groq");

    const data = await res.json();
    return data?.choices?.[0]?.message?.content || "";
}

/** Parses the model's reply into a clean array of candidate items. */
export function parseAiResponse(raw) {
    let parsed;
    try {
        // Some models wrap JSON in ``` fences even in JSON mode.
        parsed = JSON.parse(String(raw).replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, ""));
    } catch {
        throw new Error("The AI did not return valid JSON.");
    }
    const list = Array.isArray(parsed) ? parsed : parsed?.cars;
    if (!Array.isArray(list)) return [];

    return list
        .filter((item) => item && typeof item === "object")
        .map((item) => ({
            carNameRaw: String(item.carNameRaw || "").trim().slice(0, 120),
            make: String(item.make || "").trim().slice(0, 40),
            model: String(item.model || "").trim().slice(0, 60),
            variant: String(item.variant || "").trim().slice(0, 60),
            year: Number.isInteger(Number(item.year)) && Number(item.year) > 1950 ? Number(item.year) : null,
            category: COMPARE_CATEGORIES.includes(item.category) ? item.category : "other",
            pricePerDay: Number(String(item.pricePerDay ?? "").replace(/[^\d.]/g, "")),
            currency: "PKR",
            withDriver: typeof item.withDriver === "boolean" ? item.withDriver : null,
            rateType: RATE_TYPES.includes(item.rateType) ? item.rateType : "unknown",
        }))
        .filter((item) => item.carNameRaw || item.model);
}

/**
 * Sends one company's cleaned website text to the configured AI and
 * returns the raw candidate items (NOT yet validated against the text).
 */
export async function extractPrices({ companyName, url, text }) {
    const raw = await generateJson({ system: SYSTEM_PROMPT, prompt: buildUserPrompt({ companyName, url, text }) });
    return parseAiResponse(raw);
}

function providerSettings(provider) {
    if (provider === "groq") {
        return { provider, model: process.env.GROQ_MODEL?.trim() || DEFAULT_MODELS.groq, configured: Boolean(process.env.GROQ_API_KEY?.trim()), call: callGroq };
    }
    return { provider: "gemini", model: process.env.GEMINI_MODEL?.trim() || DEFAULT_MODELS.gemini, configured: Boolean(process.env.GEMINI_API_KEY?.trim()), call: callGemini };
}

async function callWithRetries({ call, model, system, prompt, timeoutMs }, retryDelays) {
    for (let attempt = 0; ; attempt++) {
        try {
            return await call({ model, system, prompt, timeoutMs });
        } catch (err) {
            const retryable = err instanceof RetryableAiError || err.name === "TimeoutError";
            if (!retryable || attempt >= retryDelays.length) {
                if (err.name === "TimeoutError") {
                    throw new RetryableAiError(`The AI took longer than ${(timeoutMs ?? AI_TIMEOUT_MS) / 1000}s to answer.`);
                }
                throw err;
            }
            await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
        }
    }
}

/**
 * One JSON-mode AI call, shared by price extraction and recommendations.
 * Uses AI_PROVIDER first; if that one is busy / over its free limit and
 * the OTHER provider also has a key in .env, it automatically tries that
 * one instead (e.g. Gemini daily limit reached → Groq).
 * Returns the raw text of the model's JSON reply.
 */
export async function generateJson({ system, prompt, retryDelays = RETRY_DELAYS_MS, timeoutMs = AI_TIMEOUT_MS }) {
    const primary = assertAiConfigured();
    const first = providerSettings(primary.provider);
    const backup = providerSettings(primary.provider === "groq" ? "gemini" : "groq");

    try {
        return await callWithRetries({ ...first, system, prompt, timeoutMs }, retryDelays);
    } catch (err) {
        if (err instanceof RetryableAiError && backup.configured) {
            log.warn(`${first.provider} unavailable, switching to ${backup.provider}`, err);
            return callWithRetries({ ...backup, system, prompt, timeoutMs }, retryDelays);
        }
        throw err;
    }
}

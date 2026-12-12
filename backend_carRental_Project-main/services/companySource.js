import RentalCompany from "../models/RentalCompany.js";
import { DEFAULT_LOCATION } from "../utils/geo.js";
import { logger } from "../utils/logger.js";

const log = logger.child("places");

// Where the list of rental companies comes from:
//   COMPANY_SOURCE=static  (default) — the hand-made list seeded into
//                          MongoDB by `npm run seed:companies`.
//   COMPANY_SOURCE=places  — Google Places API (New) "searchNearby".
//
// IMPORTANT (cost safety): Places is only ever called from the
// admin-only refresh (button or `npm run compare:refresh`), never from
// a public page load. Public pages read from MongoDB only.

/**
 * Which company list is used: "static" (seeded list, default) or "places" (Google Places), from COMPANY_SOURCE.
 * @returns {"static"|"places"}
 */
export function getCompanySource() {
    return (process.env.COMPANY_SOURCE || "static").trim().toLowerCase() === "places" ? "places" : "static";
}

/**
 * Whether a Google Places API key is set.
 * @returns {boolean}
 */
export function isPlacesConfigured() {
    return Boolean(process.env.GOOGLE_PLACES_API_KEY?.trim());
}

/** "+92 300 5107693" → "923005107693" (only for mobile numbers, which can use WhatsApp). */
export function toWhatsappDigits(phone) {
    let digits = String(phone || "").replace(/\D/g, "");
    if (digits.startsWith("0")) digits = `92${digits.slice(1)}`;
    return /^923\d{9}$/.test(digits) ? digits : "";
}

/**
 * URL-safe identifier from a name: lowercase, dashes, at most 80 characters.
 * @param {string} text
 * @returns {string}
 */
export function slugify(text) {
    return String(text || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 80);
}

const PLACES_FIELD_MASK = [
    "places.id",
    "places.displayName",
    "places.formattedAddress",
    "places.location",
    "places.rating",
    "places.userRatingCount",
    "places.nationalPhoneNumber",
    "places.internationalPhoneNumber",
    "places.websiteUri",
].join(",");

/**
 * Calls Places API (New) searchNearby once and upserts the results into
 * RentalCompany. Returns how many companies were found.
 * Admin-only: called from the refresh flow, never from public routes.
 */
export async function syncCompaniesFromPlaces({ lat = DEFAULT_LOCATION.lat, lng = DEFAULT_LOCATION.lng } = {}) {
    if (!isPlacesConfigured()) {
        throw new Error("GOOGLE_PLACES_API_KEY is not set in the backend .env file.");
    }
    const radius = Math.min(Math.max(Number(process.env.PLACES_SEARCH_RADIUS_M) || 6000, 500), 50000);

    const res = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": process.env.GOOGLE_PLACES_API_KEY.trim(),
            "X-Goog-FieldMask": PLACES_FIELD_MASK,
        },
        body: JSON.stringify({
            includedTypes: ["car_rental"],
            maxResultCount: 20,
            rankPreference: "DISTANCE",
            locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius } },
        }),
        signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) {
        let detail = "";
        try {
            detail = (await res.json())?.error?.message || "";
        } catch (err) {
            // Body wasn't JSON: report the status code only.
            log.debug("Places error body was not JSON", err);
        }
        throw new Error(`Google Places request failed (${res.status}). ${detail}`.trim());
    }

    const { places = [] } = await res.json();

    for (const place of places) {
        const name = place.displayName?.text || "Unnamed rental company";
        const phone = place.internationalPhoneNumber || place.nationalPhoneNumber || "";
        const fields = {
            name,
            area: place.formattedAddress || "",
            location: place.location ? { lat: place.location.latitude, lng: place.location.longitude } : null,
            phone,
            whatsapp: toWhatsappDigits(phone),
            website: place.websiteUri || "",
            googlePlaceId: place.id,
            rating: place.rating ?? null,
            ratingCount: place.userRatingCount ?? null,
        };

        // If this place is already in our hand-made list (same phone
        // number), attach the Place id to it instead of duplicating it.
        let existing = await RentalCompany.findOne({ googlePlaceId: place.id });
        if (!existing && fields.whatsapp) existing = await RentalCompany.findOne({ whatsapp: fields.whatsapp });

        if (existing) {
            // Keep a hand-entered website/price pages if Places has none.
            if (!fields.website) delete fields.website;
            Object.assign(existing, fields);
            await existing.save();
        } else {
            await RentalCompany.create({
                ...fields,
                slug: `${slugify(name)}-${place.id.slice(-6).toLowerCase()}`,
                source: "places",
            });
        }
    }

    return places.length;
}

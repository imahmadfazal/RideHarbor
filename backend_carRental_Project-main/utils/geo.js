// Air University, E-9 Islamabad — the default location used whenever
// the visitor doesn't share theirs (or sends something invalid).
export const DEFAULT_LOCATION = { lat: 33.7135, lng: 73.0258, label: "Air University, E-9 Islamabad" };

const EARTH_RADIUS_KM = 6371;
const toRad = (deg) => (deg * Math.PI) / 180;

/** Great-circle distance between two { lat, lng } points, in kilometres. */
export function haversineKm(a, b) {
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/**
 * Reads lat/lng from a query string. Returns the parsed point, or the
 * E-9 default with usedDefaultLocation: true if either is missing or
 * out of range.
 */
export function parseLocation(query = {}) {
    const lat = Number(query.lat);
    const lng = Number(query.lng);
    const valid =
        query.lat !== undefined && query.lat !== "" &&
        query.lng !== undefined && query.lng !== "" &&
        Number.isFinite(lat) && Number.isFinite(lng) &&
        lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

    if (!valid) {
        return { point: { lat: DEFAULT_LOCATION.lat, lng: DEFAULT_LOCATION.lng }, usedDefaultLocation: true };
    }
    return { point: { lat, lng }, usedDefaultLocation: false };
}

/** Distance in km rounded to 1 decimal, or null if the company has no location. */
export function distanceTo(origin, location) {
    if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lng)) return null;
    return Math.round(haversineKm(origin, location) * 10) / 10;
}

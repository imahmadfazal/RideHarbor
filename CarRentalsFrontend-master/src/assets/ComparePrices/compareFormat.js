// Display helpers for the price comparison page. All prices (RideHarbor
// and competitors) are PKR per day.

export const DEFAULT_LOCATION_LABEL = "Air University, E-9 Islamabad";

export const COMPARE_CATEGORIES = [
    { id: "all", label: "All" },
    { id: "sedan", label: "Sedan" },
    { id: "suv", label: "SUV" },
    { id: "luxury", label: "Luxury" },
    { id: "van", label: "Van" },
    { id: "7-seater", label: "7-Seater" },
    { id: "sports", label: "Sports" },
];

export const MODEL_SUGGESTIONS = ["Corolla", "Civic", "City", "BR-V", "Prado", "Fortuner", "Land Cruiser", "Hiace"];

export function formatPkr(amount) {
    return `PKR ${Number(amount).toLocaleString("en-US")}`;
}

export function formatDistance(km) {
    // No map location published by the company: we show its address
    // but can't work out a distance.
    if (km === null || km === undefined) return "—";
    return `${km.toFixed(1)} km`;
}

export function driverLabel(withDriver) {
    if (withDriver === true) return "With driver";
    if (withDriver === false) return "Self-drive";
    return "Not stated";
}

export function rateTypeLabel(rateType) {
    if (rateType === "local") return "Local";
    if (rateType === "outstation") return "Outstation";
    return "";
}

export function timeAgo(date) {
    if (!date) return "Never";
    const seconds = Math.max(0, (Date.now() - new Date(date).getTime()) / 1000);
    if (seconds < 60) return "Just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} h ago`;
    const days = Math.floor(hours / 24);
    return `${days} day${days === 1 ? "" : "s"} ago`;
}

export function fullDate(date) {
    return date ? new Date(date).toLocaleString() : "";
}

/** tel: link from any phone format. */
export function telHref(phone) {
    return `tel:${String(phone).replace(/[^\d+]/g, "")}`;
}

/** https://wa.me/<digits> link. */
export function whatsappHref(digits) {
    return `https://wa.me/${String(digits).replace(/\D/g, "")}`;
}

/** Google Maps link: exact pin if we have one, otherwise a search for name + address. */
export function mapsHref(company) {
    const query = company.location
        ? `${company.location.lat},${company.location.lng}`
        : `${company.name}, ${company.area}, Islamabad`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** Link to a listing's detail page, carrying the visitor's location for distances. */
export function detailHref(priceId, location) {
    const query = location ? `?lat=${location.lat.toFixed(5)}&lng=${location.lng.toFixed(5)}` : "";
    return `/compare/car/${priceId}${query}`;
}

// Models from RideHarbor's fleet that local Islamabad companies also
// rent out (so a "Compare this car nearby" search is meaningful).
const LOCAL_MODEL_ALIASES = [
    { model: "Prado", match: /prado/i },
    { model: "Land Cruiser", match: /land\s*cruiser|lc\s?300|\bv8\b/i },
    { model: "Fortuner", match: /fortuner/i },
    { model: "Range Rover", match: /range\s*rover/i },
    { model: "Lexus LX", match: /lexus|\blx\b/i },
    { model: "S-Class", match: /s[\s-]?class|maybach/i },
    { model: "Audi Q8", match: /audi\s*q8/i },
    { model: "Crown", match: /crown/i },
    { model: "Sonata", match: /sonata/i },
];

/** The local model to search for a RideHarbor car, or null if none. */
export function localModelFor(carName) {
    return LOCAL_MODEL_ALIASES.find((entry) => entry.match.test(carName || ""))?.model || null;
}

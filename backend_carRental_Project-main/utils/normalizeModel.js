// Canonical car models seen in the Islamabad rental market (plus the
// models in RideHarbor's own fleet), with the spellings/aliases people
// and websites actually use. Used both when saving AI-extracted prices
// and when a visitor searches ("civic", "LC300", "grand cabin" ...).
//
// ORDER MATTERS: more specific entries come first, so "Land Cruiser
// Prado" matches Prado before the generic Land Cruiser entry, and
// "Corolla Cross" matches before "Corolla".
const MODELS = [
    // SUVs. Brand-specific names come before Land Cruiser because its
    // bare "V8" alias would otherwise swallow e.g. "Range Rover V8".
    { make: "Land Rover", model: "Range Rover", category: "suv", aliases: ["range rover", "rangerover", "range-rover"] },
    { make: "Lexus", model: "LX", category: "suv", aliases: ["lexus lx", "lexus", "lx 570", "lx570", "lx 600", "lx600", "lx 700h"] },
    { make: "Lamborghini", model: "Urus", category: "suv", aliases: ["urus"] },
    { make: "Toyota", model: "Prado", category: "suv", aliases: ["prado", "land cruiser prado", "tx prado", "txl"] },
    { make: "Toyota", model: "Land Cruiser", category: "suv", aliases: ["land cruiser", "landcruiser", "lc300", "lc 300", "lc200", "lc 200", "zx", "v8"] },
    { make: "Toyota", model: "Fortuner", category: "suv", aliases: ["fortuner", "fortuner legender", "legender"] },
    { make: "Toyota", model: "Corolla Cross", category: "suv", aliases: ["corolla cross", "cross"] },
    { make: "Toyota", model: "Hilux Revo", category: "suv", aliases: ["revo", "hilux", "hilux revo", "rocco"] },
    { make: "Kia", model: "Sportage", category: "suv", aliases: ["sportage"] },
    { make: "Hyundai", model: "Tucson", category: "suv", aliases: ["tucson"] },
    { make: "Haval", model: "H6", category: "suv", aliases: ["haval h6", "h6"] },
    { make: "MG", model: "HS", category: "suv", aliases: ["mg hs"] },

    // 7-seaters / MPVs
    { make: "Honda", model: "BR-V", category: "7-seater", aliases: ["br-v", "brv", "br v"] },
    { make: "Toyota", model: "Avanza", category: "7-seater", aliases: ["avanza"] },
    { make: "Toyota", model: "Innova", category: "7-seater", aliases: ["innova"] },
    { make: "Suzuki", model: "APV", category: "7-seater", aliases: ["apv"] },

    // Vans
    { make: "Toyota", model: "Hiace", category: "van", aliases: ["hiace", "hi ace", "grand cabin", "grandcabin", "commuter"] },
    { make: "Toyota", model: "Coaster", category: "van", aliases: ["coaster", "saloon coaster"] },
    { make: "Suzuki", model: "Bolan", category: "van", aliases: ["bolan", "carry"] },

    // Luxury
    { make: "Mercedes-Benz", model: "S-Class", category: "luxury", aliases: ["s-class", "s class", "sclass", "s 500", "s500", "maybach"] },
    { make: "Mercedes-Benz", model: "E-Class", category: "luxury", aliases: ["e-class", "e class", "eclass", "e 200", "e200"] },
    { make: "BMW", model: "7 Series", category: "luxury", aliases: ["7 series", "7-series", "i7", "730li", "740li"] },
    { make: "BMW", model: "5 Series", category: "luxury", aliases: ["5 series", "5-series", "520i", "530i"] },
    { make: "Audi", model: "Q8", category: "luxury", aliases: ["q8", "audi q8", "rs q8"] },
    { make: "Audi", model: "A6", category: "luxury", aliases: ["audi a6", "a6"] },
    { make: "Toyota", model: "Crown", category: "luxury", aliases: ["crown"] },
    { make: "Bentley", model: "Flying Spur", category: "luxury", aliases: ["flying spur", "bentley"] },
    { make: "Toyota", model: "Camry", category: "luxury", aliases: ["camry"] },

    // Sports
    { make: "Porsche", model: "911", category: "sports", aliases: ["porsche 911", "911", "gt3"] },
    { make: "Ferrari", model: "488", category: "sports", aliases: ["ferrari 488", "488 gtb", "488"] },
    { make: "Lamborghini", model: "Huracan", category: "sports", aliases: ["huracan", "huracán"] },
    { make: "Mercedes-Benz", model: "AMG GT", category: "sports", aliases: ["amg gt", "amg-gt"] },
    { make: "BMW", model: "M4", category: "sports", aliases: ["m4", "m4 competition"] },
    { make: "Audi", model: "R8", category: "sports", aliases: ["r8", "audi r8"] },

    // Sedans
    { make: "Honda", model: "Civic", category: "sedan", aliases: ["civic", "civic oriel", "civic rs", "civic turbo", "oriel", "reborn"] },
    { make: "Honda", model: "City", category: "sedan", aliases: ["honda city", "city aspire", "city"] },
    { make: "Toyota", model: "Corolla", category: "sedan", aliases: ["corolla", "gli", "xli", "altis", "altis grande", "grande"] },
    { make: "Toyota", model: "Yaris", category: "sedan", aliases: ["yaris"] },
    { make: "Hyundai", model: "Elantra", category: "sedan", aliases: ["elantra"] },
    { make: "Hyundai", model: "Sonata", category: "sedan", aliases: ["sonata", "sonata n-line", "sonata n line"] },
    { make: "Suzuki", model: "Ciaz", category: "sedan", aliases: ["ciaz"] },
    { make: "Toyota", model: "Premio", category: "sedan", aliases: ["premio"] },

    // Hatchbacks
    { make: "Suzuki", model: "Alto", category: "hatchback", aliases: ["alto"] },
    { make: "Suzuki", model: "Cultus", category: "hatchback", aliases: ["cultus"] },
    { make: "Suzuki", model: "Wagon R", category: "hatchback", aliases: ["wagon r", "wagonr", "wagon-r"] },
    { make: "Suzuki", model: "Swift", category: "hatchback", aliases: ["swift"] },
    { make: "Toyota", model: "Vitz", category: "hatchback", aliases: ["vitz"] },
    { make: "Daihatsu", model: "Mira", category: "hatchback", aliases: ["mira"] },
];

/** Lowercase, turn punctuation into spaces, collapse whitespace. */
function clean(text) {
    return ` ${String(text || "")
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim()} `;
}

// Pre-cleaned aliases, longest first inside each model so "civic rs"
// wins over "civic" (same result, but keeps matching predictable).
const PREPARED = MODELS.map((entry) => ({
    ...entry,
    cleanedAliases: [...entry.aliases, entry.model]
        .map((alias) => clean(alias))
        .sort((a, b) => b.length - a.length),
}));

/**
 * Finds the canonical model for any car name / search text.
 * Returns { make, model, category } or null if nothing matches.
 *
 *   normalizeModel("Honda Civic Oriel 1.8")   → { make: "Honda", model: "Civic", category: "sedan" }
 *   normalizeModel("LC300")                   → { make: "Toyota", model: "Land Cruiser", ... }
 *   normalizeModel("Toyota Grand Cabin")      → { make: "Toyota", model: "Hiace", ... }
 */
export function normalizeModel(text) {
    const haystack = clean(text);
    if (haystack.trim() === "") return null;

    for (const entry of PREPARED) {
        // Aliases are wrapped in spaces by clean(), so this is a whole-word match.
        if (entry.cleanedAliases.some((alias) => haystack.includes(alias))) {
            return { make: entry.make, model: entry.model, category: entry.category };
        }
    }
    return null;
}

/** Title-cases free text the AI returned when we have no canonical match. */
function titleCase(text) {
    return String(text || "")
        .trim()
        .replace(/\s+/g, " ")
        .replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

/**
 * Popular local models offered as quick-search suggestions.
 */
export const KNOWN_MODEL_SUGGESTIONS = ["Corolla", "Civic", "City", "BR-V", "Prado", "Fortuner", "Land Cruiser", "Hiace"];

/**
 * Normalizes one AI-extracted item's make / model / category, preferring
 * our canonical table over whatever spelling the AI or site used.
 */
export function normalizeExtractedCar(item, validCategories) {
    const candidates = [
        [item.make, item.model, item.variant].filter(Boolean).join(" "),
        item.carNameRaw,
        item.model,
    ];

    for (const text of candidates) {
        const match = normalizeModel(text);
        if (match) return match;
    }

    const category = validCategories.includes(item.category) ? item.category : "other";
    return { make: titleCase(item.make), model: titleCase(item.model || item.carNameRaw), category };
}

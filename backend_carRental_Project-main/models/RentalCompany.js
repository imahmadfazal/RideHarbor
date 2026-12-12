import mongoose from "mongoose";

// A nearby (or online-only) car rental company whose published prices
// we compare against RideHarbor's own fleet. Seeded from a hand-made
// list (source "static") or, optionally, from Google Places ("places").
const rentalCompanySchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true },
        slug: { type: String, required: true, unique: true, trim: true },
        area: { type: String, trim: true, default: "" },

        // null for companies whose office location we don't know
        // (they're listed as "Islamabad (online)" with no distance).
        location: {
            type: new mongoose.Schema({ lat: Number, lng: Number }, { _id: false }),
            default: null,
        },

        phone: { type: String, trim: true, default: "" },
        // Digits only, international format (e.g. "923005107693") so it
        // can be dropped straight into a https://wa.me/<digits> link.
        whatsapp: { type: String, trim: true, default: "" },
        website: { type: String, trim: true, default: "" },
        // Extra pages known to carry prices (scraped besides the homepage).
        pricePages: { type: [String], default: [] },

        googlePlaceId: { type: String, trim: true, default: "" },
        rating: { type: Number, default: null },
        ratingCount: { type: Number, default: null },

        source: { type: String, enum: ["static", "places"], default: "static" },
        isActive: { type: Boolean, default: true },

        lastScrapedAt: { type: Date, default: null },
        scrapeStatus: {
            type: String,
            enum: ["never", "ok", "no_website", "no_prices", "blocked_by_robots", "error"],
            default: "never",
        },
        scrapeError: { type: String, default: "" },
    },
    { timestamps: true }
);

export default mongoose.model("RentalCompany", rentalCompanySchema);

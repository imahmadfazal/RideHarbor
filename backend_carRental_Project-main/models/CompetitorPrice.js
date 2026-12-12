import mongoose from "mongoose";

/**
 * Car categories used by the price comparison.
 */
export const COMPARE_CATEGORIES = ["sedan", "suv", "luxury", "van", "hatchback", "7-seater", "sports", "other"];
/**
 * How a competitor's daily rate applies: within the city, out of city, plain daily, or not stated.
 */
export const RATE_TYPES = ["local", "outstation", "daily", "unknown"];

// One price row extracted (by AI, then validated) from a competitor's
// public website. When a company is re-scraped, all of its old rows
// are replaced, so this collection is effectively a cache.
const competitorPriceSchema = new mongoose.Schema(
    {
        company: { type: mongoose.Schema.Types.ObjectId, ref: "RentalCompany", required: true },
        carNameRaw: { type: String, trim: true, default: "" },
        make: { type: String, trim: true, default: "" },
        model: { type: String, trim: true, default: "" },
        variant: { type: String, trim: true, default: "" },
        year: { type: Number, default: null },
        category: { type: String, enum: COMPARE_CATEGORIES, default: "other" },
        pricePerDay: { type: Number, required: true },
        currency: { type: String, default: "PKR" },
        withDriver: { type: Boolean, default: null },
        rateType: { type: String, enum: RATE_TYPES, default: "unknown" },
        sourceUrl: { type: String, required: true },
        // Photo of this model from the company's own website (matched
        // by the car name in the image's alt text / link / file name).
        // "" when the site has no matching photo.
        imageUrl: { type: String, default: "" },
        // All photos of this model found on the company's site (gallery
        // on the detail page); imageUrl is the first of these.
        images: { type: [String], default: [] },
        extractedAt: { type: Date, default: Date.now },
    },
    { timestamps: true }
);

competitorPriceSchema.index({ model: 1 });
competitorPriceSchema.index({ category: 1 });
competitorPriceSchema.index({ company: 1 });

export default mongoose.model("CompetitorPrice", competitorPriceSchema);

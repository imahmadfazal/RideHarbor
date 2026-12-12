import dotenv from "dotenv";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import RentalCompany from "../models/RentalCompany.js";
import CompetitorPrice from "../models/CompetitorPrice.js";
import { fetchSite, findImagesForModel, RobotsBlockedError } from "../services/siteFetcher.js";

dotenv.config({ quiet: true });

// Re-reads each company website and updates the car PHOTOS of the
// prices already saved. No AI calls at all, so it doesn't use any of
// the Gemini free-tier quota and never changes a price.
//
//   npm run compare:images

async function main() {
    await connectDB();
    const companies = await RentalCompany.find({ isActive: true, website: { $ne: "" } }).sort({ name: 1 });

    for (const company of companies) {
        const prices = await CompetitorPrice.find({ company: company._id });
        if (prices.length === 0) continue;

        try {
            const site = await fetchSite(company.website, company.pricePages);
            let updated = 0;
            for (const price of prices) {
                const images = findImagesForModel(site.pages, price.model, price.sourceUrl);
                if (images.length === 0) continue;
                price.images = images;
                price.imageUrl = images[0];
                await price.save();
                updated += 1;
            }
            console.log(`${company.name}: photos for ${updated} of ${prices.length} prices`);
        } catch (err) {
            const reason = err instanceof RobotsBlockedError ? "blocked by robots.txt" : err.message;
            console.log(`${company.name}: skipped (${reason})`);
        }
    }

    await mongoose.disconnect();
    process.exit(0);
}

main().catch(async (err) => {
    console.error("Updating photos failed:", err.message);
    await mongoose.disconnect();
    process.exit(1);
});

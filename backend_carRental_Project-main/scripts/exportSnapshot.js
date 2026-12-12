import dotenv from "dotenv";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import RentalCompany from "../models/RentalCompany.js";
import CompetitorPrice from "../models/CompetitorPrice.js";

dotenv.config({ quiet: true });

// Demo-day backup of the comparison data.
//
//   npm run compare:export   → writes data/compareSnapshot.json
//   npm run compare:import   → loads it back into MongoDB (replaces the
//                              competitor companies + prices only; never
//                              touches users, cars or bookings)

const SNAPSHOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "compareSnapshot.json");

async function exportSnapshot() {
    const [companies, prices] = await Promise.all([
        RentalCompany.find().lean(),
        CompetitorPrice.find().lean(),
    ]);
    await fs.mkdir(path.dirname(SNAPSHOT), { recursive: true });
    await fs.writeFile(SNAPSHOT, JSON.stringify({ exportedAt: new Date(), companies, prices }, null, 2));
    console.log(`Saved ${companies.length} companies and ${prices.length} prices to ${SNAPSHOT}`);
}

async function importSnapshot() {
    const snapshot = JSON.parse(await fs.readFile(SNAPSHOT, "utf8"));
    await RentalCompany.deleteMany({});
    await CompetitorPrice.deleteMany({});
    // Hydrating through the models restores ObjectIds and Dates.
    await RentalCompany.insertMany(snapshot.companies);
    await CompetitorPrice.insertMany(snapshot.prices);
    console.log(`Loaded ${snapshot.companies.length} companies and ${snapshot.prices.length} prices (exported ${snapshot.exportedAt}).`);
}

async function main() {
    await connectDB();
    if (process.argv.includes("--import")) await importSnapshot();
    else await exportSnapshot();
    await mongoose.disconnect();
}

main().catch(async (err) => {
    console.error("Snapshot failed:", err.message);
    await mongoose.disconnect();
    process.exit(1);
});

import dotenv from "dotenv";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import Car from "../models/Car.js";
import Booking from "../models/Booking.js";

dotenv.config({ quiet: true });

// One-time switch of RideHarbor from USD to PKR (Dec 2026).
//
// New daily prices are based on what Islamabad rental companies charge
// for the same model (median of the prices collected by the comparison
// feature). Models that no local company lists (sports cars, Urus,
// Q8, Crown) are estimates scaled from the closest local data.
//
// Old bookings keep their original amounts and are marked currency
// "USD", so a $1,877 booking is never shown as PKR 1,877.
// Safe to re-run.
//
//   npm run convert:pkr

export const PKR_PRICES = {
    // Local market median available
    prado: 18000, // 12k–30k, median 18k
    "toyota-land-cruiser": 30000, // 18k–45k, median 30k
    toyota_fortuner: 16000, // 12k–27k, median 16k
    "range-rover-sport": 100000, // 100k–150k
    lexus_lx: 110000, // 100k–130k
    "mercedes-s-class": 110000, // 80k–140k
    "bmw-7-series": 100000, // 100k
    "bentley-flying-spur": 250000, // 220k–250k
    sonata_n_Line: 20000, // 12k–30k
    // Estimates (no local listing): scaled from BMW i8 150k, Taycan 250k, Audi A6 45k
    "audi-q8": 70000,
    Toyota_Crown_rs: 35000,
    urus: 200000,
    "porsche-911-gt3": 250000,
    "ferrari-488-gtb": 300000,
    "lamborghini-huracan": 350000,
    "mercedes-amg-gt": 200000,
    "bmw-m4-competition": 120000,
    "audi-r8": 220000,
};

async function main() {
    await connectDB();

    for (const [id, price] of Object.entries(PKR_PRICES)) {
        const result = await Car.updateOne({ id }, { $set: { price } });
        console.log(`${result.matchedCount ? "updated" : "not found"}  ${id} → PKR ${price.toLocaleString("en-US")}/day`);
    }

    // Any car not in the list (e.g. added later by an admin in USD) is
    // reported, not guessed.
    const others = await Car.find({ id: { $nin: Object.keys(PKR_PRICES) } }).select("id price");
    for (const car of others) console.log(`CHECK MANUALLY  ${car.id} still has price ${car.price} (set it in Admin → Fleet)`);

    const marked = await Booking.updateMany({ currency: { $exists: false } }, { $set: { currency: "USD" } });
    console.log(`\nMarked ${marked.modifiedCount} older booking(s) as USD (amounts unchanged).`);

    await mongoose.disconnect();
}

main().catch(async (err) => {
    console.error("Conversion failed:", err.message);
    await mongoose.disconnect();
    process.exit(1);
});

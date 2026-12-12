import dotenv from "dotenv";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import { refreshAll } from "../services/priceRefresher.js";

dotenv.config({ quiet: true });

// Full scrape + AI extraction from the terminal, with a summary table.
// Run this the night before the demo.
//
//   npm run compare:refresh                      refresh stale companies
//   npm run compare:refresh -- --force           refresh every company
//   npm run compare:refresh -- --force --only=signature-rent-a-car,haxn-rent-a-car

const args = process.argv.slice(2);
const force = args.includes("--force");
const onlyArg = args.find((arg) => arg.startsWith("--only="));
const only = onlyArg ? onlyArg.slice("--only=".length).split(",").map((s) => s.trim()).filter(Boolean) : null;

async function main() {
    await connectDB();

    const results = await refreshAll({ force, only, log: (line) => console.log(line) });

    console.log("\nSummary:");
    if (results.length === 0) {
        console.log("Nothing to refresh — every company was refreshed recently. Use --force to refresh anyway.");
    } else {
        console.table(
            results.map((r) => ({
                company: r.name,
                status: r.status,
                pages: r.pages,
                saved: r.saved,
                dropped: r.rejected,
                error: r.error.slice(0, 60),
            }))
        );
    }
    await mongoose.disconnect();
    // Leftover keep-alive sockets must not keep the terminal waiting.
    process.exit(0);
}

main().catch(async (err) => {
    console.error(`\nRefresh failed: ${err.message}`);
    await mongoose.disconnect();
    process.exit(1);
});

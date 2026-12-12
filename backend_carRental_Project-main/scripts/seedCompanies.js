import dotenv from "dotenv";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import RentalCompany from "../models/RentalCompany.js";
import { toWhatsappDigits } from "../services/companySource.js";

dotenv.config({ quiet: true });

// Seeds the hand-made list of rental companies near Air University E-9
// (researched from Google Maps, Dec 2026) plus Islamabad companies that
// publish prices on their websites. Safe to re-run: upserts by slug and
// never touches isActive or the scrape status/history.
//
// Prices are NOT seeded — they only ever come from each company's own
// website via `npm run compare:refresh`.

const companies = [
    // ---- Near Air University E-9 (Google Maps) ----
    {
        slug: "al-sadiq-rent-a-car",
        name: "Al-Sadiq Rent a Car",
        area: "Paragon Centre, G-9 Markaz",
        location: { lat: 33.690918, lng: 73.032402 },
        phone: "+92 51 2851412",
        rating: 4.8,
        ratingCount: 304,
    },
    {
        slug: "easyride-rent-a-car-islamabad",
        name: "EasyRide Rent a Car Islamabad",
        area: "G-9 Markaz",
        location: { lat: 33.687913, lng: 73.03213 },
        phone: "+92 311 0949322",
        rating: 5.0,
        ratingCount: 24,
    },
    {
        slug: "hassan-rent-a-car",
        name: "Hassan Rent A Car",
        area: "Street 2, F-8 Markaz",
        location: { lat: 33.711577, lng: 73.03979 },
        phone: "+92 333 5531985",
        rating: 4.9,
        ratingCount: 31,
    },
    {
        slug: "sh-car-rental-and-properties",
        name: "SH Car Rental and Properties",
        area: "F-8 Markaz",
        location: { lat: 33.711966, lng: 73.038341 },
        phone: "+92 314 5679357",
        rating: 5.0,
        ratingCount: 4,
    },
    {
        slug: "car-book-on-rent",
        name: "Car Book On Rent",
        area: "F-10 Markaz",
        location: { lat: 33.693919, lng: 73.013333 },
        phone: "+92 303 4675848",
        rating: null,
        ratingCount: null,
    },
    {
        slug: "islamabad-rent-a-car",
        name: "Islamabad Rent a Car",
        area: "Adnan Plaza, G-10 Markaz",
        location: { lat: 33.677901, lng: 73.017005 },
        phone: "+92 333 5935157",
        rating: 5.0,
        ratingCount: 106,
    },
    {
        slug: "rd-motors-and-travels",
        name: "RD Motors and Travels",
        area: "Sardar Arcade, F-11 Markaz",
        location: { lat: 33.683379, lng: 72.987313 },
        phone: "+92 334 9555805",
        rating: 5.0,
        ratingCount: 229,
    },
    {
        slug: "bismillah-rent-a-car",
        name: "Bismillah Rent A Car",
        area: "F-11 Markaz",
        location: { lat: 33.684331, lng: 72.9885 },
        phone: "+92 301 7555675",
        rating: 4.9,
        ratingCount: 145,
    },
    {
        slug: "hire-rent-a-car-islamabad",
        name: "Hire Rent A Car Islamabad",
        area: "Centaurs Mall, F-8/4",
        location: { lat: 33.707785, lng: 73.049732 },
        phone: "+92 311 4727119",
        rating: 5.0,
        ratingCount: 54,
    },
    {
        // Same company as signaturesrentacar.com — best demo site.
        slug: "signature-rent-a-car",
        name: "Signature Rent A Car Islamabad",
        area: "Al-Rehman Chamber, Blue Area",
        location: { lat: 33.714814, lng: 73.067321 },
        phone: "+92 300 5107693",
        rating: 5.0,
        ratingCount: 138,
        website: "https://www.signaturesrentacar.com/",
        pricePages: ["https://www.signaturesrentacar.com/cars/toyota-corolla/"],
    },

    // ---- Islamabad companies that publish prices online ----
    // Addresses and phone numbers are copied from each company's own
    // website (Dec 2026). A map location is set only where the company
    // publishes exact coordinates itself; otherwise it stays null and
    // the site shows the address with no distance.
    {
        slug: "haxn-rent-a-car",
        name: "Haxn Rent a Car",
        area: "Office #1, Marquee Road, G-11 Signal, Kashmir Highway, G-12",
        location: { lat: 33.6574899, lng: 72.9935803 }, // their Google Maps pin
        phone: "+92 311 1431433",
        website: "https://haxnrentacar.com/",
    },
    {
        slug: "vaadi-travels",
        name: "Vaadi Travels",
        area: "Office 03, 3rd Floor, Kiran Plaza, F-8 Markaz",
        phone: "+92 334 5129777",
        website: "https://vaaditravels.com/",
        pricePages: ["https://vaaditravels.com/rent/rent-car-islamabad"],
    },
    {
        slug: "pak-tours",
        name: "Pak Tours",
        area: "2nd Floor, Anaya Arcade, Sector F, DHA Phase 1",
        phone: "+92 300 9206611",
        website: "https://pak-tours.com/",
        pricePages: ["https://pak-tours.com/car-rentals/"],
    },
    {
        slug: "al-farooq-rent-a-car",
        name: "Al Farooq Rent a Car",
        area: "First Floor, Asghar Plaza, near Smart School, Service Road, Sohan",
        phone: "+92 316 1574544",
        website: "https://alfarooqrentacar.com/",
    },
    {
        slug: "taiba-rent-a-car",
        name: "Taiba Rent a Car",
        area: "Shop #3, Shahzaib Plaza, Block A, PWD Society",
        location: { lat: 33.5755156, lng: 73.1514995 }, // published on their website
        phone: "+92 306 5461192",
        website: "https://taibarentacar.pk/",
    },
    {
        slug: "sher-brother-pakistan",
        name: "Sher Brother Pakistan",
        area: "Raiwind Road, Lahore (head office)",
        phone: "+92 300 5404055",
        website: "https://sherbrotherpakistan.com/",
        pricePages: ["https://sherbrotherpakistan.com/rent-a-car-islamabad/"],
    },
];

async function seed() {
    await connectDB();

    for (const company of companies) {
        const fields = {
            name: company.name,
            area: company.area || "Islamabad (online)",
            location: company.location || null,
            phone: company.phone || "",
            whatsapp: toWhatsappDigits(company.phone),
            website: company.website || "",
            pricePages: company.pricePages || [],
            rating: company.rating ?? null,
            ratingCount: company.ratingCount ?? null,
            source: "static",
        };
        const result = await RentalCompany.updateOne({ slug: company.slug }, { $set: fields }, { upsert: true });
        console.log(`${result.upsertedCount ? "added  " : "updated"}  ${company.name}`);
    }

    console.log(`\nDone: ${companies.length} companies. Next: npm run compare:refresh`);
    await mongoose.disconnect();
}

seed().catch((err) => {
    console.error("Seeding companies failed:", err.message);
    process.exit(1);
});

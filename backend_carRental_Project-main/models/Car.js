import mongoose from "mongoose";

// Mirrors the shape of the frontend's static collectionsData.js entries
// exactly (id/name/badge/description/transmission/seats/fuel/price/
// category/image) so the public site's existing components need no
// field-name changes when they switch from static data to this API.
const carSchema = new mongoose.Schema(
    {
        id: { type: String, required: true, unique: true, trim: true },
        name: { type: String, required: true, trim: true },
        badge: { type: String, trim: true, default: "" },
        description: { type: String, trim: true, default: "" },
        transmission: { type: String, required: true, enum: ["Automatic", "Manual"] },
        seats: { type: Number, required: true },
        fuel: { type: String, required: true, enum: ["Petrol", "Diesel", "Electric", "Hybrid"] },
        // Daily rental price in PKR (Pakistani rupees).
        price: { type: Number, required: true },
        category: { type: String, required: true, enum: ["sports", "luxury", "suv"] },
        image: { type: String, required: true },

        // Lets admin hide a car from the public site without deleting
        // it outright (and without touching any Booking that already
        // snapshot-copied this car's data at reservation time).
        isActive: { type: Boolean, default: true },

        // Preserves the curated display order within a category (the
        // original static fleet wasn't alphabetical — e.g. flagship
        // models led first). New admin-created cars default to a high
        // sentinel so they land after the curated set; createdAt is
        // the tiebreaker among cars that share an order value.
        order: { type: Number, default: 100 },

        // Car detail page media. `video` is a path into /public (e.g.
        // "/videos/sports category videos/porsche-911-gt3.mp4") rather
        // than an uploaded blob — video files routinely exceed what's
        // sane to store in MongoDB and there's no object-storage
        // service (S3/Cloudinary) wired up, so admin places the file
        // in /public themselves and pastes the path here. Gallery
        // photos, unlike video, are small enough to upload directly
        // and are stored as base64 data URLs, same as the card image.
        video: { type: String, trim: true, default: "" },
        galleryImages: { type: [String], default: [] },

        // How many physical units of this exact model are in the
        // fleet (e.g. two identical Mercedes S-Class cars). Purely
        // informational for now — shown to renters on the fleet card
        // and detail page, not wired into booking availability/
        // overbooking logic, which nobody has asked for yet.
        quantity: { type: Number, default: 1, min: 1 },
    },
    { timestamps: true }
);

export default mongoose.model("Car", carSchema);

import mongoose from "mongoose";

const addOnSchema = new mongoose.Schema(
    {
        id: String,
        label: String,
        price: Number,
    },
    { _id: false }
);

// Snapshot of the car as it was at booking time — mirrors the shape
// of collectionsData.js entries on the frontend, kept independent of
// the (not-yet-built) car catalog collection so a booking record
// stays intact even if the catalog changes later.
const carSnapshotSchema = new mongoose.Schema(
    {
        id: String,
        name: String,
        badge: String,
        description: String,
        transmission: String,
        seats: Number,
        fuel: String,
        price: Number,
        category: String,
        image: String,
    },
    { _id: false }
);

// Shared shape for the renter and the guarantor: identity + a photo
// of their government-issued ID. Stored as a base64 data URL (that's
// what the frontend's FileReader already produces) since there's no
// object-storage service wired up yet — fine for now, but worth
// moving to S3/Cloudinary + storing just a URL once volume grows.
const idHolderSchema = {
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    idCardImage: { type: String, required: true },
};

const bookingSchema = new mongoose.Schema(
    {
        bookingId: { type: String, required: true },
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },

        car: { type: carSnapshotSchema, required: true },
        pickupDate: { type: String, required: true },
        returnDate: { type: String, required: true },
        days: { type: Number, required: true },

        addOns: { type: [addOnSchema], default: [] },
        rentalSubtotal: { type: Number, required: true },
        addOnsTotal: { type: Number, default: 0 },
        serviceFee: { type: Number, required: true },
        total: { type: Number, required: true },
        // Prices switched from USD to PKR in Dec 2026. Every new booking is
        // PKR; bookings made before the switch are marked "USD" by
        // scripts/convertToPkr.js so their old amounts aren't mislabelled.
        currency: { type: String, enum: ["PKR", "USD"], default: "PKR" },

        renter: {
            type: new mongoose.Schema(
                {
                    ...idHolderSchema,
                    email: { type: String, required: true, trim: true, lowercase: true },
                },
                { _id: false }
            ),
            required: true,
        },
        guarantor: {
            type: new mongoose.Schema(idHolderSchema, { _id: false }),
            required: true,
        },

        status: {
            type: String,
            enum: ["pending", "confirmed", "cancelled"],
            default: "pending",
        },
    },
    { timestamps: true }
);

export default mongoose.model("Booking", bookingSchema);

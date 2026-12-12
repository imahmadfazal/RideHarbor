import Booking from "../models/Booking.js";
import { todayDateString } from "../utils/dateHelpers.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateBookingPayload(body) {
    const errors = [];
    const { car, renter, guarantor } = body;

    if (!car?.id || !car?.name) errors.push("Car details are required.");
    if (!body.pickupDate || !body.returnDate) errors.push("Pickup and return dates are required.");
    if (typeof body.total !== "number") errors.push("A calculated total is required.");

    if (!renter?.fullName?.trim()) errors.push("Renter full name is required.");
    if (!renter?.email || !EMAIL_PATTERN.test(renter.email)) errors.push("A valid renter email is required.");
    if (!renter?.phone?.trim()) errors.push("Renter phone number is required.");
    if (!renter?.idCardImage) errors.push("Renter ID card image is required.");

    if (!guarantor?.fullName?.trim()) errors.push("Guarantor full name is required.");
    if (!guarantor?.phone?.trim()) errors.push("Guarantor phone number is required.");
    if (!guarantor?.idCardImage) errors.push("Guarantor ID card image is required.");

    return errors;
}

/**
 * POST /api/bookings
 * Public (guest checkout allowed) — attachUserIfPresent links the
 * booking to an account when the requester happens to be signed in.
 *
 * Fields are whitelisted explicitly rather than spreading req.body
 * directly into Booking.create(): this data includes ID card photos
 * and contact details, so it isn't safe to trust arbitrary extra
 * client-supplied fields (e.g. a spoofed `status` or `user`).
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function createBooking(req, res) {
    const errors = validateBookingPayload(req.body);
    if (errors.length > 0) {
        return res.status(400).json({ message: errors[0], errors });
    }

    const { bookingId, car, pickupDate, returnDate, days, addOns, rentalSubtotal, addOnsTotal, serviceFee, total, renter, guarantor } = req.body;

    const booking = await Booking.create({
        bookingId,
        user: req.user ? req.user._id : null,
        car: {
            id: car.id,
            name: car.name,
            badge: car.badge,
            description: car.description,
            transmission: car.transmission,
            seats: car.seats,
            fuel: car.fuel,
            price: car.price,
            category: car.category,
            image: car.image,
        },
        pickupDate,
        returnDate,
        days,
        addOns: Array.isArray(addOns)
            ? addOns.map((addOn) => ({ id: addOn.id, label: addOn.label, price: addOn.price }))
            : [],
        rentalSubtotal,
        addOnsTotal,
        serviceFee,
        total,
        currency: "PKR",
        renter: {
            fullName: renter.fullName,
            email: renter.email,
            phone: renter.phone,
            idCardImage: renter.idCardImage,
        },
        guarantor: {
            fullName: guarantor.fullName,
            phone: guarantor.phone,
            idCardImage: guarantor.idCardImage,
        },
    });

    res.status(201).json({
        booking: {
            id: booking._id,
            bookingId: booking.bookingId,
            status: booking.status,
            createdAt: booking.createdAt,
        },
    });
}

/**
 * GET /api/bookings — admin only. Powers the admin bookings dashboard.
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function getBookings(req, res) {
    const bookings = await Booking.find().sort({ createdAt: -1 });
    res.json({ bookings });
}

const BOOKING_STATUSES = ["pending", "confirmed", "cancelled"];

/**
 * PATCH /api/bookings/:id/status — admin only. This is the "approve /
 * deny" action the admin panel exposes; it's the only place a
 * booking's status can change.
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function updateBookingStatus(req, res) {
    const { status } = req.body;
    if (!BOOKING_STATUSES.includes(status)) {
        return res.status(400).json({ message: "Status must be one of: " + BOOKING_STATUSES.join(", ") });
    }

    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.status(404).json({ message: "Booking not found." });

    booking.status = status;
    await booking.save();

    res.json({ booking });
}

/**
 * GET /api/bookings/mine — the signed-in user's own upcoming/active
 * bookings, newest first. Bookings whose returnDate has already passed
 * are excluded here (this only affects what the user sees on "My
 * Bookings" — the record itself isn't deleted, since an eventual admin
 * panel still needs full rental history).
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function getMyBookings(req, res) {
    const bookings = await Booking.find({
        user: req.user._id,
        returnDate: { $gte: todayDateString() },
    }).sort({ createdAt: -1 });
    res.json({ bookings });
}

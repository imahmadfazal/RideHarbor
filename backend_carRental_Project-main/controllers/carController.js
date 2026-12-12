import Car from "../models/Car.js";
import Booking from "../models/Booking.js";
import { todayDateString } from "../utils/dateHelpers.js";

const CATEGORIES = ["sports", "luxury", "suv"];
const TRANSMISSIONS = ["Automatic", "Manual"];
const FUEL_TYPES = ["Petrol", "Diesel", "Electric", "Hybrid"];

function validateCarPayload(body, { partial = false } = {}) {
    const errors = [];
    const has = (field) => Object.prototype.hasOwnProperty.call(body, field);

    if (!partial || has("id")) {
        if (!body.id || !body.id.trim()) errors.push("A unique car id (slug) is required.");
    }
    if (!partial || has("name")) {
        if (!body.name || !body.name.trim()) errors.push("Name is required.");
    }
    if (!partial || has("transmission")) {
        if (!TRANSMISSIONS.includes(body.transmission)) errors.push("A valid transmission is required.");
    }
    if (!partial || has("fuel")) {
        if (!FUEL_TYPES.includes(body.fuel)) errors.push("A valid fuel type is required.");
    }
    if (!partial || has("category")) {
        if (!CATEGORIES.includes(body.category)) errors.push("A valid category is required.");
    }
    if (!partial || has("seats")) {
        if (!body.seats || Number.isNaN(Number(body.seats))) errors.push("A valid seat count is required.");
    }
    if (!partial || has("price")) {
        if (!body.price || Number.isNaN(Number(body.price))) errors.push("A valid daily price is required.");
    }
    if (!partial || has("image")) {
        if (!body.image || !body.image.trim()) errors.push("An image is required.");
    }
    if (has("galleryImages") && !Array.isArray(body.galleryImages)) {
        errors.push("galleryImages must be an array of image URLs.");
    }
    if (has("quantity") && (!Number.isFinite(Number(body.quantity)) || Number(body.quantity) < 1)) {
        errors.push("Quantity must be a number of at least 1.");
    }

    return errors;
}

// Attaches `availableUnits` (quantity minus how many are currently tied
// up in a confirmed, not-yet-returned booking) to each car. Only
// "confirmed" bookings count — pending requests haven't actually
// claimed a unit yet, and a booking stops counting the moment its
// returnDate passes, which is what makes a "fully booked" car free up
// again on its own without any admin action.
async function attachAvailability(cars) {
    if (cars.length === 0) return [];

    const carIds = cars.map((car) => car.id);
    const rows = await Booking.aggregate([
        { $match: { status: "confirmed", "car.id": { $in: carIds }, returnDate: { $gte: todayDateString() } } },
        { $group: { _id: "$car.id", count: { $sum: 1 } } },
    ]);
    const bookedCounts = rows.reduce((acc, row) => {
        acc[row._id] = row.count;
        return acc;
    }, {});

    return cars.map((car) => {
        // .lean() returns raw stored documents, so schema defaults
        // don't apply — cars saved before `quantity` existed have no
        // such field at all. Default to 1 here rather than let
        // `undefined - n` produce NaN/null downstream.
        const quantity = car.quantity ?? 1;
        return {
            ...car,
            quantity,
            availableUnits: Math.max(0, quantity - (bookedCounts[car.id] || 0)),
        };
    });
}

// Curated display order: by category, then admin-set order, then age.
const FLEET_ORDER = { category: 1, order: 1, createdAt: 1 };

/**
 * Cars matching `filter`, in fleet display order, with availableUnits.
 * @param {object} filter Mongoose filter, e.g. { isActive: true }
 */
async function listFleet(filter) {
    const cars = await Car.find(filter).sort(FLEET_ORDER).lean();
    return attachAvailability(cars);
}

/**
 * GET /api/cars — public. Powers the entire public fleet (home
 * collections, search results, car detail, booking lookup), so it only
 * returns active listings.
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function getCars(req, res) {
    res.json({ cars: await listFleet({ isActive: true }) });
}

/**
 * GET /api/cars/:id — public.
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function getCarById(req, res) {
    const car = await Car.findOne({ id: req.params.id, isActive: true }).lean();
    if (!car) return res.status(404).json({ message: "Car not found." });
    const [withAvailability] = await attachAvailability([car]);
    res.json({ car: withAvailability });
}

/**
 * GET /api/cars/admin/all — admin only. Includes inactive listings so
 * the fleet management page can show/restore hidden cars too.
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function getAllCarsAdmin(req, res) {
    res.json({ cars: await listFleet({}) });
}

/**
 * POST /api/cars — admin only.
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function createCar(req, res) {
    const errors = validateCarPayload(req.body);
    if (errors.length > 0) return res.status(400).json({ message: errors[0], errors });

    const existing = await Car.findOne({ id: req.body.id.trim() });
    if (existing) return res.status(409).json({ message: "A car with that id already exists." });

    const { id, name, badge, description, transmission, seats, fuel, price, category, image, quantity } = req.body;
    const car = await Car.create({
        id: id.trim(),
        name,
        badge,
        description,
        transmission,
        seats,
        fuel,
        price,
        category,
        image,
        quantity: quantity ? Number(quantity) : 1,
    });

    res.status(201).json({ car });
}

/**
 * PUT /api/cars/:id — admin only. Partial update (only whitelisted
 * fields present in the body are touched).
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function updateCar(req, res) {
    const errors = validateCarPayload(req.body, { partial: true });
    if (errors.length > 0) return res.status(400).json({ message: errors[0], errors });

    const car = await Car.findOne({ id: req.params.id });
    if (!car) return res.status(404).json({ message: "Car not found." });

    const updatable = ["name", "badge", "description", "transmission", "seats", "fuel", "price", "category", "image", "isActive", "order", "video", "galleryImages", "quantity"];
    for (const field of updatable) {
        if (Object.prototype.hasOwnProperty.call(req.body, field)) {
            car[field] = req.body[field];
        }
    }

    await car.save();
    res.json({ car });
}

/**
 * DELETE /api/cars/:id — admin only. Hard delete is safe here: every
 * Booking already snapshot-copies the car's fields at reservation time
 * (see Booking.car), so removing the catalog entry doesn't corrupt any
 * existing booking record.
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function deleteCar(req, res) {
    const car = await Car.findOneAndDelete({ id: req.params.id });
    if (!car) return res.status(404).json({ message: "Car not found." });
    res.json({ message: "Car deleted." });
}

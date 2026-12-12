import User from "../models/User.js";
import Booking from "../models/Booking.js";
import Car from "../models/Car.js";

/**
 * GET /api/admin/stats — admin only. Powers the dashboard's at-a-glance
 * cards. Kept as one aggregate call instead of making the frontend hit
 * three separate list endpoints just to count them.
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function getStats(req, res) {
    const [totalUsers, totalCars, activeCars, bookingsByStatus, revenueAgg] = await Promise.all([
        User.countDocuments(),
        Car.countDocuments(),
        Car.countDocuments({ isActive: true }),
        Booking.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
        Booking.aggregate([
            { $match: { status: "confirmed" } },
            { $group: { _id: { $ifNull: ["$currency", "PKR"] }, total: { $sum: "$total" } } },
        ]),
    ]);

    const statusCounts = { pending: 0, confirmed: 0, cancelled: 0 };
    for (const entry of bookingsByStatus) {
        statusCounts[entry._id] = entry.count;
    }

    const recentBookings = await Booking.find().sort({ createdAt: -1 }).limit(5);

    res.json({
        totalUsers,
        totalCars,
        activeCars,
        totalBookings: statusCounts.pending + statusCounts.confirmed + statusCounts.cancelled,
        bookingsByStatus: statusCounts,
        // PKR revenue; older bookings made in USD (before the switch to
        // rupees) are reported separately rather than mixed in.
        confirmedRevenue: revenueAgg.find((row) => row._id === "PKR")?.total || 0,
        confirmedRevenueUsd: revenueAgg.find((row) => row._id === "USD")?.total || 0,
        recentBookings,
    });
}

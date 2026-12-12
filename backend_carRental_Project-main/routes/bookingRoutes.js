import { Router } from "express";
import { createBooking, getBookings, getMyBookings, updateBookingStatus } from "../controllers/bookingController.js";
import { protect, authorize, attachUserIfPresent } from "../middleware/authMiddleware.js";

const router = Router();

router.post("/", attachUserIfPresent, createBooking);
router.get("/mine", protect, getMyBookings);
router.get("/", protect, authorize("admin"), getBookings);
router.patch("/:id/status", protect, authorize("admin"), updateBookingStatus);

export default router;

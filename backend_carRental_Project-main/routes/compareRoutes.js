import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import {
    getCompanies,
    getPrices,
    getPriceDetail,
    searchModel,
    getRecommendation,
    startRefresh,
    getStatus,
    updateCompany,
} from "../controllers/compareController.js";
import { protect, authorize } from "../middleware/authMiddleware.js";

const router = Router();

const MINUTE_MS = 60 * 1000;

/**
 * Builds a per-IP rate limiter with the project's standard options.
 * @param {number} minutes length of the window
 * @param {number} limit requests allowed per IP in that window
 * @param {string} message shown to the client when the limit is hit
 */
function perIpLimit(minutes, limit, message) {
    return rateLimit({
        windowMs: minutes * MINUTE_MS,
        limit,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        message: { message },
    });
}

// Public comparison endpoints: 60 requests / 15 minutes per IP.
const publicLimiter = perIpLimit(15, 60, "Too many requests. Please wait a few minutes and try again.");

// The AI Advisor calls the AI: 10 requests / 15 minutes per IP.
const recommendLimiter = perIpLimit(15, 10, "You've asked for a lot of recommendations. Please wait a few minutes and try again.");

// The refresh triggers scraping + AI calls: 5 / hour per IP.
const refreshLimiter = perIpLimit(60, 5, "Refresh limit reached (5 per hour). Please try again later.");

router.get("/companies", publicLimiter, getCompanies);
router.get("/prices", publicLimiter, getPrices);
router.get("/prices/:id", publicLimiter, getPriceDetail);
router.get("/search", publicLimiter, searchModel);
router.post("/recommend", recommendLimiter, getRecommendation);

router.post("/refresh", protect, authorize("admin"), refreshLimiter, startRefresh);
router.get("/status", protect, authorize("admin"), getStatus);
router.patch("/companies/:id", protect, authorize("admin"), updateCompany);

export default router;

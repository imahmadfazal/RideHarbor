import { Router } from "express";
import rateLimit from "express-rate-limit";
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

// Public comparison endpoints: 60 requests / 15 minutes per IP.
const publicLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { message: "Too many requests. Please wait a few minutes and try again." },
});

// The AI Advisor calls the AI: 10 requests / 15 minutes per IP.
const recommendLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { message: "You've asked for a lot of recommendations. Please wait a few minutes and try again." },
});

// The refresh triggers scraping + AI calls: 5 / hour per IP.
const refreshLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { message: "Refresh limit reached (5 per hour). Please try again later." },
});

router.get("/companies", publicLimiter, getCompanies);
router.get("/prices", publicLimiter, getPrices);
router.get("/prices/:id", publicLimiter, getPriceDetail);
router.get("/search", publicLimiter, searchModel);
router.post("/recommend", recommendLimiter, getRecommendation);

router.post("/refresh", protect, authorize("admin"), refreshLimiter, startRefresh);
router.get("/status", protect, authorize("admin"), getStatus);
router.patch("/companies/:id", protect, authorize("admin"), updateCompany);

export default router;

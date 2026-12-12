import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { logger } from "../utils/logger.js";

const log = logger.child("auth");

/**
 * protect
 * -------
 * Authentication: verifies the Bearer JWT and attaches the matching
 * user document (minus password) to req.user. Rejects with 401 if the
 * header is missing, malformed, or the token is invalid/expired.
 */
export async function protect(req, res, next) {
    const header = req.headers.authorization;

    if (!header || !header.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Not authorized, no token provided" });
    }

    try {
        const token = header.split(" ")[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const user = await User.findById(decoded.id);
        if (!user) {
            return res.status(401).json({ message: "Not authorized, user no longer exists" });
        }

        req.user = user;
        next();
    } catch (err) {
        log.debug("Rejected bearer token", err);
        return res.status(401).json({ message: "Not authorized, invalid or expired token" });
    }
}

/**
 * authorize
 * ---------
 * Authorization: gates a route to specific roles. Must run after
 * protect() so req.user is already populated.
 */
export function authorize(...roles) {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({ message: "Forbidden: insufficient permissions" });
        }
        next();
    };
}

/**
 * attachUserIfPresent
 * ---------------------
 * "Optional auth" for routes that work for both guests and signed-in
 * users (e.g. creating a booking without requiring an account first).
 * If a valid Bearer token is present, req.user is populated; if it's
 * missing, malformed, or expired, the request just proceeds as a
 * guest instead of being rejected.
 */
export async function attachUserIfPresent(req, res, next) {
    const header = req.headers.authorization;

    if (header && header.startsWith("Bearer ")) {
        try {
            const token = header.split(" ")[1];
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            const user = await User.findById(decoded.id);
            if (user) req.user = user;
        } catch (err) {
            // Invalid/expired token — fall through and continue as a guest.
            log.debug("Optional auth: invalid token, continuing as guest", err);
        }
    }

    next();
}

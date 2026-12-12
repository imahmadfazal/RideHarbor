import { OAuth2Client } from "google-auth-library";
import User from "../models/User.js";
import generateToken from "../utils/generateToken.js";
import { logger } from "../utils/logger.js";

const log = logger.child("auth");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

/** Shapes the fields sent back to the client — never the password hash. */
function toPublicUser(user) {
    return {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone || "",
        avatar: user.avatar || "",
        role: user.role,
    };
}

/**
 * POST /api/auth/register
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function registerUser(req, res) {
    const { name, email, password, phone } = req.body;

    if (!name || !name.trim()) return res.status(400).json({ message: "Name is required." });
    if (!email || !EMAIL_PATTERN.test(email)) {
        return res.status(400).json({ message: "A valid email is required." });
    }
    if (!password || password.length < 6) {
        return res.status(400).json({ message: "Password must be at least 6 characters." });
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
        return res.status(409).json({ message: "An account with that email already exists." });
    }

    const user = await User.create({ name, email, password, phone });

    res.status(201).json({
        user: toPublicUser(user),
        token: generateToken(user),
    });
}

/**
 * POST /api/auth/login
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function loginUser(req, res) {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ message: "Email and password are required." });
    }

    const user = await User.findOne({ email: email.toLowerCase() }).select("+password");

    if (!user || !user.password) {
        return res.status(401).json({ message: "Invalid email or password." });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
        return res.status(401).json({ message: "Invalid email or password." });
    }

    res.json({
        user: toPublicUser(user),
        token: generateToken(user),
    });
}

/**
 * POST /api/auth/google
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function googleAuth(req, res) {
    const { credential } = req.body;

    if (!credential) {
        return res.status(400).json({ message: "Missing Google credential." });
    }

    let payload;
    try {
        const ticket = await googleClient.verifyIdToken({
            idToken: credential,
            audience: process.env.GOOGLE_CLIENT_ID,
        });
        payload = ticket.getPayload();
    } catch (err) {
        log.warn("Google sign-in rejected", err);
        return res.status(401).json({ message: "Invalid Google credential." });
    }

    const { sub: googleId, email, name, picture } = payload;

    let user = await User.findOne({ googleId });

    if (!user) {
        // Same email already registered with a password — link the accounts
        // instead of creating a duplicate.
        user = await User.findOne({ email: email.toLowerCase() });
        if (user) {
            user.googleId = googleId;
            if (!user.avatar) user.avatar = picture;
            await user.save();
        } else {
            user = await User.create({ name, email, googleId, avatar: picture });
        }
    }

    res.json({
        user: toPublicUser(user),
        token: generateToken(user),
    });
}

/**
 * GET /api/auth/me — the signed-in user's public profile (used to re-check a stored session).
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function getMe(req, res) {
    res.json({ user: toPublicUser(req.user) });
}

/**
 * GET /api/auth/users  (admin only — demonstrates role-based authorization)
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function getAllUsers(req, res) {
    const users = await User.find().sort({ createdAt: -1 });
    res.json({ users: users.map(toPublicUser) });
}

const ROLES = ["customer", "admin"];

/**
 * PATCH /api/auth/users/:id/role — admin only. Promotes/demotes a
 * user. Blocks an admin from demoting their own account so the panel
 * can never be locked out by a solo admin removing their own access.
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 */
export async function updateUserRole(req, res) {
    const { role } = req.body;
    if (!ROLES.includes(role)) {
        return res.status(400).json({ message: "Role must be one of: " + ROLES.join(", ") });
    }

    if (String(req.params.id) === String(req.user._id) && role !== "admin") {
        return res.status(400).json({ message: "You can't remove your own admin access." });
    }

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found." });

    user.role = role;
    await user.save();

    res.json({ user: toPublicUser(user) });
}

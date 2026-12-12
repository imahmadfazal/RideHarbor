import jwt from "jsonwebtoken";

/** Signs a JWT carrying just enough to identify + authorize the user. */
export default function generateToken(user) {
    return jwt.sign(
        { id: user._id, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || "30d" }
    );
}

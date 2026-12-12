import { Router } from "express";
import {
    registerUser,
    loginUser,
    googleAuth,
    getMe,
    getAllUsers,
    updateUserRole,
} from "../controllers/authController.js";
import { protect, authorize } from "../middleware/authMiddleware.js";

const router = Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/google", googleAuth);

router.get("/me", protect, getMe);
router.get("/users", protect, authorize("admin"), getAllUsers);
router.patch("/users/:id/role", protect, authorize("admin"), updateUserRole);

export default router;

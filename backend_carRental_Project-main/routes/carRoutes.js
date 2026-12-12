import { Router } from "express";
import {
    getCars,
    getCarById,
    getAllCarsAdmin,
    createCar,
    updateCar,
    deleteCar,
} from "../controllers/carController.js";
import { protect, authorize } from "../middleware/authMiddleware.js";

const router = Router();

router.get("/", getCars);
router.get("/admin/all", protect, authorize("admin"), getAllCarsAdmin);
router.get("/:id", getCarById);

router.post("/", protect, authorize("admin"), createCar);
router.put("/:id", protect, authorize("admin"), updateCar);
router.delete("/:id", protect, authorize("admin"), deleteCar);

export default router;

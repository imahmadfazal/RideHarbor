import { Router } from "express";
import mongoose from "mongoose";

const router = Router();

const CONNECTION_STATES = ["disconnected", "connected", "connecting", "disconnecting"];

router.get("/", (req, res) => {
    res.json({
        status: "ok",
        database: CONNECTION_STATES[mongoose.connection.readyState],
    });
});

export default router;

import mongoose from "mongoose";
import { logger } from "../utils/logger.js";

const log = logger.child("db");

/**
 * Connects Mongoose to MONGO_URI. Exits the process if the database is unreachable, because the API cannot work without it.
 * @returns {Promise<void>}
 */
export default async function connectDB() {
    const uri = process.env.MONGO_URI;

    try {
        const conn = await mongoose.connect(uri);
        log.info(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    } catch (err) {
        log.error("MongoDB connection failed", err);
        process.exit(1);
    }
}

import mongoose from "mongoose";

export default async function connectDB() {
    const uri = process.env.MONGO_URI;

    try {
        const conn = await mongoose.connect(uri);
        console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    } catch (err) {
        console.error("MongoDB connection failed:", err.message);
        process.exit(1);
    }
}

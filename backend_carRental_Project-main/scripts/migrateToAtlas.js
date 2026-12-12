import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config({ quiet: true });

// One-time migration: copies every document from the local MongoDB
// instance into the Atlas cluster pointed to by MONGO_URI. Safe to
// re-run — each collection is cleared on the Atlas side immediately
// before its documents are copied over, so re-running just re-syncs
// rather than duplicating.
const LOCAL_URI = "mongodb://127.0.0.1:27017/car_rental";
const COLLECTIONS = ["users", "cars", "bookings"];

async function migrate() {
    const localConn = await mongoose.createConnection(LOCAL_URI).asPromise();
    const atlasConn = await mongoose.createConnection(process.env.MONGO_URI).asPromise();

    console.log(`Local:  ${localConn.host}/${localConn.name}`);
    console.log(`Atlas:  ${atlasConn.host}/${atlasConn.name}`);

    for (const name of COLLECTIONS) {
        const docs = await localConn.collection(name).find({}).toArray();
        if (docs.length === 0) {
            console.log(`${name}: nothing to copy`);
            continue;
        }

        await atlasConn.collection(name).deleteMany({});
        await atlasConn.collection(name).insertMany(docs);
        console.log(`${name}: copied ${docs.length} document(s)`);
    }

    await localConn.close();
    await atlasConn.close();
    console.log("Migration complete.");
}

migrate().catch((err) => {
    console.error("Migration failed:", err.message);
    process.exit(1);
});

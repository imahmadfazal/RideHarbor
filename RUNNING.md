# Running the RideHarbor release package

This package (`rideharbor-vX.Y.Z.zip`) contains the backend source and the pre-built frontend.

## Requirements on the target computer
- **Node.js 20 or newer** (`node -v`)
- **MongoDB** running locally on `127.0.0.1:27017` (MongoDB Community Server), or a MongoDB Atlas URI

## 1. Backend (API on port 5000)

```bash
cd backend
npm ci --omit=dev            # install production dependencies
cp .env.example .env         # Windows: copy .env.example .env
```

Edit `.env`: set `JWT_SECRET` to any long random text. `GEMINI_API_KEY` is optional: without it
the site works, but price refresh is disabled and the AI Advisor uses its rule-based pick.

Load the demo data (only needed once, on an empty database):

```bash
npm run seed:cars            # RideHarbor's fleet
npm run seed:companies       # nearby rental companies
npm run compare:import       # saved competitor prices (works offline)
npm start                    # → http://localhost:5000/api/health
```

## 2. Frontend (website on port 5173)

In a second terminal:

```bash
npx --yes serve -s frontend -l 5173
```

Open **http://localhost:5173**. (The frontend is built to call the API at `http://localhost:5000/api`.)

## Admin account
Register a user on the site, then make it an admin from MongoDB (`role: "admin"`), or use an
existing admin account in your database.

# RideHarbor: User Guide

**Open the app:** start the backend (`npm start`) and frontend (`npm run dev`) as in the README, then go to **http://localhost:5173**.

## Customers

| Task | Steps |
|---|---|
| **Find a car** | Choose *Sports*, *Luxury* or *SUVs* on the home page, or use the search form (dates, price in PKR, seats). Click a car for its video, photos and **price per day (PKR)**. |
| **Book** | Pick pickup and return dates → **Reserve This Vehicle** (sign in first) → choose extras (insurance, extra driver, GPS, child seat) → enter your and your guarantor's details, upload both ID cards → **Confirm**. |
| **Track a booking** | **My Bookings** shows each booking's status: *pending* until an admin confirms or cancels it. |
| **Compare prices** | Click **Compare Prices**. Press **📍 Use my location** (or distances are from Air University, E-9). Choose a car type or type a model, e.g. **civic**. Results show 10 per page, cheapest first, with a **Best price** badge; RideHarbor's own car is pinned on top. Click any row for photos, details, a price check and **Call / WhatsApp / Map** buttons. |
| **Ask the AI Advisor** | On the Compare page click **Get a recommendation**, choose the trip type, passengers, budget and driver, then **Recommend a car**. You get the best match and two alternatives with reasons (*AI recommendation*, or *Smart match* when the AI is busy). |

Competitor prices are copied automatically from each company's website and may be out of date: confirm by phone before booking. Don't type personal details in the advisor's notes.

## Admins

Sign in with an admin account and open **Admin Panel**:

| Page | Use it to |
|---|---|
| Dashboard | see bookings, users, fleet size and confirmed revenue (PKR) |
| Bookings | view a booking and its ID cards, **Approve** or **Cancel** it |
| Users | promote a customer to admin, or back |
| Fleet / Card Images / Media Gallery | add, edit, hide or delete cars; set PKR price, photos and video |
| Competitor Prices | check the AI key and last refresh; **Refresh prices now** (live progress); **Hide / Show** a company |

Refresh competitor prices at most once a day: the free AI tier has a daily limit.

## Troubleshooting

| Problem | Fix |
|---|---|
| No competitor prices shown | run `npm run compare:import` (offline demo data) or refresh as admin |
| "AI key not configured" | add `GEMINI_API_KEY` to the backend `.env` and restart the backend |
| Advisor always shows *Smart match* | the AI's free limit is used up or it is slow; try later, or add `GROQ_API_KEY` |
| Location button does nothing | allow location in the browser (works on `localhost` or `https` only) |

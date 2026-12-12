# RideHarbor: user guide

## For customers

**Browse and book a car**
1. Open the site and pick a category: *Sports*, *Luxury* or *SUVs*. Use the search box or *Book Now* to filter by dates, price and seats.
2. Click a car to see its video, photos, specs and **price per day in PKR**.
3. Choose pickup and return dates and click **Reserve This Vehicle** (sign in or create an account first).
4. Add extras (insurance, extra driver, GPS, child seat), enter your details and your guarantor's, upload both ID cards, and confirm.
5. Your booking starts as *pending*. Follow it under **My Bookings** until the admin confirms it.

**Compare nearby prices**
1. Click **Compare Prices** in the menu.
2. Click **📍 Use my location** (allow it in the browser) to see distances from you; otherwise distances are from Air University, E-9.
3. Pick a car type (*Sedan, SUV, Luxury, Van, 7-Seater, Sports*) or type a model such as **civic** or **prado**.
4. Results show 10 cars per page, cheapest first when searching; the cheapest has a **Best price** badge. RideHarbor's own car is pinned at the top.
5. Click any row for the full page: photos, details, a price check against other companies, and **Call / WhatsApp / View on map** buttons.
6. Companies that don't publish prices are listed under **Prices not listed online**, so you can call them.

Competitor prices are copied automatically from each company's website and may be out of date. Always confirm by phone before booking.

**Ask the AI Advisor**
On the Compare page, click **Get a recommendation**, say what the trip is for, how many people, your budget and whether you want a driver, then **Recommend a car**. You get the best match and two alternatives, each with the reason it was chosen. *AI recommendation* means the AI explained it; *Smart match* means the rule-based pick was used because the AI was unavailable. Don't type personal details in the notes.

## For admins

Sign in with an admin account and open **Admin Panel**.

| Page | Use it to |
|---|---|
| Dashboard | See bookings, users, fleet size and confirmed revenue (PKR) |
| Bookings | Open a booking, view ID cards, **Approve** or **Cancel** it |
| Users | Promote a customer to admin or back |
| Fleet / Card Images / Media Gallery | Add, edit, hide or delete cars; set price (PKR/day), photos, video |
| Competitor Prices | See which AI is configured and when prices were last collected; **Refresh prices now** (progress updates live); **Hide / Show** a company |

Refresh competitor prices once a day at most: the free AI tier has a daily limit.

## Settings and troubleshooting

| Problem | Fix |
|---|---|
| Compare page shows no prices | Run `npm run compare:import` (offline demo data) or refresh prices as admin |
| "AI key not configured" | Add `GEMINI_API_KEY` to the backend `.env` and restart the backend |
| Advisor always says *Smart match* | The AI's free daily limit is used up; it works again the next day (or add `GROQ_API_KEY` as a backup) |
| Location button does nothing | Allow location in the browser; it only works on `localhost` or `https` |

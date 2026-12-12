# Sequence diagrams

Five main flows, using the real route, function and model names.

## 1. Customer books a car

```mermaid
sequenceDiagram
    actor C as Customer
    participant BP as BookingPage (React)
    participant P as pricing.js
    participant API as POST /api/bookings
    participant MW as attachUserIfPresent
    participant BC as bookingController.createBooking
    participant B as Booking (model)

    C->>BP: choose dates, add-ons, upload ID cards
    BP->>P: calculatePriceBreakdown({dailyRate, dates, add-ons})
    P-->>BP: days, subtotal, add-ons, service fee, total (PKR)
    C->>BP: Confirm booking
    BP->>API: booking JSON (+ JWT if signed in)
    API->>MW: optional auth
    MW->>BC: req.user (or guest)
    BC->>BC: validateBookingPayload(body)
    alt invalid
        BC-->>BP: 400 {message}
    else valid
        BC->>B: Booking.create({... status: "pending", currency: "PKR"})
        B-->>BC: saved booking
        BC-->>BP: 201 {booking}
        BP->>C: navigate to /booking-confirmation
    end
```

## 2. Admin refreshes competitor prices

```mermaid
sequenceDiagram
    actor A as Admin
    participant UI as AdminComparePage
    participant R as POST /api/compare/refresh
    participant CC as compareController.startRefresh
    participant PR as priceRefresher.refreshAll
    participant SF as siteFetcher.fetchSite
    participant AI as aiExtractor.extractPrices
    participant V as priceValidation
    participant DB as MongoDB

    A->>UI: Refresh prices now
    UI->>R: POST (JWT)
    R->>R: protect → authorize("admin") → refreshLimiter
    R->>CC: request
    CC->>CC: assertAiConfigured()
    CC-)PR: start in background
    CC-->>UI: 202 Refresh started
    loop every stale active company with a website
        PR->>SF: fetchSite(website, pricePages)
        SF->>SF: robots.txt check, ≤3 pages, clean text, tag photos
        SF-->>PR: pages, JSON-LD
        PR->>AI: extractPrices(text)
        AI-->>PR: candidate items (JSON)
        PR->>V: validateExtractedPrices(items, pages)
        V-->>PR: kept (number found in page) / rejected
        PR->>DB: replace this company's CompetitorPrice rows
        PR->>DB: save scrapeStatus, lastScrapedAt
    end
    loop every 4 s while running
        UI->>CC: GET /api/compare/status
        CC-->>UI: progress + per-company status
    end
```

## 3. Visitor searches a model ("civic")

```mermaid
sequenceDiagram
    actor V as Visitor
    participant CP as ComparePricesPage
    participant S as GET /api/compare/search
    participant CC as compareController.searchModel
    participant NM as normalizeModel
    participant DB as MongoDB
    participant CG as compareGrouping

    V->>CP: type "civic" (optional: Use my location)
    CP->>S: ?model=civic&lat&lng&page=1&limit=10
    S->>S: publicLimiter (60 / 15 min)
    S->>CC: request
    CC->>NM: normalizeModel("civic") → Honda Civic
    CC->>DB: active companies, CompetitorPrice{model: "Civic"}, active Cars
    CC->>CG: buildSearchRows() → cheapest first, distance, best price
    CC->>CG: paginate(rows, {page, limit})
    CC-->>CP: rows (10), pagination, RideHarbor match, contact-only companies
    CP->>V: table / cards + Prev · 1 · 2 · Next
```

## 4. Visitor opens a listing detail page

```mermaid
sequenceDiagram
    actor V as Visitor
    participant T as ComparisonTable
    participant D as CompareCarDetailPage
    participant API as GET /api/compare/prices/:id
    participant CC as compareController.getPriceDetail
    participant CG as compareGrouping

    V->>T: click a row
    T->>D: navigate /compare/car/:id
    D->>API: ?lat&lng
    API->>CC: request
    CC->>CC: isValidObjectId? listing + active company exist?
    alt not found
        CC-->>D: 404 Listing not found
    else found
        CC->>CG: buildSearchRows(same model), modelPriceStats()
        CC-->>D: listing, company, same-company rates, other companies, stats, RideHarbor match
        D->>V: gallery, price, details, price check, alternatives
    end
```

## 5. AI Advisor recommendation

```mermaid
sequenceDiagram
    actor V as Visitor
    participant AA as AiAdvisor
    participant API as POST /api/compare/recommend
    participant RP as recommend.parsePreferences
    participant RS as recommender.recommend
    participant RK as recommend.rankListings
    participant AI as aiExtractor.generateJson
    participant VAL as recommend.validateAiRecommendation

    V->>AA: trip purpose, passengers, budget, driver…
    AA->>API: preferences (+ location)
    API->>RP: validate + strip emails / phones / links from notes
    RP-->>API: prefs or 400
    API->>RS: recommend(prefs, origin)
    RS->>RS: cache hit? (30 min)
    RS->>RK: score every listing, drop impossible ones, keep best 8
    alt AI configured and available
        RS->>AI: preferences + shortlist (no personal data)
        AI-->>RS: {topPick, alternatives, advice}
        RS->>VAL: ids must be in shortlist, PKR numbers must be real
        VAL-->>RS: verified answer (or null)
    end
    alt AI unavailable or answer rejected
        RS->>RS: rule-based pick + reasons ("Smart match")
    end
    RS-->>AA: top pick, 2 alternatives, tip, RideHarbor match
```

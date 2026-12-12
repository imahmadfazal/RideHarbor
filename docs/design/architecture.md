# Architecture overview

RideHarbor is a two-tier web application.

```mermaid
flowchart LR
    subgraph Browser["Browser (React 19 + Vite)"]
        Views["Pages & components<br/>(View)"]
        Ctx["Context providers<br/>AuthContext · CarsContext · ThemeContext<br/>(observable model state)"]
        Api["utils/api.js<br/>(axios instance + JWT)"]
        Views <--> Ctx
        Views --> Api
        Ctx --> Api
    end

    subgraph Server["Node.js (Express 5)"]
        Routes["routes/*<br/>(URL → middleware chain)"]
        MW["middleware/*<br/>rate limit · protect · authorize · errorHandler"]
        Ctrl["controllers/*<br/>(Controller)"]
        Svc["services/*<br/>siteFetcher · aiExtractor · priceRefresher<br/>recommender · companySource"]
        Utils["utils/*<br/>pure domain logic"]
        Models["models/*<br/>Mongoose schemas (Model)"]
        Routes --> MW --> Ctrl
        Ctrl --> Svc --> Utils
        Ctrl --> Utils
        Ctrl --> Models
        Svc --> Models
    end

    DB[("MongoDB<br/>users · cars · bookings<br/>rentalcompanies · competitorprices")]
    Web["Competitor websites<br/>(robots.txt respected)"]
    AI["Gemini / Groq API<br/>(free tier)"]

    Api -- "HTTPS JSON /api/*" --> Routes
    Models --> DB
    Svc -- "admin refresh only" --> Web
    Svc -- "price extraction · advisor" --> AI
```

## Layers and responsibilities

| Layer | Folder | Responsibility |
|---|---|---|
| View | `CarRentalsFrontend-master/src/assets`, `src/admin` | Render pages, handle user events |
| Client model state | `src/context` | Signed-in user, fleet, theme; components re-render when it changes |
| Routing + cross-cutting | `backend/routes`, `backend/middleware` | Auth, roles, rate limits, error responses |
| Controller | `backend/controllers` | Validate request, call services/models, shape the JSON response |
| Services | `backend/services` | Multi-step workflows with I/O (web, AI, database) |
| Domain logic | `backend/utils` | Pure functions: scoring, validation, grouping, geo, pagination |
| Model / persistence | `backend/models` | Mongoose schemas stored in MongoDB |

## Key design decisions

- **Public pages only read MongoDB.** Scraping, AI and Google Places calls run only from the
  admin-only refresh or the CLI scripts, so visitor traffic never costs money or quota.
- **Anti-hallucination checks** sit between every AI answer and the database / UI
  (`utils/priceValidation.js`, `utils/recommend.js`).
- **Secrets only in the backend `.env`.** The frontend never sees an API key.

# Design patterns

Each pattern below is used in the code because it solves a real problem there.
Links point to the exact place in the source.

| Pattern | Category | Classes / modules involved | Problem it solves |
|---|---|---|---|
| **Factory** | Creational | `providerSettings()` in [aiExtractor.js](../backend_carRental_Project-main/services/aiExtractor.js#L196); `createLogger()` / `child()` in [logger.js](../backend_carRental_Project-main/utils/logger.js#L55) | Callers need a ready-to-use AI provider (model name, key check, call function) or a scoped logger without knowing how each one is assembled. |
| **Singleton** (module instance) | Creational | refresh `state` in [priceRefresher.js](../backend_carRental_Project-main/services/priceRefresher.js#L133); advice `cache` in [recommender.js](../backend_carRental_Project-main/services/recommender.js#L32); `logger` in [logger.js](../backend_carRental_Project-main/utils/logger.js) | There must be exactly **one** refresh-job state per server (so two refreshes can't run at once) and one shared advice cache. ES modules are evaluated once, so the module-level object is the single instance. |
| **Adapter** | Structural | `callGemini()` and `callGroq()` in [aiExtractor.js](../backend_carRental_Project-main/services/aiExtractor.js#L111) | Gemini (`generateContent`) and Groq (OpenAI-style `chat/completions`) have different request/response formats. Each adapter converts its API to one interface: `({model, system, prompt, timeoutMs}) → Promise<string>`. |
| **Facade** | Structural | `refreshAll()` / `refreshCompany()` in [priceRefresher.js](../backend_carRental_Project-main/services/priceRefresher.js#L150); `recommend()` in [recommender.js](../backend_carRental_Project-main/services/recommender.js#L77) | The price pipeline needs robots.txt, page fetching, text cleaning, AI extraction, validation, normalisation and database writes. The controller and CLI script call **one** function instead of coordinating six subsystems. |
| **Strategy** | Behavioral | `generateJson()` choosing a provider from `providerSettings()` in [aiExtractor.js](../backend_carRental_Project-main/services/aiExtractor.js#L227) | The AI provider is chosen at runtime (`AI_PROVIDER` in `.env`) and swapped automatically when the first one is busy or over its free limit, without changing any caller. |
| **Chain of Responsibility** | Behavioral | Express middleware in [compareRoutes.js](../backend_carRental_Project-main/routes/compareRoutes.js) and [authMiddleware.js](../backend_carRental_Project-main/middleware/authMiddleware.js): rate limiter → `protect` → `authorize("admin")` → controller → `notFound` → `errorHandler` | Each request passes through independent handlers; any one can stop it (429 too many requests, 401 not logged in, 403 not admin) or pass it on with `next()`. Adding a check never touches the controller. |
| **Observer** (MVC) | Behavioral | React Context providers [AuthContext](../CarRentalsFrontend-master/src/context/AuthContext.jsx), [CarsContext](../CarRentalsFrontend-master/src/context/CarsContext.jsx), [ThemeContext](../CarRentalsFrontend-master/src/context/ThemeContext.jsx) and the components that call `useAuth()` / `useCars()` | When the model changes (user logs in, fleet loads from the API, theme switches), every subscribed view re-renders automatically, e.g. the Navbar shows "Admin Panel" right after an admin logs in. |

## How the GUI follows MVC

| MVC role | Where |
|---|---|
| **Model** | Backend: Mongoose schemas in `backend/models`. Frontend: state held in the Context providers above. |
| **View** | React components in `src/assets/*` and `src/admin/*`; they only render props/state. |
| **Controller** | Backend: `backend/controllers/*`. Frontend: event handlers in pages (e.g. `handleSearch`, `handlePage` in `ComparePricesPage`) that call `utils/api.js` and update the model. |

The **Observer** link is what keeps View and Model in sync: views subscribe to a context and
React notifies them on every change.

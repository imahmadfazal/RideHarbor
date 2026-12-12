# Class diagram

JavaScript modules are shown as classes with the `<<module>>` stereotype; their exported
functions are the public operations. Mongoose schemas are shown as `<<entity>>`.

## Domain entities (backend/models)

```mermaid
classDiagram
    direction LR
    class User {
        <<entity>>
        +String name
        +String email
        -String password
        +String phone
        +String googleId
        +String avatar
        +String role  "customer | admin"
        +comparePassword(candidate) Promise~Boolean~
    }
    class Car {
        <<entity>>
        +String id
        +String name
        +String badge
        +String description
        +String transmission "Automatic | Manual"
        +Number seats
        +String fuel
        +Number price  "PKR per day"
        +String category "sports | luxury | suv"
        +String image
        +Boolean isActive
        +Number order
        +String video
        +String[] galleryImages
        +Number quantity
    }
    class Booking {
        <<entity>>
        +String bookingId
        +ObjectId user
        +CarSnapshot car
        +String pickupDate
        +String returnDate
        +Number days
        +AddOn[] addOns
        +Number rentalSubtotal
        +Number addOnsTotal
        +Number serviceFee
        +Number total
        +String currency "PKR | USD"
        +IdHolder renter
        +IdHolder guarantor
        +String status "pending | confirmed | cancelled"
    }
    class RentalCompany {
        <<entity>>
        +String name
        +String slug
        +String area
        +GeoPoint location
        +String phone
        +String whatsapp
        +String website
        +String[] pricePages
        +String googlePlaceId
        +Number rating
        +Number ratingCount
        +String source "static | places"
        +Boolean isActive
        +Date lastScrapedAt
        +String scrapeStatus
        +String scrapeError
    }
    class CompetitorPrice {
        <<entity>>
        +ObjectId company
        +String carNameRaw
        +String make
        +String model
        +String variant
        +Number year
        +String category
        +Number pricePerDay
        +String currency
        +Boolean withDriver
        +String rateType
        +String sourceUrl
        +String imageUrl
        +String[] images
        +Date extractedAt
    }
    User "0..1" <-- "*" Booking : made by
    Car "1" ..> "*" Booking : snapshot copied into
    RentalCompany "1" <-- "*" CompetitorPrice : listed by
```

## Price-comparison and advisor modules (backend/services, backend/utils)

```mermaid
classDiagram
    direction TB
    class compareController {
        <<module>>
        +getCompanies(req, res)
        +getPrices(req, res)
        +getPriceDetail(req, res)
        +searchModel(req, res)
        +getRecommendation(req, res)
        +startRefresh(req, res)
        +getStatus(req, res)
        +updateCompany(req, res)
    }
    class priceRefresher {
        <<module>>
        -state : RefreshState
        +refreshAll(options) Promise~Summary[]~
        +refreshCompany(company, log) Promise~Summary~
        +getRefreshState() RefreshState
        +isStale(company, now) Boolean
        +cacheHours() Number
    }
    class siteFetcher {
        <<module>>
        +fetchSite(website, extraPages) Promise~Site~
        +htmlToText(html, baseUrl) Object
        +extractImages($, baseUrl) Image[]
        +buildAiInput(site) String
        +pagesForValidation(site) Page[]
        +findImagesForModel(pages, model, sourceUrl, max) String[]
    }
    class aiExtractor {
        <<module>>
        +extractPrices(input) Promise~Item[]~
        +generateJson(options) Promise~String~
        +parseAiResponse(raw) Item[]
        +getAiConfig() AiConfig
        +assertAiConfigured() AiConfig
        -providerSettings(name) Provider
        -callGemini(request) Promise~String~
        -callGroq(request) Promise~String~
    }
    class recommender {
        <<module>>
        -cache : Map
        +recommend(prefs, origin) Promise~Result~
        +clearRecommendationCache()
    }
    class companySource {
        <<module>>
        +getCompanySource() String
        +syncCompaniesFromPlaces(point) Promise~Number~
        +toWhatsappDigits(phone) String
    }
    class priceValidation {
        <<module>>
        +extractNumbers(text) Set
        +isSanePrice(price) Boolean
        +validateExtractedPrices(items, pages) Result
    }
    class recommend {
        <<module>>
        +parsePreferences(body) Object
        +scoreListing(listing, prefs, range) Score
        +rankListings(listings, prefs, limit) Shortlist
        +validateAiRecommendation(raw, shortlist, budget) Answer
    }
    class compareGrouping {
        <<module>>
        +groupPricesByCompany(prices, companies, origin)
        +buildSearchRows(prices, companies, origin)
        +markBestPrice(rows)
        +paginate(items, options)
        +paginateGroups(groups, options)
        +modelPriceStats(rows)
    }
    class normalizeModel {
        <<module>>
        +normalizeModel(text) Model
        +normalizeExtractedCar(item, categories) Model
    }
    class geo {
        <<module>>
        +haversineKm(a, b) Number
        +parseLocation(query) Object
        +distanceTo(origin, location) Number
    }
    class AiNotConfiguredError
    class RetryableAiError
    class RobotsBlockedError
    Error <|-- AiNotConfiguredError
    Error <|-- RetryableAiError
    Error <|-- RobotsBlockedError

    compareController --> priceRefresher
    compareController --> recommender
    compareController --> compareGrouping
    compareController --> geo
    priceRefresher --> siteFetcher
    priceRefresher --> aiExtractor
    priceRefresher --> companySource
    priceRefresher --> priceValidation
    priceRefresher --> normalizeModel
    recommender --> recommend
    recommender --> aiExtractor
    recommender --> compareGrouping
    recommend --> priceValidation
    siteFetcher --> normalizeModel
    compareGrouping --> geo
    aiExtractor ..> AiNotConfiguredError : throws
    aiExtractor ..> RetryableAiError : throws
    siteFetcher ..> RobotsBlockedError : throws
```

## Frontend structure (MVC + Observer)

```mermaid
classDiagram
    direction LR
    class AuthContext {
        <<model state>>
        +user
        +login(credentials)
        +register(details)
        +loginWithGoogle(credential)
        +logout()
    }
    class CarsContext {
        <<model state>>
        +carsByCategory
        +allCars
        +refetch()
    }
    class ThemeContext {
        <<model state>>
        +theme
        +setTheme(name)
    }
    class api {
        <<module>>
        +get/post/put/patch/delete
    }
    class ComparePricesPage { <<view>> }
    class CompareCarDetailPage { <<view>> }
    class AiAdvisor { <<view>> }
    class Cardetailspage { <<view>> }
    class BookingPage { <<view>> }
    class AdminComparePage { <<view>> }
    AuthContext --> api
    CarsContext --> api
    ComparePricesPage --> api
    CompareCarDetailPage --> api
    AiAdvisor --> api
    BookingPage --> api
    AdminComparePage --> api
    Cardetailspage ..> CarsContext : subscribes
    Cardetailspage ..> AuthContext : subscribes
    BookingPage ..> CarsContext : subscribes
```

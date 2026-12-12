# State diagrams

## Booking status (`Booking.status`)

A booking is created `pending`. Only an admin can change it
(`PATCH /api/bookings/:id/status`); the endpoint accepts any of the three values, so an
admin can also correct a mistake (e.g. re-confirm a cancelled booking).

```mermaid
stateDiagram-v2
    [*] --> pending : createBooking()
    pending --> confirmed : admin approves
    pending --> cancelled : admin denies
    confirmed --> cancelled : admin cancels
    cancelled --> confirmed : admin corrects
    confirmed --> pending : admin resets
    cancelled --> pending : admin resets
    note right of confirmed
        Counts against Car.quantity
        until returnDate has passed
        (availableUnits).
    end note
```

## Competitor scrape status (`RentalCompany.scrapeStatus`)

```mermaid
stateDiagram-v2
    [*] --> never : seed:companies
    never --> Fetching : refresh (stale or forced)
    ok --> Fetching : refresh
    no_prices --> Fetching : refresh
    error --> Fetching : refresh
    blocked_by_robots --> Fetching : refresh
    no_website --> no_website : refresh (no website to read)

    Fetching --> no_website : company has no website
    Fetching --> blocked_by_robots : robots.txt disallows (old prices deleted)
    Fetching --> error : site unreachable / AI failed (old prices kept)
    Fetching --> Extracting : pages read
    Extracting --> ok : ≥1 validated price saved
    Extracting --> no_prices : 0 prices passed validation
    Extracting --> error : AI error (old prices kept)
```

## Price refresh job (`priceRefresher` module state)

Only one refresh can run at a time per server process.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Running : refreshAll() — running=false and AI key configured
    Idle --> Idle : refreshAll() — no AI key (AiNotConfiguredError)
    Running --> Running : refreshAll() rejected ("A refresh is already running")
    Running --> Idle : all due companies processed (progress = Done, advice cache cleared)
    Running --> Idle : unexpected error (state.error set)
```

## Car visibility (`Car.isActive`)

```mermaid
stateDiagram-v2
    [*] --> Active : createCar()
    Active --> Hidden : admin hides (isActive=false)
    Hidden --> Active : admin shows (isActive=true)
    Active --> [*] : admin deletes
    Hidden --> [*] : admin deletes
```

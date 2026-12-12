# Specifications in code (design by contract)

Critical functions check their **preconditions** (what the caller must guarantee),
**postconditions** (what the function promises) and **invariants** (what is always true).
The checks use [`utils/contracts.js`](../backend_carRental_Project-main/utils/contracts.js): `requires()`, `ensures()`
and `invariant()`, which throw the custom `ContractViolationError` when a condition fails.

In correct code these checks never fail; a failure reveals a programming error at the point
where it happens instead of letting bad data spread.

## 1. `paginate(items, { page, limit })` — [compareGrouping.js](../backend_carRental_Project-main/utils/compareGrouping.js)

| Kind | Condition |
|---|---|
| Precondition | `items` is an array |
| Precondition | `page` is an integer ≥ 1 |
| Precondition | `limit` is an integer ≥ 1 |
| Invariant | `totalPages ≥ 1` (an empty list is one empty page) |
| Postcondition | the returned page holds at most `limit` items |
| Postcondition | `1 ≤ page ≤ totalPages` (a page past the end is clamped) |

Tests: `paginate_pageBelowOne_throwsPreconditionViolation`, `paginate_limitBelowOne_…`,
`paginate_itemsNotAnArray_…` in `tests/paginationAndImages.test.js`.

## 2. `validateExtractedPrices(items, pages)` — [priceValidation.js](../backend_carRental_Project-main/utils/priceValidation.js)

The anti-hallucination check between the AI and the database.

| Kind | Condition |
|---|---|
| Precondition | `items` is an array |
| Precondition | `pages` is an array of `{ url, text }` |
| Postcondition | every item ends up in `kept` **or** `rejected` (`kept + rejected = items`) |
| Postcondition | every kept price is within PKR 1,000–500,000 and has a `sourceUrl` |

Tests: `validateExtractedPrices_itemsNotAnArray_…`, `…_pagesNotAnArray_…`,
`…_anyInput_everyItemIsKeptOrRejected` in `tests/priceValidation.test.js`.

## 3. `rankListings(listings, prefs, limit)` — [recommend.js](../backend_carRental_Project-main/utils/recommend.js)

Builds the AI Advisor's shortlist.

| Kind | Condition |
|---|---|
| Precondition | `listings` is an array |
| Precondition | `limit` is an integer ≥ 1 |
| Postcondition | the shortlist has at most `limit` items |
| Postcondition | the shortlist is sorted by score, highest first |
| Postcondition | no company + model pair appears twice |

Tests: `rankListings_listingsNotAnArray_…`, `rankListings_limitZero_…`,
`rankListings_validInput_shortlistSortedAndWithinLimit` in `tests/recommend.test.js`.

## 4. The contract helpers themselves — [contracts.js](../backend_carRental_Project-main/utils/contracts.js)

`requires`, `ensures` and `invariant` are specified by `tests/contracts.test.js`
(each throws `ContractViolationError` with `kind` = precondition / postcondition / invariant).

## Why these checks don't change behaviour

All callers already pass valid values (e.g. `paginate` always receives the output of
`parsePagination`, which guarantees `page ≥ 1` and `1 ≤ limit ≤ 50`). The checks only fire
if a future change breaks one of these guarantees.

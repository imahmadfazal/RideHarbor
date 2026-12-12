import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import gsap from "gsap";
import Navbar from "../homeherosec/Navbar";
import Footer from "../Footer/Footer";
import api from "../../utils/api";
import LocationButton from "./LocationButton";
import CategoryTabs from "./CategoryTabs";
import ModelSearchBar from "./ModelSearchBar";
import ComparisonTable from "./ComparisonTable";
import Pagination from "./Pagination";
import AiAdvisor from "./AiAdvisor";
import { COMPARE_CATEGORIES, DEFAULT_LOCATION_LABEL, timeAgo, fullDate } from "./compareFormat";
import "./ComparePricesPage.css";

const VALID_CATEGORIES = COMPARE_CATEGORIES.map((c) => c.id);
const PAGE_SIZE = 10;

function requestKeyFor({ model, category, page, location }) {
    return JSON.stringify({ model, category, page, lat: location?.lat ?? null, lng: location?.lng ?? null });
}

/**
 * ComparePricesPage  (/compare — public, no login needed)
 * --------------------------------------------------------
 * Nearby rental companies and the daily prices they publish on their
 * own websites, next to RideHarbor's price. Two modes:
 *   - browse by category  (?category=suv)
 *   - search a model      (?model=civic)
 * The backend only reads cached data here; prices are collected ahead
 * of time by the admin refresh (scrape + AI extraction).
 */
export default function ComparePricesPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const model = (searchParams.get("model") || "").trim();
    const rawCategory = (searchParams.get("category") || "all").toLowerCase();
    const category = VALID_CATEGORIES.includes(rawCategory) ? rawCategory : "all";
    const page = Math.max(1, Number.parseInt(searchParams.get("page"), 10) || 1);

    // null = let the backend use its default (Air University E-9).
    const [location, setLocation] = useState(null);
    const [fallbackReason, setFallbackReason] = useState("");
    const [result, setResult] = useState({ key: null, data: null, error: "" });
    const pageRef = useRef(null);
    const resultsRef = useRef(null);

    const requestKey = requestKeyFor({ model, category, page, location });
    const isLoading = result.key !== requestKey;
    const data = isLoading ? null : result.data;
    const loadError = isLoading ? "" : result.error;

    useEffect(() => {
        window.scrollTo(0, 0);
    }, []);

    useEffect(() => {
        let cancelled = false;
        const key = requestKeyFor({ model, category, page, location });
        const coords = location ? { lat: location.lat, lng: location.lng } : {};
        const paging = { page, limit: PAGE_SIZE };
        const request = model
            ? api.get("/compare/search", { params: { model, ...coords, ...paging } })
            : api.get("/compare/prices", { params: { category, ...coords, ...paging } });

        request
            .then(({ data: body }) => {
                if (!cancelled) setResult({ key, data: body, error: "" });
            })
            .catch((err) => {
                if (cancelled) return;
                setResult({
                    key,
                    data: null,
                    error: err.response?.data?.message || "We couldn't load prices right now. Please try again.",
                });
            });

        return () => {
            cancelled = true;
        };
    }, [model, category, page, location]);

    // Entrance animation for the header (once) ...
    useEffect(() => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const ctx = gsap.context(() => {
            gsap.fromTo(
                ".compare-page__header, .compare-page__controls",
                { opacity: 0, y: -20 },
                { opacity: 1, y: 0, duration: 0.7, stagger: 0.1, ease: "power3.out" }
            );
        }, pageRef);
        return () => ctx.revert();
    }, []);

    // ... and for each new set of results.
    useEffect(() => {
        if (isLoading || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const ctx = gsap.context(() => {
            gsap.fromTo(
                ".compare-page__results",
                { opacity: 0, y: 20 },
                { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" }
            );
        }, pageRef);
        return () => ctx.revert();
    }, [isLoading, requestKey]);

    const view = useMemo(() => {
        if (!data) return null;
        if (model) {
            return {
                pagination: data.pagination,
                rows: data.rows || [],
                rideHarborRows: data.rideHarbor || [],
                rideHarborSummary: null,
                contactOnly: data.contactOnly || [],
            };
        }
        const rows = (data.groups || []).flatMap((group) =>
            group.prices.map((price) => ({ ...price, company: group.company }))
        );
        const ownCars = data.rideHarbor || [];
        const isAll = category === "all";
        return {
            pagination: data.pagination,
            rows,
            rideHarborRows: isAll ? [] : ownCars,
            rideHarborSummary:
                isAll && ownCars.length > 0
                    ? {
                          count: ownCars.length,
                          minPrice: Math.min(...ownCars.map((car) => car.pricePerDay)),
                          image: ownCars[0].image,
                      }
                    : null,
            contactOnly: data.contactOnly || [],
        };
    }, [data, model, category]);

    function handleCategory(next) {
        setSearchParams(next === "all" ? {} : { category: next });
    }

    function handleSearch(query) {
        setSearchParams({ model: query });
    }

    function handleClearSearch() {
        setSearchParams(category === "all" ? {} : { category });
    }

    // New location → distances change, so start again from page 1.
    function resetPage() {
        if (!searchParams.has("page")) return;
        const next = new URLSearchParams(searchParams);
        next.delete("page");
        setSearchParams(next);
    }

    function handleLocate(point) {
        setFallbackReason("");
        setLocation(point);
        resetPage();
    }

    function handleFallback(reason) {
        setFallbackReason(reason);
        setLocation(null);
        resetPage();
    }

    function handlePage(nextPage) {
        const next = new URLSearchParams(searchParams);
        if (nextPage <= 1) next.delete("page");
        else next.set("page", String(nextPage));
        setSearchParams(next);
        resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    const totalPrices = view?.pagination?.totalItems ?? view?.rows.length ?? 0;
    // RideHarbor's own cars are pinned on page 1 only, so every page
    // shows at most 10 cars.
    const isFirstPage = (view?.pagination?.page ?? 1) === 1;

    const lastUpdated = data?.lastUpdated || view?.rows.reduce((latest, row) => (!latest || row.extractedAt > latest ? row.extractedAt : latest), null);

    return (
        <div className="compare-page" ref={pageRef}>
            <Navbar />

            <div className="compare-page__content">
                <header className="compare-page__header">
                    <span className="compare-page__eyebrow">Islamabad · Nearby companies</span>
                    <h1 className="compare-page__heading">Compare Nearby Prices</h1>
                    <p className="compare-page__intro">
                        See what car rental companies near you charge per day, as listed on their own websites,
                        next to RideHarbor&rsquo;s price. Search a model to find everyone who offers it.
                    </p>
                </header>

                <section className="compare-page__controls" aria-label="Comparison options">
                    <div className="compare-page__location">
                        <LocationButton
                            isUsingDevice={Boolean(location)}
                            onLocate={handleLocate}
                            onFallback={handleFallback}
                        />
                        <p className="compare-page__location-note" role="status">
                            {location
                                ? "Distances are from your current location."
                                : `Distances are from ${DEFAULT_LOCATION_LABEL}.`}
                            {fallbackReason && <span className="compare-page__fallback"> {fallbackReason} Using Air University E-9 instead.</span>}
                        </p>
                    </div>

                    <ModelSearchBar
                        key={model}
                        initialValue={model}
                        onSearch={handleSearch}
                        onClear={handleClearSearch}
                    />

                    {!model && <CategoryTabs active={category} onChange={handleCategory} />}
                </section>

                <AiAdvisor location={location} />

                <section className="compare-page__results" aria-live="polite" ref={resultsRef}>
                    {model && data && (
                        <h2 className="compare-page__results-title">
                            {data.model ? `${data.make ? `${data.make} ` : ""}${data.model}` : `“${data.query}”`}
                            <span className="compare-page__results-count">
                                {totalPrices} price{totalPrices === 1 ? "" : "s"} found, cheapest first
                            </span>
                        </h2>
                    )}

                    {data && (
                        <p className="compare-page__meta">
                            All prices are in <strong>PKR</strong> per day. Competitor prices are exactly as listed on their own websites.
                            {lastUpdated && (
                                <span title={fullDate(lastUpdated)}> Prices last collected {timeAgo(lastUpdated)}.</span>
                            )}
                        </p>
                    )}

                    {isLoading && <p className="compare-page__status">Loading prices&hellip;</p>}

                    {!isLoading && loadError && (
                        <p className="compare-page__status compare-page__status--error">{loadError}</p>
                    )}

                    {!isLoading && view && totalPrices === 0 && (
                        <div className="compare-page__empty">
                            {model ? (
                                <>
                                    <h3 className="compare-page__empty-title">No nearby company lists this model online</h3>
                                    <p className="compare-page__empty-desc">
                                        None of the companies we track publish a price for &ldquo;{model}&rdquo; on their website.
                                        The companies below may still have it, so call or WhatsApp them to ask.
                                    </p>
                                </>
                            ) : category === "sports" ? (
                                <>
                                    <h3 className="compare-page__empty-title">No local companies list sports cars</h3>
                                    <p className="compare-page__empty-desc">
                                        Rental companies around Islamabad mostly offer sedans, SUVs and vans. Sports cars are
                                        something you&rsquo;ll only find at RideHarbor.
                                    </p>
                                </>
                            ) : (
                                <>
                                    <h3 className="compare-page__empty-title">No competitor prices here yet</h3>
                                    <p className="compare-page__empty-desc">
                                        We haven&rsquo;t collected any published prices for this category yet. Try another
                                        category, or contact the companies below directly.
                                    </p>
                                </>
                            )}
                        </div>
                    )}

                    {!isLoading && view && (view.rows.length > 0 || (isFirstPage && (view.rideHarborRows.length > 0 || view.rideHarborSummary))) && (
                        <ComparisonTable
                            rideHarborRows={isFirstPage ? view.rideHarborRows : []}
                            rideHarborSummary={isFirstPage ? view.rideHarborSummary : null}
                            rows={view.rows}
                            contactOnly={[]}
                            location={location}
                        />
                    )}

                    {!isLoading && view && <Pagination pagination={view.pagination} onChange={handlePage} />}

                    {!isLoading && view && view.contactOnly.length > 0 && (
                        <div className="compare-page__contact-only">
                            <h3 className="compare-page__subheading">Prices not listed online</h3>
                            <p className="compare-page__meta">
                                These nearby companies don&rsquo;t publish prices on a website. Call or WhatsApp them to ask.
                            </p>
                            <ComparisonTable rideHarborRows={[]} rideHarborSummary={null} rows={[]} contactOnly={view.contactOnly} />
                        </div>
                    )}

                    <p className="compare-page__disclaimer">
                        Competitor prices are collected automatically from each company&rsquo;s public website using AI and
                        may be out of date. Confirm with the company before booking.
                    </p>
                </section>
            </div>

            <Footer />
        </div>
    );
}

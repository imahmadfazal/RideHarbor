import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import gsap from "gsap";
import { FaCarSide } from "react-icons/fa";
import Navbar from "../homeherosec/Navbar";
import Footer from "../Footer/Footer";
import api from "../../utils/api";
import {
    formatPkr,
    formatDistance,
    driverLabel,
    rateTypeLabel,
    timeAgo,
    fullDate,
    telHref,
    whatsappHref,
    mapsHref,
    detailHref,
    DEFAULT_LOCATION_LABEL,
} from "./compareFormat";
import "./CompareCarDetailPage.css";

const CATEGORY_LABELS = {
    sedan: "Sedan",
    suv: "SUV",
    luxury: "Luxury",
    van: "Van",
    hatchback: "Hatchback",
    "7-seater": "7-Seater",
    sports: "Sports",
    other: "Other",
};

function hostOf(url) {
    try {
        return new URL(url).hostname.replace(/^www\./, "");
    } catch {
        return url;
    }
}

/** Big photo + thumbnails. Re-mounted (via key) for each listing. */
function Gallery({ images, alt, credit }) {
    const [active, setActive] = useState(0);
    const [failed, setFailed] = useState(() => new Set());
    const usable = images.filter((src) => !failed.has(src));
    const current = usable[Math.min(active, usable.length - 1)];

    const markFailed = (src) => setFailed((prev) => new Set(prev).add(src));

    return (
        <div className="car-listing__gallery">
            <div className="car-listing__main-photo">
                {current ? (
                    <img src={current} alt={alt} onError={() => markFailed(current)} />
                ) : (
                    <div className="car-listing__no-photo">
                        <FaCarSide aria-hidden="true" />
                        <span>No photo published by this company</span>
                    </div>
                )}
            </div>
            {usable.length > 1 && (
                <div className="car-listing__thumbs">
                    {usable.map((src, index) => (
                        <button
                            key={src}
                            type="button"
                            className={`car-listing__thumb ${src === current ? "car-listing__thumb--active" : ""}`}
                            onClick={() => setActive(index)}
                            aria-label={`Show photo ${index + 1}`}
                        >
                            <img src={src} alt="" loading="lazy" onError={() => markFailed(src)} />
                        </button>
                    ))}
                </div>
            )}
            {usable.length > 0 && <p className="car-listing__photo-credit">Photos from {credit}&rsquo;s website</p>}
        </div>
    );
}

function ContactActions({ company, sourceUrl }) {
    return (
        <div className="car-listing__actions">
            {company.phone && (
                <a className="car-listing__btn car-listing__btn--primary" href={telHref(company.phone)}>
                    Call {company.phone}
                </a>
            )}
            {company.whatsapp && (
                <a className="car-listing__btn car-listing__btn--whatsapp" href={whatsappHref(company.whatsapp)} target="_blank" rel="noopener noreferrer">
                    WhatsApp
                </a>
            )}
            {sourceUrl && (
                <a className="car-listing__btn" href={sourceUrl} target="_blank" rel="noopener noreferrer">
                    See price on {hostOf(sourceUrl)} ↗
                </a>
            )}
            <a className="car-listing__btn" href={mapsHref(company)} target="_blank" rel="noopener noreferrer">
                View on map ↗
            </a>
        </div>
    );
}

/** Small linked card for "other rates" / "other companies" lists. */
function MiniListing({ row, location, showCompany }) {
    return (
        <Link to={detailHref(row.id, location)} className="car-listing__mini">
            <span className="car-listing__mini-photo">
                {row.imageUrl ? <img src={row.imageUrl} alt="" loading="lazy" /> : <FaCarSide aria-hidden="true" />}
            </span>
            <span className="car-listing__mini-body">
                {showCompany && <span className="car-listing__mini-company">{row.company.name}</span>}
                <span className="car-listing__mini-car">{row.carNameRaw || row.model}</span>
                <span className="car-listing__mini-meta">
                    {driverLabel(row.withDriver)}
                    {rateTypeLabel(row.rateType) && ` · ${rateTypeLabel(row.rateType)}`}
                    {showCompany && ` · ${formatDistance(row.company.distanceKm)}`}
                </span>
            </span>
            <span className="car-listing__mini-price">
                {formatPkr(row.pricePerDay)}
                {row.isBestPrice && <span className="car-listing__badge car-listing__badge--best">Best</span>}
            </span>
        </Link>
    );
}

/** Plain-language summary built only from the stored facts (no AI text). */
function summaryText(listing, company, stats) {
    const parts = [
        `${company.name} lists the ${listing.carNameRaw || listing.model} at ${formatPkr(listing.pricePerDay)} per day`,
    ];
    if (listing.withDriver === true) parts[0] += ", with a driver included";
    if (listing.withDriver === false) parts[0] += " as a self-drive rental";
    if (listing.rateType === "local") parts[0] += " for travel within the city";
    if (listing.rateType === "outstation") parts[0] += " for out-of-city trips";
    parts[0] += ".";

    if (stats && stats.listings > 1) {
        const diff = Math.round(((listing.pricePerDay - stats.average) / stats.average) * 100);
        const position =
            listing.pricePerDay === stats.min
                ? "the cheapest"
                : diff === 0
                  ? "about the average"
                  : diff < 0
                    ? `${Math.abs(diff)}% below the average`
                    : `${diff}% above the average`;
        parts.push(
            `Across ${stats.listings} listings for this model from ${stats.companies} compan${stats.companies === 1 ? "y" : "ies"}, prices range from ${formatPkr(stats.min)} to ${formatPkr(stats.max)}, so this one is ${position}.`
        );
    }
    if (company.distanceKm !== null && company.distanceKm !== undefined) {
        parts.push(`The office is ${formatDistance(company.distanceKm)} away, at ${company.area}.`);
    } else if (company.area) {
        parts.push(`The office address is ${company.area}.`);
    }
    return parts.join(" ");
}

/**
 * CompareCarDetailPage  (/compare/car/:priceId — public)
 * --------------------------------------------------------
 * Everything about one competitor listing: photo gallery, price and
 * rental terms, full details, the company and how to contact it, a
 * price check against other companies for the same model, and
 * RideHarbor's own alternative. Reads cached data only.
 */
export default function CompareCarDetailPage() {
    const { priceId } = useParams();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const routerLocation = useLocation();
    const pageRef = useRef(null);

    const lat = searchParams.get("lat");
    const lng = searchParams.get("lng");
    const visitorLocation = lat && lng ? { lat: Number(lat), lng: Number(lng) } : null;
    const requestKey = `${priceId}|${lat}|${lng}`;

    const [result, setResult] = useState({ key: null, data: null, error: "" });
    const isLoading = result.key !== requestKey;
    const data = isLoading ? null : result.data;

    useEffect(() => {
        window.scrollTo(0, 0);
    }, [priceId]);

    useEffect(() => {
        let cancelled = false;
        const key = `${priceId}|${lat}|${lng}`;
        api.get(`/compare/prices/${priceId}`, { params: lat && lng ? { lat, lng } : {} })
            .then(({ data: body }) => {
                if (!cancelled) setResult({ key, data: body, error: "" });
            })
            .catch((err) => {
                if (!cancelled) {
                    setResult({ key, data: null, error: err.response?.data?.message || "We couldn't load this listing." });
                }
            });
        return () => {
            cancelled = true;
        };
    }, [priceId, lat, lng]);

    useEffect(() => {
        if (isLoading || !data || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const ctx = gsap.context(() => {
            gsap.fromTo(
                ".car-listing__hero > *, .car-listing__section",
                { opacity: 0, y: 24 },
                { opacity: 1, y: 0, duration: 0.6, stagger: 0.08, ease: "power3.out" }
            );
        }, pageRef);
        return () => ctx.revert();
    }, [isLoading, data]);

    function handleBack(e) {
        // Go back to the exact results page (same search & page) when we came from it.
        if (routerLocation.key !== "default") {
            e.preventDefault();
            navigate(-1);
        }
    }

    const listing = data?.listing;
    const company = data?.company;
    const stats = data?.stats;
    // Some sites write just "Prado"; show "Toyota Prado" in that case.
    const rawName = listing ? listing.carNameRaw || listing.model : "";
    const title =
        listing && listing.make && !rawName.toLowerCase().includes(listing.make.toLowerCase())
            ? `${listing.make} ${rawName}`
            : rawName;

    return (
        <div className="car-listing" ref={pageRef}>
            <Navbar />

            <div className="car-listing__content">
                <Link to="/compare" className="car-listing__back" onClick={handleBack}>
                    &larr; Back to comparison
                </Link>

                {isLoading && <p className="car-listing__status">Loading listing&hellip;</p>}
                {!isLoading && result.error && (
                    <div className="car-listing__status car-listing__status--error">
                        <p>{result.error}</p>
                        <Link to="/compare" className="car-listing__btn">Go to Compare Prices</Link>
                    </div>
                )}

                {listing && company && (
                    <>
                        <section className="car-listing__hero">
                            <Gallery key={listing.id} images={listing.images || []} alt={title} credit={company.name} />

                            <div className="car-listing__panel">
                                <span className="car-listing__eyebrow">
                                    {CATEGORY_LABELS[listing.category] || listing.category} · {company.name}
                                </span>
                                <h1 className="car-listing__title">{title}</h1>

                                <div className="car-listing__chips">
                                    {listing.make && <span className="car-listing__chip">{listing.make}</span>}
                                    {listing.model && <span className="car-listing__chip">{listing.model}</span>}
                                    {listing.variant && <span className="car-listing__chip">{listing.variant}</span>}
                                    {listing.year && <span className="car-listing__chip">{listing.year}</span>}
                                </div>

                                <div className="car-listing__price">
                                    <span className="car-listing__price-value">{formatPkr(listing.pricePerDay)}</span>
                                    <span className="car-listing__price-unit">/ day</span>
                                </div>
                                <div className="car-listing__badges">
                                    {listing.isBestPrice && <span className="car-listing__badge car-listing__badge--best">Best price for this model</span>}
                                    <span className="car-listing__badge">
                                        {listing.withDriver === null ? "Driver: not stated" : driverLabel(listing.withDriver)}
                                    </span>
                                    {rateTypeLabel(listing.rateType) && <span className="car-listing__badge">{rateTypeLabel(listing.rateType)} rate</span>}
                                    <span className="car-listing__badge" title={fullDate(listing.extractedAt)}>Updated {timeAgo(listing.extractedAt)}</span>
                                </div>

                                <p className="car-listing__summary">{summaryText(listing, company, stats)}</p>

                                <ContactActions company={company} sourceUrl={listing.sourceUrl} />
                            </div>
                        </section>

                        <section className="car-listing__section car-listing__grid-2">
                            <div className="car-listing__card">
                                <h2 className="car-listing__heading">Car details</h2>
                                <dl className="car-listing__facts">
                                    <div><dt>Name on website</dt><dd>{listing.carNameRaw || "—"}</dd></div>
                                    <div><dt>Make</dt><dd>{listing.make || "—"}</dd></div>
                                    <div><dt>Model</dt><dd>{listing.model || "—"}</dd></div>
                                    <div><dt>Variant</dt><dd>{listing.variant || "—"}</dd></div>
                                    <div><dt>Year</dt><dd>{listing.year || "Not stated"}</dd></div>
                                    <div><dt>Category</dt><dd>{CATEGORY_LABELS[listing.category] || listing.category}</dd></div>
                                    <div><dt>Driver</dt><dd>{driverLabel(listing.withDriver)}</dd></div>
                                    <div><dt>Rate type</dt><dd>{rateTypeLabel(listing.rateType) || "Per day"}</dd></div>
                                    <div><dt>Price</dt><dd>{formatPkr(listing.pricePerDay)} per day (PKR)</dd></div>
                                    <div><dt>Last checked</dt><dd>{fullDate(listing.extractedAt)}</dd></div>
                                    <div className="car-listing__facts-wide">
                                        <dt>Source page</dt>
                                        <dd>
                                            <a href={listing.sourceUrl} target="_blank" rel="noopener noreferrer" className="car-listing__link">
                                                {listing.sourceUrl} ↗
                                            </a>
                                        </dd>
                                    </div>
                                </dl>
                            </div>

                            <div className="car-listing__card">
                                <h2 className="car-listing__heading">About {company.name}</h2>
                                <dl className="car-listing__facts">
                                    <div className="car-listing__facts-wide"><dt>Address</dt><dd>{company.area || "Not published"}</dd></div>
                                    <div>
                                        <dt>Distance</dt>
                                        <dd>
                                            {company.distanceKm !== null && company.distanceKm !== undefined
                                                ? `${formatDistance(company.distanceKm)} from ${visitorLocation ? "you" : DEFAULT_LOCATION_LABEL}`
                                                : "No map location published"}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt>Google rating</dt>
                                        <dd>
                                            {company.rating ? (
                                                <>
                                                    <span className="car-listing__star">★</span> {company.rating.toFixed(1)}
                                                    {company.ratingCount ? ` (${company.ratingCount} reviews)` : ""}
                                                </>
                                            ) : (
                                                "Not available"
                                            )}
                                        </dd>
                                    </div>
                                    <div><dt>Phone</dt><dd>{company.phone ? <a className="car-listing__link" href={telHref(company.phone)}>{company.phone}</a> : "—"}</dd></div>
                                    <div>
                                        <dt>Website</dt>
                                        <dd>
                                            {company.website ? (
                                                <a className="car-listing__link" href={company.website} target="_blank" rel="noopener noreferrer">
                                                    {hostOf(company.website)} ↗
                                                </a>
                                            ) : (
                                                "—"
                                            )}
                                        </dd>
                                    </div>
                                </dl>
                                <ContactActions company={company} />
                            </div>
                        </section>

                        {stats && stats.listings > 1 && (
                            <section className="car-listing__section car-listing__card">
                                <h2 className="car-listing__heading">Price check: {listing.model} in Islamabad</h2>
                                <div className="car-listing__stats">
                                    <div><span>Cheapest</span><strong>{formatPkr(stats.min)}</strong></div>
                                    <div><span>Average</span><strong>{formatPkr(stats.average)}</strong></div>
                                    <div><span>Highest</span><strong>{formatPkr(stats.max)}</strong></div>
                                    <div><span>Listings</span><strong>{stats.listings} from {stats.companies} compan{stats.companies === 1 ? "y" : "ies"}</strong></div>
                                </div>
                                <div className="car-listing__range" aria-hidden="true">
                                    <span
                                        className="car-listing__range-marker"
                                        style={{
                                            left: `${stats.max === stats.min ? 50 : ((listing.pricePerDay - stats.min) / (stats.max - stats.min)) * 100}%`,
                                        }}
                                    />
                                </div>
                                <p className="car-listing__range-caption">
                                    This listing ({formatPkr(listing.pricePerDay)}) on the range from cheapest to highest.
                                </p>
                                <Link to={`/compare?model=${encodeURIComponent(listing.model)}`} className="car-listing__link">
                                    See all {stats.listings} {listing.model} prices &rarr;
                                </Link>
                            </section>
                        )}

                        {data.rideHarbor.length > 0 && (
                            <section className="car-listing__section car-listing__card car-listing__rideharbor">
                                <h2 className="car-listing__heading">Rent it from RideHarbor instead</h2>
                                {data.rideHarbor.map((car) => (
                                    <div key={car.id} className="car-listing__rh-car">
                                        {car.image && <img src={car.image} alt={car.name} loading="lazy" />}
                                        <div>
                                            <strong>{car.name}</strong>
                                            <span className="car-listing__rh-price">
                                                {formatPkr(car.pricePerDay)} / day
                                            </span>
                                        </div>
                                        <Link to={car.url} className="car-listing__btn car-listing__btn--primary">View &amp; book</Link>
                                    </div>
                                ))}
                                <p className="car-listing__note">
                                    {data.rideHarbor[0].pricePerDay < listing.pricePerDay
                                        ? `That's ${formatPkr(listing.pricePerDay - data.rideHarbor[0].pricePerDay)} a day less than this listing.`
                                        : "Book online with RideHarbor in a few clicks."}
                                </p>
                            </section>
                        )}

                        {data.sameCompanyRates.length > 0 && (
                            <section className="car-listing__section">
                                <h2 className="car-listing__heading">Other {listing.model} rates from {company.name}</h2>
                                <div className="car-listing__mini-list">
                                    {data.sameCompanyRates.map((row) => (
                                        <MiniListing key={row.id} row={row} location={visitorLocation} />
                                    ))}
                                </div>
                            </section>
                        )}

                        {data.otherCompanies.length > 0 && (
                            <section className="car-listing__section">
                                <h2 className="car-listing__heading">{listing.model} at other companies</h2>
                                <div className="car-listing__mini-list">
                                    {data.otherCompanies.map((row) => (
                                        <MiniListing key={row.id} row={row} location={visitorLocation} showCompany />
                                    ))}
                                </div>
                            </section>
                        )}

                        <p className="car-listing__disclaimer">
                            This price was collected automatically from {company.name}&rsquo;s public website using AI and may be out of
                            date. Confirm with the company before booking.
                        </p>
                    </>
                )}
            </div>

            <Footer />
        </div>
    );
}

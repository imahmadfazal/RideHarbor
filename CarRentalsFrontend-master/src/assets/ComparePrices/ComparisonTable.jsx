import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FaCarSide } from "react-icons/fa";
import {
    formatPkr,
    formatDistance,
    driverLabel,
    rateTypeLabel,
    timeAgo,
    fullDate,
    telHref,
    whatsappHref,
    detailHref,
} from "./compareFormat";
import "./ComparisonTable.css";

/**
 * Car photo (from the company's own website, or RideHarbor's own).
 * Falls back to a car icon when there's no photo or it fails to load
 * (some sites block images shown on other websites).
 */
function CarThumb({ src, alt }) {
    const [failed, setFailed] = useState(false);
    if (!src || failed) {
        return (
            <span className="compare-thumb compare-thumb--empty" aria-hidden="true">
                <FaCarSide />
            </span>
        );
    }
    return <img className="compare-thumb" src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />;
}

function CarCell({ src, label, to }) {
    return (
        <div className="compare-car">
            <CarThumb key={src} src={src} alt={label} />
            {to ? (
                <Link to={to} className="compare-car__link">
                    {label}
                </Link>
            ) : (
                <span>{label}</span>
            )}
        </div>
    );
}

function ContactButtons({ company }) {
    if (!company.phone && !company.whatsapp) {
        return company.website ? (
            <a className="compare-contact" href={company.website} target="_blank" rel="noopener noreferrer">
                Website
            </a>
        ) : (
            <span className="compare-muted">—</span>
        );
    }
    return (
        <div className="compare-contact-group">
            {company.phone && (
                <a className="compare-contact" href={telHref(company.phone)}>
                    Call
                </a>
            )}
            {company.whatsapp && (
                <a
                    className="compare-contact compare-contact--whatsapp"
                    href={whatsappHref(company.whatsapp)}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    WhatsApp
                </a>
            )}
        </div>
    );
}

function Rating({ company }) {
    if (company.rating === null || company.rating === undefined) return <span className="compare-muted">—</span>;
    return (
        <span className="compare-rating" title={`${company.rating} out of 5 on Google`}>
            <span className="compare-rating__star" aria-hidden="true">★</span>
            {company.rating.toFixed(1)}
            {company.ratingCount ? <span className="compare-muted"> ({company.ratingCount})</span> : null}
        </span>
    );
}

function CompanyCell({ company }) {
    return (
        <div className="compare-company">
            <span className="compare-company__name">{company.name}</span>
            <span className="compare-company__area">{company.area}</span>
        </div>
    );
}

function carLabel(row) {
    const name = row.carNameRaw || [row.make, row.model, row.variant].filter(Boolean).join(" ");
    // Many sites already write the year in the name ("Honda Civic 2022").
    return row.year && !name.includes(String(row.year)) ? `${name} (${row.year})` : name;
}

function PriceCell({ row }) {
    const rate = rateTypeLabel(row.rateType);
    return (
        <div className="compare-price">
            <span className="compare-price__value">
                {formatPkr(row.pricePerDay)}
                <span className="compare-price__unit">/day</span>
            </span>
            <span className="compare-price__meta">
                {row.isBestPrice && <span className="compare-badge compare-badge--best">Best price</span>}
                {rate && <span className="compare-badge">{rate}</span>}
            </span>
        </div>
    );
}

function SourceLink({ url }) {
    let host = url;
    try {
        host = new URL(url).hostname.replace(/^www\./, "");
    } catch {
        // keep the raw url
    }
    return (
        <a className="compare-source" href={url} target="_blank" rel="noopener noreferrer" title={url}>
            {host} ↗
        </a>
    );
}

/**
 * ComparisonTable
 * -----------------
 * One table for everything (all PKR): RideHarbor's own car(s) pinned on
 * top, competitor rows (as listed on their websites), then
 * companies that don't publish prices (Call / WhatsApp). On small
 * screens the same rows render as cards.
 */
export default function ComparisonTable({ rideHarborRows, rideHarborSummary, rows, contactOnly, location = null }) {
    const navigate = useNavigate();

    // The whole row / card opens the listing's detail page, except when
    // the click was on one of its own links or buttons (Call, source…).
    function openListing(e, row) {
        if (e.target.closest("a, button")) return;
        navigate(detailHref(row.id, location));
    }

    return (
        <>
            {/* Desktop table */}
            <div className="compare-table-wrap">
                <table className="compare-table">
                    <thead>
                        <tr>
                            <th>Company</th>
                            <th>Distance</th>
                            <th>Car</th>
                            <th>Price / day</th>
                            <th>With driver?</th>
                            <th>Rating</th>
                            <th>Source</th>
                            <th>Updated</th>
                            <th>Contact</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rideHarborSummary && (
                            <tr className="compare-table__row--rideharbor">
                                <td><CompanyCell company={{ name: "RideHarbor", area: "Our own fleet" }} /></td>
                                <td><span className="compare-muted">—</span></td>
                                <td><CarCell src={rideHarborSummary.image} label={`${rideHarborSummary.count} cars`} /></td>
                                <td>
                                    <span className="compare-price__value">
                                        from {formatPkr(rideHarborSummary.minPrice)}
                                        <span className="compare-price__unit">/day</span>
                                    </span>
                                    
                                </td>
                                <td><span className="compare-muted">—</span></td>
                                <td><span className="compare-muted">—</span></td>
                                <td><Link className="compare-source" to="/available-cars">Our fleet</Link></td>
                                <td>Live</td>
                                <td><Link className="compare-contact" to="/available-cars">Browse</Link></td>
                            </tr>
                        )}

                        {rideHarborRows.map((car) => (
                            <tr key={`rh-${car.id}`} className="compare-table__row--rideharbor">
                                <td><CompanyCell company={{ name: "RideHarbor", area: "Our own fleet" }} /></td>
                                <td><span className="compare-muted">—</span></td>
                                <td><CarCell src={car.image} label={car.name} /></td>
                                <td>
                                    <span className="compare-price__value">
                                        {formatPkr(car.pricePerDay)}
                                        <span className="compare-price__unit">/day</span>
                                    </span>
                                    
                                </td>
                                <td><span className="compare-muted">—</span></td>
                                <td><span className="compare-muted">—</span></td>
                                <td><Link className="compare-source" to={car.url}>View car</Link></td>
                                <td>Live</td>
                                <td><Link className="compare-contact" to={car.url}>Book</Link></td>
                            </tr>
                        ))}

                        {rows.map((row) => (
                            <tr
                                key={row.id}
                                className={`compare-table__row--clickable ${row.isBestPrice ? "compare-table__row--best" : ""}`}
                                onClick={(e) => openListing(e, row)}
                            >
                                <td><CompanyCell company={row.company} /></td>
                                <td>{formatDistance(row.company.distanceKm)}</td>
                                <td><CarCell src={row.imageUrl} label={carLabel(row)} to={detailHref(row.id, location)} /></td>
                                <td><PriceCell row={row} /></td>
                                <td>{driverLabel(row.withDriver)}</td>
                                <td><Rating company={row.company} /></td>
                                <td><SourceLink url={row.sourceUrl} /></td>
                                <td title={fullDate(row.extractedAt)}>{timeAgo(row.extractedAt)}</td>
                                <td><ContactButtons company={row.company} /></td>
                            </tr>
                        ))}

                        {contactOnly.map((company) => (
                            <tr key={`contact-${company.id}`} className="compare-table__row--contact">
                                <td><CompanyCell company={company} /></td>
                                <td>{formatDistance(company.distanceKm)}</td>
                                <td><span className="compare-muted">—</span></td>
                                <td><span className="compare-not-listed">Price not listed online</span></td>
                                <td><span className="compare-muted">—</span></td>
                                <td><Rating company={company} /></td>
                                <td>
                                    {company.website ? <SourceLink url={company.website} /> : <span className="compare-muted">No website</span>}
                                </td>
                                <td><span className="compare-muted">—</span></td>
                                <td><ContactButtons company={company} /></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Mobile cards */}
            <div className="compare-cards">
                {rideHarborSummary && (
                    <article className="compare-card compare-card--rideharbor">
                        <div className="compare-card__top">
                            <CompanyCell company={{ name: "RideHarbor", area: "Our own fleet" }} />
                            <span className="compare-price__value">
                                from {formatPkr(rideHarborSummary.minPrice)}<span className="compare-price__unit">/day</span>
                                
                            </span>
                        </div>
                        <div className="compare-card__car"><CarCell src={rideHarborSummary.image} label={`${rideHarborSummary.count} cars in our fleet`} /></div>
                        <div className="compare-card__actions">
                            <Link className="compare-contact" to="/available-cars">Browse</Link>
                        </div>
                    </article>
                )}

                {rideHarborRows.map((car) => (
                    <article key={`rh-card-${car.id}`} className="compare-card compare-card--rideharbor">
                        <div className="compare-card__top">
                            <CompanyCell company={{ name: "RideHarbor", area: "Our own fleet" }} />
                            <span className="compare-price__value">
                                {formatPkr(car.pricePerDay)}<span className="compare-price__unit">/day</span>
                                
                            </span>
                        </div>
                        <div className="compare-card__car"><CarCell src={car.image} label={car.name} /></div>
                        <div className="compare-card__actions">
                            <Link className="compare-contact" to={car.url}>Book</Link>
                        </div>
                    </article>
                ))}

                {rows.map((row) => (
                    <article
                        key={`card-${row.id}`}
                        className={`compare-card compare-card--clickable ${row.isBestPrice ? "compare-card--best" : ""}`}
                        onClick={(e) => openListing(e, row)}
                    >
                        <div className="compare-card__top">
                            <CompanyCell company={row.company} />
                            <PriceCell row={row} />
                        </div>
                        <div className="compare-card__car"><CarCell src={row.imageUrl} label={carLabel(row)} to={detailHref(row.id, location)} /></div>
                        <dl className="compare-card__facts">
                            <div><dt>Distance</dt><dd>{formatDistance(row.company.distanceKm)}</dd></div>
                            <div><dt>Driver</dt><dd>{driverLabel(row.withDriver)}</dd></div>
                            <div><dt>Rating</dt><dd><Rating company={row.company} /></dd></div>
                            <div><dt>Updated</dt><dd title={fullDate(row.extractedAt)}>{timeAgo(row.extractedAt)}</dd></div>
                        </dl>
                        <div className="compare-card__actions">
                            <SourceLink url={row.sourceUrl} />
                            <ContactButtons company={row.company} />
                        </div>
                    </article>
                ))}

                {contactOnly.map((company) => (
                    <article key={`contact-card-${company.id}`} className="compare-card compare-card--contact">
                        <div className="compare-card__top">
                            <CompanyCell company={company} />
                            <span className="compare-not-listed">Price not listed online</span>
                        </div>
                        <dl className="compare-card__facts">
                            <div><dt>Distance</dt><dd>{formatDistance(company.distanceKm)}</dd></div>
                            <div><dt>Rating</dt><dd><Rating company={company} /></dd></div>
                        </dl>
                        <div className="compare-card__actions">
                            <ContactButtons company={company} />
                        </div>
                    </article>
                ))}
            </div>
        </>
    );
}

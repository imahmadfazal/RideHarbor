import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { FaCarSide } from "react-icons/fa";
import api from "../../utils/api";
import {
    COMPARE_CATEGORIES,
    formatPkr,
    formatDistance,
    driverLabel,
    rateTypeLabel,
    telHref,
    whatsappHref,
    detailHref,
} from "./compareFormat";
import "./AiAdvisor.css";

const PURPOSES = [
    { id: "city", label: "City travel" },
    { id: "airport", label: "Airport" },
    { id: "outstation", label: "Out of city" },
    { id: "northern", label: "Murree / Northern areas" },
    { id: "wedding", label: "Wedding / event" },
    { id: "business", label: "Business" },
];

const DRIVER_OPTIONS = [
    { id: "any", label: "No preference" },
    { id: "with", label: "With driver" },
    { id: "self", label: "Self-drive" },
];

const EMPTY_FORM = { purpose: "", passengers: "", budget: "", driver: "any", category: "any", model: "", notes: "" };

function Photo({ src, alt, className }) {
    const [failed, setFailed] = useState(false);
    if (!src || failed) {
        return (
            <span className={`${className} ai-advisor__photo--empty`} aria-hidden="true">
                <FaCarSide />
            </span>
        );
    }
    return <img className={className} src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />;
}

function Facts({ listing }) {
    const rate = rateTypeLabel(listing.rateType);
    return (
        <div className="ai-advisor__facts">
            <span>{driverLabel(listing.withDriver)}</span>
            {listing.passengers && <span>Up to {listing.passengers} passengers</span>}
            {rate && <span>{rate} rate</span>}
            <span>{listing.company.distanceKm !== null ? `${formatDistance(listing.company.distanceKm)} away` : listing.company.area}</span>
            {listing.company.rating ? <span>★ {listing.company.rating.toFixed(1)}</span> : null}
        </div>
    );
}

function carName(listing) {
    const name = listing.carNameRaw || listing.model;
    return listing.make && !name.toLowerCase().includes(listing.make.toLowerCase()) ? `${listing.make} ${name}` : name;
}

/**
 * AiAdvisor
 * -----------
 * "Which car is best for me, and why?" The visitor describes the trip;
 * the backend scores every saved listing with clear rules, then the AI
 * picks the best one (+2 alternatives) from that shortlist and explains
 * why. If the AI is unavailable the rule-based pick is shown, labelled.
 */
export default function AiAdvisor({ location }) {
    const [isOpen, setIsOpen] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState("");
    const [result, setResult] = useState(null);
    const resultRef = useRef(null);

    const update = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

    async function handleSubmit(e) {
        e.preventDefault();
        setIsLoading(true);
        setError("");
        try {
            const { data } = await api.post("/compare/recommend", {
                ...form,
                passengers: form.passengers || null,
                budget: form.budget || null,
                ...(location ? { lat: location.lat, lng: location.lng } : {}),
            });
            setResult(data);
            requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
        } catch (err) {
            setError(err.response?.data?.message || "We couldn't get a recommendation right now. Please try again.");
        } finally {
            setIsLoading(false);
        }
    }

    function handleReset() {
        setForm(EMPTY_FORM);
        setResult(null);
        setError("");
    }

    const top = result?.topPick;

    return (
        <section className="ai-advisor" aria-labelledby="ai-advisor-title">
            <div className="ai-advisor__header">
                <div>
                    <span className="ai-advisor__eyebrow">✨ AI Advisor</span>
                    <h2 id="ai-advisor-title" className="ai-advisor__title">Not sure which car to pick?</h2>
                    <p className="ai-advisor__intro">
                        Tell us about your trip. We&rsquo;ll check every listing and recommend the best one for you, and explain why.
                    </p>
                </div>
                {!isOpen && (
                    <button type="button" className="ai-advisor__open" onClick={() => setIsOpen(true)}>
                        Get a recommendation
                    </button>
                )}
            </div>

            {isOpen && (
                <form className="ai-advisor__form" onSubmit={handleSubmit}>
                    <fieldset className="ai-advisor__field ai-advisor__field--wide">
                        <legend>What is the trip for?</legend>
                        <div className="ai-advisor__chips">
                            {PURPOSES.map((p) => (
                                <button
                                    key={p.id}
                                    type="button"
                                    className={`ai-advisor__chip ${form.purpose === p.id ? "ai-advisor__chip--active" : ""}`}
                                    aria-pressed={form.purpose === p.id}
                                    onClick={() => setForm((prev) => ({ ...prev, purpose: prev.purpose === p.id ? "" : p.id }))}
                                >
                                    {p.label}
                                </button>
                            ))}
                        </div>
                    </fieldset>

                    <label className="ai-advisor__field">
                        <span>Passengers</span>
                        <input type="number" min="1" max="30" placeholder="e.g. 4" value={form.passengers} onChange={update("passengers")} />
                    </label>

                    <label className="ai-advisor__field">
                        <span>Budget per day (PKR)</span>
                        <input type="number" min="1000" max="500000" step="500" placeholder="e.g. 10000" value={form.budget} onChange={update("budget")} />
                    </label>

                    <fieldset className="ai-advisor__field">
                        <legend>Driver</legend>
                        <div className="ai-advisor__segmented">
                            {DRIVER_OPTIONS.map((d) => (
                                <button
                                    key={d.id}
                                    type="button"
                                    className={form.driver === d.id ? "ai-advisor__segment--active" : ""}
                                    aria-pressed={form.driver === d.id}
                                    onClick={() => setForm((prev) => ({ ...prev, driver: d.id }))}
                                >
                                    {d.label}
                                </button>
                            ))}
                        </div>
                    </fieldset>

                    <label className="ai-advisor__field">
                        <span>Car type</span>
                        <select value={form.category} onChange={update("category")}>
                            <option value="any">Any</option>
                            {COMPARE_CATEGORIES.filter((c) => c.id !== "all").map((c) => (
                                <option key={c.id} value={c.id}>{c.label}</option>
                            ))}
                            <option value="hatchback">Hatchback</option>
                        </select>
                    </label>

                    <label className="ai-advisor__field">
                        <span>Preferred model (optional)</span>
                        <input type="text" maxLength={40} placeholder="e.g. Civic" value={form.model} onChange={update("model")} />
                    </label>

                    <label className="ai-advisor__field ai-advisor__field--wide">
                        <span>Anything else? (optional)</span>
                        <textarea
                            rows={2}
                            maxLength={200}
                            placeholder="e.g. Family trip with luggage, leaving early morning"
                            value={form.notes}
                            onChange={update("notes")}
                        />
                        <small>Please don&rsquo;t include personal details like your name or phone number.</small>
                    </label>

                    <div className="ai-advisor__form-actions">
                        <button type="submit" className="ai-advisor__submit" disabled={isLoading}>
                            {isLoading ? "Finding your best car…" : "Recommend a car"}
                        </button>
                        <button type="button" className="ai-advisor__reset" onClick={handleReset} disabled={isLoading}>
                            Reset
                        </button>
                    </div>
                </form>
            )}

            {error && <p className="ai-advisor__error" role="alert">{error}</p>}

            {result && (
                <div className="ai-advisor__result" ref={resultRef} aria-live="polite">
                    {!top ? (
                        <p className="ai-advisor__empty">{result.message}</p>
                    ) : (
                        <>
                            <div className="ai-advisor__source">
                                <span className={`ai-advisor__source-badge ${result.source === "ai" ? "ai-advisor__source-badge--ai" : ""}`}>
                                    {result.source === "ai" ? "✨ AI recommendation" : "Smart match"}
                                </span>
                                <span className="ai-advisor__source-text">
                                    Checked {result.totalListings} listings · {result.matched} fit your needs
                                    {result.aiNote && ` · ${result.aiNote}`}
                                </span>
                            </div>

                            <article className="ai-advisor__top">
                                <Photo src={top.listing.imageUrl} alt={carName(top.listing)} className="ai-advisor__top-photo" />
                                <div className="ai-advisor__top-body">
                                    <span className="ai-advisor__label ai-advisor__label--best">Best for you</span>
                                    <h3 className="ai-advisor__car">{carName(top.listing)}</h3>
                                    <p className="ai-advisor__company">{top.listing.company.name}</p>
                                    <p className="ai-advisor__price">
                                        {formatPkr(top.listing.pricePerDay)} <small>/ day</small>
                                    </p>
                                    <Facts listing={top.listing} />
                                    <div className="ai-advisor__why">
                                        <strong>Why this is best for you</strong>
                                        <p>{top.reason}</p>
                                    </div>
                                    <div className="ai-advisor__actions">
                                        <Link to={detailHref(top.listing.id, location)} className="ai-advisor__btn ai-advisor__btn--primary">
                                            View full details
                                        </Link>
                                        {top.listing.company.phone && (
                                            <a href={telHref(top.listing.company.phone)} className="ai-advisor__btn">Call</a>
                                        )}
                                        {top.listing.company.whatsapp && (
                                            <a href={whatsappHref(top.listing.company.whatsapp)} target="_blank" rel="noopener noreferrer" className="ai-advisor__btn ai-advisor__btn--whatsapp">
                                                WhatsApp
                                            </a>
                                        )}
                                    </div>
                                </div>
                            </article>

                            {result.alternatives.length > 0 && (
                                <div className="ai-advisor__alts">
                                    {result.alternatives.map((alt) => (
                                        <article key={alt.listing.id} className="ai-advisor__alt">
                                            <Photo src={alt.listing.imageUrl} alt={carName(alt.listing)} className="ai-advisor__alt-photo" />
                                            <span className="ai-advisor__label">{alt.label}</span>
                                            <h4 className="ai-advisor__car ai-advisor__car--small">{carName(alt.listing)}</h4>
                                            <p className="ai-advisor__company">
                                                {alt.listing.company.name} · <strong>{formatPkr(alt.listing.pricePerDay)}</strong> / day
                                            </p>
                                            <p className="ai-advisor__alt-reason">{alt.reason}</p>
                                            <Link to={detailHref(alt.listing.id, location)} className="ai-advisor__link">
                                                View details &rarr;
                                            </Link>
                                        </article>
                                    ))}
                                </div>
                            )}

                            {result.advice && (
                                <p className="ai-advisor__advice">
                                    <strong>Tip:</strong> {result.advice}
                                </p>
                            )}

                            {result.rideHarbor.length > 0 && (
                                <div className="ai-advisor__rh">
                                    <strong>Or rent from RideHarbor:</strong>
                                    {result.rideHarbor.map((car) => (
                                        <Link key={car.id} to={car.url} className="ai-advisor__rh-car">
                                            {car.name} · {formatPkr(car.pricePerDay)}/day
                                        </Link>
                                    ))}
                                </div>
                            )}

                            <p className="ai-advisor__how">
                                How this works: every saved listing is scored on how well it fits your trip (passengers, budget,
                                driver, trip type, distance, rating). {result.source === "ai"
                                    ? "The AI then chose the best match from that shortlist and explained why. It can only pick real listings, and any price it mentions is checked."
                                    : "The highest-scoring listing is shown with the reasons it scored well."}
                            </p>
                        </>
                    )}
                </div>
            )}
        </section>
    );
}

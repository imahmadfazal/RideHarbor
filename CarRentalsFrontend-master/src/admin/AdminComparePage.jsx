import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../utils/api";
import "./AdminComparePage.css";

const STATUS_LABELS = {
    never: "Not checked",
    ok: "OK",
    no_website: "No website",
    no_prices: "No prices",
    blocked_by_robots: "Blocked",
    error: "Error",
};

const POLL_MS = 4000;

function when(date) {
    return date ? new Date(date).toLocaleString() : "Never";
}

/**
 * AdminComparePage  (/admin/compare)
 * -----------------------------------
 * Status of the nearby-price comparison: which AI provider is set up,
 * when prices were last collected, each company's scrape result, a
 * "Refresh prices now" button, and a toggle to hide a company from the
 * public comparison. While a refresh runs it polls /status for progress.
 */
export default function AdminComparePage() {
    const [status, setStatus] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [actionError, setActionError] = useState("");
    const [actionMessage, setActionMessage] = useState("");
    const [isStarting, setIsStarting] = useState(false);
    const [togglingId, setTogglingId] = useState(null);

    const loadStatus = useCallback(() => {
        return api
            .get("/compare/status")
            .then(({ data }) => {
                setStatus(data);
                setLoadError("");
            })
            .catch(() => setLoadError("Couldn't load the comparison status."))
            .finally(() => setIsLoading(false));
    }, []);

    useEffect(() => {
        loadStatus();
    }, [loadStatus]);

    const isRunning = Boolean(status?.refresh?.running);

    // Poll while a refresh is running.
    useEffect(() => {
        if (!isRunning) return;
        const timer = setInterval(loadStatus, POLL_MS);
        return () => clearInterval(timer);
    }, [isRunning, loadStatus]);

    async function handleRefresh(force) {
        setIsStarting(true);
        setActionError("");
        setActionMessage("");
        try {
            await api.post("/compare/refresh", null, { params: force ? { force: true } : {} });
            setActionMessage(force ? "Refreshing every company…" : "Refreshing companies with old prices…");
            await loadStatus();
        } catch (err) {
            setActionError(err.response?.data?.message || "Couldn't start the refresh.");
        } finally {
            setIsStarting(false);
        }
    }

    async function handleToggle(company) {
        setTogglingId(company.id);
        setActionError("");
        try {
            await api.patch(`/compare/companies/${company.id}`, { isActive: !company.isActive });
            await loadStatus();
        } catch (err) {
            setActionError(err.response?.data?.message || "Couldn't update that company.");
        } finally {
            setTogglingId(null);
        }
    }

    const refresh = status?.refresh;
    const lastRun = refresh?.finishedAt && !refresh.running ? refresh : null;

    return (
        <div className="admin-compare">
            <div className="admin-page__header-row">
                <div>
                    <span className="admin-page__eyebrow">AI Feature</span>
                    <h1 className="admin-page__heading">Competitor Prices</h1>
                </div>
                <Link to="/compare" className="admin-btn">
                    View public page &rarr;
                </Link>
            </div>

            {isLoading && <p className="admin-page__status">Loading&hellip;</p>}
            {!isLoading && loadError && <p className="admin-page__status admin-page__status--error">{loadError}</p>}

            {status && (
                <>
                    <div className="admin-compare__cards">
                        <div className="admin-compare__card">
                            <span className="admin-compare__card-label">AI provider</span>
                            <span className="admin-compare__card-value">
                                {status.ai.provider} <small>{status.ai.model}</small>
                            </span>
                            <span className={`admin-status-pill admin-status-pill--${status.ai.configured ? "active" : "cancelled"}`}>
                                {status.ai.configured ? "Key configured" : "AI key not configured"}
                            </span>
                        </div>
                        <div className="admin-compare__card">
                            <span className="admin-compare__card-label">Last refresh</span>
                            <span className="admin-compare__card-value">{when(status.lastRefresh)}</span>
                            <span className="admin-compare__card-hint">Prices are cached for {status.cacheHours} h</span>
                        </div>
                        <div className="admin-compare__card">
                            <span className="admin-compare__card-label">Companies / prices</span>
                            <span className="admin-compare__card-value">
                                {status.totals.active} active · {status.totals.prices} prices
                            </span>
                            <span className="admin-compare__card-hint">
                                Source: {status.companySource === "places" ? "Google Places" : "Static list"}
                            </span>
                        </div>
                    </div>

                    <div className="admin-compare__actions">
                        <button
                            type="button"
                            className="admin-btn admin-btn--primary"
                            disabled={isRunning || isStarting || !status.ai.configured}
                            onClick={() => handleRefresh(false)}
                        >
                            {isRunning ? "Refreshing…" : "Refresh prices now"}
                        </button>
                        <button
                            type="button"
                            className="admin-btn"
                            disabled={isRunning || isStarting || !status.ai.configured}
                            onClick={() => handleRefresh(true)}
                            title="Re-check every company, even ones refreshed recently"
                        >
                            Force refresh all
                        </button>
                        {isRunning && <span className="admin-compare__progress">{refresh.progress}</span>}
                    </div>

                    {!status.ai.configured && (
                        <p className="admin-compare__notice">
                            Add a free <strong>GEMINI_API_KEY</strong> (or set AI_PROVIDER=groq with a GROQ_API_KEY) to the
                            backend <code>.env</code> file and restart the backend to enable refreshing.
                        </p>
                    )}
                    {actionMessage && !actionError && <p className="admin-compare__notice">{actionMessage}</p>}
                    {actionError && <p className="admin-page__status admin-page__status--error">{actionError}</p>}
                    {lastRun?.error && (
                        <p className="admin-page__status admin-page__status--error">Last refresh failed: {lastRun.error}</p>
                    )}
                    {lastRun && !lastRun.error && lastRun.results.length > 0 && (
                        <p className="admin-compare__notice">
                            Last refresh finished {when(lastRun.finishedAt)}: {lastRun.results.filter((r) => r.status === "ok").length} of{" "}
                            {lastRun.results.length} companies returned prices.
                        </p>
                    )}

                    <div className="admin-table-wrap">
                        <table className="admin-table">
                            <thead>
                                <tr>
                                    <th>Company</th>
                                    <th>Website</th>
                                    <th>Status</th>
                                    <th>Prices</th>
                                    <th>Last checked</th>
                                    <th>Shown publicly</th>
                                </tr>
                            </thead>
                            <tbody>
                                {status.companies.map((company) => (
                                    <tr key={company.id} className={company.isActive ? "" : "admin-compare__row--hidden"}>
                                        <td>
                                            <div className="admin-compare__company">
                                                <span>{company.name}</span>
                                                <small>{company.area}</small>
                                            </div>
                                        </td>
                                        <td>
                                            {company.website ? (
                                                <a href={company.website} target="_blank" rel="noopener noreferrer" className="admin-compare__link">
                                                    {new URL(company.website).hostname.replace(/^www\./, "")}
                                                </a>
                                            ) : (
                                                "—"
                                            )}
                                        </td>
                                        <td>
                                            <span
                                                className={`admin-compare__status admin-compare__status--${company.scrapeStatus}`}
                                                title={company.scrapeError || undefined}
                                            >
                                                {STATUS_LABELS[company.scrapeStatus] || company.scrapeStatus}
                                            </span>
                                            {company.scrapeError && (
                                                <small className="admin-compare__error">{company.scrapeError}</small>
                                            )}
                                        </td>
                                        <td>{company.priceCount}</td>
                                        <td>{when(company.lastScrapedAt)}</td>
                                        <td>
                                            <button
                                                type="button"
                                                className={`admin-btn admin-btn--small ${company.isActive ? "" : "admin-btn--success"}`}
                                                disabled={togglingId === company.id}
                                                onClick={() => handleToggle(company)}
                                            >
                                                {company.isActive ? "Hide" : "Show"}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </div>
    );
}

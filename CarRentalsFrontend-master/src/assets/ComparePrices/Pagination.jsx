import "./Pagination.css";

/** Page numbers to show: always first, last and the 2 around current, with "…" gaps. */
function pageList(current, total) {
    const pages = new Set([1, total, current - 1, current, current + 1]);
    const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
    const out = [];
    for (const [i, page] of sorted.entries()) {
        if (i > 0 && page - sorted[i - 1] > 1) out.push(`gap-${page}`);
        out.push(page);
    }
    return out;
}

/**
 * Pagination
 * ------------
 * "Showing 11–16 of 16 prices" + Prev / page numbers / Next.
 * `pagination` is the backend's { page, limit, totalItems, totalPages }.
 */
export default function Pagination({ pagination, onChange, label = "prices" }) {
    if (!pagination || pagination.totalItems === 0) return null;
    const { page, limit, totalItems, totalPages } = pagination;
    const from = (page - 1) * limit + 1;
    const to = Math.min(page * limit, totalItems);

    return (
        <nav className="compare-pagination" aria-label="Pages">
            <span className="compare-pagination__summary">
                Showing {from}–{to} of {totalItems} {label}
            </span>

            {totalPages > 1 && (
                <div className="compare-pagination__controls">
                    <button
                        type="button"
                        className="compare-pagination__btn"
                        disabled={page <= 1}
                        onClick={() => onChange(page - 1)}
                    >
                        &larr; Prev
                    </button>

                    {pageList(page, totalPages).map((item) =>
                        typeof item === "string" ? (
                            <span key={item} className="compare-pagination__gap">
                                &hellip;
                            </span>
                        ) : (
                            <button
                                key={item}
                                type="button"
                                className={`compare-pagination__btn ${item === page ? "compare-pagination__btn--active" : ""}`}
                                aria-current={item === page ? "page" : undefined}
                                onClick={() => onChange(item)}
                            >
                                {item}
                            </button>
                        )
                    )}

                    <button
                        type="button"
                        className="compare-pagination__btn"
                        disabled={page >= totalPages}
                        onClick={() => onChange(page + 1)}
                    >
                        Next &rarr;
                    </button>
                </div>
            )}
        </nav>
    );
}

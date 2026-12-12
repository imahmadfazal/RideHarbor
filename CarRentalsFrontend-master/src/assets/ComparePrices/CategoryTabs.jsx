import { COMPARE_CATEGORIES } from "./compareFormat";
import "./CategoryTabs.css";

/** All / Sedan / SUV / Luxury / Van / 7-Seater / Sports filter pills. */
export default function CategoryTabs({ active, onChange }) {
    return (
        <div className="compare-tabs" role="tablist" aria-label="Car category">
            {COMPARE_CATEGORIES.map((category) => (
                <button
                    key={category.id}
                    type="button"
                    role="tab"
                    aria-selected={active === category.id}
                    className={`compare-tabs__tab ${active === category.id ? "compare-tabs__tab--active" : ""}`}
                    onClick={() => onChange(category.id)}
                >
                    {category.label}
                </button>
            ))}
        </div>
    );
}

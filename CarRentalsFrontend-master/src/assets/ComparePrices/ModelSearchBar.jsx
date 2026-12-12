import { useState } from "react";
import { MODEL_SUGGESTIONS } from "./compareFormat";
import "./ModelSearchBar.css";

/**
 * ModelSearchBar
 * ----------------
 * Type a model ("civic", "prado", "corolla") to see every nearby
 * company that offers it. Quick-pick chips for the common local models.
 * `initialValue` only seeds the input; the parent re-mounts this
 * component (via key) when the searched model changes from outside.
 */
export default function ModelSearchBar({ initialValue = "", onSearch, onClear }) {
    const [value, setValue] = useState(initialValue);

    function handleSubmit(e) {
        e.preventDefault();
        const query = value.trim();
        if (query.length >= 2) onSearch(query);
    }

    function handleClear() {
        setValue("");
        onClear();
    }

    return (
        <div className="model-search">
            <form className="model-search__form" onSubmit={handleSubmit} role="search">
                <label htmlFor="model-search-input" className="model-search__label">
                    Search a car model
                </label>
                <input
                    id="model-search-input"
                    type="search"
                    className="model-search__input"
                    placeholder='e.g. "Civic", "Prado", "Corolla"'
                    value={value}
                    maxLength={50}
                    list="model-search-suggestions"
                    onChange={(e) => setValue(e.target.value)}
                />
                <datalist id="model-search-suggestions">
                    {MODEL_SUGGESTIONS.map((model) => (
                        <option key={model} value={model} />
                    ))}
                </datalist>
                <button type="submit" className="model-search__submit" disabled={value.trim().length < 2}>
                    Compare
                </button>
                {initialValue && (
                    <button type="button" className="model-search__clear" onClick={handleClear}>
                        Clear
                    </button>
                )}
            </form>

            <div className="model-search__chips" aria-label="Popular models">
                {MODEL_SUGGESTIONS.map((model) => (
                    <button
                        key={model}
                        type="button"
                        className={`model-search__chip ${initialValue.toLowerCase() === model.toLowerCase() ? "model-search__chip--active" : ""}`}
                        onClick={() => {
                            setValue(model);
                            onSearch(model);
                        }}
                    >
                        {model}
                    </button>
                ))}
            </div>
        </div>
    );
}

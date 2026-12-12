import { useState } from "react";
import "./LocationButton.css";

const ERROR_MESSAGES = {
    1: "Location permission was denied.",
    2: "Your location isn't available right now.",
    3: "Finding your location took too long.",
};

/**
 * LocationButton
 * ----------------
 * "Use my location" → asks the browser for the visitor's position.
 * On any failure (denied / unavailable / timeout / unsupported) it
 * falls back to Air University E-9 and says so in a small notice.
 * Note: browsers only allow geolocation on HTTPS or localhost.
 */
export default function LocationButton({ isUsingDevice, onLocate, onFallback }) {
    const [isLocating, setIsLocating] = useState(false);

    function handleClick() {
        if (!("geolocation" in navigator)) {
            onFallback("Your browser doesn't support location.");
            return;
        }

        setIsLocating(true);
        navigator.geolocation.getCurrentPosition(
            (position) => {
                setIsLocating(false);
                onLocate({ lat: position.coords.latitude, lng: position.coords.longitude });
            },
            (error) => {
                setIsLocating(false);
                onFallback(ERROR_MESSAGES[error.code] || "We couldn't get your location.");
            },
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 }
        );
    }

    return (
        <button
            type="button"
            className={`location-button ${isUsingDevice ? "location-button--active" : ""}`}
            onClick={handleClick}
            disabled={isLocating}
        >
            <span aria-hidden="true">📍</span>
            {isLocating ? "Locating…" : isUsingDevice ? "Update my location" : "Use my location"}
        </button>
    );
}

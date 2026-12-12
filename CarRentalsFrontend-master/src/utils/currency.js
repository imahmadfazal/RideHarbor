// All RideHarbor prices are in Pakistani rupees (PKR). One formatter
// for the whole site so every price looks the same: "PKR 18,000".

export function formatPKR(amount) {
    return `PKR ${Math.round(Number(amount) || 0).toLocaleString("en-US")}`;
}

/**
 * Formats a stored amount in its own currency. Bookings made before
 * the switch to rupees are marked "USD" and keep their dollar amount.
 */
export function formatMoney(amount, currency = "PKR") {
    if (currency === "USD") return `$${Number(amount || 0).toLocaleString("en-US")}`;
    return formatPKR(amount);
}

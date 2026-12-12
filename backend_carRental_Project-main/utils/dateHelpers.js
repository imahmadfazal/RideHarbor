/**
 * Today's date as "YYYY-MM-DD" (server time zone), comparable with stored booking dates.
 * @returns {string}
 */
export function todayDateString() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

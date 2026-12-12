// pickupDate/returnDate are stored as "YYYY-MM-DD" strings (that's what
// the frontend's date inputs produce), so this format lets us compare
// against them lexicographically without parsing.
export function todayDateString() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

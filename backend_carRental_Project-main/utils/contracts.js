/**
 * Design-by-contract helpers.
 *
 * Critical functions state their assumptions as executable checks:
 *  - {@link requires}  — precondition, checked on entry (caller's responsibility)
 *  - {@link ensures}   — postcondition, checked before returning (function's promise)
 *  - {@link invariant} — a property that must always hold for the data involved
 *
 * A failed check throws {@link ContractViolationError}. In correct code these checks
 * never fail; if one does, it reveals a programming error immediately instead of
 * letting wrong data spread.
 * @module utils/contracts
 */

/** Thrown when a precondition, postcondition or invariant does not hold. */
export class ContractViolationError extends Error {
    /**
     * @param {"precondition"|"postcondition"|"invariant"} kind which kind of contract failed
     * @param {string} description the condition that should have been true
     */
    constructor(kind, description) {
        const label = kind.charAt(0).toUpperCase() + kind.slice(1);
        super(`${label} failed: ${description}`);
        this.name = "ContractViolationError";
        this.kind = kind;
    }
}

/**
 * Precondition check.
 * @param {boolean} condition must be true when the function is called
 * @param {string} description what the condition means, e.g. "page must be ≥ 1"
 * @throws {ContractViolationError} when condition is false
 */
export function requires(condition, description) {
    if (!condition) throw new ContractViolationError("precondition", description);
}

/**
 * Postcondition check.
 * @param {boolean} condition must be true when the function returns
 * @param {string} description what the function promises
 * @throws {ContractViolationError} when condition is false
 */
export function ensures(condition, description) {
    if (!condition) throw new ContractViolationError("postcondition", description);
}

/**
 * Invariant check.
 * @param {boolean} condition must always hold
 * @param {string} description the invariant
 * @throws {ContractViolationError} when condition is false
 */
export function invariant(condition, description) {
    if (!condition) throw new ContractViolationError("invariant", description);
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { requires, ensures, invariant, ContractViolationError } from "../utils/contracts.js";

test("requires_conditionTrue_doesNotThrow", () => {
    assert.doesNotThrow(() => requires(true, "page must be ≥ 1"));
});

test("requires_conditionFalse_throwsPreconditionError", () => {
    assert.throws(() => requires(false, "page must be ≥ 1"), (err) => {
        assert.ok(err instanceof ContractViolationError);
        assert.equal(err.kind, "precondition");
        assert.equal(err.message, "Precondition failed: page must be ≥ 1");
        return true;
    });
});

test("ensures_conditionFalse_throwsPostconditionError", () => {
    assert.throws(() => ensures(false, "result has at most limit items"), {
        name: "ContractViolationError",
        message: "Postcondition failed: result has at most limit items",
    });
});

test("invariant_conditionFalse_throwsInvariantError", () => {
    assert.throws(() => invariant(false, "totalPages ≥ 1"), (err) => err.kind === "invariant");
});

test("ensures_conditionTrue_doesNotThrow", () => {
    assert.doesNotThrow(() => ensures(1 + 1 === 2, "math works"));
    assert.doesNotThrow(() => invariant(true, "always"));
});

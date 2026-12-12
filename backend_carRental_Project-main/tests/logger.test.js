import { test } from "node:test";
import assert from "node:assert/strict";
import { createLogger, LEVELS } from "../utils/logger.js";

/** A sink that records every line instead of printing it. */
function memorySink() {
    const lines = [];
    return { lines, write: (level, line) => lines.push({ level, line }) };
}

test("createLogger_levelInfo_dropsDebugKeepsInfoWarnError", () => {
    const sink = memorySink();
    const log = createLogger({ level: "info", sink });
    log.debug("hidden");
    log.info("shown 1");
    log.warn("shown 2");
    log.error("shown 3");
    assert.deepEqual(sink.lines.map((l) => l.level), ["info", "warn", "error"]);
});

test("createLogger_levelError_keepsOnlyErrors", () => {
    const sink = memorySink();
    const log = createLogger({ level: "error", sink });
    log.info("x");
    log.warn("y");
    log.error("z");
    assert.equal(sink.lines.length, 1);
    assert.equal(sink.lines[0].level, "error");
});

test("log_withScopeAndMeta_formatsTimestampLevelScopeMessageAndMeta", () => {
    const sink = memorySink();
    const log = createLogger({ level: "debug", sink, scope: "refresh" });
    log.warn("site skipped", { company: "Haxn" });
    const { line } = sink.lines[0];
    assert.match(line, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z WARN {2}\[refresh\] site skipped \{"company":"Haxn"\}$/);
});

test("child_scope_inheritsLevelAndSink", () => {
    const sink = memorySink();
    const child = createLogger({ level: "warn", sink }).child("ai");
    child.info("dropped");
    child.error("kept");
    assert.equal(sink.lines.length, 1);
    assert.match(sink.lines[0].line, /ERROR \[ai\] kept/);
});

test("createLogger_unknownLevel_fallsBackToInfo", () => {
    const sink = memorySink();
    const log = createLogger({ level: "loud", sink });
    log.debug("no");
    log.info("yes");
    assert.equal(sink.lines.length, 1);
});

test("error_withErrorObject_logsItsMessageNotStack", () => {
    const sink = memorySink();
    createLogger({ level: "info", sink }).error("refresh failed", new Error("boom"));
    assert.match(sink.lines[0].line, /refresh failed \{"error":"boom"\}$/);
});

test("LEVELS_order_debugInfoWarnError", () => {
    assert.deepEqual(Object.keys(LEVELS), ["debug", "info", "warn", "error"]);
});

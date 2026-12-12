/**
 * Levelled application logger (the backend's equivalent of java.util.logging /
 * SLF4J). All server-side diagnostics go through this module instead of
 * console.log, so every line has a timestamp, a level and a scope, and noise can
 * be filtered with the LOG_LEVEL environment variable.
 *
 * Levels, from least to most severe: debug < info < warn < error
 * (java.util.logging equivalents: FINE < INFO < WARNING < SEVERE).
 *
 * Example line:
 *   2026-12-13T09:15:02.118Z WARN  [refresh] site skipped {"company":"Haxn"}
 *
 * Never pass secrets (API keys, tokens, passwords) or personal data to the logger.
 * @module utils/logger
 */

/** Numeric severity of each level. */
export const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

const DEFAULT_LEVEL = "info";

/** Default sink: info/debug to stdout, warn/error to stderr. */
const consoleSink = {
    write(level, line) {
        if (LEVELS[level] >= LEVELS.warn) console.error(line);
        else console.log(line);
    },
};

function resolveLevel(level) {
    const name = String(level ?? process.env.LOG_LEVEL ?? DEFAULT_LEVEL).toLowerCase();
    return LEVELS[name] ? name : DEFAULT_LEVEL;
}

function formatMeta(meta) {
    if (meta === undefined) return "";
    const value = meta instanceof Error ? { error: meta.message } : meta;
    try {
        return ` ${JSON.stringify(value)}`;
    } catch {
        // Circular or otherwise unserialisable metadata: keep the log line, drop the meta.
        return " [unserialisable metadata]";
    }
}

/**
 * Creates a logger.
 * @param {object} [options]
 * @param {string} [options.level] minimum level to output; defaults to LOG_LEVEL env, then "info".
 *   When omitted, LOG_LEVEL is read on every call so it works even if .env is loaded later.
 * @param {{write: (level: string, line: string) => void}} [options.sink] where lines go (tests pass a memory sink)
 * @param {string} [options.scope] short name of the subsystem, shown as [scope]
 * @returns {{debug: Function, info: Function, warn: Function, error: Function, child: (scope: string) => object}}
 */
export function createLogger({ level, sink = consoleSink, scope = "" } = {}) {
    function log(lvl, message, meta) {
        if (LEVELS[lvl] < LEVELS[resolveLevel(level)]) return;
        const tag = scope ? `[${scope}] ` : "";
        const line = `${new Date().toISOString()} ${lvl.toUpperCase().padEnd(5)} ${tag}${message}${formatMeta(meta)}`;
        sink.write(lvl, line);
    }

    return {
        /** @param {string} message @param {object|Error} [meta] */
        debug: (message, meta) => log("debug", message, meta),
        /** @param {string} message @param {object|Error} [meta] */
        info: (message, meta) => log("info", message, meta),
        /** @param {string} message @param {object|Error} [meta] */
        warn: (message, meta) => log("warn", message, meta),
        /** @param {string} message @param {object|Error} [meta] */
        error: (message, meta) => log("error", message, meta),
        /**
         * A logger for a sub-system that shares this logger's level and sink.
         * @param {string} childScope e.g. "refresh", "ai"
         */
        child: (childScope) => createLogger({ level, sink, scope: childScope }),
    };
}

/** The application-wide logger. Use logger.child("scope") in each module. */
export const logger = createLogger();

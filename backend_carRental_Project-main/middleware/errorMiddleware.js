/**
 * Catch-all for unknown routes: sets HTTP 404 and forwards an error to {@link errorHandler}.
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 * @param {express.NextFunction} next passes control to the next handler
 */
export function notFound(req, res, next) {
    res.status(404);
    next(new Error(`Route not found: ${req.originalUrl}`));
}

/**
 * Express error handler: turns any thrown error into a JSON `{ message }` response with the right status code (500 if none was set).
 * @param {Error} err the error thrown by an earlier handler
 * @param {express.Request} req HTTP request
 * @param {express.Response} res HTTP response
 * @param {express.NextFunction} next passes control to the next handler
 */
// `next` must stay: Express only treats 4-argument functions as error handlers.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
    const statusCode = res.statusCode && res.statusCode !== 200 ? res.statusCode : 500;
    res.status(statusCode).json({
        message: err.message || "Server error",
        stack: process.env.NODE_ENV === "production" ? undefined : err.stack,
    });
}

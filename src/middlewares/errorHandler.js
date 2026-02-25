const logger = require('../utils/logger');

/**
 * Global error handling middleware.
 * Logs the error details and renders a user-friendly error page.
 * Hides detailed error messages in production environment.
 */
function errorHandler(err, req, res, next) {
    logger.error(err.message, { stack: err.stack, url: req.originalUrl, method: req.method });

    const statusCode = err.statusCode || 500;
    const message = process.env.NODE_ENV === 'production'
        ? 'Something went wrong. Please try again later.'
        : err.message;

    res.status(statusCode).render('error', {
        title: 'Error',
        message,
        statusCode,
    });
}

/**
 * Middleware to handle 404 Not Found errors.
 * Renders a specific 404 error page when a route is not matched.
 */
function notFound(req, res) {
    res.status(404).render('error', {
        title: 'Page Not Found',
        message: 'The page you are looking for does not exist.',
        statusCode: 404,
    });
}

module.exports = { errorHandler, notFound };

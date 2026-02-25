/**
 * Middleware to check if the user is authenticated.
 * If authenticated, proceeds to the next middleware and sets currentUser in locals.
 * If not, redirects to the login page and saves the original URL for redirection after login.
 */
function isAuthenticated(req, res, next) {
    if (req.session && req.session.user) {
        res.locals.currentUser = req.session.user;
        return next();
    }
    req.session.returnTo = req.originalUrl;
    res.redirect('/auth/login');
}

/**
 * Middleware to check if the authenticated user has ADMIN privileges.
 * If admin, proceeds to the next middleware.
 * If not, renders a 403 Forbidden error page.
 */
function isAdmin(req, res, next) {
    if (req.session && req.session.user && req.session.user.role === 'ADMIN') {
        return next();
    }
    res.status(403).render('error', {
        title: 'Access Denied',
        message: 'You do not have permission to access this page.',
        statusCode: 403,
    });
}

/**
 * Middleware to ensure the user's profile is complete.
 * This is typically required before making a reservation.
 * If incomplete, redirects to the profile page with a warning message.
 */
function isProfileComplete(req, res, next) {
    if (req.session.user.profileComplete) {
        return next();
    }
    req.session.flashMessage = { type: 'warning', text: 'Please complete your profile before making a reservation.' };
    res.redirect('/auth/profile');
}

/**
 * Middleware to set common local variables for views.
 * Makes currentUser, flash messages, and helper functions available in all templates.
 * Clears flash messages from the session after setting them in locals.
 */
function setLocals(req, res, next) {
    res.locals.currentUser = req.session ? req.session.user : null;
    res.locals.flashMessage = req.session ? req.session.flashMessage : null;
    if (req.session) delete req.session.flashMessage;
    res.locals.helpers = require('../utils/helpers');
    next();
}

module.exports = { isAuthenticated, isAdmin, isProfileComplete, setLocals };

const express = require('express');
const path = require('path');
const morgan = require('morgan');
const expressLayouts = require('express-ejs-layouts');
const methodOverride = require('method-override');
const { configureSession } = require('./config/session');
const { setLocals } = require('./middlewares/auth');
const { errorHandler, notFound } = require('./middlewares/errorHandler');
const logger = require('./utils/logger');

// Import routes
const authRoutes = require('./routes/authRoutes');
const vehicleRoutes = require('./routes/vehicleRoutes');
const reservationRoutes = require('./routes/reservationRoutes');
const adminRoutes = require('./routes/adminRoutes');

/**
 * Initializes and configures the Express application.
 * Sets up view engine, middleware, session, routes, and error handling.
 * Returns the configured app instance.
 */
async function createApp() {
    const app = express();

    // View engine
    app.set('view engine', 'ejs');
    app.set('views', path.join(__dirname, 'views'));
    app.use(expressLayouts);
    app.set('layout', 'layouts/main');

    // Middleware
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
    app.use(methodOverride('_method'));
    app.use(morgan('dev'));
    app.use(express.static(path.join(__dirname, '../public')));

    // Session
    await configureSession(app);

    // Set locals (currentUser, flash messages, helpers)
    app.use(setLocals);

    // Routes
    app.get('/', async (req, res) => {
        const prisma = require('./config/database');

        // Pagination
        const page = parseInt(req.query.page) || 1;
        const limit = 9;
        const skip = (page - 1) * limit;

        const [vehicles, totalVehicles] = await Promise.all([
            prisma.vehicle.findMany({
                where: { isActive: true },
                skip,
                take: limit,
                orderBy: { dailyRate: 'asc' },
            }),
            prisma.vehicle.count({ where: { isActive: true } }),
        ]);

        const totalPages = Math.ceil(totalVehicles / limit);

        const stats = {
            vehicles: totalVehicles,
            customers: await prisma.user.count({ where: { role: 'CUSTOMER' } }),
            reservations: await prisma.reservation.count({ where: { status: 'CONFIRMED' } }),
        };

        res.render('home', {
            title: 'Our Fleet',
            vehicles,
            stats,
            pagination: {
                page,
                totalPages,
                hasNext: page < totalPages,
                hasPrev: page > 1,
                nextPage: page + 1,
                prevPage: page - 1
            }
        });
    });

    app.use('/auth', authRoutes);
    app.use('/vehicles', vehicleRoutes);
    app.use('/reservations', reservationRoutes);
    app.use('/admin', adminRoutes);

    // Error handling
    app.use(notFound);
    app.use(errorHandler);

    return app;
}

module.exports = createApp;

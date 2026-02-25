const prisma = require('../config/database');
const { checkFullEligibility, annotateVehicleEligibility } = require('../services/compatibilityService');
const { getCachedData, setCachedData } = require('../services/cacheService');

// GET /vehicles
// GET /vehicles
/**
 * Lists available vehicles with filtering and pagination.
 * Implements Redis caching for vehicle data to improve performance.
 * Filters vehicles by brand, model, transmission, category, and date availability.
 * Checks user eligibility for specific vehicles.
 */
exports.listVehicles = async (req, res, next) => {
    try {
        const { brand, model, transmission, category, startDate, endDate } = req.query;
        const user = req.session.user;

        let vehicles = [];
        let showResults = false;
        let brands = [];

        // 1. Try to get all active vehicles from Redis
        const cacheKey = 'vehicles:all';
        let allVehicles = await getCachedData(cacheKey);

        if (!allVehicles) {
            // Cache miss: Fetch from DB
            allVehicles = await prisma.vehicle.findMany({
                where: { isActive: true },
                orderBy: { dailyRate: 'asc' },
            });
            // Cache for 1 hour (3600 seconds)
            await setCachedData(cacheKey, allVehicles, 3600);
        }

        // 2. Apply Filters In-Memory
        vehicles = allVehicles.filter(v => {
            if (brand && !v.brand.toLowerCase().includes(brand.toLowerCase())) return false;
            if (model && !v.model.toLowerCase().includes(model.toLowerCase())) return false;
            if (transmission && v.transmission !== transmission) return false;
            if (category && v.category !== category) return false;
            return true;
        });

        // Get unique brands from the FULL list (for the filter dropdown)
        // using a Set to avoid duplicates
        const brandSet = new Set(allVehicles.map(v => v.brand));
        brands = Array.from(brandSet).sort();

        // 3. Date Validation & Availability (if dates provided)
        if (startDate && endDate) {
            const start = new Date(startDate);
            const end = new Date(endDate);
            const diffMs = end - start;
            const diffHours = diffMs / (1000 * 60 * 60);

            if (diffHours < 24) {
                req.session.flashMessage = { type: 'error', text: 'Minimum reservation duration is 24 hours.' };
                showResults = false;
            } else {
                showResults = true;

                // Annotate eligibility
                if (user && user.profileComplete) {
                    vehicles = annotateVehicleEligibility(vehicles, user);
                } else {
                    vehicles = vehicles.map(v => ({ ...v, eligible: true, eligibilityReasons: [] }));
                }

                // Filter out conflicting reservations (Dynamic DB check)
                if (!isNaN(start.getTime()) && !isNaN(end.getTime()) && end > start) {
                    const conflicting = await prisma.reservation.findMany({
                        where: {
                            status: { in: ['CONFIRMED', 'PENDING'] },
                            startDate: { lt: end },
                            endDate: { gt: start },
                        },
                        select: { vehicleId: true },
                    });
                    const conflictingIds = new Set(conflicting.map((r) => r.vehicleId));
                    vehicles = vehicles.filter((v) => !conflictingIds.has(v.id));
                }
            }
        }

        // 4. Pagination (In-Memory)
        const page = parseInt(req.query.page) || 1;
        const limit = 9;
        const totalItems = vehicles.length;
        const totalPages = Math.ceil(totalItems / limit);
        const startIndex = (page - 1) * limit;
        const endIndex = page * limit;
        const paginatedVehicles = vehicles.slice(startIndex, endIndex);

        res.render('vehicles/list', {
            title: 'Browse Vehicles',
            vehicles: paginatedVehicles,
            showResults,
            filters: { brand, model, transmission, category, startDate, endDate },
            brands, // usage of brands list from cached data
            categories: ['ECONOMY', 'COMFORT', 'SUV', 'LUXURY', 'SPORT'],
            pagination: {
                page,
                limit,
                totalItems,
                totalPages,
                hasPrev: page > 1,
                hasNext: page < totalPages,
                prevPage: page - 1,
                nextPage: page + 1
            }
        });
    } catch (error) {
        next(error);
    }
};

// GET /vehicles/:id
/**
 * Retrieves and displays detailed information for a specific vehicle.
 * Fetches associated active reservations to display availability.
 */
exports.showVehicle = async (req, res, next) => {
    try {
        const vehicle = await prisma.vehicle.findUnique({
            where: { id: req.params.id },
            include: {
                reservations: {
                    where: { status: { in: ['CONFIRMED', 'PENDING'] } },
                    select: { startDate: true, endDate: true },
                },
            },
        });

        if (!vehicle || !vehicle.isActive) {
            return res.status(404).render('error', {
                title: 'Not Found', message: 'Vehicle not found.', statusCode: 404,
            });
        }

        // Reserved date ranges (full datetimes)
        const reservedDates = vehicle.reservations.map((r) => ({
            start: r.startDate.toISOString(),
            end: r.endDate.toISOString(),
        }));

        res.render('vehicles/detail', {
            title: `${vehicle.brand} ${vehicle.model}`,
            vehicle,
            reservedDates: JSON.stringify(reservedDates),
            query: req.query // Pass query params (startDate, endDate) to view
        });
    } catch (error) {
        next(error);
    }
};

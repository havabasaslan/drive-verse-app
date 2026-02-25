const prisma = require('../config/database');
const { invalidateCache } = require('../services/cacheService');
const { processAdminCancellation } = require('../services/cancellationService');
const { calculateHoursBetween, calculatePriceFromHours } = require('../utils/helpers');
const { sendCancellationNotification } = require('../services/emailService');
const logger = require('../utils/logger');

// GET /admin/dashboard
/**
 * Retrieves and displays the admin dashboard with key statistics, recent reservations, and logs.
 * Aggregates data for total users, vehicles, reservations, and revenue.
 */
exports.dashboard = async (req, res, next) => {
    try {
        const [totalUsers, totalVehicles, totalReservations, activeReservations, allPayments, recentReservations, recentLogs] = await Promise.all([
            prisma.user.count({ where: { role: 'CUSTOMER' } }),
            prisma.vehicle.count({ where: { isActive: true } }),
            prisma.reservation.count(),
            prisma.reservation.count({ where: { status: 'CONFIRMED' } }),
            // Fetch all payments with reservation status to compute revenue breakdown
            prisma.payment.findMany({
                select: { amount: true, refundAmount: true, status: true, reservation: { select: { status: true } } },
            }),
            prisma.reservation.findMany({
                take: 5,
                orderBy: { createdAt: 'desc' },
                include: { user: true, vehicle: true },
            }),
            prisma.systemLog.findMany({
                take: 10,
                orderBy: { createdAt: 'desc' },
                include: { user: true },
            }),
        ]);

        // Rental revenue: payments for confirmed/completed reservations
        const rentalRevenue = allPayments
            .filter(p => p.status === 'SUCCESS' && p.reservation && ['CONFIRMED', 'COMPLETED'].includes(p.reservation.status))
            .reduce((sum, p) => sum + p.amount, 0);

        // Penalty revenue: amount kept from cancellations (amount - refundAmount)
        const penaltyRevenue = allPayments
            .filter(p => ['REFUNDED', 'PARTIAL_REFUND'].includes(p.status))
            .reduce((sum, p) => sum + Math.max(0, p.amount - p.refundAmount), 0);

        const totalRevenue = rentalRevenue + penaltyRevenue;

        res.render('admin/dashboard', {
            title: 'Admin Dashboard',
            stats: {
                totalUsers, totalVehicles, totalReservations, activeReservations,
                rentalRevenue,
                penaltyRevenue,
                totalRevenue,
            },
            recentReservations,
            recentLogs,
        });
    } catch (error) {
        next(error);
    }
};

// GET /admin/vehicles
/**
 * Lists all vehicles with pagination support.
 * Fetches vehicle details including reservation counts.
 */
exports.listVehicles = async (req, res, next) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = 10;
        const skip = (page - 1) * limit;

        const totalItems = await prisma.vehicle.count();
        const vehicles = await prisma.vehicle.findMany({
            orderBy: { createdAt: 'desc' },
            include: { _count: { select: { reservations: true } } },
            skip,
            take: limit,
        });

        const totalPages = Math.ceil(totalItems / limit);

        res.render('admin/vehicles', {
            title: 'Manage Vehicles',
            vehicles,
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

// GET /admin/vehicles/new
/**
 * Renders the form for adding a new vehicle.
 * Clears any previous form data from the session.
 */
exports.showVehicleForm = (req, res) => {
    res.render('admin/vehicleForm', {
        title: 'Add Vehicle',
        vehicle: null,
        formData: req.session.formData || {},
    });
    delete req.session.formData;
};

// GET /admin/vehicles/:id/edit
/**
 * Renders the form for editing an existing vehicle.
 * Populates the form with the vehicle's current data.
 */
exports.showEditVehicleForm = async (req, res, next) => {
    try {
        const vehicle = await prisma.vehicle.findUnique({ where: { id: req.params.id } });
        if (!vehicle) {
            return res.status(404).render('error', {
                title: 'Not Found', message: 'Vehicle not found.', statusCode: 404,
            });
        }
        res.render('admin/vehicleForm', {
            title: 'Edit Vehicle',
            vehicle,
            formData: {},
        });
    } catch (error) {
        next(error);
    }
};

// POST /admin/vehicles
/**
 * Handles the creation of a new vehicle.
 * Validates unique plate numbers and handles image uploads.
 * Invalidates vehicle cache upon success.
 */
exports.createVehicle = async (req, res, next) => {
    try {
        const data = req.validatedBody;

        // Handle uploaded image
        if (req.file) {
            data.imageUrl = '/uploads/vehicles/' + req.file.filename;
        }

        const existing = await prisma.vehicle.findUnique({ where: { plateNumber: data.plateNumber } });
        if (existing) {
            req.session.flashMessage = { type: 'error', text: 'A vehicle with this plate number already exists.' };
            req.session.formData = req.body;
            return res.redirect('/admin/vehicles/new');
        }

        await prisma.vehicle.create({ data });
        await invalidateCache('vehicles:*');

        await prisma.systemLog.create({
            data: {
                level: 'info',
                message: `Vehicle added: ${data.brand} ${data.model} (${data.plateNumber})`,
                userId: req.session.user.id, action: 'VEHICLE_CREATE',
            },
        });

        req.session.flashMessage = { type: 'success', text: 'Vehicle added successfully!' };
        res.redirect('/admin/vehicles');
    } catch (error) {
        next(error);
    }
};

// POST /admin/vehicles/:id
/**
 * Updates an existing vehicle's details.
 * Checks for unique plate number conflicts (excluding current vehicle).
 * Handles image updates and cache invalidation.
 */
exports.updateVehicle = async (req, res, next) => {
    try {
        const data = req.validatedBody;
        const { id } = req.params;

        // Handle uploaded image
        if (req.file) {
            data.imageUrl = '/uploads/vehicles/' + req.file.filename;
        }

        const existing = await prisma.vehicle.findFirst({
            where: { plateNumber: data.plateNumber, NOT: { id } },
        });
        if (existing) {
            req.session.flashMessage = { type: 'error', text: 'Another vehicle with this plate number exists.' };
            return res.redirect(`/admin/vehicles/${id}/edit`);
        }

        await prisma.vehicle.update({ where: { id }, data });
        await invalidateCache('vehicles:*');

        await prisma.systemLog.create({
            data: {
                level: 'info',
                message: `Vehicle updated: ${data.brand} ${data.model}`,
                userId: req.session.user.id, action: 'VEHICLE_UPDATE',
            },
        });

        req.session.flashMessage = { type: 'success', text: 'Vehicle updated successfully!' };
        res.redirect('/admin/vehicles');
    } catch (error) {
        next(error);
    }
};

// POST /admin/vehicles/:id/toggle-status
/**
 * Toggles the active status of a vehicle.
 * Prevents deactivation if the vehicle has active reservations.
 */
exports.toggleVehicleStatus = async (req, res, next) => {
    try {
        const { id } = req.params;
        const vehicle = await prisma.vehicle.findUnique({ where: { id } });

        if (!vehicle) {
            req.session.flashMessage = { type: 'error', text: 'Vehicle not found.' };
            return res.redirect('/admin/vehicles');
        }

        // If deactivating, check for active reservations
        if (vehicle.isActive) {
            const activeReservations = await prisma.reservation.count({
                where: { vehicleId: id, status: { in: ['CONFIRMED', 'PENDING'] } },
            });
            if (activeReservations > 0) {
                req.session.flashMessage = { type: 'error', text: 'Cannot deactivate vehicle with active reservations. Cancel reservations first.' };
                return res.redirect('/admin/vehicles');
            }
        }

        const newStatus = !vehicle.isActive;
        await prisma.vehicle.update({ where: { id }, data: { isActive: newStatus } });
        await invalidateCache('vehicles:*');

        await prisma.systemLog.create({
            data: {
                level: 'info',
                message: `Vehicle ${newStatus ? 'activated' : 'deactivated'}: ${vehicle.brand} ${vehicle.model}`,
                userId: req.session.user.id,
                action: newStatus ? 'VEHICLE_ACTIVATE' : 'VEHICLE_DEACTIVATE',
            },
        });

        req.session.flashMessage = {
            type: 'success',
            text: `Vehicle ${newStatus ? 'activated' : 'deactivated'} successfully!`,
        };
        res.redirect('/admin/vehicles');
    } catch (error) {
        next(error);
    }
};

// POST /admin/vehicles/:id/delete
/**
 * Soft deletes a vehicle (sets status to inactive).
 * Checks for active reservations before allowing deletion.
 */
exports.deleteVehicle = async (req, res, next) => {
    try {
        const { id } = req.params;

        const activeReservations = await prisma.reservation.count({
            where: { vehicleId: id, status: { in: ['CONFIRMED', 'PENDING'] } },
        });

        if (activeReservations > 0) {
            req.session.flashMessage = { type: 'error', text: 'Cannot delete vehicle with active reservations.' };
            return res.redirect('/admin/vehicles');
        }

        await prisma.vehicle.update({ where: { id }, data: { isActive: false } });
        await invalidateCache('vehicles:*');

        await prisma.systemLog.create({
            data: {
                level: 'warn',
                message: `Vehicle deactivated: ${id}`,
                userId: req.session.user.id, action: 'VEHICLE_DELETE',
            },
        });

        req.session.flashMessage = { type: 'success', text: 'Vehicle removed successfully!' };
        res.redirect('/admin/vehicles');
    } catch (error) {
        next(error);
    }
};

// GET /admin/reservations
/**
 * Lists all reservations with optional status filtering and pagination.
 * Includes user, vehicle, and payment details for each reservation.
 */
exports.listReservations = async (req, res, next) => {
    try {
        const { status } = req.query;
        const page = parseInt(req.query.page) || 1;
        const limit = 10;
        const skip = (page - 1) * limit;

        const where = {};
        if (status) where.status = status;

        const totalItems = await prisma.reservation.count({ where });

        const reservations = await prisma.reservation.findMany({
            where,
            include: { user: true, vehicle: true, payment: true, cancellationLog: true },
            orderBy: { createdAt: 'desc' },
            skip,
            take: limit,
        });

        const totalPages = Math.ceil(totalItems / limit);

        res.render('admin/reservations', {
            title: 'All Reservations',
            reservations,
            currentStatus: status || 'all',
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


// POST /admin/reservations/:id/cancel
/**
 * Cancels a reservation by an admin.
 * Processes refunds if applicable and sends notification emails.
 */
exports.cancelReservation = async (req, res, next) => {
    try {
        const { reason } = req.body;
        const result = await processAdminCancellation(req.params.id, reason || 'Cancelled by admin');

        await prisma.systemLog.create({
            data: {
                level: 'warn',
                message: `Admin cancelled reservation. Full refund: $${result.refundAmount}`,
                userId: req.session.user.id,
                action: 'ADMIN_RESERVATION_CANCEL',
                metadata: { reservationId: req.params.id, refundAmount: result.refundAmount },
            },
        });

        // Send email to customer
        const reservation = await prisma.reservation.findUnique({
            where: { id: req.params.id },
            include: { vehicle: true, user: true },
        });
        if (reservation) {
            sendCancellationNotification(reservation.user, reservation, reservation.vehicle, result);
        }

        await invalidateCache('vehicles:*');

        req.session.flashMessage = { type: 'success', text: result.message };
        res.redirect('/admin/reservations');
    } catch (error) {
        if (error.message.includes('not found') || error.message.includes('already')) {
            req.session.flashMessage = { type: 'error', text: error.message };
            return res.redirect('/admin/reservations');
        }
        next(error);
    }
};

// GET /admin/reservations/:id/edit
/**
 * Displays the form to edit a confirmed reservation.
 * Ensures the reservation is editable (CONFIRMED status).
 */
exports.showEditReservation = async (req, res, next) => {
    try {
        const reservation = await prisma.reservation.findUnique({
            where: { id: req.params.id },
            include: { user: true, vehicle: true, payment: true },
        });

        if (!reservation) {
            return res.status(404).render('error', {
                title: 'Not Found', message: 'Reservation not found.', statusCode: 404,
            });
        }

        if (reservation.status !== 'CONFIRMED') {
            req.session.flashMessage = { type: 'error', text: 'Only confirmed reservations can be edited.' };
            return res.redirect('/admin/reservations');
        }

        res.render('admin/reservationEdit', {
            title: 'Edit Reservation',
            reservation,
        });
    } catch (error) {
        next(error);
    }
};

// POST /admin/reservations/:id
/**
 * Updates reservation dates and recalculates prices.
 * Validates date ranges and checks for vehicle availability overlap.
 * Adjusts payments and user balances accordingly within a transaction.
 */
exports.updateReservation = async (req, res, next) => {
    try {
        const { startDate, endDate } = req.body;
        const { id } = req.params;

        const reservation = await prisma.reservation.findUnique({
            where: { id },
            include: { vehicle: true, payment: true, user: true },
        });

        if (!reservation || reservation.status !== 'CONFIRMED') {
            req.session.flashMessage = { type: 'error', text: 'Reservation not found or not editable.' };
            return res.redirect('/admin/reservations');
        }

        const start = new Date(startDate);
        const end = new Date(endDate);

        if (isNaN(start.getTime()) || isNaN(end.getTime()) || start >= end) {
            req.session.flashMessage = { type: 'error', text: 'Invalid date/time range.' };
            return res.redirect(`/admin/reservations/${id}/edit`);
        }

        const hours = calculateHoursBetween(start, end);
        if (hours < 24) {
            req.session.flashMessage = { type: 'error', text: 'Minimum reservation duration is 24 hours.' };
            return res.redirect(`/admin/reservations/${id}/edit`);
        }

        // Check for overlapping reservations (excluding this one)
        const overlap = await prisma.reservation.findFirst({
            where: {
                vehicleId: reservation.vehicleId,
                id: { not: id },
                status: { in: ['CONFIRMED', 'PENDING'] },
                startDate: { lt: end },
                endDate: { gt: start },
            },
        });

        if (overlap) {
            req.session.flashMessage = { type: 'error', text: 'Vehicle not available for the selected date/time range.' };
            return res.redirect(`/admin/reservations/${id}/edit`);
        }

        const newTotalPrice = calculatePriceFromHours(hours, reservation.vehicle.dailyRate);
        const priceDiff = newTotalPrice - reservation.totalPrice;

        await prisma.$transaction(async (tx) => {
            await tx.reservation.update({
                where: { id },
                data: { startDate: start, endDate: end, totalPrice: newTotalPrice },
            });

            // Adjust payment amount
            if (reservation.payment) {
                await tx.payment.update({
                    where: { id: reservation.payment.id },
                    data: { amount: newTotalPrice },
                });
            }

            // Adjust user balance (charge or refund difference)
            if (priceDiff !== 0) {
                await tx.user.update({
                    where: { id: reservation.userId },
                    data: { virtualBalance: { decrement: priceDiff } },
                });
            }
        });

        await invalidateCache('vehicles:*');

        await prisma.systemLog.create({
            data: {
                level: 'info',
                message: `Admin edited reservation: new dates ${start.toISOString()} - ${end.toISOString()}, price: $${newTotalPrice}`,
                userId: req.session.user.id,
                action: 'ADMIN_RESERVATION_EDIT',
                metadata: { reservationId: id, oldPrice: reservation.totalPrice, newPrice: newTotalPrice, priceDiff },
            },
        });

        req.session.flashMessage = { type: 'success', text: `Reservation updated. New total: $${newTotalPrice.toFixed(2)}` };
        res.redirect('/admin/reservations');
    } catch (error) {
        next(error);
    }
};

// GET /admin/logs
/**
 * Displays system logs with optional filtering by level and action.
 * Fetches the latest 100 logs.
 */
exports.showLogs = async (req, res, next) => {
    try {
        const { level, action } = req.query;
        const where = {};
        if (level) where.level = level;
        if (action) where.action = { contains: action, mode: 'insensitive' };

        const logs = await prisma.systemLog.findMany({
            where,
            include: { user: true },
            orderBy: { createdAt: 'desc' },
            take: 100,
        });

        res.render('admin/logs', { title: 'System Logs', logs, filters: { level, action } });
    } catch (error) {
        next(error);
    }
};

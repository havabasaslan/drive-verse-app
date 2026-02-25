const prisma = require('../config/database');
const { checkFullEligibility } = require('../services/compatibilityService');
const { calculateRefund, processCancellation } = require('../services/cancellationService');
const { validateCardNumber, processPayment } = require('../services/paymentService');
const { sendReservationConfirmation, sendCancellationNotification } = require('../services/emailService');
const { invalidateCache } = require('../services/cacheService');
const { calculateHoursBetween, calculatePriceFromHours } = require('../utils/helpers');
const logger = require('../utils/logger');

const MIN_RESERVATION_HOURS = 24;

// GET /reservations
/**
 * Lists all reservations for the current user with pagination support.
 * Fetches associated vehicle, payment, and cancellation log details.
 */
exports.listReservations = async (req, res, next) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = 10;
        const skip = (page - 1) * limit;

        const totalItems = await prisma.reservation.count({
            where: { userId: req.session.user.id }
        });

        const reservations = await prisma.reservation.findMany({
            where: { userId: req.session.user.id },
            include: { vehicle: true, payment: true, cancellationLog: true },
            orderBy: { createdAt: 'desc' },
            skip,
            take: limit,
        });

        const totalPages = Math.ceil(totalItems / limit);

        res.render('reservations/list', {
            title: 'My Reservations',
            reservations,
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

// GET /reservations/new/:vehicleId
/**
 * Renders the reservation creation form for a specific vehicle.
 * Checks user eligibility (age, license) and vehicle availability.
 * Passes existing reserved dates to the frontend for the calendar.
 */
exports.showCreateForm = async (req, res, next) => {
    try {
        const vehicle = await prisma.vehicle.findUnique({ where: { id: req.params.vehicleId } });
        if (!vehicle || !vehicle.isActive) {
            return res.status(404).render('error', {
                title: 'Not Found', message: 'Vehicle not found.', statusCode: 404,
            });
        }

        // Check eligibility against vehicle
        const user = req.session.user;
        const eligibility = checkFullEligibility(user, vehicle);
        if (!eligibility.eligible) {
            req.session.flashMessage = { type: 'error', text: eligibility.reasons.join(' ') };
            return res.redirect('/vehicles');
        }

        // Get reserved datetimes
        const reservedDates = await prisma.reservation.findMany({
            where: {
                vehicleId: vehicle.id,
                status: { in: ['CONFIRMED', 'PENDING'] },
            },
            select: { startDate: true, endDate: true },
        });

        res.render('reservations/create', {
            title: 'Make a Reservation',
            vehicle,
            reservedDates: JSON.stringify(reservedDates.map((r) => ({
                start: r.startDate.toISOString(),
                end: r.endDate.toISOString(),
            }))),
            startDate: req.query.startDate || '',
            endDate: req.query.endDate || '',
            minHours: MIN_RESERVATION_HOURS,
        });
    } catch (error) {
        next(error);
    }
};

// POST /reservations
/**
 * Handles the creation of a new reservation.
 * Validates dates, checks for overlaps, processes payment, and creates database records.
 * Updates user balance and sends confirmation email upon success.
 */
exports.createReservation = async (req, res, next) => {
    try {
        const { vehicleId, startDate, endDate, cardNumber, cardHolder, expiryMonth, expiryYear, cvv } = req.body;
        const userId = req.session.user.id;

        const vehicle = await prisma.vehicle.findUnique({ where: { id: vehicleId } });
        if (!vehicle || !vehicle.isActive) {
            req.session.flashMessage = { type: 'error', text: 'Vehicle not found.' };
            return res.redirect('/vehicles');
        }

        // Check eligibility against vehicle
        const user = req.session.user;
        const eligibility = checkFullEligibility(user, vehicle);
        if (!eligibility.eligible) {
            req.session.flashMessage = { type: 'error', text: eligibility.reasons.join(' ') };
            return res.redirect('/vehicles');
        }

        const start = new Date(startDate);
        const end = new Date(endDate);

        // Validate dates
        if (isNaN(start.getTime()) || isNaN(end.getTime())) {
            req.session.flashMessage = { type: 'error', text: 'Invalid date/time format.' };
            return res.redirect(`/reservations/new/${vehicleId}?startDate=${startDate}&endDate=${endDate}`);
        }

        if (start >= end) {
            req.session.flashMessage = { type: 'error', text: 'End date/time must be after start date/time.' };
            return res.redirect(`/reservations/new/${vehicleId}?startDate=${startDate}&endDate=${endDate}`);
        }

        if (start < new Date()) {
            req.session.flashMessage = { type: 'error', text: 'Start date/time must be in the future.' };
            return res.redirect(`/reservations/new/${vehicleId}?startDate=${startDate}&endDate=${endDate}`);
        }

        // Check minimum 24-hour duration
        const hours = calculateHoursBetween(start, end);
        if (hours < MIN_RESERVATION_HOURS) {
            req.session.flashMessage = { type: 'error', text: `Minimum reservation duration is ${MIN_RESERVATION_HOURS} hours.` };
            return res.redirect(`/reservations/new/${vehicleId}?startDate=${startDate}&endDate=${endDate}`);
        }

        // Check for overlapping reservations (double booking prevention)
        const overlap = await prisma.reservation.findFirst({
            where: {
                vehicleId,
                status: { in: ['CONFIRMED', 'PENDING'] },
                startDate: { lt: end },
                endDate: { gt: start },
            },
        });

        if (overlap) {
            req.session.flashMessage = { type: 'error', text: 'This vehicle is not available for the selected date/time range.' };
            return res.redirect(`/reservations/new/${vehicleId}?startDate=${startDate}&endDate=${endDate}`);
        }

        // Calculate total price (hours-based)
        const totalPrice = calculatePriceFromHours(hours, vehicle.dailyRate);

        // Validate card with Luhn
        const cardValidation = validateCardNumber(cardNumber);
        if (!cardValidation.valid) {
            req.session.flashMessage = { type: 'error', text: cardValidation.message };
            return res.redirect(`/reservations/new/${vehicleId}?startDate=${startDate}&endDate=${endDate}`);
        }

        // Process payment
        const paymentResult = await processPayment(userId, totalPrice, { cardNumber });
        if (!paymentResult.success) {
            req.session.flashMessage = { type: 'error', text: paymentResult.message };
            return res.redirect(`/reservations/new/${vehicleId}?startDate=${startDate}&endDate=${endDate}`);
        }

        // Create reservation + payment in transaction
        const reservation = await prisma.$transaction(async (tx) => {
            const newReservation = await tx.reservation.create({
                data: {
                    userId, vehicleId,
                    startDate: start, endDate: end,
                    totalPrice, status: 'CONFIRMED',
                },
            });

            await tx.payment.create({
                data: {
                    reservationId: newReservation.id,
                    amount: totalPrice,
                    cardLastFour: paymentResult.cardLastFour,
                    status: 'SUCCESS',
                },
            });

            return newReservation;
        });

        // Update session balance
        const updatedUser = await prisma.user.findUnique({ where: { id: userId } });
        req.session.user.virtualBalance = updatedUser.virtualBalance;

        // Log
        await prisma.systemLog.create({
            data: {
                level: 'info',
                message: `Reservation created for ${vehicle.brand} ${vehicle.model} ($${totalPrice})`,
                userId, action: 'RESERVATION_CREATE',
                metadata: { reservationId: reservation.id, vehicleId, totalPrice, hours: Math.round(hours) },
            },
        });

        // Send email
        try {
            await sendReservationConfirmation(req.session.user, reservation, vehicle);
        } catch (err) {
            logger.error("Email failed:", err);
        }


        // Invalidate cache
        await invalidateCache('vehicles:*');

        req.session.flashMessage = { type: 'success', text: `Reservation confirmed! Total: $${totalPrice.toFixed(2)} (${Math.round(hours)} hours)` };
        res.redirect(`/reservations`);
    } catch (error) {
        next(error);
    }
};

// GET /reservations/:id
/**
 * Retrieves and displays details of a specific reservation.
 * shows refund preview if the reservation is eligible for cancellation.
 */
exports.showReservation = async (req, res, next) => {
    try {
        const reservation = await prisma.reservation.findFirst({
            where: { id: req.params.id, userId: req.session.user.id },
            include: { vehicle: true, payment: true, cancellationLog: true },
        });

        if (!reservation) {
            return res.status(404).render('error', {
                title: 'Not Found', message: 'Reservation not found.', statusCode: 404,
            });
        }

        let refundPreview = null;
        if (reservation.status === 'CONFIRMED') {
            refundPreview = calculateRefund(reservation);
        }

        res.render('reservations/detail', {
            title: 'Reservation Details',
            reservation,
            refundPreview,
        });
    } catch (error) {
        next(error);
    }
};

// POST /reservations/:id/cancel
/**
 * Cancels a user's reservation.
 * Calculates refund amount based on cancellation policy.
 * Updates user balance, logs the action, and sends notification email.
 */
exports.cancelReservation = async (req, res, next) => {
    try {
        const { reason } = req.body;
        const userId = req.session.user.id;

        const result = await processCancellation(req.params.id, userId, reason);

        // Update session balance
        const updatedUser = await prisma.user.findUnique({ where: { id: userId } });
        req.session.user.virtualBalance = updatedUser.virtualBalance;

        // Log
        await prisma.systemLog.create({
            data: {
                level: 'info',
                message: `Reservation cancelled. Refund: $${result.refundAmount}, Penalty: $${result.penaltyAmount}`,
                userId, action: 'RESERVATION_CANCEL',
                metadata: { reservationId: req.params.id, ...result },
            },
        });

        // Send email
        const reservation = await prisma.reservation.findUnique({
            where: { id: req.params.id },
            include: { vehicle: true },
        });
        sendCancellationNotification(req.session.user, reservation, reservation.vehicle, result);

        // Invalidate cache
        await invalidateCache('vehicles:*');

        req.session.flashMessage = {
            type: result.fullRefund ? 'success' : 'warning',
            text: result.message,
        };
        res.redirect('/reservations');
    } catch (error) {
        if (error.message.includes('not found') || error.message.includes('already')) {
            req.session.flashMessage = { type: 'error', text: error.message };
            return res.redirect('/reservations');
        }
        next(error);
    }
};

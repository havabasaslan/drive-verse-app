const prisma = require('../config/database');

/**
 * Calculates the refund amount and penalty based on the time remaining until reservation start.
 * - Full refund if cancelled more than 12 hours before start.
 * - Partial refund (33% penalty) if cancelled less than 12 hours before start.
 * - No refund if cancelled after start time.
 */
function calculateRefund(reservation) {
    const now = new Date();
    const startDate = new Date(reservation.startDate);
    const hoursUntilStart = (startDate - now) / (1000 * 60 * 60);
    const totalPrice = reservation.totalPrice;

    if (hoursUntilStart > 12) {
        return {
            fullRefund: true,
            refundAmount: totalPrice,
            penaltyAmount: 0,
            penaltyPercentage: 0,
            hoursUntilStart: Math.round(hoursUntilStart),
            message: 'Full refund - cancellation made more than 12 hours before the reservation start.',
        };
    } else if (hoursUntilStart > 0) {
        const penaltyAmount = Math.round((totalPrice / 3) * 100) / 100;
        const refundAmount = Math.round((totalPrice - penaltyAmount) * 100) / 100;
        return {
            fullRefund: false,
            refundAmount,
            penaltyAmount,
            penaltyPercentage: 33,
            hoursUntilStart: Math.round(hoursUntilStart),
            message: `Partial refund - cancellation made less than 12 hours before the reservation start. A 33% penalty ($${penaltyAmount}) will be applied.`,
        };
    } else {
        return {
            fullRefund: false,
            refundAmount: 0,
            penaltyAmount: totalPrice,
            penaltyPercentage: 100,
            hoursUntilStart: 0,
            message: 'No refund - the reservation has already started.',
        };
    }
}

/**
 * Processes a reservation cancellation initiated by the user.
 * Validates the reservation, calculates refund, updates statuses, and logs the transaction.
 * Runs within a database transaction to ensure data integrity.
 */
async function processCancellation(reservationId, userId, reason = '') {
    const reservation = await prisma.reservation.findFirst({
        where: { id: reservationId, userId, status: 'CONFIRMED' },
        include: { payment: true, vehicle: true },
    });

    if (!reservation) {
        throw new Error('Reservation not found or already cancelled.');
    }

    const refundInfo = calculateRefund(reservation);

    if (refundInfo.refundAmount === 0 && refundInfo.penaltyPercentage === 100) {
        throw new Error('Cannot cancel - the reservation has already started.');
    }

    const result = await prisma.$transaction(async (tx) => {
        await tx.reservation.update({
            where: { id: reservationId },
            data: { status: 'CANCELLED' },
        });

        if (reservation.payment) {
            await tx.payment.update({
                where: { id: reservation.payment.id },
                data: {
                    status: refundInfo.fullRefund ? 'REFUNDED' : 'PARTIAL_REFUND',
                    refundAmount: refundInfo.refundAmount,
                },
            });
        }

        await tx.user.update({
            where: { id: userId },
            data: { virtualBalance: { increment: refundInfo.refundAmount } },
        });

        const cancellationLog = await tx.cancellationLog.create({
            data: {
                reservationId,
                reason,
                penaltyAmount: refundInfo.penaltyAmount,
                refundAmount: refundInfo.refundAmount,
            },
        });

        return cancellationLog;
    });

    return { ...refundInfo, cancellationLog: result, reservation };
}

/**
 * Admin cancellation: always full refund, no userId check, no time restriction.
 */
/**
 * Processes a reservation cancellation initiated by an admin.
 * Admins can cancel at any time with a full refund to the customer.
 * Updates payment and reservation statuses and refunds the full amount to the user's virtual balance.
 */
async function processAdminCancellation(reservationId, reason = 'Cancelled by admin') {
    const reservation = await prisma.reservation.findFirst({
        where: { id: reservationId, status: 'CONFIRMED' },
        include: { payment: true, vehicle: true, user: true },
    });

    if (!reservation) {
        throw new Error('Reservation not found or already cancelled.');
    }

    const totalPrice = reservation.totalPrice;

    const result = await prisma.$transaction(async (tx) => {
        await tx.reservation.update({
            where: { id: reservationId },
            data: { status: 'CANCELLED' },
        });

        if (reservation.payment) {
            await tx.payment.update({
                where: { id: reservation.payment.id },
                data: { status: 'REFUNDED', refundAmount: totalPrice },
            });
        }

        // Full refund to customer
        await tx.user.update({
            where: { id: reservation.userId },
            data: { virtualBalance: { increment: totalPrice } },
        });

        const cancellationLog = await tx.cancellationLog.create({
            data: {
                reservationId,
                reason,
                penaltyAmount: 0,
                refundAmount: totalPrice,
            },
        });

        return cancellationLog;
    });

    return {
        fullRefund: true,
        refundAmount: totalPrice,
        penaltyAmount: 0,
        penaltyPercentage: 0,
        hoursUntilStart: null,
        message: `Admin cancellation - full refund of $${totalPrice.toFixed(2)} issued to customer.`,
        cancellationLog: result,
        reservation,
    };
}

module.exports = { calculateRefund, processCancellation, processAdminCancellation };

const nodemailer = require('nodemailer');
const logger = require('../utils/logger');
const { formatCurrency, formatDate } = require('../utils/helpers');

let transporter = null;

/**
 * Initializes and returns a Nodemailer transporter.
 * Uses SMTP settings from environment variables or creates an Ethereal test account if not provided.
 * Implements the Singleton pattern for the transporter instance.
 */
async function getTransporter() {
    if (!transporter) {
        if (process.env.SMTP_USER && process.env.SMTP_PASS) {
            transporter = nodemailer.createTransport({
                host: process.env.SMTP_HOST,
                port: parseInt(process.env.SMTP_PORT, 10),
                secure: false,
                auth: {
                    user: process.env.SMTP_USER,
                    pass: process.env.SMTP_PASS,
                },
            });
        } else {
            // Create Ethereal test account
            const testAccount = await nodemailer.createTestAccount();
            transporter = nodemailer.createTransport({
                host: 'smtp.ethereal.email',
                port: 587,
                secure: false,
                auth: {
                    user: testAccount.user,
                    pass: testAccount.pass,
                },
            });
            logger.info(`📧 Ethereal email account: ${testAccount.user}`);
        }
    }
    return transporter;
}

/**
 * Sends a reservation confirmation email to the user.
 * Generates an HTML email body with reservation details.
 * Logs the preview URL for testing purposes (Ethereal).
 */
async function sendReservationConfirmation(user, reservation, vehicle) {
    try {
        const transport = await getTransporter();
        const info = await transport.sendMail({
            from: `"DriveVerse" <${process.env.SMTP_USER || 'noreply@driveverse.com'}>`,
            to: user.email,
            subject: `Reservation Confirmed - ${vehicle.brand} ${vehicle.model}`,
            html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #1a1a2e; color: #eee; padding: 30px; border-radius: 12px;">
          <h1 style="color: #6c63ff; text-align: center;">🚗 DriveVerse</h1>
          <h2 style="color: #fff;">Reservation Confirmed!</h2>
          <p>Dear ${user.firstName},</p>
          <p>Your reservation has been confirmed. Here are the details:</p>
          <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
            <tr><td style="padding: 8px; color: #aaa;">Vehicle</td><td style="padding: 8px; color: #fff;">${vehicle.brand} ${vehicle.model} (${vehicle.year})</td></tr>
            <tr><td style="padding: 8px; color: #aaa;">Category</td><td style="padding: 8px; color: #fff;">${vehicle.category}</td></tr>
            <tr><td style="padding: 8px; color: #aaa;">Start Date</td><td style="padding: 8px; color: #fff;">${formatDate(reservation.startDate)}</td></tr>
            <tr><td style="padding: 8px; color: #aaa;">End Date</td><td style="padding: 8px; color: #fff;">${formatDate(reservation.endDate)}</td></tr>
            <tr><td style="padding: 8px; color: #aaa;">Total Price</td><td style="padding: 8px; color: #6c63ff; font-weight: bold;">${formatCurrency(reservation.totalPrice)}</td></tr>
          </table>
          <p style="color: #aaa; font-size: 12px; margin-top: 30px; text-align: center;">DriveVerse - Drive Your Way</p>
        </div>
      `,
        });

        const previewUrl = nodemailer.getTestMessageUrl(info);
        if (previewUrl) {
            logger.info(`📧 Email preview: ${previewUrl}`);
        }
        return { success: true, previewUrl };
    } catch (error) {
        logger.error('Email send error:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Sends a reservation cancellation notification email to the user.
 * Includes details about the refund amount and any penalties applied.
 */
async function sendCancellationNotification(user, reservation, vehicle, refundInfo) {
    try {
        const transport = await getTransporter();
        const info = await transport.sendMail({
            from: `"DriveVerse" <${process.env.SMTP_USER || 'noreply@driveverse.com'}>`,
            to: user.email,
            subject: `Reservation Cancelled - ${vehicle.brand} ${vehicle.model}`,
            html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #1a1a2e; color: #eee; padding: 30px; border-radius: 12px;">
          <h1 style="color: #6c63ff; text-align: center;">🚗 DriveVerse</h1>
          <h2 style="color: #ff6b6b;">Reservation Cancelled</h2>
          <p>Dear ${user.firstName},</p>
          <p>Your reservation has been cancelled. Here are the refund details:</p>
          <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
            <tr><td style="padding: 8px; color: #aaa;">Vehicle</td><td style="padding: 8px; color: #fff;">${vehicle.brand} ${vehicle.model}</td></tr>
            <tr><td style="padding: 8px; color: #aaa;">Original Price</td><td style="padding: 8px; color: #fff;">${formatCurrency(reservation.totalPrice)}</td></tr>
            <tr><td style="padding: 8px; color: #aaa;">Penalty</td><td style="padding: 8px; color: #ff6b6b;">${formatCurrency(refundInfo.penaltyAmount)}</td></tr>
            <tr><td style="padding: 8px; color: #aaa;">Refund Amount</td><td style="padding: 8px; color: #4ecdc4; font-weight: bold;">${formatCurrency(refundInfo.refundAmount)}</td></tr>
          </table>
          <p>${refundInfo.message}</p>
          <p style="color: #aaa; font-size: 12px; margin-top: 30px; text-align: center;">DriveVerse - Drive Your Way</p>
        </div>
      `,
        });

        const previewUrl = nodemailer.getTestMessageUrl(info);
        if (previewUrl) {
            logger.info(`📧 Cancellation email preview: ${previewUrl}`);
        }
        return { success: true, previewUrl };
    } catch (error) {
        logger.error('Email send error:', error);
        return { success: false, error: error.message };
    }
}

module.exports = { sendReservationConfirmation, sendCancellationNotification };

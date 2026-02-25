const express = require('express');
const router = express.Router();
const reservationController = require('../controllers/reservationController');
const { isAuthenticated, isProfileComplete } = require('../middlewares/auth');

/** Middleware: Require authentication and complete profile for all reservation routes */
router.use(isAuthenticated, isProfileComplete);

/** List User Reservations */
router.get('/', reservationController.listReservations);
/** Create New Reservation: Show form and handle submission */
router.get('/new/:vehicleId', reservationController.showCreateForm);
router.post('/', reservationController.createReservation);
/** View Reservation Details */
router.get('/:id', reservationController.showReservation);

/** Cancel Reservation */
router.post('/:id/cancel', reservationController.cancelReservation);

module.exports = router;

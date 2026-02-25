const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { isAuthenticated, isAdmin } = require('../middlewares/auth');
const { validate } = require('../middlewares/validation');
const upload = require('../config/upload');

/** Middleware: Protects all admin routes, ensuring only authenticated admins can access */
router.use(isAuthenticated, isAdmin);

/** Admin Dashboard: Overview of key metrics and recent activities */
router.get('/dashboard', adminController.dashboard);

/** Vehicle Management: List, create, update, and manage vehicle status */
router.get('/vehicles', adminController.listVehicles);
router.get('/vehicles/new', adminController.showVehicleForm);
router.get('/vehicles/:id/edit', adminController.showEditVehicleForm);
router.post('/vehicles', upload.single('image'), validate('vehicle'), adminController.createVehicle);
router.post('/vehicles/:id', upload.single('image'), validate('vehicle'), adminController.updateVehicle);
/** Toggle vehicle active status */
router.post('/vehicles/:id/toggle-status', adminController.toggleVehicleStatus);
/** Soft delete vehicle */
router.post('/vehicles/:id/delete', adminController.deleteVehicle);

/** Reservation Management: View all reservations and handle cancellations */
router.get('/reservations', adminController.listReservations);
router.post('/reservations/:id/cancel', adminController.cancelReservation);

/** System Logs: View and filter system-wide activity logs */
router.get('/logs', adminController.showLogs);

module.exports = router;

const express = require('express');
const router = express.Router();
const vehicleController = require('../controllers/vehicleController');

/** List all vehicles with optional filtering */
router.get('/', vehicleController.listVehicles);
/** View specific vehicle details */
router.get('/:id', vehicleController.showVehicle);

module.exports = router;

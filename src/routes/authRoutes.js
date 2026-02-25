const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { validate } = require('../middlewares/validation');
const { isAuthenticated } = require('../middlewares/auth');

/** User Registration: Show form and handle submission */
router.get('/register', authController.showRegister);
router.post('/register', validate('register'), authController.register);
/** User Login: Show form and handle submission */
router.get('/login', authController.showLogin);
router.post('/login', validate('login'), authController.login);
/** User Logout */
router.get('/logout', authController.logout);
/** User Profile: View and update profile information */
router.get('/profile', isAuthenticated, authController.showProfile);
router.post('/profile', isAuthenticated, validate('profile'), authController.updateProfile);

/** Balance Management: Add or remove virtual balance */
router.post('/profile/balance', isAuthenticated, validate('balance'), authController.updateBalance);

module.exports = router;

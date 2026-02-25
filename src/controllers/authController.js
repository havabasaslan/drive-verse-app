const prisma = require('../config/database');
const bcrypt = require('bcryptjs');
const logger = require('../utils/logger');

// GET /auth/register
/**
 * Renders the registration page.
 * Redirects to home if the user is already logged in.
 */
exports.showRegister = (req, res) => {
    if (req.session.user) return res.redirect('/');
    res.render('auth/register', {
        title: 'Register',
        formData: req.session.formData || {},
    });
    delete req.session.formData;
};

// POST /auth/register
/**
 * Handles user registration.
 * Validates input, hashes password, and creates a new user.
 * Logs the user in upon successful registration.
 */
exports.register = async (req, res, next) => {
    try {
        const { email, password, firstName, lastName } = req.validatedBody;

        const existingUser = await prisma.user.findUnique({ where: { email } });
        if (existingUser) {
            req.session.flashMessage = { type: 'error', text: 'An account with this email already exists.' };
            req.session.formData = req.body;
            return res.redirect('/auth/register');
        }

        const hashedPassword = await bcrypt.hash(password, 12);
        const user = await prisma.user.create({
            data: { email, password: hashedPassword, firstName, lastName },
        });

        await prisma.systemLog.create({
            data: { level: 'info', message: `New user registered: ${email}`, userId: user.id, action: 'USER_REGISTER' },
        });

        req.session.user = {
            id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName,
            role: user.role, profileComplete: user.profileComplete, virtualBalance: user.virtualBalance,
        };
        req.session.flashMessage = { type: 'success', text: 'Registration successful! Please complete your profile.' };
        res.redirect('/auth/profile');
    } catch (error) {
        next(error);
    }
};

// GET /auth/login
/**
 * Renders the login page.
 * Redirects to home if the user is already logged in.
 */
exports.showLogin = (req, res) => {
    if (req.session.user) return res.redirect('/');
    res.render('auth/login', {
        title: 'Login',
        formData: req.session.formData || {},
    });
    delete req.session.formData;
};

// POST /auth/login
/**
 * Handles user login.
 * Verifies credentials and sets up the user session.
 * Redirects to the intended destination or dashboard upon success.
 */
exports.login = async (req, res, next) => {
    try {
        const { email, password } = req.validatedBody;

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) {
            req.session.flashMessage = { type: 'error', text: 'Invalid email or password.' };
            req.session.formData = { email };
            return res.redirect('/auth/login');
        }

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            req.session.flashMessage = { type: 'error', text: 'Invalid email or password.' };
            req.session.formData = { email };
            return res.redirect('/auth/login');
        }

        req.session.user = {
            id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName,
            role: user.role, profileComplete: user.profileComplete, virtualBalance: user.virtualBalance,
            birthDate: user.birthDate, licenseCategory: user.licenseCategory,
        };

        await prisma.systemLog.create({
            data: { level: 'info', message: `User logged in: ${email}`, userId: user.id, action: 'USER_LOGIN' },
        });

        const returnTo = req.session.returnTo || (user.role === 'ADMIN' ? '/admin/dashboard' : '/');
        delete req.session.returnTo;
        res.redirect(returnTo);
    } catch (error) {
        next(error);
    }
};

// GET /auth/logout
/**
 * Logs out the current user by destroying the session.
 */
exports.logout = (req, res) => {
    const email = req.session.user ? req.session.user.email : 'unknown';
    req.session.destroy((err) => {
        if (err) logger.error('Session destroy error:', err);
        res.redirect('/');
    });
};

// GET /auth/profile
/**
 * Retrieves and displays the current user's profile.
 */
exports.showProfile = async (req, res, next) => {
    try {
        const user = await prisma.user.findUnique({ where: { id: req.session.user.id } });
        res.render('auth/profile', { title: 'My Profile', user });
    } catch (error) {
        next(error);
    }
};

// POST /auth/profile
/**
 * Updates the user's profile information.
 * Updates fields like name, birth date, and license category.
 */
exports.updateProfile = async (req, res, next) => {
    try {
        const { firstName, lastName, birthDate, licenseCategory } = req.validatedBody;

        const user = await prisma.user.update({
            where: { id: req.session.user.id },
            data: {
                firstName, lastName,
                birthDate: new Date(birthDate),
                licenseCategory,
                profileComplete: true,
            },
        });

        req.session.user = {
            ...req.session.user,
            firstName: user.firstName, lastName: user.lastName,
            profileComplete: true, birthDate: user.birthDate,
            licenseCategory: user.licenseCategory, virtualBalance: user.virtualBalance,
        };

        req.session.flashMessage = { type: 'success', text: 'Profile updated successfully!' };
        res.redirect('/auth/profile');
    } catch (error) {
        next(error);
    }
};

// POST /auth/profile/balance
/**
 * Updates the user's virtual balance.
 * Supports adding or removing funds and logs the transaction.
 */
exports.updateBalance = async (req, res, next) => {
    try {
        const { amount, action } = req.validatedBody;
        const userId = req.session.user.id;
        const value = parseFloat(amount);

        const user = await prisma.user.findUnique({ where: { id: userId } });
        let newBalance = user.virtualBalance;

        if (action === 'add') {
            newBalance += value;
        } else if (action === 'remove') {
            if (user.virtualBalance < value) {
                req.session.flashMessage = { type: 'error', text: 'Insufficient balance.' };
                return res.redirect('/auth/profile');
            }
            newBalance -= value;
        }

        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: { virtualBalance: newBalance },
        });

        // Log transaction
        await prisma.systemLog.create({
            data: {
                level: 'info',
                message: `Balance update: ${action.toUpperCase()} $${value}. New Balance: $${newBalance}`,
                userId,
                action: action === 'add' ? 'BALANCE_ADD' : 'BALANCE_REMOVE',
                metadata: { amount: value, oldBalance: user.virtualBalance, newBalance },
            },
        });

        // Update session
        req.session.user.virtualBalance = updatedUser.virtualBalance;

        req.session.flashMessage = {
            type: 'success',
            text: `Successfully ${action === 'add' ? 'added' : 'removed'} $${value}. New Balance: $${newBalance}`
        };
        res.redirect('/auth/profile');
    } catch (error) {
        next(error);
    }
};

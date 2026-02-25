const Joi = require('joi');

const schemas = {
    register: Joi.object({
        email: Joi.string().email().required().messages({
            'string.email': 'Please enter a valid email address',
            'any.required': 'Email is required',
        }),
        password: Joi.string().min(6).required().messages({
            'string.min': 'Password must be at least 6 characters',
            'any.required': 'Password is required',
        }),
        confirmPassword: Joi.string().valid(Joi.ref('password')).required().messages({
            'any.only': 'Passwords do not match',
            'any.required': 'Please confirm your password',
        }),
        firstName: Joi.string().min(2).max(50).required().messages({
            'string.min': 'First name must be at least 2 characters',
            'any.required': 'First name is required',
        }),
        lastName: Joi.string().min(2).max(50).required().messages({
            'string.min': 'Last name must be at least 2 characters',
            'any.required': 'Last name is required',
        }),
    }),

    login: Joi.object({
        email: Joi.string().email().required().messages({
            'string.email': 'Please enter a valid email address',
            'any.required': 'Email is required',
        }),
        password: Joi.string().required().messages({
            'any.required': 'Password is required',
        }),
    }),

    profile: Joi.object({
        firstName: Joi.string().min(2).max(50).required(),
        lastName: Joi.string().min(2).max(50).required(),
        birthDate: Joi.date().max('now').required().messages({
            'date.max': 'Birth date cannot be in the future',
            'any.required': 'Birth date is required',
        }),
        licenseCategory: Joi.string().valid('B', 'BE', 'C', 'D').required().messages({
            'any.only': 'Please select a valid license category',
            'any.required': 'License category is required',
        }),
    }),

    reservation: Joi.object({
        vehicleId: Joi.string().uuid().required(),
        startDate: Joi.date().required().messages({
            'any.required': 'Start date & time is required',
        }),
        endDate: Joi.date().greater(Joi.ref('startDate')).required().messages({
            'date.greater': 'End date must be after start date',
            'any.required': 'End date & time is required',
        }),
    }),

    payment: Joi.object({
        cardNumber: Joi.string().creditCard().required().messages({
            'string.creditCard': 'Please enter a valid card number',
            'any.required': 'Card number is required',
        }),
        cardHolder: Joi.string().min(2).required(),
        expiryMonth: Joi.number().min(1).max(12).required(),
        expiryYear: Joi.number().min(new Date().getFullYear()).required(),
        cvv: Joi.string().pattern(/^\d{3,4}$/).required().messages({
            'string.pattern.base': 'CVV must be 3 or 4 digits',
        }),
    }),

    vehicle: Joi.object({
        brand: Joi.string().min(2).max(50).required(),
        model: Joi.string().min(1).max(50).required(),
        year: Joi.number().min(2000).max(2030).required(),
        transmission: Joi.string().valid('MANUAL', 'AUTOMATIC').required(),
        category: Joi.string().valid('ECONOMY', 'COMFORT', 'LUXURY', 'SPORT', 'SUV').required(),
        dailyRate: Joi.number().min(1).required(),
        plateNumber: Joi.string().min(2).max(20).required(),
        requiredLicense: Joi.string().valid('B', 'BE', 'C', 'D').required().messages({
            'any.only': 'Please select a valid license category',
            'any.required': 'Required license is required',
        }),
        minAge: Joi.number().min(18).max(99).required().messages({
            'number.min': 'Minimum age must be at least 18',
            'any.required': 'Minimum age is required',
        }),
    }),

    balance: Joi.object({
        amount: Joi.number().min(1).required().messages({
            'number.min': 'Amount must be at least 1',
            'any.required': 'Amount is required',
        }),
        action: Joi.string().valid('add', 'remove').required().messages({
            'any.only': 'Invalid action',
            'any.required': 'Action is required',
        }),
    }),
};

/**
 * Middleware factory for validating request bodies using Joi schemas.
 * Returns a middleware function that checks the request body against the specified schema.
 * If validation fails, redirects back with flash messages.
 * If validation succeeds, attaches the validated body to the request object.
 */
function validate(schemaName) {
    return (req, res, next) => {
        const schema = schemas[schemaName];
        if (!schema) return next();

        const { error, value } = schema.validate(req.body, { abortEarly: false, stripUnknown: true });
        if (error) {
            const errors = error.details.map((d) => d.message);
            req.session.flashMessage = { type: 'error', text: errors.join(', ') };
            req.session.formData = req.body;
            return res.redirect('back');
        }

        req.validatedBody = value;
        next();
    };
}

module.exports = { validate, schemas };

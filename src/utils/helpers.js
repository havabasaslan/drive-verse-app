/**
 * Calculate age from birth date.
 * Returns the age in years.
 */
function calculateAge(birthDate) {
    const today = new Date();
    const birth = new Date(birthDate);
    let age = today.getFullYear() - birth.getFullYear();
    const monthDiff = today.getMonth() - birth.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
        age--;
    }
    return age;
}

/**
 * Calculate hours between two dates.
 * Returns the difference in hours (floating point).
 */
function calculateHoursBetween(startDate, endDate) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    return (end - start) / (1000 * 60 * 60);
}

/**
 * Calculate price from hours and daily rate.
 * Always rounds UP to full days — any partial day counts as a full day.
 * E.g. 1 day 2 hours = 2 days charge, 2 days 30 min = 3 days charge.
 */
function calculatePriceFromHours(hours, dailyRate) {
    const days = Math.ceil(hours / 24);
    return Math.round(days * dailyRate * 100) / 100;
}

/**
 * Legacy: calculate full days between two dates.
 */
function calculateDaysBetween(startDate, endDate) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const diffTime = Math.abs(end - start);
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

/**
 * Formats a number as USD currency.
 */
function formatCurrency(amount) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
    }).format(amount);
}

/**
 * Formats a date string into a readable date format.
 * Example: January 1, 2023
 */
function formatDate(date) {
    return new Date(date).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
    });
}

/**
 * Formats a date string into a readable date and time format.
 * Example: Jan 1, 2023, 12:00 PM
 */
function formatDateTime(date) {
    return new Date(date).toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

module.exports = {
    calculateAge,
    calculateHoursBetween,
    calculatePriceFromHours,
    calculateDaysBetween,
    formatCurrency,
    formatDate,
    formatDateTime,
};

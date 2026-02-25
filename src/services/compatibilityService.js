const { calculateAge } = require('../utils/helpers');

// License hierarchy: BE > B
const LICENSE_HIERARCHY = {
    'B': 0,
    'BE': 1,
};

/**
 * Check if user's license meets the vehicle's required license.
 * A higher license category includes lower ones (BE >= B).
 */
/**
 * Check if user's license meets the vehicle's required license.
 * A higher license category includes lower ones (e.g., BE covers B).
 * Returns eligibility status and a message if ineligible.
 */
function checkLicenseEligibility(userLicense, requiredLicense) {
    const userLevel = LICENSE_HIERARCHY[userLicense];
    const requiredLevel = LICENSE_HIERARCHY[requiredLicense];

    if (userLevel === undefined || requiredLevel === undefined) {
        return { eligible: false, message: 'Invalid license category.' };
    }

    const eligible = userLevel >= requiredLevel;
    return {
        eligible,
        message: !eligible
            ? `License category ${userLicense} is not sufficient. This vehicle requires at least ${requiredLicense} license.`
            : null,
    };
}

/**
 * Check if user meets the vehicle's minimum age requirement.
 */
/**
 * Check if user meets the vehicle's minimum age requirement.
 * Calculates age from birth date and compares with minimum age.
 * Returns eligibility status, current age, and a message if ineligible.
 */
function checkAgeEligibility(birthDate, minAge) {
    const age = calculateAge(birthDate);
    return {
        eligible: age >= minAge,
        age,
        minAge,
        message: age < minAge
            ? `You must be at least ${minAge} years old to rent this vehicle. Your age: ${age}`
            : null,
    };
}

/**
 * Check full eligibility against a specific vehicle's requirements.
 * vehicle must have `requiredLicense` and `minAge` fields.
 */
/**
 * Check full eligibility (both age and license) against a specific vehicle's requirements.
 * Validates existence of user profile data first.
 * Returns combined eligibility status and a list of reasons for ineligibility.
 */
function checkFullEligibility(user, vehicle) {
    if (!user.birthDate || !user.licenseCategory) {
        return {
            eligible: false,
            reasons: ['Please complete your profile (birth date and license category) before booking.'],
        };
    }

    const ageCheck = checkAgeEligibility(user.birthDate, vehicle.minAge);
    const licenseCheck = checkLicenseEligibility(user.licenseCategory, vehicle.requiredLicense);

    return {
        eligible: ageCheck.eligible && licenseCheck.eligible,
        reasons: [ageCheck.message, licenseCheck.message].filter(Boolean),
    };
}

/**
 * Annotate vehicles with eligibility info instead of filtering them out.
 * Each vehicle gets `eligible` (boolean) and `eligibilityReasons` (array of strings).
 */
/**
 * Annotates a list of vehicles with eligibility information for the current user.
 * Adds `eligible` boolean and `eligibilityReasons` array to each vehicle object.
 * Does not filter out ineligible vehicles; just marks them.
 */
function annotateVehicleEligibility(vehicles, user) {
    if (!user || !user.profileComplete || !user.birthDate || !user.licenseCategory) {
        return vehicles.map((v) => ({ ...v, eligible: true, eligibilityReasons: [] }));
    }

    return vehicles.map((vehicle) => {
        const result = checkFullEligibility(user, vehicle);
        return { ...vehicle, eligible: result.eligible, eligibilityReasons: result.reasons };
    });
}

module.exports = {
    checkAgeEligibility,
    checkLicenseEligibility,
    checkFullEligibility,
    annotateVehicleEligibility,
    LICENSE_HIERARCHY,
};

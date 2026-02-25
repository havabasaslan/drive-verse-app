const prisma = require("../config/database");

/**
 * Performs a Luhn algorithm check to validate the credit card number checksum.
 * Returns true if the number is valid, false otherwise.
 */
function luhnCheck(cardNumber) {
  const digits = cardNumber.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;

  let sum = 0;
  let isEven = false;

  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = parseInt(digits[i], 10);
    if (isEven) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    isEven = !isEven;
  }

  return sum % 10 === 0;
}

/**
 * Validates the format and checksum of a credit card number.
 * Removes spaces and non-numeric characters before validation.
 * Returns an object indicating validity and the last four digits.
 */
function validateCardNumber(cardNumber) {
  const cleanNumber = cardNumber.replace(/\s/g, "");
  if (!luhnCheck(cleanNumber)) {
    return {
      valid: false,
      message: "Invalid card number. Please check and try again.",
    };
  }
  return { valid: true, lastFour: cleanNumber.slice(-4) };
}

/**
 * Processes a payment transaction using the user's virtual balance.
 * Checks for sufficient funds and validating card details (simulation).
 * Deducts the amount from the user's virtual balance upon success.
 */
async function processPayment(userId, amount, cardDetails) {
  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user) throw new Error("User not found");
  if (user.virtualBalance < amount) {
    return {
      success: false,
      message: `Insufficient balance. Your balance: $${user.virtualBalance.toFixed(2)}, Required: $${amount.toFixed(2)}`,
    };
  }

  const cardValidation = validateCardNumber(cardDetails.cardNumber);
  if (!cardValidation.valid) {
    return { success: false, message: cardValidation.message };
  }

  // Deduct from virtual balance
  await prisma.user.update({
    where: { id: userId },
    data: { virtualBalance: { decrement: amount } },
  });

  return {
    success: true,
    cardLastFour: cardValidation.lastFour,
    message: "Payment processed successfully.",
  };
}

/**
 * Processes a refund by incrementing the user's virtual balance.
 */
async function processRefund(userId, amount) {
  await prisma.user.update({
    where: { id: userId },
    data: { virtualBalance: { increment: amount } },
  });
  return {
    success: true,
    message: `$${amount.toFixed(2)} refunded to your virtual balance.`,
  };
}

module.exports = {
  luhnCheck,
  validateCardNumber,
  processPayment,
  processRefund,
};

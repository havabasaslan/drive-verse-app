// Import the PrismaClient constructor from the @prisma/client package
const { PrismaClient } = require('@prisma/client');

// Initialize a new Prisma Client instance
// The 'log' option configures logging levels based on the environment:
// - In 'development', it logs queries, errors, and warnings for better debugging.
// - In other environments (like production), it only logs errors to reduce noise.
const prisma = new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
});

// Export the initialized Prisma Client instance for use in other parts of the application
module.exports = prisma;

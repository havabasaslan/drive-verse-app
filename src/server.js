require('dotenv').config();
const createApp = require('./app');
const logger = require('./utils/logger');

const PORT = process.env.PORT || 3000;

/**
 * Starts the HTTP server.
 * Initializes the app and listens on the configured port.
 * Logs a success message or exits if an error occurs.
 */
async function start() {
    try {
        const app = await createApp();
        app.listen(PORT, () => {
            logger.info(`🚀 DriveVerse server running on http://localhost:${PORT}`);
            console.log(`\n🚀 DriveVerse server running on http://localhost:${PORT}\n`);
        });
    } catch (error) {
        logger.error('Failed to start server:', error);
        process.exit(1);
    }
}

start();

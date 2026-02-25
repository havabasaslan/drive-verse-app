const { createClient } = require('redis');

let redisClient = null;

/**
 * Initializes and returns a singleton Redis client instance.
 * If the client is already connected, it returns the existing instance.
 * Handles connection errors and logs successful connection.
 */
async function getRedisClient() {
    if (!redisClient) {
        redisClient = createClient({
            url: process.env.REDIS_URL || 'redis://localhost:6379',
        });

        redisClient.on('error', (err) => {
            console.error('Redis Client Error:', err.message);
        });

        redisClient.on('connect', () => {
            console.log('✅ Redis connected');
        });

        await redisClient.connect();
    }
    return redisClient;
}

module.exports = { getRedisClient };

const { getRedisClient } = require('../config/redis');
const logger = require('../utils/logger');

const CACHE_TTL = 300; // 5 minutes

/**
 * Retrieves data from the Redis cache using the provided key.
 * Parses the stored string data back into JSON format.
 * Returns null if the data is not found or an error occurs.
 */
async function getCachedData(key) {
    try {
        const client = await getRedisClient();
        const data = await client.get(key);
        return data ? JSON.parse(data) : null;
    } catch (error) {
        logger.error('Redis get error:', error);
        return null;
    }
}

/**
 * Stores data in the Redis cache with a specified key and Time-To-Live (TTL).
 * Serializes the data to a JSON string before storing.
 * Default TTL is 5 minutes (300 seconds).
 */
async function setCachedData(key, data, ttl = CACHE_TTL) {
    try {
        const client = await getRedisClient();
        await client.setEx(key, ttl, JSON.stringify(data));
    } catch (error) {
        logger.error('Redis set error:', error);
    }
}

/**
 * Invalidates (deletes) cache entries matching a specific pattern.
 * Uses Redis SCAN (via keys method here) to find and delete matching keys.
 */
async function invalidateCache(pattern) {
    try {
        const client = await getRedisClient();
        const keys = await client.keys(pattern);
        if (keys.length > 0) {
            await client.del(keys);
        }
    } catch (error) {
        logger.error('Redis invalidate error:', error);
    }
}

module.exports = { getCachedData, setCachedData, invalidateCache };

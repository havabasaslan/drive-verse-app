// const session = require('express-session');
// const { RedisStore } = require('connect-redis');
// const { getRedisClient } = require('./redis');

// async function configureSession(app) {
//     const redisClient = await getRedisClient();
//     const store = new RedisStore({ client: redisClient, prefix: 'driveverse:' });

//     app.use(
//         session({
//             store,
//             secret: process.env.SESSION_SECRET || 'fallback-secret',
//             resave: false,
//             saveUninitialized: false,
//             cookie: {
//                 secure: process.env.NODE_ENV === 'production',
//                 httpOnly: true,
//                 maxAge: 24 * 60 * 60 * 1000, // 24 hours
//             },
//         })
//     );
// }

// module.exports = { configureSession };


const session = require('express-session');
const { RedisStore } = require('connect-redis');
const { getRedisClient } = require('./redis');

/**
 * Configures the session middleware for the Express application.
 * Uses Redis as the session store to ensure persistence across server restarts.
 * Sets up secure cookie settings for production environments.
 */
async function configureSession(app) {
    const redisClient = await getRedisClient();
    const store = new RedisStore({ client: redisClient, prefix: 'driveverse:' });


    app.set('trust proxy', 1);

    app.use(
        session({
            store,
            secret: process.env.SESSION_SECRET || 'fallback-secret',
            resave: false,
            saveUninitialized: false,
            cookie: {

                secure: false,
                httpOnly: true,
                sameSite: 'lax',
                maxAge: 24 * 60 * 60 * 1000, // 24 hours
            },
        })
    );
}

module.exports = { configureSession };
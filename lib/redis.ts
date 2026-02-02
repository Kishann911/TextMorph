import Redis from 'ioredis';

// Check if we should use in-memory queue
const USE_MEMORY_QUEUE = process.env.USE_MEMORY_QUEUE === 'true' ||
    !process.env.REDIS_URL;

const redis = USE_MEMORY_QUEUE ? null : new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: 3,
});

if (USE_MEMORY_QUEUE) {
    console.log('[Redis] Using in-memory mode (development)');
}

export default redis;

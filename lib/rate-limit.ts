import redisClient from './queue';

// Distributed Rate Limiter using Redis INCR and EXPIRE
export async function isRateLimited(
    key: string,
    limit: number = 30,
    windowSeconds: number = 60
): Promise<boolean> {
    if (!redisClient) return false; // Fail open if no redis

    const fullKey = `ratelimit:${key}`;

    try {
        const current = await redisClient.incr(fullKey);

        if (current === 1) {
            await redisClient.expire(fullKey, windowSeconds);
        }

        return current > limit;
    } catch (error) {
        console.error('Rate limit check failed:', error);
        return false; // Fail open
    }
}

import { EventEmitter } from 'events';
import redis from './redis';

// Local event emitter for single-instance development
const localEmitter = new EventEmitter();

// Channel for Redis Pub/Sub
const JOB_STATUS_CHANNEL = 'job:status:updates';

// Subscriber client for Redis
const subscriber = redis ? redis.duplicate() : null;

if (subscriber) {
    subscriber.subscribe(JOB_STATUS_CHANNEL, (err) => {
        if (err) {
            console.error('[Events] Failed to subscribe to Redis channel:', err);
        } else {
            console.log('[Events] Subscribed to Redis job status updates');
        }
    });

    subscriber.on('message', (channel, message) => {
        if (channel === JOB_STATUS_CHANNEL) {
            const data = JSON.parse(message);
            localEmitter.emit(`job:${data.jobId}`, data);
        }
    });
}

/**
 * Publish a job status update
 */
export async function publishJobUpdate(jobId: string, status: string, payload: any = {}) {
    const data = { jobId, status, ...payload, timestamp: Date.now() };

    // Always emit locally for this instance
    localEmitter.emit(`job:${jobId}`, data);

    // Publish to Redis for other instances
    if (redis) {
        await redis.publish(JOB_STATUS_CHANNEL, JSON.stringify(data));
    }
}

/**
 * Subscribe to a specific job's updates
 */
export function subscribeToJob(jobId: string, callback: (data: any) => void) {
    const eventName = `job:${jobId}`;
    localEmitter.on(eventName, callback);

    // Return unsubscribe function
    return () => {
        localEmitter.off(eventName, callback);
    };
}

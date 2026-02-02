import { publishJobUpdate } from './events';
import redis from './redis';

// Check if we should use in-memory queue
const USE_MEMORY_QUEUE = process.env.USE_MEMORY_QUEUE === 'true' ||
    !process.env.REDIS_URL;

// In-memory storage for development
const memoryJobs = new Map<string, Job>();
const memoryQueue: string[] = [];

export enum JobStatus {
    PENDING = 'pending',
    PROCESSING = 'processing',
    COMPLETED = 'completed',
    FAILED = 'failed',
}

export interface Job {
    id: string;
    imageId: string;
    imageKey: string;
    boxId: string | any;
    newText: string;
    options?: {
        fontOverride?: string;
        size?: number;
        colorFix?: boolean;
    };
    status: JobStatus;
    resultUrl?: string;
    resultKey?: string;
    error?: string;
    createdAt: number;
    updatedAt: number;
}

const JOB_PREFIX = 'job:';
const QUEUE_KEY = 'jobs:queue';
const PROCESSING_KEY = 'jobs:processing';
const JOB_TIMEOUT = 300; // 5 minutes visibility timeout
const JOB_EXPIRY = 86400; // 24 hours

if (USE_MEMORY_QUEUE) {
    console.log('[Queue] Using in-memory queue (development mode)');
}

/**
 * Create a new job and add it to the queue
 */
export async function createJob(jobData: Omit<Job, 'id' | 'status' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const jobId = `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;

    const job: Job = {
        ...jobData,
        id: jobId,
        status: JobStatus.PENDING,
        createdAt: Date.now(),
        updatedAt: Date.now(),
    };

    if (USE_MEMORY_QUEUE) {
        // In-memory storage
        memoryJobs.set(jobId, job);
        memoryQueue.push(jobId);
    } else {
        // Store job data in Redis
        await redis!.setex(
            `${JOB_PREFIX}${jobId}`,
            JOB_EXPIRY,
            JSON.stringify(job)
        );

        // Add to queue
        await redis!.rpush(QUEUE_KEY, jobId);
    }

    return jobId;
}

/**
 * Get job by ID
 */
export async function getJob(jobId: string): Promise<Job | null> {
    if (USE_MEMORY_QUEUE) {
        return memoryJobs.get(jobId) || null;
    } else {
        const data = await redis!.get(`${JOB_PREFIX}${jobId}`);
        if (!data) return null;
        return JSON.parse(data);
    }
}

/**
 * Update job status and data
 */
export async function updateJob(jobId: string, updates: Partial<Job>): Promise<void> {
    const job = await getJob(jobId);
    if (!job) throw new Error(`Job ${jobId} not found`);

    const updatedJob: Job = {
        ...job,
        ...updates,
        updatedAt: Date.now(),
    };

    if (USE_MEMORY_QUEUE) {
        memoryJobs.set(jobId, updatedJob);
    } else {
        await redis!.setex(
            `${JOB_PREFIX}${jobId}`,
            JOB_EXPIRY,
            JSON.stringify(updatedJob)
        );
    }

    // Publish update for real-time subscribers
    if (updates.status || updates.resultUrl || updates.error) {
        await publishJobUpdate(jobId, updatedJob.status, {
            resultUrl: updatedJob.resultUrl,
            error: updatedJob.error
        });
    }
}

/**
 * Get next job from queue (for worker)
 */
export async function getNextJob(): Promise<Job | null> {
    if (USE_MEMORY_QUEUE) {
        const jobId = memoryQueue.shift();
        if (!jobId) return null;

        const job = memoryJobs.get(jobId);
        if (!job) return null;

        // Mark as processing
        await updateJob(jobId, { status: JobStatus.PROCESSING });

        return job;
    } else {
        // Use RPOPLPUSH for atomic transfer to processing queue
        const jobId = await redis!.rpoplpush(QUEUE_KEY, PROCESSING_KEY);
        if (!jobId) return null;

        const job = await getJob(jobId);
        if (!job) {
            // Cleanup orphaned processing entry
            await redis!.lrem(PROCESSING_KEY, 1, jobId);
            return null;
        }

        // Mark as processing with timestamp
        await updateJob(jobId, {
            status: JobStatus.PROCESSING,
            updatedAt: Date.now()
        });

        return job;
    }
}

/**
 * Handle stale jobs that stayed in processing too long
 */
export async function verifyQueueHealth(): Promise<void> {
    if (USE_MEMORY_QUEUE || !redis) return;

    const processingJobs = await redis.lrange(PROCESSING_KEY, 0, -1);
    const now = Date.now();

    for (const jobId of processingJobs) {
        const job = await getJob(jobId);
        if (!job || (now - job.updatedAt > JOB_TIMEOUT * 1000)) {
            console.log(`[Queue] Recovering stale job: ${jobId}`);
            // Move back to main queue or mark failed
            await redis.lrem(PROCESSING_KEY, 1, jobId);
            if (job && job.status === JobStatus.PROCESSING) {
                await redis.lpush(QUEUE_KEY, jobId);
                await updateJob(jobId, { status: JobStatus.PENDING });
            }
        }
    }
}

/**
 * Mark job as completed
 */
export async function completeJob(jobId: string, resultUrl: string, resultKey: string): Promise<void> {
    await updateJob(jobId, {
        status: JobStatus.COMPLETED,
        resultUrl,
        resultKey,
    });

    if (redis) {
        await redis.lrem(PROCESSING_KEY, 1, jobId);
    }
}

/**
 * Mark job as failed
 */
export async function failJob(jobId: string, error: string): Promise<void> {
    await updateJob(jobId, {
        status: JobStatus.FAILED,
        error,
    });
}

export default redis;


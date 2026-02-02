import { createLogger } from '../logger';
import redis from '../queue';

const logger = createLogger('analytics-service');

export interface UsageMetric {
    jobId: string;
    duration: number;
    boxCount: number;
    status: 'success' | 'failure';
    timestamp: number;
}

class AnalyticsService {
    private readonly METRICS_KEY = 'analytics:usage:v1';

    /**
     * Record a completed job metric
     */
    async trackJobExecution(metric: UsageMetric) {
        if (!redis) return;

        try {
            await redis.lpush(this.METRICS_KEY, JSON.stringify(metric));
            await redis.ltrim(this.METRICS_KEY, 0, 9999); // Keep last 10k records

            logger.info('Tracked job execution', { jobId: metric.jobId, duration: metric.duration });
        } catch (err) {
            logger.error('Failed to track analytics', { error: err });
        }
    }

    /**
     * Get aggregate statistics for reporting
     */
    async getSummary() {
        if (!redis) return null;

        const raw = await redis.lrange(this.METRICS_KEY, 0, -1);
        const metrics: UsageMetric[] = raw.map((r: string) => JSON.parse(r));

        if (metrics.length === 0) return null;

        const total = metrics.length;
        const successes = metrics.filter(m => m.status === 'success').length;
        const avgDuration = metrics.reduce((acc, m) => acc + m.duration, 0) / total;

        return {
            totalJobs: total,
            successRate: (successes / total) * 100,
            averageProcessingTime: avgDuration,
            throughput: total / ((Date.now() - metrics[total - 1].timestamp) / 3600000) // per hour
        };
    }
}

export const analyticsService = new AnalyticsService();

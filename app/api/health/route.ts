import { NextResponse } from 'next/server';
import os from 'os';
import redis from '@/lib/redis';

export async function GET() {
    const startTime = Date.now();
    try {
        const services: Record<string, any> = {
            api: 'running',
            uptime: Math.floor(process.uptime()),
            timestamp: new Date().toISOString(),
        };

        let isHealthy = true;

        // 1. Redis Check
        try {
            if (redis) {
                await redis.ping();
                services.redis = { status: 'healthy', mode: 'persistent' };
            } else {
                services.redis = { status: 'degraded', mode: 'in-memory', warning: 'Persistent storage not configured' };
            }
        } catch (e) {
            services.redis = { status: 'unhealthy', error: (e as Error).message };
            isHealthy = false;
        }

        // 2. System Metrics
        services.system = {
            memoryUsage: `${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB`,
            freeMemory: `${Math.round(os.freemem() / 1024 / 1024)}MB`,
            cpus: os.cpus().length,
            loadAvg: os.loadavg(),
        };

        const responseTime = Date.now() - startTime;

        return NextResponse.json({
            status: isHealthy ? 'healthy' : 'degraded',
            responseTime: `${responseTime}ms`,
            ...services
        }, {
            status: isHealthy ? 200 : 503
        });
    } catch (error) {
        return NextResponse.json(
            {
                status: 'unhealthy',
                error: (error as Error).message,
                timestamp: new Date().toISOString()
            },
            { status: 500 }
        );
    }
}

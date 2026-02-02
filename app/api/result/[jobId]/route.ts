import { NextRequest, NextResponse } from 'next/server';
import { getJob } from '@/lib/queue';
import { createLogger } from '@/lib/logger';

const logger = createLogger('result-api');

export async function GET(
    _request: NextRequest,
    { params }: { params: { jobId: string } }
) {
    try {
        const { jobId } = params;

        if (!jobId) {
            return NextResponse.json(
                { error: 'jobId is required' },
                { status: 400 }
            );
        }

        const job = await getJob(jobId);

        if (!job) {
            return NextResponse.json(
                { error: 'Job not found' },
                { status: 404 }
            );
        }

        // Return job status and result
        return NextResponse.json({
            success: true,
            status: job.status,
            jobId: job.id,
            createdAt: job.createdAt,
            updatedAt: job.updatedAt,
            ...(job.status === 'completed' && {
                imageUrl: job.resultUrl,
                resultKey: job.resultKey,
            }),
            ...(job.status === 'failed' && {
                error: job.error,
            }),
        });

    } catch (error) {
        logger.error('Job status error', { error: error instanceof Error ? error.message : 'Unknown error', jobId: params.jobId });
        return NextResponse.json(
            { error: 'Failed to get job status', details: (error as Error).message },
            { status: 500 }
        );
    }
}

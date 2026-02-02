import { NextRequest, NextResponse } from 'next/server';
import { createJob } from '@/lib/queue';
import { createLogger } from '@/lib/logger';

const logger = createLogger('edit-service');

export async function POST(request: NextRequest) {
    const requestId = request.headers.get('x-request-id') || `req-${Date.now()}`;
    logger.info('New edit request received', { requestId });

    try {
        const body = await request.json();
        const { imageId, imageKey, boxId, newText, edits, options } = body;

        // Validate required fields
        if (!imageId && !imageKey) {
            logger.warn('Missing image identifier', { requestId });
            return NextResponse.json(
                { error: 'Either "imageId" or "imageKey" must be provided' },
                { status: 400 }
            );
        }

        // Prepare job data
        const jobData: any = {
            imageId: imageId || imageKey.split('/').pop()?.split('.')[0] || 'unknown',
            imageKey: imageKey || `uploads/${imageId}`,
            options: options || {},
        };

        if (edits && Array.isArray(edits)) {
            jobData.edits = edits;
        } else if (boxId && newText) {
            jobData.edits = [{ id: 'legacy', bbox: boxId, newText }];
        } else {
            return NextResponse.json(
                { error: 'Provide either "edits" array or "boxId" and "newText"' },
                { status: 400 }
            );
        }

        // Create job in queue
        const jobId = await createJob(jobData);

        logger.info('Edit job created', { jobId, requestId });

        return NextResponse.json({
            success: true,
            jobId,
            message: 'Job created successfully',
        });

    } catch (error) {
        logger.error('Edit job creation error', { error: error instanceof Error ? error.message : 'Unknown error', requestId });
        return NextResponse.json(
            { error: 'Failed to create edit job', details: (error as Error).message },
            { status: 500 }
        );
    }
}

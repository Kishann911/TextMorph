import { NextRequest } from 'next/server';
import { subscribeToJob } from '@/lib/events';
import { getJob } from '@/lib/queue';

export async function GET(
    request: NextRequest,
    { params }: { params: { jobId: string } }
) {
    const { jobId } = params;

    const stream = new ReadableStream({
        async start(controller) {
            const encoder = new TextEncoder();

            const sendEvent = (data: any) => {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
            };

            // Check initial status
            const initialJob = await getJob(jobId);
            if (initialJob) {
                sendEvent({ jobId, status: initialJob.status, resultUrl: initialJob.resultUrl });
            }

            // Subscribe to updates
            const unsubscribe = subscribeToJob(jobId, (data) => {
                sendEvent(data);

                // Close stream if completed or failed
                if (data.status === 'completed' || data.status === 'failed') {
                    // Give it a moment to flush
                    setTimeout(() => {
                        unsubscribe();
                        controller.close();
                    }, 1000);
                }
            });

            // Handle cancellation
            request.signal.addEventListener('abort', () => {
                unsubscribe();
                controller.close();
            });
        }
    });

    return new Response(stream, {
        headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive',
        },
    });
}

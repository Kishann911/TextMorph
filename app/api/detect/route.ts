import { NextRequest, NextResponse } from 'next/server';
import { storageService } from '@/lib/services/storage.service';
import { ocrService } from '@/lib/services/ocr.service';
import redis from '@/lib/queue';
import { createLogger } from '@/lib/logger';
import sharp from 'sharp';

const logger = createLogger('detect-service');

export async function POST(request: NextRequest) {
    const requestId = request.headers.get('x-request-id') || `req-${Date.now()}`;
    logger.info('New detection request started', { requestId });

    try {
        const body = await request.json();
        const { id, key, useTesseract = true, lang = 'eng' } = body;

        if (!key && !id) {
            return NextResponse.json({ success: false, error: 'Either "id" or "key" must be provided' }, { status: 400 });
        }

        const imageKey = key || `uploads/${id}.jpg`;

        // 1. Check cache first
        const cacheKey = `ocr:cache:${id || key?.replace(/\//g, ':')}`;
        if (redis) {
            const cached = await redis.get(cacheKey);
            if (cached) {
                return NextResponse.json({ ...JSON.parse(cached), fromCache: true });
            }
        }

        // 2. Resolve image buffer
        let imageBuffer: Buffer;
        try {
            imageBuffer = await storageService.downloadImage(imageKey);
        } catch {
            // Fallback strategy for extensions
            const extensions = ['jpg', 'jpeg', 'png', 'webp'];
            let found = false;
            let buf: Buffer | null = null;
            for (const ext of extensions) {
                try {
                    buf = await storageService.downloadImage(`uploads/${id}.${ext}`);
                    found = true; break;
                } catch { continue; }
            }
            if (!found || !buf) throw new Error('Image not found');
            imageBuffer = buf;
        }

        // 3. Process with OCR Service
        const metadata = await sharp(imageBuffer).metadata();
        const results = await ocrService.processImage(imageBuffer, { lang });

        const responseData = {
            success: true,
            boxes: results.blocks.map((box: any) => ({
                id: box.id,
                text: box.text,
                confidence: box.confidence,
                bbox: box.bbox,
                wordIds: box.wordIds
            })),
            previewUrl: await generatePreviewUrl(imageBuffer, results.blocks),
            imageWidth: metadata.width,
            imageHeight: metadata.height,
            detectionMethod: useTesseract ? 'tesseract' : 'google-vision',
        };

        // 4. Cache & Analytics
        if (redis) await redis.setex(cacheKey, 86400, JSON.stringify(responseData));

        const { analyticsService } = await import('@/lib/services/analytics.service');
        await analyticsService.trackJobExecution({
            jobId: requestId,
            duration: Date.now() - parseInt(requestId.split('-')[1] || Date.now().toString()),
            boxCount: results.blocks.length,
            status: 'success',
            timestamp: Date.now()
        });

        return NextResponse.json(responseData, {
            headers: { 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=3600' }
        });

    } catch (error) {
        logger.error('Detection failed', { requestId, error });
        return NextResponse.json({ success: false, error: 'Failed to detect text' }, { status: 500 });
    }
}

async function generatePreviewUrl(imageBuffer: Buffer, boxes: any[]): Promise<string> {
    const image = sharp(imageBuffer);
    const metadata = await image.metadata();
    const svgBoxes = boxes.map(box => {
        const { x, y, width: w, height: h } = box.bbox;
        return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#06b6d4" stroke-width="3" rx="2"/>`;
    }).join('');

    const previewBuffer = await image
        .composite([{ input: Buffer.from(`<svg width="${metadata.width}" height="${metadata.height}">${svgBoxes}</svg>`), top: 0, left: 0 }])
        .webp({ quality: 80 })
        .toBuffer();

    return `data:image/webp;base64,${previewBuffer.toString('base64')}`;
}

export const maxDuration = 300;
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

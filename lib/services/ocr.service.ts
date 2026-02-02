import vision from '@google-cloud/vision';
import { detectTextTesseract } from '../tesseract';
import { visionCircuitBreaker } from '../circuit-breaker';
import { groupWordsIntoLines, groupLinesIntoBlocks } from '../ocr-grouping';
import { isEnabled } from '../config';
import { TextBox } from '../vision';

class OCRService {
    private client = isEnabled('USE_GOOGLE_VISION') ? new vision.ImageAnnotatorClient({
        projectId: process.env.GOOGLE_CLOUD_PROJECT_ID,
        keyFilename: process.env.GOOGLE_APPLICATION_CREDENTIALS,
    }) : null;

    /**
     * Complete OCR pipeline: Detect -> Group -> Block
     */
    async processImage(imageBuffer: Buffer, options: { lang?: string, preprocess?: boolean } = {}): Promise<any> {
        let processedBuffer = imageBuffer;

        // 1. Advanced Image Preprocessing
        if (options.preprocess !== false) {
            const sharp = (await import('sharp')).default;
            processedBuffer = await sharp(imageBuffer)
                .grayscale() // Convert to grayscale for better contrast
                .normalize() // Stretch contrast to full range
                .sharpen()   // Sharpen edges
                .toBuffer();
        }

        // 2. Detect raw words with language support
        const words = await this.detectWords(processedBuffer, options.lang);

        // 3. Group into lines
        const lines = groupWordsIntoLines(words as any);

        // 4. Group into blocks
        const blocks = groupLinesIntoBlocks(lines);

        return {
            words,
            lines,
            blocks,
            count: blocks.length
        };
    }

    private async detectWords(imageBuffer: Buffer, lang: string = 'eng'): Promise<TextBox[]> {
        if (!this.client) {
            return detectTextTesseract(imageBuffer, lang);
        }

        return await visionCircuitBreaker.execute(async () => {
            const [result] = await this.client!.textDetection(imageBuffer);
            const detections = result.textAnnotations;
            if (!detections || detections.length === 0) return [];

            return detections.slice(1).map((d, i) => {
                const vertices = d.boundingPoly?.vertices || [];
                const xs = vertices.map(v => v.x || 0);
                const ys = vertices.map(v => v.y || 0);
                const x = Math.min(...xs);
                const y = Math.min(...ys);
                return {
                    id: `w-${i}`,
                    text: d.description || '',
                    confidence: d.confidence || 0,
                    bbox: { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
                };
            });
        });
    }
}

export const ocrService = new OCRService();

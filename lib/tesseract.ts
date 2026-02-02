import Tesseract from 'tesseract.js';
import sharp from 'sharp';

export interface TextBox {
    id: string;
    text: string;
    confidence: number;
    bbox: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    vertices?: Array<{ x: number; y: number }>;
}

/**
 * Preprocess image for better OCR accuracy
 */
async function preprocessImage(imageBuffer: Buffer): Promise<Buffer> {
    const metadata = await sharp(imageBuffer).metadata();

    let processed = sharp(imageBuffer);

    // Resize very large images
    if (metadata.width && metadata.width > 2500) {
        processed = processed.resize(2500, null, { fit: 'inside', withoutEnlargement: true });
    }

    // Enhance for OCR: Grayscale, Normalize, and Sharpen
    processed = processed.grayscale().normalize().sharpen({ sigma: 1 });

    return await processed.png().toBuffer();
}

/**
 * Detect text using Tesseract.js
 */
export async function detectTextTesseract(imageBuffer: Buffer, lang: string = 'eng'): Promise<TextBox[]> {
    const requestId = `ocr-${Date.now()}-${Math.random().toString(36).substring(7)}`;

    try {
        const processedImage = await preprocessImage(imageBuffer);

        const { data } = await Tesseract.recognize(processedImage, lang, {
            logger: (m) => {
                const progress = Math.round((m.progress || 0) * 100);
                if (progress % 25 === 0 || progress === 100) {
                    console.log(`[Tesseract:${requestId}] ${m.status}: ${progress}%`);
                }
            },
        });

        const textBoxes: TextBox[] = [];

        if (data.words && data.words.length > 0) {
            data.words.forEach((word, index) => {
                if (!word.bbox || word.confidence < 50) return;

                const { x0, y0, x1, y1 } = word.bbox;

                textBoxes.push({
                    id: `box-${index}`,
                    text: word.text,
                    confidence: word.confidence / 100,
                    bbox: {
                        x: x0,
                        y: y0,
                        width: x1 - x0,
                        height: y1 - y0,
                    },
                    vertices: [
                        { x: x0, y: y0 },
                        { x: x1, y: y0 },
                        { x: x1, y: y1 },
                        { x: x0, y: y1 },
                    ],
                });
            });
        }

        return textBoxes;

    } catch (error) {
        console.error(`[Tesseract:${requestId}] OCR FAILED:`, error);
        throw new Error(`Failed to detect text with Tesseract: ${(error as Error).message}`);
    }
}

/**
 * Detect text with filtering
 */
export async function detectTextTesseractFiltered(
    imageBuffer: Buffer,
    lang: string = 'eng',
    minConfidence: number = 0.5
): Promise<TextBox[]> {
    const boxes = await detectTextTesseract(imageBuffer, lang);
    return boxes.filter(box => box.confidence >= minConfidence);
}

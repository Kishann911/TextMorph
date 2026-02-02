import { TextBox } from './vision';

export interface TextLine extends TextBox {
    wordIds: string[];
    words?: TextBox[]; // Include individual words within the line/block
}

/**
 * Groups individual word boxes into line-level boxes.
 */
export function groupWordsIntoLines(words: TextBox[]): TextLine[] {
    if (words.length === 0) return [];

    // Sort words primarily by Y-coordinate, then by X-coordinate
    // We use a small tolerance for Y to handle slightly skewed lines
    const sortedWords = [...words].sort((a, b) => {
        const yTolerance = Math.min(a.bbox.height, b.bbox.height) * 0.5;
        if (Math.abs(a.bbox.y - b.bbox.y) <= yTolerance) {
            return a.bbox.x - b.bbox.x;
        }
        return a.bbox.y - b.bbox.y;
    });

    const lines: TextBox[][] = [];
    let currentLine: TextBox[] = [];

    for (const word of sortedWords) {
        if (currentLine.length === 0) {
            currentLine.push(word);
        } else {
            const lastWord = currentLine[currentLine.length - 1];

            // Criteria for being in same line:
            // 1. Vertical overlap or small Y-difference
            // 2. Proximity in X (optional, but good for gap analysis)

            const yTolerance = Math.min(word.bbox.height, lastWord.bbox.height) * 0.7;
            const sameLineY = Math.abs(word.bbox.y - lastWord.bbox.y) <= yTolerance;

            // Check vertical overlap
            const y1_overlap = Math.max(word.bbox.y, lastWord.bbox.y);
            const y2_overlap = Math.min(word.bbox.y + word.bbox.height, lastWord.bbox.y + lastWord.bbox.height);
            const overlapHeight = Math.max(0, y2_overlap - y1_overlap);
            const significantOverlap = overlapHeight > Math.min(word.bbox.height, lastWord.bbox.height) * 0.5;

            if (sameLineY || significantOverlap) {
                currentLine.push(word);
            } else {
                lines.push(currentLine);
                currentLine = [word];
            }
        }
    }

    if (currentLine.length > 0) {
        lines.push(currentLine);
    }

    // Convert groups of words into TextLine objects
    return lines.map((lineWords, index) => {
        // Sort words in the line by X-coordinate to ensure correct reading order
        lineWords.sort((a, b) => a.bbox.x - b.bbox.x);

        const xMin = Math.min(...lineWords.map(w => w.bbox.x));
        const yMin = Math.min(...lineWords.map(w => w.bbox.y));
        const xMax = Math.max(...lineWords.map(w => w.bbox.x + w.bbox.width));
        const yMax = Math.max(...lineWords.map(w => w.bbox.y + wordToBottom(w)));

        const combinedText = lineWords.map(w => w.text).join(' ');
        const avgConfidence = lineWords.reduce((sum, w) => sum + w.confidence, 0) / lineWords.length;

        return {
            id: `line-${index}`,
            text: combinedText,
            confidence: avgConfidence,
            bbox: {
                x: xMin,
                y: yMin,
                width: xMax - xMin,
                height: yMax - yMin
            },
            vertices: [
                { x: xMin, y: yMin },
                { x: xMax, y: yMin },
                { x: xMax, y: yMax },
                { x: xMin, y: yMax }
            ],
            wordIds: lineWords.map(w => w.id),
            words: lineWords
        } as TextLine;
    });
}

/**
 * Groups lines into larger logical blocks (paragraphs).
 */
export function groupLinesIntoBlocks(lines: TextLine[]): TextLine[] {
    if (lines.length === 0) return [];

    // Sort lines primarily by Y-coordinate
    const sortedLines = [...lines].sort((a, b) => a.bbox.y - b.bbox.y);

    const blocks: TextLine[][] = [];
    let currentBlock: TextLine[] = [];

    for (const line of sortedLines) {
        if (currentBlock.length === 0) {
            currentBlock.push(line);
        } else {
            const lastLine = currentBlock[currentBlock.length - 1];

            // Criteria for being in same block:
            // 1. Horizontal overlap or similar X-start
            // 2. Vertical Proximity (small gap between lines)

            const verticalGap = line.bbox.y - (lastLine.bbox.y + lastLine.bbox.height);
            const maxGap = Math.min(line.bbox.height, lastLine.bbox.height) * 1.5;

            const xOverlap = Math.max(0, Math.min(line.bbox.x + line.bbox.width, lastLine.bbox.x + lastLine.bbox.width) - Math.max(line.bbox.x, lastLine.bbox.x));
            const significantXOverlap = xOverlap > Math.min(line.bbox.width, lastLine.bbox.width) * 0.3;

            const similarXStart = Math.abs(line.bbox.x - lastLine.bbox.x) < Math.min(line.bbox.width, lastLine.bbox.width) * 0.2;

            if (verticalGap <= maxGap && (significantXOverlap || similarXStart)) {
                currentBlock.push(line);
            } else {
                blocks.push(currentBlock);
                currentBlock = [line];
            }
        }
    }

    if (currentBlock.length > 0) {
        blocks.push(currentBlock);
    }

    return blocks.map((blockLines, index) => {
        const xMin = Math.min(...blockLines.map(l => l.bbox.x));
        const yMin = Math.min(...blockLines.map(l => l.bbox.y));
        const xMax = Math.max(...blockLines.map(l => l.bbox.x + l.bbox.width));
        const yMax = Math.max(...blockLines.map(l => l.bbox.y + l.bbox.height));

        const combinedText = blockLines.map(l => l.text).join('\n');
        const avgConfidence = blockLines.reduce((sum, l) => sum + l.confidence, 0) / blockLines.length;

        return {
            id: `block-${index}`,
            text: combinedText,
            confidence: avgConfidence,
            bbox: {
                x: xMin,
                y: yMin,
                width: xMax - xMin,
                height: yMax - yMin
            },
            vertices: [
                { x: xMin, y: yMin },
                { x: xMax, y: yMin },
                { x: xMax, y: yMax },
                { x: xMin, y: yMax }
            ],
            wordIds: blockLines.flatMap(l => l.wordIds),
            words: blockLines.flatMap(l => l.words || [])
        } as TextLine;
    });
}

function wordToBottom(w: TextBox) { return w.bbox.height; }

import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';
import { writeFile, readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { CONFIG } from '../config';

export interface UploadResult {
    id: string;
    url: string;
    key: string;
}

const LOCAL_STORAGE_PATH = join(process.cwd(), 'public', 'uploads');

async function ensureLocalStorageDir(folder: string): Promise<void> {
    const dirPath = join(LOCAL_STORAGE_PATH, folder);
    if (!existsSync(dirPath)) {
        await mkdir(dirPath, { recursive: true });
    }
}

class StorageService {
    private s3Client: S3Client | null = null;

    constructor() {
        if (!CONFIG.STORAGE.USE_LOCAL) {
            const region = process.env.S3_REGION || 'us-east-1';
            const accessKeyId = process.env.S3_ACCESS_KEY_ID;
            const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;

            if (!accessKeyId || !secretAccessKey) {
                throw new Error('Missing S3 credentials: S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY are required when USE_LOCAL_STORAGE is false.');
            }

            this.s3Client = new S3Client({
                endpoint: process.env.S3_ENDPOINT,
                region,
                credentials: {
                    accessKeyId,
                    secretAccessKey,
                },
            });
        }
    }

    /**
     * Upload an image to S3 storage or local filesystem
     */
    async uploadImage(buffer: Buffer, contentType: string, folder: string = 'uploads'): Promise<UploadResult> {
        const id = randomUUID();
        const extension = contentType.split('/')[1] || 'jpg';
        const key = `${folder}/${id}.${extension}`;

        if (CONFIG.STORAGE.USE_LOCAL) {
            await ensureLocalStorageDir(folder);
            const filePath = join(LOCAL_STORAGE_PATH, key);
            await writeFile(filePath, buffer);
            return { id, url: `/uploads/${key}`, key };
        } else {
            const command = new PutObjectCommand({
                Bucket: CONFIG.STORAGE.BUCKET,
                Key: key,
                Body: buffer,
                ContentType: contentType,
            });

            await this.s3Client!.send(command);

            const url = await getSignedUrl(this.s3Client!, new GetObjectCommand({
                Bucket: CONFIG.STORAGE.BUCKET,
                Key: key,
            }), { expiresIn: 86400 });

            return { id, url, key };
        }
    }

    /**
     * Download an image to buffer
     */
    async downloadImage(key: string): Promise<Buffer> {
        if (CONFIG.STORAGE.USE_LOCAL) {
            const filePath = join(LOCAL_STORAGE_PATH, key);
            return await readFile(filePath);
        } else {
            const response = await this.s3Client!.send(new GetObjectCommand({
                Bucket: CONFIG.STORAGE.BUCKET,
                Key: key,
            }));
            const stream = response.Body as any;
            const chunks: Uint8Array[] = [];
            for await (const chunk of stream) {
                chunks.push(chunk);
            }
            return Buffer.concat(chunks);
        }
    }

    /**
     * Get a signed URL for display
     */
    async getImageUrl(key: string, expiresIn: number = 3600): Promise<string> {
        if (CONFIG.STORAGE.USE_LOCAL) {
            return `/uploads/${key}`;
        } else {
            const command = new GetObjectCommand({
                Bucket: CONFIG.STORAGE.BUCKET,
                Key: key,
            });
            return await getSignedUrl(this.s3Client!, command, { expiresIn });
        }
    }
}

export const storageService = new StorageService();

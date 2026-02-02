import { storageService } from './services/storage.service';

/**
 * Proxy to storage service for cleaner imports
 */
export async function uploadImage(buffer: Buffer, contentType: string, folder: string = 'uploads') {
    return storageService.uploadImage(buffer, contentType, folder);
}

export async function downloadImage(key: string) {
    return storageService.downloadImage(key);
}

export async function getImageUrl(key: string, expiresIn: number = 3600) {
    return storageService.getImageUrl(key, expiresIn);
}

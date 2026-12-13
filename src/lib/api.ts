import type { Media } from './types';
export class ApiError extends Error {
    constructor(message: string, public status: number) { super(message); this.name = 'ApiError'; }
}
export async function api<T = {
    ok: boolean;
}>(path: string, data?: unknown): Promise<T> { const response = await fetch(path, { method: data === undefined ? 'GET' : 'POST', credentials: 'same-origin', headers: data === undefined ? undefined : { 'Content-Type': 'application/json' }, body: data === undefined ? undefined : JSON.stringify(data) }); const result: unknown = await response.json(); if (!response.ok) {
    if (response.status === 401)
        window.dispatchEvent(new Event('hwc:unauthorized'));
    throw new ApiError((result as {
        error?: string;
    }).error || 'That didn’t go through. Please try again.', response.status);
} return result as T; }
export async function uploadMedia(file: File, adult = false): Promise<Media> { if (file.size > 25 * 1024 * 1024)
    throw new Error('Choose a file smaller than 25 MB.'); if (!['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'].includes(file.type))
    throw new Error('Choose a JPEG, PNG, WebP, MP4 or WebM file.'); const response = await fetch(`/api/media?adult=${adult ? 1 : 0}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': file.type }, body: file }); const result = await response.json() as Media & {
    error?: string;
}; if (!response.ok)
    throw new ApiError(result.error || 'The upload failed. Please try again.', response.status); return { id: result.id, mime: result.mime, url: result.url }; }

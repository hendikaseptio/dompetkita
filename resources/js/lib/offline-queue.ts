/**
 * Antrian permintaan yang dibuat saat offline (localStorage).
 *
 * Setiap item menyimpan URL, payload, dan statusnya. Antrian ini menjadi
 * sumber kebenaran untuk disinkronkan kembali oleh `lib/offline-sync.ts`
 * begitu koneksi internet tersedia.
 */
import type { RequestPayload } from '@inertiajs/core';

export type QueuedRequestStatus = 'pending' | 'failed';

export type QueuedRequest = {
    id: string;
    url: string;
    data: RequestPayload;
    attempts: number;
    status: QueuedRequestStatus;
    createdAt: string;
};

const STORAGE_KEY = 'dompetkita:offline-queue';
const CHANGE_EVENT = 'dompetkita:offline-queue-change';

/** Cache in-memory agar `getQueue()` stabil untuk `useSyncExternalStore`. */
let cache: QueuedRequest[] | null = null;

function readQueue(): QueuedRequest[] {
    if (cache !== null) {
        return cache;
    }

    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        cache = Array.isArray(parsed) ? parsed : [];
    } catch {
        // localStorage tidak tersedia (private mode/penuh) — pakai memori tab.
        cache = [];
    }

    return cache;
}

function writeQueue(items: QueuedRequest[]): void {
    cache = items;

    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
        // Gagal menyimpan — antrian tetap hidup di memori tab ini.
    }

    window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** UUID v4 sederhana yang tetap bekerja di origin non-secure (http/LAN). */
export function generateClientUuid(): string {
    if (
        typeof crypto !== 'undefined' &&
        typeof crypto.randomUUID === 'function'
    ) {
        return crypto.randomUUID();
    }

    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
        const random = (Math.random() * 16) | 0;
        const value = char === 'x' ? random : (random & 0x3) | 0x8;

        return value.toString(16);
    });
}

export function getQueue(): QueuedRequest[] {
    return readQueue();
}

export function subscribeQueue(listener: () => void): () => void {
    const onChange = () => listener();
    const onStorage = (event: StorageEvent) => {
        // Hanya tanggapi perubahan key antrian ini (atau clear() dari tab lain).
        if (event.key === STORAGE_KEY || event.key === null) {
            cache = null;
            listener();
        }
    };

    window.addEventListener(CHANGE_EVENT, onChange);
    window.addEventListener('storage', onStorage);

    return () => {
        window.removeEventListener(CHANGE_EVENT, onChange);
        window.removeEventListener('storage', onStorage);
    };
}

export function updateQueue(
    updater: (items: QueuedRequest[]) => QueuedRequest[],
): void {
    writeQueue(updater(readQueue()));
}

export function enqueueRequest(input: {
    url: string;
    data: RequestPayload;
}): QueuedRequest {
    const item: QueuedRequest = {
        id: generateClientUuid(),
        url: input.url,
        data: input.data,
        attempts: 0,
        status: 'pending',
        createdAt: new Date().toISOString(),
    };

    updateQueue((items) => [...items, item]);

    return item;
}

export function patchQueuedRequest(
    id: string,
    patch: Partial<QueuedRequest>,
): void {
    updateQueue((items) =>
        items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
}

export function removeQueuedRequest(id: string): void {
    updateQueue((items) => items.filter((item) => item.id !== id));
}

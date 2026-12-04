/**
 * Sinkronisasi antrian offline ke server.
 *
 * - `flushQueue()` memutar item `pending` secara FIFO memakai `router.post`
 *   Inertia (otomatis menyertakan CSRF & me-refresh props halaman saat ini).
 * - Setiap submit menyimpan `client_uuid` sehingga replay aman duplikat
 *   (idempoten) di sisi server.
 * - Hasil per item: sukses → dihapus dari antrian; validasi gagal → `failed`;
 *   putus koneksi → dicoba lagi (maksimal 3x) lalu `failed`.
 */
import { router } from '@inertiajs/react';
import type { RequestPayload } from '@inertiajs/core';
import { toast } from 'sonner';
import {
    enqueueRequest,
    getQueue,
    patchQueuedRequest,
    removeQueuedRequest,
    updateQueue,
} from './offline-queue';

export { generateClientUuid } from './offline-queue';

const MAX_ATTEMPTS = 3;
const REQUEST_TIMEOUT_MS = 30_000;

type FlushOutcome =
    | 'success'
    | 'sessionExpired'
    | 'rejected'
    | 'network'
    | 'unknown';

let flushing = false;
const syncingListeners = new Set<() => void>();

export function isSyncing(): boolean {
    return flushing;
}

export function subscribeSyncing(listener: () => void): () => void {
    syncingListeners.add(listener);

    return () => {
        syncingListeners.delete(listener);
    };
}

function setFlushing(value: boolean): void {
    flushing = value;
    syncingListeners.forEach((listener) => listener());
}

export function isOffline(): boolean {
    return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/** Simpan payload ke antrian (dipanggil saat offline / koneksi terputus). */
export function queueOfflineRequest(url: string, data: RequestPayload): void {
    enqueueRequest({ url, data });
    toast.info(
        'Tidak ada koneksi. Data disimpan di perangkat dan akan disinkronkan otomatis saat kembali online.',
    );
}

/** Blokir aksi edit/hapus yang memerlukan koneksi. */
export function requireOnline(action: string): boolean {
    if (!isOffline()) {
        return true;
    }

    toast.warning(
        `${action} memerlukan koneksi internet. Silakan coba lagi saat online.`,
    );

    return false;
}

function postQueuedRequest(item: {
    url: string;
    data: RequestPayload;
}): Promise<FlushOutcome> {
    return new Promise((resolve) => {
        let outcome: FlushOutcome = 'unknown';
        let settled = false;

        const settle = (value: FlushOutcome) => {
            if (settled) {
                return;
            }
            settled = true;
            resolve(value);
        };

        // Jaga-jaga agar flush tidak pernah menggantung selamanya.
        const timeout = window.setTimeout(
            () => settle('unknown'),
            REQUEST_TIMEOUT_MS,
        );

        try {
            router.post(item.url, item.data, {
                preserveState: true,
                preserveScroll: true,
                showProgress: false,
                onSuccess: (page) => {
                    outcome = page.component.startsWith('auth/')
                        ? 'sessionExpired'
                        : 'success';
                },
                onError: () => {
                    // Server menolak (validasi/duplikat data) — retry tidak membantu.
                    outcome = 'rejected';
                },
                onNetworkError: () => {
                    outcome = 'network';
                    // Kembalikan `false` agar error menjadi tanggung jawab kita
                    // (tidak muncul sebagai unhandled rejection).
                    return false;
                },
                onFinish: () => {
                    window.clearTimeout(timeout);
                    settle(outcome);
                },
            });
        } catch {
            window.clearTimeout(timeout);
            settle('unknown');
        }
    });
}

function notifyResult(
    synced: number,
    failed: number,
    stopReason: 'session' | 'network' | null,
): void {
    if (stopReason === 'session') {
        toast.warning(
            'Sesi Anda telah berakhir. Masuk kembali untuk melanjutkan sinkronisasi.',
        );
        return;
    }

    if (synced > 0) {
        toast.success(`${synced} data berhasil disinkronkan.`);
    }

    if (failed > 0) {
        toast.error(
            `${failed} data gagal disinkronkan. Periksa kembali melalui banner antrian.`,
        );
    }

    if (synced === 0 && failed === 0 && stopReason === 'network') {
        toast.info('Koneksi terputus — sinkronisasi dijeda.');
    }
}

/** Putar seluruh antrian `pending` secara berurutan. Aman dipanggil berulang. */
export async function flushQueue(): Promise<void> {
    if (flushing || isOffline()) {
        return;
    }

    const pending = getQueue().filter((item) => item.status === 'pending');
    if (pending.length === 0) {
        return;
    }

    setFlushing(true);
    let synced = 0;
    let failed = 0;
    let stopReason: 'session' | 'network' | null = null;

    try {
        for (const item of pending) {
            if (isOffline()) {
                stopReason = 'network';
                break;
            }

            const outcome = await postQueuedRequest(item);

            if (outcome === 'success') {
                removeQueuedRequest(item.id);
                synced++;
            } else if (outcome === 'sessionExpired') {
                stopReason = 'session';
            } else if (outcome === 'rejected') {
                patchQueuedRequest(item.id, {
                    status: 'failed',
                    attempts: MAX_ATTEMPTS,
                });
                failed++;
            } else {
                const attempts = item.attempts + 1;

                if (attempts >= MAX_ATTEMPTS) {
                    patchQueuedRequest(item.id, { status: 'failed', attempts });
                    failed++;
                } else {
                    patchQueuedRequest(item.id, { attempts });
                }

                if (outcome === 'network') {
                    stopReason = 'network';
                }
            }

            if (stopReason) {
                break;
            }
        }
    } finally {
        setFlushing(false);
    }

    notifyResult(synced, failed, stopReason);
}

/** Jadwalkan ulang item `failed` lalu langsung coba sinkronkan. */
export function retryFailedRequests(): void {
    updateQueue((items) =>
        items.map((item) =>
            item.status === 'failed'
                ? { ...item, status: 'pending', attempts: 0 }
                : item,
        ),
    );

    void flushQueue();
}

/** Buang item `failed` dari antrian (data tidak akan terkirim). */
export function discardFailedRequests(): void {
    updateQueue((items) => items.filter((item) => item.status !== 'failed'));
}

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { getQueue, subscribeQueue } from '@/lib/offline-queue';
import {
    discardFailedRequests,
    flushQueue,
    isSyncing,
    retryFailedRequests,
    subscribeSyncing,
} from '@/lib/offline-sync';

function subscribeOnline(callback: () => void): () => void {
    window.addEventListener('online', callback);
    window.addEventListener('offline', callback);

    return () => {
        window.removeEventListener('online', callback);
        window.removeEventListener('offline', callback);
    };
}

function getOnlineSnapshot(): boolean {
    return typeof navigator === 'undefined' ? true : navigator.onLine;
}

export type OfflineStatus = {
    isOnline: boolean;
    pendingCount: number;
    failedCount: number;
    syncing: boolean;
    flush: () => void;
    retryFailed: () => void;
    discardFailed: () => void;
};

/**
 * Status koneksi + antrian offline.
 *
 * Selain menyediakan data untuk UI, hook ini juga memicu `flushQueue()`
 * otomatis saat halaman dimuat atau saat koneksi kembali.
 */
export function useOfflineStatus(): OfflineStatus {
    const queue = useSyncExternalStore(subscribeQueue, getQueue);
    const isOnline = useSyncExternalStore(subscribeOnline, getOnlineSnapshot);
    const syncing = useSyncExternalStore(subscribeSyncing, isSyncing);

    let pendingCount = 0;
    let failedCount = 0;

    for (const item of queue) {
        if (item.status === 'pending') {
            pendingCount++;
        } else if (item.status === 'failed') {
            failedCount++;
        }
    }

    const flush = useCallback(() => {
        void flushQueue();
    }, []);

    const retryFailed = useCallback(() => {
        retryFailedRequests();
    }, []);

    const discardFailed = useCallback(() => {
        discardFailedRequests();
    }, []);

    useEffect(() => {
        if (isOnline && pendingCount > 0) {
            void flushQueue();
        }
    }, [isOnline, pendingCount]);

    return {
        isOnline,
        pendingCount,
        failedCount,
        syncing,
        flush,
        retryFailed,
        discardFailed,
    };
}

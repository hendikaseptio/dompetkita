import { AlertTriangle, CloudOff, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useOfflineStatus } from '@/hooks/use-offline-status';

/**
 * Banner status offline & antrian sinkronisasi.
 *
 * Ditampilkan di bawah header halaman aplikasi: memberi tahu pengguna saat
 * offline, menampilkan jumlah antrian, dan menyediakan tombol sinkronisasi
 * manual / penanganan item yang gagal.
 */
export function OfflineStatusBanner() {
    const {
        isOnline,
        pendingCount,
        failedCount,
        syncing,
        flush,
        retryFailed,
        discardFailed,
    } = useOfflineStatus();

    if (isOnline && !syncing && pendingCount === 0 && failedCount === 0) {
        return null;
    }

    if (!isOnline) {
        return (
            <div className="mb-3 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
                <CloudOff className="size-4 shrink-0" />
                <span className="min-w-0 flex-1">
                    Offline — perubahan baru disimpan di perangkat
                    {pendingCount > 0
                        ? ` (${pendingCount} menunggu sinkronisasi)`
                        : ''}
                    .
                </span>
            </div>
        );
    }

    return (
        <div className="border-border bg-muted/50 text-muted-foreground mb-3 flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm">
            {syncing ? (
                <RefreshCw className="size-4 shrink-0 animate-spin" />
            ) : failedCount > 0 ? (
                <AlertTriangle className="text-destructive size-4 shrink-0" />
            ) : (
                <RefreshCw className="size-4 shrink-0" />
            )}

            <span className="min-w-0 flex-1">
                {syncing
                    ? 'Menyinkronkan data offline…'
                    : `${pendingCount} data menunggu sinkronisasi`}
                {!syncing && failedCount > 0 ? ` · ${failedCount} gagal` : ''}
            </span>

            {!syncing && (
                <div className="flex shrink-0 items-center gap-2">
                    {pendingCount > 0 && (
                        <Button size="sm" variant="outline" onClick={flush}>
                            Sinkronkan sekarang
                        </Button>
                    )}
                    {failedCount > 0 && (
                        <>
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={retryFailed}
                            >
                                Coba lagi
                            </Button>
                            <Button
                                size="sm"
                                variant="ghost"
                                title="Buang item gagal dari antrian"
                                onClick={discardFailed}
                            >
                                <Trash2 className="size-4" />
                            </Button>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

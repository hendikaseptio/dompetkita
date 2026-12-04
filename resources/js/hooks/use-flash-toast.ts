import { router } from '@inertiajs/react';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { isSyncing } from '@/lib/offline-sync';
import type { FlashToast } from '@/types/ui';

export function useFlashToast(): void {
    useEffect(() => {
        return router.on('flash', (event) => {
            // Jangan tumpuk toast selama replay antrian offline —
            // flushQueue() memberikan satu toast ringkasan di akhir.
            if (isSyncing()) {
                return;
            }

            const flash = (event as CustomEvent).detail?.flash;
            const data = flash?.toast as FlashToast | undefined;

            if (!data) {
                return;
            }

            toast[data.type](data.message);
        });
    }, []);
}

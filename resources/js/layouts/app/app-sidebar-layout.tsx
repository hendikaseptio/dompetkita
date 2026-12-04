import { AppContent } from '@/components/app-content';
import { AppShell } from '@/components/app-shell';
import { AppSidebar } from '@/components/app-sidebar';
import { AppSidebarHeader } from '@/components/app-sidebar-header';
import { MobileFabButtons } from '@/components/mobile-fab';
import { MobileFloatingDock } from '@/components/mobile-floating-dock';
import { OfflineStatusBanner } from '@/components/offline-status-banner';
import { MobileFabProvider } from '@/contexts/mobile-fab-context';
import type { AppLayoutProps } from '@/types';

export default function AppSidebarLayout({
    children,
    breadcrumbs = [],
}: AppLayoutProps) {
    return (
        <MobileFabProvider>
            <AppShell variant="sidebar">
                <AppSidebar />
                <AppContent
                    variant="sidebar"
                    className="min-w-0 overflow-x-clip pb-24 md:pb-6"
                >
                    <AppSidebarHeader breadcrumbs={breadcrumbs} />
                    <OfflineStatusBanner />
                    {children}
                </AppContent>
                <MobileFabButtons />
                <MobileFloatingDock />
            </AppShell>
        </MobileFabProvider>
    );
}

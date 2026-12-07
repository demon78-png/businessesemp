import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-indicator"
      className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] md:bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg border border-[#EAB45B]/50 bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-medium text-[#F2C77D] shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 text-[var(--status-warning)] shrink-0" aria-hidden="true" />
      <span>Offline Mode — Local progress &amp; cached assets active</span>
    </div>
  );
}

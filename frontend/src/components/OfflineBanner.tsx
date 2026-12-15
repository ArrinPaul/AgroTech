import { WifiOff } from "lucide-react";
import { getOfflineQueue, useOnlineStatus } from "../utils/offlineQueue";

export default function OfflineBanner() {
  const online = useOnlineStatus();
  const pendingCount = getOfflineQueue().length;

  if (online && pendingCount === 0) return null;

  return (
    <div
      role="status"
      className="px-4 py-2 text-xs font-medium flex items-center justify-center gap-2 border-b border-[var(--border)] bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200"
    >
      <WifiOff size={14} aria-hidden="true" />
      {!online
        ? "Offline mode — cached data is shown. Changes will need connectivity to sync."
        : `${pendingCount} offline action(s) queued for sync.`}
    </div>
  );
}

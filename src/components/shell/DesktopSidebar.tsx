import { Crown, Save } from 'lucide-react';
import type { CloudSyncStatus } from '../../firebase/FirebaseProvider';
import { formatCompactCount, formatMultiplier } from '../../game/formulas';
import type { TabId } from '../../types/game';
import { DESKTOP_NAV_ITEMS } from './navigation';
import { NAV_ICONS } from './navIcons';

interface DesktopSidebarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  claimablePrestige: number;
  prestigeMultiplier: number;
  syncStatus: CloudSyncStatus;
  cloudRevision: number | null;
  onSaveNow: () => void;
}

function getCloudStatusLabel(syncStatus: CloudSyncStatus, cloudRevision: number | null): {
  text: string;
  toneClass: string;
} {
  if (syncStatus === 'synced' && cloudRevision !== null) {
    return { text: `Rev #${cloudRevision}`, toneClass: 'text-[var(--status-positive)]' };
  }
  if (syncStatus === 'syncing') {
    return { text: 'Syncing', toneClass: 'text-[var(--accent-blue)]' };
  }
  if (syncStatus === 'offline_queued') {
    return { text: 'Offline', toneClass: 'text-[var(--status-warning)]' };
  }
  if (syncStatus === 'conflict') {
    return { text: 'Conflict', toneClass: 'text-[var(--status-warning)]' };
  }
  if (syncStatus === 'error') {
    return { text: 'Sync Error', toneClass: 'text-[var(--status-negative)]' };
  }
  if (syncStatus === 'needs_verification') {
    return { text: 'Verify Email', toneClass: 'text-[var(--status-warning)]' };
  }
  return { text: 'Local Only', toneClass: 'text-[var(--text-secondary)]' };
}

export function DesktopSidebar({
  activeTab,
  onSelectTab,
  claimablePrestige,
  prestigeMultiplier,
  syncStatus,
  cloudRevision,
  onSaveNow,
}: DesktopSidebarProps) {
  const cloudStatus = getCloudStatusLabel(syncStatus, cloudRevision);

  return (
    <aside
      data-testid="desktop-sidebar"
      className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:h-full md:min-h-0 md:overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
    >
      {/* Brand Header */}
      <div className="h-16 px-5 border-b border-[var(--border-subtle)] flex items-center gap-3 shrink-0">
        <div className="w-9 h-9 rounded-xl bg-[#D6AD55]/14 border border-[#D6AD55]/35 flex items-center justify-center text-[var(--accent-gold)] shrink-0">
          <Crown className="w-5 h-5" aria-hidden="true" />
        </div>
        <span className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
          Business Empire
        </span>
      </div>

      {/* Scrollable Navigation Links */}
      <nav
        aria-label="Primary navigation"
        className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1"
      >
        {DESKTOP_NAV_ITEMS.map((item) => {
          const Icon = NAV_ICONS[item.id];
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              data-testid={`nav-${item.id}`}
              aria-current={active ? 'page' : undefined}
              className={`w-full min-h-[40px] px-3.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer flex items-center justify-between gap-2.5 whitespace-nowrap ${
                active
                  ? 'bg-[#19C995]/14 text-[var(--text-primary)] border border-[#19C995]/40'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-card)] border border-transparent'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active
                      ? 'text-[var(--accent-emerald)]'
                      : item.id === 'prestige'
                        ? 'text-[var(--accent-gold)]'
                        : 'text-[var(--text-secondary)]'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'prestige' && claimablePrestige > 0 && (
                <span
                  title={`+${claimablePrestige.toLocaleString()} claimable prestige`}
                  className="font-mono-num text-xs font-bold text-[var(--accent-gold)] shrink-0"
                >
                  +{formatCompactCount(claimablePrestige, 1_000)}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer Status & Manual Save */}
      <div className="p-4 border-t border-[var(--border-subtle)] space-y-2.5 text-xs text-[var(--text-secondary)] shrink-0">
        <div className="flex items-center justify-between">
          <span>Prestige Bonus</span>
          <span
            title={`${prestigeMultiplier.toLocaleString()}x`}
            className="font-mono-num text-[var(--accent-gold)] font-semibold"
          >
            {formatMultiplier(prestigeMultiplier)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Cloud Sync</span>
          <span
            data-testid="sidebar-cloud-status"
            className={`font-mono-num font-semibold ${cloudStatus.toneClass}`}
          >
            {cloudStatus.text}
          </span>
        </div>
        <button
          type="button"
          onClick={onSaveNow}
          className="w-full min-h-[40px] py-2 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)] font-medium transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Save className="w-3.5 h-3.5 text-[var(--accent-blue)] shrink-0" aria-hidden="true" />
          <span>Save Progress</span>
        </button>
      </div>
    </aside>
  );
}

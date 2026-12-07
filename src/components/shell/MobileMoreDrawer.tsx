import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Crown, Save, X } from 'lucide-react';
import type { CloudSyncStatus } from '../../firebase/FirebaseProvider';
import type { TabId } from '../../types/game';
import { MOBILE_MORE_ITEMS } from './navigation';
import { NAV_ICONS } from './navIcons';

interface MobileMoreDrawerProps {
  open: boolean;
  activeTab: TabId;
  claimablePrestige: number;
  prestigeMultiplier: number;
  syncStatus: CloudSyncStatus;
  cloudRevision: number | null;
  onClose: () => void;
  onSelectTab: (tab: TabId) => void;
  onSaveNow: () => void;
}

export function MobileMoreDrawer({
  open,
  activeTab,
  claimablePrestige,
  prestigeMultiplier,
  syncStatus,
  cloudRevision,
  onClose,
  onSelectTab,
  onSaveNow,
}: MobileMoreDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const syncText =
    syncStatus === 'synced' && cloudRevision !== null
      ? `Synced · Rev #${cloudRevision}`
      : syncStatus === 'syncing'
        ? 'Syncing...'
        : syncStatus === 'offline_queued'
          ? 'Offline'
          : syncStatus === 'conflict'
            ? 'Sync Conflict'
            : syncStatus === 'error'
              ? 'Sync Error'
              : 'Local Save';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="More empire destinations"
          data-testid="mobile-nav-drawer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="md:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-end justify-center"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ y: 24, opacity: 0.95 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-lg max-h-[85dvh] rounded-t-2xl border-t border-x border-[var(--border-subtle)] bg-[var(--bg-secondary)] flex flex-col shadow-2xl pb-[env(safe-area-inset-bottom)]"
          >
            {/* Drag affordance & Sheet Header */}
            <div className="pt-2.5 px-4 pb-3 border-b border-[var(--border-subtle)] flex flex-col gap-2 shrink-0">
              <div
                aria-hidden="true"
                className="w-10 h-1 rounded-full bg-[var(--border-subtle)] mx-auto"
              />
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Crown className="w-4 h-4 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />
                  <h2 className="font-display text-base font-bold text-[var(--text-primary)] truncate">
                    Empire Menu
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close navigation menu"
                  className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Remaining 8 Destinations */}
            <nav aria-label="More destinations" className="flex-1 overflow-y-auto p-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {MOBILE_MORE_ITEMS.map((item) => {
                const Icon = NAV_ICONS[item.id];
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    data-testid={`mobile-drawer-nav-${item.id}`}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                      active
                        ? 'bg-[#19C995]/12 border-[#19C995]/40 text-[var(--text-primary)]'
                        : 'bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active
                            ? 'text-[var(--accent-emerald)]'
                            : item.id === 'prestige'
                              ? 'text-[var(--accent-gold)]'
                              : 'text-[var(--accent-blue)]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold truncate">{item.label}</span>
                        <span className="block text-[11px] text-[var(--text-secondary)] truncate">
                          {item.description}
                        </span>
                      </span>
                    </span>
                    {item.id === 'prestige' && claimablePrestige > 0 && (
                      <span className="font-mono-num text-xs font-bold text-[var(--accent-gold)] shrink-0">
                        +{claimablePrestige}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Footer Info & Save Action */}
            <div className="p-4 border-t border-[var(--border-subtle)] space-y-3 text-xs text-[var(--text-secondary)] shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span>
                  Prestige:{' '}
                  <strong className="font-mono-num text-[var(--accent-gold)]">
                    {prestigeMultiplier.toFixed(2)}x
                  </strong>
                </span>
                <span className="font-mono-num text-[var(--text-secondary)]">{syncText}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSaveNow();
                  onClose();
                }}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[var(--surface-elevated)] hover:bg-[#1E3350] border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4 text-[var(--accent-blue)]" aria-hidden="true" />
                <span>Save Progress</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

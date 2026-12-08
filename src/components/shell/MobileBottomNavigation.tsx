import { LayoutGrid } from 'lucide-react';
import { formatCompactCount } from '../../game/formulas';
import type { TabId } from '../../types/game';
import {
  MOBILE_PRIMARY_TAB_IDS,
  getNavItemById,
  isMobileMoreTabActive,
} from './navigation';
import { NAV_ICONS } from './navIcons';

interface MobileBottomNavigationProps {
  activeTab: TabId;
  moreOpen: boolean;
  claimablePrestige: number;
  onSelectTab: (tab: TabId) => void;
  onToggleMore: () => void;
}

export function MobileBottomNavigation({
  activeTab,
  moreOpen,
  claimablePrestige,
  onSelectTab,
  onToggleMore,
}: MobileBottomNavigationProps) {
  const moreTabActive = moreOpen || isMobileMoreTabActive(activeTab);

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--bg-secondary)]/95 backdrop-blur-md border-t border-[var(--border-subtle)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-14">
        {MOBILE_PRIMARY_TAB_IDS.map((tabId) => {
          const item = getNavItemById(tabId);
          const Icon = NAV_ICONS[tabId];
          const active = activeTab === tabId && !moreOpen;
          return (
            <button
              key={tabId}
              type="button"
              data-testid={`mobile-nav-${tabId}`}
              onClick={() => onSelectTab(tabId)}
              aria-current={active ? 'page' : undefined}
              className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer px-1 ${
                active
                  ? 'text-[var(--accent-emerald)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 w-7 h-0.5 rounded-full bg-[var(--accent-emerald)]"
                />
              )}
              <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
              <span className="truncate max-w-full leading-tight">{item.mobileLabel}</span>
            </button>
          );
        })}

        <button
          type="button"
          data-testid="mobile-nav-more"
          onClick={onToggleMore}
          aria-expanded={moreOpen}
          aria-label="Open More sections"
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer px-1 ${
            moreTabActive
              ? 'text-[var(--accent-emerald)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          {moreTabActive && (
            <span
              aria-hidden="true"
              className="absolute top-0 w-7 h-0.5 rounded-full bg-[var(--accent-emerald)]"
            />
          )}
          <span className="relative inline-flex items-center justify-center max-w-full">
            <LayoutGrid className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
            {claimablePrestige > 0 && (
              <span
                aria-label={`${claimablePrestige.toLocaleString()} claimable prestige`}
                className="ml-0.5 font-mono-num text-[9px] font-bold text-[var(--accent-gold)] truncate max-w-[44px]"
              >
                +{formatCompactCount(claimablePrestige, 1_000)}
              </span>
            )}
          </span>
          <span className="truncate max-w-full leading-tight">More</span>
        </button>
      </div>
    </nav>
  );
}

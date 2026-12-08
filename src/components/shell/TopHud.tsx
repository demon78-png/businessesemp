import { Crown, Settings } from 'lucide-react';
import { formatCompactCount, formatCurrency, formatRate } from '../../game/formulas';
import { formatExactCurrency, formatExactRate } from '../ui/numberFormatting';
import { PWAInstallButton } from '../PWAInstallButton';
import type { TabId } from '../../types/game';
import { getNavItemById } from './navigation';

interface TopHudProps {
  activeTab: TabId;
  cash: number;
  incomePerSec: number;
  claimablePrestige: number;
  onOpenPrestige: () => void;
  onOpenSettings: () => void;
}

export function TopHud({
  activeTab,
  cash,
  incomePerSec,
  claimablePrestige,
  onOpenPrestige,
  onOpenSettings,
}: TopHudProps) {
  const currentRoute = getNavItemById(activeTab);

  return (
    <header
      data-testid="top-hud"
      className="sticky top-0 md:static shrink-0 z-30 h-[52px] md:h-16 px-3 sm:px-6 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]/95 backdrop-blur-md flex items-center justify-between gap-2 sm:gap-6"
    >
      {/* Left: Page Title on desktop/tablet, compact live financial readout on mobile */}
      <div className="flex items-center gap-2 sm:gap-5 min-w-0">
        <span className="hidden lg:inline-block font-display text-base font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0">
          {currentRoute.label}
        </span>

        <span className="hidden lg:inline text-[var(--border-subtle)]" aria-hidden="true">
          /
        </span>

        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="min-w-0 flex items-baseline gap-1.5">
            <span className="text-[11px] font-medium text-[var(--text-secondary)] hidden sm:inline">
              Cash
            </span>
            <span
              data-testid="hud-cash"
              title={formatExactCurrency(cash)}
              className="font-mono-num text-sm sm:text-lg font-bold text-[var(--accent-emerald)] whitespace-nowrap truncate"
            >
              {formatCurrency(cash)}
            </span>
          </div>

          <span className="text-[var(--border-subtle)] shrink-0" aria-hidden="true">
            ·
          </span>

          <div className="min-w-0 flex items-baseline gap-1.5">
            <span className="text-[11px] font-medium text-[var(--text-secondary)] hidden sm:inline">
              Income
            </span>
            <span
              data-testid="hud-income"
              title={formatExactRate(incomePerSec)}
              className="font-mono-num text-xs sm:text-sm font-semibold text-[var(--text-primary)] whitespace-nowrap truncate"
            >
              {formatRate(incomePerSec)}
            </span>
          </div>
        </div>
      </div>

      {/* Right: Install PWA + Progression + Settings quick icon */}
      <div className="flex items-center gap-2 shrink-0">
        <PWAInstallButton variant="compact" />

        <button
          type="button"
          onClick={onOpenPrestige}
          data-testid="hud-prestige-button"
          aria-label="Open Progression & Prestige"
          className={`min-h-[38px] md:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
            claimablePrestige > 0
              ? 'bg-[var(--accent-gold)] hover:bg-[#E1BC6A] text-[#080F20]'
              : 'bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] text-[var(--accent-gold)] border border-[var(--border-subtle)]'
          }`}
        >
          <Crown className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Progression</span>
          {claimablePrestige > 0 && (
            <span
              title={`+${claimablePrestige.toLocaleString()} claimable prestige points`}
              className="font-mono-num font-bold"
            >
              +{formatCompactCount(claimablePrestige, 1_000)}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          data-testid="hud-settings-button"
          aria-label="Open Settings"
          className={`hidden sm:inline-flex min-h-[38px] md:min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 ${
            activeTab === 'settings'
              ? 'bg-[#38A9F4]/15 border-[#38A9F4]/40 text-[var(--accent-blue)]'
              : 'bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

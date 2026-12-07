import React, { useState } from 'react';
import { Check, Lock, Sparkles } from 'lucide-react';
import { ORIGINAL_UPGRADES, getBusinessById } from '../game/catalog';
import { formatCurrency } from '../game/formulas';
import type { GameState, UpgradeDefinition } from '../types/game';
import {
  EmptyState,
  HoldToBuyButton,
  NumberDisplay,
  PageHeader,
  SectionCard,
  StatusBadge,
} from './ui';

interface UpgradeRowProps {
  upgrade: UpgradeDefinition;
  purchased: boolean;
  requirementMet: boolean;
  requirementLabel: string | null;
  affordable: boolean;
  onBuy: (upgradeId: string) => boolean | void;
}

const UpgradeRow = React.memo(function UpgradeRow({
  upgrade,
  purchased,
  requirementMet,
  requirementLabel,
  affordable,
  onBuy,
}: UpgradeRowProps) {
  const canBuy = !purchased && requirementMet && affordable;

  const categoryLabel = upgrade.kind.startsWith('click')
    ? 'Manual Click'
    : upgrade.kind === 'global_multiplier'
      ? 'Empire-Wide'
      : 'Industry Boost';

  return (
    <article
      data-testid={`upgrade-card-${upgrade.id}`}
      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="space-y-1.5 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
            {upgrade.name}
          </h3>
          <StatusBadge
            label={categoryLabel}
            tone={upgrade.kind === 'global_multiplier' ? 'gold' : upgrade.kind.startsWith('click') ? 'info' : 'neutral'}
          />
        </div>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{upgrade.description}</p>
        {requirementLabel && !purchased && (
          <p
            className={`text-xs ${
              requirementMet ? 'text-[var(--text-secondary)]' : 'text-[var(--status-warning)]'
            }`}
          >
            {requirementLabel}
          </p>
        )}
      </div>

      <div className="shrink-0">
        {purchased ? (
          <StatusBadge
            label="Purchased"
            tone="positive"
            icon={<Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
            className="px-3.5 py-2 text-xs font-semibold"
          />
        ) : !requirementMet ? (
          <StatusBadge
            label="Locked"
            tone="neutral"
            icon={<Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
            className="px-3.5 py-2 text-xs font-semibold"
          />
        ) : (
          <HoldToBuyButton
            disabled={!canBuy}
            onPurchase={() => onBuy(upgrade.id)}
            data-testid={`buy-upgrade-${upgrade.id}`}
            className={`min-h-[42px] px-4 py-2 rounded-lg text-sm font-bold font-mono-num transition-colors whitespace-nowrap flex items-center justify-center gap-2 ${
              canBuy
                ? 'bg-[var(--accent-emerald)] hover:bg-[#22DFA6] text-[#080F20] cursor-pointer'
                : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)] cursor-not-allowed'
            }`}
          >
            <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Buy · <NumberDisplay value={upgrade.cost} />
            </span>
          </HoldToBuyButton>
        )}
      </div>
    </article>
  );
});

interface UpgradesViewProps {
  state: GameState;
  onBuyUpgrade: (upgradeId: string) => boolean | void;
}

export function UpgradesView({ state, onBuyUpgrade }: UpgradesViewProps) {
  const [filter, setFilter] = useState<'available' | 'purchased' | 'all'>('available');

  const purchasedCount = ORIGINAL_UPGRADES.filter((u) => state.upgrades[u.id]).length;
  const totalCount = ORIGINAL_UPGRADES.length;
  const completionPct = Math.round((purchasedCount / Math.max(1, totalCount)) * 100);

  const visibleUpgrades = ORIGINAL_UPGRADES.filter((u) => {
    const isPurchased = Boolean(state.upgrades[u.id]);
    if (filter === 'available') return !isPurchased;
    if (filter === 'purchased') return isPurchased;
    return true;
  });

  return (
    <div className="space-y-6 animate-view-enter">
      <PageHeader
        title="Upgrades"
        subtitle={`${purchasedCount} of ${totalCount} global and operational upgrades active across this run.`}
        actions={
          <div
            role="group"
            aria-label="Filter upgrades"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] self-start sm:self-auto"
          >
            {(['available', 'purchased', 'all'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                aria-pressed={filter === tab}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  filter === tab
                    ? 'bg-[var(--accent-blue)] text-[#080F20]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        }
      />

      <SectionCard contentClassName="space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-[var(--text-secondary)] font-medium">Run Upgrade Completion</span>
          <span className="font-mono-num font-semibold text-[var(--text-primary)]">
            {purchasedCount} / {totalCount} ({completionPct}%)
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Run upgrade completion"
          aria-valuenow={completionPct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="w-full h-2.5 rounded-full bg-[var(--bg-secondary)] border border-[var(--border-subtle)] overflow-hidden"
        >
          <div
            className="h-full bg-[var(--accent-emerald)] transition-all duration-300"
            style={{ width: `${completionPct}%` }}
          />
        </div>
      </SectionCard>

      {visibleUpgrades.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="w-5 h-5" />}
          title={
            filter === 'available'
              ? 'All upgrades purchased for this run'
              : 'No upgrades purchased yet'
          }
          description={
            filter === 'available'
              ? `Next milestone: Prestige to reset and scale with permanent multipliers (${formatCurrency(state.runEarnings)} earned this run).`
              : 'Earn cash from manual deals or operating businesses to unlock your first operational upgrade.'
          }
        />
      ) : (
        <div className="space-y-3">
          {visibleUpgrades.map((upg) => {
            const purchased = Boolean(state.upgrades[upg.id]);
            const reqBiz = upg.requiredBusinessId
              ? getBusinessById(upg.requiredBusinessId)
              : undefined;
            const minOwned = upg.requiredBusinessOwned ?? 1;
            const ownedCount = upg.requiredBusinessId
              ? state.businesses[upg.requiredBusinessId]?.owned ?? 0
              : 0;
            const requirementMet = !upg.requiredBusinessId || ownedCount >= minOwned;
            const requirementLabel = reqBiz
              ? `Requires ${minOwned}x ${reqBiz.name} (currently ${ownedCount})`
              : null;

            return (
              <UpgradeRow
                key={upg.id}
                upgrade={upg}
                purchased={purchased}
                requirementMet={requirementMet}
                requirementLabel={requirementLabel}
                affordable={state.cash + 1e-6 >= upg.cost}
                onBuy={onBuyUpgrade}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

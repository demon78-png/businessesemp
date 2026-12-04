import React, { useState } from 'react';
import { Check, Lock, Sparkles } from 'lucide-react';
import { ORIGINAL_UPGRADES, getBusinessById } from '../game/catalog';
import { formatCurrency } from '../game/formulas';
import type { GameState, UpgradeDefinition } from '../types/game';

interface UpgradeRowProps {
  upgrade: UpgradeDefinition;
  purchased: boolean;
  requirementMet: boolean;
  requirementLabel: string | null;
  affordable: boolean;
  onBuy: (upgradeId: string) => void;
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

  return (
    <article
      data-testid={`upgrade-card-${upgrade.id}`}
      className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="space-y-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="font-display text-base font-semibold text-white">
            {upgrade.name}
          </h3>
          <span className="text-xs text-slate-400">
            · {upgrade.kind.startsWith('click') ? 'Manual Click' : upgrade.kind === 'global_multiplier' ? 'Empire-Wide' : 'Industry Boost'}
          </span>
        </div>
        <p className="text-sm text-slate-300">{upgrade.description}</p>
        {requirementLabel && !purchased && (
          <p className={`text-xs ${requirementMet ? 'text-slate-400' : 'text-amber-400'}`}>
            {requirementLabel}
          </p>
        )}
      </div>

      <div className="shrink-0">
        {purchased ? (
          <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-sm font-semibold whitespace-nowrap">
            <Check className="w-4 h-4" aria-hidden="true" />
            <span>Purchased</span>
          </span>
        ) : !requirementMet ? (
          <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800/70 text-slate-400 border border-slate-700/50 text-sm font-medium whitespace-nowrap">
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>Locked</span>
          </span>
        ) : (
          <button
            type="button"
            disabled={!canBuy}
            onClick={() => onBuy(upgrade.id)}
            data-testid={`buy-upgrade-${upgrade.id}`}
            className={`min-h-[42px] px-4 py-2 rounded-lg text-sm font-semibold font-mono-num transition-colors whitespace-nowrap flex items-center gap-2 ${
              canBuy
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                : 'bg-slate-800/70 text-slate-500 border border-slate-700/50 cursor-not-allowed'
            }`}
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Buy · {formatCurrency(upgrade.cost)}</span>
          </button>
        )}
      </div>
    </article>
  );
});

interface UpgradesViewProps {
  state: GameState;
  onBuyUpgrade: (upgradeId: string) => void;
}

export function UpgradesView({ state, onBuyUpgrade }: UpgradesViewProps) {
  const [filter, setFilter] = useState<'available' | 'purchased' | 'all'>('available');

  const purchasedCount = ORIGINAL_UPGRADES.filter((u) => state.upgrades[u.id]).length;

  const visibleUpgrades = ORIGINAL_UPGRADES.filter((u) => {
    const isPurchased = Boolean(state.upgrades[u.id]);
    if (filter === 'available') return !isPurchased;
    if (filter === 'purchased') return isPurchased;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Upgrades</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            {purchasedCount} of {ORIGINAL_UPGRADES.length} global and operational upgrades active
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter upgrades"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0F192D] border border-slate-800 self-start sm:self-auto"
        >
          {(['available', 'purchased', 'all'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              aria-pressed={filter === tab}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {visibleUpgrades.length === 0 ? (
        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-8 text-center space-y-2">
          <p className="text-base font-semibold text-white">
            {filter === 'available'
              ? 'All upgrades purchased for this run'
              : 'No upgrades purchased yet'}
          </p>
          <p className="text-sm text-slate-400">
            {filter === 'available'
              ? 'Consider prestiging once eligible to reset and scale with permanent multipliers.'
              : 'Earn cash from clicking or businesses to unlock your first operational upgrade.'}
          </p>
        </div>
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

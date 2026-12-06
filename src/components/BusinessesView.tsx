import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Coins,
  Lock,
  Search,
  SlidersHorizontal,
  UserCheck,
} from 'lucide-react';
import { ALL_BUSINESSES, INDUSTRIES, getBusinessById, getManagerForBusiness } from '../game/catalog';
import {
  calculateBulkCost,
  calculateBusinessIncomePerSec,
  calculateMaxAffordableQuantity,
  calculateUnitNetIncomePerSec,
  formatCurrency,
  formatRate,
  isBusinessUnlocked,
} from '../game/formulas';
import type {
  BusinessDefinition,
  BuyPreset,
  GameState,
  IndustryId,
} from '../types/game';
import { BusinessDetailModal } from './BusinessDetailModal';
import { BusinessIcon, getIndustryVisualStyle } from './BusinessIcon';

const PAGE_SIZE = 12;

interface BusinessRowProps {
  business: BusinessDefinition;
  owned: number;
  level: number;
  expansionLevel: number;
  reputation: number;
  isShutdown: boolean;
  unlocked: boolean;
  unlockHint: string | null;
  currentNetPerSec: number;
  expectedGainPerSec: number;
  effectiveQuantity: number;
  totalCost: number;
  affordable: boolean;
  managerName: string | null;
  managerHired: boolean;
  onBuy: (businessId: string, quantity: number) => void;
  onOpenManage: (businessId: string) => void;
}

const BusinessRow = React.memo(function BusinessRow({
  business,
  owned,
  level,
  expansionLevel,
  reputation,
  isShutdown,
  unlocked,
  unlockHint,
  currentNetPerSec,
  expectedGainPerSec,
  effectiveQuantity,
  totalCost,
  affordable,
  managerName,
  managerHired,
  onBuy,
  onOpenManage,
}: BusinessRowProps) {
  const iconStyle = getIndustryVisualStyle(business.industryId);

  return (
    <article
      data-testid={`business-card-${business.id}`}
      className={`rounded-xl border p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
        unlocked
          ? 'border-slate-800/80 bg-[#0F192D] hover:border-slate-700/90'
          : 'border-slate-800/50 bg-[#0B1324]/80 opacity-85'
      }`}
    >
      <div className="flex items-start gap-4 min-w-0">
        <div
          className={`w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 ${
            unlocked
              ? `${iconStyle.frameClass} ${iconStyle.iconClass}`
              : 'bg-slate-900 border-slate-800 text-slate-500'
          }`}
        >
          {unlocked ? (
            <BusinessIcon iconKey={business.iconKey} className="w-6 h-6" />
          ) : (
            <Lock className="w-5 h-5" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 space-y-1">
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <h3 className="font-display text-base font-semibold text-white">
              {business.name}
            </h3>
            <span className="text-xs text-slate-400">
              {business.industry} · {business.role}
            </span>
            {owned > 0 && (
              <span className="font-mono-num text-xs font-semibold text-blue-400">
                Owned: {owned} · Lvl {level}
                {expansionLevel > 0 ? ` · Exp ${expansionLevel}` : ''}
              </span>
            )}
            {isShutdown && owned > 0 && (
              <span className="text-xs font-semibold text-amber-400">
                · Shut Down
              </span>
            )}
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            {business.description}
          </p>

          {unlocked ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 pt-1">
              <span>
                Net Output:{' '}
                <strong className="font-mono-num text-emerald-400">
                  {formatRate(currentNetPerSec)}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Base Gross <span className="font-mono-num text-slate-300">{formatRate(business.baseGrossRevenuePerSec)}</span> / Cost{' '}
                <span className="font-mono-num text-rose-300">{formatRate(business.baseOperatingCostPerSec)}</span>
              </span>
              {owned > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Rep {reputation}/100</span>
                </>
              )}
              {managerName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      managerHired
                        ? 'text-amber-300 inline-flex items-center gap-1'
                        : 'text-slate-500'
                    }
                  >
                    {managerHired && (
                      <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {managerHired
                      ? `Managed by ${managerName}`
                      : `Manager: ${managerName}`}
                  </span>
                </>
              )}
            </div>
          ) : (
            <p className="text-xs text-amber-400 pt-1">{unlockHint}</p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-2.5 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-800/70">
        {owned > 0 && (
          <button
            type="button"
            onClick={() => onOpenManage(business.id)}
            data-testid={`manage-${business.id}`}
            className="min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
            <span>Manage</span>
          </button>
        )}

        <div className="text-left lg:text-right mr-1">
          <p className="text-[11px] text-slate-400">Net change</p>
          <p className="font-mono-num text-xs font-semibold text-emerald-400">
            +{formatRate(expectedGainPerSec)}
          </p>
        </div>

        <button
          type="button"
          disabled={!unlocked || !affordable || effectiveQuantity <= 0}
          onClick={() => onBuy(business.id, effectiveQuantity)}
          data-testid={`buy-${business.id}`}
          aria-label={`Buy ${effectiveQuantity} ${business.name} for ${formatCurrency(totalCost)}`}
          className={`min-h-[42px] px-4 py-2 rounded-lg text-sm font-semibold font-mono-num transition-colors whitespace-nowrap flex items-center gap-2 ${
            unlocked && affordable && effectiveQuantity > 0
              ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
              : 'bg-slate-800/70 text-slate-500 border border-slate-700/50 cursor-not-allowed'
          }`}
        >
          {unlocked ? (
            <Coins className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>
            {!unlocked
              ? 'Locked'
              : effectiveQuantity <= 0
              ? 'Buy MAX · $0'
              : `Buy ${effectiveQuantity} · ${formatCurrency(totalCost)}`}
          </span>
        </button>
      </div>
    </article>
  );
});

interface BusinessesViewProps {
  state: GameState;
  onBuyBusiness: (businessId: string, quantity: number) => void;
  onLevelUp: (businessId: string) => void;
  onExpand: (businessId: string) => void;
  onAssignStaff: (businessId: string, delta: 1 | -1) => void;
  onBuyPathUpgrade: (businessId: string, upgradeId: string) => void;
  onToggleShutdown: (businessId: string) => void;
  onSellUnits: (businessId: string, quantity: number) => void;
}

export const BusinessesView = React.memo(function BusinessesView({
  state,
  onBuyBusiness,
  onLevelUp,
  onExpand,
  onAssignStaff,
  onBuyPathUpgrade,
  onToggleShutdown,
  onSellUnits,
}: BusinessesViewProps) {
  const [preset, setPreset] = useState<BuyPreset>(1);
  const [customQtyInput, setCustomQtyInput] = useState<string>('5');
  const [industryFilter, setIndustryFilter] = useState<IndustryId | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'owned' | 'unlocked' | 'locked'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [managingId, setManagingId] = useState<string | null>(null);

  const parsedCustomQty = Math.max(
    1,
    Math.min(1000, Math.floor(Number(customQtyInput) || 1))
  );

  const ownedCount = Object.values(state.businesses).reduce(
    (sum, b) => sum + b.owned,
    0
  );
  const activeTypes = Object.values(state.businesses).filter(
    (b) => b.owned > 0
  ).length;

  // Compact O(108) string signatures prevent recalculating filter/search lists every 250ms tick
  let unlockSignature = '';
  for (const biz of ALL_BUSINESSES) {
    unlockSignature += isBusinessUnlocked(biz, state) ? '1' : '0';
  }

  const filteredBusinesses = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return ALL_BUSINESSES.filter((biz, idx) => {
      if (industryFilter !== 'all' && biz.industryId !== industryFilter) {
        return false;
      }
      const owned = state.businesses[biz.id]?.owned ?? 0;
      const unlocked = unlockSignature[idx] === '1';
      if (statusFilter === 'owned' && owned <= 0) return false;
      if (statusFilter === 'unlocked' && !unlocked) return false;
      if (statusFilter === 'locked' && unlocked) return false;
      if (
        query &&
        !biz.name.toLowerCase().includes(query) &&
        !biz.industry.toLowerCase().includes(query) &&
        !biz.description.toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [industryFilter, searchQuery, statusFilter, unlockSignature, state.businesses]);

  const totalPages = Math.max(1, Math.ceil(filteredBusinesses.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageBusinesses = filteredBusinesses.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleIndustryChange = (next: IndustryId | 'all') => {
    setIndustryFilter(next);
    setPage(1);
  };

  const handleStatusChange = (next: 'all' | 'owned' | 'unlocked' | 'locked') => {
    setStatusFilter(next);
    setPage(1);
  };

  return (
    <div className="space-y-5 animate-view-enter">
      {/* Header + Quantity Presets */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Businesses Catalog
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            {activeTypes} of {ALL_BUSINESSES.length} businesses active across 10 industries · {ownedCount.toLocaleString()} total units owned
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Purchase quantity"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#0F192D] border border-slate-800"
          >
            {([1, 10, 25, 100, 'max', 'custom'] as const).map((opt) => (
              <button
                key={String(opt)}
                type="button"
                onClick={() => setPreset(opt)}
                aria-pressed={preset === opt}
                data-testid={`qty-preset-${opt}`}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold uppercase transition-colors cursor-pointer whitespace-nowrap ${
                  preset === opt
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {typeof opt === 'number' ? `${opt}x` : opt}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-1.5">
              <label htmlFor="custom-qty-input" className="sr-only">
                Custom purchase quantity
              </label>
              <input
                id="custom-qty-input"
                type="number"
                min={1}
                max={1000}
                value={customQtyInput}
                onChange={(e) => setCustomQtyInput(e.target.value)}
                data-testid="custom-qty-input"
                className="w-20 rounded-lg border border-slate-700 bg-[#0F192D] px-2.5 py-1.5 text-xs font-mono-num text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          )}
        </div>
      </div>

      {/* Industry Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => handleIndustryChange('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            industryFilter === 'all'
              ? 'bg-amber-400 text-slate-950'
              : 'bg-[#0F192D] text-slate-300 border border-slate-800 hover:text-white'
          }`}
        >
          All Industries ({ALL_BUSINESSES.length})
        </button>
        {INDUSTRIES.map((ind) => (
          <button
            key={ind.id}
            type="button"
            onClick={() => handleIndustryChange(ind.id)}
            data-testid={`industry-tab-${ind.id}`}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              industryFilter === ind.id
                ? 'bg-amber-400 text-slate-950'
                : 'bg-[#0F192D] text-slate-300 border border-slate-800 hover:text-white'
            }`}
          >
            {ind.name} ({ind.targetCount})
          </button>
        ))}
      </div>

      {/* Search + Status Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search 108 businesses..."
            aria-label="Search businesses"
            data-testid="business-search-input"
            className="w-full rounded-lg border border-slate-800 bg-[#0F192D] pl-9 pr-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0F192D] border border-slate-800 self-start sm:self-auto">
          {(['all', 'owned', 'unlocked', 'locked'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => handleStatusChange(status)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === status
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Catalog List */}
      {pageBusinesses.length === 0 ? (
        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-8 text-center space-y-3">
          <p className="text-base font-semibold text-white">No matching businesses</p>
          <p className="text-sm text-slate-400">
            Adjust your industry filter, status filter, or search query.
          </p>
          <button
            type="button"
            onClick={() => {
              setIndustryFilter('all');
              setStatusFilter('all');
              setSearchQuery('');
              setPage(1);
            }}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {pageBusinesses.map((biz) => {
            const pState = state.businesses[biz.id];
            const owned = pState?.owned ?? 0;
            const unlocked = isBusinessUnlocked(biz, state);

            let effectiveQty: number;
            if (preset === 'max') {
              effectiveQty = calculateMaxAffordableQuantity(
                biz.baseCost,
                biz.costGrowthRate,
                owned,
                state.cash
              );
            } else if (preset === 'custom') {
              effectiveQty = parsedCustomQty;
            } else {
              effectiveQty = preset;
            }

            const totalCost =
              effectiveQty > 0
                ? calculateBulkCost(biz.baseCost, biz.costGrowthRate, owned, effectiveQty)
                : calculateBulkCost(biz.baseCost, biz.costGrowthRate, owned, 1);

            const affordable =
              effectiveQty > 0 && state.cash + 1e-6 >= totalCost;

            const currentNet = calculateBusinessIncomePerSec(biz, state);
            const unitNet = calculateUnitNetIncomePerSec(biz, state);
            const expectedGain = unitNet * Math.max(1, effectiveQty);

            const manager = getManagerForBusiness(biz.id);
            const managerHired = manager ? Boolean(state.managers[manager.id]) : false;

            let unlockHint: string | null = null;
            if (!unlocked) {
              const parts: string[] = [];
              if (biz.unlockRequirements.minLifetimeEarnings > state.lifetimeEarnings) {
                parts.push(
                  `Requires ${formatCurrency(biz.unlockRequirements.minLifetimeEarnings)} lifetime earnings`
                );
              }
              if (biz.unlockRequirements.requiredBusinessId) {
                const reqBiz = getBusinessById(biz.unlockRequirements.requiredBusinessId);
                if (reqBiz) {
                  parts.push(
                    `Own ${biz.unlockRequirements.requiredBusinessOwned ?? 1}x ${reqBiz.name}`
                  );
                }
              }
              unlockHint = parts.join(' · ');
            }

            return (
              <BusinessRow
                key={biz.id}
                business={biz}
                owned={owned}
                level={pState?.level ?? 1}
                expansionLevel={pState?.expansionLevel ?? 0}
                reputation={pState?.reputation ?? 50}
                isShutdown={Boolean(pState?.isShutdown)}
                unlocked={unlocked}
                unlockHint={unlockHint}
                currentNetPerSec={currentNet}
                expectedGainPerSec={expectedGain}
                effectiveQuantity={effectiveQty}
                totalCost={totalCost}
                affordable={affordable}
                managerName={manager ? manager.name : null}
                managerHired={managerHired}
                onBuy={onBuyBusiness}
                onOpenManage={setManagingId}
              />
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-slate-400">
            Showing {(safePage - 1) * PAGE_SIZE + 1}–
            {Math.min(safePage * PAGE_SIZE, filteredBusinesses.length)} of{' '}
            {filteredBusinesses.length} businesses
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                safePage > 1
                  ? 'bg-[#0F192D] border border-slate-700 text-white hover:bg-slate-800 cursor-pointer'
                  : 'bg-slate-900 border border-slate-800 text-slate-600 cursor-not-allowed'
              }`}
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Prev</span>
            </button>
            <span className="font-mono-num text-xs text-slate-300 px-2">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                safePage < totalPages
                  ? 'bg-[#0F192D] border border-slate-700 text-white hover:bg-slate-800 cursor-pointer'
                  : 'bg-slate-900 border border-slate-800 text-slate-600 cursor-not-allowed'
              }`}
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {managingId && (
        <BusinessDetailModal
          businessId={managingId}
          state={state}
          onClose={() => setManagingId(null)}
          onLevelUp={onLevelUp}
          onExpand={onExpand}
          onAssignStaff={onAssignStaff}
          onBuyPathUpgrade={onBuyPathUpgrade}
          onToggleShutdown={onToggleShutdown}
          onSellUnits={onSellUnits}
        />
      )}
    </div>
  );
});

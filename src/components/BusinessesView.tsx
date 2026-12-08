import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Coins,
  Layers,
  Lock,
  Search,
  SlidersHorizontal,
  TrendingUp,
  UserCheck,
  Wallet,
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
import {
  computeBusinessPortfolioSummary,
  filterAndSortBusinesses,
  type BusinessSortOption,
  type BusinessStatusFilter,
} from './businesses/businessCatalogHelpers';
import { EmptyState, HoldToBuyButton, MetricCard, NumberDisplay, PageHeader, StatusBadge } from './ui';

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
  onBuy: (businessId: string, quantity: number) => boolean | void;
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
      className={`rounded-xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
        unlocked
          ? 'border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[#38A9F4]/40'
          : 'border-[var(--border-subtle)]/60 bg-[var(--bg-secondary)]/85 opacity-85'
      }`}
    >
      <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
        <div
          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl border flex items-center justify-center shrink-0 ${
            unlocked
              ? `${iconStyle.frameClass} ${iconStyle.iconClass}`
              : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
          }`}
        >
          {unlocked ? (
            <BusinessIcon iconKey={business.iconKey} className="w-5 h-5 sm:w-6 sm:h-6" />
          ) : (
            <Lock className="w-5 h-5" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
              {business.name}
            </h3>
            <span className="text-xs text-[var(--text-secondary)]">
              {business.industry} · {business.role}
            </span>
            {owned > 0 && (
              <span className="font-mono-num text-xs font-semibold text-[var(--accent-blue)]">
                Owned {owned.toLocaleString('en-US')} · Lvl {level}
                {expansionLevel > 0 ? ` · Exp ${expansionLevel}` : ''}
              </span>
            )}
            {isShutdown && owned > 0 && <StatusBadge label="Shut Down" tone="warning" />}
          </div>

          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {business.description}
          </p>

          {unlocked ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)] pt-1">
              <span>
                Net Output:{' '}
                <strong className="font-mono-num text-[var(--status-positive)]">
                  {formatRate(currentNetPerSec)}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Base Gross{' '}
                <span className="font-mono-num text-[var(--text-primary)]">
                  {formatRate(business.baseGrossRevenuePerSec)}
                </span>{' '}
                / Cost{' '}
                <span className="font-mono-num text-[var(--status-negative)]">
                  {formatRate(business.baseOperatingCostPerSec)}
                </span>
              </span>
              {owned > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">Rep {reputation}/100</span>
                </>
              )}
              {managerName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      managerHired
                        ? 'text-[var(--accent-gold)] inline-flex items-center gap-1'
                        : 'text-[var(--text-secondary)]'
                    }
                  >
                    {managerHired && (
                      <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    {managerHired ? `Managed by ${managerName}` : `Manager: ${managerName}`}
                  </span>
                </>
              )}
            </div>
          ) : (
            <p className="text-xs text-[var(--status-warning)] pt-1">{unlockHint}</p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-2.5 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-[var(--border-subtle)]/70">
        {owned > 0 && (
          <button
            type="button"
            onClick={() => onOpenManage(business.id)}
            data-testid={`manage-${business.id}`}
            className="min-h-[42px] px-3.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)] text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent-blue)]" aria-hidden="true" />
            <span>Manage</span>
          </button>
        )}

        <div className="text-left lg:text-right mr-1">
          <p className="text-[11px] text-[var(--text-secondary)]">Net change</p>
          <p className="font-mono-num text-xs font-semibold text-[var(--status-positive)]">
            +{formatRate(expectedGainPerSec)}
          </p>
        </div>

        <HoldToBuyButton
          disabled={!unlocked || !affordable || effectiveQuantity <= 0}
          onPurchase={() => onBuy(business.id, effectiveQuantity)}
          data-testid={`buy-${business.id}`}
          aria-label={
            !unlocked
              ? `${business.name} is locked`
              : effectiveQuantity <= 0
                ? `Cannot afford 1 ${business.name} (${formatCurrency(totalCost)} needed)`
                : `Buy ${effectiveQuantity} ${business.name} for ${formatCurrency(totalCost)}`
          }
          className={`min-h-[42px] px-4 py-2 rounded-lg text-sm font-semibold font-mono-num transition-colors whitespace-nowrap flex items-center gap-2 ${
            unlocked && affordable && effectiveQuantity > 0
              ? 'bg-[var(--accent-emerald)] hover:brightness-105 text-[#05121B] cursor-pointer'
              : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]/60 border border-[var(--border-subtle)] cursor-not-allowed'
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
        </HoldToBuyButton>
      </div>
    </article>
  );
});

interface BusinessesViewProps {
  state: GameState;
  onBuyBusiness: (businessId: string, quantity: number) => boolean | void;
  onLevelUp: (businessId: string) => boolean | void;
  onExpand: (businessId: string) => boolean | void;
  onAssignStaff: (businessId: string, delta: 1 | -1) => boolean | void;
  onBuyPathUpgrade: (businessId: string, upgradeId: string) => boolean | void;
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
  const [statusFilter, setStatusFilter] = useState<BusinessStatusFilter>('all');
  const [sortBy, setSortBy] = useState<BusinessSortOption>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [managingId, setManagingId] = useState<string | null>(null);

  const parsedCustomQty = Math.max(
    1,
    Math.min(1000, Math.floor(Number(customQtyInput) || 1))
  );

  const portfolioSummary = useMemo(() => computeBusinessPortfolioSummary(state), [state]);

  // Compact O(108) signature avoids re-filtering every 250ms simulation tick when unlock states do not change
  let unlockSignature = '';
  for (const biz of ALL_BUSINESSES) {
    unlockSignature += isBusinessUnlocked(biz, state) ? '1' : '0';
  }

  const filteredBusinesses = useMemo(
    () =>
      filterAndSortBusinesses(ALL_BUSINESSES, state, {
        industryFilter,
        statusFilter,
        searchQuery,
        sortBy,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [industryFilter, statusFilter, searchQuery, sortBy, unlockSignature, state.businesses]
  );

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

  const handleStatusChange = (next: BusinessStatusFilter) => {
    setStatusFilter(next);
    setPage(1);
  };

  return (
    <div className="space-y-5 animate-view-enter">
      {/* Header + Quantity Presets */}
      <PageHeader
        title="Businesses"
        subtitle={`${portfolioSummary.activeLines} of ${portfolioSummary.totalCatalogCount} businesses active across 10 industries · ${portfolioSummary.unlockedCount} unlocked`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Purchase quantity"
              className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)]"
            >
              {([1, 10, 25, 100, 'max', 'custom'] as const).map((opt) => (
                <button
                  key={String(opt)}
                  type="button"
                  onClick={() => setPreset(opt)}
                  aria-pressed={preset === opt}
                  data-testid={`qty-preset-${opt}`}
                  className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold uppercase transition-colors cursor-pointer whitespace-nowrap ${
                    preset === opt
                      ? 'bg-[var(--accent-blue)] text-[#041322]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
                  className="w-20 min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs font-mono-num text-[var(--text-primary)] focus:border-[var(--accent-blue)]"
                />
              </div>
            )}
          </div>
        }
      />

      {/* Portfolio KPI Summary */}
      <section aria-label="Business Portfolio Summary" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          label="Active Lines"
          value={`${portfolioSummary.activeLines} / ${portfolioSummary.totalCatalogCount}`}
          detail={`${portfolioSummary.unlockedCount} unlocked`}
          tone="blue"
          icon={<Layers className="w-4 h-4" />}
        />
        <MetricCard
          label="Owned Units"
          value={<NumberDisplay value={portfolioSummary.ownedUnits} kind="integer" />}
          detail="10 industries"
          tone="neutral"
          icon={<Briefcase className="w-4 h-4" />}
        />
        <MetricCard
          label="Portfolio Value"
          value={<NumberDisplay value={portfolioSummary.portfolioValue} inspectable />}
          detail="Asset worth"
          tone="gold"
          icon={<Wallet className="w-4 h-4" />}
        />
        <MetricCard
          label="Net Income"
          value={<NumberDisplay value={portfolioSummary.passiveNetPerSec} kind="rate" inspectable />}
          detail="Operating net"
          tone={portfolioSummary.passiveNetPerSec > 0 ? 'positive' : 'neutral'}
          icon={<TrendingUp className="w-4 h-4" />}
        />
      </section>

      {/* Industry Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter businesses by industry"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={industryFilter === 'all'}
          onClick={() => handleIndustryChange('all')}
          className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
            industryFilter === 'all'
              ? 'bg-[var(--accent-gold)] border-[var(--accent-gold)] text-[#080F20]'
              : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
          }`}
        >
          All Industries ({ALL_BUSINESSES.length})
        </button>
        {INDUSTRIES.map((ind) => (
          <button
            key={ind.id}
            type="button"
            role="tab"
            aria-selected={industryFilter === ind.id}
            onClick={() => handleIndustryChange(ind.id)}
            data-testid={`industry-tab-${ind.id}`}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
              industryFilter === ind.id
                ? 'bg-[var(--accent-gold)] border-[var(--accent-gold)] text-[#080F20]'
                : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
            }`}
          >
            {ind.name} ({ind.targetCount})
          </button>
        ))}
      </div>

      {/* Search + Status Filters + Sort */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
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
            className="w-full min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] pl-9 pr-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:border-[var(--accent-blue)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Business availability filter"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)]"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'owned', label: 'Owned' },
                { id: 'unlocked', label: 'Available' },
                { id: 'locked', label: 'Locked' },
              ] as const
            ).map((status) => (
              <button
                key={status.id}
                type="button"
                aria-pressed={statusFilter === status.id}
                onClick={() => handleStatusChange(status.id)}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === status.id
                    ? 'bg-[var(--accent-blue)] text-[#041322]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {status.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 min-h-[42px]">
            <ArrowUpDown className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" aria-hidden="true" />
            <label htmlFor="business-sort-select" className="sr-only">
              Sort businesses
            </label>
            <select
              id="business-sort-select"
              data-testid="business-sort-select"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as BusinessSortOption);
                setPage(1);
              }}
              className="bg-transparent text-xs font-semibold text-[var(--text-primary)] focus:outline-none cursor-pointer py-1.5"
            >
              <option value="catalog" className="bg-[#0D1729]">Sort: Catalog</option>
              <option value="profit_desc" className="bg-[#0D1729]">Sort: Highest Profit</option>
              <option value="cost_asc" className="bg-[#0D1729]">Sort: Lowest Cost</option>
              <option value="cost_desc" className="bg-[#0D1729]">Sort: Highest Cost</option>
              <option value="owned_desc" className="bg-[#0D1729]">Sort: Most Owned</option>
            </select>
          </div>
        </div>
      </div>

      {/* Catalog List */}
      {pageBusinesses.length === 0 ? (
        <EmptyState
          title="No matching businesses"
          description="Adjust your industry filter, availability filter, or search query to view businesses."
          icon={<Briefcase className="w-6 h-6" />}
          action={
            <button
              type="button"
              onClick={() => {
                setIndustryFilter('all');
                setStatusFilter('all');
                setSortBy('catalog');
                setSearchQuery('');
                setPage(1);
              }}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[var(--accent-blue)] hover:brightness-110 text-[#041322] text-xs font-semibold transition-all cursor-pointer"
            >
              Reset Filters
            </button>
          }
        />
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

            const affordable = effectiveQty > 0 && state.cash + 1e-6 >= totalCost;

            const currentNet = calculateBusinessIncomePerSec(biz, state);
            const unitNet = calculateUnitNetIncomePerSec(biz, state);
            const expectedGain = effectiveQty > 0 ? unitNet * effectiveQty : 0;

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
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <p className="text-xs text-[var(--text-secondary)]">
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
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border ${
                safePage > 1
                  ? 'bg-[var(--surface-card)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] cursor-pointer'
                  : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)]/50 text-[var(--text-secondary)]/50 cursor-not-allowed'
              }`}
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Prev</span>
            </button>
            <span className="font-mono-num text-xs text-[var(--text-primary)] px-2">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border ${
                safePage < totalPages
                  ? 'bg-[var(--surface-card)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] cursor-pointer'
                  : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)]/50 text-[var(--text-secondary)]/50 cursor-not-allowed'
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

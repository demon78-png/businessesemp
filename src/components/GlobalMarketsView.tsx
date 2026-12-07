import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Coins,
  Globe,
  Lock,
  MapPin,
  Plus,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { ALL_BUSINESSES } from '../game/catalog';
import {
  COUNTRY_MARKETS,
  MAX_BRANCH_TIER,
  WORLD_REGIONS,
  getMarketById,
} from '../game/globalCatalog';
import {
  areMarketUnlockRequirementsMet,
  calculateBranchCloseRefund,
  calculateBranchFinancialReport,
  calculateBranchOpenCost,
  calculateBranchUpgradeCost,
  calculateGlobalExpansionSummary,
  calculateMarketLicenseCost,
  calculateResearchModifiers,
  formatCurrency,
  formatRate,
  getBusinessFinancialReport,
} from '../game/formulas';
import type { GameState, MarketBranchRecord, WorldRegion } from '../types/game';
import globalBannerImg from '../assets/images/global_trade_network_1796554197907.webp';
import {
  ConfirmDialog,
  EmptyState,
  HoldToBuyButton,
  MetricCard,
  NumberDisplay,
  SectionCard,
  StatusBadge,
} from './ui';
import type { StatusTone } from './ui';

interface GlobalMarketsViewProps {
  state: GameState;
  onUnlockMarket: (marketId: string) => void;
  onOpenBranch: (marketId: string, businessId: string) => void;
  onUpgradeBranch: (branchId: string) => boolean | void;
  onCloseBranch: (branchId: string) => void;
}

type GlobalSubTab = 'markets' | 'branches' | 'performance';
type MarketStatusFilter = 'all' | 'unlocked' | 'ready' | 'locked';

const SUB_TABS: readonly { id: GlobalSubTab; label: string; shortLabel: string }[] = [
  { id: 'markets', label: 'World Markets', shortLabel: 'Markets' },
  { id: 'branches', label: 'Active Branches', shortLabel: 'Branches' },
  { id: 'performance', label: 'Regional Performance', shortLabel: 'Performance' },
];

function getConditionTone(label: string | undefined): StatusTone {
  if (label === 'Booming' || label === 'Growing') return 'positive';
  if (label === 'Cooling') return 'negative';
  return 'warning';
}

export function GlobalMarketsView({
  state,
  onUnlockMarket,
  onOpenBranch,
  onUpgradeBranch,
  onCloseBranch,
}: GlobalMarketsViewProps) {
  const [subTab, setSubTab] = useState<GlobalSubTab>('markets');
  const [selectedMarketId, setSelectedMarketId] = useState<string>('market_usa');
  const [regionFilter, setRegionFilter] = useState<WorldRegion | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<MarketStatusFilter>('all');
  const [selectedBusinessId, setSelectedBusinessId] = useState<string>('');
  const [bannerImgError, setBannerImgError] = useState(false);
  const [branchToClose, setBranchToClose] = useState<MarketBranchRecord | null>(null);

  const summary = calculateGlobalExpansionSummary(state);
  const ownedBusinesses = useMemo(
    () => ALL_BUSINESSES.filter((b) => (state.businesses[b.id]?.owned ?? 0) > 0),
    [state.businesses]
  );

  const selectedMarket = getMarketById(selectedMarketId) ?? COUNTRY_MARKETS[0];
  const selectedMarketState = state.global.markets[selectedMarket.id];
  const selectedMarketSummary = summary.byMarket[selectedMarket.id];
  const selectedMarketBranches = state.global.branches.filter(
    (b) => b.marketId === selectedMarket.id
  );
  const selectedReq = areMarketUnlockRequirementsMet(selectedMarket, state);

  const eligibleBusinessesForMarket = useMemo(() => {
    const existingIds = new Set(selectedMarketBranches.map((b) => b.businessId));
    return ownedBusinesses.filter((b) => !existingIds.has(b.id));
  }, [ownedBusinesses, selectedMarketBranches]);

  const effectiveLaunchBizId = useMemo(() => {
    if (eligibleBusinessesForMarket.some((b) => b.id === selectedBusinessId)) {
      return selectedBusinessId;
    }
    return eligibleBusinessesForMarket[0]?.id ?? '';
  }, [eligibleBusinessesForMarket, selectedBusinessId]);

  const researchMods = calculateResearchModifiers(state);
  const selectedMarketLicenseCost = calculateMarketLicenseCost(selectedMarket, state);
  const launchBizDef = ALL_BUSINESSES.find((b) => b.id === effectiveLaunchBizId);
  const launchBranchCost = launchBizDef
    ? calculateBranchOpenCost(
        selectedMarket,
        launchBizDef,
        selectedMarketBranches.length,
        researchMods.expansionCostDiscount
      )
    : 0;

  const estimatedLaunchNetPerSec = useMemo(() => {
    if (!launchBizDef) return 0;
    const report = getBusinessFinancialReport(launchBizDef, state);
    if (report.owned <= 0 || report.isShutdown) return 0;
    const demandShift = selectedMarketState?.demandShift ?? 1;
    const gross =
      report.grossRevenuePerSec *
      0.45 *
      selectedMarket.baseDemandMultiplier *
      demandShift *
      (1 + researchMods.globalDemandBonus);
    const cost =
      report.operatingCostPerSec *
      0.45 *
      selectedMarket.operatingCostMultiplier *
      (1 - researchMods.globalCostReduction);
    const preTax = gross - cost;
    const taxRelief = Math.max(
      0.35,
      1 - researchMods.taxRateReduction - researchMods.globalTaxReduction
    );
    const tax = preTax > 0 ? preTax * 0.1 * selectedMarket.taxMultiplier * taxRelief : 0;
    return preTax - tax;
  }, [
    launchBizDef,
    researchMods.globalCostReduction,
    researchMods.globalDemandBonus,
    researchMods.globalTaxReduction,
    researchMods.taxRateReduction,
    selectedMarket,
    selectedMarketState,
    state,
  ]);

  const filteredMarkets = useMemo(() => {
    return COUNTRY_MARKETS.filter((m) => {
      if (regionFilter !== 'all' && m.region !== regionFilter) return false;
      const isUnlocked = Boolean(state.global.markets[m.id]?.unlocked);
      const req = areMarketUnlockRequirementsMet(m, state);
      if (statusFilter === 'unlocked') return isUnlocked;
      if (statusFilter === 'ready') return !isUnlocked && req.met;
      if (statusFilter === 'locked') return !isUnlocked && !req.met;
      return true;
    });
  }, [regionFilter, statusFilter, state]);

  const closeTargetMarket = branchToClose ? getMarketById(branchToClose.marketId) : undefined;
  const closeTargetBiz = branchToClose
    ? ALL_BUSINESSES.find((b) => b.id === branchToClose.businessId)
    : undefined;
  const closeTargetReport = branchToClose
    ? calculateBranchFinancialReport(branchToClose, state)
    : null;

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header Banner & Sub-navigation */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="relative z-10 lg:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl sm:text-[1.75rem] font-bold tracking-tight text-[var(--text-primary)]">
                Global Expansion &amp; Markets
              </h1>
              <p className="text-sm text-[var(--text-secondary)] mt-1 max-w-2xl leading-relaxed">
                Enter 20 international country markets, open regional branches, and track demand, costs, and tax rates.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Global expansion sections"
              className="grid grid-cols-3 sm:flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] w-full sm:w-auto self-start"
            >
              {SUB_TABS.map((t) => {
                const active = subTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`global-tab-${t.id}`}
                    onClick={() => setSubTab(t.id)}
                    className={`px-2 sm:px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap text-center ${
                      active
                        ? 'bg-[var(--accent-blue)] text-[#080F20] font-bold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]'
                    }`}
                  >
                    <span className="sm:hidden">{t.shortLabel}</span>
                    <span className="hidden sm:inline">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative lg:col-span-4 h-24 lg:h-auto lg:min-h-full overflow-hidden bg-[var(--bg-primary)]">
            {!bannerImgError ? (
              <img
                src={globalBannerImg}
                alt="Global trade corridor and illuminated international logistics hubs at twilight"
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                onError={() => setBannerImgError(true)}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#10203E] via-[#0B1528] to-[#1A2948]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[var(--surface-card)] via-[#111F33]/55 to-transparent hidden lg:block" />
            <div className="absolute inset-0 bg-gradient-to-t from-[var(--surface-card)] via-transparent to-transparent lg:hidden" />
          </div>
        </div>
      </section>

      {/* KPI Strip */}
      <section aria-label="Global expansion summary" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          label="Markets Entered"
          testId="global-markets-count"
          value={`${summary.unlockedMarketsCount} / ${COUNTRY_MARKETS.length}`}
          tone="neutral"
          icon={<Globe className="w-4 h-4" />}
        />
        <MetricCard
          label="Active Branches"
          testId="global-branches-count"
          value={summary.totalBranchesCount.toLocaleString('en-US')}
          tone="blue"
          icon={<Building2 className="w-4 h-4" />}
        />
        <MetricCard
          label="Global Revenue"
          testId="global-revenue-rate"
          value={<NumberDisplay value={summary.branchGrossRevenuePerSec} kind="rate" inspectable />}
          tone="neutral"
          icon={<Coins className="w-4 h-4" />}
        />
        <MetricCard
          label="Global Net Profit"
          testId="global-net-rate"
          value={<NumberDisplay value={summary.branchNetProfitPerSec} kind="rate" inspectable />}
          tone={summary.branchNetProfitPerSec >= 0 ? 'positive' : 'negative'}
          icon={<TrendingUp className="w-4 h-4" />}
        />
      </section>

      {/* WORLD MARKETS TAB */}
      {subTab === 'markets' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Interactive World Map */}
            <SectionCard
              className="lg:col-span-7"
              contentClassName="space-y-4"
              title="International Market Map"
              action={
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent-emerald)]" aria-hidden="true" />
                    Branches
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent-blue)]" aria-hidden="true" />
                    Entered
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent-gold)]" aria-hidden="true" />
                    Ready
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--border-subtle)]" aria-hidden="true" />
                    Locked
                  </span>
                </div>
              }
            >
              <div className="relative w-full aspect-[1000/480] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] overflow-hidden">
                <svg
                  viewBox="0 0 1000 480"
                  className="w-full h-full block select-none"
                  aria-hidden="true"
                >
                  {[120, 240, 360].map((y) => (
                    <line
                      key={y}
                      x1={0}
                      y1={y}
                      x2={1000}
                      y2={y}
                      stroke="rgba(154,170,192,0.08)"
                      strokeWidth="1"
                    />
                  ))}
                  {[200, 400, 600, 800].map((x) => (
                    <line
                      key={x}
                      x1={x}
                      y1={0}
                      x2={x}
                      y2={480}
                      stroke="rgba(154,170,192,0.08)"
                      strokeWidth="1"
                    />
                  ))}
                  {/* Stylized continent silhouettes */}
                  <path
                    d="M 110 75 L 285 68 L 300 120 L 258 168 L 222 214 L 234 248 L 196 244 L 160 198 L 122 145 Z"
                    fill="#162542"
                    stroke="#26374D"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M 244 258 L 315 262 L 368 312 L 330 385 L 288 428 L 266 365 L 250 305 Z"
                    fill="#162542"
                    stroke="#26374D"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M 412 68 L 598 68 L 606 176 L 566 188 L 418 188 L 406 128 Z"
                    fill="#162542"
                    stroke="#26374D"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M 448 202 L 575 200 L 664 216 L 656 266 L 586 292 L 568 388 L 520 394 L 490 318 L 444 268 Z"
                    fill="#162542"
                    stroke="#26374D"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M 612 76 L 906 86 L 922 172 L 866 232 L 802 296 L 732 282 L 686 246 L 632 192 L 610 144 Z"
                    fill="#162542"
                    stroke="#26374D"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M 776 322 L 882 320 L 898 388 L 832 410 L 768 378 Z"
                    fill="#162542"
                    stroke="#26374D"
                    strokeWidth="1.2"
                  />
                </svg>

                {COUNTRY_MARKETS.map((m) => {
                  const isUnlocked = Boolean(state.global.markets[m.id]?.unlocked);
                  const branchCount = summary.byMarket[m.id]?.branchCount ?? 0;
                  const req = areMarketUnlockRequirementsMet(m, state);
                  const isSelected = m.id === selectedMarket.id;

                  const toneClass =
                    branchCount > 0
                      ? 'bg-[var(--accent-emerald)] text-[#080F20]'
                      : isUnlocked
                        ? 'bg-[var(--accent-blue)] text-[#080F20]'
                        : req.met
                          ? 'bg-[var(--accent-gold)] text-[#080F20]'
                          : 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]';

                  return (
                    <button
                      key={m.id}
                      type="button"
                      data-testid={`map-marker-${m.id}`}
                      aria-label={`Select ${m.name} (${m.code}) market`}
                      aria-pressed={isSelected}
                      title={`${m.name} (${m.code})`}
                      onClick={() => setSelectedMarketId(m.id)}
                      style={{
                        left: `${(m.mapX / 1000) * 100}%`,
                        top: `${(m.mapY / 480) * 100}%`,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 px-1 py-0.5 sm:px-1.5 rounded text-[8.5px] sm:text-[10px] leading-none font-mono-num font-bold transition-transform cursor-pointer ${toneClass} ${
                        isSelected ? 'ring-2 ring-white scale-115 z-20 shadow-lg' : 'hover:scale-110 z-10'
                      }`}
                    >
                      {m.code}
                    </button>
                  );
                })}
              </div>

              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Select any market node or country card below to inspect local demand, cost structure, tax rules, and launch branches. Conditions update every 15s.
              </p>
            </SectionCard>

            {/* Selected Market Inspector */}
            <SectionCard
              testId="market-inspector"
              className="lg:col-span-5"
              contentClassName="space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-mono-num text-[var(--accent-blue)] font-semibold flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {selectedMarket.code} · {selectedMarket.region}
                    </span>
                  </p>
                  <h2 className="font-display text-xl font-bold text-[var(--text-primary)] mt-0.5">
                    {selectedMarket.name}
                  </h2>
                </div>
                <StatusBadge
                  testId="inspector-condition"
                  tone={getConditionTone(selectedMarketState?.conditionLabel)}
                  label={`${selectedMarketState?.conditionLabel ?? 'Steady'} (${((selectedMarketState?.demandShift ?? 1) * 100).toFixed(0)}%)`}
                />
              </div>

              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {selectedMarket.summary}
              </p>

              {/* Market Modifiers Grid */}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3">
                  <p className="text-[var(--text-secondary)]">Base Demand</p>
                  <p className="font-mono-num text-sm font-bold text-[var(--accent-emerald)] mt-0.5">
                    {selectedMarket.baseDemandMultiplier.toFixed(2)}x
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3">
                  <p className="text-[var(--text-secondary)]">Operating Cost</p>
                  <p
                    className={`font-mono-num text-sm font-bold mt-0.5 ${
                      selectedMarket.operatingCostMultiplier <= 0.9
                        ? 'text-[var(--status-positive)]'
                        : selectedMarket.operatingCostMultiplier > 1.05
                          ? 'text-[var(--status-negative)]'
                          : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {selectedMarket.operatingCostMultiplier.toFixed(2)}x
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3">
                  <p className="text-[var(--text-secondary)]">Corporate Tax Factor</p>
                  <p
                    className={`font-mono-num text-sm font-bold mt-0.5 ${
                      selectedMarket.taxMultiplier < 0.9
                        ? 'text-[var(--accent-blue)]'
                        : selectedMarket.taxMultiplier > 1.02
                          ? 'text-[var(--accent-gold)]'
                          : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {selectedMarket.taxMultiplier.toFixed(2)}x
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3">
                  <p className="text-[var(--text-secondary)]">Growth Potential</p>
                  <p className="font-mono-num text-sm font-bold text-[var(--accent-gold)] mt-0.5">
                    +{(selectedMarket.growthPotential * 100).toFixed(0)}% / cycle
                  </p>
                </div>
              </div>

              {!selectedMarketState?.unlocked ? (
                <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                      <span>Market Entry Requirements</span>
                    </p>
                    <p className="text-[var(--text-secondary)] font-mono-num">
                      Min Lifetime Earnings: {formatCurrency(selectedMarket.unlockRequirement.minLifetimeEarnings)}
                    </p>
                    {selectedMarket.unlockRequirement.minTotalBranches && (
                      <p className="text-[var(--text-secondary)] font-mono-num">
                        Min Active Branches: {selectedMarket.unlockRequirement.minTotalBranches}
                      </p>
                    )}
                    {selectedMarket.unlockRequirement.requiredMarketId && (
                      <p className="text-[var(--text-secondary)]">
                        Prerequisite Market:{' '}
                        {getMarketById(selectedMarket.unlockRequirement.requiredMarketId)?.name}
                      </p>
                    )}
                    {!selectedReq.met && selectedReq.reason && (
                      <p className="text-[var(--status-negative)] font-medium pt-0.5">
                        {selectedReq.reason}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    data-testid={`unlock-market-${selectedMarket.id}`}
                    disabled={!selectedReq.met || state.cash + 1e-6 < selectedMarketLicenseCost}
                    onClick={() => onUnlockMarket(selectedMarket.id)}
                    className="w-full min-h-[42px] py-2.5 px-4 rounded-lg bg-[var(--accent-gold)] hover:bg-[#E1BC6A] disabled:bg-[var(--bg-secondary)] disabled:text-[var(--text-secondary)]/60 disabled:border disabled:border-[var(--border-subtle)] text-[#080F20] text-xs font-bold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                  >
                    <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                    <span>Enter Market · {formatCurrency(selectedMarketLicenseCost)}</span>
                  </button>
                </div>
              ) : (
                <div className="pt-3 border-t border-[var(--border-subtle)] space-y-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--accent-emerald)] font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>Market Licensed</span>
                    </span>
                    <span className="font-mono-num text-[var(--text-primary)]">
                      Net: {formatRate(selectedMarketSummary?.netProfitPerSec ?? 0)}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <label
                      htmlFor="launch-branch-business"
                      className="block text-xs font-semibold text-[var(--text-primary)]"
                    >
                      Open New Branch in {selectedMarket.name}
                    </label>

                    {ownedBusinesses.length === 0 ? (
                      <p className="text-xs text-[var(--text-secondary)]">
                        Purchase at least one business in the Businesses tab before launching international branches.
                      </p>
                    ) : eligibleBusinessesForMarket.length === 0 ? (
                      <p className="text-xs text-[var(--accent-emerald)]">
                        All currently owned businesses already operate branches in {selectedMarket.name}.
                      </p>
                    ) : (
                      <>
                        <select
                          id="launch-branch-business"
                          data-testid="launch-branch-select"
                          value={effectiveLaunchBizId}
                          onChange={(e) => setSelectedBusinessId(e.target.value)}
                          className="w-full min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent-blue)] focus:outline-none"
                        >
                          {eligibleBusinessesForMarket.map((biz) => (
                            <option key={biz.id} value={biz.id}>
                              {biz.name} ({state.businesses[biz.id]?.owned ?? 0} domestic units)
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-mono-num">
                          <span>Est. Regional Profit</span>
                          <span
                            className={
                              estimatedLaunchNetPerSec >= 0
                                ? 'text-[var(--status-positive)]'
                                : 'text-[var(--status-negative)]'
                            }
                          >
                            {formatRate(estimatedLaunchNetPerSec)}
                          </span>
                        </div>

                        <button
                          type="button"
                          data-testid="open-branch-btn"
                          disabled={!effectiveLaunchBizId || state.cash + 1e-6 < launchBranchCost}
                          onClick={() =>
                            effectiveLaunchBizId &&
                            onOpenBranch(selectedMarket.id, effectiveLaunchBizId)
                          }
                          className="w-full min-h-[42px] py-2.5 px-4 rounded-lg bg-[var(--accent-emerald)] hover:bg-[#2FD8A6] disabled:bg-[var(--bg-secondary)] disabled:text-[var(--text-secondary)]/60 disabled:border disabled:border-[var(--border-subtle)] text-[#080F20] text-xs font-bold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                          <span>Open Branch · {formatCurrency(launchBranchCost)}</span>
                        </button>
                      </>
                    )}
                  </div>

                  {selectedMarketBranches.length > 0 && (
                    <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        Branches in {selectedMarket.name} ({selectedMarketBranches.length})
                      </p>
                      <div className="space-y-2">
                        {selectedMarketBranches.map((branch) => {
                          const biz = ALL_BUSINESSES.find((b) => b.id === branch.businessId);
                          const rep = calculateBranchFinancialReport(branch, state);
                          const upgCost = biz
                            ? calculateBranchUpgradeCost(
                                selectedMarket,
                                biz,
                                branch.tier,
                                researchMods.expansionCostDiscount
                              )
                            : 0;
                          return (
                            <div
                              key={branch.id}
                              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-[var(--text-primary)] truncate">
                                  {biz?.name ?? branch.businessId} · Tier {branch.tier}
                                </p>
                                <p className="font-mono-num text-[var(--accent-emerald)]">
                                  {formatRate(rep.netProfitPerSec)} net
                                </p>
                              </div>
                              <HoldToBuyButton
                                indicatorTone="blue"
                                disabled={
                                  branch.tier >= MAX_BRANCH_TIER || state.cash + 1e-6 < upgCost
                                }
                                onPurchase={() => onUpgradeBranch(branch.id)}
                                className="min-h-[34px] px-2.5 py-1.5 rounded-md bg-[var(--accent-blue)] hover:bg-[#52B6F6] disabled:bg-[var(--surface-card)] disabled:text-[var(--text-secondary)]/60 text-[#080F20] font-bold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                              >
                                {branch.tier >= MAX_BRANCH_TIER
                                  ? 'Max Tier'
                                  : `Expand · ${formatCurrency(upgCost)}`}
                              </HoldToBuyButton>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </SectionCard>
          </div>

          {/* 20-Market Filterable Directory */}
          <SectionCard
            title={`Global Market Directory (${filteredMarkets.length} / ${COUNTRY_MARKETS.length})`}
            contentClassName="space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => setRegionFilter('all')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    regionFilter === 'all'
                      ? 'bg-[var(--accent-blue)] text-[#080F20] font-bold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  All Regions
                </button>
                {WORLD_REGIONS.map((region) => (
                  <button
                    key={region}
                    type="button"
                    onClick={() => setRegionFilter(region)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      regionFilter === region
                        ? 'bg-[var(--accent-blue)] text-[#080F20] font-bold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {region}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)]">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'unlocked', label: 'Entered' },
                    { id: 'ready', label: 'Ready' },
                    { id: 'locked', label: 'Locked' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStatusFilter(st.id)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      statusFilter === st.id
                        ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredMarkets.length === 0 ? (
              <EmptyState
                icon={<Globe className="w-5 h-5" />}
                title="No Markets Match This Filter"
                description="Try selecting All Regions or All statuses to browse all 20 international markets."
                action={
                  <button
                    type="button"
                    onClick={() => {
                      setRegionFilter('all');
                      setStatusFilter('all');
                    }}
                    className="px-3.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                  >
                    Reset Filters
                  </button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {filteredMarkets.map((m) => {
                  const mState = state.global.markets[m.id];
                  const isUnlocked = Boolean(mState?.unlocked);
                  const req = areMarketUnlockRequirementsMet(m, state);
                  const mSum = summary.byMarket[m.id];
                  const isSelected = m.id === selectedMarket.id;

                  return (
                    <button
                      key={m.id}
                      type="button"
                      data-testid={`market-card-${m.id}`}
                      onClick={() => setSelectedMarketId(m.id)}
                      className={`text-left rounded-xl border p-4 transition-colors cursor-pointer space-y-2 ${
                        isSelected
                          ? 'bg-[#38A9F4]/12 border-[#38A9F4]/60'
                          : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)] hover:border-[#38A9F4]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-num text-xs font-bold text-[var(--accent-blue)]">
                          {m.code} · {m.region}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            isUnlocked
                              ? 'text-[var(--status-positive)]'
                              : req.met
                                ? 'text-[var(--accent-gold)]'
                                : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {isUnlocked ? `${mSum?.branchCount ?? 0} br` : req.met ? 'Ready' : 'Locked'}
                        </span>
                      </div>
                      <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
                        {m.name}
                      </p>
                      <div className="flex items-center justify-between text-[11px] font-mono-num text-[var(--text-secondary)]">
                        <span>Dem {m.baseDemandMultiplier.toFixed(2)}x</span>
                        <span>Cost {m.operatingCostMultiplier.toFixed(2)}x</span>
                        <span>Tax {m.taxMultiplier.toFixed(2)}x</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {/* ACTIVE BRANCHES TAB */}
      {subTab === 'branches' && (
        <SectionCard
          title="International Branch Network"
          description={`Scale regional capacity up to Tier ${MAX_BRANCH_TIER} or close branches for a 50% capital refund`}
          action={
            <span className="font-mono-num text-xs text-[var(--text-secondary)]">
              Asset Value: <NumberDisplay value={summary.branchAssetValue} inspectable />
            </span>
          }
        >
          {state.global.branches.length === 0 ? (
            <EmptyState
              icon={<Building2 className="w-6 h-6" />}
              title="No international branches opened yet"
              description="Select an entered market on the World Markets map to expand any owned business abroad."
              action={
                <button
                  type="button"
                  onClick={() => setSubTab('markets')}
                  className="px-4 py-2 rounded-lg bg-[var(--accent-emerald)] hover:bg-[#2FD8A6] text-[#080F20] text-xs font-bold transition-colors cursor-pointer"
                >
                  Explore World Markets
                </button>
              }
            />
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {state.global.branches.map((branch) => {
                const market = getMarketById(branch.marketId);
                const biz = ALL_BUSINESSES.find((b) => b.id === branch.businessId);
                const rep = calculateBranchFinancialReport(branch, state);
                const upgradeCost =
                  market && biz
                    ? calculateBranchUpgradeCost(
                        market,
                        biz,
                        branch.tier,
                        researchMods.expansionCostDiscount
                      )
                    : 0;
                const refund = calculateBranchCloseRefund(branch);
                const canUpgrade =
                  branch.tier < MAX_BRANCH_TIER && state.cash + 1e-6 >= upgradeCost;

                return (
                  <article
                    key={branch.id}
                    data-testid={`branch-row-${branch.id}`}
                    className="py-4 first:pt-1 last:pb-1 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num text-xs font-bold text-[var(--accent-blue)]">
                          {market?.code ?? branch.marketId}
                        </span>
                        <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                          {biz?.name ?? branch.businessId} — {market?.name ?? branch.marketId}
                        </h3>
                        <StatusBadge
                          label={`Tier ${branch.tier} / ${MAX_BRANCH_TIER}`}
                          tone="gold"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-mono-num text-[var(--text-secondary)]">
                        <span className="text-[var(--text-primary)]">
                          Rev {formatRate(rep.grossRevenuePerSec)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[var(--status-negative)]">
                          Cost -{formatRate(rep.operatingCostPerSec)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[var(--accent-gold)]">Tax -{formatRate(rep.taxPerSec)}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            rep.netProfitPerSec >= 0
                              ? 'text-[var(--status-positive)] font-semibold'
                              : 'text-[var(--status-negative)] font-semibold'
                          }
                        >
                          Net {formatRate(rep.netProfitPerSec)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <HoldToBuyButton
                        data-testid={`branch-upgrade-${branch.id}`}
                        indicatorTone="blue"
                        disabled={!canUpgrade}
                        onPurchase={() => onUpgradeBranch(branch.id)}
                        className="min-h-[38px] px-3.5 py-2 rounded-lg bg-[var(--accent-blue)] hover:bg-[#52B6F6] disabled:bg-[var(--bg-secondary)] disabled:text-[var(--text-secondary)]/60 text-[#080F20] text-xs font-bold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <TrendingUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {branch.tier >= MAX_BRANCH_TIER
                            ? 'Max Tier'
                            : `Expand · ${formatCurrency(upgradeCost)}`}
                        </span>
                      </HoldToBuyButton>

                      <button
                        type="button"
                        data-testid={`branch-close-${branch.id}`}
                        onClick={() => setBranchToClose(branch)}
                        className="min-h-[38px] px-3.5 py-2 rounded-lg border border-[#F16B75]/35 bg-[#F16B75]/12 hover:bg-[#F16B75]/22 text-[#F68D95] text-xs font-semibold font-mono-num transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Close · +{formatCurrency(refund)}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </SectionCard>
      )}

      {/* REGIONAL PERFORMANCE TAB */}
      {subTab === 'performance' && (
        <SectionCard
          title="20-Market Conditions & Regional P&L"
          description="Compare demand, operating cost, corporate tax multipliers, and live regional profit across every country"
        >
          <div className="overflow-x-auto -mx-2 px-2">
            <table data-testid="global-performance-table" className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  <th className="py-2 pr-3 font-medium">Market</th>
                  <th className="py-2 px-2 font-medium">Region</th>
                  <th className="py-2 px-2 font-medium">Condition</th>
                  <th className="py-2 px-2 font-medium text-right">Demand</th>
                  <th className="py-2 px-2 font-medium text-right">Op. Cost</th>
                  <th className="py-2 px-2 font-medium text-right">Tax</th>
                  <th className="py-2 px-2 font-medium text-right">Branches</th>
                  <th className="py-2 pl-2 font-medium text-right">Net / sec</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/60">
                {COUNTRY_MARKETS.map((m) => {
                  const mState = state.global.markets[m.id];
                  const mSum = summary.byMarket[m.id];
                  const isUnlocked = Boolean(mState?.unlocked);
                  return (
                    <tr key={m.id} className="hover:bg-[var(--surface-elevated)]/40 transition-colors">
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedMarketId(m.id);
                            setSubTab('markets');
                          }}
                          className="font-medium text-[var(--text-primary)] hover:text-[var(--accent-blue)] cursor-pointer text-left"
                        >
                          <span className="font-mono-num text-[var(--accent-blue)] mr-1.5">{m.code}</span>
                          {m.name}
                        </button>
                      </td>
                      <td className="py-2.5 px-2 text-[var(--text-secondary)] whitespace-nowrap">{m.region}</td>
                      <td className="py-2.5 px-2 font-mono-num whitespace-nowrap">
                        <StatusBadge
                          tone={getConditionTone(mState?.conditionLabel)}
                          label={`${mState?.conditionLabel ?? 'Steady'} (${((mState?.demandShift ?? 1) * 100).toFixed(0)}%)`}
                        />
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-[var(--text-primary)]">
                        {m.baseDemandMultiplier.toFixed(2)}x
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-[var(--text-primary)]">
                        {m.operatingCostMultiplier.toFixed(2)}x
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-[var(--text-primary)]">
                        {m.taxMultiplier.toFixed(2)}x
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-[var(--text-secondary)]">
                        {isUnlocked ? mSum?.branchCount ?? 0 : 'Locked'}
                      </td>
                      <td
                        className={`py-2.5 pl-2 text-right font-mono-num font-semibold whitespace-nowrap ${
                          (mSum?.netProfitPerSec ?? 0) > 0
                            ? 'text-[var(--status-positive)]'
                            : (mSum?.netProfitPerSec ?? 0) < 0
                              ? 'text-[var(--status-negative)]'
                              : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {formatRate(mSum?.netProfitPerSec ?? 0)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {/* Confirm Branch Closure Dialog */}
      {branchToClose && (
        <ConfirmDialog
          title="Close International Branch?"
          titleId="close-branch-dialog-title"
          subtitle={`${closeTargetBiz?.name ?? branchToClose.businessId} · ${closeTargetMarket?.name ?? branchToClose.marketId}`}
          testId="confirm-close-branch-dialog"
          onClose={() => setBranchToClose(null)}
          accentBorderClass="border-[#F16B75]/45"
          icon={
            <div className="w-11 h-11 rounded-xl bg-[#F16B75]/14 border border-[#F16B75]/35 flex items-center justify-center text-[var(--status-negative)]">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
          }
          footer={
            <>
              <button
                type="button"
                onClick={() => setBranchToClose(null)}
                className="min-h-[42px] px-4 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--bg-secondary)] text-[var(--text-primary)] text-xs font-semibold cursor-pointer"
              >
                Keep Branch
              </button>
              <button
                type="button"
                data-testid="confirm-close-branch-btn"
                onClick={() => {
                  onCloseBranch(branchToClose.id);
                  setBranchToClose(null);
                }}
                className="min-h-[42px] px-4 py-2 rounded-lg bg-[var(--status-negative)] hover:bg-[#F5828B] text-[#080F20] text-xs font-bold cursor-pointer"
              >
                Close &amp; Refund +{formatCurrency(calculateBranchCloseRefund(branchToClose))}
              </button>
            </>
          }
        >
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            Closing this Tier {branchToClose.tier} regional branch ends its{' '}
            <span className="font-mono-num text-[var(--text-primary)] font-semibold">
              {formatRate(closeTargetReport?.netProfitPerSec ?? 0)}
            </span>{' '}
            net profit stream and returns a 50% capital refund to liquid cash.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

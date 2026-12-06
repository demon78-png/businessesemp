import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Globe,
  Lock,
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
import type { GameState, WorldRegion } from '../types/game';
import globalBannerImg from '../assets/images/global_trade_network_1796554197907.jpg';

interface GlobalMarketsViewProps {
  state: GameState;
  onUnlockMarket: (marketId: string) => void;
  onOpenBranch: (marketId: string, businessId: string) => void;
  onUpgradeBranch: (branchId: string) => void;
  onCloseBranch: (branchId: string) => void;
}

type GlobalSubTab = 'markets' | 'branches' | 'performance';
type MarketStatusFilter = 'all' | 'unlocked' | 'ready' | 'locked';

const SUB_TABS: readonly { id: GlobalSubTab; label: string; shortLabel: string }[] = [
  { id: 'markets', label: 'World Markets', shortLabel: 'Markets' },
  { id: 'branches', label: 'Active Branches', shortLabel: 'Branches' },
  { id: 'performance', label: 'Regional Performance', shortLabel: 'Performance' },
];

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

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header Banner & Sub-navigation */}
      <section className="relative overflow-hidden rounded-xl border border-slate-800/80 bg-[#0D1628]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="relative z-10 lg:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-white">
                Global Expansion & Markets
              </h1>
              <p className="text-sm text-slate-300 mt-1 max-w-2xl">
                Enter 20 international country markets, open regional branches, and track demand, costs, and tax rates
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Global expansion sections"
              className="grid grid-cols-3 sm:flex items-center gap-1 p-1 rounded-xl bg-[#0A1222]/90 border border-slate-800/80 w-full sm:w-auto self-start"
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
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="sm:hidden">{t.shortLabel}</span>
                    <span className="hidden sm:inline">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative lg:col-span-4 h-24 lg:h-auto lg:min-h-full overflow-hidden bg-slate-950">
            {!bannerImgError ? (
              <img
                src={globalBannerImg}
                alt="Global trade corridor and illuminated international logistics hubs at twilight"
                referrerPolicy="no-referrer"
                onError={() => setBannerImgError(true)}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#10203E] via-[#0B1528] to-[#1A2948]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#0D1628] via-[#0D1628]/45 to-transparent hidden lg:block" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D1628] via-transparent to-transparent lg:hidden" />
          </div>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Markets Entered</p>
          <p data-testid="global-markets-count" className="font-mono-num text-xl font-bold text-white mt-1">
            {summary.unlockedMarketsCount} / {COUNTRY_MARKETS.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Active Branches</p>
          <p data-testid="global-branches-count" className="font-mono-num text-xl font-bold text-blue-400 mt-1">
            {summary.totalBranchesCount}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Global Revenue / sec</p>
          <p data-testid="global-revenue-rate" className="font-mono-num text-xl font-bold text-white mt-1">
            +{formatRate(summary.branchGrossRevenuePerSec)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4">
          <p className="text-xs text-slate-400">Global Net Profit / sec</p>
          <p
            data-testid="global-net-rate"
            className={`font-mono-num text-xl font-bold mt-1 ${
              summary.branchNetProfitPerSec >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatRate(summary.branchNetProfitPerSec)}
          </p>
        </div>
      </section>

      {/* WORLD MARKETS TAB */}
      {subTab === 'markets' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Interactive World Map */}
            <section className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                  <Globe className="w-4 h-4 text-blue-400" aria-hidden="true" />
                  <span>International Market Map</span>
                </h2>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" aria-hidden="true" />
                    Active Branches
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-400" aria-hidden="true" />
                    Entered
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400" aria-hidden="true" />
                    Ready
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-500" aria-hidden="true" />
                    Locked
                  </span>
                </div>
              </div>

              <div className="relative w-full aspect-[1000/480] rounded-lg bg-[#070D19] overflow-hidden">
                <svg
                  viewBox="0 0 1000 480"
                  className="w-full h-full block select-none"
                  aria-hidden="true"
                >
                  {/* Subtle coordinate grid */}
                  {[120, 240, 360].map((y) => (
                    <line
                      key={y}
                      x1={0}
                      y1={y}
                      x2={1000}
                      y2={y}
                      stroke="rgba(148,163,184,0.08)"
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
                      stroke="rgba(148,163,184,0.08)"
                      strokeWidth="1"
                    />
                  ))}
                  {/* Stylized continent silhouettes */}
                  {/* North & Central America */}
                  <path
                    d="M 110 75 L 285 68 L 300 120 L 258 168 L 222 214 L 234 248 L 196 244 L 160 198 L 122 145 Z"
                    fill="#162542"
                    stroke="#243B63"
                    strokeWidth="1.2"
                  />
                  {/* South America */}
                  <path
                    d="M 244 258 L 315 262 L 368 312 L 330 385 L 288 428 L 266 365 L 250 305 Z"
                    fill="#162542"
                    stroke="#243B63"
                    strokeWidth="1.2"
                  />
                  {/* Europe */}
                  <path
                    d="M 412 68 L 598 68 L 606 176 L 566 188 L 418 188 L 406 128 Z"
                    fill="#162542"
                    stroke="#243B63"
                    strokeWidth="1.2"
                  />
                  {/* Africa & Middle East */}
                  <path
                    d="M 448 202 L 575 200 L 664 216 L 656 266 L 586 292 L 568 388 L 520 394 L 490 318 L 444 268 Z"
                    fill="#162542"
                    stroke="#243B63"
                    strokeWidth="1.2"
                  />
                  {/* Asia */}
                  <path
                    d="M 612 76 L 906 86 L 922 172 L 866 232 L 802 296 L 732 282 L 686 246 L 632 192 L 610 144 Z"
                    fill="#162542"
                    stroke="#243B63"
                    strokeWidth="1.2"
                  />
                  {/* Australia */}
                  <path
                    d="M 776 322 L 882 320 L 898 388 L 832 410 L 768 378 Z"
                    fill="#162542"
                    stroke="#243B63"
                    strokeWidth="1.2"
                  />
                </svg>

                {/* Accessible Map Marker Buttons */}
                {COUNTRY_MARKETS.map((m) => {
                  const isUnlocked = Boolean(state.global.markets[m.id]?.unlocked);
                  const branchCount = summary.byMarket[m.id]?.branchCount ?? 0;
                  const req = areMarketUnlockRequirementsMet(m, state);
                  const isSelected = m.id === selectedMarket.id;

                  const toneClass =
                    branchCount > 0
                      ? 'bg-emerald-400 text-slate-950'
                      : isUnlocked
                        ? 'bg-blue-400 text-slate-950'
                        : req.met
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-600 text-slate-100';

                  return (
                    <button
                      key={m.id}
                      type="button"
                      data-testid={`map-marker-${m.id}`}
                      aria-label={`Select ${m.name} (${m.code}) market`}
                      onClick={() => setSelectedMarketId(m.id)}
                      style={{
                        left: `${(m.mapX / 1000) * 100}%`,
                        top: `${(m.mapY / 480) * 100}%`,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 px-1 py-0.5 sm:px-1.5 rounded text-[8.5px] sm:text-[10px] leading-none font-mono-num font-bold transition-transform cursor-pointer focus:outline-none focus:ring-2 focus:ring-white ${toneClass} ${
                        isSelected ? 'ring-2 ring-white scale-115 z-10' : 'hover:scale-110'
                      }`}
                    >
                      {m.code}
                    </button>
                  );
                })}
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                Select any market node or country card below to inspect local demand, cost structure, tax rules, and launch branches. Conditions update every 15s.
              </p>
            </section>

            {/* Selected Market Inspector */}
            <section
              data-testid="market-inspector"
              className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-mono-num text-blue-400 font-semibold">
                    {selectedMarket.code} · {selectedMarket.region}
                  </p>
                  <h2 className="font-display text-xl font-bold text-white mt-0.5">
                    {selectedMarket.name}
                  </h2>
                </div>
                <span
                  data-testid="inspector-condition"
                  className={`font-mono-num text-xs font-semibold ${
                    selectedMarketState?.conditionLabel === 'Booming' ||
                    selectedMarketState?.conditionLabel === 'Growing'
                      ? 'text-emerald-400'
                      : selectedMarketState?.conditionLabel === 'Cooling'
                        ? 'text-rose-400'
                        : 'text-amber-400'
                  }`}
                >
                  {selectedMarketState?.conditionLabel ?? 'Steady'} (
                  {((selectedMarketState?.demandShift ?? 1) * 100).toFixed(0)}%)
                </span>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">{selectedMarket.summary}</p>

              {/* Market Modifiers Grid */}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg bg-slate-900/75 p-3">
                  <p className="text-slate-400">Base Demand</p>
                  <p className="font-mono-num text-sm font-bold text-emerald-400 mt-0.5">
                    {selectedMarket.baseDemandMultiplier.toFixed(2)}x
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/75 p-3">
                  <p className="text-slate-400">Operating Cost</p>
                  <p
                    className={`font-mono-num text-sm font-bold mt-0.5 ${
                      selectedMarket.operatingCostMultiplier <= 0.9
                        ? 'text-emerald-400'
                        : selectedMarket.operatingCostMultiplier > 1.05
                          ? 'text-rose-400'
                          : 'text-slate-100'
                    }`}
                  >
                    {selectedMarket.operatingCostMultiplier.toFixed(2)}x
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/75 p-3">
                  <p className="text-slate-400">Corporate Tax Factor</p>
                  <p
                    className={`font-mono-num text-sm font-bold mt-0.5 ${
                      selectedMarket.taxMultiplier < 0.9
                        ? 'text-blue-400'
                        : selectedMarket.taxMultiplier > 1.02
                          ? 'text-amber-400'
                          : 'text-slate-100'
                    }`}
                  >
                    {selectedMarket.taxMultiplier.toFixed(2)}x
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/75 p-3">
                  <p className="text-slate-400">Growth Potential</p>
                  <p className="font-mono-num text-sm font-bold text-amber-400 mt-0.5">
                    +{(selectedMarket.growthPotential * 100).toFixed(0)}% / cycle
                  </p>
                </div>
              </div>

              {!selectedMarketState?.unlocked ? (
                <div className="pt-3 border-t border-slate-800/80 space-y-3">
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-slate-200 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                      <span>Market Entry Requirements</span>
                    </p>
                    <p className="text-slate-400 font-mono-num">
                      Min Lifetime Earnings: {formatCurrency(selectedMarket.unlockRequirement.minLifetimeEarnings)}
                    </p>
                    {selectedMarket.unlockRequirement.minTotalBranches && (
                      <p className="text-slate-400 font-mono-num">
                        Min Active Branches: {selectedMarket.unlockRequirement.minTotalBranches}
                      </p>
                    )}
                    {selectedMarket.unlockRequirement.requiredMarketId && (
                      <p className="text-slate-400">
                        Prerequisite Market:{' '}
                        {getMarketById(selectedMarket.unlockRequirement.requiredMarketId)?.name}
                      </p>
                    )}
                    {!selectedReq.met && selectedReq.reason && (
                      <p className="text-rose-400 font-medium pt-0.5">{selectedReq.reason}</p>
                    )}
                  </div>

                  <button
                    type="button"
                    data-testid={`unlock-market-${selectedMarket.id}`}
                    disabled={!selectedReq.met || state.cash + 1e-6 < selectedMarketLicenseCost}
                    onClick={() => onUnlockMarket(selectedMarket.id)}
                    className="w-full py-2.5 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-bold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                  >
                    <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                    <span>Enter Market · {formatCurrency(selectedMarketLicenseCost)}</span>
                  </button>
                </div>
              ) : (
                <div className="pt-3 border-t border-slate-800/80 space-y-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-emerald-400 font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>Market Licensed</span>
                    </span>
                    <span className="font-mono-num text-slate-300">
                      Net: {formatRate(selectedMarketSummary?.netProfitPerSec ?? 0)}
                    </span>
                  </div>

                  {/* Launch Branch Control */}
                  <div className="space-y-2.5">
                    <label
                      htmlFor="launch-branch-business"
                      className="block text-xs font-semibold text-slate-200"
                    >
                      Open New Branch in {selectedMarket.name}
                    </label>

                    {ownedBusinesses.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        Purchase at least one business in the Businesses tab before launching international branches.
                      </p>
                    ) : eligibleBusinessesForMarket.length === 0 ? (
                      <p className="text-xs text-emerald-400">
                        All currently owned businesses already operate branches in {selectedMarket.name}.
                      </p>
                    ) : (
                      <>
                        <select
                          id="launch-branch-business"
                          data-testid="launch-branch-select"
                          value={effectiveLaunchBizId}
                          onChange={(e) => setSelectedBusinessId(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                        >
                          {eligibleBusinessesForMarket.map((biz) => (
                            <option key={biz.id} value={biz.id}>
                              {biz.name} ({state.businesses[biz.id]?.owned ?? 0} domestic units)
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center justify-between text-xs text-slate-400 font-mono-num">
                          <span>Est. Regional Profit</span>
                          <span
                            className={
                              estimatedLaunchNetPerSec >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }
                          >
                            {formatRate(estimatedLaunchNetPerSec)}
                          </span>
                        </div>

                        <button
                          type="button"
                          data-testid="open-branch-btn"
                          disabled={
                            !effectiveLaunchBizId || state.cash + 1e-6 < launchBranchCost
                          }
                          onClick={() =>
                            effectiveLaunchBizId &&
                            onOpenBranch(selectedMarket.id, effectiveLaunchBizId)
                          }
                          className="w-full py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-bold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                          <span>Open Branch · {formatCurrency(launchBranchCost)}</span>
                        </button>
                      </>
                    )}
                  </div>

                  {/* Active Branches inside Selected Market */}
                  {selectedMarketBranches.length > 0 && (
                    <div className="pt-3 border-t border-slate-800/80 space-y-2">
                      <p className="text-xs font-semibold text-slate-200">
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
                              className="rounded-lg bg-slate-900/75 p-3 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-white truncate">
                                  {biz?.name ?? branch.businessId} · Tier {branch.tier}
                                </p>
                                <p className="font-mono-num text-emerald-400">
                                  {formatRate(rep.netProfitPerSec)} net
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={
                                  branch.tier >= MAX_BRANCH_TIER || state.cash + 1e-6 < upgCost
                                }
                                onClick={() => onUpgradeBranch(branch.id)}
                                className="px-2.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                              >
                                {branch.tier >= MAX_BRANCH_TIER
                                  ? 'Max Tier'
                                  : `Expand · ${formatCurrency(upgCost)}`}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* 20-Market Filterable Directory */}
          <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col gap-3">
              <h2 className="font-display text-lg font-semibold text-white whitespace-nowrap">
                Global Market Directory ({filteredMarkets.length} / {COUNTRY_MARKETS.length})
              </h2>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-950/60 overflow-x-auto max-w-full">
                  <button
                    type="button"
                    onClick={() => setRegionFilter('all')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      regionFilter === 'all' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    All Regions
                  </button>
                  {WORLD_REGIONS.map((region) => (
                    <button
                      key={region}
                      type="button"
                      onClick={() => setRegionFilter(region)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        regionFilter === region
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {region}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-950/60">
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
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        statusFilter === st.id
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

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
                    className={`text-left rounded-xl p-4 transition-colors cursor-pointer space-y-2 ${
                      isSelected
                        ? 'bg-blue-600/20 ring-1 ring-blue-500/70'
                        : 'bg-slate-900/70 hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-xs font-bold text-blue-400">
                        {m.code} · {m.region}
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          isUnlocked
                            ? 'text-emerald-400'
                            : req.met
                              ? 'text-amber-400'
                              : 'text-slate-500'
                        }`}
                      >
                        {isUnlocked ? `${mSum?.branchCount ?? 0} br` : req.met ? 'Ready' : 'Locked'}
                      </span>
                    </div>
                    <p className="font-display text-sm font-semibold text-white">{m.name}</p>
                    <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-400">
                      <span>Dem {m.baseDemandMultiplier.toFixed(2)}x</span>
                      <span>Cost {m.operatingCostMultiplier.toFixed(2)}x</span>
                      <span>Tax {m.taxMultiplier.toFixed(2)}x</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ACTIVE BRANCHES TAB */}
      {subTab === 'branches' && (
        <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                International Branch Network
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Scale regional capacity up to Tier {MAX_BRANCH_TIER} or close branches for a 50% capital refund
              </p>
            </div>
            <span className="font-mono-num text-xs text-slate-400">
              Asset Value: {formatCurrency(summary.branchAssetValue)}
            </span>
          </div>

          {state.global.branches.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <Building2 className="w-8 h-8 text-slate-600 mx-auto" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-200">
                  No international branches opened yet
                </p>
                <p className="text-xs text-slate-400">
                  Select an entered market on the World Markets map to expand any owned business abroad.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('markets')}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer"
              >
                Explore World Markets
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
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
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        <span className="font-mono-num text-xs font-bold text-blue-400">
                          {market?.code ?? branch.marketId}
                        </span>
                        <h3 className="font-display text-base font-semibold text-white">
                          {biz?.name ?? branch.businessId} — {market?.name ?? branch.marketId}
                        </h3>
                        <span className="font-mono-num text-xs text-amber-400">
                          Tier {branch.tier} / {MAX_BRANCH_TIER}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-mono-num text-slate-400">
                        <span className="text-slate-200">
                          Rev {formatRate(rep.grossRevenuePerSec)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-rose-400">
                          Cost -{formatRate(rep.operatingCostPerSec)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-400">Tax -{formatRate(rep.taxPerSec)}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            rep.netProfitPerSec >= 0
                              ? 'text-emerald-400 font-semibold'
                              : 'text-rose-400 font-semibold'
                          }
                        >
                          Net {formatRate(rep.netProfitPerSec)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        data-testid={`branch-upgrade-${branch.id}`}
                        disabled={!canUpgrade}
                        onClick={() => onUpgradeBranch(branch.id)}
                        className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold font-mono-num transition-colors cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {branch.tier >= MAX_BRANCH_TIER
                            ? 'Max Tier'
                            : `Expand · ${formatCurrency(upgradeCost)}`}
                        </span>
                      </button>

                      <button
                        type="button"
                        data-testid={`branch-close-${branch.id}`}
                        onClick={() => onCloseBranch(branch.id)}
                        className="px-3.5 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold font-mono-num transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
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
        </section>
      )}

      {/* REGIONAL PERFORMANCE TAB */}
      {subTab === 'performance' && (
        <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                20-Market Conditions & Regional P&L
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Compare demand, operating cost, corporate tax multipliers, and live regional profit across every country
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table data-testid="global-performance-table" className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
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
              <tbody className="divide-y divide-slate-800/70">
                {COUNTRY_MARKETS.map((m) => {
                  const mState = state.global.markets[m.id];
                  const mSum = summary.byMarket[m.id];
                  const isUnlocked = Boolean(mState?.unlocked);
                  return (
                    <tr key={m.id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedMarketId(m.id);
                            setSubTab('markets');
                          }}
                          className="font-medium text-slate-100 hover:text-blue-400 cursor-pointer text-left"
                        >
                          <span className="font-mono-num text-blue-400 mr-1.5">{m.code}</span>
                          {m.name}
                        </button>
                      </td>
                      <td className="py-2.5 px-2 text-slate-400 whitespace-nowrap">{m.region}</td>
                      <td className="py-2.5 px-2 font-mono-num whitespace-nowrap">
                        <span
                          className={
                            mState?.conditionLabel === 'Booming' ||
                            mState?.conditionLabel === 'Growing'
                              ? 'text-emerald-400'
                              : mState?.conditionLabel === 'Cooling'
                                ? 'text-rose-400'
                                : 'text-amber-400'
                          }
                        >
                          {mState?.conditionLabel ?? 'Steady'} (
                          {((mState?.demandShift ?? 1) * 100).toFixed(0)}%)
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-slate-200">
                        {m.baseDemandMultiplier.toFixed(2)}x
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-slate-200">
                        {m.operatingCostMultiplier.toFixed(2)}x
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-slate-200">
                        {m.taxMultiplier.toFixed(2)}x
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-slate-300">
                        {isUnlocked ? mSum?.branchCount ?? 0 : 'Locked'}
                      </td>
                      <td
                        className={`py-2.5 pl-2 text-right font-mono-num font-semibold whitespace-nowrap ${
                          (mSum?.netProfitPerSec ?? 0) > 0
                            ? 'text-emerald-400'
                            : (mSum?.netProfitPerSec ?? 0) < 0
                              ? 'text-rose-400'
                              : 'text-slate-500'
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
        </section>
      )}
    </div>
  );
}

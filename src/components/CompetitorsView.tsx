import { useMemo, useState } from 'react';
import {
  Activity,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  RefreshCw,
  ShieldCheck,
  Tag,
  Trophy,
} from 'lucide-react';
import {
  COMPETITOR_DIFFICULTIES,
  COMPETITOR_PROFILES,
  PRICING_STANCE_CONFIG,
  getCompetitorProfileById,
} from '../game/competitorCatalog';
import {
  calculateCompetitorAcquisitionCost,
  calculateCompetitorResearchCost,
  calculateMarketCompetitionSummary,
  formatCurrency,
  formatRate,
} from '../game/formulas';
import type {
  CompetitorActionType,
  CompetitorDifficultyId,
  GameState,
  PricingStance,
} from '../types/game';

interface CompetitorsViewProps {
  state: GameState;
  onSelectDifficulty: (difficulty: CompetitorDifficultyId, resetRivals?: boolean) => void;
  onSetPricingStance: (stance: PricingStance) => void;
}

type CompetitorsSubTab = 'rankings' | 'profiles' | 'activity';
type ActivityFilter = 'all' | CompetitorActionType;

const BAR_COLORS: Record<string, string> = {
  player: 'bg-emerald-500',
  comp_titan: 'bg-amber-400',
  comp_global_corp: 'bg-blue-500',
  comp_apex: 'bg-teal-400',
  comp_vertex: 'bg-violet-500',
  comp_meridian: 'bg-cyan-400',
  comp_nova: 'bg-rose-400',
};

const ACTION_LABELS: Record<CompetitorActionType, string> = {
  expand: 'Expansion',
  hire: 'Hiring',
  research: 'R&D',
  pricing: 'Pricing',
  market_entry: 'Global',
  acquire: 'M&A Buyout',
};

const PRICING_ORDER: readonly PricingStance[] = ['discount', 'balanced', 'premium'];

export function CompetitorsView({
  state,
  onSelectDifficulty,
  onSetPricingStance,
}: CompetitorsViewProps) {
  const [subTab, setSubTab] = useState<CompetitorsSubTab>('rankings');
  const [selectedRivalId, setSelectedRivalId] = useState<string>(COMPETITOR_PROFILES[0].id);
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const [showRulesMatrix, setShowRulesMatrix] = useState(false);

  const summary = useMemo(() => calculateMarketCompetitionSummary(state), [state]);
  const currentDiff = summary.difficultyConfig;
  const leadingRival = useMemo(
    () => summary.rankings.find((r) => !r.isPlayer) ?? summary.rankings[0],
    [summary.rankings]
  );

  const selectedRival = useMemo(
    () =>
      state.competitors.rivals.find((r) => r.id === selectedRivalId) ??
      state.competitors.rivals[0],
    [state.competitors.rivals, selectedRivalId]
  );
  const selectedProfile = getCompetitorProfileById(selectedRival.id) ?? COMPETITOR_PROFILES[0];
  const selectedRankEntry = summary.rankings.find((r) => r.id === selectedRival.id);

  const filteredActivities = useMemo(() => {
    if (activityFilter === 'all') return state.competitors.activityLog;
    return state.competitors.activityLog.filter((a) => a.actionType === activityFilter);
  }, [state.competitors.activityLog, activityFilter]);

  const handleInspectRival = (rivalId: string) => {
    setSelectedRivalId(rivalId);
    setSubTab('profiles');
  };

  return (
    <div className="space-y-4">
      {/* Header + Sub-Tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">AI Competitors</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Track rival conglomerates, market share, dynamic pricing, and corporate acquisitions
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Competitor sections"
          className="inline-flex items-center p-1 rounded-lg bg-[#0A1222] border border-slate-800/80 self-start sm:self-auto"
        >
          {(
            [
              { id: 'rankings', label: 'Rankings & Share' },
              { id: 'profiles', label: 'Profiles' },
              { id: 'activity', label: 'Activity Feed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={subTab === tab.id}
              data-testid={`competitors-tab-${tab.id}`}
              onClick={() => setSubTab(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                subTab === tab.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Top Market Overview KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4 space-y-1">
          <p className="text-xs text-slate-400">Your Global Rank</p>
          <p
            data-testid="competitors-player-rank"
            className="font-mono-num text-lg sm:text-xl font-bold text-amber-400"
          >
            #{summary.playerEntry.rank} / {summary.rankings.length}
          </p>
          <p className="text-[11px] text-slate-400 font-mono-num">
            {formatCurrency(summary.playerEntry.netWorth)} net worth
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4 space-y-1">
          <p className="text-xs text-slate-400">Your Market Share</p>
          <p
            data-testid="competitors-player-share"
            className="font-mono-num text-lg sm:text-xl font-bold text-emerald-400"
          >
            {summary.playerEntry.marketSharePct.toFixed(1)}%
          </p>
          <p className="text-[11px] text-slate-400 font-mono-num">
            {formatRate(summary.playerEntry.revenuePerSec)} gross revenue
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4 space-y-1">
          <p className="text-xs text-slate-400">Top AI Rival</p>
          <p className="font-display text-base sm:text-lg font-bold text-white truncate">
            {leadingRival.name}
          </p>
          <p className="text-[11px] text-slate-400 font-mono-num">
            {leadingRival.marketSharePct.toFixed(1)}% share · {formatRate(leadingRival.revenuePerSec)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4 space-y-1">
          <p className="text-xs text-slate-400">Competition Level</p>
          <p
            data-testid="competitors-active-difficulty"
            className="font-display text-lg sm:text-xl font-bold text-blue-400"
          >
            {currentDiff.name}
          </p>
          <p className="text-[11px] text-slate-400 font-mono-num">
            {currentDiff.growthMultiplier.toFixed(2)}x pace · {currentDiff.decisionIntervalSeconds}s cycle
          </p>
        </div>
      </section>

      {/* Difficulty & Player Pricing Controls */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* 5 Difficulty Levels */}
          <div className="lg:col-span-7 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-sm font-semibold text-white">
                  AI Difficulty Level (5 Tiers)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{currentDiff.description}</p>
              </div>
              <button
                type="button"
                data-testid="competitors-reset-rivals"
                onClick={() => onSelectDifficulty(currentDiff.id, true)}
                className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Restart Rivals</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {COMPETITOR_DIFFICULTIES.map((diff, idx) => {
                const active = diff.id === currentDiff.id;
                const spanLastMobile = idx === COMPETITOR_DIFFICULTIES.length - 1 ? 'col-span-2 sm:col-span-1' : '';
                return (
                  <button
                    key={diff.id}
                    type="button"
                    data-testid={`difficulty-${diff.id}`}
                    onClick={() => onSelectDifficulty(diff.id, false)}
                    className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${spanLastMobile} ${
                      active
                        ? 'bg-blue-600/20 border-blue-500/60 text-white'
                        : 'bg-[#0A1222] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{diff.name}</div>
                    <div className="font-mono-num text-[11px] text-slate-400 mt-0.5 whitespace-nowrap">
                      {diff.growthMultiplier.toFixed(2)}x · {diff.decisionIntervalSeconds}s
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Player Pricing Stance */}
          <div className="lg:col-span-5 space-y-2.5 lg:border-l lg:border-slate-800/80 lg:pl-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-white">
                Your Pricing Strategy
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {PRICING_STANCE_CONFIG[summary.playerPricingStance].summary}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {PRICING_ORDER.map((stance) => {
                const cfg = PRICING_STANCE_CONFIG[stance];
                const active = summary.playerPricingStance === stance;
                return (
                  <button
                    key={stance}
                    type="button"
                    data-testid={`pricing-${stance}`}
                    onClick={() => onSetPricingStance(stance)}
                    className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                        : 'bg-[#0A1222] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">
                      {stance === 'discount'
                        ? 'Discount'
                        : stance === 'balanced'
                          ? 'Balanced'
                          : 'Premium'}
                    </div>
                    <div className="font-mono-num text-[11px] opacity-80 mt-0.5">
                      {cfg.marginMultiplier.toFixed(2)}x rev
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Transparent Rules Disclosure */}
        <div className="pt-2.5 border-t border-slate-800/80">
          <button
            type="button"
            aria-expanded={showRulesMatrix}
            onClick={() => setShowRulesMatrix((v) => !v)}
            className="text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Fair Simulation Rules & Difficulty Scaling Breakdown</span>
            {showRulesMatrix ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          {showRulesMatrix && (
            <div className="mt-3 space-y-3">
              <p className="text-xs text-slate-400 leading-relaxed">
                AI conglomerates earn cash directly from their operating units under the same macroeconomic phase (
                <strong className="text-slate-200">{state.finance.macro.phase}</strong> ·{' '}
                <span className="font-mono-num text-slate-200">
                  {state.finance.macro.demandMultiplier.toFixed(2)}x
                </span>{' '}
                demand) as your empire and must pay full unit, hiring, R&D, market-entry, and buyout costs from their cash balance—no hidden rubber-banding.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 pr-3 font-medium">Difficulty</th>
                      <th className="py-2 px-3 font-medium text-right">Seed Cash</th>
                      <th className="py-2 px-3 font-medium text-right">Action Cadence</th>
                      <th className="py-2 px-3 font-medium text-right">Growth Factor</th>
                      <th className="py-2 px-3 font-medium text-right">Efficiency</th>
                      <th className="py-2 px-3 font-medium text-right">R&D Cost</th>
                      <th className="py-2 pl-3 font-medium text-right">M&A Reserve</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono-num">
                    {COMPETITOR_DIFFICULTIES.map((d) => (
                      <tr
                        key={d.id}
                        className={d.id === currentDiff.id ? 'text-blue-300 bg-blue-500/5' : 'text-slate-300'}
                      >
                        <td className="py-2 pr-3 font-sans font-semibold">{d.name}</td>
                        <td className="py-2 px-3 text-right">{formatCurrency(d.startingCapital)}</td>
                        <td className="py-2 px-3 text-right">Every {d.decisionIntervalSeconds}s</td>
                        <td className="py-2 px-3 text-right">{d.growthMultiplier.toFixed(2)}x</td>
                        <td className="py-2 px-3 text-right">{d.operatingEfficiencyMultiplier.toFixed(2)}x</td>
                        <td className="py-2 px-3 text-right">{d.researchCostMultiplier.toFixed(2)}x</td>
                        <td className="py-2 pl-3 text-right">{d.acquisitionThresholdMultiplier.toFixed(2)}x</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SUB-TAB 1: RANKINGS & MARKET SHARE */}
      {subTab === 'rankings' && (
        <div className="space-y-4">
          {/* Stacked Global Market Share Bar */}
          <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Global Market Share Distribution
                </h2>
                <p className="text-xs text-slate-400">
                  Combined active sector flow: <span className="font-mono-num text-slate-200">{formatRate(summary.totalMarketRevenuePerSec)}</span>
                </p>
              </div>
              <span className="text-xs text-slate-400">
                Click any competitor row below to inspect its strategy
              </span>
            </div>

            <div className="w-full h-4 rounded-full bg-slate-900 overflow-hidden flex border border-slate-800">
              {summary.rankings.map((entry) => (
                <div
                  key={entry.id}
                  title={`${entry.name}: ${entry.marketSharePct.toFixed(1)}%`}
                  className={`${BAR_COLORS[entry.id] ?? 'bg-slate-500'} h-full transition-all duration-300`}
                  style={{ width: `${Math.max(1.5, entry.marketSharePct)}%` }}
                />
              ))}
            </div>

            <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
              {summary.rankings.map((entry) => (
                <div key={entry.id} className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-sm ${BAR_COLORS[entry.id] ?? 'bg-slate-500'}`}
                    aria-hidden="true"
                  />
                  <span className={entry.isPlayer ? 'text-emerald-300 font-semibold' : 'text-slate-300'}>
                    {entry.name}
                  </span>
                  <span className="font-mono-num text-slate-400">
                    {entry.marketSharePct.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Corporate Leaderboard Table */}
          <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" aria-hidden="true" />
                <span>Global Corporate Standings</span>
              </h2>
              <span className="text-xs text-slate-400">Ranked by Net Worth</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-800/80 text-slate-400 text-xs">
                    <th className="py-3 px-4 font-medium">Rank</th>
                    <th className="py-3 px-4 font-medium">Corporation</th>
                    <th className="py-3 px-3 font-medium text-right">Units</th>
                    <th className="py-3 px-3 font-medium text-right">Staff</th>
                    <th className="py-3 px-3 font-medium text-right">R&D</th>
                    <th className="py-3 px-3 font-medium text-right">Markets</th>
                    <th className="py-3 px-3 font-medium">Pricing</th>
                    <th className="py-3 px-3 font-medium text-right">Revenue / s</th>
                    <th className="py-3 px-3 font-medium text-right">Net Worth</th>
                    <th className="py-3 px-4 font-medium text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {summary.rankings.map((entry) => (
                    <tr
                      key={entry.id}
                      onClick={!entry.isPlayer ? () => handleInspectRival(entry.id) : undefined}
                      className={
                        entry.isPlayer
                          ? 'bg-emerald-500/10 text-white'
                          : 'hover:bg-slate-800/40 text-slate-200 cursor-pointer transition-colors'
                      }
                    >
                      <td className="py-3 px-4 font-mono-num font-bold text-amber-400">
                        #{entry.rank}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white">{entry.name}</div>
                        <div className="text-[11px] text-slate-400">{entry.archetype}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num">
                        {entry.unitsOwned.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num">
                        {entry.employees.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num">
                        Lv.{entry.researchLevel}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num">
                        {entry.marketsUnlocked} / 20
                      </td>
                      <td className="py-3 px-3 text-xs capitalize text-slate-300">
                        {entry.pricingStance}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num text-emerald-400">
                        {formatRate(entry.revenuePerSec)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num font-semibold">
                        {formatCurrency(entry.netWorth)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-bold text-blue-300">
                        {entry.marketSharePct.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 2: COMPETITOR PROFILES & INSPECTOR */}
      {subTab === 'profiles' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* 6 Competitor Profile Cards */}
          <section className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {state.competitors.rivals.map((rival) => {
              const profile = getCompetitorProfileById(rival.id) ?? COMPETITOR_PROFILES[0];
              const rankEntry = summary.rankings.find((r) => r.id === rival.id);
              const isSelected = selectedRival.id === rival.id;

              return (
                <button
                  key={rival.id}
                  type="button"
                  data-testid={`rival-card-${rival.id}`}
                  onClick={() => setSelectedRivalId(rival.id)}
                  className={`rounded-xl border p-4 text-left transition-colors cursor-pointer space-y-3 ${
                    isSelected
                      ? 'bg-[#13213B] border-blue-500/70'
                      : 'bg-[#0F192D] border-slate-800/80 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] text-slate-400 truncate">
                        {profile.archetype} · {profile.headquarters}
                      </div>
                      <h3 className="font-display text-base font-bold text-white truncate mt-0.5">
                        {profile.name}
                      </h3>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-amber-400 shrink-0">
                      #{rankEntry?.rank ?? '-'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/70 text-xs">
                    <div>
                      <span className="text-slate-400">Net Worth</span>
                      <div className="font-mono-num font-bold text-white">
                        {formatCurrency(rankEntry?.netWorth ?? rival.netWorth)}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400">Market Share</span>
                      <div className="font-mono-num font-bold text-blue-300">
                        {(rankEntry?.marketSharePct ?? 0).toFixed(1)}%
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400">Revenue / s</span>
                      <div className="font-mono-num text-emerald-400">
                        {formatRate(rankEntry?.revenuePerSec ?? rival.revenuePerSec)}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400">Scale</span>
                      <div className="font-mono-num text-slate-200">
                        {rival.unitsOwned}u · R&D {rival.researchLevel} · {rival.acquisitions} M&A
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-400 line-clamp-2 pt-1 border-t border-slate-800/50">
                    {rival.lastActionSummary}
                  </p>
                </button>
              );
            })}
          </section>

          {/* Selected Competitor Inspector */}
          <aside className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-5 lg:sticky lg:top-20">
            <div className="space-y-1">
              <div className="text-xs text-slate-400">
                {selectedProfile.archetype} · {selectedProfile.headquarters}
              </div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold text-white">
                  {selectedProfile.name}
                </h2>
                <span className="font-mono-num text-sm font-bold text-amber-400">
                  Rank #{selectedRankEntry?.rank ?? '-'}
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed pt-1">
                {selectedProfile.description}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-800/80 text-xs">
              <div>
                <p className="text-slate-400">Cash Reserves</p>
                <p className="font-mono-num text-sm font-bold text-emerald-400">
                  {formatCurrency(selectedRival.cash)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Estimated Net Worth</p>
                <p className="font-mono-num text-sm font-bold text-white">
                  {formatCurrency(selectedRankEntry?.netWorth ?? selectedRival.netWorth)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Units & Employees</p>
                <p className="font-mono-num text-sm font-semibold text-slate-200">
                  {selectedRival.unitsOwned} units · {selectedRival.employees} staff
                </p>
              </div>
              <div>
                <p className="text-slate-400">R&D & Global Markets</p>
                <p className="font-mono-num text-sm font-semibold text-blue-300">
                  R&D Lv.{selectedRival.researchLevel} · {selectedRival.marketsUnlocked} / 20
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800/80 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pricing Strategy</span>
                </span>
                <span className="font-semibold text-white">
                  {PRICING_STANCE_CONFIG[selectedRival.pricingStance].label} ({selectedRival.priceMultiplier.toFixed(2)}x)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Next R&D Milestone</span>
                </span>
                <span className="font-mono-num text-slate-200">
                  {formatCurrency(
                    calculateCompetitorResearchCost(selectedRival.researchLevel, currentDiff)
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Next M&A Reserve Target</span>
                </span>
                <span className="font-mono-num text-slate-200">
                  {formatCurrency(
                    calculateCompetitorAcquisitionCost(selectedRival, currentDiff)
                  )}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800/80 space-y-2">
              <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span>Acquired Businesses ({selectedRival.acquiredEntities.length})</span>
              </h3>
              {selectedRival.acquiredEntities.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No corporate acquisitions completed yet in this run.
                </p>
              ) : (
                <ul className="space-y-1 text-xs text-slate-300">
                  {selectedRival.acquiredEntities.map((entity) => (
                    <li key={entity} className="flex items-center justify-between py-1 border-b border-slate-800/50 last:border-b-0">
                      <span>{entity}</span>
                      <span className="text-emerald-400 text-[11px]">Consolidated</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* SUB-TAB 3: ACTIVITY FEED */}
      {subTab === 'activity' && (
        <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-blue-400" aria-hidden="true" />
                <span>Rival Strategic Activity Log</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Live chronological feed of competitor expansions, hires, research, pricing, global entries, and M&A buyouts
              </p>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'expand', label: 'Expand' },
                  { id: 'hire', label: 'Hire' },
                  { id: 'research', label: 'R&D' },
                  { id: 'pricing', label: 'Pricing' },
                  { id: 'market_entry', label: 'Global' },
                  { id: 'acquire', label: 'M&A' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActivityFilter(f.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    activityFilter === f.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-[#0A1222] text-slate-400 hover:text-slate-200 border border-slate-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredActivities.length === 0 ? (
            <div className="py-10 text-center space-y-1">
              <p className="text-sm text-slate-300 font-medium">
                No matching strategic actions recorded yet.
              </p>
              <p className="text-xs text-slate-400">
                Competitors act automatically every {currentDiff.decisionIntervalSeconds}s according to their cash reserves and market cycle.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/70">
              {filteredActivities.map((entry) => (
                <div
                  key={entry.id}
                  className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-white">{entry.competitorName}</span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="text-blue-400 font-medium">
                        {ACTION_LABELS[entry.actionType]}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{entry.summary}</p>
                  </div>
                  <span className="font-mono-num text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                    {new Date(entry.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

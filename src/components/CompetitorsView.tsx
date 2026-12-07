import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  PieChart,
  RefreshCw,
  ShieldCheck,
  Swords,
  Tag,
  Trophy,
} from 'lucide-react';
import {
  COMPETITOR_DIFFICULTIES,
  COMPETITOR_PROFILES,
  PRICING_STANCE_CONFIG,
  STRATEGIC_MA_TARGETS,
  getCompetitorProfileById,
} from '../game/competitorCatalog';
import {
  calculateCompetitorAcquisitionCost,
  calculateCompetitorResearchCost,
  calculateMarketCompetitionSummary,
  calculatePlayerMaBonus,
  calculateRivalBuyoutCost,
  formatCurrency,
  formatRate,
} from '../game/formulas';
import type {
  CompetitorActionType,
  CompetitorDifficultyId,
  GameState,
  PricingStance,
} from '../types/game';
import {
  ConfirmDialog,
  EmptyState,
  MetricCard,
  NumberDisplay,
  PageHeader,
  SectionCard,
  StatusBadge,
} from './ui';
import type { StatusTone } from './ui';

interface CompetitorsViewProps {
  state: GameState;
  onSelectDifficulty: (difficulty: CompetitorDifficultyId, resetRivals?: boolean) => void;
  onSetPricingStance: (stance: PricingStance) => void;
  onAcquireTarget: (targetId: string) => void;
  onAcquireRival: (rivalId: string) => void;
}

type CompetitorsSubTab = 'rankings' | 'profiles' | 'ma' | 'activity';
type ActivityFilter = 'all' | CompetitorActionType;

const BAR_COLORS: Record<string, string> = {
  player: 'bg-[var(--accent-emerald)]',
  comp_titan: 'bg-[var(--accent-gold)]',
  comp_global_corp: 'bg-[var(--accent-blue)]',
  comp_apex: 'bg-teal-400',
  comp_vertex: 'bg-violet-400',
  comp_meridian: 'bg-cyan-400',
  comp_nova: 'bg-[var(--status-negative)]',
};

const ACTION_LABELS: Record<CompetitorActionType, string> = {
  expand: 'Expansion',
  hire: 'Hiring',
  research: 'R&D',
  pricing: 'Pricing',
  market_entry: 'Global',
  acquire: 'M&A Buyout',
};

const ACTION_TONES: Record<CompetitorActionType, StatusTone> = {
  expand: 'positive',
  hire: 'info',
  research: 'info',
  pricing: 'warning',
  market_entry: 'gold',
  acquire: 'gold',
};

const PRICING_ORDER: readonly PricingStance[] = ['discount', 'balanced', 'premium'];

export function CompetitorsView({
  state,
  onSelectDifficulty,
  onSetPricingStance,
  onAcquireTarget,
  onAcquireRival,
}: CompetitorsViewProps) {
  const [subTab, setSubTab] = useState<CompetitorsSubTab>('rankings');
  const [selectedRivalId, setSelectedRivalId] = useState<string>(COMPETITOR_PROFILES[0].id);
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const [showRulesMatrix, setShowRulesMatrix] = useState(false);
  const [confirmRestartRivals, setConfirmRestartRivals] = useState(false);
  const [buyoutRivalId, setBuyoutRivalId] = useState<string | null>(null);

  const summary = useMemo(() => calculateMarketCompetitionSummary(state), [state]);
  const maBonus = useMemo(() => calculatePlayerMaBonus(state), [state]);
  const acquiredTargetsSet = useMemo(
    () => new Set(state.competitors.playerAcquiredTargets ?? []),
    [state.competitors.playerAcquiredTargets]
  );
  const currentDiff = summary.difficultyConfig;
  const leadingRival = useMemo(
    () => summary.rankings.find((r) => !r.isPlayer && !r.acquiredByPlayer) ?? summary.rankings[0],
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

  const buyoutTargetRival = useMemo(
    () => (buyoutRivalId ? state.competitors.rivals.find((r) => r.id === buyoutRivalId) ?? null : null),
    [buyoutRivalId, state.competitors.rivals]
  );
  const buyoutTargetProfile = buyoutTargetRival
    ? getCompetitorProfileById(buyoutTargetRival.id)
    : undefined;
  const buyoutTargetCost = buyoutTargetRival ? calculateRivalBuyoutCost(buyoutTargetRival) : 0;

  const filteredActivities = useMemo(() => {
    if (activityFilter === 'all') return state.competitors.activityLog;
    return state.competitors.activityLog.filter((a) => a.actionType === activityFilter);
  }, [state.competitors.activityLog, activityFilter]);

  const handleInspectRival = (rivalId: string) => {
    setSelectedRivalId(rivalId);
    setSubTab('profiles');
  };

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header + Sub-Tab Switcher */}
      <PageHeader
        title="AI Competitors & M&A"
        subtitle="Track rival conglomerates, market share, dynamic pricing, and corporate buyouts."
        actions={
          <div
            role="tablist"
            aria-label="Competitor sections"
            className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] overflow-x-auto max-w-full"
          >
            {(
              [
                { id: 'rankings', label: 'Rankings' },
                { id: 'profiles', label: 'Profiles' },
                { id: 'ma', label: 'M&A Desk' },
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
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  subTab === tab.id
                    ? 'bg-[var(--accent-blue)] text-[#080F20] font-bold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        }
      />

      {/* Top Market Overview KPIs */}
      <section aria-label="Market standings summary" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          label="Your Global Rank"
          testId="competitors-player-rank"
          value={`#${summary.playerEntry.rank} / ${summary.rankings.length}`}
          detail={`${formatCurrency(summary.playerEntry.netWorth)} net worth`}
          tone="gold"
          icon={<Trophy className="w-4 h-4" />}
        />
        <MetricCard
          label="Your Market Share"
          testId="competitors-player-share"
          value={`${summary.playerEntry.marketSharePct.toFixed(1)}%`}
          detail={`${formatRate(summary.playerEntry.revenuePerSec)} gross revenue`}
          tone="emerald"
          icon={<PieChart className="w-4 h-4" />}
        />
        <MetricCard
          label="Top AI Rival"
          value={<span className="font-display text-base sm:text-lg truncate block">{leadingRival.name}</span>}
          detail={`${leadingRival.marketSharePct.toFixed(1)}% share · ${formatRate(leadingRival.revenuePerSec)}`}
          tone="neutral"
          icon={<Swords className="w-4 h-4" />}
        />
        <MetricCard
          label="Competition Level"
          testId="competitors-active-difficulty"
          value={<span className="font-display text-lg sm:text-xl">{currentDiff.name}</span>}
          detail={`${currentDiff.growthMultiplier.toFixed(2)}x pace · ${currentDiff.decisionIntervalSeconds}s cycle`}
          tone="blue"
          icon={<ShieldCheck className="w-4 h-4" />}
        />
      </section>

      {/* Difficulty & Player Pricing Controls */}
      <SectionCard contentClassName="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* 5 Difficulty Levels */}
          <div className="lg:col-span-7 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  AI Difficulty Level (5 Tiers)
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 line-clamp-2">
                  {currentDiff.description}
                </p>
              </div>
              <button
                type="button"
                data-testid="competitors-reset-rivals"
                onClick={() => setConfirmRestartRivals(true)}
                className="min-h-[34px] px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--accent-blue)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Restart Rivals</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {COMPETITOR_DIFFICULTIES.map((diff, idx) => {
                const active = diff.id === currentDiff.id;
                const spanLastMobile =
                  idx === COMPETITOR_DIFFICULTIES.length - 1 ? 'col-span-2 sm:col-span-1' : '';
                return (
                  <button
                    key={diff.id}
                    type="button"
                    data-testid={`difficulty-${diff.id}`}
                    aria-pressed={active}
                    onClick={() => onSelectDifficulty(diff.id, false)}
                    className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${spanLastMobile} ${
                      active
                        ? 'bg-[#38A9F4]/15 border-[#38A9F4]/60 text-[var(--text-primary)]'
                        : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#38A9F4]/40'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{diff.name}</div>
                    <div className="font-mono-num text-[11px] opacity-80 mt-0.5 whitespace-nowrap">
                      {diff.growthMultiplier.toFixed(2)}x · {diff.decisionIntervalSeconds}s
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Player Pricing Stance */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-2.5 lg:border-l lg:border-[var(--border-subtle)] lg:pl-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Your Pricing Strategy
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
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
                    aria-pressed={active}
                    onClick={() => onSetPricingStance(stance)}
                    className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#19C995]/15 border-[#19C995]/55 text-[var(--accent-emerald)]'
                        : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#19C995]/40'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">
                      {stance === 'discount'
                        ? 'Discount'
                        : stance === 'balanced'
                          ? 'Balanced'
                          : 'Premium'}
                    </div>
                    <div className="font-mono-num text-[11px] opacity-85 mt-0.5">
                      {cfg.marginMultiplier.toFixed(2)}x rev
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Transparent Rules Disclosure */}
        <div className="pt-3 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            aria-expanded={showRulesMatrix}
            onClick={() => setShowRulesMatrix((v) => !v)}
            className="text-xs font-medium text-[var(--accent-blue)] hover:underline transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Fair Simulation Rules &amp; Difficulty Scaling Breakdown</span>
            {showRulesMatrix ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          {showRulesMatrix && (
            <div className="mt-3 space-y-3">
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                AI conglomerates earn cash directly from their operating units under the same macroeconomic phase (
                <strong className="text-[var(--text-primary)]">{state.finance.macro.phase}</strong> ·{' '}
                <span className="font-mono-num text-[var(--text-primary)]">
                  {state.finance.macro.demandMultiplier.toFixed(2)}x
                </span>{' '}
                demand) as your empire and must pay full unit, hiring, R&amp;D, market-entry, and buyout costs from their cash balance—no hidden rubber-banding.
              </p>
              <div className="overflow-x-auto -mx-2 px-2">
                <table className="w-full min-w-[540px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                      <th className="py-2 pr-3 font-medium">Difficulty</th>
                      <th className="py-2 px-3 font-medium text-right">Seed Cash</th>
                      <th className="py-2 px-3 font-medium text-right">Action Cadence</th>
                      <th className="py-2 px-3 font-medium text-right">Growth Factor</th>
                      <th className="py-2 px-3 font-medium text-right">Efficiency</th>
                      <th className="py-2 px-3 font-medium text-right">R&amp;D Cost</th>
                      <th className="py-2 pl-3 font-medium text-right">M&amp;A Reserve</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]/60 font-mono-num">
                    {COMPETITOR_DIFFICULTIES.map((d) => (
                      <tr
                        key={d.id}
                        className={
                          d.id === currentDiff.id
                            ? 'text-[var(--accent-blue)] bg-[#38A9F4]/8'
                            : 'text-[var(--text-secondary)]'
                        }
                      >
                        <td className="py-2 pr-3 font-sans font-semibold text-[var(--text-primary)]">
                          {d.name}
                        </td>
                        <td className="py-2 px-3 text-right">{formatCurrency(d.startingCapital)}</td>
                        <td className="py-2 px-3 text-right">Every {d.decisionIntervalSeconds}s</td>
                        <td className="py-2 px-3 text-right">{d.growthMultiplier.toFixed(2)}x</td>
                        <td className="py-2 px-3 text-right">
                          {d.operatingEfficiencyMultiplier.toFixed(2)}x
                        </td>
                        <td className="py-2 px-3 text-right">{d.researchCostMultiplier.toFixed(2)}x</td>
                        <td className="py-2 pl-3 text-right">
                          {d.acquisitionThresholdMultiplier.toFixed(2)}x
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </SectionCard>

      {/* SUB-TAB 1: RANKINGS & MARKET SHARE */}
      {subTab === 'rankings' && (
        <div className="space-y-4">
          <SectionCard
            title="Global Market Share Distribution"
            description={`Combined active sector flow: ${formatRate(summary.totalMarketRevenuePerSec)}`}
            action={
              <span className="text-xs text-[var(--text-secondary)]">
                Select any rival row below to inspect its strategy
              </span>
            }
            contentClassName="space-y-3"
          >
            <div className="w-full h-4 rounded-full bg-[var(--bg-secondary)] overflow-hidden flex border border-[var(--border-subtle)]">
              {summary.rankings
                .filter((entry) => entry.marketSharePct > 0)
                .map((entry) => (
                  <div
                    key={entry.id}
                    title={`${entry.name}: ${entry.marketSharePct.toFixed(1)}%`}
                    className={`${BAR_COLORS[entry.id] ?? 'bg-slate-500'} h-full transition-all duration-300`}
                    style={{ width: `${entry.marketSharePct}%`, minWidth: '4px' }}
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
                  <span
                    className={
                      entry.isPlayer
                        ? 'text-[var(--accent-emerald)] font-semibold'
                        : 'text-[var(--text-primary)]'
                    }
                  >
                    {entry.name}
                  </span>
                  <span className="font-mono-num text-[var(--text-secondary)]">
                    {entry.marketSharePct.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard
            title="Global Corporate Standings"
            action={
              <span className="text-xs text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                <span>Ranked by Net Worth</span>
              </span>
            }
            contentClassName="-mx-5 sm:-mx-6 -mb-5 sm:-mb-6"
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)] text-xs">
                    <th className="py-3 px-4 font-medium">Rank</th>
                    <th className="py-3 px-4 font-medium">Corporation</th>
                    <th className="py-3 px-3 font-medium text-right">Units</th>
                    <th className="py-3 px-3 font-medium text-right">Staff</th>
                    <th className="py-3 px-3 font-medium text-right">R&amp;D</th>
                    <th className="py-3 px-3 font-medium text-right">Markets</th>
                    <th className="py-3 px-3 font-medium text-right">M&amp;A</th>
                    <th className="py-3 px-3 font-medium">Pricing</th>
                    <th className="py-3 px-3 font-medium text-right">Revenue / s</th>
                    <th className="py-3 px-3 font-medium text-right">Net Worth</th>
                    <th className="py-3 px-4 font-medium text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/60">
                  {summary.rankings.map((entry) => {
                    const clickable = !entry.isPlayer;
                    return (
                      <tr
                        key={entry.id}
                        tabIndex={clickable ? 0 : undefined}
                        role={clickable ? 'button' : undefined}
                        aria-label={clickable ? `Inspect ${entry.name} profile` : undefined}
                        onClick={clickable ? () => handleInspectRival(entry.id) : undefined}
                        onKeyDown={
                          clickable
                            ? (e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleInspectRival(entry.id);
                                }
                              }
                            : undefined
                        }
                        className={
                          entry.isPlayer
                            ? 'bg-[#19C995]/10 text-[var(--text-primary)]'
                            : entry.acquiredByPlayer
                              ? 'bg-[var(--bg-secondary)]/60 text-[var(--text-secondary)] cursor-pointer'
                              : 'hover:bg-[var(--surface-elevated)]/55 text-[var(--text-primary)] cursor-pointer transition-colors'
                        }
                      >
                        <td className="py-3 px-4 font-mono-num font-bold text-[var(--accent-gold)]">
                          {entry.acquiredByPlayer ? 'ACQ' : `#${entry.rank}`}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[var(--text-primary)] flex items-center gap-2">
                            <span>{entry.name}</span>
                            {entry.acquiredByPlayer && (
                              <StatusBadge label="Acquired" tone="positive" />
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)]">
                            {entry.archetype}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num">
                          {entry.unitsOwned.toLocaleString('en-US')}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num">
                          {entry.employees.toLocaleString('en-US')}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num">
                          Lv.{entry.researchLevel}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num">
                          {entry.marketsUnlocked} / 20
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-[var(--accent-gold)]">
                          {entry.acquisitions}
                        </td>
                        <td className="py-3 px-3 text-xs capitalize text-[var(--text-secondary)]">
                          {entry.pricingStance}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-[var(--status-positive)]">
                          {formatRate(entry.revenuePerSec)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num font-semibold">
                          <NumberDisplay value={entry.netWorth} inspectable />
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-bold text-[var(--accent-blue)]">
                          {entry.marketSharePct.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>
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
                      ? 'bg-[var(--surface-elevated)] border-[#38A9F4]/65'
                      : 'bg-[var(--surface-card)] border-[var(--border-subtle)] hover:border-[#38A9F4]/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] text-[var(--text-secondary)] truncate">
                        {profile.archetype} · {profile.headquarters}
                      </div>
                      <h3 className="font-display text-base font-bold text-[var(--text-primary)] truncate mt-0.5">
                        {profile.name}
                      </h3>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-[var(--accent-gold)] shrink-0">
                      {rival.acquiredByPlayer ? 'ACQ' : `#${rankEntry?.rank ?? '-'}`}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
                    <div>
                      <span className="text-[var(--text-secondary)]">Net Worth</span>
                      <div className="font-mono-num font-bold text-[var(--text-primary)]">
                        {formatCurrency(rankEntry?.netWorth ?? rival.netWorth)}
                      </div>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)]">Market Share</span>
                      <div className="font-mono-num font-bold text-[var(--accent-blue)]">
                        {(rankEntry?.marketSharePct ?? 0).toFixed(1)}%
                      </div>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)]">Revenue / s</span>
                      <div className="font-mono-num text-[var(--status-positive)]">
                        {formatRate(rankEntry?.revenuePerSec ?? rival.revenuePerSec)}
                      </div>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)]">Scale</span>
                      <div className="font-mono-num text-[var(--text-primary)]">
                        {rival.unitsOwned}u · R&amp;D {rival.researchLevel} · {rival.acquisitions} M&amp;A
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2 pt-1 border-t border-[var(--border-subtle)]/60">
                    {rival.lastActionSummary}
                  </p>
                </button>
              );
            })}
          </section>

          {/* Selected Competitor Inspector */}
          <aside className="lg:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-5 lg:sticky lg:top-20">
            <div className="space-y-1">
              <div className="text-xs text-[var(--text-secondary)]">
                {selectedProfile.archetype} · {selectedProfile.headquarters}
              </div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                  {selectedProfile.name}
                </h2>
                <StatusBadge
                  tone="gold"
                  label={selectedRival.acquiredByPlayer ? 'Acquired' : `Rank #${selectedRankEntry?.rank ?? '-'}`}
                />
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed pt-1">
                {selectedProfile.description}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[var(--border-subtle)] text-xs">
              <div>
                <p className="text-[var(--text-secondary)]">Cash Reserves</p>
                <p className="font-mono-num text-sm font-bold text-[var(--status-positive)]">
                  <NumberDisplay value={selectedRival.cash} inspectable />
                </p>
              </div>
              <div>
                <p className="text-[var(--text-secondary)]">Estimated Net Worth</p>
                <p className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                  <NumberDisplay value={selectedRankEntry?.netWorth ?? selectedRival.netWorth} inspectable />
                </p>
              </div>
              <div>
                <p className="text-[var(--text-secondary)]">Units &amp; Employees</p>
                <p className="font-mono-num text-sm font-semibold text-[var(--text-primary)]">
                  {selectedRival.unitsOwned} units · {selectedRival.employees} staff
                </p>
              </div>
              <div>
                <p className="text-[var(--text-secondary)]">R&amp;D &amp; Global Markets</p>
                <p className="font-mono-num text-sm font-semibold text-[var(--accent-blue)]">
                  R&amp;D Lv.{selectedRival.researchLevel} · {selectedRival.marketsUnlocked} / 20
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pricing Strategy</span>
                </span>
                <span className="font-semibold text-[var(--text-primary)]">
                  {PRICING_STANCE_CONFIG[selectedRival.pricingStance].label} ({selectedRival.priceMultiplier.toFixed(2)}x)
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
                  <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Next R&amp;D Milestone</span>
                </span>
                <span className="font-mono-num text-[var(--text-primary)]">
                  {formatCurrency(
                    calculateCompetitorResearchCost(selectedRival.researchLevel, currentDiff)
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Next M&amp;A Reserve Target</span>
                </span>
                <span className="font-mono-num text-[var(--text-primary)]">
                  {formatCurrency(
                    calculateCompetitorAcquisitionCost(selectedRival, currentDiff)
                  )}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
              <h3 className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                <span>Acquired Businesses ({selectedRival.acquiredEntities.length})</span>
              </h3>
              {selectedRival.acquiredEntities.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  No corporate acquisitions completed yet in this run.
                </p>
              ) : (
                <ul className="space-y-1 text-xs text-[var(--text-primary)]">
                  {selectedRival.acquiredEntities.map((entity) => (
                    <li
                      key={entity}
                      className="flex items-center justify-between py-1 border-b border-[var(--border-subtle)]/60 last:border-b-0"
                    >
                      <span>{entity}</span>
                      <span className="text-[var(--status-positive)] text-[11px]">Consolidated</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Direct Buyout Control in Inspector */}
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
              {selectedRival.acquiredByPlayer ? (
                <div className="rounded-lg border border-[#24C78A]/35 bg-[#24C78A]/10 px-3.5 py-2.5 text-xs text-[var(--status-positive)] font-semibold">
                  Consolidated into Your Empire (+12% global revenue synergy)
                </div>
              ) : (
                (() => {
                  const buyoutCost = calculateRivalBuyoutCost(selectedRival);
                  const worthOk =
                    summary.playerEntry.netWorth + 1e-6 >=
                    (selectedRankEntry?.netWorth ?? selectedRival.netWorth);
                  const canAfford = worthOk && state.cash + 1e-6 >= buyoutCost;
                  return (
                    <>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[var(--text-secondary)]">Conglomerate Buyout Valuation</span>
                        <span className="font-mono-num font-bold text-[var(--accent-gold)]">
                          <NumberDisplay value={buyoutCost} inspectable />
                        </span>
                      </div>
                      <button
                        type="button"
                        data-testid={`inspector-buyout-${selectedRival.id}`}
                        disabled={!canAfford}
                        onClick={() => setBuyoutRivalId(selectedRival.id)}
                        className={`w-full min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                          canAfford
                            ? 'bg-[var(--accent-gold)] hover:bg-[#E1BC6A] text-[#080F20] cursor-pointer'
                            : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]/60 border border-[var(--border-subtle)] cursor-not-allowed'
                        }`}
                      >
                        {!worthOk
                          ? 'Surpass Rival Net Worth First'
                          : state.cash + 1e-6 < buyoutCost
                            ? `Need ${formatCurrency(buyoutCost)} Cash`
                            : `Acquire ${selectedProfile.name} (+12% Rev)`}
                      </button>
                    </>
                  );
                })()
              )}
            </div>
          </aside>
        </div>
      )}

      {/* SUB-TAB 3: M&A DESK (STRATEGIC TARGETS & RIVAL BUYOUTS) */}
      {subTab === 'ma' && (
        <div className="space-y-6" data-testid="competitors-ma-desk">
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricCard
              label="Completed M&A Deals"
              testId="ma-total-deals"
              value={`${maBonus.totalAcquisitions} Deals`}
              detail={`${maBonus.targetCount} Targets · ${maBonus.rivalCount} Conglomerates`}
              tone="neutral"
            />
            <MetricCard
              label="Active M&A Revenue Synergy"
              testId="ma-revenue-bonus"
              value={`+${maBonus.revenueBonusPct}% Global`}
              detail="Applies across all operating business units"
              tone="emerald"
            />
            <MetricCard
              label="Available Liquid Cash"
              value={<NumberDisplay value={state.cash} inspectable />}
              detail={`M&A assets valued at ${formatCurrency(maBonus.estimatedMaAssetValue)}`}
              tone="gold"
            />
          </section>

          <SectionCard
            title="Strategic Corporate Targets"
            description="Acquire high-synergy mid-market specialists for permanent run-wide revenue multipliers, Corporate XP, and Research Points"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {STRATEGIC_MA_TARGETS.map((target) => {
                const acquired = acquiredTargetsSet.has(target.id);
                const canAfford = !acquired && state.cash + 1e-6 >= target.valuation;
                return (
                  <div
                    key={target.id}
                    data-testid={`ma-target-${target.id}`}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                      acquired
                        ? 'border-[#24C78A]/35 bg-[#24C78A]/8'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)]'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-blue)]">
                            {target.sector}
                          </span>
                          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                            {target.name}
                          </h3>
                        </div>
                        <StatusBadge label={`+${target.revenueBonusPct}% Rev`} tone="positive" />
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {target.description}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                      <div className="text-[11px] font-mono-num text-[var(--text-secondary)] space-x-2">
                        <span className="text-[var(--accent-gold)] font-semibold">
                          {formatCurrency(target.valuation)}
                        </span>
                        <span>·</span>
                        <span>+{target.xpReward} XP</span>
                        <span>·</span>
                        <span className="text-[var(--accent-blue)]">+{target.rpReward} RP</span>
                      </div>
                      <button
                        type="button"
                        data-testid={`acquire-target-${target.id}`}
                        disabled={!canAfford}
                        onClick={() => onAcquireTarget(target.id)}
                        className={`min-h-[34px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                          acquired
                            ? 'bg-[#24C78A]/15 text-[var(--status-positive)] cursor-default'
                            : canAfford
                              ? 'bg-[var(--accent-emerald)] hover:bg-[#2FD8A6] text-[#080F20] cursor-pointer'
                              : 'bg-[var(--surface-card)] text-[var(--text-secondary)]/60 border border-[var(--border-subtle)] cursor-not-allowed'
                        }`}
                      >
                        {acquired ? 'Acquired' : 'Acquire Target'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </SectionCard>

          <SectionCard
            title="AI Rival Conglomerate Buyouts"
            description="Surpass a rival's Net Worth and fund their buyout price to absorb their market share and gain +12% global revenue synergy"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {state.competitors.rivals.map((rival) => {
                const profile = getCompetitorProfileById(rival.id) ?? COMPETITOR_PROFILES[0];
                const rankEntry = summary.rankings.find((r) => r.id === rival.id);
                const buyoutCost = calculateRivalBuyoutCost(rival);
                const acquired = Boolean(rival.acquiredByPlayer);
                const rivalWorth = rankEntry?.netWorth ?? rival.netWorth;
                const worthMet = summary.playerEntry.netWorth + 1e-6 >= rivalWorth;
                const canBuy = !acquired && worthMet && state.cash + 1e-6 >= buyoutCost;

                return (
                  <div
                    key={rival.id}
                    data-testid={`ma-rival-${rival.id}`}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                      acquired
                        ? 'border-[#24C78A]/35 bg-[#24C78A]/8'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)]'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-display text-sm font-bold text-[var(--text-primary)] truncate">
                            {profile.name}
                          </h3>
                          <p className="text-[11px] text-[var(--text-secondary)] truncate">
                            {profile.archetype}
                          </p>
                        </div>
                        <span className="font-mono-num text-xs font-bold text-[var(--accent-gold)] shrink-0">
                          {acquired ? 'ACQ' : `#${rankEntry?.rank ?? '-'}`}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 text-xs font-mono-num">
                        <div>
                          <span className="text-[var(--text-secondary)] font-sans">Rival Worth</span>
                          <div className="text-[var(--text-primary)]">{formatCurrency(rivalWorth)}</div>
                        </div>
                        <div>
                          <span className="text-[var(--text-secondary)] font-sans">Buyout Price</span>
                          <div className="text-[var(--accent-gold)] font-semibold">
                            {acquired ? '—' : formatCurrency(buyoutCost)}
                          </div>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid={`acquire-rival-${rival.id}`}
                      disabled={!canBuy}
                      onClick={() => setBuyoutRivalId(rival.id)}
                      className={`w-full min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        acquired
                          ? 'bg-[#24C78A]/15 text-[var(--status-positive)] cursor-default'
                          : canBuy
                            ? 'bg-[var(--accent-gold)] hover:bg-[#E1BC6A] text-[#080F20] cursor-pointer'
                            : 'bg-[var(--surface-card)] text-[var(--text-secondary)]/60 border border-[var(--border-subtle)] cursor-not-allowed'
                      }`}
                    >
                      {acquired
                        ? 'Consolidated (+12% Rev)'
                        : !worthMet
                          ? 'Grow Net Worth First'
                          : state.cash + 1e-6 < buyoutCost
                            ? 'Insufficient Liquid Cash'
                            : 'Launch Buyout (+12% Rev)'}
                    </button>
                  </div>
                );
              })}
            </div>
          </SectionCard>
        </div>
      )}

      {/* SUB-TAB 4: ACTIVITY FEED */}
      {subTab === 'activity' && (
        <SectionCard
          title="Rival Strategic Activity Log"
          description={`Live chronological feed of competitor expansions, hires, research, pricing, global entries, and M&A buyouts`}
          action={
            <div className="flex items-center gap-1 overflow-x-auto max-w-full">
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
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    activityFilter === f.id
                      ? 'bg-[var(--accent-blue)] text-[#080F20] font-bold'
                      : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          }
        >
          {filteredActivities.length === 0 ? (
            <EmptyState
              icon={<Activity className="w-5 h-5" />}
              title="No matching strategic actions recorded yet"
              description={`Competitors act automatically every ${currentDiff.decisionIntervalSeconds}s according to their cash reserves and market cycle.`}
            />
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {filteredActivities.map((entry) => (
                <div
                  key={entry.id}
                  className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {entry.competitorName}
                      </span>
                      <StatusBadge
                        label={ACTION_LABELS[entry.actionType]}
                        tone={ACTION_TONES[entry.actionType]}
                      />
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">{entry.summary}</p>
                  </div>
                  <span className="font-mono-num text-[11px] text-[var(--text-secondary)] whitespace-nowrap shrink-0">
                    {new Date(entry.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}

      {/* Confirm Restart Rivals */}
      {confirmRestartRivals && (
        <ConfirmDialog
          title="Restart AI Competitors?"
          titleId="restart-rivals-dialog-title"
          subtitle={`Resets all 6 rival conglomerates under ${currentDiff.name} rules`}
          testId="confirm-restart-rivals-dialog"
          onClose={() => setConfirmRestartRivals(false)}
          accentBorderClass="border-[#EAB45B]/45"
          icon={
            <div className="w-11 h-11 rounded-xl bg-[#EAB45B]/14 border border-[#EAB45B]/35 flex items-center justify-center text-[var(--accent-gold)]">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
          }
          footer={
            <>
              <button
                type="button"
                onClick={() => setConfirmRestartRivals(false)}
                className="min-h-[42px] px-4 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--bg-secondary)] text-[var(--text-primary)] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-reset-rivals-btn"
                onClick={() => {
                  onSelectDifficulty(currentDiff.id, true);
                  setConfirmRestartRivals(false);
                }}
                className="min-h-[42px] px-4 py-2 rounded-lg bg-[var(--accent-gold)] hover:bg-[#E1BC6A] text-[#080F20] text-xs font-bold cursor-pointer"
              >
                Restart Rivals
              </button>
            </>
          }
        >
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            All rival cash, units, staff, R&amp;D levels, and conglomerate buyouts will reset to starting seed capital. Your own businesses and cash are untouched.
          </p>
        </ConfirmDialog>
      )}

      {/* Confirm Rival Conglomerate Buyout */}
      {buyoutTargetRival && buyoutTargetProfile && (
        <ConfirmDialog
          title={`Acquire ${buyoutTargetProfile.name}?`}
          titleId="acquire-rival-dialog-title"
          subtitle={`${buyoutTargetProfile.archetype} · +12% Permanent Global Revenue Synergy`}
          testId="confirm-buyout-rival-dialog"
          onClose={() => setBuyoutRivalId(null)}
          accentBorderClass="border-[#D6AD55]/45"
          icon={
            <div className="w-11 h-11 rounded-xl bg-[#D6AD55]/14 border border-[#D6AD55]/35 flex items-center justify-center text-[var(--accent-gold)]">
              <Briefcase className="w-5 h-5" aria-hidden="true" />
            </div>
          }
          footer={
            <>
              <button
                type="button"
                onClick={() => setBuyoutRivalId(null)}
                className="min-h-[42px] px-4 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--bg-secondary)] text-[var(--text-primary)] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-buyout-rival-btn"
                onClick={() => {
                  onAcquireRival(buyoutTargetRival.id);
                  setBuyoutRivalId(null);
                }}
                className="min-h-[42px] px-4 py-2 rounded-lg bg-[var(--accent-gold)] hover:bg-[#E1BC6A] text-[#080F20] text-xs font-bold cursor-pointer"
              >
                Confirm Buyout · {formatCurrency(buyoutTargetCost)}
              </button>
            </>
          }
        >
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            Launching this conglomerate buyout deducts{' '}
            <strong className="font-mono-num text-[var(--accent-gold)]">
              {formatCurrency(buyoutTargetCost)}
            </strong>{' '}
            from liquid cash, absorbs {buyoutTargetProfile.name}&apos;s market position, and permanently adds{' '}
            <strong className="text-[var(--accent-emerald)]">+12% global revenue</strong> for the rest of this run.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

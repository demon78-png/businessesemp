import { useMemo, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  Lock,
  RotateCcw,
  ShieldCheck,
  Target,
  Trophy,
} from 'lucide-react';
import { PRESTIGE_THRESHOLD } from '../game/catalog';
import {
  calculateClaimablePrestigePoints,
  calculateMasterySummary,
  calculateNextPrestigeThreshold,
  calculateRankSummary,
  evaluateAchievementProgress,
  evaluateObjectiveProgress,
  formatCompactCount,
  formatCurrency,
  formatDuration,
  formatMultiplier,
  getPrestigeMultiplier,
} from '../game/formulas';
import {
  ACHIEVEMENTS,
  CAREER_MISSIONS,
  DAILY_CYCLE_MS,
  DAILY_OBJECTIVES,
  WEEKLY_CYCLE_MS,
  WEEKLY_OBJECTIVES,
} from '../game/progressionCatalog';
import type { AchievementDefinition, GameState, ObjectiveDefinition } from '../types/game';
import {
  NumberDisplay,
  PageHeader,
  SectionCard,
  StatusBadge,
} from './ui';

interface PrestigeViewProps {
  state: GameState;
  onRequestPrestige: () => void;
  onClaimAchievement: (achievementId: string) => void;
  onClaimObjective: (objectiveId: string) => void;
  onClaimMasteryTier: (tierId: string) => void;
}

type ProgressionSubTab = 'prestige' | 'mastery' | 'achievements' | 'objectives';
type AchievementCategoryFilter = 'All' | AchievementDefinition['category'];

const ACHIEVEMENT_CATEGORIES: readonly AchievementCategoryFilter[] = [
  'All',
  'Empire',
  'Operations',
  'Global',
  'Innovation',
];

function formatObjectiveMetric(
  value: number,
  metric: ObjectiveDefinition['metric'] | AchievementDefinition['metric']
): string {
  if (
    metric === 'lifetime_earnings' ||
    metric === 'bank_balance' ||
    metric === 'earnings' ||
    metric === 'loans_or_bank'
  ) {
    return formatCurrency(value);
  }
  return formatCompactCount(value, 100_000);
}

export function PrestigeView({
  state,
  onRequestPrestige,
  onClaimAchievement,
  onClaimObjective,
  onClaimMasteryTier,
}: PrestigeViewProps) {
  const [subTab, setSubTab] = useState<ProgressionSubTab>('prestige');
  const [achFilter, setAchFilter] = useState<AchievementCategoryFilter>('All');

  const claimable = calculateClaimablePrestigePoints(state.runEarnings);
  const eligible = claimable >= 1;
  const currentMultiplier = getPrestigeMultiplier(state.prestigePoints);
  const projectedPoints = state.prestigePoints + claimable;
  const projectedMultiplier = getPrestigeMultiplier(projectedPoints);
  const nextThreshold = calculateNextPrestigeThreshold(claimable);
  const progressToNext = Math.min(100, (state.runEarnings / nextThreshold) * 100);

  const rankSummary = calculateRankSummary(state);
  const masterySummary = useMemo(() => calculateMasterySummary(state), [state]);
  const readyMasteryCount = masterySummary.tiers.filter((t) => t.unlocked && !t.claimed).length;
  const projectedHeadStartRp = Math.max(
    0,
    (rankSummary.currentRank.rank - 1) * 15 + projectedPoints * 10
  );

  const readyAchievementsCount = useMemo(
    () =>
      ACHIEVEMENTS.filter((a) => {
        const res = evaluateAchievementProgress(a, state);
        return res.completed && !res.claimed;
      }).length,
    [state]
  );

  const readyObjectivesCount = useMemo(
    () =>
      [...CAREER_MISSIONS, ...DAILY_OBJECTIVES, ...WEEKLY_OBJECTIVES].filter((o) => {
        const res = evaluateObjectiveProgress(o, state);
        return res.completed && !res.claimed;
      }).length,
    [state]
  );

  const filteredAchievements = useMemo(
    () =>
      achFilter === 'All'
        ? ACHIEVEMENTS
        : ACHIEVEMENTS.filter((a) => a.category === achFilter),
    [achFilter]
  );

  // Live wall-clock countdown refreshed smoothly alongside simulation ticks
  const nowMs = Date.now();
  const dailyRemainingSec = Math.max(
    0,
    Math.ceil((state.progression.dailyCycleStartAt + DAILY_CYCLE_MS - nowMs) / 1000)
  );
  const weeklyRemainingSec = Math.max(
    0,
    Math.ceil((state.progression.weeklyCycleStartAt + WEEKLY_CYCLE_MS - nowMs) / 1000)
  );

  const renderObjectiveCard = (obj: ObjectiveDefinition) => {
    const progress = evaluateObjectiveProgress(obj, state);
    const pct = Math.min(100, (progress.current / Math.max(1, progress.target)) * 100);
    const canClaim = progress.completed && !progress.claimed;

    return (
      <div
        key={obj.id}
        data-testid={`objective-card-${obj.id}`}
        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 flex flex-col justify-between gap-3"
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">{obj.name}</h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                {obj.description}
              </p>
            </div>
            <span
              className={`font-mono-num text-[11px] font-semibold shrink-0 ${
                progress.claimed
                  ? 'text-[var(--status-positive)]'
                  : progress.completed
                    ? 'text-[var(--accent-gold)]'
                    : 'text-[var(--text-secondary)]'
              }`}
            >
              {progress.claimed
                ? 'Claimed'
                : `${formatObjectiveMetric(progress.current, obj.metric)} / ${formatObjectiveMetric(progress.target, obj.metric)}`}
            </span>
          </div>

          <div
            role="progressbar"
            aria-label={`${obj.name} progress`}
            aria-valuenow={Math.round(pct)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="w-full h-2 rounded-full bg-[var(--bg-primary)] overflow-hidden"
          >
            <div
              className={`h-full transition-all duration-300 ${
                progress.claimed
                  ? 'bg-[var(--status-positive)]'
                  : progress.completed
                    ? 'bg-[var(--accent-gold)]'
                    : 'bg-[var(--accent-blue)]'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono-num text-[var(--text-primary)]">
            <span className="text-[var(--status-positive)]">+{formatCurrency(obj.rewardCash)}</span>
            <span aria-hidden="true" className="text-[var(--text-secondary)]">·</span>
            <span className="text-[var(--accent-gold)]">+{formatCompactCount(obj.rewardXp)} XP</span>
            <span aria-hidden="true" className="text-[var(--text-secondary)]">·</span>
            <span className="text-[var(--accent-blue)]">+{formatCompactCount(obj.rewardRp)} RP</span>
          </div>

          <button
            type="button"
            data-testid={`claim-objective-${obj.id}`}
            disabled={!canClaim}
            onClick={() => onClaimObjective(obj.id)}
            className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              canClaim
                ? 'bg-[var(--accent-emerald)] hover:bg-[#22DFA6] text-[#080F20] cursor-pointer'
                : progress.claimed
                  ? 'bg-[#24C78A]/15 text-[var(--status-positive)] border border-[#24C78A]/30 cursor-default'
                  : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border border-[var(--border-subtle)] cursor-not-allowed'
            }`}
          >
            {progress.claimed ? 'Claimed' : canClaim ? 'Claim Reward' : 'In Progress'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-view-enter">
      {/* Header + Dedicated Sub-tab Bar */}
      <div className="space-y-4">
        <PageHeader
          title="Progression & Prestige"
          subtitle="Advance corporate ranks, claim achievements and daily/weekly objectives, or prestige for permanent multipliers."
        />

        <div
          role="tablist"
          aria-label="Progression sections"
          className="grid grid-cols-2 sm:inline-grid sm:grid-cols-4 gap-1 p-1 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] w-full sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'prestige'}
            data-testid="progression-tab-prestige"
            onClick={() => setSubTab('prestige')}
            className={`min-h-[38px] px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap text-center flex items-center justify-center ${
              subTab === 'prestige'
                ? 'bg-[var(--accent-blue)] text-[#080F20]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]'
            }`}
          >
            Rank &amp; Prestige
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'mastery'}
            data-testid="progression-tab-mastery"
            onClick={() => setSubTab('mastery')}
            className={`min-h-[38px] px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap text-center flex items-center justify-center gap-1.5 ${
              subTab === 'mastery'
                ? 'bg-[var(--accent-blue)] text-[#080F20]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]'
            }`}
          >
            <span>Mastery &amp; Victory</span>
            {readyMasteryCount > 0 && (
              <span
                className={`font-mono-num text-[11px] font-bold ${
                  subTab === 'mastery' ? 'text-[#080F20]' : 'text-[var(--accent-gold)]'
                }`}
              >
                +{readyMasteryCount}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'achievements'}
            data-testid="progression-tab-achievements"
            onClick={() => setSubTab('achievements')}
            className={`min-h-[38px] px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap text-center flex items-center justify-center gap-1.5 ${
              subTab === 'achievements'
                ? 'bg-[var(--accent-blue)] text-[#080F20]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]'
            }`}
          >
            <span>Achievements</span>
            {readyAchievementsCount > 0 && (
              <span
                className={`font-mono-num text-[11px] font-bold ${
                  subTab === 'achievements' ? 'text-[#080F20]' : 'text-[var(--accent-gold)]'
                }`}
              >
                +{readyAchievementsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'objectives'}
            data-testid="progression-tab-objectives"
            onClick={() => setSubTab('objectives')}
            className={`min-h-[38px] px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap text-center flex items-center justify-center gap-1.5 ${
              subTab === 'objectives'
                ? 'bg-[var(--accent-blue)] text-[#080F20]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]'
            }`}
          >
            <span className="sm:hidden">Missions</span>
            <span className="hidden sm:inline">Missions &amp; Objectives</span>
            {readyObjectivesCount > 0 && (
              <span
                className={`font-mono-num text-[11px] font-bold ${
                  subTab === 'objectives' ? 'text-[#080F20]' : 'text-[var(--accent-gold)]'
                }`}
              >
                +{readyObjectivesCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* RANK & PRESTIGE TAB */}
      {subTab === 'prestige' && (
        <div className="space-y-5">
          {/* Top Split Overview: Corporate Rank (5 cols) + Prestige Rebirth (7 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Corporate Rank Card */}
            <SectionCard
              testId="player-rank-card"
              className="lg:col-span-5 flex flex-col justify-between"
              contentClassName="flex-1 flex flex-col justify-between gap-5"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-[#38A9F4]/12 border border-[#38A9F4]/35 flex items-center justify-center text-[var(--accent-blue)] shrink-0">
                  <Award className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--accent-blue)]">
                    Corporate Rank {rankSummary.currentRank.rank}
                  </p>
                  <h2 className="font-display text-xl font-bold text-[var(--text-primary)] mt-0.5">
                    {rankSummary.currentRank.title}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                    {rankSummary.currentRank.perkSummary}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 py-3.5 border-y border-[var(--border-subtle)] font-mono-num">
                <div>
                  <p className="text-[11px] font-sans text-[var(--text-secondary)]">Income Bonus</p>
                  <p className="text-lg font-bold text-[var(--status-positive)] mt-0.5">
                    +{rankSummary.currentRank.incomeBonusPct}%
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-sans text-[var(--text-secondary)]">Lab RP Bonus</p>
                  <p className="text-lg font-bold text-[var(--accent-blue)] mt-0.5">
                    +{rankSummary.rpPerSecBonus.toFixed(2)} RP/s
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
                  <span className="text-[var(--text-secondary)]">
                    {rankSummary.nextRank
                      ? `Next: ${rankSummary.nextRank.title} (Rank ${rankSummary.nextRank.rank})`
                      : 'Maximum Corporate Rank Reached'}
                  </span>
                  <span className="font-mono-num text-[var(--text-primary)] shrink-0">
                    {Math.floor(rankSummary.xp).toLocaleString()} XP
                    {rankSummary.nextRank
                      ? ` / ${rankSummary.nextRank.minXp.toLocaleString()} XP`
                      : ''}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Corporate rank XP progress"
                  aria-valuenow={Math.round(rankSummary.progressPct)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="w-full h-2.5 rounded-full bg-[var(--bg-secondary)] overflow-hidden"
                >
                  <div
                    className="h-full bg-[var(--accent-blue)] transition-all duration-300"
                    style={{ width: `${rankSummary.progressPct}%` }}
                  />
                </div>
              </div>
            </SectionCard>

            {/* Prestige Rebirth & Action Card */}
            <section className="lg:col-span-7 rounded-xl border border-[#D6AD55]/40 bg-[var(--surface-card)] p-5 sm:p-6 flex flex-col justify-between gap-5">
              {/* Header + Immediate Claim CTA */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-[#D6AD55]/14 border border-[#D6AD55]/35 flex items-center justify-center text-[var(--accent-gold)] shrink-0">
                    <Crown className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                      Prestige Rebirth
                    </h2>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
                      Active multiplier:{' '}
                      <span
                        title={`${currentMultiplier.toLocaleString()}x`}
                        className="font-mono-num text-[var(--status-positive)] font-semibold"
                      >
                        {formatMultiplier(currentMultiplier)}
                      </span>{' '}
                      (+25% per point)
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!eligible}
                  onClick={onRequestPrestige}
                  data-testid="prestige-claim-button"
                  title={
                    eligible
                      ? `Claim +${claimable.toLocaleString()} Prestige Points`
                      : 'Earn more run earnings to unlock Prestige'
                  }
                  className={`min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-lg font-display font-bold text-sm transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 ${
                    eligible
                      ? 'bg-[var(--accent-gold)] hover:bg-[#E2BD6B] text-[#080F20] cursor-pointer'
                      : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)] cursor-not-allowed'
                  }`}
                >
                  {eligible ? (
                    <Crown className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {eligible
                      ? `Claim +${formatCompactCount(claimable)} Prestige`
                      : 'Requirement Not Met'}
                  </span>
                </button>
              </div>

              {/* 3-Column Hairline-Separated Prestige Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-3.5 border-y border-[var(--border-subtle)]">
                <div className="min-w-0">
                  <p className="text-[11px] text-[var(--text-secondary)]">Current Points</p>
                  <p
                    title={state.prestigePoints.toLocaleString()}
                    className="font-mono-num text-xl font-bold text-[var(--text-primary)] mt-0.5 truncate"
                  >
                    {formatCompactCount(state.prestigePoints)}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] font-mono-num">
                    {formatMultiplier(currentMultiplier)} active
                  </p>
                </div>

                <div className="min-w-0">
                  <p className="text-[11px] text-[var(--text-secondary)]">Claimable Now</p>
                  <p
                    data-testid="claimable-prestige-points"
                    title={`+${claimable.toLocaleString()} Prestige Points`}
                    className="font-mono-num text-xl font-bold text-[var(--accent-gold)] mt-0.5 truncate"
                  >
                    +{formatCompactCount(claimable)}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] font-mono-num truncate">
                    {claimable >= 10_000
                      ? `${claimable.toLocaleString()} exact pts`
                      : eligible
                        ? 'Ready to claim'
                        : 'Locked below $1.00M'}
                  </p>
                </div>

                <div className="min-w-0">
                  <p className="text-[11px] text-[var(--text-secondary)]">Projected Boost</p>
                  <p
                    title={`${projectedMultiplier.toLocaleString()}x`}
                    className="font-mono-num text-xl font-bold text-[var(--status-positive)] mt-0.5 truncate"
                  >
                    {formatMultiplier(projectedMultiplier)}
                  </p>
                  <p
                    title={`${projectedHeadStartRp.toLocaleString()} RP head-start`}
                    className="text-[11px] text-[var(--accent-blue)] font-mono-num truncate"
                  >
                    +{formatCompactCount(projectedHeadStartRp)} RP head-start
                  </p>
                </div>
              </div>

              {/* Next Prestige Point Progress */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
                  <span className="text-[var(--text-secondary)]">
                    {eligible
                      ? `Progress toward +${formatCompactCount(claimable + 1)} pts`
                      : `Requirement: ${formatCurrency(PRESTIGE_THRESHOLD)} run earnings`}
                  </span>
                  <span className="font-mono-num text-[var(--text-primary)] shrink-0">
                    <NumberDisplay value={state.runEarnings} inspectable /> /{' '}
                    <NumberDisplay value={nextThreshold} inspectable />
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-label="Prestige earnings threshold progress"
                  aria-valuenow={Math.round(progressToNext)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="w-full h-2.5 rounded-full bg-[var(--bg-secondary)] overflow-hidden"
                >
                  <div
                    className="h-full bg-[var(--accent-gold)] transition-all duration-300"
                    style={{ width: `${progressToNext}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)] pt-0.5">
                  <span>
                    Formula:{' '}
                    <span className="font-mono-num text-[var(--text-primary)]">
                      floor(sqrt(runEarnings / $1M))
                    </span>
                  </span>
                  <span>
                    {eligible
                      ? 'Eligible now — confirms fresh run with bonuses.'
                      : `Earn ${formatCurrency(Math.max(0, PRESTIGE_THRESHOLD - state.runEarnings))} more to unlock.`}
                  </span>
                </div>
              </div>
            </section>
          </div>

          {/* Retained vs. Reset Run Breakdown (Flat Sibling Cards — No Nested Boxes) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <SectionCard
              title="Retained Permanently"
              action={<ShieldCheck className="w-4 h-4 text-[var(--status-positive)]" aria-hidden="true" />}
              contentClassName="space-y-2"
            >
              <ul className="space-y-2 text-xs text-[var(--text-primary)]/90">
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[var(--status-positive)] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>All earned and newly claimed Prestige Points (+25% each)</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[var(--status-positive)] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Corporate Rank ({rankSummary.currentRank.title}), Total XP, and Rank bonuses</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[var(--status-positive)] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Claimed Achievements, Career Missions, and Daily/Weekly cycles</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[var(--status-positive)] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Head-start Research Points ({formatCompactCount(projectedHeadStartRp)} RP) for faster R&amp;D
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[var(--status-positive)] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Lifetime earnings, total clicks, and playtime statistics</span>
                </li>
              </ul>
            </SectionCard>

            <SectionCard
              title="Resets for New Run"
              action={<RotateCcw className="w-4 h-4 text-[var(--accent-gold)]" aria-hidden="true" />}
              contentClassName="space-y-2"
            >
              <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
                <li className="flex items-start gap-2">
                  <span aria-hidden="true" className="text-[var(--accent-gold)] mt-0.5">•</span>
                  <span>Current cash balance and run earnings</span>
                </li>
                <li className="flex items-start gap-2">
                  <span aria-hidden="true" className="text-[var(--accent-gold)] mt-0.5">•</span>
                  <span>Owned business units, run upgrades, and managers</span>
                </li>
                <li className="flex items-start gap-2">
                  <span aria-hidden="true" className="text-[var(--accent-gold)] mt-0.5">•</span>
                  <span>Treasury bank deposits, investments, and corporate loans</span>
                </li>
                <li className="flex items-start gap-2">
                  <span aria-hidden="true" className="text-[var(--accent-gold)] mt-0.5">•</span>
                  <span>Hired employees, international branches, and R&amp;D tech nodes</span>
                </li>
              </ul>
            </SectionCard>
          </div>
        </div>
      )}

      {/* SOVEREIGN MASTERY & CONGLOMERATE VICTORY TAB */}
      {subTab === 'mastery' && (
        <div className="space-y-5" data-testid="mastery-victory-panel">
          <section className="rounded-xl border border-[#D6AD55]/40 bg-[var(--surface-card)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-gold)]">
                Permanent Conglomerate Seals
              </p>
              <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                Sovereign Legacy Multiplier:{' '}
                <span className="font-mono-num text-[var(--status-positive)]">
                  {formatMultiplier(masterySummary.legacyMultiplier)}
                </span>
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Each claimed Sovereign Seal grants +5% permanent global revenue bonus retained across every Prestige reset.
              </p>
            </div>
            <div className="sm:text-right font-mono-num shrink-0">
              <p className="text-xs text-[var(--text-secondary)]">Victory Tiers Claimed</p>
              <p className="text-2xl font-bold text-[var(--accent-gold)]">
                {masterySummary.claimedCount} / {masterySummary.tiers.length}
              </p>
            </div>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {masterySummary.tiers.map((item) => {
              const def = item.definition;
              const canClaim = item.unlocked && !item.claimed;
              return (
                <section
                  key={def.id}
                  data-testid={`mastery-card-${def.id}`}
                  className={`rounded-xl border p-5 flex flex-col justify-between gap-4 ${
                    item.claimed
                      ? 'border-[#24C78A]/40 bg-[#24C78A]/5'
                      : item.unlocked
                        ? 'border-[#D6AD55]/50 bg-[var(--surface-elevated)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-card)]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-gold)]">
                          Tier {def.order} · {def.title}
                        </span>
                        <h3 className="font-display text-lg font-bold text-[var(--text-primary)] mt-0.5">
                          {def.name}
                        </h3>
                      </div>
                      <StatusBadge
                        label={`${item.progressPct}%`}
                        tone={item.claimed ? 'positive' : item.unlocked ? 'gold' : 'neutral'}
                      />
                    </div>

                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {def.description}
                    </p>

                    <ul className="space-y-1.5 text-xs">
                      {item.checks.map((chk) => (
                        <li key={chk.label} className="flex items-center gap-2">
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              chk.met ? 'text-[var(--status-positive)]' : 'text-[var(--text-secondary)]/50'
                            }`}
                            aria-hidden="true"
                          />
                          <span
                            className={
                              chk.met ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                            }
                          >
                            {chk.label}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num">
                      <span className="text-[var(--accent-gold)] font-semibold">
                        +{def.sealsReward * 5}% Legacy
                      </span>
                      <span className="text-[var(--text-secondary)]">·</span>
                      <span className="text-[var(--text-primary)]">+{formatCompactCount(def.xpReward)} XP</span>
                      <span className="text-[var(--text-secondary)]">·</span>
                      <span className="text-[var(--accent-blue)]">+{formatCompactCount(def.rpReward)} RP</span>
                    </div>

                    <button
                      type="button"
                      data-testid={`claim-mastery-${def.id}`}
                      disabled={!canClaim}
                      onClick={() => onClaimMasteryTier(def.id)}
                      className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                        item.claimed
                          ? 'bg-[#24C78A]/15 text-[var(--status-positive)] border border-[#24C78A]/30 cursor-default'
                          : canClaim
                            ? 'bg-[var(--accent-gold)] hover:bg-[#E2BD6B] text-[#080F20] cursor-pointer'
                            : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)] cursor-not-allowed'
                      }`}
                    >
                      {item.claimed ? 'Seal Claimed' : canClaim ? 'Claim Sovereign Seal' : 'Locked'}
                    </button>
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* ACHIEVEMENTS TAB */}
      {subTab === 'achievements' && (
        <SectionCard contentClassName="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Trophy className="w-5 h-5 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                  Corporate Achievements
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {Object.values(state.progression.achievementsClaimed).filter(Boolean).length} /{' '}
                  {ACHIEVEMENTS.length} claimed · Permanent Cash, XP, and Research Point rewards
                </p>
              </div>
            </div>

            <div
              role="group"
              aria-label="Filter achievements by category"
              className="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-subtle)] overflow-x-auto max-w-full"
            >
              {ACHIEVEMENT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={achFilter === cat}
                  onClick={() => setAchFilter(cat)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    achFilter === cat
                      ? 'bg-[var(--accent-blue)] text-[#080F20] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredAchievements.map((ach) => {
              const prog = evaluateAchievementProgress(ach, state);
              const pct = Math.min(100, (prog.current / Math.max(1, prog.target)) * 100);
              const canClaim = prog.completed && !prog.claimed;

              return (
                <div
                  key={ach.id}
                  data-testid={`achievement-card-${ach.id}`}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-blue)]">
                          {ach.category}
                        </span>
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          {ach.name}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                          {ach.description}
                        </p>
                      </div>
                      {prog.claimed && (
                        <CheckCircle2
                          className="w-4 h-4 text-[var(--status-positive)] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-[var(--text-secondary)]">
                        <span>Progress</span>
                        <span>
                          {formatObjectiveMetric(prog.current, ach.metric)} /{' '}
                          {formatObjectiveMetric(prog.target, ach.metric)}
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={`${ach.name} achievement progress`}
                        aria-valuenow={Math.round(pct)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="w-full h-2 rounded-full bg-[var(--bg-primary)] overflow-hidden"
                      >
                        <div
                          className={`h-full transition-all duration-300 ${
                            prog.claimed
                              ? 'bg-[var(--status-positive)]'
                              : prog.completed
                                ? 'bg-[var(--accent-gold)]'
                                : 'bg-[var(--accent-blue)]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono-num">
                      <span className="text-[var(--status-positive)]">+{formatCurrency(ach.rewardCash)}</span>
                      <span className="text-[var(--accent-gold)]">+{formatCompactCount(ach.rewardXp)} XP</span>
                      <span className="text-[var(--accent-blue)]">+{formatCompactCount(ach.rewardRp)} RP</span>
                    </div>

                    <button
                      type="button"
                      data-testid={`claim-achievement-${ach.id}`}
                      disabled={!canClaim}
                      onClick={() => onClaimAchievement(ach.id)}
                      className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                        canClaim
                          ? 'bg-[var(--accent-emerald)] hover:bg-[#22DFA6] text-[#080F20] cursor-pointer'
                          : prog.claimed
                            ? 'bg-[#24C78A]/15 text-[var(--status-positive)] border border-[#24C78A]/30 cursor-default'
                            : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border border-[var(--border-subtle)] cursor-not-allowed'
                      }`}
                    >
                      {prog.claimed ? 'Claimed' : canClaim ? 'Claim Reward' : 'Locked'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      )}

      {/* MISSIONS & OBJECTIVES TAB */}
      {subTab === 'objectives' && (
        <div className="space-y-5">
          {/* Daily Objectives */}
          <SectionCard contentClassName="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[var(--status-positive)] shrink-0" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                  Daily Objectives
                </h2>
              </div>
              <StatusBadge label={`Resets in ${formatDuration(dailyRemainingSec)}`} tone="positive" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {DAILY_OBJECTIVES.map(renderObjectiveCard)}
            </div>
          </SectionCard>

          {/* Weekly Objectives */}
          <SectionCard contentClassName="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[var(--accent-blue)] shrink-0" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                  Weekly Objectives
                </h2>
              </div>
              <StatusBadge label={`Resets in ${formatDuration(weeklyRemainingSec)}`} tone="info" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {WEEKLY_OBJECTIVES.map(renderObjectiveCard)}
            </div>
          </SectionCard>

          {/* Career Missions */}
          <SectionCard contentClassName="space-y-4">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Career Missions
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {CAREER_MISSIONS.map(renderObjectiveCard)}
            </div>
          </SectionCard>
        </div>
      )}
    </div>
  );
}

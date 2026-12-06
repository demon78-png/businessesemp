import { useMemo, useState } from 'react';
import {
  Award,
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
  formatCurrency,
  formatDuration,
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

function formatObjectiveMetric(value: number, metric: ObjectiveDefinition['metric'] | AchievementDefinition['metric']): string {
  if (
    metric === 'lifetime_earnings' ||
    metric === 'bank_balance' ||
    metric === 'earnings' ||
    metric === 'loans_or_bank'
  ) {
    return formatCurrency(value);
  }
  return Math.floor(value).toLocaleString();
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

  const nowMs = state.lastSavedAt || Date.now();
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
        className="rounded-lg border border-slate-800 bg-[#0A1222] p-4 flex flex-col justify-between gap-3"
      >
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">{obj.name}</h3>
              <p className="text-xs text-slate-400 mt-0.5">{obj.description}</p>
            </div>
            <span
              className={`font-mono-num text-[11px] font-semibold shrink-0 ${
                progress.claimed
                  ? 'text-emerald-400'
                  : progress.completed
                    ? 'text-amber-400'
                    : 'text-slate-400'
              }`}
            >
              {progress.claimed
                ? 'Claimed'
                : `${formatObjectiveMetric(progress.current, obj.metric)} / ${formatObjectiveMetric(progress.target, obj.metric)}`}
            </span>
          </div>

          <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                progress.claimed
                  ? 'bg-emerald-500'
                  : progress.completed
                    ? 'bg-amber-400'
                    : 'bg-blue-500'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono-num text-slate-300">
            <span className="text-emerald-400">+{formatCurrency(obj.rewardCash)}</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-400">+{obj.rewardXp} XP</span>
            <span aria-hidden="true">·</span>
            <span className="text-blue-400">+{obj.rewardRp} RP</span>
          </div>

          <button
            type="button"
            data-testid={`claim-objective-${obj.id}`}
            disabled={!canClaim}
            onClick={() => onClaimObjective(obj.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              canClaim
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                : progress.claimed
                  ? 'bg-emerald-500/15 text-emerald-400 cursor-default'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            {progress.claimed ? 'Claimed' : canClaim ? 'Claim Reward' : 'In Progress'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-tabs */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Progression & Prestige
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Advance corporate ranks, claim achievements and daily/weekly objectives, or prestige for permanent multipliers
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Progression sections"
          className="grid grid-cols-2 sm:flex items-center gap-1 p-1 rounded-xl bg-[#0F192D] border border-slate-800/80 w-full sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'prestige'}
            data-testid="progression-tab-prestige"
            onClick={() => setSubTab('prestige')}
            className={`px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap text-center ${
              subTab === 'prestige'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <span className="sm:hidden">Rank &amp; Prestige</span>
            <span className="hidden sm:inline">Rank &amp; Prestige</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'mastery'}
            data-testid="progression-tab-mastery"
            onClick={() => setSubTab('mastery')}
            className={`px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap text-center flex items-center justify-center gap-1.5 ${
              subTab === 'mastery'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <span>Mastery &amp; Victory</span>
            {readyMasteryCount > 0 && (
              <span className="font-mono-num text-[11px] font-bold text-amber-300">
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
            className={`px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap text-center flex items-center justify-center gap-1.5 ${
              subTab === 'achievements'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <span>Achievements</span>
            {readyAchievementsCount > 0 && (
              <span className="font-mono-num text-[11px] font-bold text-amber-300">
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
            className={`px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap text-center flex items-center justify-center gap-1.5 ${
              subTab === 'objectives'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <span className="sm:hidden">Missions</span>
            <span className="hidden sm:inline">Missions &amp; Objectives</span>
            {readyObjectivesCount > 0 && (
              <span className="font-mono-num text-[11px] font-bold text-amber-300">
                +{readyObjectivesCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* RANK & PRESTIGE TAB */}
      {subTab === 'prestige' && (
        <div className="space-y-6">
          {/* Corporate Rank Card */}
          <section
            data-testid="player-rank-card"
            className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                  <Award className="w-6 h-6" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wider text-blue-400 font-semibold">
                    Corporate Rank {rankSummary.currentRank.rank}
                  </p>
                  <h2 className="font-display text-xl font-bold text-white">
                    {rankSummary.currentRank.title}
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {rankSummary.currentRank.perkSummary}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-5 shrink-0 font-mono-num text-xs">
                <div>
                  <p className="text-slate-400">Income Bonus</p>
                  <p className="text-base font-bold text-emerald-400 mt-0.5">
                    +{rankSummary.currentRank.incomeBonusPct}%
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Lab RP Bonus</p>
                  <p className="text-base font-bold text-blue-400 mt-0.5">
                    +{rankSummary.rpPerSecBonus.toFixed(2)} RP/s
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  {rankSummary.nextRank
                    ? `Next Rank: ${rankSummary.nextRank.title} (Rank ${rankSummary.nextRank.rank})`
                    : 'Maximum Corporate Rank Reached'}
                </span>
                <span className="font-mono-num text-slate-200">
                  {Math.floor(rankSummary.xp).toLocaleString()} XP
                  {rankSummary.nextRank
                    ? ` / ${rankSummary.nextRank.minXp.toLocaleString()} XP`
                    : ''}
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-blue-500 transition-all duration-300"
                  style={{ width: `${rankSummary.progressPct}%` }}
                />
              </div>
            </div>
          </section>

          {/* Prestige Rebirth Panel */}
          <section className="rounded-xl border border-amber-500/30 bg-[#0F192D] p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                  <Crown className="w-6 h-6" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    Current Prestige Points:{' '}
                    <span className="font-mono-num text-amber-400">{state.prestigePoints}</span>
                  </h2>
                  <p className="text-sm text-slate-400">
                    Active permanent multiplier:{' '}
                    <span className="font-mono-num text-emerald-400 font-semibold">
                      {currentMultiplier.toFixed(2)}x
                    </span>{' '}
                    (+25% per point)
                  </p>
                </div>
              </div>

              <div className="sm:text-right">
                <p className="text-xs text-slate-400">Claimable Now</p>
                <p
                  data-testid="claimable-prestige-points"
                  className="font-mono-num text-2xl font-bold text-amber-400"
                >
                  +{claimable}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  {eligible
                    ? `Progress toward +${claimable + 1} Prestige Points`
                    : `Requirement: ${formatCurrency(PRESTIGE_THRESHOLD)} run earnings`}
                </span>
                <span className="font-mono-num text-slate-200">
                  {formatCurrency(state.runEarnings)} / {formatCurrency(nextThreshold)}
                </span>
              </div>

              <div className="w-full h-3 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all duration-300"
                  style={{ width: `${progressToNext}%` }}
                />
              </div>

              <p className="text-xs text-slate-400">
                Formula: <span className="font-mono-num text-slate-300">floor(sqrt(runEarnings / $1,000,000))</span>. Projected multiplier: <span className="font-mono-num text-amber-300 font-semibold">{projectedMultiplier.toFixed(2)}x</span> · Next run starts with <span className="font-mono-num text-blue-400 font-semibold">{projectedHeadStartRp} RP</span> head-start.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Retained Permanently</span>
                </div>
                <ul className="text-xs text-slate-300 space-y-1">
                  <li>All earned and newly claimed Prestige Points (+25% each)</li>
                  <li>Corporate Rank ({rankSummary.currentRank.title}), Total XP, and Rank bonuses</li>
                  <li>Claimed Achievements, Career Missions, and active Daily/Weekly cycles</li>
                  <li>Head-start Research Points ({projectedHeadStartRp} RP) for faster R&D</li>
                  <li>Lifetime earnings, total clicks, and playtime statistics</li>
                </ul>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                  <RotateCcw className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  <span>Resets for New Run</span>
                </div>
                <ul className="text-xs text-slate-400 space-y-1">
                  <li>Current cash balance and run earnings</li>
                  <li>Owned business units, run upgrades, and managers</li>
                  <li>Treasury bank deposits, investments, and corporate loans</li>
                  <li>Hired employees, international branches, and R&D tech nodes</li>
                </ul>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-800/80">
              <p className="text-xs text-slate-400">
                {eligible
                  ? 'You meet the requirement. Confirming prestige will start a fresh run with your new multiplier and head-start RP.'
                  : `Earn ${formatCurrency(Math.max(0, PRESTIGE_THRESHOLD - state.runEarnings))} more in this run to unlock your first Prestige Point.`}
              </p>

              <button
                type="button"
                disabled={!eligible}
                onClick={onRequestPrestige}
                data-testid="prestige-claim-button"
                className={`min-h-[44px] px-6 py-2.5 rounded-lg font-display font-bold text-sm transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 ${
                  eligible
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                    : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                }`}
              >
                {eligible ? (
                  <Crown className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Lock className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{eligible ? `Claim +${claimable} Prestige` : 'Requirement Not Met'}</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* SOVEREIGN MASTERY & CONGLOMERATE VICTORY TAB */}
      {subTab === 'mastery' && (
        <div className="space-y-6" data-testid="mastery-victory-panel">
          <section className="rounded-xl border border-amber-500/35 bg-[#0F192D] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                Permanent Conglomerate Seals
              </p>
              <h2 className="font-display text-xl font-bold text-white">
                Sovereign Legacy Multiplier:{' '}
                <span className="font-mono-num text-emerald-400">
                  {masterySummary.legacyMultiplier.toFixed(2)}x
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Each claimed Sovereign Seal grants +5% permanent global revenue bonus retained across every Prestige reset.
              </p>
            </div>
            <div className="sm:text-right font-mono-num shrink-0">
              <p className="text-xs text-slate-400">Victory Tiers Claimed</p>
              <p className="text-2xl font-bold text-amber-400">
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
                      ? 'border-emerald-500/40 bg-emerald-500/5'
                      : item.unlocked
                        ? 'border-amber-400/50 bg-[#121E36]'
                        : 'border-slate-800/80 bg-[#0F192D]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                          Tier {def.order} · {def.title}
                        </span>
                        <h3 className="font-display text-lg font-bold text-white mt-0.5">
                          {def.name}
                        </h3>
                      </div>
                      <span className="font-mono-num text-xs font-bold text-slate-300 shrink-0">
                        {item.progressPct}%
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">{def.description}</p>

                    <ul className="space-y-1.5 text-xs">
                      {item.checks.map((chk) => (
                        <li key={chk.label} className="flex items-center gap-2">
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              chk.met ? 'text-emerald-400' : 'text-slate-600'
                            }`}
                            aria-hidden="true"
                          />
                          <span className={chk.met ? 'text-slate-200' : 'text-slate-400'}>
                            {chk.label}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800/70">
                    <div className="flex items-center gap-2 text-[11px] font-mono-num">
                      <span className="text-amber-300 font-semibold">
                        +{def.sealsReward * 5}% Legacy
                      </span>
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-300">+{def.xpReward} XP</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-blue-400">+{def.rpReward} RP</span>
                    </div>

                    <button
                      type="button"
                      data-testid={`claim-mastery-${def.id}`}
                      disabled={!canClaim}
                      onClick={() => onClaimMasteryTier(def.id)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                        item.claimed
                          ? 'bg-emerald-500/15 text-emerald-400 cursor-default'
                          : canClaim
                            ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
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
        <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Trophy className="w-5 h-5 text-amber-400" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Corporate Achievements
                </h2>
                <p className="text-xs text-slate-400">
                  {Object.values(state.progression.achievementsClaimed).filter(Boolean).length} /{' '}
                  {ACHIEVEMENTS.length} claimed · Permanent Cash, XP, and Research Point rewards
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-950/60 overflow-x-auto max-w-full">
              {ACHIEVEMENT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setAchFilter(cat)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    achFilter === cat
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-white'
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
                  className="rounded-lg border border-slate-800 bg-[#0A1222] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-400">
                          {ach.category}
                        </span>
                        <h3 className="text-sm font-semibold text-white">{ach.name}</h3>
                        <p className="text-xs text-slate-400 mt-0.5">{ach.description}</p>
                      </div>
                      {prog.claimed && (
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-400">
                        <span>Progress</span>
                        <span>
                          {formatObjectiveMetric(prog.current, ach.metric)} /{' '}
                          {formatObjectiveMetric(prog.target, ach.metric)}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            prog.claimed
                              ? 'bg-emerald-500'
                              : prog.completed
                                ? 'bg-amber-400'
                                : 'bg-blue-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2.5 text-[11px] font-mono-num">
                      <span className="text-emerald-400">+{formatCurrency(ach.rewardCash)}</span>
                      <span className="text-amber-400">+{ach.rewardXp} XP</span>
                      <span className="text-blue-400">+{ach.rewardRp} RP</span>
                    </div>

                    <button
                      type="button"
                      data-testid={`claim-achievement-${ach.id}`}
                      disabled={!canClaim}
                      onClick={() => onClaimAchievement(ach.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                        canClaim
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                          : prog.claimed
                            ? 'bg-emerald-500/15 text-emerald-400 cursor-default'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {prog.claimed ? 'Claimed' : canClaim ? 'Claim Reward' : 'Locked'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* MISSIONS & OBJECTIVES TAB */}
      {subTab === 'objectives' && (
        <div className="space-y-6">
          {/* Daily Objectives */}
          <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-white">
                  Daily Objectives
                </h2>
              </div>
              <span className="font-mono-num text-xs text-slate-400">
                Resets in {formatDuration(dailyRemainingSec)}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {DAILY_OBJECTIVES.map(renderObjectiveCard)}
            </div>
          </section>

          {/* Weekly Objectives */}
          <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-400" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-white">
                  Weekly Objectives
                </h2>
              </div>
              <span className="font-mono-num text-xs text-slate-400">
                Resets in {formatDuration(weeklyRemainingSec)}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {WEEKLY_OBJECTIVES.map(renderObjectiveCard)}
            </div>
          </section>

          {/* Career Missions */}
          <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-white">
                Career Missions
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {CAREER_MISSIONS.map(renderObjectiveCard)}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

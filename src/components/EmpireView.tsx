import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Coins,
  Crown,
  FlaskConical,
  Globe,
  Landmark,
  MousePointerClick,
  PieChart,
  Receipt,
  Sparkles,
  Swords,
  TrendingUp,
  Trophy,
  UsersRound,
  Wallet,
} from 'lucide-react';
import { PRESTIGE_THRESHOLD, getManagerForBusiness } from '../game/catalog';
import {
  calculateBulkCost,
  calculateBusinessIncomePerSec,
  formatCurrency,
  formatRate,
} from '../game/formulas';
import type { GameState, TabId } from '../types/game';
import { BusinessIcon, getIndustryVisualStyle } from './BusinessIcon';
import { computeDashboardSummary, STARTER_OPERATIONS } from './dashboard/dashboardSummary';
import { HoldToBuyButton, MetricCard, NumberDisplay, SectionCard, StatusBadge } from './ui';
import type { StatusTone } from './ui';
import empireBannerImg from '../assets/images/empire_hq_banner_1796395419368.webp';

interface FloatingParticle {
  id: number;
  x: number;
  y: number;
  text: string;
}

interface EmpireViewProps {
  state: GameState;
  onManualClick: () => number;
  onBuyBusiness: (businessId: string, quantity: number) => boolean | void;
  onNavigate: (tab: TabId) => void;
}

const MAX_PARTICLES = 14;

function getMacroTone(phase: string): StatusTone {
  switch (phase) {
    case 'Boom':
    case 'Expansion':
      return 'positive';
    case 'Recession':
    case 'Contraction':
      return 'warning';
    default:
      return 'info';
  }
}

export const EmpireView = React.memo(function EmpireView({
  state,
  onManualClick,
  onBuyBusiness,
  onNavigate,
}: EmpireViewProps) {
  const [particles, setParticles] = useState<FloatingParticle[]>([]);
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>([]);
  const [heroImgError, setHeroImgError] = useState(false);
  const nextParticleId = useRef(1);

  const summary = useMemo(() => computeDashboardSummary(state), [state]);
  const macroTone = getMacroTone(summary.macroPhase);

  const handleClickerPress = (e: React.MouseEvent<HTMLButtonElement>) => {
    const earned = onManualClick();
    if (!state.settings.particlesEnabled) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x =
      e.clientX > 0 ? e.clientX - rect.left : rect.width * (0.4 + Math.random() * 0.2);
    const y = e.clientY > 0 ? e.clientY - rect.top : rect.height * 0.35;

    const id = nextParticleId.current++;
    const newParticle: FloatingParticle = {
      id,
      x,
      y,
      text: `+${formatCurrency(earned)}`,
    };

    setRipples((prev) => [...prev.slice(-4), { id, x, y }]);
    setParticles((prev) => [...prev.slice(-(MAX_PARTICLES - 1)), newParticle]);
    window.setTimeout(() => {
      setParticles((prev) => prev.filter((p) => p.id !== id));
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 650);
  };

  const quickActions: Array<{
    tab: TabId;
    label: string;
    icon: React.ReactNode;
    accentClass: string;
  }> = [
    {
      tab: 'research',
      label: 'Research',
      icon: <FlaskConical className="w-4 h-4 text-[var(--accent-blue)] shrink-0" aria-hidden="true" />,
      accentClass: 'hover:border-[#38A9F4]/50',
    },
    {
      tab: 'competitors',
      label: 'Competition',
      icon: <Swords className="w-4 h-4 text-[var(--status-negative)] shrink-0" aria-hidden="true" />,
      accentClass: 'hover:border-[#F16B75]/50',
    },
    {
      tab: 'multiplayer',
      label: 'Multiplayer',
      icon: <UsersRound className="w-4 h-4 text-[var(--accent-blue)] shrink-0" aria-hidden="true" />,
      accentClass: 'hover:border-[#38A9F4]/50',
    },
    {
      tab: 'global',
      label: 'Global Markets',
      icon: <Globe className="w-4 h-4 text-[var(--accent-emerald)] shrink-0" aria-hidden="true" />,
      accentClass: 'hover:border-[#19C995]/50',
    },
    {
      tab: 'prestige',
      label: 'Progression',
      icon: <Crown className="w-4 h-4 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />,
      accentClass: 'hover:border-[#D6AD55]/50',
    },
    {
      tab: 'upgrades',
      label: 'Upgrades',
      icon: <TrendingUp className="w-4 h-4 text-[var(--accent-emerald)] shrink-0" aria-hidden="true" />,
      accentClass: 'hover:border-[#19C995]/50',
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-6 animate-view-enter">
      {/* 1. Empire Progression & Valuation Hero Banner */}
      <section
        aria-label="Empire Valuation Overview"
        className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]"
      >
        <div className="relative grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="relative z-10 lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  label={`Rank ${summary.rank} · ${summary.rankTitle}`}
                  tone="gold"
                  icon={<Crown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                />
                <StatusBadge label={`Macro: ${summary.macroPhase}`} tone={macroTone} />
              </div>

              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                  Empire Valuation
                </p>
                <div className="mt-1 flex flex-wrap items-baseline gap-3">
                  <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
                    <NumberDisplay value={summary.netWorth} inspectable />
                  </h1>
                  <span className="text-xs sm:text-sm text-[var(--text-secondary)] font-mono-num">
                    Assets <NumberDisplay value={summary.totalAssets} /> · Liabilities{' '}
                    <NumberDisplay value={summary.totalLiabilities} />
                  </span>
                </div>
              </div>

              <div className="max-w-md space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Corporate Rank Progress</span>
                  <span className="font-mono-num text-[var(--text-primary)]">
                    {Math.floor(summary.xp).toLocaleString('en-US')} XP ({summary.rankProgressPct.toFixed(0)}%)
                  </span>
                </div>
                <div
                  className="w-full h-1.5 rounded-full bg-[var(--bg-secondary)] overflow-hidden"
                  role="progressbar"
                  aria-label="Corporate rank progress"
                  aria-valuenow={Math.round(summary.rankProgressPct)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full bg-[var(--accent-gold)] transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(0, summary.rankProgressPct))}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 sm:gap-5 pt-4 border-t border-[var(--border-subtle)]">
              <div className="min-w-0">
                <p className="text-xs text-[var(--text-secondary)] truncate">Cash Balance</p>
                <p className="font-mono-num text-base sm:text-lg font-bold text-[var(--accent-emerald)] mt-0.5 truncate">
                  <NumberDisplay value={summary.cash} inspectable />
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-xs text-[var(--text-secondary)] truncate">Net Profit</p>
                <p
                  className={`font-mono-num text-base sm:text-lg font-semibold mt-0.5 truncate ${
                    summary.netProfitPerSec < 0
                      ? 'text-[var(--status-negative)]'
                      : summary.netProfitPerSec > 0
                        ? 'text-[var(--status-positive)]'
                        : 'text-[var(--text-primary)]'
                  }`}
                >
                  <NumberDisplay value={summary.netProfitPerSec} kind="rate" inspectable />
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-xs text-[var(--text-secondary)] truncate">Prestige Bonus</p>
                <p className="font-mono-num text-base sm:text-lg font-semibold text-[var(--accent-gold)] mt-0.5 truncate">
                  {summary.prestigeMultiplier.toFixed(2)}x
                </p>
              </div>
            </div>
          </div>

          <div className="relative lg:col-span-5 h-20 sm:h-40 lg:h-auto lg:min-h-full overflow-hidden bg-[var(--bg-secondary)]">
            {!heroImgError ? (
              <img
                src={empireBannerImg}
                alt="Twilight corporate skyline of your business headquarters"
                referrerPolicy="no-referrer"
                loading="eager"
                fetchPriority="high"
                decoding="async"
                onError={() => setHeroImgError(true)}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#0F1E3A] via-[#0B1324] to-[#172542]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[var(--surface-card)] via-[var(--surface-card)]/45 to-transparent lg:block hidden" />
            <div className="absolute inset-0 bg-gradient-to-t from-[var(--surface-card)] via-transparent to-transparent lg:hidden" />
          </div>
        </div>
      </section>

      {/* 2. Key Financial Metrics Strip */}
      <section aria-label="Key Financial Metrics">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
          <MetricCard
            label="Cash"
            value={<NumberDisplay value={summary.cash} inspectable />}
            detail={`+${formatCurrency(summary.clickValue)} / click`}
            tone="emerald"
            icon={<Wallet className="w-4 h-4" />}
          />
          <MetricCard
            label="Bank Balance"
            value={<NumberDisplay value={summary.bankBalance} inspectable />}
            detail="Treasury reserve"
            tone="blue"
            icon={<Landmark className="w-4 h-4" />}
          />
          <MetricCard
            label="Gross Income"
            value={<NumberDisplay value={summary.grossRevenuePerSec} kind="rate" inspectable />}
            detail="Operations & branches"
            tone="positive"
            icon={<TrendingUp className="w-4 h-4" />}
          />
          <MetricCard
            label="Expenses"
            value={<NumberDisplay value={summary.totalExpensesPerSec} kind="rate" inspectable />}
            detail="Upkeep, payroll & tax"
            tone={summary.totalExpensesPerSec > 0 ? 'negative' : 'neutral'}
            icon={<Receipt className="w-4 h-4" />}
          />
          <MetricCard
            label="Net Profit"
            value={<NumberDisplay value={summary.netProfitPerSec} kind="rate" inspectable />}
            detail="Net cash flow"
            tone={
              summary.netProfitPerSec > 0
                ? 'positive'
                : summary.netProfitPerSec < 0
                  ? 'negative'
                  : 'neutral'
            }
            icon={<ArrowUpRight className="w-4 h-4" />}
          />
          <MetricCard
            label="Investments"
            value={<NumberDisplay value={summary.investmentsValue} inspectable />}
            detail="Markets & bonds"
            tone="gold"
            icon={<PieChart className="w-4 h-4" />}
          />
        </div>
      </section>

      {/* 3. Direct Operations (Click-to-Earn) + Prestige & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <SectionCard
          title="Direct Operations"
          description={`Close deals manually · ${state.totalClicks.toLocaleString('en-US')} total clicks`}
          action={
            <span className="font-mono-num text-sm font-semibold text-[var(--accent-emerald)] whitespace-nowrap">
              +{formatCurrency(summary.clickValue)} / click
            </span>
          }
          className="lg:col-span-7 flex flex-col justify-between"
          contentClassName="flex-1 flex flex-col justify-between gap-4"
        >
          <div className="relative">
            <button
              type="button"
              onClick={handleClickerPress}
              data-testid="clicker-button"
              className="relative w-full min-h-[120px] sm:min-h-[132px] rounded-xl border border-[#19C995]/40 bg-gradient-to-r from-[#19C995] via-[#22D3A0] to-[#15B887] hover:brightness-105 active:scale-[0.99] text-[#05121B] font-display font-bold transition-all duration-150 cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4 px-6 py-5 shadow-md shadow-[#051822]/40 select-none overflow-hidden"
            >
              <span className="w-11 h-11 rounded-full bg-[#05121B]/12 border border-[#05121B]/15 flex items-center justify-center shrink-0">
                <MousePointerClick className="w-6 h-6" aria-hidden="true" />
              </span>
              <span className="flex flex-col items-center sm:items-start text-center sm:text-left">
                <span className="text-lg sm:text-xl leading-tight">Click to Earn</span>
                <span className="font-mono-num text-sm sm:text-base font-bold text-[#04231B]">
                  +{formatCurrency(summary.clickValue)} per tap
                </span>
              </span>

              {ripples.map((r) => (
                <span
                  key={`r-${r.id}`}
                  aria-hidden="true"
                  style={{ left: r.x, top: r.y }}
                  className="pointer-events-none absolute w-16 h-16 rounded-full bg-white/30 animate-click-ripple"
                />
              ))}

              {particles.map((p) => (
                <span
                  key={p.id}
                  aria-hidden="true"
                  style={{ left: p.x, top: p.y }}
                  className="pointer-events-none absolute font-mono-num text-sm font-bold text-white drop-shadow animate-float-up"
                >
                  {p.text}
                </span>
              ))}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 text-xs text-[var(--text-secondary)] border-t border-[var(--border-subtle)]">
            <span>
              Run Earnings:{' '}
              <strong className="font-mono-num text-[var(--text-primary)]">
                <NumberDisplay value={state.runEarnings} inspectable />
              </strong>
            </span>
            <span>
              Managers Active:{' '}
              <strong className="font-mono-num text-[var(--text-primary)]">
                {summary.hiredManagersCount} / {summary.totalOriginalManagers}
              </strong>
            </span>
          </div>
        </SectionCard>

        <SectionCard
          title="Prestige & Quick Actions"
          action={
            <span className="font-mono-num text-xs font-semibold text-[var(--accent-gold)] whitespace-nowrap">
              {summary.claimablePrestige > 0
                ? `+${summary.claimablePrestige} Ready`
                : `${summary.prestigeProgressPct.toFixed(1)}%`}
            </span>
          }
          className="lg:col-span-5 flex flex-col justify-between"
          contentClassName="flex-1 flex flex-col justify-between gap-5"
        >
          <div className="space-y-2.5">
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              Reach{' '}
              <span className="font-mono-num text-[var(--text-primary)]">
                {formatCurrency(PRESTIGE_THRESHOLD)}
              </span>{' '}
              in run earnings to earn permanent{' '}
              <span className="text-[var(--accent-gold)] font-medium">+25%</span> income per point.
            </p>

            <div
              className="w-full h-2 rounded-full bg-[var(--bg-secondary)] overflow-hidden"
              role="progressbar"
              aria-label="Prestige milestone progress"
              aria-valuenow={Math.round(summary.prestigeProgressPct)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full bg-[var(--accent-gold)] transition-all duration-300"
                style={{ width: `${summary.prestigeProgressPct}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-mono-num">
              <span>{formatCurrency(state.runEarnings)}</span>
              <span>{formatCurrency(PRESTIGE_THRESHOLD)}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-2 gap-2.5">
            {quickActions.map((item) => (
              <button
                key={item.tab}
                type="button"
                onClick={() => onNavigate(item.tab)}
                className={`min-h-[44px] px-3 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)] text-xs sm:text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap ${item.accentClass}`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </SectionCard>
      </div>

      {/* 4. Operational Summary Cards (Portfolio, Workforce, Competition & Reminders) */}
      <section aria-label="Operational Summary" className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        <SectionCard
          title="Business Portfolio"
          action={
            <button
              type="button"
              onClick={() => onNavigate('businesses')}
              className="text-xs font-medium text-[var(--accent-blue)] hover:underline cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Manage</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          }
        >
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Owned Units</dt>
              <dd className="font-mono-num font-semibold text-[var(--text-primary)] mt-0.5">
                {summary.ownedUnitsCount.toLocaleString('en-US')}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Active Lines</dt>
              <dd className="font-mono-num font-semibold text-[var(--text-primary)] mt-0.5">
                {summary.distinctBusinessesOwned} / 108
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Portfolio Value</dt>
              <dd className="font-mono-num font-semibold text-[var(--accent-emerald)] mt-0.5">
                <NumberDisplay value={summary.businessAssetsValue} inspectable />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Global Reach</dt>
              <dd className="font-mono-num font-semibold text-[var(--text-primary)] mt-0.5">
                {summary.unlockedMarketsCount} mkts · {summary.activeBranchesCount} br
              </dd>
            </div>
          </dl>
        </SectionCard>

        <SectionCard
          title="Workforce Efficiency"
          action={
            <button
              type="button"
              onClick={() => onNavigate('managers')}
              className="text-xs font-medium text-[var(--accent-blue)] hover:underline cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Employees</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          }
        >
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Headcount</dt>
              <dd className="font-mono-num font-semibold text-[var(--text-primary)] mt-0.5">
                {summary.hrHeadcount.toLocaleString('en-US')} ({summary.executiveCount} exec)
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Hired Managers</dt>
              <dd className="font-mono-num font-semibold text-[var(--text-primary)] mt-0.5">
                {summary.hiredManagersCount} / {summary.totalOriginalManagers}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Avg Morale</dt>
              <dd className="font-mono-num font-semibold text-[var(--status-positive)] mt-0.5">
                {summary.averageMorale.toFixed(0)}%
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">HR Multiplier</dt>
              <dd className="font-mono-num font-semibold text-[var(--accent-blue)] mt-0.5">
                {summary.hrRevenueMultiplier.toFixed(2)}x
              </dd>
            </div>
          </dl>
        </SectionCard>

        <SectionCard
          title="Market & Reminders"
          action={
            <button
              type="button"
              onClick={() => onNavigate('competitors')}
              className="text-xs font-medium text-[var(--accent-blue)] hover:underline cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Rankings</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          }
          contentClassName="space-y-3"
        >
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Industry Rank</dt>
              <dd className="font-mono-num font-semibold text-[var(--accent-gold)] mt-0.5">
                #{summary.competitionRank} / {summary.competitionTotalEntries}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Market Share</dt>
              <dd className="font-mono-num font-semibold text-[var(--text-primary)] mt-0.5">
                {summary.marketSharePct.toFixed(1)}%
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Research</dt>
              <dd className="font-mono-num font-semibold text-[var(--text-primary)] mt-0.5">
                {summary.unlockedResearchCount}/{summary.totalResearchNodes} ·{' '}
                {Math.floor(summary.researchPoints).toLocaleString('en-US')} RP
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--text-secondary)]">Ready Actions</dt>
              <dd className="font-mono-num font-semibold text-[var(--accent-emerald)] mt-0.5">
                {summary.affordableUpgradesCount} upgrades
              </dd>
            </div>
          </dl>

          {(summary.overdueLoansCount > 0 || summary.claimableRewardsCount > 0) && (
            <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap gap-2">
              {summary.overdueLoansCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('finance')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#F16B75]/40 bg-[#F16B75]/10 text-xs font-medium text-[#F68D95] hover:bg-[#F16B75]/20 cursor-pointer transition-colors"
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{summary.overdueLoansCount} overdue loan</span>
                </button>
              )}
              {summary.claimableRewardsCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('prestige')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#D6AD55]/40 bg-[#D6AD55]/12 text-xs font-medium text-[#E5C478] hover:bg-[#D6AD55]/20 cursor-pointer transition-colors"
                >
                  <Trophy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{summary.claimableRewardsCount} claimable rewards</span>
                </button>
              )}
            </div>
          )}

          {summary.overdueLoansCount === 0 &&
            summary.claimableRewardsCount === 0 &&
            summary.affordableUpgradesCount > 0 && (
              <div className="pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => onNavigate('upgrades')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-emerald)] hover:underline cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{summary.affordableUpgradesCount} affordable upgrade available</span>
                </button>
              </div>
            )}
        </SectionCard>
      </section>

      {/* 5. Starter Operations / Quick Portfolio */}
      <SectionCard
        title="Starter Operations"
        description="Reinvest early capital into foundational income streams"
        action={
          <button
            type="button"
            onClick={() => onNavigate('businesses')}
            className="text-sm font-medium text-[var(--accent-blue)] hover:underline transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Briefcase className="w-4 h-4" aria-hidden="true" />
            <span>All 108 Businesses</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        }
      >
        <div className="divide-y divide-[var(--border-subtle)]">
          {STARTER_OPERATIONS.map((biz) => {
            const owned = state.businesses[biz.id]?.owned ?? 0;
            const cost1 = calculateBulkCost(biz.baseCost, biz.costGrowthRate, owned, 1);
            const canBuy = state.cash + 1e-6 >= cost1;
            const bizIncome = calculateBusinessIncomePerSec(biz, state);
            const manager = getManagerForBusiness(biz.id);
            const managerHired = manager ? Boolean(state.managers[manager.id]) : false;
            const style = getIndustryVisualStyle(biz.industryId);

            return (
              <div
                key={biz.id}
                className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${style.frameClass} ${style.iconClass}`}
                  >
                    <BusinessIcon iconKey={biz.iconKey} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[var(--text-primary)] truncate">
                        {biz.name}
                      </span>
                      <span className="font-mono-num text-xs text-[var(--text-secondary)]">
                        Owned {owned.toLocaleString('en-US')}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                      {biz.industry} ·{' '}
                      <span className="font-mono-num text-[var(--status-positive)]">
                        {formatRate(bizIncome)}
                      </span>
                      {managerHired && manager ? ` · Managed by ${manager.name}` : ''}
                    </p>
                  </div>
                </div>

                <HoldToBuyButton
                  disabled={!canBuy}
                  onPurchase={() => onBuyBusiness(biz.id, 1)}
                  aria-label={`Buy 1 ${biz.name} for ${formatCurrency(cost1)}`}
                  className={`min-h-[42px] px-4 py-2 rounded-lg text-sm font-semibold font-mono-num transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 ${
                    canBuy
                      ? 'bg-[var(--accent-emerald)] hover:brightness-105 text-[#05121B] cursor-pointer'
                      : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]/60 border border-[var(--border-subtle)] cursor-not-allowed'
                  }`}
                >
                  <Coins className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Buy 1 · {formatCurrency(cost1)}</span>
                </HoldToBuyButton>
              </div>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
});

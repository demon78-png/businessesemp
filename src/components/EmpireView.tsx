import React, { useRef, useState } from 'react';
import { ArrowRight, Briefcase, Coins, Crown, FlaskConical, Globe, MousePointerClick, Swords, TrendingUp, UsersRound } from 'lucide-react';
import {
  ORIGINAL_BUSINESSES,
  PRESTIGE_THRESHOLD,
  getManagerForBusiness,
} from '../game/catalog';
import {
  calculateBulkCost,
  calculateBusinessIncomePerSec,
  calculateClaimablePrestigePoints,
  calculateClickValue,
  calculateTotalIncomePerSec,
  formatCurrency,
  formatRate,
  getPrestigeMultiplier,
} from '../game/formulas';
import type { GameState, TabId } from '../types/game';
import { BusinessIcon, getIndustryVisualStyle } from './BusinessIcon';
import empireBannerImg from '../assets/images/empire_hq_banner_1796395419368.jpg';

interface FloatingParticle {
  id: number;
  x: number;
  y: number;
  text: string;
}

interface EmpireViewProps {
  state: GameState;
  onManualClick: () => number;
  onBuyBusiness: (businessId: string, quantity: number) => void;
  onNavigate: (tab: TabId) => void;
}

const MAX_PARTICLES = 14;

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

  const clickValue = calculateClickValue(state);
  const incomePerSec = calculateTotalIncomePerSec(state);
  const prestigeMult = getPrestigeMultiplier(state.prestigePoints);
  const claimablePrestige = calculateClaimablePrestigePoints(state.runEarnings);
  const prestigeProgress = Math.min(100, (state.runEarnings / PRESTIGE_THRESHOLD) * 100);

  const ownedUnitsCount = Object.values(state.businesses).reduce(
    (sum, b) => sum + b.owned,
    0
  );
  const hiredManagersCount = Object.values(state.managers).filter(Boolean).length;

  const handleClickerPress = (e: React.MouseEvent<HTMLButtonElement>) => {
    const earned = onManualClick();
    if (!state.settings.particlesEnabled) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x =
      e.clientX > 0 ? e.clientX - rect.left : rect.width * (0.4 + Math.random() * 0.2);
    const y =
      e.clientY > 0 ? e.clientY - rect.top : rect.height * 0.35;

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

  // Show first 4 businesses or top affordable/owned businesses for quick access
  const quickBusinesses = ORIGINAL_BUSINESSES.slice(0, 4);

  return (
    <div className="space-y-5 sm:space-y-6 animate-view-enter">
      {/* Hero Empire Overview Banner */}
      <section className="relative overflow-hidden rounded-xl border border-slate-800/80 bg-[#0D1628]">
        <div className="relative grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="relative z-10 lg:col-span-7 p-4 sm:p-8 flex flex-col justify-between gap-4 sm:gap-6">
            <div className="space-y-1.5 sm:space-y-2">
              <p className="text-[11px] sm:text-xs font-medium tracking-wider uppercase text-amber-400">
                Corporate Headquarters
              </p>
              <h1 className="font-display text-xl sm:text-3xl font-bold tracking-tight text-white">
                Build Your Business Empire
              </h1>
              <p className="hidden sm:block text-sm text-slate-300 max-w-xl leading-relaxed">
                Generate immediate revenue by closing deals, then reinvest capital into
                scalable operations, executive managers, and permanent prestige multipliers.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 pt-3 sm:pt-4 border-t border-slate-800/80">
              <div>
                <p className="text-xs text-slate-400">Cash Balance</p>
                <p className="font-mono-num text-base sm:text-xl font-bold text-emerald-400 mt-0.5">
                  {formatCurrency(state.cash)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Passive Income</p>
                <p className="font-mono-num text-base sm:text-xl font-semibold text-white mt-0.5">
                  {formatRate(incomePerSec)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Owned Units</p>
                <p className="font-mono-num text-base sm:text-xl font-semibold text-white mt-0.5">
                  {ownedUnitsCount.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Prestige Bonus</p>
                <p className="font-mono-num text-base sm:text-xl font-semibold text-amber-400 mt-0.5">
                  {prestigeMult.toFixed(2)}x
                </p>
              </div>
            </div>
          </div>

          <div className="relative lg:col-span-5 h-24 sm:h-44 lg:h-auto lg:min-h-full overflow-hidden bg-slate-950">
            {!heroImgError ? (
              <img
                src={empireBannerImg}
                alt="Twilight corporate skyline of your business headquarters"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgError(true)}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#0F1E3A] via-[#0B1324] to-[#172542]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#0D1628] via-[#0D1628]/45 to-transparent lg:block hidden" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D1628] via-transparent to-transparent lg:hidden" />
          </div>
        </div>
      </section>

      {/* Primary Action + Prestige Milestone Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Clicker Action Panel */}
        <section className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0F192D] p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Direct Operations
              </h2>
              <p className="text-sm text-slate-400 mt-0.5">
                Tap to collect immediate deal revenue · {state.totalClicks.toLocaleString()} total clicks
              </p>
            </div>
            <span className="font-mono-num text-sm font-semibold text-emerald-400 whitespace-nowrap">
              +{formatCurrency(clickValue)} / click
            </span>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={handleClickerPress}
              data-testid="clicker-button"
              className="relative w-full min-h-[112px] rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-display font-bold text-lg sm:text-xl transition-all duration-150 cursor-pointer flex items-center justify-center gap-3 px-6 py-5 shadow-lg shadow-emerald-950/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 select-none overflow-hidden"
            >
              <MousePointerClick className="w-6 h-6 shrink-0" aria-hidden="true" />
              <span>Collect Revenue (+{formatCurrency(clickValue)})</span>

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

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-400 border-t border-slate-800/70">
            <span>Run Earnings: <strong className="font-mono-num text-slate-200">{formatCurrency(state.runEarnings)}</strong></span>
            <span>Managers Active: <strong className="font-mono-num text-slate-200">{hiredManagersCount} / 9</strong></span>
          </div>
        </section>

        {/* Prestige & Next Objective Panel */}
        <section className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0F192D] p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-400" aria-hidden="true" />
                <span>Prestige Progress</span>
              </h2>
              <span className="font-mono-num text-xs text-amber-400 font-semibold">
                {claimablePrestige > 0 ? `+${claimablePrestige} Ready` : `${prestigeProgress.toFixed(1)}%`}
              </span>
            </div>

            <p className="text-sm text-slate-400">
              Reach <span className="font-mono-num text-slate-200">{formatCurrency(PRESTIGE_THRESHOLD)}</span> in run earnings to reset and unlock permanent <span className="text-amber-400 font-medium">+25%</span> income per point.
            </p>

            <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all duration-300"
                style={{ width: `${prestigeProgress}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400 font-mono-num">
              <span>{formatCurrency(state.runEarnings)}</span>
              <span>{formatCurrency(PRESTIGE_THRESHOLD)}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('research')}
              className="px-3.5 py-2.5 rounded-lg border border-blue-500/40 bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-2"
            >
              <FlaskConical className="w-4 h-4" aria-hidden="true" />
              <span>Research</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('competitors')}
              className="px-3.5 py-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-2"
            >
              <Swords className="w-4 h-4" aria-hidden="true" />
              <span>Competitors</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('multiplayer')}
              className="px-3.5 py-2.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-2"
            >
              <UsersRound className="w-4 h-4" aria-hidden="true" />
              <span>Multiplayer</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('global')}
              className="px-3.5 py-2.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-2"
            >
              <Globe className="w-4 h-4" aria-hidden="true" />
              <span>Global</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('prestige')}
              className="px-3.5 py-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-2"
            >
              <Crown className="w-4 h-4" aria-hidden="true" />
              <span>Progression</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('upgrades')}
              className="px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-800/70 hover:bg-slate-800 text-slate-100 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-2"
            >
              <TrendingUp className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <span>Upgrades</span>
            </button>
          </div>
        </section>
      </div>

      {/* Quick Portfolio Section */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0F192D] p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Briefcase className="w-5 h-5 text-blue-400" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-white">
              Starter Operations
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('businesses')}
            className="text-sm font-medium text-blue-400 hover:text-blue-300 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>All 108 Businesses</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="divide-y divide-slate-800/80">
          {quickBusinesses.map((biz) => {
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
                      <span className="font-semibold text-white truncate">{biz.name}</span>
                      <span className="font-mono-num text-xs text-slate-400">
                        Owned {owned}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {biz.industry} · <span className="font-mono-num text-emerald-400">{formatRate(bizIncome)}</span>
                      {managerHired && manager ? ` · Managed by ${manager.name}` : ''}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => onBuyBusiness(biz.id, 1)}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold font-mono-num transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 ${
                    canBuy
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                      : 'bg-slate-800/70 text-slate-500 border border-slate-700/50 cursor-not-allowed'
                  }`}
                >
                  <Coins className="w-4 h-4" aria-hidden="true" />
                  <span>Buy 1 · {formatCurrency(cost1)}</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
});

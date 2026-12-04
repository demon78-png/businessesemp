import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Building2,
  Crown,
  FlaskConical,
  Globe,
  Landmark,
  Save,
  Settings,
  Sparkles,
  Swords,
  Users,
} from 'lucide-react';
import {
  assignBusinessStaff,
  assignEmployeeToBusiness,
  buyBusiness,
  buyBusinessPathUpgrade,
  buyInvestment,
  buyUpgrade,
  claimAchievement,
  claimObjective,
  claimOfflineEarnings,
  closeMarketBranch,
  conductPerformanceReview,
  depositToBank,
  expandBusiness,
  fireEmployee,
  fundResearchGrant,
  hireEmployee,
  hireManager,
  openMarketBranch,
  performClick,
  performPrestige,
  promoteEmployee,
  refreshHrCandidates,
  repayLoan,
  researchTechnology,
  sellBusinessUnits,
  sellInvestment,
  setCompensationPolicy,
  setCompetitorDifficulty,
  setPlayerPricingStance,
  takeLoan,
  tickSimulation,
  toggleBusinessShutdown,
  trainEmployee,
  transferEmployeeDepartment,
  unlockCountryMarket,
  upgradeBusinessLevel,
  upgradeMarketBranch,
  withdrawFromBank,
} from './game/engine';
import {
  calculateClaimablePrestigePoints,
  calculateRankSummary,
  calculateTotalIncomePerSec,
  formatCurrency,
  formatRate,
  getPrestigeMultiplier,
} from './game/formulas';
import {
  loadGameFromStorage,
  migrateLegacySaveV1,
  resetGameInStorage,
  sanitizeState,
  saveGameToStorage,
} from './game/storage';
import type {
  CompensationPolicy,
  CompetitorDifficultyId,
  DepartmentId,
  GameState,
  OfflineEarningsSummary,
  PricingStance,
  TabId,
} from './types/game';
import { BusinessesView } from './components/BusinessesView';
import { CompetitorsView } from './components/CompetitorsView';
import { EmployeesView } from './components/EmployeesView';
import { EmpireView } from './components/EmpireView';
import { FinanceView } from './components/FinanceView';
import { GlobalMarketsView } from './components/GlobalMarketsView';
import {
  OfflineEarningsModal,
  PrestigeConfirmModal,
  ResetConfirmModal,
} from './components/Modals';
import { PrestigeView } from './components/PrestigeView';
import { ResearchView } from './components/ResearchView';
import { SettingsView } from './components/SettingsView';
import { StatsView } from './components/StatsView';
import { UpgradesView } from './components/UpgradesView';
import { playTone } from './utils/sound';

const NAV_ITEMS: readonly { id: TabId; label: string; icon: typeof Building2 }[] = [
  { id: 'empire', label: 'Empire', icon: Building2 },
  { id: 'businesses', label: 'Businesses', icon: Briefcase },
  { id: 'finance', label: 'Finance', icon: Landmark },
  { id: 'upgrades', label: 'Upgrades', icon: Sparkles },
  { id: 'managers', label: 'Employees', icon: Users },
  { id: 'global', label: 'Global', icon: Globe },
  { id: 'research', label: 'Research', icon: FlaskConical },
  { id: 'competitors', label: 'Competitors', icon: Swords },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
  { id: 'prestige', label: 'Progression', icon: Crown },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [initialLoad] = useState(() => loadGameFromStorage(window.localStorage, Date.now()));
  const [gameState, setGameState] = useState<GameState>(initialLoad.state);
  const stateRef = useRef<GameState>(initialLoad.state);
  const dirtyRef = useRef(false);

  const [activeTab, setActiveTab] = useState<TabId>('empire');
  const [offlineModal, setOfflineModal] = useState<OfflineEarningsSummary | null>(
    initialLoad.offlineSummary
  );
  const [showPrestigeConfirm, setShowPrestigeConfirm] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [toast, setToast] = useState<string | null>(initialLoad.notice ?? null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const commitState = useCallback((next: GameState, persistNow = false) => {
    stateRef.current = next;
    dirtyRef.current = true;
    setGameState(next);
    if (persistNow) {
      saveGameToStorage(window.localStorage, next, Date.now());
      dirtyRef.current = false;
    }
  }, []);

  // Decoupled simulation loop: updates at 250ms cadence for smooth passive income
  // without rebuilding memoized business/upgrade rows unless state values actually change.
  useEffect(() => {
    let lastTick = performance.now();
    const interval = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - lastTick) / 1000;
      lastTick = now;

      const prev = stateRef.current;
      const updated = tickSimulation(prev, dt, Date.now());
      if (
        updated.cash !== prev.cash ||
        updated.finance.bankBalance !== prev.finance.bankBalance ||
        updated.finance.transactions.length !== prev.finance.transactions.length ||
        updated.finance.loans.length !== prev.finance.loans.length ||
        updated.finance.macro.phase !== prev.finance.macro.phase ||
        updated.hr.totalPayrollPaid !== prev.hr.totalPayrollPaid ||
        updated.hr.employees !== prev.hr.employees ||
        updated.global.markets !== prev.global.markets ||
        updated.global.branches !== prev.global.branches ||
        updated.research !== prev.research ||
        updated.progression !== prev.progression ||
        updated.competitors.cycleCount !== prev.competitors.cycleCount
      ) {
        dirtyRef.current = true;
      }
      stateRef.current = updated;
      setGameState(updated);
    }, 250);

    return () => window.clearInterval(interval);
  }, []);

  // Periodic autosave + save on page hide/unload (only if session modified state)
  useEffect(() => {
    const safeAutoSave = () => {
      if (!dirtyRef.current) return;
      saveGameToStorage(window.localStorage, stateRef.current, Date.now());
      dirtyRef.current = false;
    };

    const saveInterval = window.setInterval(safeAutoSave, 5000);

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        safeAutoSave();
      }
    };
    const handleUnload = () => {
      safeAutoSave();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      window.clearInterval(saveInterval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, []);

  const handleManualClick = useCallback(() => {
    const res = performClick(stateRef.current);
    commitState(res.state);
    playTone(res.state.settings.soundEnabled, 'click');
    return res.earned;
  }, [commitState]);

  const handleBuyBusiness = useCallback(
    (businessId: string, quantity: number) => {
      const res = buyBusiness(stateRef.current, businessId, quantity);
      if (!res.ok) {
        if (res.error) showToast(res.error);
        return;
      }
      commitState(res.state, true);
      playTone(res.state.settings.soundEnabled, 'purchase');
    },
    [commitState, showToast]
  );

  const handleBusinessAction = useCallback(
    (action: () => ReturnType<typeof buyBusiness>, playPurchaseTone = true) => {
      const res = action();
      if (!res.ok) {
        if (res.error) showToast(res.error);
        return;
      }
      commitState(res.state, true);
      if (playPurchaseTone) {
        playTone(res.state.settings.soundEnabled, 'purchase');
      }
    },
    [commitState, showToast]
  );

  const handleLevelUp = useCallback(
    (businessId: string) =>
      handleBusinessAction(() => upgradeBusinessLevel(stateRef.current, businessId)),
    [handleBusinessAction]
  );

  const handleExpand = useCallback(
    (businessId: string) =>
      handleBusinessAction(() => expandBusiness(stateRef.current, businessId)),
    [handleBusinessAction]
  );

  const handleAssignStaff = useCallback(
    (businessId: string, delta: 1 | -1) =>
      handleBusinessAction(
        () => assignBusinessStaff(stateRef.current, businessId, delta),
        delta === 1
      ),
    [handleBusinessAction]
  );

  const handleBuyPathUpgrade = useCallback(
    (businessId: string, upgradeId: string) =>
      handleBusinessAction(() =>
        buyBusinessPathUpgrade(stateRef.current, businessId, upgradeId)
      ),
    [handleBusinessAction]
  );

  const handleToggleShutdown = useCallback(
    (businessId: string) =>
      handleBusinessAction(
        () => toggleBusinessShutdown(stateRef.current, businessId),
        false
      ),
    [handleBusinessAction]
  );

  const handleSellUnits = useCallback(
    (businessId: string, quantity: number) =>
      handleBusinessAction(() =>
        sellBusinessUnits(stateRef.current, businessId, quantity)
      ),
    [handleBusinessAction]
  );

  const handleBuyUpgrade = useCallback(
    (upgradeId: string) => {
      const res = buyUpgrade(stateRef.current, upgradeId);
      if (!res.ok) {
        if (res.error) showToast(res.error);
        return;
      }
      commitState(res.state, true);
      playTone(res.state.settings.soundEnabled, 'purchase');
    },
    [commitState, showToast]
  );

  const handleHireManager = useCallback(
    (managerId: string) => {
      const res = hireManager(stateRef.current, managerId);
      if (!res.ok) {
        if (res.error) showToast(res.error);
        return;
      }
      commitState(res.state, true);
      playTone(res.state.settings.soundEnabled, 'purchase');
    },
    [commitState, showToast]
  );

  const handleDepositBank = useCallback(
    (amount: number) =>
      handleBusinessAction(() => depositToBank(stateRef.current, amount, Date.now())),
    [handleBusinessAction]
  );

  const handleWithdrawBank = useCallback(
    (amount: number) =>
      handleBusinessAction(() => withdrawFromBank(stateRef.current, amount, Date.now())),
    [handleBusinessAction]
  );

  const handleTakeLoan = useCallback(
    (offerId: string, principal: number) =>
      handleBusinessAction(() => takeLoan(stateRef.current, offerId, principal, Date.now())),
    [handleBusinessAction]
  );

  const handleRepayLoan = useCallback(
    (loanId: string, payFull: boolean) =>
      handleBusinessAction(() => repayLoan(stateRef.current, loanId, payFull, Date.now())),
    [handleBusinessAction]
  );

  const handleBuyInvestment = useCallback(
    (instrumentId: string, units: number) =>
      handleBusinessAction(() => buyInvestment(stateRef.current, instrumentId, units, Date.now())),
    [handleBusinessAction]
  );

  const handleSellInvestment = useCallback(
    (instrumentId: string, units: number) =>
      handleBusinessAction(() => sellInvestment(stateRef.current, instrumentId, units, Date.now())),
    [handleBusinessAction]
  );

  const handleHireEmployee = useCallback(
    (candidateId: string) =>
      handleBusinessAction(() => hireEmployee(stateRef.current, candidateId, Date.now())),
    [handleBusinessAction]
  );

  const handleFireEmployee = useCallback(
    (employeeId: string) =>
      handleBusinessAction(() => fireEmployee(stateRef.current, employeeId, Date.now()), false),
    [handleBusinessAction]
  );

  const handlePromoteEmployee = useCallback(
    (employeeId: string) =>
      handleBusinessAction(() => promoteEmployee(stateRef.current, employeeId, Date.now())),
    [handleBusinessAction]
  );

  const handleTrainEmployee = useCallback(
    (employeeId: string) =>
      handleBusinessAction(() => trainEmployee(stateRef.current, employeeId, Date.now())),
    [handleBusinessAction]
  );

  const handleAssignEmployee = useCallback(
    (employeeId: string, businessId: string | null) =>
      handleBusinessAction(
        () => assignEmployeeToBusiness(stateRef.current, employeeId, businessId),
        false
      ),
    [handleBusinessAction]
  );

  const handleTransferDepartment = useCallback(
    (employeeId: string, department: DepartmentId) =>
      handleBusinessAction(
        () => transferEmployeeDepartment(stateRef.current, employeeId, department),
        false
      ),
    [handleBusinessAction]
  );

  const handleReviewEmployee = useCallback(
    (employeeId: string, grantRaise: boolean) =>
      handleBusinessAction(
        () => conductPerformanceReview(stateRef.current, employeeId, grantRaise, Date.now()),
        grantRaise
      ),
    [handleBusinessAction]
  );

  const handleSetCompensationPolicy = useCallback(
    (policy: CompensationPolicy) =>
      handleBusinessAction(() => setCompensationPolicy(stateRef.current, policy), false),
    [handleBusinessAction]
  );

  const handleRefreshCandidates = useCallback(
    () => handleBusinessAction(() => refreshHrCandidates(stateRef.current), false),
    [handleBusinessAction]
  );

  const handleUnlockMarket = useCallback(
    (marketId: string) =>
      handleBusinessAction(() => unlockCountryMarket(stateRef.current, marketId, Date.now())),
    [handleBusinessAction]
  );

  const handleOpenBranch = useCallback(
    (marketId: string, businessId: string) =>
      handleBusinessAction(() => openMarketBranch(stateRef.current, marketId, businessId, Date.now())),
    [handleBusinessAction]
  );

  const handleUpgradeBranch = useCallback(
    (branchId: string) =>
      handleBusinessAction(() => upgradeMarketBranch(stateRef.current, branchId, Date.now())),
    [handleBusinessAction]
  );

  const handleCloseBranch = useCallback(
    (branchId: string) =>
      handleBusinessAction(() => closeMarketBranch(stateRef.current, branchId, Date.now()), false),
    [handleBusinessAction]
  );

  const handleResearchNode = useCallback(
    (nodeId: string) =>
      handleBusinessAction(() => researchTechnology(stateRef.current, nodeId, Date.now())),
    [handleBusinessAction]
  );

  const handleFundGrant = useCallback(
    (grantId: string) =>
      handleBusinessAction(() => fundResearchGrant(stateRef.current, grantId, Date.now())),
    [handleBusinessAction]
  );

  const handleClaimAchievement = useCallback(
    (achievementId: string) =>
      handleBusinessAction(() => claimAchievement(stateRef.current, achievementId, Date.now())),
    [handleBusinessAction]
  );

  const handleClaimObjective = useCallback(
    (objectiveId: string) =>
      handleBusinessAction(() => claimObjective(stateRef.current, objectiveId, Date.now())),
    [handleBusinessAction]
  );

  const handleSelectDifficulty = useCallback(
    (difficulty: CompetitorDifficultyId, resetRivals = false) =>
      handleBusinessAction(
        () => setCompetitorDifficulty(stateRef.current, difficulty, resetRivals, Date.now()),
        false
      ),
    [handleBusinessAction]
  );

  const handleSetPricingStance = useCallback(
    (stance: PricingStance) =>
      handleBusinessAction(
        () => setPlayerPricingStance(stateRef.current, stance, Date.now()),
        false
      ),
    [handleBusinessAction]
  );

  const handleClaimOffline = useCallback(() => {
    if (!offlineModal) return;
    const next = claimOfflineEarnings(
      stateRef.current,
      offlineModal.amount,
      Date.now()
    );
    commitState(next, true);
    setOfflineModal(null);
    playTone(next.settings.soundEnabled, 'purchase');
  }, [commitState, offlineModal]);

  const handleConfirmPrestige = useCallback(() => {
    const res = performPrestige(stateRef.current, Date.now());
    setShowPrestigeConfirm(false);
    if (!res.ok) {
      if (res.error) showToast(res.error);
      return;
    }
    commitState(res.state, true);
    playTone(res.state.settings.soundEnabled, 'prestige');
    showToast(`Prestige complete. Permanent multiplier is now ${getPrestigeMultiplier(res.state.prestigePoints).toFixed(2)}x.`);
  }, [commitState, showToast]);

  const handleConfirmReset = useCallback(() => {
    const fresh = resetGameInStorage(window.localStorage, Date.now());
    commitState(fresh, true);
    setShowResetConfirm(false);
    setActiveTab('empire');
    showToast('Game progress reset.');
  }, [commitState, showToast]);

  const handleSaveNow = useCallback(() => {
    const ok = saveGameToStorage(window.localStorage, stateRef.current, Date.now());
    if (ok) {
      const updated = { ...stateRef.current, lastSavedAt: Date.now() };
      stateRef.current = updated;
      setGameState(updated);
      showToast('Progress saved.');
    } else {
      showToast('Unable to write to local storage.');
    }
  }, [showToast]);

  const handleToggleParticles = useCallback(() => {
    const next: GameState = {
      ...stateRef.current,
      settings: {
        ...stateRef.current.settings,
        particlesEnabled: !stateRef.current.settings.particlesEnabled,
      },
    };
    commitState(next, true);
  }, [commitState]);

  const handleToggleSound = useCallback(() => {
    const next: GameState = {
      ...stateRef.current,
      settings: {
        ...stateRef.current.settings,
        soundEnabled: !stateRef.current.settings.soundEnabled,
      },
    };
    commitState(next, true);
  }, [commitState]);

  const handleImportSaveJson = useCallback(
    (jsonText: string): { ok: boolean; message: string } => {
      try {
        const parsed = JSON.parse(jsonText);
        if (!parsed || typeof parsed !== 'object') {
          return { ok: false, message: 'Save JSON must be an object.' };
        }
        const now = Date.now();
        const next =
          (parsed as { version?: number }).version === 2
            ? sanitizeState(parsed, now)
            : migrateLegacySaveV1(parsed, now) ?? sanitizeState(parsed, now);

        commitState(next, true);
        showToast('Save imported successfully.');
        return { ok: true, message: 'Save imported and verified.' };
      } catch {
        return { ok: false, message: 'Invalid JSON syntax. Current save untouched.' };
      }
    },
    [commitState, showToast]
  );

  const incomePerSec = calculateTotalIncomePerSec(gameState);
  const claimablePrestige = calculateClaimablePrestigePoints(gameState.runEarnings);
  const prestigeMult = getPrestigeMultiplier(gameState.prestigePoints);
  const currentRank = calculateRankSummary(gameState).currentRank;
  const prestigeHeadStartRp = Math.max(
    0,
    (currentRank.rank - 1) * 15 + (gameState.prestigePoints + claimablePrestige) * 10
  );

  // Mobile primary bottom tabs (5 fit cleanly in 390px), with Stats, Prestige & Settings in compact top header
  const mobileBottomTabs: TabId[] = ['empire', 'businesses', 'finance', 'upgrades', 'managers'];

  return (
    <div className="min-h-screen bg-[#070D19] text-slate-100 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col border-r border-slate-800/80 bg-[#0A1222]">
        <div className="px-6 py-5 border-b border-slate-800/80 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-400/15 border border-amber-400/35 flex items-center justify-center text-amber-400 shrink-0">
            <Crown className="w-5 h-5" aria-hidden="true" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            Business Empire
          </span>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                data-testid={`nav-${item.id}`}
                aria-current={active ? 'page' : undefined}
                className={`w-full px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer flex items-center justify-between gap-3 whitespace-nowrap ${
                  active
                    ? 'bg-blue-600/20 text-white border border-blue-500/40'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-blue-400' : item.id === 'prestige' ? 'text-amber-400' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </span>
                {item.id === 'prestige' && claimablePrestige > 0 && (
                  <span className="font-mono-num text-xs font-bold text-amber-400">
                    +{claimablePrestige}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-2 text-xs text-slate-400">
          <div className="flex items-center justify-between">
            <span>Prestige Bonus</span>
            <span className="font-mono-num text-amber-400 font-semibold">
              {prestigeMult.toFixed(2)}x
            </span>
          </div>
          <button
            type="button"
            onClick={handleSaveNow}
            className="w-full py-2 px-3 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-200 font-medium transition-colors cursor-pointer flex items-center justify-center gap-2"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save Progress</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top HUD */}
        <header className="sticky top-0 z-30 h-13 md:h-16 px-2.5 sm:px-6 border-b border-slate-800/80 bg-[#0A1222]/95 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-1.5 sm:gap-4 min-w-0">
            <div className="min-w-0">
              <span className="text-[11px] uppercase tracking-wider text-slate-400 hidden sm:inline mr-2">
                Cash
              </span>
              <span
                data-testid="hud-cash"
                className="font-mono-num text-[13px] sm:text-xl font-bold text-emerald-400 whitespace-nowrap"
              >
                {formatCurrency(gameState.cash)}
              </span>
            </div>

            <span className="text-slate-700" aria-hidden="true">
              ·
            </span>

            <div className="min-w-0">
              <span className="text-[11px] uppercase tracking-wider text-slate-400 hidden sm:inline mr-2">
                Income
              </span>
              <span
                data-testid="hud-income"
                className="font-mono-num text-[11px] sm:text-sm font-semibold text-slate-200 whitespace-nowrap"
              >
                {formatRate(incomePerSec)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('prestige')}
              data-testid="hud-prestige-button"
              aria-label="Open Progression & Prestige"
              className={`px-2 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                claimablePrestige > 0
                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  : 'bg-slate-800 text-amber-300 hover:bg-slate-700 border border-slate-700'
              }`}
            >
              <Crown className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Progression</span>
              {claimablePrestige > 0 && (
                <span className="font-mono-num font-bold">+{claimablePrestige}</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('research')}
              data-testid="hud-research-button"
              aria-label="Open Research & Development"
              className={`md:hidden p-1.5 rounded-lg border transition-colors cursor-pointer ${
                activeTab === 'research'
                  ? 'bg-blue-600 text-white border-blue-500'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border-slate-700'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('competitors')}
              data-testid="hud-competitors-button"
              aria-label="Open AI Competitors"
              className={`md:hidden p-1.5 rounded-lg border transition-colors cursor-pointer ${
                activeTab === 'competitors'
                  ? 'bg-blue-600 text-white border-blue-500'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border-slate-700'
              }`}
            >
              <Swords className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('global')}
              data-testid="hud-global-button"
              aria-label="Open Global Expansion"
              className={`md:hidden p-1.5 rounded-lg border transition-colors cursor-pointer ${
                activeTab === 'global'
                  ? 'bg-blue-600 text-white border-blue-500'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border-slate-700'
              }`}
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('stats')}
              data-testid="hud-stats-button"
              aria-label="Open Statistics"
              className={`md:hidden p-1.5 rounded-lg border transition-colors cursor-pointer ${
                activeTab === 'stats'
                  ? 'bg-blue-600 text-white border-blue-500'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border-slate-700'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              data-testid="hud-settings-button"
              aria-label="Open Settings"
              className={`md:hidden p-1.5 rounded-lg border transition-colors cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-blue-600 text-white border-blue-500'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border-slate-700'
              }`}
            >
              <Settings className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-20 md:pb-8 max-w-6xl w-full mx-auto">
          {activeTab === 'empire' && (
            <EmpireView
              state={gameState}
              onManualClick={handleManualClick}
              onBuyBusiness={handleBuyBusiness}
              onNavigate={setActiveTab}
            />
          )}
          {activeTab === 'businesses' && (
            <BusinessesView
              state={gameState}
              onBuyBusiness={handleBuyBusiness}
              onLevelUp={handleLevelUp}
              onExpand={handleExpand}
              onAssignStaff={handleAssignStaff}
              onBuyPathUpgrade={handleBuyPathUpgrade}
              onToggleShutdown={handleToggleShutdown}
              onSellUnits={handleSellUnits}
            />
          )}
          {activeTab === 'finance' && (
            <FinanceView
              state={gameState}
              onDeposit={handleDepositBank}
              onWithdraw={handleWithdrawBank}
              onTakeLoan={handleTakeLoan}
              onRepayLoan={handleRepayLoan}
              onBuyInvestment={handleBuyInvestment}
              onSellInvestment={handleSellInvestment}
            />
          )}
          {activeTab === 'upgrades' && (
            <UpgradesView state={gameState} onBuyUpgrade={handleBuyUpgrade} />
          )}
          {activeTab === 'managers' && (
            <EmployeesView
              state={gameState}
              onHireEmployee={handleHireEmployee}
              onFireEmployee={handleFireEmployee}
              onPromoteEmployee={handlePromoteEmployee}
              onTrainEmployee={handleTrainEmployee}
              onAssignEmployee={handleAssignEmployee}
              onTransferDepartment={handleTransferDepartment}
              onReviewEmployee={handleReviewEmployee}
              onSetPolicy={handleSetCompensationPolicy}
              onRefreshCandidates={handleRefreshCandidates}
              onHireManager={handleHireManager}
            />
          )}
          {activeTab === 'global' && (
            <GlobalMarketsView
              state={gameState}
              onUnlockMarket={handleUnlockMarket}
              onOpenBranch={handleOpenBranch}
              onUpgradeBranch={handleUpgradeBranch}
              onCloseBranch={handleCloseBranch}
            />
          )}
          {activeTab === 'research' && (
            <ResearchView
              state={gameState}
              onResearchNode={handleResearchNode}
              onFundGrant={handleFundGrant}
            />
          )}
          {activeTab === 'competitors' && (
            <CompetitorsView
              state={gameState}
              onSelectDifficulty={handleSelectDifficulty}
              onSetPricingStance={handleSetPricingStance}
            />
          )}
          {activeTab === 'stats' && <StatsView state={gameState} />}
          {activeTab === 'prestige' && (
            <PrestigeView
              state={gameState}
              onRequestPrestige={() => setShowPrestigeConfirm(true)}
              onClaimAchievement={handleClaimAchievement}
              onClaimObjective={handleClaimObjective}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsView
              state={gameState}
              onSaveNow={handleSaveNow}
              onToggleParticles={handleToggleParticles}
              onToggleSound={handleToggleSound}
              onImportSaveJson={handleImportSaveJson}
              onRequestReset={() => setShowResetConfirm(true)}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation (<= 58px height) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-[#0A1222] border-t border-slate-800/90 grid grid-cols-5"
      >
        {mobileBottomTabs.map((tabId) => {
          const item = NAV_ITEMS.find((n) => n.id === tabId)!;
          const Icon = item.icon;
          const active = activeTab === tabId;
          return (
            <button
              key={tabId}
              type="button"
              data-testid={`mobile-nav-${tabId}`}
              onClick={() => setActiveTab(tabId)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                active ? 'text-blue-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 md:bottom-6 right-4 z-40 max-w-sm rounded-lg border border-slate-700 bg-[#111C31] px-4 py-2.5 text-xs font-medium text-slate-100 shadow-xl"
        >
          {toast}
        </div>
      )}

      {/* Modals */}
      {offlineModal && (
        <OfflineEarningsModal summary={offlineModal} onClaim={handleClaimOffline} />
      )}

      {showPrestigeConfirm && (
        <PrestigeConfirmModal
          claimablePoints={claimablePrestige}
          newMultiplier={getPrestigeMultiplier(gameState.prestigePoints + claimablePrestige)}
          headStartRp={prestigeHeadStartRp}
          onCancel={() => setShowPrestigeConfirm(false)}
          onConfirm={handleConfirmPrestige}
        />
      )}

      {showResetConfirm && (
        <ResetConfirmModal
          onCancel={() => setShowResetConfirm(false)}
          onConfirm={handleConfirmReset}
        />
      )}
    </div>
  );
}

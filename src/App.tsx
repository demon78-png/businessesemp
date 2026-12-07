import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { Crown } from 'lucide-react';
import {
  acknowledgeConglomerateVictory,
  acquireRivalConglomerate,
  acquireStrategicTarget,
  assignBusinessStaff,
  assignEmployeeToBusiness,
  buyBusiness,
  buyBusinessPathUpgrade,
  buyInvestment,
  buyUpgrade,
  claimAchievement,
  claimMasteryTier,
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
  applyMultiplayerWalletAdjustment,
} from './game/engine';
import {
  calculateClaimablePrestigePoints,
  calculateMarketCompetitionSummary,
  calculateMasterySummary,
  calculatePlayerMaBonus,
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
import { EmpireView } from './components/EmpireView';
import {
  ConglomerateVictoryModal,
  OfflineEarningsModal,
  PrestigeConfirmModal,
  ResetConfirmModal,
} from './components/Modals';
import { PageSkeleton } from './components/PageSkeleton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { DesktopSidebar } from './components/shell/DesktopSidebar';
import { MobileBottomNavigation } from './components/shell/MobileBottomNavigation';
import { MobileMoreDrawer } from './components/shell/MobileMoreDrawer';
import { TopHud } from './components/shell/TopHud';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { FirebaseProvider, useFirebase } from './firebase/FirebaseProvider';

const BusinessesView = lazy(() =>
  import('./components/BusinessesView').then((m) => ({ default: m.BusinessesView }))
);
const CompetitorsView = lazy(() =>
  import('./components/CompetitorsView').then((m) => ({ default: m.CompetitorsView }))
);
const EmployeesView = lazy(() =>
  import('./components/EmployeesView').then((m) => ({ default: m.EmployeesView }))
);
const FinanceView = lazy(() =>
  import('./components/FinanceView').then((m) => ({ default: m.FinanceView }))
);
const GlobalMarketsView = lazy(() =>
  import('./components/GlobalMarketsView').then((m) => ({ default: m.GlobalMarketsView }))
);
const MultiplayerView = lazy(() =>
  import('./components/MultiplayerView').then((m) => ({ default: m.MultiplayerView }))
);
const PrestigeView = lazy(() =>
  import('./components/PrestigeView').then((m) => ({ default: m.PrestigeView }))
);
const ResearchView = lazy(() =>
  import('./components/ResearchView').then((m) => ({ default: m.ResearchView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const StatsView = lazy(() =>
  import('./components/StatsView').then((m) => ({ default: m.StatsView }))
);
const UpgradesView = lazy(() =>
  import('./components/UpgradesView').then((m) => ({ default: m.UpgradesView }))
);
import {
  MultiplayerSocketClient,
  multiplayerApi,
} from './services/multiplayerClient';
import type {
  MultiplayerWorkspacePayload,
  WalletAdjustmentReceipt,
  WsServerEvent,
} from './types/multiplayer';
import { playTone } from './utils/sound';

export default function App() {
  const [initialLoad] = useState(() => loadGameFromStorage(window.localStorage, Date.now()));
  const [gameState, setGameState] = useState<GameState>(initialLoad.state);
  const stateRef = useRef<GameState>(initialLoad.state);
  const dirtyRef = useRef(false);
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

  const handleRestoreCloudGameState = useCallback(
    (cloudState: GameState) => {
      const sanitized = sanitizeState(cloudState, Date.now());
      commitState(sanitized, true);
    },
    [commitState]
  );

  return (
    <FirebaseProvider
      getLatestGameState={() => stateRef.current}
      onRestoreCloudGameState={handleRestoreCloudGameState}
      onNotify={showToast}
    >
      <AppShell
        gameState={gameState}
        setRawGameState={setGameState}
        stateRef={stateRef}
        dirtyRef={dirtyRef}
        offlineInitial={initialLoad.offlineSummary}
        commitState={commitState}
        showToast={showToast}
        toast={toast}
      />
    </FirebaseProvider>
  );
}

interface AppShellProps {
  gameState: GameState;
  setRawGameState: React.Dispatch<React.SetStateAction<GameState>>;
  stateRef: React.MutableRefObject<GameState>;
  dirtyRef: React.MutableRefObject<boolean>;
  offlineInitial: OfflineEarningsSummary | null;
  commitState: (next: GameState, persistNow?: boolean) => void;
  showToast: (message: string) => void;
  toast: string | null;
}

function AppShell({
  gameState,
  setRawGameState,
  stateRef,
  dirtyRef,
  offlineInitial,
  commitState,
  showToast,
  toast,
}: AppShellProps) {
  const fb = useFirebase();
  const [activeTab, setActiveTab] = useState<TabId>('empire');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [offlineModal, setOfflineModal] = useState<OfflineEarningsSummary | null>(
    offlineInitial
  );
  const [showPrestigeConfirm, setShowPrestigeConfirm] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const navigateTo = useCallback((tab: TabId) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  }, []);

  // Multiplayer in-memory session & live server state (never stored in localStorage)
  const [mpToken, setMpToken] = useState<string | null>(null);
  const mpTokenRef = useRef<string | null>(null);
  const [mpWorkspace, setMpWorkspace] = useState<MultiplayerWorkspacePayload | null>(null);
  const [mpLoading, setMpLoading] = useState(false);
  const mpSocketRef = useRef<MultiplayerSocketClient | null>(null);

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
      setRawGameState(updated);
    }, 250);

    return () => window.clearInterval(interval);
  }, [dirtyRef, setRawGameState, stateRef]);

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
    (businessId: string, quantity: number): boolean => {
      const res = buyBusiness(stateRef.current, businessId, quantity);
      if (!res.ok) {
        if (res.error) showToast(res.error);
        return false;
      }
      commitState(res.state, true);
      playTone(res.state.settings.soundEnabled, 'purchase');
      return true;
    },
    [commitState, showToast]
  );

  const handleBusinessAction = useCallback(
    (action: () => ReturnType<typeof buyBusiness>, playPurchaseTone = true): boolean => {
      const res = action();
      if (!res.ok) {
        if (res.error) showToast(res.error);
        return false;
      }
      commitState(res.state, true);
      if (playPurchaseTone) {
        playTone(res.state.settings.soundEnabled, 'purchase');
      }
      return true;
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
    (upgradeId: string): boolean => {
      const res = buyUpgrade(stateRef.current, upgradeId);
      if (!res.ok) {
        if (res.error) showToast(res.error);
        return false;
      }
      commitState(res.state, true);
      playTone(res.state.settings.soundEnabled, 'purchase');
      return true;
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

  const handleAcquireTarget = useCallback(
    (targetId: string) =>
      handleBusinessAction(
        () => acquireStrategicTarget(stateRef.current, targetId, Date.now()),
        true
      ),
    [handleBusinessAction]
  );

  const handleAcquireRival = useCallback(
    (rivalId: string) => {
      const res = acquireRivalConglomerate(stateRef.current, rivalId, Date.now());
      if (!res.ok) {
        if (res.error) showToast(res.error);
        return;
      }
      commitState(res.state, true);
      playTone(res.state.settings.soundEnabled, 'prestige');
      if (res.summary) showToast(res.summary);
    },
    [commitState, showToast]
  );

  const handleClaimMasteryTier = useCallback(
    (tierId: string) => {
      const res = claimMasteryTier(stateRef.current, tierId, Date.now());
      if (!res.ok) {
        if (res.error) showToast(res.error);
        return;
      }
      commitState(res.state, true);
      playTone(res.state.settings.soundEnabled, 'prestige');
      if (res.summary) showToast(res.summary);
    },
    [commitState, showToast]
  );

  const handleAcknowledgeVictory = useCallback(() => {
    const next = acknowledgeConglomerateVictory(stateRef.current);
    commitState(next, true);
  }, [commitState]);

  const refreshMpWorkspace = useCallback(
    async (explicitToken?: string | null) => {
      const activeTok = explicitToken !== undefined ? explicitToken : mpTokenRef.current;
      setMpLoading(true);
      try {
        const wsData = await multiplayerApi.fetchWorkspace(activeTok);
        setMpWorkspace(wsData);
        if (activeTok) {
          const pending = await multiplayerApi.claimPendingWallet(activeTok);
          if (pending.cashDelta !== 0 || pending.rpDelta !== 0) {
            const adj = applyMultiplayerWalletAdjustment(
              stateRef.current,
              pending.cashDelta,
              pending.rpDelta,
              pending.reasons.join(' · ') || 'Multiplayer trade settlement',
              Date.now()
            );
            if (adj.ok) {
              commitState(adj.state, true);
            }
          }
        }
      } catch {
        // Leave existing workspace untouched if temporary network error
      } finally {
        setMpLoading(false);
      }
    },
    [commitState]
  );

  useEffect(() => {
    mpTokenRef.current = mpToken;
    mpSocketRef.current?.setToken(mpToken);
  }, [mpToken]);

  useEffect(() => {
    if (activeTab !== 'multiplayer' && !mpToken) return;

    void refreshMpWorkspace(mpTokenRef.current);

    if (!mpSocketRef.current) {
      const sock = new MultiplayerSocketClient({
        onStatusChange: () => {},
        onEvent: (event: WsServerEvent) => {
          if (event.type === 'workspace:refresh' || event.type === 'presence:update') {
            void refreshMpWorkspace(mpTokenRef.current);
          } else if (event.type === 'alliance:chat') {
            setMpWorkspace((prev) => {
              if (!prev || !prev.myAlliance || prev.myAlliance.id !== event.allianceId) {
                return prev;
              }
              if (prev.myAlliance.chat.some((m) => m.id === event.entry.id)) {
                return prev;
              }
              return {
                ...prev,
                myAlliance: {
                  ...prev.myAlliance,
                  chat: [...prev.myAlliance.chat, event.entry].slice(-50),
                },
              };
            });
          } else if (event.type === 'auth:error') {
            mpTokenRef.current = null;
            setMpToken(null);
            void refreshMpWorkspace(null);
          }
        },
      });
      sock.setToken(mpTokenRef.current);
      sock.connect();
      mpSocketRef.current = sock;
    }
  }, [activeTab, mpToken, refreshMpWorkspace]);

  useEffect(() => {
    return () => {
      mpSocketRef.current?.dispose();
      mpSocketRef.current = null;
    };
  }, []);

  const handleMpAuthenticated = useCallback(
    (newToken: string, workspaceData: MultiplayerWorkspacePayload) => {
      mpTokenRef.current = newToken;
      setMpToken(newToken);
      setMpWorkspace(workspaceData);
      mpSocketRef.current?.setToken(newToken);
    },
    []
  );

  const handleMpApplyReceipt = useCallback(
    (receipt: WalletAdjustmentReceipt) => {
      if (receipt.cashDelta !== 0 || receipt.rpDelta !== 0) {
        const res = applyMultiplayerWalletAdjustment(
          stateRef.current,
          receipt.cashDelta,
          receipt.rpDelta,
          receipt.reason,
          Date.now()
        );
        if (res.ok) {
          commitState(res.state, true);
        }
      }
      setMpWorkspace(receipt.workspace);
    },
    [commitState]
  );

  const handleMpLogout = useCallback(() => {
    mpTokenRef.current = null;
    setMpToken(null);
    mpSocketRef.current?.dispose();
    mpSocketRef.current = null;
    void refreshMpWorkspace(null);
  }, [refreshMpWorkspace]);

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
    if (fb.user && fb.emailVerified && fb.networkOnline) {
      void fb.syncNow(fresh, true);
    }
    showToast('Game progress reset.');
  }, [commitState, fb, showToast]);

  const handleSaveNow = useCallback(() => {
    const ok = saveGameToStorage(window.localStorage, stateRef.current, Date.now());
    if (ok) {
      const updated = { ...stateRef.current, lastSavedAt: Date.now() };
      stateRef.current = updated;
      commitState(updated, false);
      dirtyRef.current = false;
      if (fb.user && fb.emailVerified && fb.networkOnline) {
        void fb.syncNow(updated, false);
      }
      showToast('Progress saved.');
    } else {
      showToast('Unable to write to local storage.');
    }
  }, [commitState, dirtyRef, fb, showToast, stateRef]);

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

  const incomePerSec = useMemo(
    () => calculateTotalIncomePerSec(gameState),
    [
      gameState.businesses,
      gameState.upgrades,
      gameState.managers,
      gameState.hr,
      gameState.global,
      gameState.finance,
      gameState.research,
      gameState.prestigePoints,
      gameState.progression,
      gameState.competitors,
    ]
  );
  const claimablePrestige = useMemo(
    () => calculateClaimablePrestigePoints(gameState.runEarnings),
    [gameState.runEarnings]
  );
  const prestigeMult = useMemo(
    () => getPrestigeMultiplier(gameState.prestigePoints),
    [gameState.prestigePoints]
  );
  const currentRank = useMemo(
    () => calculateRankSummary(gameState).currentRank,
    [gameState.progression, gameState.lifetimeEarnings, gameState.businesses]
  );
  const prestigeHeadStartRp = useMemo(
    () =>
      Math.max(
        0,
        (currentRank.rank - 1) * 15 + (gameState.prestigePoints + claimablePrestige) * 10
      ),
    [currentRank.rank, gameState.prestigePoints, claimablePrestige]
  );
  const masterySummary = useMemo(
    () => calculateMasterySummary(gameState),
    [gameState.progression, gameState.lifetimeEarnings, gameState.businesses]
  );
  const showVictoryModal =
    masterySummary.isSupremeVictoryUnlocked && !gameState.progression.victoryAcknowledged;
  const victoryCompSummary = useMemo(
    () => (showVictoryModal ? calculateMarketCompetitionSummary(gameState) : null),
    [showVictoryModal, gameState.competitors, gameState.global, gameState.businesses]
  );
  const victoryRivalBuyouts = useMemo(
    () => (showVictoryModal ? calculatePlayerMaBonus(gameState).rivalCount : 0),
    [showVictoryModal, gameState.competitors]
  );

  useEffect(() => {
    const handleGlobalShortcuts = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveNow();
        return;
      }

      if (e.code === 'Space' || e.key === ' ') {
        if (e.repeat || activeTab !== 'empire') return;
        if (
          offlineModal ||
          showPrestigeConfirm ||
          showResetConfirm ||
          mobileMenuOpen ||
          fb.conflict ||
          showVictoryModal
        ) {
          return;
        }
        const activeEl = document.activeElement as HTMLElement | null;
        if (activeEl) {
          const tag = activeEl.tagName;
          if (
            tag === 'INPUT' ||
            tag === 'TEXTAREA' ||
            tag === 'SELECT' ||
            tag === 'BUTTON' ||
            tag === 'A' ||
            activeEl.isContentEditable
          ) {
            return;
          }
        }
        e.preventDefault();
        handleManualClick();
      }
    };

    window.addEventListener('keydown', handleGlobalShortcuts);
    return () => window.removeEventListener('keydown', handleGlobalShortcuts);
  }, [
    activeTab,
    fb.conflict,
    handleManualClick,
    handleSaveNow,
    mobileMenuOpen,
    offlineModal,
    showPrestigeConfirm,
    showResetConfirm,
    showVictoryModal,
  ]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col md:flex-row">
        {/* Persistent Desktop Sidebar */}
        <DesktopSidebar
          activeTab={activeTab}
          onSelectTab={navigateTo}
          claimablePrestige={claimablePrestige}
          prestigeMultiplier={prestigeMult}
          syncStatus={fb.syncStatus}
          cloudRevision={fb.cloudRevision}
          onSaveNow={handleSaveNow}
        />

        {/* Main Workspace Shell */}
        <div className="flex-1 flex flex-col min-w-0">
          <TopHud
            activeTab={activeTab}
            cash={gameState.cash}
            incomePerSec={incomePerSec}
            claimablePrestige={claimablePrestige}
            onOpenPrestige={() => navigateTo('prestige')}
            onOpenSettings={() => navigateTo('settings')}
          />

          <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-8 max-w-7xl w-full mx-auto">
            {activeTab === 'empire' ? (
              <EmpireView
                state={gameState}
                onManualClick={handleManualClick}
                onBuyBusiness={handleBuyBusiness}
                onNavigate={navigateTo}
              />
            ) : (
              <Suspense fallback={<PageSkeleton />}>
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
                    onAcquireTarget={handleAcquireTarget}
                    onAcquireRival={handleAcquireRival}
                  />
                )}
                {activeTab === 'multiplayer' && (
                  <MultiplayerView
                    state={gameState}
                    token={mpToken}
                    workspace={mpWorkspace}
                    loading={mpLoading}
                    onAuthenticated={handleMpAuthenticated}
                    onWorkspaceUpdate={setMpWorkspace}
                    onApplyReceipt={handleMpApplyReceipt}
                    onLogout={handleMpLogout}
                    onRefreshWorkspace={() => refreshMpWorkspace(mpTokenRef.current)}
                    onNotify={showToast}
                  />
                )}
                {activeTab === 'stats' && <StatsView state={gameState} />}
                {activeTab === 'prestige' && (
                  <PrestigeView
                    state={gameState}
                    onRequestPrestige={() => setShowPrestigeConfirm(true)}
                    onClaimAchievement={handleClaimAchievement}
                    onClaimObjective={handleClaimObjective}
                    onClaimMasteryTier={handleClaimMasteryTier}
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
                    onNavigateMultiplayer={() => navigateTo('multiplayer')}
                  />
                )}
              </Suspense>
            )}
          </main>
        </div>

        {/* Mobile More Sheet & 5-Tab Bottom Navigation */}
        <MobileMoreDrawer
          open={mobileMenuOpen}
          activeTab={activeTab}
          claimablePrestige={claimablePrestige}
          prestigeMultiplier={prestigeMult}
          syncStatus={fb.syncStatus}
          cloudRevision={fb.cloudRevision}
          onClose={() => setMobileMenuOpen(false)}
          onSelectTab={navigateTo}
          onSaveNow={handleSaveNow}
        />

        <MobileBottomNavigation
          activeTab={activeTab}
          moreOpen={mobileMenuOpen}
          claimablePrestige={claimablePrestige}
          onSelectTab={navigateTo}
          onToggleMore={() => setMobileMenuOpen((prev) => !prev)}
        />

        <OfflineIndicator />

        {/* Toast Notification */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] md:bottom-6 right-4 z-40 max-w-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-2.5 text-xs font-medium text-[var(--text-primary)] shadow-xl"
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

        {showVictoryModal && victoryCompSummary && (
          <ConglomerateVictoryModal
            netWorth={victoryCompSummary.playerEntry.netWorth}
            marketSharePct={victoryCompSummary.playerEntry.marketSharePct}
            rivalBuyouts={victoryRivalBuyouts}
            legacyMultiplier={masterySummary.legacyMultiplier}
            onContinue={handleAcknowledgeVictory}
            onOpenMastery={() => {
              handleAcknowledgeVictory();
              navigateTo('prestige');
            }}
          />
        )}

        {fb.conflict && (
          <ConfirmDialog
            title="Resolve Cloud Save Difference"
            titleId="cloud-conflict-title"
            subtitle="Choose which empire progression to keep"
            testId="cloud-conflict-modal"
            maxWidthClass="max-w-lg"
            accentBorderClass="border-[#EAB45B]/45"
            closeOnBackdrop={false}
            icon={
              <div className="w-11 h-11 rounded-xl bg-[#EAB45B]/14 border border-[#EAB45B]/35 flex items-center justify-center text-[var(--accent-gold)]">
                <Crown className="w-5 h-5" aria-hidden="true" />
              </div>
            }
            footer={
              <>
                <button
                  type="button"
                  onClick={fb.resolveConflictWithCloud}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-[var(--accent-blue)] hover:bg-[#52B6F6] text-[#080F20] text-xs font-bold cursor-pointer transition-colors"
                >
                  Use Cloud Save
                </button>
                <button
                  type="button"
                  onClick={() => void fb.resolveConflictWithLocal(gameState)}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-[var(--accent-emerald)] hover:bg-[#2FD8A6] text-[#080F20] text-xs font-bold cursor-pointer transition-colors"
                >
                  Keep Local &amp; Upload
                </button>
              </>
            }
          >
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              Your Cloud Firestore save differs from this browser&apos;s local progress. Choose which empire progression to keep so neither save is lost unexpectedly.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3.5 space-y-1">
                <div className="font-semibold text-[var(--accent-blue)]">
                  Cloud Save (Rev #{fb.conflict.cloudSnapshot.revision})
                </div>
                <div className="font-mono-num text-[var(--text-primary)] font-semibold">
                  Net Worth: {formatCurrency(fb.conflict.cloudSnapshot.summary.netWorth)}
                </div>
                <div className="font-mono-num text-[var(--text-secondary)]">
                  Units: {fb.conflict.cloudSnapshot.summary.totalBusinessesOwned}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3.5 space-y-1">
                <div className="font-semibold text-[var(--accent-emerald)]">
                  This Device (Local)
                </div>
                <div className="font-mono-num text-[var(--text-primary)] font-semibold">
                  Net Worth: {formatCurrency(fb.conflict.localSummary.netWorth)}
                </div>
                <div className="font-mono-num text-[var(--text-secondary)]">
                  Units: {fb.conflict.localSummary.totalBusinessesOwned}
                </div>
              </div>
            </div>
          </ConfirmDialog>
        )}
      </div>
    </MotionConfig>
  );
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_BUSINESSES,
  INDUSTRIES,
  MAX_OFFLINE_SECONDS,
  ORIGINAL_BUSINESSES,
  ORIGINAL_MANAGERS,
  ORIGINAL_UPGRADES,
  PRESTIGE_THRESHOLD,
} from './catalog';
import {
  COUNTRY_MARKETS,
  GLOBAL_TICK_SECONDS,
  WORLD_REGIONS,
} from './globalCatalog';
import {
  DAILY_CYCLE_MS,
  PLAYER_RANKS,
  ACHIEVEMENTS,
  CAREER_MISSIONS,
  DAILY_OBJECTIVES,
  WEEKLY_OBJECTIVES,
  WEEKLY_CYCLE_MS,
} from './progressionCatalog';
import {
  COMPETITOR_DIFFICULTIES,
  COMPETITOR_PROFILES,
  STRATEGIC_MA_TARGETS,
} from './competitorCatalog';
import { MASTERY_TIERS } from './masteryCatalog';
import {
  RESEARCH_BRANCHES,
  RESEARCH_GRANTS,
  RESEARCH_NODES,
} from './researchCatalog';
import {
  acknowledgeConglomerateVictory,
  acquireRivalConglomerate,
  acquireStrategicTarget,
  applyMultiplayerWalletAdjustment,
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
  createInitialState,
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
} from './engine';
import {
  buildEmpireSyncSnapshot,
  calculateBorrowingLimit,
  calculateBranchFinancialReport,
  calculateBranchOpenCost,
  calculateBulkCost,
  calculateClaimablePrestigePoints,
  calculateClickValue,
  calculateEmployeeProductivity,
  calculateGlobalExpansionSummary,
  calculateHRModifiers,
  calculateLegacyMasteryMultiplier,
  calculateMarketCompetitionSummary,
  calculateMarketLicenseCost,
  calculateMasterySummary,
  calculateMaxAffordableQuantity,
  calculateNetWorth,
  calculateOfflineEarnings,
  calculateOfflineEfficiency,
  calculatePayrollPerSec,
  calculatePlayerMaBonus,
  calculateRankSummary,
  calculateResearchModifiers,
  calculateRivalBuyoutCost,
  calculateTaxPerSec,
  calculateTotalAssets,
  calculateTotalGrossRevenuePerSec,
  calculateTotalIncomePerSec,
  calculateTotalLiabilities,
  calculateTotalOperatingCostPerSec,
  calculateTotalTaxPerSec,
  evaluateAchievementProgress,
  evaluateObjectiveProgress,
  getBusinessFinancialReport,
  isBusinessUnlocked,
  isResearchPrerequisitesMet,
} from './formulas';
import {
  CORRUPT_BACKUP_KEY,
  LEGACY_BACKUP_KEY_V1,
  LEGACY_SAVE_KEY_V1,
  SAVE_KEY_V2,
  loadGameFromStorage,
  resetGameInStorage,
  saveGameToStorage,
  type StorageLike,
} from './storage';

function createMemoryStorage(
  initial: Record<string, string> = {}
): StorageLike & { data: Record<string, string> } {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = String(v);
    },
    removeItem: (k) => {
      delete data[k];
    },
  };
}

test('Milestone 2 catalog has 108 unique businesses matching exact 10 industry counts', () => {
  assert.equal(ALL_BUSINESSES.length, 108);
  assert.equal(INDUSTRIES.length, 10);

  const ids = new Set(ALL_BUSINESSES.map((b) => b.id));
  assert.equal(ids.size, 108);

  for (const ind of INDUSTRIES) {
    const count = ALL_BUSINESSES.filter((b) => b.industryId === ind.id).length;
    assert.equal(count, ind.targetCount);
  }
});

test('catalog integrity: 9 original businesses and 1-to-1 manager business mapping', () => {
  assert.equal(ORIGINAL_BUSINESSES.length, 9);
  assert.equal(ORIGINAL_MANAGERS.length, 9);
  const businessIds = new Set(ALL_BUSINESSES.map((b) => b.id));
  const upgradeIds = new Set(ORIGINAL_UPGRADES.map((u) => u.id));

  for (const mgr of ORIGINAL_MANAGERS) {
    assert.ok(businessIds.has(mgr.businessId));
    assert.equal(upgradeIds.has(mgr.businessId), false);
  }
});

test('clicking earns base cash and scales with click upgrades', () => {
  let state = createInitialState(1000);
  const first = performClick(state);
  assert.equal(first.earned, 1);
  assert.equal(first.state.cash, 1);
  assert.equal(first.state.totalClicks, 1);

  state = { ...first.state, cash: 5000 };
  const upgRes = buyUpgrade(state, 'click_ergonomic');
  assert.equal(upgRes.ok, true);
  assert.equal(calculateClickValue(upgRes.state), 5);
});

test('Buy 1, 10, 25, 100, MAX, and custom quantities validate costs and unlock rules', () => {
  const lemonade = ALL_BUSINESSES.find((b) => b.id === 'lemonade')!;
  const cost1 = calculateBulkCost(lemonade.baseCost, lemonade.costGrowthRate, 0, 1);
  const cost10 = calculateBulkCost(lemonade.baseCost, lemonade.costGrowthRate, 0, 10);
  assert.equal(cost1, 15);
  assert.ok(cost10 > cost1 * 10);

  let state = { ...createInitialState(1000), cash: 50 };
  assert.equal(buyBusiness(state, 'lemonade', 10).ok, false);

  const maxQty = calculateMaxAffordableQuantity(
    lemonade.baseCost,
    lemonade.costGrowthRate,
    0,
    50
  );
  assert.equal(maxQty, 2);
  const maxBuy = buyBusiness(state, 'lemonade', maxQty);
  assert.equal(maxBuy.ok, true);
  assert.equal(maxBuy.state.businesses.lemonade.owned, 2);

  const bakery = ALL_BUSINESSES.find((b) => b.id === 'artisan_bakery')!;
  assert.equal(isBusinessUnlocked(bakery, state), false);
  assert.equal(buyBusiness({ ...state, cash: 1000 }, 'artisan_bakery', 1).ok, false);
});

test('business level up, expansion, staff assignment, upgrade path, shutdown, and sale work accurately', () => {
  const lemonade = ALL_BUSINESSES.find((b) => b.id === 'lemonade')!;
  let state = { ...createInitialState(1000), cash: 1_000_000, lifetimeEarnings: 1_000_000 };
  state = buyBusiness(state, 'lemonade', 5).state;

  const baseReport = getBusinessFinancialReport(lemonade, state);
  assert.equal(baseReport.owned, 5);
  assert.ok(baseReport.netProfitPerSec > 0);

  state = upgradeBusinessLevel(state, 'lemonade').state;
  state = expandBusiness(state, 'lemonade').state;
  state = assignBusinessStaff(state, 'lemonade', 1).state;
  state = buyBusinessPathUpgrade(state, 'lemonade', lemonade.upgradePath[0].id).state;

  const boostedReport = getBusinessFinancialReport(lemonade, state);
  assert.ok(boostedReport.netProfitPerSec > baseReport.netProfitPerSec);

  const offState = toggleBusinessShutdown(state, 'lemonade').state;
  assert.equal(getBusinessFinancialReport(lemonade, offState).netProfitPerSec, 0);

  const onState = toggleBusinessShutdown(offState, 'lemonade').state;
  assert.ok(getBusinessFinancialReport(lemonade, onState).netProfitPerSec > 0);

  const sellRes = sellBusinessUnits(onState, 'lemonade', 2);
  assert.equal(sellRes.ok, true);
  assert.equal(sellRes.state.businesses.lemonade.owned, 3);
});

test('Milestone 3 banking, loans, investments, taxes, macro cycle, and net worth math work safely', () => {
  let state = { ...createInitialState(1000), cash: 10_000, lifetimeEarnings: 10_000 };

  // Bank deposit & withdrawal validation
  assert.equal(depositToBank(state, -50).ok, false);
  assert.equal(depositToBank(state, 50_000).ok, false);
  const dep = depositToBank(state, 4_000);
  assert.equal(dep.ok, true);
  state = dep.state;
  assert.equal(state.cash, 6_000);
  assert.equal(state.finance.bankBalance, 4_000);

  const wdr = withdrawFromBank(state, 1_000);
  assert.equal(wdr.ok, true);
  state = wdr.state;
  assert.equal(state.cash, 7_000);
  assert.equal(state.finance.bankBalance, 3_000);

  // Loan origination & borrowing limit enforcement
  assert.equal(takeLoan(state, 'loan_working_capital', 500_000).ok, false);
  const loanRes = takeLoan(state, 'loan_working_capital', 2_000);
  assert.equal(loanRes.ok, true);
  state = loanRes.state;
  assert.equal(state.cash, 9_000);
  assert.equal(calculateTotalLiabilities(state), 2_120); // 2000 * 1.06

  // Net worth = total assets - liabilities
  assert.equal(calculateTotalAssets(state), 12_000);
  assert.equal(calculateNetWorth(state), 9_880);

  // Early loan payoff
  const loanId = state.finance.loans[0].id;
  const payoff = repayLoan(state, loanId, true);
  assert.equal(payoff.ok, true);
  state = payoff.state;
  assert.equal(state.finance.loans.length, 0);
  assert.equal(calculateTotalLiabilities(state), 0);

  // Investments buy & sell validation
  assert.equal(buyInvestment(state, 'treasury_notes', 0).ok, false);
  assert.equal(buyInvestment(state, 'treasury_notes', 1000).ok, false);
  const invBuy = buyInvestment(state, 'treasury_notes', 10); // 10 * $100 = $1000
  assert.equal(invBuy.ok, true);
  state = invBuy.state;
  assert.equal(state.finance.investments.treasury_notes.units, 10);

  assert.equal(sellInvestment(state, 'treasury_notes', 11).ok, false);
  const invSell = sellInvestment(state, 'treasury_notes', 4);
  assert.equal(invSell.ok, true);
  state = invSell.state;
  assert.equal(state.finance.investments.treasury_notes.units, 6);

  // Advance economy 60 seconds -> macro phase transitions to Expansion (1.1x demand) and earns bank interest + dividends
  for (let i = 0; i < 65; i++) {
    state = tickSimulation(state, 1, 2000 + i * 1000);
  }
  assert.equal(state.finance.macro.phase, 'Expansion');
  assert.ok(state.finance.totalInterestEarned > 0);
  assert.ok(state.finance.totalDividendsReceived > 0);
  assert.ok(state.finance.history.length > 1);
  assert.ok(state.finance.transactions.length >= 5);

  // Corporate tax applies above $50/s exemption
  assert.equal(calculateTaxPerSec(40), 0);
  assert.equal(calculateTaxPerSec(150), 10); // 10% of (150 - 50)
});

test('automatic passive income ticks accurately', () => {
  let state = { ...createInitialState(1000), cash: 100 };
  state = buyBusiness(state, 'lemonade', 1).state;
  const beforeCash = state.cash;
  let afterTick = tickSimulation(state, 1);
  afterTick = tickSimulation(afterTick, 1);
  assert.equal(afterTick.cash, beforeCash + 3);
});

test('managers require owning target business and measurably boost income', () => {
  let state = { ...createInitialState(1000), cash: 10_000 };
  assert.equal(hireManager(state, 'mgr_lemonade').ok, false);

  state = buyBusiness(state, 'lemonade', 2).state;
  assert.equal(calculateTotalIncomePerSec(state), 3);

  const hireOk = hireManager(state, 'mgr_lemonade');
  assert.equal(hireOk.ok, true);
  assert.equal(calculateTotalIncomePerSec(hireOk.state), 4.5);
});

test('prestige is gated below threshold and works cleanly at/above threshold', () => {
  const below = {
    ...createInitialState(1000),
    runEarnings: PRESTIGE_THRESHOLD - 1,
    lifetimeEarnings: PRESTIGE_THRESHOLD - 1,
  };
  assert.equal(calculateClaimablePrestigePoints(below.runEarnings), 0);
  assert.equal(performPrestige(below, 2000).ok, false);

  let ready = {
    ...createInitialState(1000),
    cash: 500_000,
    runEarnings: PRESTIGE_THRESHOLD * 4,
    lifetimeEarnings: PRESTIGE_THRESHOLD * 4,
    totalClicks: 42,
  };
  ready = buyBusiness(ready, 'lemonade', 1).state;
  const okPrestige = performPrestige(ready, 5000);
  assert.equal(okPrestige.ok, true);
  assert.equal(okPrestige.state.prestigePoints, 2);
  assert.equal(okPrestige.state.businesses.lemonade.owned, 0);
  assert.equal(calculateClickValue(okPrestige.state), 1.5);
});

test('offline earnings reject negative elapsed time, enforce cap, and grant once', () => {
  let state = {
    ...createInitialState(10_000),
    cash: 100,
    lastSavedAt: 10_000,
    lastOfflineClaimAt: 10_000,
  };
  state = buyBusiness(state, 'lemonade', 2).state;

  assert.equal(calculateOfflineEarnings(state, 5_000).valid, false);
  const tenHoursLater = 10_000 + 10 * 3600 * 1000;
  const summary = calculateOfflineEarnings(state, tenHoursLater);
  assert.equal(summary.valid, true);
  assert.equal(summary.cappedSeconds, MAX_OFFLINE_SECONDS);
  assert.equal(summary.amount, 43_200);

  const claimed = claimOfflineEarnings(state, summary.amount, tenHoursLater);
  assert.equal(claimed.cash, state.cash + 43_200);
  assert.equal(calculateOfflineEarnings(claimed, tenHoursLater).valid, false);
});

test('save/load preserves Milestone 3 finance fields and migrates legacy bizempire_v1 safely', () => {
  const legacyPayload = {
    cash: 2500,
    totalEarned: 15000,
    clicks: 88,
    prestige: 1,
    businesses: [
      { id: 'lemonade', owned: 5 },
      { id: 'newspaper', owned: 2 },
    ],
    upgrades: { click_ergonomic: true },
    managers: { lemonade: true },
    lastSavedAt: 1000,
  };

  const storage = createMemoryStorage({
    [LEGACY_SAVE_KEY_V1]: JSON.stringify(legacyPayload),
  });

  const loaded = loadGameFromStorage(storage, 1000);
  assert.equal(loaded.source, 'migrated_v1');
  assert.equal(loaded.state.finance.macro.phase, 'Recovery');

  let updated = depositToBank(loaded.state, 1000, 2000).state;
  updated = takeLoan(updated, 'loan_working_capital', 1000, 2000).state;
  saveGameToStorage(storage, updated, 3000);

  const reloaded = loadGameFromStorage(storage, 3000);
  assert.equal(reloaded.source, 'v2');
  assert.equal(reloaded.state.finance.bankBalance, 1000);
  assert.equal(reloaded.state.finance.loans.length, 1);

  storage.setItem(SAVE_KEY_V2, '{corrupt json');
  const recovered = loadGameFromStorage(storage, 4000);
  assert.equal(recovered.source, 'migrated_v1');
  assert.equal(storage.getItem(CORRUPT_BACKUP_KEY), '{corrupt json');
  assert.ok(storage.getItem(LEGACY_BACKUP_KEY_V1));

  const resetState = resetGameInStorage(storage, 5000);
  assert.equal(resetState.cash, 0);
  assert.equal(resetState.finance.bankBalance, 0);
  assert.equal(resetState.finance.loans.length, 0);
  assert.equal(resetState.hr.employees.length, 0);
});

test('Milestone 4 hiring, executives, promotion, training, assignment, transfer, review, payroll and morale work measurably', () => {
  const lemonade = ALL_BUSINESSES.find((b) => b.id === 'lemonade')!;
  let state = {
    ...createInitialState(1000),
    cash: 100_000,
    lifetimeEarnings: 100_000,
  };
  state = buyBusiness(state, 'lemonade', 10).state;
  const baselineRev = getBusinessFinancialReport(lemonade, state).grossRevenuePerSec;

  // Hire CEO executive
  const ceoHire = hireEmployee(state, 'exec_ceo', 2000);
  assert.equal(ceoHire.ok, true);
  state = ceoHire.state;
  assert.equal(state.hr.employees.length, 1);
  // Duplicate CEO seat prevented
  assert.equal(hireEmployee(state, 'exec_ceo', 2100).ok, false);

  // Global revenue increases with CEO
  const ceoRev = getBusinessFinancialReport(lemonade, state).grossRevenuePerSec;
  assert.ok(ceoRev > baselineRev);

  // Hire a specialist and assign to Lemonade Stand
  const specCand = state.hr.candidates.find((c) => !c.isExecutive)!;
  const specHire = hireEmployee(state, specCand.id, 3000);
  assert.equal(specHire.ok, true);
  state = specHire.state;
  assert.equal(
    new Set(state.hr.candidates.map((c) => c.id)).size,
    state.hr.candidates.length,
    'candidate IDs remain unique after hiring specialist'
  );
  const specId = state.hr.employees[0].id; // newest at index 0

  const preAssignRev = getBusinessFinancialReport(lemonade, state).grossRevenuePerSec;
  const assignRes = assignEmployeeToBusiness(state, specId, 'lemonade');
  assert.equal(assignRes.ok, true);
  state = assignRes.state;
  assert.ok(getBusinessFinancialReport(lemonade, state).grossRevenuePerSec > preAssignRev);

  // Train, promote, and transfer department
  const preProd = calculateEmployeeProductivity(state.hr.employees[0]);
  state = trainEmployee(state, specId, 4000).state;
  state = promoteEmployee(state, specId, 5000).state;
  const postProd = calculateEmployeeProductivity(state.hr.employees[0]);
  assert.ok(postProd > preProd);

  const transferTarget = state.hr.employees[0].department === 'sales' ? 'marketing' : 'sales';
  const transferRes = transferEmployeeDepartment(state, specId, transferTarget);
  assert.equal(transferRes.ok, true);
  state = transferRes.state;
  assert.equal(state.hr.employees[0].department, transferTarget);

  // Executives cannot transfer departments
  const ceoId = state.hr.employees.find((e) => e.executiveCode === 'CEO')!.id;
  assert.equal(transferEmployeeDepartment(state, ceoId, 'finance').ok, false);

  // Performance review cooldown and raise effect
  assert.equal(conductPerformanceReview(state, specId, false, 6000).ok, false); // cooldown active from hire at 3000
  const reviewOk = conductPerformanceReview(state, specId, true, 30_000);
  assert.equal(reviewOk.ok, true);
  state = reviewOk.state;
  assert.ok(state.hr.employees[0].experience > specCand.experience);

  // Compensation policy affects payroll & morale
  const stdPayroll = calculatePayrollPerSec(state);
  state = setCompensationPolicy(state, 'generous').state;
  const genPayroll = calculatePayrollPerSec(state);
  assert.ok(genPayroll > stdPayroll);

  // Refresh candidates
  const prevPoolIds = state.hr.candidates.map((c) => c.id).join(',');
  state = refreshHrCandidates(state).state;
  assert.notEqual(state.hr.candidates.map((c) => c.id).join(','), prevPoolIds);
  assert.equal(
    new Set(state.hr.candidates.map((c) => c.id)).size,
    state.hr.candidates.length,
    'candidate IDs remain unique after pool refresh'
  );

  // Firing CEO restores CEO candidate seat and reduces headcount
  state = fireEmployee(state, ceoId, 35_000).state;
  assert.equal(state.hr.employees.length, 1);
  assert.ok(state.hr.candidates.some((c) => c.executiveCode === 'CEO'));
  assert.equal(
    new Set(state.hr.candidates.map((c) => c.id)).size,
    state.hr.candidates.length,
    'candidate IDs remain unique after restoring dismissed executive'
  );

  // Payroll shortfall lowers morale when cash is 0 and payroll exceeds income
  let brokeState = {
    ...createInitialState(1000),
    cash: 0,
  };
  brokeState = {
    ...brokeState,
    hr: {
      ...brokeState.hr,
      employees: [
        {
          ...state.hr.employees[0],
          morale: 70,
          baseSalaryPerSec: 100,
        },
      ],
    },
  };
  brokeState = tickSimulation(brokeState, 1, 2000);
  assert.ok(brokeState.hr.employees[0].morale < 70);

  // Save/load preserves HR state
  const storage = createMemoryStorage();
  saveGameToStorage(storage, state, 40_000);
  const loaded = loadGameFromStorage(storage, 40_000);
  assert.equal(loaded.state.hr.employees.length, 1);
  assert.equal(loaded.state.hr.policy, 'generous');
  assert.ok(calculateHRModifiers(loaded.state).headcount === 1);
});

test('Milestone 5 global expansion has 20 markets, unlock gates, branch economics, conditions, and save persistence', () => {
  assert.equal(COUNTRY_MARKETS.length, 20);
  assert.equal(new Set(COUNTRY_MARKETS.map((m) => m.id)).size, 20);
  assert.equal(new Set(COUNTRY_MARKETS.map((m) => m.code)).size, 20);
  for (const region of WORLD_REGIONS) {
    assert.ok(COUNTRY_MARKETS.some((m) => m.region === region));
  }

  let state = createInitialState(1000);
  assert.equal(state.global.markets.market_usa.unlocked, true);
  assert.equal(state.global.markets.market_canada.unlocked, false);

  // Blocked without lifetime earnings / prerequisites
  assert.equal(unlockCountryMarket(state, 'market_canada', 2000).ok, false);
  // Blocked opening branch in locked market or unowned business
  assert.equal(openMarketBranch(state, 'market_canada', 'lemonade', 2000).ok, false);
  assert.equal(openMarketBranch(state, 'market_usa', 'lemonade', 2000).ok, false);

  // Fund player and buy domestic lemonade stand
  state = {
    ...state,
    cash: 250_000,
    runEarnings: 250_000,
    lifetimeEarnings: 250_000,
  };
  state = buyBusiness(state, 'lemonade', 25, 3000).state;
  const baselineRev = calculateTotalGrossRevenuePerSec(state);
  const baselineIncome = calculateTotalIncomePerSec(state);

  // Open branch in starter US market -> boosts revenue, income, net worth, and logs global_expansion tx
  const usBranchRes = openMarketBranch(state, 'market_usa', 'lemonade', 4000);
  assert.equal(usBranchRes.ok, true);
  state = usBranchRes.state;
  assert.equal(state.global.branches.length, 1);
  assert.ok(calculateTotalGrossRevenuePerSec(state) > baselineRev);
  assert.ok(calculateTotalIncomePerSec(state) > baselineIncome);
  assert.equal(state.finance.transactions[0].category, 'global_expansion');

  // Cannot open duplicate branch of same business in same market
  assert.equal(openMarketBranch(state, 'market_usa', 'lemonade', 4100).ok, false);

  // Germany requires 1 active branch -> now unlocked! Netherlands requires UK first!
  assert.equal(unlockCountryMarket(state, 'market_netherlands', 4200).ok, false);
  const ukRes = unlockCountryMarket(state, 'market_uk', 4300);
  assert.equal(ukRes.ok, true);
  state = ukRes.state;
  const nlRes = unlockCountryMarket(state, 'market_netherlands', 4400);
  assert.equal(nlRes.ok, true);
  state = nlRes.state;
  const deRes = unlockCountryMarket(state, 'market_germany', 4500);
  assert.equal(deRes.ok, true);
  state = deRes.state;

  // Upgrade US branch tier and verify output rises
  const preUpgradeIncome = calculateTotalIncomePerSec(state);
  const upgRes = upgradeMarketBranch(state, 'market_usa__lemonade', 5000);
  assert.equal(upgRes.ok, true);
  state = upgRes.state;
  assert.equal(state.global.branches[0].tier, 2);
  assert.ok(calculateTotalIncomePerSec(state) > preUpgradeIncome);

  // Market conditions tick deterministically every 15s
  const prevCycle = state.global.cycleCount;
  for (let i = 0; i < GLOBAL_TICK_SECONDS + 1; i++) {
    state = tickSimulation(state, 1, 6000 + i * 1000);
  }
  assert.equal(state.global.cycleCount, prevCycle + 1);

  // Close branch refunds cash and lowers branch count
  const cashBeforeClose = state.cash;
  const closeRes = closeMarketBranch(state, 'market_usa__lemonade', 25_000);
  assert.equal(closeRes.ok, true);
  state = closeRes.state;
  assert.equal(state.global.branches.length, 0);
  assert.ok(state.cash > cashBeforeClose);

  // Re-open UK branch and verify save/load persistence
  state = openMarketBranch(state, 'market_uk', 'lemonade', 26_000).state;
  const storage = createMemoryStorage();
  saveGameToStorage(storage, state, 30_000);
  const reloaded = loadGameFromStorage(storage, 30_000);
  assert.equal(reloaded.state.global.markets.market_uk.unlocked, true);
  assert.equal(reloaded.state.global.branches.length, 1);
  assert.equal(calculateGlobalExpansionSummary(reloaded.state).totalBranchesCount, 1);
});

test('Milestone 6 Research catalog, grants, prerequisite gating, and simulation multipliers work end-to-end', () => {
  assert.equal(RESEARCH_BRANCHES.length, 6);
  assert.equal(RESEARCH_NODES.length, 18);
  assert.equal(new Set(RESEARCH_NODES.map((n) => n.id)).size, 18);
  for (const branch of RESEARCH_BRANCHES) {
    assert.equal(RESEARCH_NODES.filter((n) => n.branchId === branch.id).length, 3);
  }
  assert.ok(RESEARCH_GRANTS.length >= 3);

  let state = {
    ...createInitialState(1000),
    cash: 2_000_000,
    runEarnings: 2_000_000,
    lifetimeEarnings: 2_000_000,
  };
  state = buyBusiness(state, 'lemonade', 25, 1100).state;
  state = depositToBank(state, 100_000, 1200).state;
  state = openMarketBranch(state, 'market_usa', 'lemonade', 1300).state;

  // Cannot research tier 2 before tier 1 prerequisite
  const auto2Node = RESEARCH_NODES.find((n) => n.id === 'auto_2')!;
  assert.equal(isResearchPrerequisitesMet(auto2Node, state), false);
  assert.equal(researchTechnology(state, 'auto_2', 1400).ok, false);

  // Passive RP generation ticks smoothly
  const rpStart = state.research.researchPoints;
  for (let i = 0; i < 10; i++) {
    state = tickSimulation(state, 1, 2000 + i * 1000);
  }
  assert.ok(state.research.researchPoints > rpStart + 3.5);

  // Fund research grants to acquire RP cleanly and log 'research' ledger transaction
  const grantRes = fundResearchGrant(state, 'grant_endowment', 15_000);
  assert.equal(grantRes.ok, true);
  state = grantRes.state;
  assert.ok(state.research.researchPoints >= 750);
  assert.equal(state.finance.transactions[0].category, 'research');

  const baseRev = calculateTotalGrossRevenuePerSec(state);
  const baseOpCost = calculateTotalOperatingCostPerSec(state);
  const baseClick = calculateClickValue(state);
  const baseBorrow = calculateBorrowingLimit(state);
  const baseOffline = calculateOfflineEfficiency(state);
  const baseTax = calculateTotalTaxPerSec(state);
  const baseLicense = calculateMarketLicenseCost(
    {
      id: 'market_canada',
      code: 'CA',
      name: 'Canada',
      region: 'North America',
      summary: '',
      mapX: 0,
      mapY: 0,
      baseDemandMultiplier: 1.05,
      operatingCostMultiplier: 0.98,
      taxMultiplier: 0.95,
      growthPotential: 0.04,
      licenseCost: 10_000,
      branchBaseCost: 2_500,
      unlockRequirement: { minLifetimeEarnings: 0 },
    },
    state
  );

  // Unlock Automation 1 -> 2 -> 3, Finance 1 -> 2, AI 1, Marketing 1, Global Ops 1 -> 2
  for (const id of ['auto_1', 'auto_2', 'auto_3', 'fin_1', 'fin_2', 'ai_1', 'mkt_1', 'glob_1', 'glob_2']) {
    const res = researchTechnology(state, id, 16_000);
    assert.equal(res.ok, true, `Expected ${id} to research cleanly: ${res.error}`);
    state = res.state;
  }

  const noResearchState = { ...state, research: { ...state.research, unlockedNodes: {} } };
  assert.equal(calculateResearchModifiers(state).unlockedCount, 9);
  assert.ok(calculateTotalGrossRevenuePerSec(state) > baseRev * 1.8);
  assert.ok(calculateClickValue(state) > baseClick * 1.5);
  assert.ok(calculateBorrowingLimit(state) > calculateBorrowingLimit(noResearchState) * 1.14);
  assert.ok(baseBorrow > 0);
  assert.ok(calculateOfflineEfficiency(state) > baseOffline);
  assert.ok(calculateResearchModifiers(state).rpPerSec > 0.4 + 0.5);
  assert.ok(calculateBranchFinancialReport(state.global.branches[0], state).grossRevenuePerSec > 0);
  // Global compliance lowers license and branch launch costs
  const ukMarket = {
    id: 'market_canada',
    code: 'CA',
    name: 'Canada',
    region: 'North America' as const,
    summary: '',
    mapX: 0,
    mapY: 0,
    baseDemandMultiplier: 1.05,
    operatingCostMultiplier: 0.98,
    taxMultiplier: 0.95,
    growthPotential: 0.04,
    licenseCost: 10_000,
    branchBaseCost: 2_500,
    unlockRequirement: { minLifetimeEarnings: 0 },
  };
  assert.ok(calculateMarketLicenseCost(ukMarket, state) < baseLicense);
  assert.ok(
    calculateBranchOpenCost(ukMarket, ALL_BUSINESSES[0], 0, calculateResearchModifiers(state).expansionCostDiscount) <
      calculateBranchOpenCost(ukMarket, ALL_BUSINESSES[0], 0, 0)
  );
  // Tax and operating cost reductions apply even when revenue scales
  assert.ok(calculateResearchModifiers(state).operatingCostReduction > 0.1);
  assert.ok(calculateResearchModifiers(state).taxRateReduction >= 0.15);
  assert.ok(baseOpCost > 0 && baseTax >= 0);
});

test('Milestone 6 Progression ranks, achievements, missions, daily/weekly cycles, prestige retention, and storage round-trip', () => {
  assert.ok(PLAYER_RANKS.length >= 12);
  assert.ok(ACHIEVEMENTS.length >= 15);
  assert.ok(CAREER_MISSIONS.length >= 6);
  assert.ok(DAILY_OBJECTIVES.length >= 3);
  assert.ok(WEEKLY_OBJECTIVES.length >= 3);

  let state = createInitialState(1_000);
  // Click 50 times to complete 'Hands-On Operator' achievement and 'Daily Deal Sprint'
  for (let i = 0; i < 50; i++) {
    state = performClick(state).state;
  }

  const achClicks = ACHIEVEMENTS.find((a) => a.id === 'ach_clicks_50')!;
  const evalAch = evaluateAchievementProgress(achClicks, state);
  assert.equal(evalAch.completed, true);
  assert.equal(evalAch.claimed, false);

  const cashBeforeClaim = state.cash;
  const xpBeforeClaim = state.progression.xp;
  const rpBeforeClaim = state.research.researchPoints;
  const claimAchRes = claimAchievement(state, 'ach_clicks_50', 2_000);
  assert.equal(claimAchRes.ok, true);
  state = claimAchRes.state;
  assert.equal(state.cash, cashBeforeClaim + achClicks.rewardCash);
  assert.equal(state.progression.xp, xpBeforeClaim + achClicks.rewardXp);
  assert.equal(state.research.researchPoints, rpBeforeClaim + achClicks.rewardRp);
  assert.equal(state.finance.transactions[0].category, 'progression_reward');
  // Prevent duplicate claim
  assert.equal(claimAchievement(state, 'ach_clicks_50', 2_100).ok, false);

  // Rank rises with XP and increases income multiplier + RP/sec
  assert.ok(calculateRankSummary(state).currentRank.rank >= 2);
  assert.ok(calculateRankSummary(state).incomeBonusMultiplier > 1);

  // Claim Daily Objective and verify 24h rollover resets baseline cleanly
  const dailyClicks = DAILY_OBJECTIVES.find((o) => o.id === 'daily_clicks_25')!;
  assert.equal(evaluateObjectiveProgress(dailyClicks, state).completed, true);
  const claimDaily = claimObjective(state, 'daily_clicks_25', 2_200);
  assert.equal(claimDaily.ok, true);
  state = claimDaily.state;
  assert.equal(claimObjective(state, 'daily_clicks_25', 2_300).ok, false);

  // Simulate passing 24h + 1s -> daily baseline and claims reset
  state = tickSimulation(state, 1, state.progression.dailyCycleStartAt + DAILY_CYCLE_MS + 1000);
  assert.equal(evaluateObjectiveProgress(dailyClicks, state).claimed, false);
  assert.equal(evaluateObjectiveProgress(dailyClicks, state).current, 0);

  // Simulate passing 7d -> weekly cycle resets
  const weeklyStart = state.progression.weeklyCycleStartAt;
  state = tickSimulation(state, 1, weeklyStart + WEEKLY_CYCLE_MS + 1000);
  assert.ok(state.progression.weeklyCycleStartAt > weeklyStart);

  // Fund run above Prestige threshold, research a node, prestige -> retains XP/Rank/Achievements & grants head-start RP
  state = {
    ...state,
    cash: 2_000_000,
    runEarnings: 2_000_000,
    lifetimeEarnings: 2_000_000,
  };
  state = fundResearchGrant(state, 'grant_seed', 5_000).state;
  state = researchTechnology(state, 'auto_1', 6_000).state;
  const rankBeforePrestige = calculateRankSummary(state).currentRank.rank;
  const prestigeRes = performPrestige(state, 10_000);
  assert.equal(prestigeRes.ok, true);
  const prestiged = prestigeRes.state;
  assert.equal(prestiged.prestigePoints, 1);
  assert.equal(prestiged.prestigeCount, 1);
  assert.equal(prestiged.research.unlockedNodes.auto_1 ?? false, false);
  assert.ok(prestiged.research.researchPoints > 0, 'Prestige grants head-start Research Points');
  assert.equal(prestiged.progression.achievementsClaimed.ach_clicks_50, true);
  assert.equal(calculateRankSummary(prestiged).currentRank.rank, rankBeforePrestige);

  // Save/load preserves Research & Progression state accurately
  const storage = createMemoryStorage();
  saveGameToStorage(storage, prestiged, 12_000);
  const reloaded = loadGameFromStorage(storage, 12_000);
  assert.equal(reloaded.state.progression.achievementsClaimed.ach_clicks_50, true);
  assert.equal(reloaded.state.research.researchPoints, prestiged.research.researchPoints);
  assert.equal(reloaded.state.progression.xp, prestiged.progression.xp);
});

test('Milestone 7 AI Competitors have 5 difficulty levels, simulate expansions/hiring/R&D/pricing/M&A, and rank market share', () => {
  assert.equal(COMPETITOR_DIFFICULTIES.length, 5);
  assert.ok(COMPETITOR_PROFILES.length >= 6);

  // Explainable monotonic scaling across 5 difficulty levels
  for (let i = 1; i < COMPETITOR_DIFFICULTIES.length; i++) {
    assert.ok(
      COMPETITOR_DIFFICULTIES[i].growthMultiplier >
        COMPETITOR_DIFFICULTIES[i - 1].growthMultiplier
    );
    assert.ok(
      COMPETITOR_DIFFICULTIES[i].decisionIntervalSeconds <=
        COMPETITOR_DIFFICULTIES[i - 1].decisionIntervalSeconds
    );
  }

  let state = createInitialState(1_000);
  assert.equal(state.competitors.difficulty, 'standard');
  assert.equal(state.competitors.rivals.length, COMPETITOR_PROFILES.length);

  // Player starts owning a business on balanced pricing
  state = { ...state, cash: 50_000, lifetimeEarnings: 50_000, runEarnings: 50_000 };
  state = buyBusiness(state, 'lemonade', 15, 1_100).state;

  const balancedGross = calculateTotalGrossRevenuePerSec(state);
  const balancedShare = calculateMarketCompetitionSummary(state).playerEntry.marketSharePct;

  // Player pricing stance shifts margin vs market share capture predictably
  state = setPlayerPricingStance(state, 'discount', 1_200).state;
  const discountGross = calculateTotalGrossRevenuePerSec(state);
  const discountShare = calculateMarketCompetitionSummary(state).playerEntry.marketSharePct;
  assert.ok(discountGross < balancedGross);
  assert.ok(discountShare > balancedShare);

  state = setPlayerPricingStance(state, 'premium', 1_300).state;
  const premiumGross = calculateTotalGrossRevenuePerSec(state);
  assert.ok(premiumGross > balancedGross);
  state = setPlayerPricingStance(state, 'balanced', 1_400).state;

  // Switch difficulty cleanly to Ruthless with rival restart
  const diffRes = setCompetitorDifficulty(state, 'hard', true, 2_000);
  assert.equal(diffRes.ok, true);
  state = diffRes.state;
  assert.equal(state.competitors.difficulty, 'hard');
  const initialRivalUnits = state.competitors.rivals.reduce((s, r) => s + r.unitsOwned, 0);

  // Advance simulation 240s -> rivals expand, hire, research, adjust prices, enter markets, and acquire businesses
  for (let s = 1; s <= 240; s++) {
    state = tickSimulation(state, 1, 2_000 + s * 1_000);
  }

  const finalRivalUnits = state.competitors.rivals.reduce((s, r) => s + r.unitsOwned, 0);
  const finalRivalStaff = state.competitors.rivals.reduce((s, r) => s + r.employees, 0);
  const finalRivalResearch = state.competitors.rivals.reduce((s, r) => s + r.researchLevel, 0);
  const finalAcquisitions = state.competitors.rivals.reduce((s, r) => s + r.acquisitions, 0);

  assert.ok(finalRivalUnits > initialRivalUnits, 'AI rivals should expand business units');
  assert.ok(finalRivalStaff > initialRivalUnits, 'AI rivals should hire employees');
  assert.ok(finalRivalResearch >= 6, 'AI rivals should fund R&D levels');
  assert.ok(finalAcquisitions >= 1, 'AI rivals should occasionally acquire companies');
  assert.ok(state.competitors.activityLog.length > 0, 'Activity feed should record rival actions');

  // Market share rankings sum cleanly (~100%) and include Player + all rivals
  const summary = calculateMarketCompetitionSummary(state);
  assert.equal(summary.rankings.length, COMPETITOR_PROFILES.length + 1);
  const shareSum = summary.rankings.reduce((sum, entry) => sum + entry.marketSharePct, 0);
  assert.ok(shareSum > 98 && shareSum <= 102, `Expected market share sum ~100%, got ${shareSum}`);

  // Save/load preserves competitor difficulty, pricing stance, rivals, and activity log
  const storage = createMemoryStorage();
  saveGameToStorage(storage, state, 250_000);
  const loaded = loadGameFromStorage(storage, 250_000);
  assert.equal(loaded.state.competitors.difficulty, 'hard');
  assert.equal(loaded.state.competitors.rivals.length, COMPETITOR_PROFILES.length);
  assert.equal(loaded.state.competitors.rivals[0].unitsOwned, state.competitors.rivals[0].unitsOwned);
});

test('17. Multiplayer sync snapshot builder and wallet adjustment settlements work cleanly', () => {
  let state = createInitialState(1_000);
  state = {
    ...state,
    cash: 250_000,
    lifetimeEarnings: 350_000,
    runEarnings: 350_000,
    research: {
      ...state.research,
      researchPoints: 400,
    },
  };
  state = buyBusiness(state, 'lemonade', 10, 1_100).state;

  const snapshot = buildEmpireSyncSnapshot(state);
  assert.ok(snapshot.netWorth > 200_000, 'Expected netWorth in snapshot to exceed 200k');
  assert.ok(snapshot.cash > 0, 'Expected cash in snapshot to be positive');
  assert.equal(snapshot.businessesOwnedCount, 10);
  assert.ok(snapshot.incomePerSec > 0, 'Expected positive incomePerSec in snapshot');

  // Positive settlement increases cash and researchPoints and logs a multiplayer_syndicate transaction
  const positiveRes = applyMultiplayerWalletAdjustment(
    state,
    50_000,
    120,
    'Alliance syndicate settlement',
    2_000
  );
  assert.equal(positiveRes.ok, true);
  assert.equal(positiveRes.state.cash, state.cash + 50_000);
  assert.equal(
    positiveRes.state.research.researchPoints,
    state.research.researchPoints + 120
  );
  assert.equal(
    positiveRes.state.finance.transactions[0]?.category,
    'multiplayer_syndicate'
  );
  assert.equal(positiveRes.state.finance.transactions[0]?.amount, 50_000);

  // Negative settlement clamps safely at 0 without going negative
  const negativeRes = applyMultiplayerWalletAdjustment(
    positiveRes.state,
    -999_999_999,
    0,
    'Capital transfer outgoing',
    3_000
  );
  assert.equal(negativeRes.ok, true);
  assert.equal(negativeRes.state.cash, 0);
  assert.equal(
    negativeRes.state.finance.transactions[0]?.category,
    'multiplayer_syndicate'
  );
  assert.ok((negativeRes.state.finance.transactions[0]?.amount ?? 0) < 0);
});

test('18. Milestone 10 player strategic M&A targets and AI rival buyouts boost synergy and consolidate rivals', () => {
  assert.equal(STRATEGIC_MA_TARGETS.length, 8);

  let state = createInitialState(1_000);
  state = {
    ...state,
    cash: 25_000_000,
    lifetimeEarnings: 25_000_000,
    runEarnings: 25_000_000,
  };
  state = buyBusiness(state, 'lemonade', 25, 1_100).state;

  const revBefore = calculateTotalGrossRevenuePerSec(state);
  const firstTarget = STRATEGIC_MA_TARGETS[0];

  // Duplicate / unaffordable guard checks
  const poorState = { ...state, cash: 100 };
  assert.equal(acquireStrategicTarget(poorState, firstTarget.id, 1_200).ok, false);

  const acqRes = acquireStrategicTarget(state, firstTarget.id, 1_300);
  assert.equal(acqRes.ok, true);
  state = acqRes.state;
  assert.equal(acquireStrategicTarget(state, firstTarget.id, 1_400).ok, false);

  const maBonusAfterTarget = calculatePlayerMaBonus(state);
  assert.equal(maBonusAfterTarget.targetCount, 1);
  assert.ok(maBonusAfterTarget.revenueBonusMultiplier > 1);
  assert.ok(calculateTotalGrossRevenuePerSec(state) > revBefore);
  assert.equal(state.finance.transactions[0]?.category, 'corporate_ma');

  // Buyout smallest AI rival conglomerate (player Net Worth exceeds rival Net Worth)
  const targetRival = state.competitors.rivals[state.competitors.rivals.length - 1];
  const buyoutCost = calculateRivalBuyoutCost(targetRival);
  assert.ok(buyoutCost >= 25_000);

  const lowWorthState = {
    ...state,
    cash: 100,
    businesses: createInitialState(1_000).businesses,
    competitors: {
      ...state.competitors,
      playerAcquiredTargets: [],
    },
  };
  assert.equal(acquireRivalConglomerate(lowWorthState, targetRival.id, 1_500).ok, false);

  const rivalRes = acquireRivalConglomerate(state, targetRival.id, 1_600);
  assert.equal(rivalRes.ok, true);
  state = rivalRes.state;
  assert.equal(acquireRivalConglomerate(state, targetRival.id, 1_700).ok, false);

  // Rival is consolidated: zero independent share/revenue, sorted with Acquired flag, immune to tick growth
  const compSummary = calculateMarketCompetitionSummary(state);
  const acquiredEntry = compSummary.rankings.find((r) => r.id === targetRival.id)!;
  assert.equal(acquiredEntry.acquiredByPlayer, true);
  assert.equal(acquiredEntry.revenuePerSec, 0);
  assert.equal(acquiredEntry.marketSharePct, 0);
  assert.equal(compSummary.playerEntry.acquisitions, 2);

  state = tickSimulation(state, 30, 32_000);
  const acquiredRivalAfterTick = state.competitors.rivals.find((r) => r.id === targetRival.id)!;
  assert.equal(acquiredRivalAfterTick.acquiredByPlayer, true);
  assert.equal(acquiredRivalAfterTick.revenuePerSec, 0);
});

test('19. Milestone 10 Sovereign Mastery tiers, Legacy multipliers, victory acknowledgement, and storage persistence', () => {
  assert.equal(MASTERY_TIERS.length, 4);

  let state = createInitialState(1_000);
  state = {
    ...state,
    cash: 1_500_000_000,
    lifetimeEarnings: 1_500_000_000,
    runEarnings: 1_500_000_000,
    prestigePoints: 5,
    businesses: {
      ...state.businesses,
      lemonade: { ...state.businesses.lemonade, owned: 120 },
      tech_giant: { ...state.businesses.tech_giant, owned: 15 },
    },
    progression: {
      ...state.progression,
      xp: 25_000,
    },
  };

  // Acquire one rival to help clear Market Contender & Supreme Conglomerate criteria
  const targetRival = state.competitors.rivals[state.competitors.rivals.length - 1];
  const rivalBuyout = acquireRivalConglomerate(state, targetRival.id, 2_000);
  assert.equal(rivalBuyout.ok, true);
  state = rivalBuyout.state;

  const masteryBeforeClaim = calculateMasterySummary(state);
  assert.equal(masteryBeforeClaim.isSupremeVictoryUnlocked, true);
  assert.equal(masteryBeforeClaim.legacyMultiplier, 1);

  const contenderClaim = claimMasteryTier(state, 'tier_market_contender', 2_500);
  assert.equal(contenderClaim.ok, true);
  state = contenderClaim.state;
  assert.equal(claimMasteryTier(state, 'tier_market_contender', 2_600).ok, false);

  const supremeClaim = claimMasteryTier(state, 'tier_supreme_conglomerate', 2_700);
  assert.equal(supremeClaim.ok, true);
  state = supremeClaim.state;

  // 1 seal from contender + 2 seals from supreme = 3 seals = 1.15x permanent Legacy multiplier
  const legacy = calculateLegacyMasteryMultiplier(state);
  assert.equal(legacy.claimedSealsCount, 3);
  assert.ok(Math.abs(legacy.legacyMultiplier - 1.15) < 1e-6);

  // Victory acknowledgment toggles cleanly without touching other state
  assert.equal(state.progression.victoryAcknowledged, false);
  state = acknowledgeConglomerateVictory(state);
  assert.equal(state.progression.victoryAcknowledged, true);

  // Prestige preserves Sovereign Mastery seals & victory acknowledgement while resetting run M&A state
  const prestigeRes = performPrestige(state, 5_000);
  assert.equal(prestigeRes.ok, true);
  const prestiged = prestigeRes.state;
  assert.deepEqual(prestiged.progression.claimedMasteryTiers, state.progression.claimedMasteryTiers);
  assert.equal(prestiged.progression.victoryAcknowledged, true);
  assert.ok(Math.abs(calculateLegacyMasteryMultiplier(prestiged).legacyMultiplier - 1.15) < 1e-6);
  assert.equal(prestiged.competitors.acquiredRivalIds?.length ?? 0, 0);

  // LocalStorage round-trip retains M&A & Mastery fields safely
  const storage = createMemoryStorage();
  saveGameToStorage(storage, state, 6_000);
  const reloaded = loadGameFromStorage(storage, 6_000);
  assert.equal(reloaded.state.progression.victoryAcknowledged, true);
  assert.deepEqual(
    reloaded.state.progression.claimedMasteryTiers,
    state.progression.claimedMasteryTiers
  );
  assert.deepEqual(
    reloaded.state.competitors.acquiredRivalIds,
    state.competitors.acquiredRivalIds
  );
});

test('20. Regression checks: prestige objective baselines, liquidation staff unassignment, loan save sanitization, and M&A balance sheet', () => {
  // 1) Prestige resets run-scoped daily/weekly baselines so objectives track fresh run progress cleanly
  let state = {
    ...createInitialState(1_000),
    cash: 2_500_000,
    runEarnings: 2_500_000,
    lifetimeEarnings: 2_500_000,
  };
  state = buyBusiness(state, 'lemonade', 30, 1_100).state;
  const specCand = state.hr.candidates.find((c) => !c.isExecutive)!;
  state = hireEmployee(state, specCand.id, 1_200).state;
  const empId = state.hr.employees[0].id;
  state = assignEmployeeToBusiness(state, empId, 'lemonade').state;

  // Liquidating all 30 units clears HR employee assignment
  const liquidated = sellBusinessUnits(state, 'lemonade', 30, 1_300);
  assert.equal(liquidated.ok, true);
  assert.equal(liquidated.state.businesses.lemonade.owned, 0);
  assert.equal(liquidated.state.hr.employees[0].assignedBusinessId, null);

  // Re-buy 20 units and simulate daily cycle rollover while owning 20 units, then Prestige
  state = buyBusiness(liquidated.state, 'lemonade', 20, 1_400).state;
  state = tickSimulation(state, 1, state.progression.dailyCycleStartAt + DAILY_CYCLE_MS + 1_000);
  assert.equal(state.progression.dailyBaseline.totalUnits, 20);

  const prestiged = performPrestige(state, 90_000_000);
  assert.equal(prestiged.ok, true);
  assert.equal(prestiged.state.progression.dailyBaseline.totalUnits, 0);
  assert.equal(prestiged.state.progression.weeklyBaseline.totalUnits, 0);
  assert.equal(prestiged.state.progression.dailyBaseline.employeesHired, 0);

  const postPrestigePurchase = buyBusiness(
    { ...prestiged.state, cash: 5_000 },
    'lemonade',
    15,
    90_001_000
  );
  assert.equal(postPrestigePurchase.ok, true);
  const dailyUnitsObj = DAILY_OBJECTIVES.find((o) => o.metric === 'units_owned')!;
  const dailyEval = evaluateObjectiveProgress(dailyUnitsObj, postPrestigePurchase.state);
  assert.equal(dailyEval.current, Math.min(dailyUnitsObj.target, 15));

  // 2) Taking a loan does not inflate runEarnings or lifetimeEarnings after save/load
  let loanState = {
    ...createInitialState(1_000),
    cash: 10_000,
    runEarnings: 10_000,
    lifetimeEarnings: 10_000,
  };
  const loanRes = takeLoan(loanState, 'loan_working_capital', 5_000, 1_500);
  assert.equal(loanRes.ok, true);
  loanState = loanRes.state;
  assert.equal(loanState.cash, 15_000);
  assert.equal(loanState.runEarnings, 10_000);
  assert.equal(loanState.lifetimeEarnings, 10_000);

  const storage = createMemoryStorage();
  saveGameToStorage(storage, loanState, 2_000);
  const loadedLoan = loadGameFromStorage(storage, 2_000).state;
  assert.equal(loadedLoan.cash, 15_000);
  assert.equal(loadedLoan.runEarnings, 10_000);
  assert.equal(loadedLoan.lifetimeEarnings, 10_000);

  // 3) Balance sheet includes M&A asset value inside totalAssets and netWorth
  let maState = {
    ...createInitialState(1_000),
    cash: 500_000,
    runEarnings: 500_000,
    lifetimeEarnings: 500_000,
  };
  const target = STRATEGIC_MA_TARGETS[0];
  maState = acquireStrategicTarget(maState, target.id, 1_600).state;
  const maBonus = calculatePlayerMaBonus(maState);
  assert.ok(maBonus.estimatedMaAssetValue > 0);
  assert.equal(
    calculateTotalAssets(maState),
    Math.round((maState.cash + maBonus.estimatedMaAssetValue) * 100) / 100
  );
  assert.equal(calculateNetWorth(maState), calculateTotalAssets(maState));
});


import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_BUSINESSES, ORIGINAL_MANAGERS, PRESTIGE_THRESHOLD } from '../game/catalog.ts';
import {
  acquireRivalConglomerate,
  acquireStrategicTarget,
  assignBusinessStaff,
  assignEmployeeToBusiness,
  buyBusiness,
  buyBusinessPathUpgrade,
  buyInvestment,
  buyUpgrade,
  claimAchievement,
  claimObjective,
  claimOfflineEarnings,
  createInitialState,
  depositToBank,
  expandBusiness,
  hireEmployee,
  hireManager,
  openMarketBranch,
  performClick,
  performPrestige,
  repayLoan,
  researchTechnology,
  setCompensationPolicy,
  setPlayerPricingStance,
  takeLoan,
  toggleBusinessShutdown,
  unlockCountryMarket,
  upgradeBusinessLevel,
  upgradeMarketBranch,
} from '../game/engine.ts';
import { COUNTRY_MARKETS } from '../game/globalCatalog.ts';
import { migrateLegacySaveV1 } from '../game/storage.ts';
import {
  assessCloudSaveSync,
  buildCloudSavePayload,
  buildCloudSaveSummary,
  computeCloudSyncFingerprint,
  formatCloudErrorMessage,
  parseAndValidateCloudSave,
  sanitizeUsernameBase,
  stripUndefinedForFirestore,
} from './cloudSaveHelpers.ts';

test('stripUndefinedForFirestore removes undefined properties and non-finite numbers', () => {
  const dirty = {
    a: 100,
    b: undefined,
    c: Number.NaN,
    nested: {
      ok: 'yes',
      gone: undefined,
      arr: [1, undefined, Number.POSITIVE_INFINITY, 'hi'],
    },
  };
  const cleaned = stripUndefinedForFirestore(dirty) as Record<string, unknown>;
  assert.equal('b' in cleaned, false);
  assert.equal(cleaned.c, 0);
  const nested = cleaned.nested as Record<string, unknown>;
  assert.equal('gone' in nested, false);
  assert.deepEqual(nested.arr, [1, 0, 'hi']);
});

test('buildCloudSavePayload & parseAndValidateCloudSave roundtrip full GameState safely', () => {
  let state = createInitialState(1_700_000_000_000);
  for (let i = 0; i < 15; i++) {
    state = performClick(state).state;
  }
  const bizRes = buyBusiness(state, 'lemonade', 1, 1_700_000_000_000);
  assert.equal(bizRes.ok, true);
  state = bizRes.state;

  const payload = buildCloudSavePayload({
    ownerId: 'uid_test_player',
    state,
    nextRevision: 3,
    clientSavedAt: 1_700_000_100_000,
  });

  assert.equal(payload.ownerId, 'uid_test_player');
  assert.equal(payload.revision, 3);
  assert.equal(payload.schemaVersion, 2);
  assert.equal(payload.state.version, 2);
  assert.equal(payload.state.totalClicks, 15);
  assert.equal(payload.state.businesses.lemonade.owned, 1);

  const parsed = parseAndValidateCloudSave(payload, 1_700_000_200_000);
  assert.ok(parsed);
  assert.equal(parsed.revision, 3);
  assert.equal(parsed.state.totalClicks, 15);
  assert.equal(parsed.state.businesses.lemonade.owned, 1);
  assert.equal(
    computeCloudSyncFingerprint(parsed.state),
    computeCloudSyncFingerprint(state)
  );
});

test('parseAndValidateCloudSave rejects invalid or corrupt cloud documents', () => {
  assert.equal(parseAndValidateCloudSave(null), null);
  assert.equal(parseAndValidateCloudSave({ ownerId: '', revision: 1, state: {} }), null);
  assert.equal(parseAndValidateCloudSave({ ownerId: 'u1', revision: 0, state: {} }), null);
  assert.equal(parseAndValidateCloudSave({ ownerId: 'u1', revision: 2 }), null);
});

test('assessCloudSaveSync protects newer cloud revisions from stale local overwrites', () => {
  const base = createInitialState(1_700_000_000_000);
  const progressed = { ...base, cash: 5000, lifetimeEarnings: 5000, totalClicks: 10, lastSavedAt: 1_700_000_050_000 };
  const cloudPayload = buildCloudSavePayload({
    ownerId: 'u1',
    state: progressed,
    nextRevision: 4,
    clientSavedAt: 1_700_000_050_000,
  });
  const cloudSnap = parseAndValidateCloudSave(cloudPayload)!;

  // Empty new device automatically pulls cloud
  assert.equal(assessCloudSaveSync(base, cloudSnap, null), 'pull_cloud');

  // Matching device stays in_sync without duplicate write
  assert.equal(assessCloudSaveSync(progressed, cloudSnap, 4), 'in_sync');

  // Device with local edits on top of matching revision pushes cleanly
  const localAhead = { ...progressed, cash: 7500, totalClicks: 15 };
  assert.equal(assessCloudSaveSync(localAhead, cloudSnap, 4), 'push_local');

  // Stale device whose lastKnownCloudRevision (2) is behind cloud (4) triggers conflict instead of overwrite
  assert.equal(assessCloudSaveSync(localAhead, cloudSnap, 2), 'conflict');
});

test('sanitizeUsernameBase builds Firestore-rule compliant handles', () => {
  const clean = sanitizeUsernameBase('Alex Mercer!@#', 'abc123');
  assert.match(clean, /^[a-zA-Z0-9_-]{3,24}$/);

  const fallback = sanitizeUsernameBase('!!', 'uid987654');
  assert.match(fallback, /^[a-zA-Z0-9_-]{3,24}$/);
});

test('firestore.rules enforces Eight-Pillar invariants against security_spec', () => {
  const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.ok(rulesText.includes("rules_version = '2';"));
  assert.ok(rulesText.includes('allow read, write: if false;'));
  assert.ok(rulesText.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesText.includes('match /private/{docId}'));
  assert.ok(rulesText.includes('incoming().revision == existing().revision + 1'));
  assert.ok(rulesText.includes('request.time'));
  assert.ok(rulesText.includes('existsAfter(/databases/$(database)/documents/alliances/$(allianceId)/members/$(request.auth.uid))'));
});

test('buildCloudSaveSummary & buildCloudSavePayload guard non-finite numbers and invalid revisions', () => {
  const base = createInitialState(1_700_000_000_000);
  const corrupt = {
    ...base,
    cash: Number.NaN,
    prestigePoints: Number.POSITIVE_INFINITY,
    businesses: {
      ...base.businesses,
      lemonade: {
        ...base.businesses.lemonade,
        owned: Number.NaN,
      },
    },
  };

  const summary = buildCloudSaveSummary(corrupt);
  assert.equal(Number.isFinite(summary.cash), true);
  assert.equal(Number.isFinite(summary.netWorth), true);
  assert.equal(Number.isFinite(summary.incomePerSec), true);
  assert.equal(Number.isInteger(summary.totalBusinessesOwned), true);
  assert.equal(Number.isInteger(summary.prestigePoints), true);
  assert.equal(summary.totalBusinessesOwned, 0);
  assert.equal(summary.prestigePoints, 0);

  const payload = buildCloudSavePayload({
    ownerId: 'u_test',
    state: corrupt,
    nextRevision: Number.NaN,
    clientSavedAt: Number.NaN,
  });
  assert.equal(payload.revision, 1);
  assert.equal(Number.isFinite(payload.clientSavedAt), true);
  assert.ok(payload.clientSavedAt > 0);
});

test('formatCloudErrorMessage extracts FirestoreErrorInfo JSON and maps quota/permission errors cleanly', () => {
  const wrappedPerm = new Error(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'get',
      path: 'usernames/bad name',
      authInfo: { userId: 'u1' },
    })
  );
  const formattedPerm = formatCloudErrorMessage(wrappedPerm);
  assert.equal(formattedPerm.includes('authInfo'), false);
  assert.match(formattedPerm, /Access denied/i);

  const quotaErr = Object.assign(new Error('Quota exceeded.'), { code: 'resource-exhausted' });
  assert.match(formatCloudErrorMessage(quotaErr), /quota/i);
});

test('computeCloudSyncFingerprint is deterministic and detects persistent gameplay mutations', () => {
  const t0 = 1_700_000_000_000;
  const a1 = createInitialState(t0);
  const a2 = createInitialState(t0);
  assert.match(computeCloudSyncFingerprint(a1), /^v2:[0-9a-f]{64}$/);
  assert.equal(computeCloudSyncFingerprint(a1), computeCloudSyncFingerprint(a2));

  // Different cash / progression values produce different fingerprints
  const cashChanged = { ...a1, cash: 42.5 };
  assert.notEqual(computeCloudSyncFingerprint(cashChanged), computeCloudSyncFingerprint(a1));

  const xpChanged = {
    ...a1,
    progression: { ...a1.progression, xp: 15 },
  };
  assert.notEqual(computeCloudSyncFingerprint(xpChanged), computeCloudSyncFingerprint(a1));

  const offlineClaimChanged = { ...a1, lastOfflineClaimAt: t0 + 60_000 };
  assert.notEqual(
    computeCloudSyncFingerprint(offlineClaimChanged),
    computeCloudSyncFingerprint(a1)
  );

  const rpChanged = {
    ...a1,
    research: {
      ...a1.research,
      researchPoints: 50,
      totalResearchPointsEarned: 50,
    },
  };
  assert.notEqual(computeCloudSyncFingerprint(rpChanged), computeCloudSyncFingerprint(a1));

  // Changing business shutdown state changes the fingerprint
  const funded = { ...a1, cash: 1_000_000, lifetimeEarnings: 1_000_000 };
  const boughtRes = buyBusiness(funded, 'lemonade', 2, t0 + 100);
  assert.equal(boughtRes.ok, true);
  const shutdownRes = toggleBusinessShutdown(boughtRes.state, 'lemonade');
  assert.equal(shutdownRes.ok, true);
  assert.notEqual(
    computeCloudSyncFingerprint(shutdownRes.state),
    computeCloudSyncFingerprint(boughtRes.state)
  );

  // Swapping equal unit ownership between two businesses changes the fingerprint (catches sum collisions)
  const onlyLemonade = buyBusiness(funded, 'lemonade', 1, t0 + 100).state;
  const onlyNewspaper = buyBusiness(funded, 'newspaper', 1, t0 + 100).state;
  assert.notEqual(
    computeCloudSyncFingerprint(onlyLemonade),
    computeCloudSyncFingerprint(onlyNewspaper)
  );

  // Business-specific path upgrades & global upgrades are individually distinguished
  const lemonadeDef = ALL_BUSINESSES.find((b) => b.id === 'lemonade')!;
  const withBizUpg = buyBusinessPathUpgrade(
    onlyLemonade,
    'lemonade',
    lemonadeDef.upgradePath[0].id,
    t0 + 200
  );
  assert.equal(withBizUpg.ok, true);
  assert.notEqual(
    computeCloudSyncFingerprint(withBizUpg.state),
    computeCloudSyncFingerprint(onlyLemonade)
  );

  const withClickFlat = buyUpgrade(funded, 'click_ergonomic', t0 + 200);
  const withClickDouble = buyUpgrade(funded, 'click_double', t0 + 200);
  assert.equal(withClickFlat.ok, true);
  assert.equal(withClickDouble.ok, true);
  assert.notEqual(
    computeCloudSyncFingerprint(withClickFlat.state),
    computeCloudSyncFingerprint(withClickDouble.state)
  );
});

test('computeCloudSyncFingerprint detects HR, finance, global, and competitor mutations', () => {
  const t0 = 1_700_000_000_000;
  let state = { ...createInitialState(t0), cash: 10_000_000, lifetimeEarnings: 10_000_000 };
  state = buyBusiness(state, 'lemonade', 5, t0 + 10).state;
  state = buyBusiness(state, 'newspaper', 5, t0 + 20).state;

  // Hire an employee and change assignment
  const candidateId = state.hr.candidates[0]!.id;
  const hired = hireEmployee(state, candidateId, t0 + 30);
  assert.equal(hired.ok, true);
  const empId = hired.state.hr.employees[0]!.id;
  const assignedLemonade = assignEmployeeToBusiness(hired.state, empId, 'lemonade');
  const assignedNewspaper = assignEmployeeToBusiness(hired.state, empId, 'newspaper');
  assert.equal(assignedLemonade.ok, true);
  assert.equal(assignedNewspaper.ok, true);
  assert.notEqual(
    computeCloudSyncFingerprint(hired.state),
    computeCloudSyncFingerprint(assignedLemonade.state)
  );
  assert.notEqual(
    computeCloudSyncFingerprint(assignedLemonade.state),
    computeCloudSyncFingerprint(assignedNewspaper.state)
  );

  // Swap equal investment units across different instruments (catches unit-sum collision)
  const invA = buyInvestment(state, 'treasury_notes', 5, t0 + 40);
  const invB = buyInvestment(state, 'bluechip_index', 5, t0 + 40);
  assert.equal(invA.ok, true);
  assert.equal(invB.ok, true);
  assert.notEqual(
    computeCloudSyncFingerprint(invA.state),
    computeCloudSyncFingerprint(invB.state)
  );

  // Loan state mutation changes fingerprint
  const withLoan = takeLoan(state, 'loan_working_capital', 5000, t0 + 50);
  assert.equal(withLoan.ok, true);
  assert.notEqual(
    computeCloudSyncFingerprint(withLoan.state),
    computeCloudSyncFingerprint(state)
  );
  const loanPartiallyPaid = {
    ...withLoan.state,
    finance: {
      ...withLoan.state.finance,
      loans: withLoan.state.finance.loans.map((l) => ({
        ...l,
        paidInstallments: l.paidInstallments + 1,
        remainingBalance: l.remainingBalance - l.installmentAmount,
      })),
    },
  };
  assert.notEqual(
    computeCloudSyncFingerprint(loanPartiallyPaid),
    computeCloudSyncFingerprint(withLoan.state)
  );

  // Competitor stance mutation changes fingerprint
  const stancePremium = setPlayerPricingStance(state, 'premium');
  assert.equal(stancePremium.ok, true);
  assert.notEqual(
    computeCloudSyncFingerprint(stancePremium.state),
    computeCloudSyncFingerprint(state)
  );
});

test('computeCloudSyncFingerprint is invariant to object key order, lastSavedAt, and transient UI fields', () => {
  const t0 = 1_700_000_000_000;
  let base = { ...createInitialState(t0), cash: 25_000, lifetimeEarnings: 25_000 };
  base = buyBusiness(base, 'lemonade', 3, t0 + 10).state;
  base = buyUpgrade(base, 'click_ergonomic', t0 + 20).state;

  const baseFp = computeCloudSyncFingerprint(base);

  // Reorder keys at multiple nesting levels
  const reorderedBusinesses = Object.fromEntries(
    Object.entries(base.businesses).reverse()
  );
  const reorderedUpgrades = Object.fromEntries(
    Object.entries(base.upgrades).reverse()
  );
  const reorderedInvestments = Object.fromEntries(
    Object.entries(base.finance.investments).reverse()
  );
  const reorderedMarkets = Object.fromEntries(
    Object.entries(base.global.markets).reverse()
  );

  const reorderedState = {
    settings: { ...base.settings },
    lastOfflineClaimAt: base.lastOfflineClaimAt,
    lastSavedAt: t0 + 999_999, // save-write metadata updated without gameplay changes
    createdAt: base.createdAt,
    competitors: { ...base.competitors },
    progression: { ...base.progression },
    research: { ...base.research },
    global: { ...base.global, markets: reorderedMarkets },
    hr: { ...base.hr },
    finance: { ...base.finance, investments: reorderedInvestments },
    managers: { ...base.managers },
    upgrades: reorderedUpgrades,
    businesses: reorderedBusinesses,
    prestigeCount: base.prestigeCount,
    prestigePoints: base.prestigePoints,
    playTimeSeconds: base.playTimeSeconds,
    totalClicks: base.totalClicks,
    lifetimeEarnings: base.lifetimeEarnings,
    runEarnings: base.runEarnings,
    cash: base.cash,
    version: base.version,
    // Transient UI-only fields attached outside persistent GameState schema
    activeTab: 'finance',
    hoverTarget: 'lemonade',
  } as typeof base;

  assert.equal(computeCloudSyncFingerprint(reorderedState), baseFp);

  // Even after cloud payload roundtrip + different save timestamp, sync stays in_sync
  const payload = buildCloudSavePayload({
    ownerId: 'uid_key_order',
    state: base,
    nextRevision: 5,
    clientSavedAt: t0 + 500_000,
  });
  const parsed = parseAndValidateCloudSave(payload, t0 + 500_500)!;
  assert.equal(computeCloudSyncFingerprint(parsed.state), baseFp);
  assert.equal(assessCloudSaveSync(reorderedState, parsed, 5), 'in_sync');
});

test('computeCloudSyncFingerprint tracks global markets, research, mastery tiers, acquisitions, and normalizes non-finite/-0 numbers', () => {
  const t0 = 1_700_000_000_000;
  const base = createInitialState(t0);
  const baseFp = computeCloudSyncFingerprint(base);

  // Market unlock swap
  const canadaUnlocked = {
    ...base,
    global: {
      ...base.global,
      markets: {
        ...base.global.markets,
        market_canada: { ...base.global.markets.market_canada, unlocked: true, unlockedAt: t0 + 10 },
      },
    },
  };
  const ukUnlocked = {
    ...base,
    global: {
      ...base.global,
      markets: {
        ...base.global.markets,
        market_uk: { ...base.global.markets.market_uk, unlocked: true, unlockedAt: t0 + 10 },
      },
    },
  };
  assert.notEqual(computeCloudSyncFingerprint(canadaUnlocked), baseFp);
  assert.notEqual(
    computeCloudSyncFingerprint(canadaUnlocked),
    computeCloudSyncFingerprint(ukUnlocked)
  );

  // Research node swap
  const resA = {
    ...base,
    research: { ...base.research, unlockedNodes: { auto_lean_ops: true } },
  };
  const resB = {
    ...base,
    research: { ...base.research, unlockedNodes: { fin_treasury_desk: true } },
  };
  assert.notEqual(computeCloudSyncFingerprint(resA), computeCloudSyncFingerprint(resB));

  // Mastery tiers & rival acquisitions as sets (order-insensitive, identity-sensitive)
  const masteryA = {
    ...base,
    progression: {
      ...base.progression,
      claimedMasteryTiers: ['tier_market_contender', 'tier_global_hegemon'],
    },
    competitors: {
      ...base.competitors,
      acquiredRivalIds: ['apex_holdings', 'nova_ventures'],
    },
  };
  const masteryReordered = {
    ...base,
    progression: {
      ...base.progression,
      claimedMasteryTiers: ['tier_global_hegemon', 'tier_market_contender'],
    },
    competitors: {
      ...base.competitors,
      acquiredRivalIds: ['nova_ventures', 'apex_holdings'],
    },
  };
  const masteryDifferent = {
    ...base,
    progression: {
      ...base.progression,
      claimedMasteryTiers: ['tier_industrial_sovereign', 'tier_supreme_conglomerate'],
    },
    competitors: {
      ...base.competitors,
      acquiredRivalIds: ['zenith_group', 'horizon_capital'],
    },
  };
  assert.equal(
    computeCloudSyncFingerprint(masteryA),
    computeCloudSyncFingerprint(masteryReordered)
  );
  assert.notEqual(
    computeCloudSyncFingerprint(masteryA),
    computeCloudSyncFingerprint(masteryDifferent)
  );

  // -0 and NaN/Infinity normalize consistently without breaking roundtrip or crashing
  const nonFiniteAndNegZero = {
    ...base,
    cash: -0,
    playTimeSeconds: Number.NaN,
    runEarnings: Number.POSITIVE_INFINITY,
  };
  assert.equal(computeCloudSyncFingerprint(nonFiniteAndNegZero), baseFp);
});

test('Phase 2: fingerprint tracks every remaining persistent GameState subsystem (lifetime earnings, levels/expansion, staff, managers, bank, dividends, full loan payoff, HR policy, branches, achievements/objectives, prestige, offline)', () => {
  const t0 = 1_700_000_000_000;
  let base = {
    ...createInitialState(t0),
    cash: 1_000_000_000,
    runEarnings: 1_000_000_000,
    lifetimeEarnings: 1_000_000_000,
    totalClicks: 100,
    research: {
      researchPoints: 500,
      totalResearchPointsEarned: 500,
      unlockedNodes: {},
    },
  };
  base = buyBusiness(base, 'lemonade', 10, t0 + 10).state;
  const fp = (s: typeof base) => computeCloudSyncFingerprint(s);

  // 1. Lifetime earnings only change
  const lifetimeChanged = { ...base, lifetimeEarnings: base.lifetimeEarnings + 5000 };
  assert.notEqual(fp(lifetimeChanged), fp(base));

  // 2. Business level and expansion
  const leveled = upgradeBusinessLevel(base, 'lemonade', t0 + 20);
  assert.equal(leveled.ok, true);
  assert.notEqual(fp(leveled.state), fp(base));

  const expanded = expandBusiness(leveled.state, 'lemonade', t0 + 30);
  assert.equal(expanded.ok, true);
  assert.notEqual(fp(expanded.state), fp(leveled.state));

  // 3. Assigned business staff
  const staffed = assignBusinessStaff(base, 'lemonade', 1, t0 + 40);
  assert.equal(staffed.ok, true);
  assert.notEqual(fp(staffed.state), fp(base));

  // 4. Hired managers
  const lemonadeManager = ORIGINAL_MANAGERS.find((m) => m.businessId === 'lemonade')!;
  const managed = hireManager(base, lemonadeManager.id, t0 + 50);
  assert.equal(managed.ok, true);
  assert.notEqual(fp(managed.state), fp(base));

  // 5. Finance bank balance & interest/tax metrics
  const deposited = depositToBank(base, 50_000, t0 + 60);
  assert.equal(deposited.ok, true);
  assert.notEqual(fp(deposited.state), fp(base));
  const interestEarned = {
    ...deposited.state,
    finance: {
      ...deposited.state.finance,
      totalInterestEarned: deposited.state.finance.totalInterestEarned + 125,
    },
  };
  assert.notEqual(fp(interestEarned), fp(deposited.state));

  // 6. Investments & dividends
  const invested = buyInvestment(base, 'treasury_notes', 4, t0 + 70);
  assert.equal(invested.ok, true);
  const dividendPaid = {
    ...invested.state,
    finance: {
      ...invested.state.finance,
      totalDividendsReceived: invested.state.finance.totalDividendsReceived + 45,
      investments: {
        ...invested.state.finance.investments,
        treasury_notes: {
          ...invested.state.finance.investments.treasury_notes,
          totalDividendsEarned:
            invested.state.finance.investments.treasury_notes.totalDividendsEarned + 45,
        },
      },
    },
  };
  assert.notEqual(fp(dividendPaid), fp(invested.state));

  // 7. Full loan payoff removes loan & differs from active loan
  const withLoan = takeLoan(base, 'loan_working_capital', 5000, t0 + 80);
  assert.equal(withLoan.ok, true);
  const loanId = withLoan.state.finance.loans[0]!.id;
  const repaidFull = repayLoan(withLoan.state, loanId, true, t0 + 90);
  assert.equal(repaidFull.ok, true);
  assert.equal(repaidFull.state.finance.loans.length, 0);
  assert.notEqual(fp(repaidFull.state), fp(withLoan.state));

  // 8. HR compensation policy
  const generousPolicy = setCompensationPolicy(base, 'generous');
  const leanPolicy = setCompensationPolicy(base, 'lean');
  assert.equal(generousPolicy.ok, true);
  assert.equal(leanPolicy.ok, true);
  assert.notEqual(fp(generousPolicy.state), fp(base));
  assert.notEqual(fp(generousPolicy.state), fp(leanPolicy.state));

  // 9. Global market unlock + branch open + branch upgrade
  const unlockedMarket = COUNTRY_MARKETS.find((m) => !base.global.markets[m.id]?.unlocked)!;
  const marketRes = unlockCountryMarket(base, unlockedMarket.id, t0 + 100);
  assert.equal(marketRes.ok, true);
  assert.notEqual(fp(marketRes.state), fp(base));

  const branchOpened = openMarketBranch(marketRes.state, unlockedMarket.id, 'lemonade', t0 + 110);
  assert.equal(branchOpened.ok, true);
  assert.notEqual(fp(branchOpened.state), fp(marketRes.state));

  const branchId = branchOpened.state.global.branches[0]!.id;
  const branchUpgraded = upgradeMarketBranch(branchOpened.state, branchId, t0 + 120);
  assert.equal(branchUpgraded.ok, true);
  assert.notEqual(fp(branchUpgraded.state), fp(branchOpened.state));

  // 10. Research technology unlock
  const researched = researchTechnology(base, 'auto_1', t0 + 130);
  assert.equal(researched.ok, true);
  assert.notEqual(fp(researched.state), fp(base));

  // 11. Achievements & objectives
  const achRes = claimAchievement(base, 'ach_clicks_50', t0 + 140);
  assert.equal(achRes.ok, true);
  assert.notEqual(fp(achRes.state), fp(base));

  const objRes = claimObjective(base, 'mis_first_units', t0 + 150);
  assert.equal(objRes.ok, true);
  assert.notEqual(fp(objRes.state), fp(base));

  // 12. Competitor strategic M&A target & rival buyout
  const maTarget = acquireStrategicTarget(base, 'ma_northstar_freight', t0 + 160);
  assert.equal(maTarget.ok, true);
  assert.notEqual(fp(maTarget.state), fp(base));

  const wealthyForRival = {
    ...base,
    cash: 1e15,
    lifetimeEarnings: 1e15,
  };
  const rivalId = wealthyForRival.competitors.rivals[0]!.id;
  const rivalBought = acquireRivalConglomerate(wealthyForRival, rivalId, t0 + 170);
  assert.equal(rivalBought.ok, true);
  assert.notEqual(fp(rivalBought.state), fp(wealthyForRival));

  // 13. Prestige & offline claim state
  const prestigeReady = {
    ...base,
    runEarnings: PRESTIGE_THRESHOLD * 4,
    lifetimeEarnings: PRESTIGE_THRESHOLD * 4,
  };
  const prestiged = performPrestige(prestigeReady, t0 + 180);
  assert.equal(prestiged.ok, true);
  assert.notEqual(fp(prestiged.state), fp(prestigeReady));

  const offlineClaimed = claimOfflineEarnings(base, 2500, t0 + 190);
  assert.notEqual(fp(offlineClaimed), fp(base));
});

test('Phase 2: malformed state resilience and legacy v1 save compatibility preserve cloud sync integrity', () => {
  const t0 = 1_700_000_000_000;

  // Malformed nested fields should normalize cleanly without throwing or returning invalid fingerprints
  const base = createInitialState(t0);
  const malformed = {
    ...base,
    cash: -500,
    lifetimeEarnings: Number.NEGATIVE_INFINITY,
    businesses: {
      ...base.businesses,
      lemonade: null,
    },
    finance: {
      ...base.finance,
      loans: 'corrupt-loans',
      investments: { bad: 'not-an-object' },
    },
    hr: {
      ...base.hr,
      employees: [null, 42],
      policy: 'invalid_policy',
    },
  } as unknown as typeof base;

  const fpMalformed = computeCloudSyncFingerprint(malformed);
  assert.match(fpMalformed, /^v2:[0-9a-f]{64}$/);
  assert.doesNotThrow(() => buildCloudSaveSummary(malformed));

  // Legacy v1 save migration -> sanitize -> cloud payload -> validate roundtrip
  const legacyV1Raw = {
    cash: 45_000,
    totalEarned: 120_000,
    totalClicks: 75,
    lastSaved: t0,
    businesses: [
      { id: 'lemonade', owned: 12, level: 2 },
      { id: 'newspaper', owned: 4, level: 1 },
    ],
    upgrades: { click_ergonomic: true },
    managers: { mgr_lemonade: true },
  };
  const migrated = migrateLegacySaveV1(legacyV1Raw, t0 + 1000);
  assert.ok(migrated);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.businesses.lemonade.owned, 12);
  assert.equal(migrated.businesses.newspaper.owned, 4);
  assert.equal(migrated.upgrades.click_ergonomic, true);
  assert.equal(migrated.managers.mgr_lemonade, true);

  const cloudPayload = buildCloudSavePayload({
    ownerId: 'uid_legacy_migrator',
    state: migrated,
    nextRevision: 1,
    clientSavedAt: t0 + 2000,
  });
  const validated = parseAndValidateCloudSave(cloudPayload, t0 + 2500);
  assert.ok(validated);
  assert.equal(
    computeCloudSyncFingerprint(validated.state),
    computeCloudSyncFingerprint(migrated)
  );
  assert.equal(assessCloudSaveSync(migrated, validated, 1), 'in_sync');
});




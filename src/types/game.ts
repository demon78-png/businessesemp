export type TabId =
  | 'empire'
  | 'businesses'
  | 'finance'
  | 'upgrades'
  | 'managers'
  | 'global'
  | 'research'
  | 'competitors'
  | 'multiplayer'
  | 'stats'
  | 'prestige'
  | 'settings';

export type BuyPreset = 1 | 10 | 25 | 100 | 'max' | 'custom';

export type IndustryId =
  | 'food_hospitality'
  | 'real_estate'
  | 'technology'
  | 'manufacturing'
  | 'transportation'
  | 'finance'
  | 'entertainment'
  | 'retail'
  | 'healthcare'
  | 'energy';

export type ProgressionRole = 'Starter' | 'Growth' | 'Enterprise' | 'Flagship';

export interface IndustryDefinition {
  id: IndustryId;
  name: string;
  targetCount: number;
  description: string;
}

export interface UnlockRequirement {
  minLifetimeEarnings: number;
  requiredBusinessId?: string;
  requiredBusinessOwned?: number;
}

export interface BusinessUpgradeDefinition {
  id: string;
  name: string;
  description: string;
  costMultiplier: number;
  revenueMultiplier: number;
  expenseMultiplier: number;
  reputationGain: number;
}

export interface BusinessDefinition {
  id: string;
  legacyIndex?: number;
  name: string;
  industryId: IndustryId;
  industry: string;
  role: ProgressionRole;
  description: string;
  baseCost: number;
  baseGrossRevenuePerSec: number;
  baseOperatingCostPerSec: number;
  baseIncomePerSec: number;
  costGrowthRate: number;
  iconKey: string;
  unlockRequirements: UnlockRequirement;
  upgradePath: readonly BusinessUpgradeDefinition[];
}

export type UpgradeKind =
  | 'click_flat'
  | 'click_multiplier'
  | 'click_income_pct'
  | 'business_multiplier'
  | 'global_multiplier';

export interface UpgradeDefinition {
  id: string;
  name: string;
  description: string;
  kind: UpgradeKind;
  cost: number;
  value: number;
  targetBusinessId?: string;
  requiredBusinessId?: string;
  requiredBusinessOwned?: number;
}

export interface ManagerDefinition {
  id: string;
  name: string;
  role: string;
  businessId: string;
  cost: number;
  incomeMultiplier: number;
  offlineBonus: number;
  description: string;
}

export interface PlayerBusinessState {
  businessId: string;
  owned: number;
  level: number;
  expansionLevel: number;
  reputation: number;
  assignedStaff: number;
  isShutdown: boolean;
  upgrades: Record<string, boolean>;
  totalInvested: number;
}

export interface BusinessFinancialReport {
  businessId: string;
  owned: number;
  level: number;
  expansionLevel: number;
  reputation: number;
  assignedStaff: number;
  isShutdown: boolean;
  grossRevenuePerSec: number;
  operatingCostPerSec: number;
  netProfitPerSec: number;
  roiPerHourPct: number;
  totalInvested: number;
  estimatedSaleValue: number;
}

export type TransactionCategory =
  | 'business_purchase'
  | 'business_sale'
  | 'business_upgrade'
  | 'manager_hire'
  | 'hr_payroll'
  | 'global_expansion'
  | 'research'
  | 'progression_reward'
  | 'bank_transfer'
  | 'loan'
  | 'investment'
  | 'dividend'
  | 'tax'
  | 'prestige'
  | 'multiplayer_syndicate'
  | 'corporate_ma'
  | 'offline_claim';

export type WorldRegion =
  | 'North America'
  | 'Latin America'
  | 'Europe'
  | 'Asia-Pacific'
  | 'Middle East & Africa';

export type MarketConditionLabel = 'Booming' | 'Growing' | 'Steady' | 'Cooling';

export interface CountryMarketDefinition {
  id: string;
  code: string;
  name: string;
  region: WorldRegion;
  summary: string;
  mapX: number; // 0..1000 SVG coordinate
  mapY: number; // 0..480 SVG coordinate
  baseDemandMultiplier: number;
  operatingCostMultiplier: number;
  taxMultiplier: number;
  growthPotential: number; // fractional growth edge e.g. 0.04
  licenseCost: number;
  branchBaseCost: number;
  unlockRequirement: {
    minLifetimeEarnings: number;
    minTotalBranches?: number;
    requiredMarketId?: string;
  };
}

export interface PlayerMarketState {
  marketId: string;
  unlocked: boolean;
  unlockedAt: number | null;
  demandShift: number; // live condition shift multiplier ~0.92..1.16
  conditionLabel: MarketConditionLabel;
}

export interface MarketBranchRecord {
  id: string; // `${marketId}__${businessId}`
  marketId: string;
  businessId: string;
  tier: number; // 1..5
  totalInvested: number;
  openedAt: number;
}

export interface GlobalState {
  markets: Record<string, PlayerMarketState>;
  branches: MarketBranchRecord[];
  globalTickAccumulator: number;
  cycleCount: number;
}

export interface MarketFinancialSummary {
  marketId: string;
  branchCount: number;
  grossRevenuePerSec: number;
  operatingCostPerSec: number;
  netProfitPerSec: number;
  taxPerSec: number;
}

export interface GlobalExpansionSummary {
  unlockedMarketsCount: number;
  totalBranchesCount: number;
  branchGrossRevenuePerSec: number;
  branchOperatingCostPerSec: number;
  branchPreTaxProfitPerSec: number;
  branchTaxPerSec: number;
  branchNetProfitPerSec: number;
  branchAssetValue: number;
  byMarket: Record<string, MarketFinancialSummary>;
}

export type DepartmentId =
  | 'executive'
  | 'finance'
  | 'operations'
  | 'technology'
  | 'marketing'
  | 'sales'
  | 'research';

export type ExecutiveRoleCode = 'CEO' | 'CFO' | 'COO' | 'CTO' | 'CMO';

export type CompensationPolicy = 'lean' | 'standard' | 'generous';

export interface EmployeeRecord {
  id: string;
  name: string;
  roleTitle: string;
  department: DepartmentId;
  isExecutive: boolean;
  executiveCode?: ExecutiveRoleCode;
  rank: number; // 1..5
  skill: number; // 1..100
  experience: number; // years
  baseSalaryPerSec: number;
  morale: number; // 0..100
  trainingLevel: number; // 0..10
  assignedBusinessId: string | null;
  reviewScore: number; // 0..100
  lastReviewAt: number;
  hiredAt: number;
}

export interface EmployeeCandidate {
  id: string;
  name: string;
  roleTitle: string;
  department: DepartmentId;
  isExecutive: boolean;
  executiveCode?: ExecutiveRoleCode;
  rank: number;
  skill: number;
  experience: number;
  baseSalaryPerSec: number;
  initialMorale: number;
  hireCost: number;
  summary: string;
}

export interface HRState {
  employees: EmployeeRecord[];
  candidates: EmployeeCandidate[];
  policy: CompensationPolicy;
  totalPayrollPaid: number;
  candidatePoolSeed: number;
  hrTickAccumulator: number;
}

export interface HRModifiersSummary {
  headcount: number;
  executiveCount: number;
  averageMorale: number;
  averageSkill: number;
  payrollPerSec: number;
  globalRevenueMultiplier: number;
  operatingCostReduction: number; // 0..0.35
  taxRateReduction: number; // 0..0.45
  bankYieldBonusMultiplier: number; // >= 1
  clickSynergyBonus: number; // >= 0
  departmentCounts: Record<DepartmentId, number>;
}

export interface TransactionRecord {
  id: string;
  category: TransactionCategory;
  amount: number;
  timestamp: number;
  description: string;
  relatedEntityId: string | null;
}

export interface LoanOffer {
  id: string;
  name: string;
  description: string;
  minPrincipal: number;
  maxPrincipal: number;
  interestRate: number;
  installments: number;
  intervalSeconds: number;
}

export interface LoanRecord {
  id: string;
  offerId: string;
  name: string;
  principal: number;
  interestRate: number;
  totalOwed: number;
  remainingBalance: number;
  installmentAmount: number;
  totalInstallments: number;
  paidInstallments: number;
  missedPayments: number;
  intervalSeconds: number;
  secondsUntilNextDue: number;
  createdAt: number;
}

export type RiskLevel = 'Low' | 'Medium' | 'High';

export interface InvestmentDefinition {
  id: string;
  name: string;
  ticker: string;
  category: string;
  risk: RiskLevel;
  description: string;
  basePrice: number;
  volatility: number;
  dividendYieldPerCycle: number;
}

export interface InvestmentHolding {
  instrumentId: string;
  units: number;
  avgCostPerUnit: number;
  currentPrice: number;
  previousPrice: number;
  totalDividendsEarned: number;
}

export type MacroPhase = 'Recovery' | 'Expansion' | 'Boom' | 'Cooling' | 'Recession';

export interface MacroState {
  phase: MacroPhase;
  phaseElapsedSeconds: number;
  phaseDurationSeconds: number;
  demandMultiplier: number;
  inflationMultiplier: number;
  cycleCount: number;
}

export interface FinancialSnapshot {
  timestamp: number;
  cash: number;
  bankBalance: number;
  netWorth: number;
  grossRevenuePerSec: number;
  operatingCostPerSec: number;
  taxPerSec: number;
  netProfitPerSec: number;
}

export interface FinanceState {
  bankBalance: number;
  bankYieldRatePerMin: number;
  totalInterestEarned: number;
  totalTaxesPaid: number;
  totalDividendsReceived: number;
  loans: LoanRecord[];
  investments: Record<string, InvestmentHolding>;
  transactions: TransactionRecord[];
  history: FinancialSnapshot[];
  macro: MacroState;
  economyTickAccumulator: number;
  historyTickAccumulator: number;
}

export type ResearchBranchId =
  | 'automation'
  | 'finance'
  | 'ai'
  | 'manufacturing'
  | 'marketing'
  | 'global_ops';

export interface ResearchBranchInfo {
  id: ResearchBranchId;
  name: string;
  description: string;
}

export interface ResearchEffects {
  revenueMultiplier?: number;
  operatingCostReduction?: number;
  managerBonusMultiplier?: number;
  offlineEfficiencyBonus?: number;
  bankYieldMultiplier?: number;
  taxRateReduction?: number;
  borrowingLimitBonus?: number;
  dividendYieldMultiplier?: number;
  clickMultiplier?: number;
  rpPerSecBonus?: number;
  hrProductivityBonus?: number;
  globalDemandBonus?: number;
  globalCostReduction?: number;
  globalTaxReduction?: number;
  expansionCostDiscount?: number;
}

export interface ResearchNodeDefinition {
  id: string;
  branchId: ResearchBranchId;
  tier: 1 | 2 | 3;
  name: string;
  description: string;
  effectSummary: string;
  prerequisiteIds: readonly string[];
  rpCost: number;
  cashCost: number;
  effects: ResearchEffects;
}

export interface ResearchGrantDefinition {
  id: string;
  name: string;
  description: string;
  cashCost: number;
  rpGain: number;
}

export interface ResearchState {
  researchPoints: number;
  totalResearchPointsEarned: number;
  unlockedNodes: Record<string, boolean>;
}

export interface ResearchModifiersSummary {
  unlockedCount: number;
  totalNodes: number;
  rpPerSec: number;
  revenueMultiplier: number;
  operatingCostReduction: number;
  managerBonusMultiplier: number;
  offlineEfficiencyBonus: number;
  bankYieldMultiplier: number;
  taxRateReduction: number;
  borrowingLimitBonus: number;
  dividendYieldMultiplier: number;
  clickMultiplier: number;
  hrProductivityBonus: number;
  globalDemandBonus: number;
  globalCostReduction: number;
  globalTaxReduction: number;
  expansionCostDiscount: number;
}

export interface PlayerRankDefinition {
  rank: number;
  title: string;
  minXp: number;
  incomeBonusPct: number;
  rpPerSecBonus: number;
  perkSummary: string;
}

export type AchievementMetric =
  | 'total_clicks'
  | 'lifetime_earnings'
  | 'total_units'
  | 'distinct_businesses'
  | 'employees_hired'
  | 'executives_hired'
  | 'markets_entered'
  | 'branches_active'
  | 'research_unlocked'
  | 'bank_balance'
  | 'prestige_count';

export interface AchievementDefinition {
  id: string;
  name: string;
  description: string;
  category: 'Empire' | 'Operations' | 'Global' | 'Innovation';
  metric: AchievementMetric;
  target: number;
  rewardCash: number;
  rewardXp: number;
  rewardRp: number;
}

export type ObjectiveCadence = 'mission' | 'daily' | 'weekly';

export type ObjectiveMetric =
  | 'clicks'
  | 'earnings'
  | 'units_owned'
  | 'employees_hired'
  | 'markets_entered'
  | 'branches_active'
  | 'research_unlocked'
  | 'loans_or_bank'
  | 'prestige_count';

export interface ObjectiveDefinition {
  id: string;
  cadence: ObjectiveCadence;
  name: string;
  description: string;
  metric: ObjectiveMetric;
  target: number;
  rewardCash: number;
  rewardXp: number;
  rewardRp: number;
}

export interface ProgressionBaseline {
  clicks: number;
  lifetimeEarnings: number;
  totalUnits: number;
  employeesHired: number;
  marketsEntered: number;
  branchesActive: number;
  researchUnlocked: number;
}

export interface ProgressionState {
  xp: number;
  achievementsClaimed: Record<string, boolean>;
  missionsClaimed: Record<string, boolean>;
  dailyClaimed: Record<string, boolean>;
  weeklyClaimed: Record<string, boolean>;
  dailyCycleStartAt: number;
  weeklyCycleStartAt: number;
  dailyBaseline: ProgressionBaseline;
  weeklyBaseline: ProgressionBaseline;
  claimedMasteryTiers?: string[];
  victoryAcknowledged?: boolean;
}

export interface GameSettings {
  particlesEnabled: boolean;
  soundEnabled: boolean;
}

export type CompetitorDifficultyId =
  | 'casual'
  | 'standard'
  | 'challenging'
  | 'hard'
  | 'tycoon';

export type PricingStance = 'discount' | 'balanced' | 'premium';

export type CompetitorActionType =
  | 'expand'
  | 'hire'
  | 'research'
  | 'pricing'
  | 'market_entry'
  | 'acquire';

export interface CompetitorDifficultyConfig {
  id: CompetitorDifficultyId;
  name: string;
  tagline: string;
  description: string;
  startingCapital: number;
  decisionIntervalSeconds: number;
  growthMultiplier: number;
  operatingEfficiencyMultiplier: number;
  researchCostMultiplier: number;
  acquisitionThresholdMultiplier: number;
  initialUnitsOffset: number;
}

export interface CompetitorProfileDefinition {
  id: string;
  name: string;
  archetype: string;
  headquarters: string;
  description: string;
  focusIndustries: readonly IndustryId[];
  accentColor: 'amber' | 'blue' | 'emerald' | 'violet' | 'cyan' | 'rose';
  baseUnitCost: number;
  baseRevenuePerUnit: number;
  expansionBias: number;
}

export interface CompetitorState {
  id: string;
  cash: number;
  netWorth: number;
  revenuePerSec: number;
  unitsOwned: number;
  employees: number;
  researchLevel: number;
  marketsUnlocked: number;
  pricingStance: PricingStance;
  priceMultiplier: number;
  acquisitions: number;
  acquiredEntities: string[];
  decisionAccumulator: number;
  lastActionType: CompetitorActionType | 'init';
  lastActionSummary: string;
  lastActionAt: number;
  acquiredByPlayer?: boolean;
}

export interface CompetitorActivityEntry {
  id: string;
  competitorId: string;
  competitorName: string;
  actionType: CompetitorActionType;
  summary: string;
  timestamp: number;
}

export interface CompetitorsState {
  difficulty: CompetitorDifficultyId;
  playerPricingStance: PricingStance;
  rivals: CompetitorState[];
  activityLog: CompetitorActivityEntry[];
  cycleCount: number;
  playerAcquiredTargets?: string[];
  acquiredRivalIds?: string[];
}

export interface CompetitorRankingEntry {
  id: string;
  name: string;
  isPlayer: boolean;
  archetype: string;
  netWorth: number;
  revenuePerSec: number;
  unitsOwned: number;
  employees: number;
  researchLevel: number;
  marketsUnlocked: number;
  acquisitions: number;
  pricingStance: PricingStance;
  marketSharePct: number;
  acquiredByPlayer?: boolean;
  rank: number;
}

export interface AcquisitionTargetDefinition {
  id: string;
  name: string;
  sector: string;
  description: string;
  valuation: number;
  revenueBonusPct: number;
  xpReward: number;
  rpReward: number;
}

export type MasteryTierId =
  | 'tier_market_contender'
  | 'tier_global_hegemon'
  | 'tier_industrial_sovereign'
  | 'tier_supreme_conglomerate';

export interface MasteryTierDefinition {
  id: MasteryTierId;
  order: number;
  name: string;
  title: string;
  description: string;
  sealsReward: number;
  xpReward: number;
  rpReward: number;
}

export interface MasteryRequirementCheck {
  label: string;
  met: boolean;
}

export interface MasteryTierEvaluation {
  definition: MasteryTierDefinition;
  unlocked: boolean;
  claimed: boolean;
  progressPct: number;
  checks: MasteryRequirementCheck[];
}

export interface EmpireMasterySummary {
  tiers: MasteryTierEvaluation[];
  unlockedCount: number;
  claimedCount: number;
  claimedSealsCount: number;
  legacyMultiplier: number;
  isSupremeVictoryUnlocked: boolean;
}

export interface GameState {
  version: 2;
  cash: number;
  runEarnings: number;
  lifetimeEarnings: number;
  totalClicks: number;
  playTimeSeconds: number;
  prestigePoints: number;
  prestigeCount: number;
  businesses: Record<string, PlayerBusinessState>;
  upgrades: Record<string, boolean>;
  managers: Record<string, boolean>;
  finance: FinanceState;
  hr: HRState;
  global: GlobalState;
  research: ResearchState;
  progression: ProgressionState;
  competitors: CompetitorsState;
  settings: GameSettings;
  createdAt: number;
  lastSavedAt: number;
  lastOfflineClaimAt: number;
}

export interface ActionResult {
  ok: boolean;
  state: GameState;
  error?: string;
  summary?: string;
}

export interface OfflineEarningsSummary {
  valid: boolean;
  elapsedSeconds: number;
  cappedSeconds: number;
  efficiency: number;
  incomePerSec: number;
  amount: number;
}

export type SaveSource = 'v2' | 'migrated_v1' | 'fresh' | 'corrupt_fallback';

export interface SaveLoadResult {
  state: GameState;
  source: SaveSource;
  offlineSummary: OfflineEarningsSummary | null;
  notice?: string;
}

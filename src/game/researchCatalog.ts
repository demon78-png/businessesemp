import type {
  ResearchBranchInfo,
  ResearchGrantDefinition,
  ResearchNodeDefinition,
} from '../types/game';

export const BASE_RP_PER_SEC = 0.4;

export const RESEARCH_BRANCHES: readonly ResearchBranchInfo[] = [
  {
    id: 'automation',
    name: 'Automation',
    description: 'Streamline workflows, management throughput, and autonomous facility scaling.',
  },
  {
    id: 'finance',
    name: 'Finance',
    description: 'Optimize corporate treasury yields, credit limits, dividend payouts, and tax efficiency.',
  },
  {
    id: 'ai',
    name: 'AI',
    description: 'Deploy predictive pricing, neural analytics, and R&D throughput accelerators.',
  },
  {
    id: 'manufacturing',
    name: 'Manufacturing',
    description: 'Reduce industrial unit expenses and raise production output across operating hubs.',
  },
  {
    id: 'marketing',
    name: 'Marketing',
    description: 'Drive brand conversion, manual click value, and consumer demand across regions.',
  },
  {
    id: 'global_ops',
    name: 'Global Operations',
    description: 'Lower cross-border expansion costs, international branch overhead, and regional taxes.',
  },
] as const;

export const RESEARCH_NODES: readonly ResearchNodeDefinition[] = [
  // Automation
  {
    id: 'auto_1',
    branchId: 'automation',
    tier: 1,
    name: 'Workflow Scripting',
    description: 'Standardize repetitive billing, scheduling, and inventory replenishment.',
    effectSummary: '+15% business revenue, -5% operating costs',
    prerequisiteIds: [],
    rpCost: 25,
    cashCost: 5_000,
    effects: {
      revenueMultiplier: 1.15,
      operatingCostReduction: 0.05,
    },
  },
  {
    id: 'auto_2',
    branchId: 'automation',
    tier: 2,
    name: 'Robotic Logistics',
    description: 'Automated dispatch and warehouse routing amplify supervisory managers.',
    effectSummary: '+25% business revenue, -8% operating costs, +10% manager output',
    prerequisiteIds: ['auto_1'],
    rpCost: 90,
    cashCost: 35_000,
    effects: {
      revenueMultiplier: 1.25,
      operatingCostReduction: 0.08,
      managerBonusMultiplier: 1.1,
    },
  },
  {
    id: 'auto_3',
    branchId: 'automation',
    tier: 3,
    name: 'Autonomous Enterprise Grid',
    description: 'Self-optimizing plants and round-the-clock operations sustain peak offline run rates.',
    effectSummary: '+40% business revenue, +15% offline earnings efficiency',
    prerequisiteIds: ['auto_2'],
    rpCost: 280,
    cashCost: 250_000,
    effects: {
      revenueMultiplier: 1.4,
      offlineEfficiencyBonus: 0.15,
    },
  },

  // Finance
  {
    id: 'fin_1',
    branchId: 'finance',
    tier: 1,
    name: 'Treasury Yield Optimization',
    description: 'Sweep idle cash into higher-yield institutional treasury instruments.',
    effectSummary: '+25% bank yield rate, -5% corporate tax burden',
    prerequisiteIds: [],
    rpCost: 25,
    cashCost: 5_000,
    effects: {
      bankYieldMultiplier: 1.25,
      taxRateReduction: 0.05,
    },
  },
  {
    id: 'fin_2',
    branchId: 'finance',
    tier: 2,
    name: 'Tax Shield Structuring',
    description: 'Capital depreciation schedules and structured credit expand debt capacity.',
    effectSummary: '-10% corporate tax burden, +15% borrowing limit',
    prerequisiteIds: ['fin_1'],
    rpCost: 95,
    cashCost: 45_000,
    effects: {
      taxRateReduction: 0.1,
      borrowingLimitBonus: 0.15,
    },
  },
  {
    id: 'fin_3',
    branchId: 'finance',
    tier: 3,
    name: 'Quantitative Dividend Engine',
    description: 'Institutional treasury desks compound capital markets income and bank returns.',
    effectSummary: '+50% bank yield rate, +25% investment dividends',
    prerequisiteIds: ['fin_2'],
    rpCost: 300,
    cashCost: 300_000,
    effects: {
      bankYieldMultiplier: 1.5,
      dividendYieldMultiplier: 1.25,
    },
  },

  // AI
  {
    id: 'ai_1',
    branchId: 'ai',
    tier: 1,
    name: 'Predictive Analytics',
    description: 'Forecast demand spikes while accelerating internal laboratory throughput.',
    effectSummary: '+20% manual click value, +0.5 RP/sec generation',
    prerequisiteIds: [],
    rpCost: 30,
    cashCost: 6_500,
    effects: {
      clickMultiplier: 1.2,
      rpPerSecBonus: 0.5,
    },
  },
  {
    id: 'ai_2',
    branchId: 'ai',
    tier: 2,
    name: 'Neural Decision Agents',
    description: 'Copilot models elevate workforce productivity and automate R&D discovery.',
    effectSummary: '+20% business revenue, +15% workforce productivity, +1.5 RP/sec',
    prerequisiteIds: ['ai_1'],
    rpCost: 110,
    cashCost: 60_000,
    effects: {
      revenueMultiplier: 1.2,
      hrProductivityBonus: 0.15,
      rpPerSecBonus: 1.5,
    },
  },
  {
    id: 'ai_3',
    branchId: 'ai',
    tier: 3,
    name: 'Enterprise Foundation Models',
    description: 'Proprietary intelligence systems compound executive execution and lab speed.',
    effectSummary: '+35% business revenue, +45% manual click value, +4.0 RP/sec',
    prerequisiteIds: ['ai_2'],
    rpCost: 340,
    cashCost: 420_000,
    effects: {
      revenueMultiplier: 1.35,
      clickMultiplier: 1.45,
      rpPerSecBonus: 4.0,
    },
  },

  // Manufacturing
  {
    id: 'mfg_1',
    branchId: 'manufacturing',
    tier: 1,
    name: 'Lean Supply Sourcing',
    description: 'Consolidate vendor contracts to cut unit materials and delivery waste.',
    effectSummary: '-8% all business operating costs',
    prerequisiteIds: [],
    rpCost: 25,
    cashCost: 5_500,
    effects: {
      operatingCostReduction: 0.08,
    },
  },
  {
    id: 'mfg_2',
    branchId: 'manufacturing',
    tier: 2,
    name: 'Precision Assembly Lines',
    description: 'Modular tooling increases throughput while reducing energy overhead.',
    effectSummary: '+22% business revenue, -8% operating costs',
    prerequisiteIds: ['mfg_1'],
    rpCost: 100,
    cashCost: 50_000,
    effects: {
      revenueMultiplier: 1.22,
      operatingCostReduction: 0.08,
    },
  },
  {
    id: 'mfg_3',
    branchId: 'manufacturing',
    tier: 3,
    name: 'Lights-Out Smart Factories',
    description: 'Zero-defect sensor-guided plants scale capacity at industry-leading margins.',
    effectSummary: '+35% business revenue, -10% operating costs',
    prerequisiteIds: ['mfg_2'],
    rpCost: 320,
    cashCost: 360_000,
    effects: {
      revenueMultiplier: 1.35,
      operatingCostReduction: 0.1,
    },
  },

  // Marketing
  {
    id: 'mkt_1',
    branchId: 'marketing',
    tier: 1,
    name: 'Omnichannel Brand Lab',
    description: 'Unify digital attribution and retail storefronts to boost direct deal value.',
    effectSummary: '+15% business revenue, +25% manual click value',
    prerequisiteIds: [],
    rpCost: 20,
    cashCost: 4_500,
    effects: {
      revenueMultiplier: 1.15,
      clickMultiplier: 1.25,
    },
  },
  {
    id: 'mkt_2',
    branchId: 'marketing',
    tier: 2,
    name: 'Behavioral Conversion Suite',
    description: 'Localized pricing and messaging lift domestic and international conversion.',
    effectSummary: '+22% business revenue, +20% global branch demand',
    prerequisiteIds: ['mkt_1'],
    rpCost: 85,
    cashCost: 40_000,
    effects: {
      revenueMultiplier: 1.22,
      globalDemandBonus: 0.2,
    },
  },
  {
    id: 'mkt_3',
    branchId: 'marketing',
    tier: 3,
    name: 'Cultural Category Dominance',
    description: 'Iconic flagship branding secures pricing power and executive deal flow.',
    effectSummary: '+35% business revenue, +30% manual click value',
    prerequisiteIds: ['mkt_2'],
    rpCost: 290,
    cashCost: 280_000,
    effects: {
      revenueMultiplier: 1.35,
      clickMultiplier: 1.3,
    },
  },

  // Global Operations
  {
    id: 'glob_1',
    branchId: 'global_ops',
    tier: 1,
    name: 'Cross-Border Freight Network',
    description: 'Dedicated customs lanes boost international sales and reduce transit overhead.',
    effectSummary: '+15% global branch demand, -8% branch operating costs',
    prerequisiteIds: [],
    rpCost: 30,
    cashCost: 8_000,
    effects: {
      globalDemandBonus: 0.15,
      globalCostReduction: 0.08,
    },
  },
  {
    id: 'glob_2',
    branchId: 'global_ops',
    tier: 2,
    name: 'Regional Compliance Treaties',
    description: 'Bilateral legal frameworks lower market entry costs and foreign tax rates.',
    effectSummary: '-15% international branch tax, -15% license & branch launch costs',
    prerequisiteIds: ['glob_1'],
    rpCost: 105,
    cashCost: 65_000,
    effects: {
      globalTaxReduction: 0.15,
      expansionCostDiscount: 0.15,
    },
  },
  {
    id: 'glob_3',
    branchId: 'global_ops',
    tier: 3,
    name: 'Sovereign Trade Corridors',
    description: 'Multi-continent hub agreements maximize global unit economics across all 20 markets.',
    effectSummary: '+35% global branch demand, -12% branch operating costs',
    prerequisiteIds: ['glob_2'],
    rpCost: 350,
    cashCost: 450_000,
    effects: {
      globalDemandBonus: 0.35,
      globalCostReduction: 0.12,
    },
  },
] as const;

export const RESEARCH_GRANTS: readonly ResearchGrantDefinition[] = [
  {
    id: 'grant_seed',
    name: 'Seed Lab Grant',
    description: 'Commission prototype analysis sprints for immediate Research Points.',
    cashCost: 2_500,
    rpGain: 15,
  },
  {
    id: 'grant_institute',
    name: 'Applied R&D Program',
    description: 'Fund dedicated engineering fellows and lab testbeds.',
    cashCost: 15_000,
    rpGain: 100,
  },
  {
    id: 'grant_endowment',
    name: 'National Innovation Endowment',
    description: 'Sponsor large-scale multi-branch breakthrough initiatives.',
    cashCost: 100_000,
    rpGain: 750,
  },
] as const;

export function getResearchNodeById(nodeId: string): ResearchNodeDefinition | undefined {
  return RESEARCH_NODES.find((n) => n.id === nodeId);
}

export function getResearchGrantById(grantId: string): ResearchGrantDefinition | undefined {
  return RESEARCH_GRANTS.find((g) => g.id === grantId);
}

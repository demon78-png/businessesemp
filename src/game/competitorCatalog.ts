import type {
  CompetitorDifficultyConfig,
  CompetitorDifficultyId,
  CompetitorProfileDefinition,
  PricingStance,
} from '../types/game';

export const MAX_COMPETITOR_ACTIVITY_LOG = 30;
export const MAX_COMPETITOR_RESEARCH_LEVEL = 18;
export const MAX_COMPETITOR_MARKETS = 20;

export const COMPETITOR_DIFFICULTIES: readonly CompetitorDifficultyConfig[] = [
  {
    id: 'casual',
    name: 'Relaxed',
    tagline: 'Entry Competition',
    description:
      'Rivals begin with modest seed capital, expand every 14 seconds, and prioritize steady domestic growth over aggressive acquisitions.',
    startingCapital: 450,
    decisionIntervalSeconds: 14,
    growthMultiplier: 0.72,
    operatingEfficiencyMultiplier: 0.85,
    researchCostMultiplier: 1.25,
    acquisitionThresholdMultiplier: 1.45,
    initialUnitsOffset: 1,
  },
  {
    id: 'standard',
    name: 'Balanced',
    tagline: 'Standard Market Rules',
    description:
      'Independent conglomerates start on comparable footing, act every 10 seconds, and balance expansion, staffing, R&D, and market pricing.',
    startingCapital: 750,
    decisionIntervalSeconds: 10,
    growthMultiplier: 1.0,
    operatingEfficiencyMultiplier: 1.0,
    researchCostMultiplier: 1.0,
    acquisitionThresholdMultiplier: 1.0,
    initialUnitsOffset: 2,
  },
  {
    id: 'challenging',
    name: 'Competitive',
    tagline: 'Disciplined Rivalry',
    description:
      'Well-funded firms reinvest every 8 seconds with higher operational efficiency, active price undercutting, and regular M&A buyouts.',
    startingCapital: 1_500,
    decisionIntervalSeconds: 8,
    growthMultiplier: 1.32,
    operatingEfficiencyMultiplier: 1.15,
    researchCostMultiplier: 0.9,
    acquisitionThresholdMultiplier: 0.85,
    initialUnitsOffset: 3,
  },
  {
    id: 'hard',
    name: 'Ruthless',
    tagline: 'High-Tempo Consolidation',
    description:
      'Aggressive conglomerates act every 6 seconds, fund R&D early, enter global markets swiftly, and pursue strategic sector takeovers.',
    startingCapital: 3_200,
    decisionIntervalSeconds: 6,
    growthMultiplier: 1.72,
    operatingEfficiencyMultiplier: 1.32,
    researchCostMultiplier: 0.78,
    acquisitionThresholdMultiplier: 0.72,
    initialUnitsOffset: 5,
  },
  {
    id: 'tycoon',
    name: 'Apex Tycoon',
    tagline: 'Grandmaster Rivals',
    description:
      'Sovereign-scale competitors operate on rapid 5-second cycles with elite efficiency, fast global rollouts, and relentless buyout pressure.',
    startingCapital: 7_500,
    decisionIntervalSeconds: 5,
    growthMultiplier: 2.25,
    operatingEfficiencyMultiplier: 1.5,
    researchCostMultiplier: 0.65,
    acquisitionThresholdMultiplier: 0.6,
    initialUnitsOffset: 8,
  },
] as const;

export const COMPETITOR_PROFILES: readonly CompetitorProfileDefinition[] = [
  {
    id: 'comp_titan',
    name: 'Titan Industries',
    archetype: 'Heavy Manufacturing & Energy',
    headquarters: 'Detroit, US',
    description:
      'Capital-intensive industrial operator scaling automated factories, power grids, and heavy freight networks.',
    focusIndustries: ['manufacturing', 'energy', 'transportation'],
    accentColor: 'amber',
    baseUnitCost: 22,
    baseRevenuePerUnit: 1.1,
    expansionBias: 1.05,
  },
  {
    id: 'comp_global_corp',
    name: 'Global Corp',
    archetype: 'Multinational Retail & Supply',
    headquarters: 'London, UK',
    description:
      'High-volume consumer distribution group optimizing cross-border retail chains, fulfillment centers, and franchise kitchens.',
    focusIndustries: ['retail', 'transportation', 'food_hospitality'],
    accentColor: 'blue',
    baseUnitCost: 18,
    baseRevenuePerUnit: 0.95,
    expansionBias: 1.1,
  },
  {
    id: 'comp_apex',
    name: 'Apex Holdings',
    archetype: 'Capital & Real Estate',
    headquarters: 'Zurich, CH',
    description:
      'Institutional asset allocator compounding commercial property leases, merchant banking desks, and corporate buyouts.',
    focusIndustries: ['finance', 'real_estate'],
    accentColor: 'emerald',
    baseUnitCost: 26,
    baseRevenuePerUnit: 1.25,
    expansionBias: 0.95,
  },
  {
    id: 'comp_vertex',
    name: 'Vertex Group',
    archetype: 'Deep Tech & AI Labs',
    headquarters: 'San Jose, US',
    description:
      'R&D-driven software and automation syndicate compounding patent throughput and cloud infrastructure margins.',
    focusIndustries: ['technology', 'healthcare'],
    accentColor: 'violet',
    baseUnitCost: 24,
    baseRevenuePerUnit: 1.18,
    expansionBias: 1.0,
  },
  {
    id: 'comp_meridian',
    name: 'Meridian Ventures',
    archetype: 'Hospitality & Media',
    headquarters: 'Singapore, SG',
    description:
      'Fast-moving lifestyle and entertainment collective competing aggressively on promotional pricing and regional footfall.',
    focusIndustries: ['food_hospitality', 'entertainment', 'retail'],
    accentColor: 'cyan',
    baseUnitCost: 16,
    baseRevenuePerUnit: 0.88,
    expansionBias: 1.12,
  },
  {
    id: 'comp_nova',
    name: 'Nova BioPower',
    archetype: 'Healthcare & Clean Grids',
    headquarters: 'Munich, DE',
    description:
      'Regulated infrastructure and diagnostics leader combining clinical networks with utility-scale renewable plants.',
    focusIndustries: ['healthcare', 'energy', 'technology'],
    accentColor: 'rose',
    baseUnitCost: 23,
    baseRevenuePerUnit: 1.12,
    expansionBias: 0.98,
  },
] as const;

export const ACQUISITION_TARGET_COMPANIES: readonly string[] = [
  'Northstar Freight Systems',
  'Solstice Cloud Foundry',
  'Crestline Retail Supply',
  'Harborview Cold Chain',
  'Vanguard Precision Tooling',
  'Cobalt BioDiagnostics',
  'Helios Microgrid Corp',
  'Silveroak Commercial REIT',
  'Boreal Semiconductor Lab',
  'Clearwater Hospitality Group',
  'Aether Telemetry Systems',
  'Redwood Automated Warehousing',
  'Cascadia Pharma Packaging',
  'Keystone Merchant Credit',
  'Atlas Autonomous Fleets',
  'Summit Clean Hydrogen',
  'Monarch Media Studios',
  'Orbital Edge Compute',
] as const;

export const PRICING_STANCE_CONFIG: Record<
  PricingStance,
  {
    label: string;
    marginMultiplier: number;
    shareWeightMultiplier: number;
    summary: string;
  }
> = {
  discount: {
    label: 'Aggressive Discount',
    marginMultiplier: 0.9,
    shareWeightMultiplier: 1.18,
    summary: '-10% unit revenue margin · +18% market share capture power',
  },
  balanced: {
    label: 'Balanced Market',
    marginMultiplier: 1.0,
    shareWeightMultiplier: 1.0,
    summary: 'Standard 1.00x pricing · Balanced margin & market share defense',
  },
  premium: {
    label: 'Premium Margin',
    marginMultiplier: 1.1,
    shareWeightMultiplier: 0.88,
    summary: '+10% unit revenue margin · -12% market share capture power',
  },
};

export function getCompetitorDifficultyConfig(
  id: CompetitorDifficultyId
): CompetitorDifficultyConfig {
  return (
    COMPETITOR_DIFFICULTIES.find((d) => d.id === id) ?? COMPETITOR_DIFFICULTIES[1]
  );
}

export function getCompetitorProfileById(
  id: string
): CompetitorProfileDefinition | undefined {
  return COMPETITOR_PROFILES.find((p) => p.id === id);
}

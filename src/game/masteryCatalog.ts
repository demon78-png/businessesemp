import type { MasteryTierDefinition, MasteryTierId } from '../types/game';

export const LEGACY_SEAL_BONUS_PCT = 5;

export const MASTERY_TIERS: readonly MasteryTierDefinition[] = [
  {
    id: 'tier_market_contender',
    order: 1,
    name: 'Market Contender',
    title: 'Global Standing Leader',
    description:
      'Overtake all AI conglomerates for #1 in Global Standings or build a $10M Net Worth empire.',
    sealsReward: 1,
    xpReward: 500,
    rpReward: 50,
  },
  {
    id: 'tier_global_hegemon',
    order: 2,
    name: 'Global Hegemon',
    title: 'Multinational Trade Network',
    description:
      'Unlock all 20 international markets and operate at least 10 active global branches.',
    sealsReward: 1,
    xpReward: 1_200,
    rpReward: 120,
  },
  {
    id: 'tier_industrial_sovereign',
    order: 3,
    name: 'Industrial Sovereign',
    title: 'Executive & R&D Dominance',
    description:
      'Unlock 12+ R&D tech nodes, staff all 5 C-Suite roles (CEO, CFO, COO, CTO, CMO), and reach Rank 8+.',
    sealsReward: 1,
    xpReward: 2_500,
    rpReward: 250,
  },
  {
    id: 'tier_supreme_conglomerate',
    order: 4,
    name: 'Supreme Conglomerate',
    title: 'Apex Global Monopoly Victory',
    description:
      'Acquire at least 1 rival conglomerate via M&A, hold 35%+ global market share, and reach $50M+ Net Worth or 3+ Prestige Points.',
    sealsReward: 2,
    xpReward: 5_000,
    rpReward: 500,
  },
] as const;

export function getMasteryTierById(id: MasteryTierId | string): MasteryTierDefinition | undefined {
  return MASTERY_TIERS.find((t) => t.id === id);
}

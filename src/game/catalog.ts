import { ALL_BUSINESSES, INDUSTRIES } from './businessesData';
import type {
  BusinessDefinition,
  ManagerDefinition,
  UpgradeDefinition,
} from '../types/game';

export const PRESTIGE_THRESHOLD = 1_000_000;
export const PRESTIGE_BONUS_PER_POINT = 0.25;
export const MAX_OFFLINE_SECONDS = 8 * 3600;
export const MIN_OFFLINE_SECONDS = 5;
export const BASE_OFFLINE_EFFICIENCY = 0.5;
export const MAX_MANAGER_OFFLINE_BONUS = 0.25;
export const MAX_BUSINESS_LEVEL = 25;
export const MAX_BUSINESS_EXPANSION = 10;
export const MAX_BUSINESS_STAFF = 20;
export const BUSINESS_SALE_REFUND_RATE = 0.6;

export { ALL_BUSINESSES, INDUSTRIES };

export const ORIGINAL_BUSINESS_IDS = [
  'lemonade',
  'newspaper',
  'car_wash',
  'pizza_shop',
  'coffee_chain',
  'tech_startup',
  'real_estate',
  'film_studio',
  'energy_corp',
] as const;

export const ORIGINAL_BUSINESSES: readonly BusinessDefinition[] = ALL_BUSINESSES.filter(
  (b) => b.legacyIndex !== undefined
).sort((a, b) => (a.legacyIndex ?? 0) - (b.legacyIndex ?? 0));

export const ORIGINAL_UPGRADES: readonly UpgradeDefinition[] = [
  {
    id: 'click_ergonomic',
    name: 'Executive Ledger',
    description: 'Adds +$4 base cash per manual click.',
    kind: 'click_flat',
    cost: 50,
    value: 4,
  },
  {
    id: 'lemonade_syrup',
    name: 'Organic Citrus Supply',
    description: 'Doubles Lemonade Stand revenue (2x).',
    kind: 'business_multiplier',
    cost: 250,
    value: 2,
    targetBusinessId: 'lemonade',
    requiredBusinessId: 'lemonade',
    requiredBusinessOwned: 1,
  },
  {
    id: 'click_double',
    name: 'High-Speed Terminal',
    description: 'Doubles all manual click earnings (2x).',
    kind: 'click_multiplier',
    cost: 600,
    value: 2,
  },
  {
    id: 'newspaper_digital',
    name: 'Morning Bundle Subscriptions',
    description: 'Doubles Newspaper Route revenue (2x).',
    kind: 'business_multiplier',
    cost: 1_800,
    value: 2,
    targetBusinessId: 'newspaper',
    requiredBusinessId: 'newspaper',
    requiredBusinessOwned: 1,
  },
  {
    id: 'global_branding',
    name: 'Unified Brand Identity',
    description: 'Increases all business income by +25% (1.25x).',
    kind: 'global_multiplier',
    cost: 7_500,
    value: 1.25,
  },
  {
    id: 'car_wash_ceramic',
    name: 'Ceramic Sealant Line',
    description: 'Doubles Car Wash revenue (2x).',
    kind: 'business_multiplier',
    cost: 18_000,
    value: 2,
    targetBusinessId: 'car_wash',
    requiredBusinessId: 'car_wash',
    requiredBusinessOwned: 1,
  },
  {
    id: 'click_synergy',
    name: 'Algorithmic Brokerage',
    description: 'Adds 2% of total passive income/sec to every manual click.',
    kind: 'click_income_pct',
    cost: 45_000,
    value: 0.02,
  },
  {
    id: 'pizza_fleet',
    name: 'Express Delivery Fleet',
    description: 'Doubles Pizza Shop revenue (2x).',
    kind: 'business_multiplier',
    cost: 150_000,
    value: 2,
    targetBusinessId: 'pizza_shop',
    requiredBusinessId: 'pizza_shop',
    requiredBusinessOwned: 1,
  },
  {
    id: 'global_logistics',
    name: 'Supply Chain Optimization',
    description: 'Increases all business income by +50% (1.5x).',
    kind: 'global_multiplier',
    cost: 500_000,
    value: 1.5,
  },
  {
    id: 'coffee_roastery',
    name: 'Direct-Trade Roasteries',
    description: 'Doubles Coffee Chain revenue (2x).',
    kind: 'business_multiplier',
    cost: 1_600_000,
    value: 2,
    targetBusinessId: 'coffee_chain',
    requiredBusinessId: 'coffee_chain',
    requiredBusinessOwned: 1,
  },
  {
    id: 'tech_cloud',
    name: 'Enterprise SLA Contracts',
    description: 'Doubles Tech Company revenue (2x).',
    kind: 'business_multiplier',
    cost: 18_000_000,
    value: 2,
    targetBusinessId: 'tech_startup',
    requiredBusinessId: 'tech_startup',
    requiredBusinessOwned: 1,
  },
  {
    id: 'global_holding',
    name: 'Global Holding Charter',
    description: 'Doubles all business income across the empire (2x).',
    kind: 'global_multiplier',
    cost: 75_000_000,
    value: 2,
  },
] as const;

export const ORIGINAL_MANAGERS: readonly ManagerDefinition[] = [
  {
    id: 'mgr_lemonade',
    name: 'Maya Lin',
    role: 'Stand Operations Lead',
    businessId: 'lemonade',
    cost: 150,
    incomeMultiplier: 1.5,
    offlineBonus: 0.025,
    description: 'Boosts Lemonade Stand output by +50% and raises offline earnings efficiency.',
  },
  {
    id: 'mgr_newspaper',
    name: 'Arthur Pendelton',
    role: 'Circulation Supervisor',
    businessId: 'newspaper',
    cost: 1_200,
    incomeMultiplier: 1.5,
    offlineBonus: 0.025,
    description: 'Boosts Newspaper Route output by +50% and raises offline earnings efficiency.',
  },
  {
    id: 'mgr_car_wash',
    name: 'Elena Rostova',
    role: 'Fleet & Bay Manager',
    businessId: 'car_wash',
    cost: 11_000,
    incomeMultiplier: 1.5,
    offlineBonus: 0.025,
    description: 'Boosts Car Wash output by +50% and raises offline earnings efficiency.',
  },
  {
    id: 'mgr_pizza_shop',
    name: 'Marco Bellini',
    role: 'Kitchen & Delivery Director',
    businessId: 'pizza_shop',
    cost: 120_000,
    incomeMultiplier: 1.5,
    offlineBonus: 0.025,
    description: 'Boosts Pizza Shop output by +50% and raises offline earnings efficiency.',
  },
  {
    id: 'mgr_coffee_chain',
    name: 'Nadia Okafor',
    role: 'Regional Retail Director',
    businessId: 'coffee_chain',
    cost: 1_300_000,
    incomeMultiplier: 1.5,
    offlineBonus: 0.025,
    description: 'Boosts Coffee Chain output by +50% and raises offline earnings efficiency.',
  },
  {
    id: 'mgr_tech_startup',
    name: 'Devon Vance',
    role: 'VP of Cloud Operations',
    businessId: 'tech_startup',
    cost: 14_000_000,
    incomeMultiplier: 1.5,
    offlineBonus: 0.03,
    description: 'Boosts Tech Company output by +50% and raises offline earnings efficiency.',
  },
  {
    id: 'mgr_real_estate',
    name: 'Claire Sterling',
    role: 'Managing Partner',
    businessId: 'real_estate',
    cost: 180_000_000,
    incomeMultiplier: 1.5,
    offlineBonus: 0.03,
    description: 'Boosts Real Estate Group output by +50% and raises offline earnings efficiency.',
  },
  {
    id: 'mgr_film_studio',
    name: 'Julian Vance-Kerr',
    role: 'Executive Producer',
    businessId: 'film_studio',
    cost: 2_200_000_000,
    incomeMultiplier: 1.5,
    offlineBonus: 0.03,
    description: 'Boosts Movie Studio output by +50% and raises offline earnings efficiency.',
  },
  {
    id: 'mgr_energy_corp',
    name: 'Dr. Henrik Lindqvist',
    role: 'Grid Operations Chief',
    businessId: 'energy_corp',
    cost: 30_000_000_000,
    incomeMultiplier: 1.5,
    offlineBonus: 0.035,
    description: 'Boosts Energy Conglomerate output by +50% and raises offline earnings efficiency.',
  },
] as const;

const BUSINESS_BY_ID = new Map<string, BusinessDefinition>(
  ALL_BUSINESSES.map((b) => [b.id, b])
);

export function getBusinessById(businessId: string): BusinessDefinition | undefined {
  return BUSINESS_BY_ID.get(businessId);
}

export function getUpgradeById(upgradeId: string): UpgradeDefinition | undefined {
  return ORIGINAL_UPGRADES.find((u) => u.id === upgradeId);
}

export function getManagerById(managerId: string): ManagerDefinition | undefined {
  return ORIGINAL_MANAGERS.find((m) => m.id === managerId);
}

export function getManagerForBusiness(businessId: string): ManagerDefinition | undefined {
  return ORIGINAL_MANAGERS.find((m) => m.businessId === businessId);
}

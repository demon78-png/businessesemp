import { ALL_BUSINESSES } from '../../game/catalog';
import {
  calculateBulkCost,
  calculateBusinessAssetsValue,
  calculateBusinessIncomePerSec,
  calculateTotalIncomePerSec,
  isBusinessUnlocked,
} from '../../game/formulas';
import type { BusinessDefinition, GameState, IndustryId } from '../../types/game';

export type BusinessStatusFilter = 'all' | 'owned' | 'unlocked' | 'locked';
export type BusinessSortOption = 'catalog' | 'profit_desc' | 'cost_asc' | 'cost_desc' | 'owned_desc';

export interface BusinessPortfolioSummary {
  totalCatalogCount: number;
  activeLines: number;
  ownedUnits: number;
  portfolioValue: number;
  passiveNetPerSec: number;
  unlockedCount: number;
}

export function computeBusinessPortfolioSummary(state: GameState): BusinessPortfolioSummary {
  let activeLines = 0;
  let ownedUnits = 0;
  for (const b of Object.values(state.businesses)) {
    if (b.owned > 0) {
      activeLines += 1;
      ownedUnits += b.owned;
    }
  }

  let unlockedCount = 0;
  for (const biz of ALL_BUSINESSES) {
    if (isBusinessUnlocked(biz, state)) unlockedCount += 1;
  }

  return {
    totalCatalogCount: ALL_BUSINESSES.length,
    activeLines,
    ownedUnits,
    portfolioValue: calculateBusinessAssetsValue(state),
    passiveNetPerSec: calculateTotalIncomePerSec(state),
    unlockedCount,
  };
}

export interface FilterAndSortOptions {
  industryFilter: IndustryId | 'all';
  statusFilter: BusinessStatusFilter;
  searchQuery: string;
  sortBy: BusinessSortOption;
}

export function filterAndSortBusinesses(
  businesses: readonly BusinessDefinition[],
  state: GameState,
  options: FilterAndSortOptions
): BusinessDefinition[] {
  const query = options.searchQuery.trim().toLowerCase();

  const filtered = businesses.filter((biz) => {
    if (options.industryFilter !== 'all' && biz.industryId !== options.industryFilter) {
      return false;
    }
    const owned = state.businesses[biz.id]?.owned ?? 0;
    const unlocked = isBusinessUnlocked(biz, state);
    if (options.statusFilter === 'owned' && owned <= 0) return false;
    if (options.statusFilter === 'unlocked' && !unlocked) return false;
    if (options.statusFilter === 'locked' && unlocked) return false;
    if (
      query &&
      !biz.name.toLowerCase().includes(query) &&
      !biz.industry.toLowerCase().includes(query) &&
      !biz.description.toLowerCase().includes(query)
    ) {
      return false;
    }
    return true;
  });

  if (options.sortBy === 'catalog') {
    return filtered;
  }

  return [...filtered].sort((a, b) => {
    const ownedA = state.businesses[a.id]?.owned ?? 0;
    const ownedB = state.businesses[b.id]?.owned ?? 0;

    switch (options.sortBy) {
      case 'profit_desc': {
        const netA =
          ownedA > 0
            ? calculateBusinessIncomePerSec(a, state)
            : a.baseGrossRevenuePerSec - a.baseOperatingCostPerSec;
        const netB =
          ownedB > 0
            ? calculateBusinessIncomePerSec(b, state)
            : b.baseGrossRevenuePerSec - b.baseOperatingCostPerSec;
        return netB - netA;
      }
      case 'cost_asc': {
        const costA = calculateBulkCost(a.baseCost, a.costGrowthRate, ownedA, 1);
        const costB = calculateBulkCost(b.baseCost, b.costGrowthRate, ownedB, 1);
        return costA - costB;
      }
      case 'cost_desc': {
        const costA = calculateBulkCost(a.baseCost, a.costGrowthRate, ownedA, 1);
        const costB = calculateBulkCost(b.baseCost, b.costGrowthRate, ownedB, 1);
        return costB - costA;
      }
      case 'owned_desc': {
        if (ownedB !== ownedA) return ownedB - ownedA;
        return a.baseCost - b.baseCost;
      }
      default:
        return 0;
    }
  });
}

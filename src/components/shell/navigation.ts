import type { TabId } from '../../types/game';

export interface NavItemConfig {
  id: TabId;
  label: string;
  mobileLabel: string;
  description: string;
  section: 'core' | 'operations' | 'meta';
}

/**
 * Complete desktop sidebar destination catalog.
 * Preserves every existing TabId and maps UI labels into Business Empire 2.0 structure.
 */
export const DESKTOP_NAV_ITEMS: readonly NavItemConfig[] = [
  {
    id: 'empire',
    label: 'Dashboard',
    mobileLabel: 'Home',
    description: 'Empire valuation, cash flow & click-to-earn',
    section: 'core',
  },
  {
    id: 'businesses',
    label: 'Businesses',
    mobileLabel: 'Business',
    description: 'Acquire, scale & manage business units',
    section: 'core',
  },
  {
    id: 'managers',
    label: 'Employees',
    mobileLabel: 'Employees',
    description: 'Workforce roster, recruitment & managers',
    section: 'operations',
  },
  {
    id: 'finance',
    label: 'Finance',
    mobileLabel: 'Finance',
    description: 'Treasury, banking, investments & ledger',
    section: 'core',
  },
  {
    id: 'global',
    label: 'Global Markets',
    mobileLabel: 'Global',
    description: 'International market licenses & branches',
    section: 'operations',
  },
  {
    id: 'competitors',
    label: 'Competition',
    mobileLabel: 'Competition',
    description: 'Market share, rivals & M&A buyouts',
    section: 'core',
  },
  {
    id: 'multiplayer',
    label: 'Multiplayer',
    mobileLabel: 'Multiplayer',
    description: 'Cloud account, alliances & live rankings',
    section: 'operations',
  },
  {
    id: 'research',
    label: 'Research',
    mobileLabel: 'Research',
    description: 'R&D technology tree & innovation grants',
    section: 'operations',
  },
  {
    id: 'upgrades',
    label: 'Upgrades',
    mobileLabel: 'Upgrades',
    description: 'Corporate & click efficiency multipliers',
    section: 'operations',
  },
  {
    id: 'prestige',
    label: 'Progression',
    mobileLabel: 'Progression',
    description: 'Prestige, mastery seals & achievements',
    section: 'meta',
  },
  {
    id: 'stats',
    label: 'Statistics',
    mobileLabel: 'Statistics',
    description: 'Revenue mix & historical analytics',
    section: 'meta',
  },
  {
    id: 'settings',
    label: 'Settings',
    mobileLabel: 'Settings',
    description: 'Cloud sync, save backup, audio & PWA',
    section: 'meta',
  },
];

/**
 * Primary mobile bottom tabs (plus 'More' as the 5th slot).
 */
export const MOBILE_PRIMARY_TAB_IDS: readonly TabId[] = [
  'empire',
  'businesses',
  'finance',
  'competitors',
];

const MOBILE_PRIMARY_SET = new Set<TabId>(MOBILE_PRIMARY_TAB_IDS);

export const MOBILE_MORE_ITEMS: readonly NavItemConfig[] = DESKTOP_NAV_ITEMS.filter(
  (item) => !MOBILE_PRIMARY_SET.has(item.id)
);

export function getNavItemById(tabId: TabId): NavItemConfig {
  return DESKTOP_NAV_ITEMS.find((item) => item.id === tabId) ?? DESKTOP_NAV_ITEMS[0];
}

export function isMobileMoreTabActive(tabId: TabId): boolean {
  return !MOBILE_PRIMARY_SET.has(tabId);
}

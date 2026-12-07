import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DESKTOP_NAV_ITEMS,
  MOBILE_MORE_ITEMS,
  MOBILE_PRIMARY_TAB_IDS,
  getNavItemById,
  isMobileMoreTabActive,
} from './navigation';
import type { TabId } from '../../types/game';

const ALL_EXPECTED_TAB_IDS: readonly TabId[] = [
  'empire',
  'businesses',
  'finance',
  'upgrades',
  'managers',
  'global',
  'research',
  'competitors',
  'multiplayer',
  'stats',
  'prestige',
  'settings',
];

test('desktop navigation includes all 12 unique TabIds with zero duplicates', () => {
  const ids = DESKTOP_NAV_ITEMS.map((item) => item.id);
  assert.equal(ids.length, ALL_EXPECTED_TAB_IDS.length);
  assert.equal(new Set(ids).size, ALL_EXPECTED_TAB_IDS.length);
  for (const id of ALL_EXPECTED_TAB_IDS) {
    assert.ok(ids.includes(id), `Expected desktop nav to include ${id}`);
  }
});

test('mobile bottom bar has 4 direct primary routes plus 8 remaining routes in More drawer', () => {
  assert.deepEqual([...MOBILE_PRIMARY_TAB_IDS], ['empire', 'businesses', 'finance', 'competitors']);
  const moreIds = MOBILE_MORE_ITEMS.map((item) => item.id);
  assert.equal(moreIds.length, 8);
  const combined = new Set([...MOBILE_PRIMARY_TAB_IDS, ...moreIds]);
  assert.equal(combined.size, ALL_EXPECTED_TAB_IDS.length);
  for (const id of ALL_EXPECTED_TAB_IDS) {
    assert.ok(combined.has(id), `Expected mobile shell to expose ${id}`);
  }
});

test('isMobileMoreTabActive reflects non-primary mobile destinations', () => {
  assert.equal(isMobileMoreTabActive('empire'), false);
  assert.equal(isMobileMoreTabActive('businesses'), false);
  assert.equal(isMobileMoreTabActive('finance'), false);
  assert.equal(isMobileMoreTabActive('competitors'), false);

  assert.equal(isMobileMoreTabActive('managers'), true);
  assert.equal(isMobileMoreTabActive('global'), true);
  assert.equal(isMobileMoreTabActive('multiplayer'), true);
  assert.equal(isMobileMoreTabActive('research'), true);
  assert.equal(isMobileMoreTabActive('upgrades'), true);
  assert.equal(isMobileMoreTabActive('prestige'), true);
  assert.equal(isMobileMoreTabActive('stats'), true);
  assert.equal(isMobileMoreTabActive('settings'), true);
});

test('getNavItemById resolves labels for every TabId', () => {
  assert.equal(getNavItemById('empire').label, 'Dashboard');
  assert.equal(getNavItemById('empire').mobileLabel, 'Home');
  assert.equal(getNavItemById('businesses').mobileLabel, 'Business');
  assert.equal(getNavItemById('managers').label, 'Employees');
  assert.equal(getNavItemById('prestige').label, 'Progression');
});

import { expect, test, type Page } from '@playwright/test';

const DESKTOP_VIEWPORTS = [
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const;

const MOBILE_VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
] as const;

const ALL_PRIMARY_TABS = [
  { id: 'empire', heading: /\$/i },
  { id: 'businesses', heading: /Businesses/i },
  { id: 'finance', heading: /Corporate Finance/i },
  { id: 'upgrades', heading: /Upgrades/i },
  { id: 'managers', heading: /Employees & Management/i },
  { id: 'global', heading: /Global Expansion & Markets/i },
  { id: 'research', heading: /Research & Development/i },
  { id: 'competitors', heading: /AI Competitors & M&A/i },
  { id: 'multiplayer', heading: /Cloud Profile & Multiplayer/i },
  { id: 'stats', heading: /Executive Analytics/i },
  { id: 'prestige', heading: /Progression & Prestige/i },
  { id: 'settings', heading: /Settings/i },
] as const;

function attachRuntimeErrorCollector(page: Page) {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  return {
    assertNoErrors() {
      expect(pageErrors, `Uncaught page errors: ${pageErrors.join(' | ')}`).toEqual([]);
      expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
    },
  };
}

async function waitForViewSettled(page: Page) {
  await expect(page.locator('#root')).not.toBeEmpty();
  await page.waitForFunction(
    () => !document.querySelector('[data-testid="main-scroll-container"] .animate-pulse'),
    undefined,
    { timeout: 10_000 }
  );
}

async function getOwnedCount(page: Page, businessId: string): Promise<number> {
  const text = await page.getByTestId(`business-card-${businessId}`).textContent();
  const match = text?.match(/Owned\s+(\d+)/i);
  return match ? Number(match[1]) : 0;
}

async function seedIsolatedFixture(
  page: Page,
  overrides: {
    cash?: number;
    lifetimeEarnings?: number;
    ownedLemonade?: number;
  } = {}
) {
  await page.addInitScript((opts) => {
    // Only seed when key is absent so reload persistence tests preserve saved updates
    if (window.localStorage.getItem('business_empire_v2')) {
      return;
    }
    const now = Date.now();
    const cash = opts.cash ?? 25_000;
    const lifetimeEarnings = opts.lifetimeEarnings ?? Math.max(cash, 25_000);
    const ownedLemonade = opts.ownedLemonade ?? 0;
    const fixture = {
      version: 2,
      cash,
      runEarnings: lifetimeEarnings,
      lifetimeEarnings,
      totalClicks: 25,
      playTimeSeconds: 60,
      prestigePoints: 0,
      prestigeCount: 0,
      businesses:
        ownedLemonade > 0
          ? {
              lemonade: {
                businessId: 'lemonade',
                owned: ownedLemonade,
                level: 1,
                expansionLevel: 0,
                reputation: 50,
                assignedStaff: 0,
                isShutdown: false,
                upgrades: {},
                totalInvested: 100,
              },
            }
          : {},
      upgrades: {},
      managers: {},
      createdAt: now - 60_000,
      lastSavedAt: now,
      lastOfflineClaimAt: now,
    };
    window.localStorage.setItem('business_empire_v2', JSON.stringify(fixture));
  }, overrides);
}

test.describe('Phase 4 Desktop Browser Verification', () => {
  for (const vp of DESKTOP_VIEWPORTS) {
    test(`desktop layout, navigation, scrolling, charts, and dialogs pass at ${vp.width}x${vp.height}`, async ({
      browser,
    }) => {
      const context = await browser.newContext({ viewport: vp });
      const page = await context.newPage();
      const errors = attachRuntimeErrorCollector(page);
      await seedIsolatedFixture(page, { cash: 50_000, ownedLemonade: 5 });

      await page.goto('/');
      await waitForViewSettled(page);

      const sidebar = page.getByTestId('desktop-sidebar');
      await expect(sidebar).toBeVisible();
      const initialSidebarBox = await sidebar.boundingBox();
      expect(initialSidebarBox).not.toBeNull();
      expect(initialSidebarBox!.y).toBe(0);

      // Walk through all 12 primary tabs via DesktopSidebar
      for (const tab of ALL_PRIMARY_TABS) {
        const navBtn = page.getByTestId(`nav-${tab.id}`);
        await navBtn.click();
        await waitForViewSettled(page);
        await expect(navBtn).toHaveAttribute('aria-current', 'page');
        await expect(page.getByRole('heading', { level: 1 })).toContainText(tab.heading);

        // Verify no major horizontal overflow on desktop
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth
        );
        expect(overflow, `Horizontal overflow on ${tab.id} at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(1);
      }

      // Verify Stats charts load cleanly
      await page.getByTestId('nav-stats').click();
      await waitForViewSettled(page);
      await expect(page.getByTestId('stats-grid')).toBeVisible();
      const chartBox = await page
        .locator('[data-testid="main-scroll-container"] svg.recharts-surface')
        .first()
        .boundingBox();
      expect(chartBox, 'Recharts SVG should render with non-zero size').not.toBeNull();
      expect(chartBox!.width).toBeGreaterThan(80);
      expect(chartBox!.height).toBeGreaterThan(80);

      // Verify main-scroll-container scrolls independently while sidebar stays stationary
      const scrollCheck = await page.evaluate(() => {
        const scroller = document.querySelector('[data-testid="main-scroll-container"]') as HTMLElement | null;
        if (!scroller) return null;
        scroller.scrollTop = 260;
        const sidebarEl = document.querySelector('[data-testid="desktop-sidebar"]') as HTMLElement | null;
        return {
          scrollHeight: scroller.scrollHeight,
          clientHeight: scroller.clientHeight,
          scrollTop: scroller.scrollTop,
          sidebarTop: sidebarEl ? sidebarEl.getBoundingClientRect().top : -1,
        };
      });
      expect(scrollCheck).not.toBeNull();
      expect(scrollCheck!.scrollHeight).toBeGreaterThan(scrollCheck!.clientHeight);
      expect(scrollCheck!.scrollTop).toBeGreaterThan(0);
      expect(scrollCheck!.sidebarTop).toBe(0);

      // Verify Business Management Dialog opens and closes cleanly
      await page.getByTestId('nav-businesses').click();
      await waitForViewSettled(page);
      await page.getByTestId('manage-lemonade').click();
      const manageDialog = page.getByRole('dialog');
      await expect(manageDialog).toBeVisible();
      await page.getByRole('button', { name: 'Close management panel' }).click();
      await expect(manageDialog).toBeHidden();

      errors.assertNoErrors();
      await context.close();
    });
  }
});

test.describe('Phase 4 Mobile Browser Verification', () => {
  for (const vp of MOBILE_VIEWPORTS) {
    test(`mobile nav, More drawer, sub-tabs, charts, dialogs, and touch interactions pass at ${vp.width}x${vp.height}`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: vp,
        hasTouch: true,
        isMobile: true,
      });
      const page = await context.newPage();
      const errors = attachRuntimeErrorCollector(page);
      await seedIsolatedFixture(page, { cash: 50_000, ownedLemonade: 4 });

      await page.goto('/');
      await waitForViewSettled(page);

      // Desktop sidebar must stay hidden on mobile
      await expect(page.getByTestId('desktop-sidebar')).toBeHidden();
      await expect(page.getByTestId('mobile-nav-businesses')).toBeVisible();

      // Primary bottom bar tab switch + touch tap + Hold-to-Buy release
      await page.getByTestId('mobile-nav-businesses').tap();
      await waitForViewSettled(page);
      const buyLemonade = page.getByTestId('buy-lemonade');
      await expect(buyLemonade).toBeVisible();

      const ownedBeforeTap = await getOwnedCount(page, 'lemonade');
      await buyLemonade.tap();
      await expect.poll(() => getOwnedCount(page, 'lemonade')).toBe(ownedBeforeTap + 1);

      // Hold-to-Buy repeats while held and stops on release
      const box = await buyLemonade.boundingBox();
      expect(box).not.toBeNull();
      await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(650);
      await page.mouse.up();
      const ownedAfterRelease = await getOwnedCount(page, 'lemonade');
      expect(ownedAfterRelease).toBeGreaterThan(ownedBeforeTap + 1);
      await page.waitForTimeout(300);
      expect(await getOwnedCount(page, 'lemonade')).toBe(ownedAfterRelease);

      // Primary mobile bottom tab for Competitors + sub-tabs
      await page.getByTestId('mobile-nav-competitors').tap();
      await waitForViewSettled(page);
      await expect(page.getByRole('heading', { level: 1 })).toContainText(/AI Competitors & M&A/i);
      await page.getByTestId('competitors-tab-ma').tap();
      await expect(page.getByTestId('competitors-ma-desk')).toBeVisible();

      // Finance primary bottom tab + sub-tabs
      await page.getByTestId('mobile-nav-finance').tap();
      await waitForViewSettled(page);
      await page.getByTestId('finance-tab-banking').tap();
      await expect(page.getByTestId('bank-amount-input')).toBeVisible();

      // More drawer opens, Escape closes, and reopening routes to Stats (drawer item)
      await page.getByTestId('mobile-nav-more').tap();
      await expect(page.getByTestId('mobile-nav-drawer')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('mobile-nav-drawer')).toBeHidden();

      await page.getByTestId('mobile-nav-more').tap();
      await expect(page.getByTestId('mobile-nav-drawer')).toBeVisible();
      await page.getByTestId('mobile-drawer-nav-stats').tap();
      await waitForViewSettled(page);
      await expect(page.getByTestId('mobile-nav-drawer')).toBeHidden();
      await expect(page.getByTestId('stats-grid')).toBeVisible();

      // Stats charts fit inside mobile viewport
      const mobileChartBox = await page
        .locator('[data-testid="main-scroll-container"] svg.recharts-surface')
        .first()
        .boundingBox();
      expect(mobileChartBox).not.toBeNull();
      expect(mobileChartBox!.width).toBeGreaterThan(80);
      expect(mobileChartBox!.width).toBeLessThanOrEqual(vp.width);

      // Dialog fits cleanly inside mobile screen (open Settings via More drawer on <640px screens)
      await page.getByTestId('mobile-nav-more').tap();
      await expect(page.getByTestId('mobile-nav-drawer')).toBeVisible();
      await page.getByTestId('mobile-drawer-nav-settings').tap();
      await waitForViewSettled(page);
      await page.getByTestId('reset-game-button').tap();
      const confirmModal = page.getByRole('dialog', { name: 'Reset Entire Game?' });
      await expect(confirmModal).toBeVisible();
      const dialogContentBox = await confirmModal.locator('> div').boundingBox();
      expect(dialogContentBox).not.toBeNull();
      expect(dialogContentBox!.width).toBeLessThanOrEqual(vp.width);
      expect(dialogContentBox!.height).toBeLessThanOrEqual(vp.height);
      await page.getByTestId('cancel-reset-button').tap();
      await expect(confirmModal).toBeHidden();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflow, `Mobile horizontal overflow at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(1);

      errors.assertNoErrors();
      await context.close();
    });
  }
});

test.describe('Phase 4 Gameplay, Hold-to-Buy, Persistence & Panel Verification', () => {
  test('buying businesses, presets, Hold-to-Buy release stop, insufficient funds, upgrades, save/load, Finance, Competitors, and Settings all work', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = attachRuntimeErrorCollector(page);

    // Seed isolated local fixture with moderate cash so we can buy, hold, and hit insufficient funds
    await seedIsolatedFixture(page, { cash: 1200, lifetimeEarnings: 1200, ownedLemonade: 0 });
    await page.goto('/');
    await waitForViewSettled(page);

    // 1. Navigate to Businesses & verify quantity presets
    await page.getByTestId('nav-businesses').click();
    await waitForViewSettled(page);
    await page.getByTestId('qty-preset-10').click();
    await expect(page.getByTestId('qty-preset-10')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('qty-preset-1').click();
    await expect(page.getByTestId('qty-preset-1')).toHaveAttribute('aria-pressed', 'true');

    // 2. Quick tap buys exactly 1 unit
    const buyBtn = page.getByTestId('buy-lemonade');
    await buyBtn.click();
    await expect.poll(() => getOwnedCount(page, 'lemonade')).toBe(1);

    // 3. Hold to Buy repeats while held and stops immediately on pointer release
    const box = await buyBtn.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(750);
    await page.mouse.up();

    const ownedAfterHold = await getOwnedCount(page, 'lemonade');
    expect(ownedAfterHold).toBeGreaterThan(1);

    // After pointerup, count must NOT continue increasing on its own
    await page.waitForTimeout(350);
    expect(await getOwnedCount(page, 'lemonade')).toBe(ownedAfterHold);

    // 4. Insufficient funds disable purchase & prevent buying
    await page.getByTestId('qty-preset-100').click();
    const btn100 = page.getByTestId('buy-lemonade');
    await expect(btn100).toBeDisabled();
    await page.getByTestId('qty-preset-1').click();

    // 5. Business management modal (level up & close) + Global Upgrades tab
    await page.getByTestId('manage-lemonade').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByTestId('manage-level-up').click();
    await expect(page.getByRole('dialog')).toContainText(/Level 2/);
    await page.getByRole('button', { name: 'Close management panel' }).click();

    await page.getByTestId('nav-upgrades').click();
    await waitForViewSettled(page);
    const clickUpgradeBtn = page.getByTestId('buy-upgrade-click_ergonomic');
    await expect(clickUpgradeBtn).toBeVisible();
    if (await clickUpgradeBtn.isEnabled()) {
      await clickUpgradeBtn.click();
    }

    // 6. Save/Load preserves owned units across reload
    await page.getByTestId('nav-settings').click();
    await waitForViewSettled(page);
    await page.getByRole('button', { name: 'Save Now' }).click();

    await page.reload();
    await waitForViewSettled(page);
    await page.getByTestId('nav-businesses').click();
    await waitForViewSettled(page);
    await expect.poll(() => getOwnedCount(page, 'lemonade')).toBe(ownedAfterHold);

    // 7. Finance panels render
    await page.getByTestId('nav-finance').click();
    await waitForViewSettled(page);
    await page.getByTestId('finance-tab-banking').click();
    await expect(page.getByTestId('bank-amount-input')).toBeVisible();
    await page.getByTestId('finance-tab-investments').click();
    await expect(page.getByTestId('portfolio-value')).toBeVisible();
    await page.getByTestId('finance-tab-ledger').click();
    await expect(page.getByTestId('finance-ledger-table')).toBeVisible();

    // 8. Competitors panels render & allow pricing stance toggle
    await page.getByTestId('nav-competitors').click();
    await waitForViewSettled(page);
    await page.getByTestId('pricing-premium').click();
    await page.getByTestId('competitors-tab-ma').click();
    await expect(page.getByTestId('competitors-ma-desk')).toBeVisible();

    // 9. Settings remain functional (switches & Reset Cancel)
    await page.getByTestId('nav-settings').click();
    await waitForViewSettled(page);
    const soundSwitch = page.getByRole('switch').first();
    const initialChecked = await soundSwitch.getAttribute('aria-checked');
    await soundSwitch.click();
    await expect(soundSwitch).toHaveAttribute(
      'aria-checked',
      initialChecked === 'true' ? 'false' : 'true'
    );
    await page.getByTestId('reset-game-button').click();
    const resetDialog = page.getByRole('dialog', { name: 'Reset Entire Game?' });
    await expect(resetDialog).toBeVisible();
    await page.getByTestId('cancel-reset-button').click();
    await expect(resetDialog).toBeHidden();

    errors.assertNoErrors();
    await context.close();
  });
});

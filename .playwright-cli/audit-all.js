async (page) => {
  const consoleErrors = [];
  const consoleWarnings = [];
  const pageErrors = [];
  const failedRequests = [];
  const firestoreResponses = [];
  let currentStep = 'init';

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
    if (msg.type() === 'warning') consoleWarnings.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('response', (res) => {
    if (res.url().includes('firestore.googleapis.com') || res.url().includes('identitytoolkit')) {
      firestoreResponses.push({ status: res.status(), url: res.url().slice(0, 120) });
    } else if (res.status() >= 400) {
      failedRequests.push({ status: res.status(), url: res.url() });
    }
  });
  page.on('requestfailed', (req) => {
    failedRequests.push({ failure: req.failure()?.errorText || 'failed', url: req.url() });
  });

  const tabs = [
    'empire',
    'businesses',
    'managers',
    'finance',
    'global',
    'competitors',
    'multiplayer',
    'research',
    'upgrades',
    'prestige',
    'stats',
    'settings',
  ];

  try {
    currentStep = 'seed-init';
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('clicker-button').waitFor({ state: 'visible', timeout: 15000 });
    await page.getByTestId('clicker-button').click();
    await page.waitForTimeout(100);

    const save = JSON.parse(await page.evaluate(() => localStorage.getItem('business_empire_v2')));
    save.cash = 1e9;
    save.lifetimeEarnings = 1e9;
    save.runEarnings = 1e9;
    save.lastTickAt = Date.now();
    save.lastSavedAt = Date.now();
    save.businesses.lemonade = {
      owned: 15, level: 3, expansionLevel: 1, assignedEmployeeIds: [], upgrades: {}, isShutdown: false, reputation: 70, totalInvested: 500,
    };
    save.businesses.food_cart = {
      owned: 8, level: 2, expansionLevel: 0, assignedEmployeeIds: [], upgrades: {}, isShutdown: false, reputation: 60, totalInvested: 1200,
    };
    await page.goto('http://localhost:3000/favicon.svg', { waitUntil: 'domcontentloaded' });
    await page.evaluate((j) => localStorage.setItem('business_empire_v2', j), JSON.stringify(save));
    await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('nav-empire').waitFor({ state: 'visible', timeout: 15000 });

    const desktopIssues = [];
    for (const tab of tabs) {
      currentStep = `desktop-tab-${tab}`;
      await page.getByTestId(`nav-${tab}`).click({ timeout: 5000 });
      await page.waitForTimeout(250);
      const info = await page.evaluate(() => ({
        overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        hasErrorBoundary: document.body.innerText.includes('Something went wrong'),
        textLen: document.body.innerText.trim().length,
        bodySnippet: document.body.innerText.trim().slice(0, 140),
      }));
      if (info.overflowPx > 0 || info.hasErrorBoundary || info.textLen < 40) {
        desktopIssues.push({ tab, ...info });
      }
    }

    currentStep = 'desktop-empire-screenshot';
    await page.getByTestId('nav-empire').click({ timeout: 5000 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: '.playwright-cli/r1-empire.png' });

    currentStep = 'subtab-businesses-modal';
    await page.getByTestId('nav-businesses').click({ timeout: 5000 });
    await page.waitForTimeout(150);
    await page.screenshot({ path: '.playwright-cli/r1-businesses.png' });
    const manageBtns = page.locator('[data-testid^="business-card-"] [data-testid^="manage-"]');
    let manageModalOk = false;
    if ((await manageBtns.count()) > 0) {
      await manageBtns.first().click();
      await page.waitForTimeout(150);
      manageModalOk = (await page.locator('[role="dialog"]').count()) > 0;
      await page.screenshot({ path: '.playwright-cli/r2-modal.png' });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);
    }

    currentStep = 'subtab-finance';
    await page.getByTestId('nav-finance').click({ timeout: 5000 });
    await page.waitForTimeout(150);
    await page.getByTestId('finance-tab-banking').click();
    await page.getByTestId('bank-deposit-btn').waitFor({ state: 'visible', timeout: 5000 });
    await page.getByTestId('bank-deposit-btn').click();
    await page.waitForTimeout(150);
    await page.getByTestId('finance-tab-investments').click();
    await page.getByTestId('portfolio-value').waitFor({ state: 'visible', timeout: 5000 });
    await page.getByTestId('finance-tab-ledger').click();
    await page.getByTestId('finance-ledger-table').waitFor({ state: 'visible', timeout: 5000 });

    currentStep = 'subtab-global';
    await page.getByTestId('nav-global').click({ timeout: 5000 });
    await page.waitForTimeout(150);
    const globalTabs = await page.locator('[data-testid^="global-tab-"]').count();

    currentStep = 'subtab-multiplayer';
    await page.getByTestId('nav-multiplayer').click({ timeout: 5000 });
    await page.waitForTimeout(150);
    await page.screenshot({ path: '.playwright-cli/r2-multiplayer.png' });
    for (const sub of ['overview', 'leaderboard', 'alliances', 'social', 'account']) {
      await page.getByTestId(`mp-tab-${sub}`).click({ timeout: 5000 });
      await page.waitForTimeout(100);
    }

    currentStep = 'subtab-stats';
    await page.getByTestId('nav-stats').click({ timeout: 5000 });
    const distCard = page.getByTestId('analytics-business-distribution');
    await distCard.waitFor({ state: 'visible', timeout: 5000 });
    await distCard.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    const donutVisible = await page.locator('[data-testid="analytics-business-distribution"] svg.recharts-surface').isVisible();
    await distCard.screenshot({ path: '.playwright-cli/r2-stats-donut.png' });
    await page.getByTestId('biz-dist-mode-bar').click({ timeout: 5000 });
    await page.waitForTimeout(250);
    const barVisible = await page.locator('[data-testid="analytics-business-distribution"] svg.recharts-surface').isVisible();
    await distCard.screenshot({ path: '.playwright-cli/r2-stats-bar.png' });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    const mobileIssues = [];
    for (const tab of tabs) {
      currentStep = `mobile-tab-${tab}`;
      const directBtn = page.getByTestId(`mobile-nav-${tab}`);
      if ((await directBtn.count()) > 0 && (await directBtn.isVisible())) {
        await directBtn.click({ timeout: 5000 });
      } else {
        await page.getByTestId('mobile-nav-more').click({ timeout: 5000 });
        await page.getByTestId(`mobile-drawer-nav-${tab}`).waitFor({ state: 'visible', timeout: 5000 });
        await page.getByTestId(`mobile-drawer-nav-${tab}`).click({ timeout: 5000 });
      }
      await page.waitForTimeout(200);
      const info = await page.evaluate(() => ({
        overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        hasErrorBoundary: document.body.innerText.includes('Something went wrong'),
      }));
      if (info.overflowPx > 0 || info.hasErrorBoundary) {
        mobileIssues.push({ tab, ...info });
      }
      if (tab === 'stats') {
        await page.getByTestId('analytics-business-distribution').scrollIntoViewIfNeeded();
        await page.waitForTimeout(200);
        await page.screenshot({ path: '.playwright-cli/r2-mobile-stats.png' });
      }
    }

    return {
      ok: true,
      desktopIssues,
      mobileIssues,
      manageModalOk,
      globalTabs,
      donutVisible,
      barVisible,
      consoleErrorCount: consoleErrors.length,
      consoleWarningCount: consoleWarnings.length,
      pageErrorCount: pageErrors.length,
      failedRequestsCount: failedRequests.length,
      consoleErrors,
      consoleWarnings,
      pageErrors,
      failedRequests,
      firestoreStatusCount: firestoreResponses.length,
    };
  } catch (err) {
    const domSnippet = await page.evaluate(() => document.body?.innerText?.slice(0, 400) || '');
    return {
      ok: false,
      failedAtStep: currentStep,
      error: err?.message || String(err),
      domSnippet,
      consoleErrors,
      consoleWarnings,
      pageErrors,
      failedRequests,
    };
  }
}

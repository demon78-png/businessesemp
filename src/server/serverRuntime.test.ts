import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { WebSocket } from 'ws';
import {
  REPO_ROOT_DIR,
  createBusinessEmpireServer,
  isNonSpaResourcePath,
  validateProductionBuild,
} from './runtime.ts';
import { MultiplayerStore } from './multiplayerStore.ts';

function waitForWsConnected(wsUrl: string): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error('Timed out connecting to /ws'));
    }, 4000);

    ws.on('message', (raw) => {
      clearTimeout(timer);
      const parsed = JSON.parse(String(raw)) as Record<string, unknown>;
      ws.close();
      resolve(parsed);
    });
    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function getAvailablePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = (srv.address() as AddressInfo).port;
      srv.close(() => resolve(port));
    });
  });
}

test('Phase 2 Production Server Safety: missing or incomplete build fails clearly without starting Vite', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bizemp-missing-dist-'));
  try {
    const absentDir = path.join(tmpDir, 'does-not-exist');
    await assert.rejects(
      () =>
        createBusinessEmpireServer({
          isProduction: true,
          distDir: absentDir,
          multiplayer: { store: new MultiplayerStore({ dbPath: null }) },
        }),
      /missing required build artifacts.*npm run build/i
    );

    // Partial build with index.html only (missing dist/assets/) also fails clearly
    const partialDir = path.join(tmpDir, 'partial-dist');
    fs.mkdirSync(partialDir, { recursive: true });
    fs.writeFileSync(path.join(partialDir, 'index.html'), '<html><body>Built</body></html>');
    assert.throws(
      () => validateProductionBuild(partialDir),
      /dist\/assets\/\*.*npm run build/i
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 2 Production Server Safety: production mode serves built assets, SPA routes, API/WS routes, and returns 404 for missing assets', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bizemp-prod-dist-'));
  const assetsDir = path.join(tmpDir, 'assets');
  fs.mkdirSync(assetsDir, { recursive: true });
  const sentinelHtml = '<!doctype html><html><head><title>Prod Build</title></head><body><div id="root">PROD</div></body></html>';
  fs.writeFileSync(path.join(tmpDir, 'index.html'), sentinelHtml);
  fs.writeFileSync(path.join(assetsDir, 'entry-test.js'), 'console.log("ok");');

  const srv = await createBusinessEmpireServer({
    isProduction: true,
    distDir: tmpDir,
    multiplayer: {
      store: new MultiplayerStore({
        dbPath: null,
        signingSecret: 'prod-runtime-test-secret-key-32-chars',
      }),
    },
  });

  await new Promise<void>((resolve) => srv.httpServer.listen(0, '127.0.0.1', () => resolve()));
  const port = (srv.httpServer.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}/ws`;

  try {
    assert.equal(srv.mode, 'production');
    assert.equal(srv.viteInitialized, false);

    // Built root & built static asset
    const rootRes = await fetch(`${baseUrl}/`);
    assert.equal(rootRes.status, 200);
    assert.match(await rootRes.text(), /PROD/);

    const jsRes = await fetch(`${baseUrl}/assets/entry-test.js`);
    assert.equal(jsRes.status, 200);
    assert.match(await jsRes.text(), /console\.log\("ok"\)/);

    // Extensionless client SPA routes return index.html
    const spaRes = await fetch(`${baseUrl}/finance/treasury`);
    assert.equal(spaRes.status, 200);
    assert.match(await spaRes.text(), /PROD/);

    // Missing static assets MUST return 404 rather than SPA HTML
    for (const missingPath of [
      '/assets/does-not-exist.js',
      '/src/assets/images/missing.webp',
      '/missing-style.css',
      '/favicon.ico',
      '/sw.js',
    ]) {
      assert.equal(isNonSpaResourcePath(missingPath), true);
      const missingRes = await fetch(`${baseUrl}${missingPath}`);
      assert.equal(missingRes.status, 404, `Expected 404 for ${missingPath}`);
      const bodyText = await missingRes.text();
      assert.equal(bodyText.includes('<div id="root">'), false);
    }

    // Existing & unknown API routes
    const healthRes = await fetch(`${baseUrl}/api/mp/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { ok: boolean };
    assert.equal(healthJson.ok, true);

    const unknownApiRes = await fetch(`${baseUrl}/api/mp/nonexistent`);
    assert.equal(unknownApiRes.status, 404);
    const unknownApiJson = (await unknownApiRes.json()) as { code: string };
    assert.equal(unknownApiJson.code, 'NOT_FOUND');

    // Malformed JSON never exposes stack traces
    const badJsonRes = await fetch(`${baseUrl}/api/mp/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"bad":',
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonText = await badJsonRes.text();
    assert.equal(badJsonText.includes('at '), false);
    assert.equal(badJsonText.includes(tmpDir), false);

    // WebSocket /ws route still works
    const wsEvent = await waitForWsConnected(wsUrl);
    assert.equal(wsEvent.type, 'connected');
  } finally {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Phase 2 Development Mode: initializes Vite middleware, API routes, and /ws cleanly', async () => {
  const srv = await createBusinessEmpireServer({
    isProduction: false,
    disableHmr: true,
    multiplayer: {
      store: new MultiplayerStore({
        dbPath: null,
        signingSecret: 'dev-runtime-test-secret-key-32-chars!',
      }),
    },
  });

  await new Promise<void>((resolve) => srv.httpServer.listen(0, '127.0.0.1', () => resolve()));
  const port = (srv.httpServer.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}/ws`;

  try {
    assert.equal(srv.mode, 'development');
    assert.equal(srv.viteInitialized, true);

    const devIndexRes = await fetch(`${baseUrl}/`);
    assert.equal(devIndexRes.status, 200);
    const devHtml = await devIndexRes.text();
    assert.match(devHtml, /\/src\/main\.tsx/);

    const healthRes = await fetch(`${baseUrl}/api/mp/health`);
    assert.equal(healthRes.status, 200);

    const unknownApiRes = await fetch(`${baseUrl}/api/mp/unknown-route`);
    assert.equal(unknownApiRes.status, 404);

    const wsEvent = await waitForWsConnected(wsUrl);
    assert.equal(wsEvent.type, 'connected');
  } finally {
    await srv.close();
  }
});

test('Phase 2 Production Process: node server.ts starts cleanly in production mode against built dist/', async () => {
  const distIndexPath = path.join(REPO_ROOT_DIR, 'dist', 'index.html');
  if (!fs.existsSync(distIndexPath)) {
    return;
  }

  const freePort = await getAvailablePort();
  const child = spawn(process.execPath, ['server.ts', `--port=${freePort}`], {
    cwd: REPO_ROOT_DIR,
    env: {
      ...process.env,
      NODE_ENV: 'production',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const logs: string[] = [];
  child.stdout.on('data', (chunk) => logs.push(String(chunk)));
  child.stderr.on('data', (chunk) => logs.push(String(chunk)));

  try {
    const baseUrl = `http://127.0.0.1:${freePort}`;
    let ready = false;
    for (let i = 0; i < 40; i++) {
      if (child.exitCode !== null) {
        throw new Error(`node server.ts exited prematurely (${child.exitCode}): ${logs.join('')}`);
      }
      try {
        const res = await fetch(`${baseUrl}/api/mp/health`);
        if (res.status === 200) {
          ready = true;
          break;
        }
      } catch {
        // Server still binding
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(ready, true, `Server failed to become ready: ${logs.join('')}`);

    const spaRes = await fetch(`${baseUrl}/businesses`);
    assert.equal(spaRes.status, 200);
    assert.match(await spaRes.text(), /<div id="root">/);

    const missingAssetRes = await fetch(`${baseUrl}/assets/nonexistent-chunk.js`);
    assert.equal(missingAssetRes.status, 404);
  } finally {
    child.kill('SIGTERM');
    await new Promise<void>((resolve) => {
      if (child.exitCode !== null) {
        resolve();
        return;
      }
      const forceTimer = setTimeout(() => {
        child.kill('SIGKILL');
        resolve();
      }, 2000);
      child.once('exit', () => {
        clearTimeout(forceTimer);
        resolve();
      });
    });
  }
});

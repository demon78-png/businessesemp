import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { WebSocket } from 'ws';
import { createMultiplayerServer } from './app';
import { MultiplayerStore } from './multiplayerStore';

async function jsonReq<T = Record<string, unknown>>(
  baseUrl: string,
  route: string,
  opts: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;

  const res = await fetch(`${baseUrl}${route}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

function waitForWsEvent(
  ws: WebSocket,
  predicate: (msg: Record<string, unknown>) => boolean,
  timeoutMs = 3000
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMsg);
      reject(new Error('Timed out waiting for WebSocket event'));
    }, timeoutMs);

    const onMsg = (raw: unknown) => {
      try {
        const parsed = JSON.parse(String(raw)) as Record<string, unknown>;
        if (predicate(parsed)) {
          clearTimeout(timer);
          ws.off('message', onMsg);
          resolve(parsed);
        }
      } catch {
        // Ignore parse errors
      }
    };
    ws.on('message', onMsg);
  });
}

test('Milestone 8 Multiplayer: auth, conflict locks, anti-cheat, WebSocket sync, alliances, events, trades, export & deletion', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bizemp-mp-'));
  const dbPath = path.join(tmpDir, 'mp-db.json');

  const srv = createMultiplayerServer({
    store: new MultiplayerStore({ dbPath, signingSecret: 'test-secret-key-at-least-32-chars!!' }),
    rateLimits: {
      auth: { windowMs: 60_000, maxRequests: 100 },
      mutation: { windowMs: 60_000, maxRequests: 500 },
      chat: { windowMs: 60_000, maxRequests: 100 },
    },
  });

  await new Promise<void>((resolve) => srv.httpServer.listen(0, '127.0.0.1', () => resolve()));
  const port = (srv.httpServer.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}/ws`;

  let wsAlice: WebSocket | null = null;
  let wsBob: WebSocket | null = null;

  try {
    // Unauthenticated protected route check
    const unauth = await jsonReq(baseUrl, '/api/mp/account/export');
    assert.equal(unauth.status, 401);

    // Register Alice & Bob with starter verified snapshots
    const aliceReg = await jsonReq<{
      token: string;
      workspace: { profile: { userId: string; revision: number } };
    }>(baseUrl, '/api/mp/auth/register', {
      method: 'POST',
      body: {
        username: 'alice_corp',
        password: 'password123',
        companyName: 'Alice Ventures',
        initialSnapshot: {
          cash: 5_000,
          bankBalance: 1_000,
          netWorth: 12_000,
          incomePerSec: 45,
          runEarnings: 8_000,
          lifetimeEarnings: 8_000,
          totalClicks: 50,
          businessesOwnedCount: 12,
          prestigePoints: 0,
          rankXp: 150,
          playTimeSeconds: 120,
        },
      },
    });
    assert.equal(aliceReg.status, 201);
    const aliceToken = aliceReg.data.token;
    assert.equal(aliceReg.data.workspace.profile.revision, 1);

    const bobReg = await jsonReq<{
      token: string;
      workspace: { profile: { userId: string; revision: number } };
    }>(baseUrl, '/api/mp/auth/register', {
      method: 'POST',
      body: {
        username: 'bob_syndicate',
        password: 'password456',
        companyName: 'Bob Capital',
        initialSnapshot: {
          cash: 4_000,
          bankBalance: 0,
          netWorth: 9_000,
          incomePerSec: 30,
          runEarnings: 5_000,
          lifetimeEarnings: 5_000,
          totalClicks: 40,
          businessesOwnedCount: 8,
          prestigePoints: 0,
          rankXp: 90,
          playTimeSeconds: 95,
        },
      },
    });
    assert.equal(bobReg.status, 201);
    const bobToken = bobReg.data.token;

    // Bad password rejected
    const badLogin = await jsonReq(baseUrl, '/api/mp/auth/login', {
      method: 'POST',
      body: { username: 'alice_corp', password: 'wrong' },
    });
    assert.equal(badLogin.status, 401);

    // Connect two real WebSocket clients & authenticate both
    wsAlice = new WebSocket(wsUrl);
    wsBob = new WebSocket(wsUrl);
    await Promise.all([
      waitForWsEvent(wsAlice, (e) => e.type === 'connected'),
      waitForWsEvent(wsBob, (e) => e.type === 'connected'),
    ]);

    const aliceAuthOk = waitForWsEvent(wsAlice, (e) => e.type === 'auth:ok');
    const bobAuthOk = waitForWsEvent(wsBob, (e) => e.type === 'auth:ok');
    wsAlice.send(JSON.stringify({ type: 'auth', token: aliceToken }));
    wsBob.send(JSON.stringify({ type: 'auth', token: bobToken }));
    await Promise.all([aliceAuthOk, bobAuthOk]);

    // Valid conflict-safe sync increments revision 1 -> 2
    const validSync = await jsonReq<{ ok: boolean; revision: number; league: string }>(
      baseUrl,
      '/api/mp/sync',
      {
        method: 'POST',
        token: aliceToken,
        body: {
          expectedRevision: 1,
          snapshot: {
            cash: 6_000,
            bankBalance: 1_000,
            netWorth: 28_000,
            incomePerSec: 55,
            runEarnings: 9_500,
            lifetimeEarnings: 9_500,
            totalClicks: 65,
            businessesOwnedCount: 14,
            prestigePoints: 0,
            rankXp: 210,
            playTimeSeconds: 150,
          },
        },
      }
    );
    assert.equal(validSync.status, 200);
    assert.equal(validSync.data.revision, 2);
    assert.equal(validSync.data.league, 'silver');

    // Stale expectedRevision rejected with 409 Conflict
    const conflictSync = await jsonReq<{ code: string }>(baseUrl, '/api/mp/sync', {
      method: 'POST',
      token: aliceToken,
      body: {
        expectedRevision: 1,
        snapshot: {
          cash: 6_100,
          bankBalance: 1_000,
          netWorth: 28_100,
          incomePerSec: 55,
          runEarnings: 9_600,
          lifetimeEarnings: 9_600,
          totalClicks: 66,
          businessesOwnedCount: 14,
          prestigePoints: 0,
          rankXp: 215,
          playTimeSeconds: 155,
        },
      },
    });
    assert.equal(conflictSync.status, 409);
    assert.equal(conflictSync.data.code, 'REVISION_CONFLICT');

    // Anti-cheat rejects implausible net worth jump
    const cheatSync = await jsonReq<{ code: string }>(baseUrl, '/api/mp/sync', {
      method: 'POST',
      token: aliceToken,
      body: {
        expectedRevision: 2,
        snapshot: {
          cash: 500_000_000,
          bankBalance: 0,
          netWorth: 999_999_999,
          incomePerSec: 55,
          runEarnings: 999_999_999,
          lifetimeEarnings: 999_999_999,
          totalClicks: 66,
          businessesOwnedCount: 14,
          prestigePoints: 0,
          rankXp: 215,
          playTimeSeconds: 156,
        },
      },
    });
    assert.equal(cheatSync.status, 422);
    assert.equal(cheatSync.data.code, 'ANTI_CHEAT_REJECTED');

    // Alliance creation, join, live WS chat, and cooperative contract payout
    const createAlly = await jsonReq<{
      workspace: { myAlliance: { id: string; tag: string } };
    }>(baseUrl, '/api/mp/alliances', {
      method: 'POST',
      token: aliceToken,
      body: { name: 'Atlantic Guild', tag: 'ATG', description: 'Top traders' },
    });
    assert.equal(createAlly.status, 201);
    const allianceId = createAlly.data.workspace.myAlliance.id;

    const joinAlly = await jsonReq(
      baseUrl,
      `/api/mp/alliances/${allianceId}/join`,
      { method: 'POST', token: bobToken }
    );
    assert.equal(joinAlly.status, 200);

    // Live WebSocket alliance chat delivery
    const bobChatPromise = waitForWsEvent(
      wsBob,
      (e) =>
        e.type === 'alliance:chat' &&
        (e.entry as { message?: string })?.message === 'Funding logistics pact now'
    );
    const chatRes = await jsonReq(baseUrl, '/api/mp/alliances/chat', {
      method: 'POST',
      token: aliceToken,
      body: { message: 'Funding logistics pact now' },
    });
    assert.equal(chatRes.status, 201);
    const deliveredChat = await bobChatPromise;
    assert.equal((deliveredChat.entry as { username: string }).username, 'alice_corp');

    // Contribute $1,500 to alliance -> completes ctr_logistics_pact -> Bob & Alice claim payout
    const allyContrib = await jsonReq<{ cashDelta: number }>(
      baseUrl,
      '/api/mp/alliances/contribute',
      { method: 'POST', token: aliceToken, body: { amount: 1_500 } }
    );
    assert.equal(allyContrib.status, 200);
    assert.equal(allyContrib.data.cashDelta, -1_500);

    const bobClaimCtr = await jsonReq<{ cashDelta: number }>(
      baseUrl,
      '/api/mp/alliances/contracts/ctr_logistics_pact/claim',
      { method: 'POST', token: bobToken }
    );
    assert.equal(bobClaimCtr.status, 200);
    assert.equal(bobClaimCtr.data.cashDelta, 1_250);

    const dupClaimCtr = await jsonReq(
      baseUrl,
      '/api/mp/alliances/contracts/ctr_logistics_pact/claim',
      { method: 'POST', token: bobToken }
    );
    assert.equal(dupClaimCtr.status, 409);

    // Shared Time-Limited Event (evt_liquidity_sprint target $1,000, min $50)
    const evtA = await jsonReq<{ cashDelta: number }>(
      baseUrl,
      '/api/mp/events/evt_liquidity_sprint/contribute',
      { method: 'POST', token: aliceToken, body: { amount: 600 } }
    );
    assert.equal(evtA.status, 200);
    assert.equal(evtA.data.cashDelta, -600);

    const evtB = await jsonReq<{ cashDelta: number }>(
      baseUrl,
      '/api/mp/events/evt_liquidity_sprint/contribute',
      { method: 'POST', token: bobToken, body: { amount: 400 } }
    );
    assert.equal(evtB.status, 200);

    const claimEvtA = await jsonReq<{ cashDelta: number; rpDelta: number }>(
      baseUrl,
      '/api/mp/events/evt_liquidity_sprint/claim',
      { method: 'POST', token: aliceToken }
    );
    assert.equal(claimEvtA.status, 200);
    assert.equal(claimEvtA.data.cashDelta, 2_500);
    assert.equal(claimEvtA.data.rpDelta, 20);

    // Friends & Server-Validated Capital Trade
    const friendReq = await jsonReq<{
      workspace: { friends: Array<{ id: string; direction: string }> };
    }>(baseUrl, '/api/mp/friends/request', {
      method: 'POST',
      token: aliceToken,
      body: { username: 'bob_syndicate' },
    });
    assert.equal(friendReq.status, 201);
    const reqId = friendReq.data.workspace.friends[0].id;

    // Sender cannot accept own friend request
    const illegalSelfAccept = await jsonReq(
      baseUrl,
      `/api/mp/friends/${reqId}/respond`,
      { method: 'POST', token: aliceToken, body: { accept: true } }
    );
    assert.equal(illegalSelfAccept.status, 403);

    const bobAcceptFriend = await jsonReq(
      baseUrl,
      `/api/mp/friends/${reqId}/respond`,
      { method: 'POST', token: bobToken, body: { accept: true } }
    );
    assert.equal(bobAcceptFriend.status, 200);

    // Capital Trade $200 Alice -> Bob
    const tradeRes = await jsonReq<{
      workspace: { trades: Array<{ id: string }> };
    }>(baseUrl, '/api/mp/trades', {
      method: 'POST',
      token: aliceToken,
      body: { targetUsername: 'bob_syndicate', amount: 200, note: 'Seed bridge' },
    });
    assert.equal(tradeRes.status, 201);
    const tradeId = tradeRes.data.workspace.trades[0].id;

    const acceptTrade = await jsonReq<{ cashDelta: number }>(
      baseUrl,
      `/api/mp/trades/${tradeId}/respond`,
      { method: 'POST', token: bobToken, body: { action: 'accept' } }
    );
    assert.equal(acceptTrade.status, 200);
    assert.equal(acceptTrade.data.cashDelta, 200);

    // Sender claims queued negative settlement cleanly
    const senderPending = await jsonReq<{ cashDelta: number }>(
      baseUrl,
      '/api/mp/wallet/claim-pending',
      { method: 'POST', token: aliceToken }
    );
    assert.equal(senderPending.status, 200);
    assert.equal(senderPending.data.cashDelta, -200);

    // Export omits password hashes/salts and includes audit trail
    const exported = await jsonReq<Record<string, unknown>>(
      baseUrl,
      '/api/mp/account/export',
      { token: aliceToken }
    );
    assert.equal(exported.status, 200);
    const exportText = JSON.stringify(exported.data);
    assert.equal(exportText.includes('passwordHash'), false);
    assert.equal(exportText.includes('passwordSalt'), false);
    assert.ok(Array.isArray(exported.data.auditLog) && exported.data.auditLog.length > 0);

    // Persistence across store reload
    const reloadedStore = new MultiplayerStore({
      dbPath,
      signingSecret: 'test-secret-key-at-least-32-chars!!',
    });
    const reloadedWs = reloadedStore.getWorkspace(aliceReg.data.workspace.profile.userId);
    assert.equal(reloadedWs.leaderboard.length, 2);
    assert.equal(reloadedWs.myAlliance?.tag, 'ATG');

    // Account deletion requires valid password and cascades cleanly
    const badDelete = await jsonReq(baseUrl, '/api/mp/account', {
      method: 'DELETE',
      token: bobToken,
      body: { password: 'nope' },
    });
    assert.equal(badDelete.status, 401);

    const goodDelete = await jsonReq(baseUrl, '/api/mp/account', {
      method: 'DELETE',
      token: bobToken,
      body: { password: 'password456' },
    });
    assert.equal(goodDelete.status, 200);

    const afterDeletePublic = await jsonReq<{ leaderboard: Array<{ username: string }> }>(
      baseUrl,
      '/api/mp/workspace'
    );
    assert.equal(afterDeletePublic.data.leaderboard.length, 1);
    assert.equal(afterDeletePublic.data.leaderboard[0].username, 'alice_corp');
  } finally {
    wsAlice?.close();
    wsBob?.close();
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Milestone 8 Rate limiting protects auth endpoint against brute-force bursts', async () => {
  const srv = createMultiplayerServer({
    store: new MultiplayerStore({ dbPath: null, signingSecret: 'rate-limit-secret-1234567890123456' }),
    rateLimits: {
      auth: { windowMs: 60_000, maxRequests: 2 },
    },
  });
  await new Promise<void>((resolve) => srv.httpServer.listen(0, '127.0.0.1', () => resolve()));
  const port = (srv.httpServer.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const r1 = await jsonReq(baseUrl, '/api/mp/auth/login', {
      method: 'POST',
      body: { username: 'x', password: 'y' },
    });
    const r2 = await jsonReq(baseUrl, '/api/mp/auth/login', {
      method: 'POST',
      body: { username: 'x', password: 'y' },
    });
    const r3 = await jsonReq<{ code: string }>(baseUrl, '/api/mp/auth/login', {
      method: 'POST',
      body: { username: 'x', password: 'y' },
    });
    assert.equal(r1.status, 401);
    assert.equal(r2.status, 401);
    assert.equal(r3.status, 429);
    assert.equal(r3.data.code, 'RATE_LIMITED');
  } finally {
    await srv.close();
  }
});

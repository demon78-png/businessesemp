import http from 'node:http';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import type { WsServerEvent } from '../types/multiplayer.ts';
import { MultiplayerStore, StoreError } from './multiplayerStore.ts';

interface AuthedRequest extends Request {
  authUserId?: string;
}

interface RateRule {
  windowMs: number;
  maxRequests: number;
}

export interface MultiplayerServerOptions {
  store?: MultiplayerStore;
  rateLimits?: {
    auth?: RateRule;
    mutation?: RateRule;
    chat?: RateRule;
  };
}

class SlidingWindowLimiter {
  private buckets = new Map<string, number[]>();

  consume(key: string, rule: RateRule, nowMs: number = Date.now()): boolean {
    const cutoff = nowMs - rule.windowMs;
    const prev = this.buckets.get(key) ?? [];
    const recent = prev.filter((ts) => ts > cutoff);
    if (recent.length >= rule.maxRequests) {
      this.buckets.set(key, recent);
      return false;
    }
    recent.push(nowMs);
    this.buckets.set(key, recent);
    return true;
  }
}

export function createMultiplayerServer(options?: MultiplayerServerOptions) {
  const store = options?.store ?? new MultiplayerStore();
  const limiter = new SlidingWindowLimiter();

  const authRule: RateRule = options?.rateLimits?.auth ?? {
    windowMs: 60_000,
    maxRequests: 30,
  };
  const mutationRule: RateRule = options?.rateLimits?.mutation ?? {
    windowMs: 60_000,
    maxRequests: 150,
  };
  const chatRule: RateRule = options?.rateLimits?.chat ?? {
    windowMs: 30_000,
    maxRequests: 25,
  };

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  const socketToUserId = new Map<WebSocket, string>();

  const sendWs = (ws: WebSocket, event: WsServerEvent) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
    }
  };

  const broadcastAll = (event: WsServerEvent) => {
    const raw = JSON.stringify(event);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    }
  };

  const broadcastWorkspaceRefresh = (reason: string) => {
    broadcastAll({
      type: 'workspace:refresh',
      reason,
      serverTimestamp: Date.now(),
    });
  };

  const broadcastAllianceChat = (allianceId: string, event: Extract<WsServerEvent, { type: 'alliance:chat' }>) => {
    const raw = JSON.stringify(event);
    for (const [client, uid] of socketToUserId.entries()) {
      if (client.readyState !== WebSocket.OPEN) continue;
      const wsWorkspace = store.getWorkspace(uid);
      if (wsWorkspace.myAlliance?.id === allianceId) {
        client.send(raw);
      }
    }
  };

  const broadcastPresence = () => {
    const onlineUserIds = store.getOnlineUserIds();
    broadcastAll({
      type: 'presence:update',
      onlineCount: onlineUserIds.length,
      onlineUserIds,
    });
  };

  httpServer.on('upgrade', (req, socket, head) => {
    const rawUrl = req.url ?? '/';
    const pathname = rawUrl.split('?')[0];
    if (pathname !== '/ws') {
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    sendWs(ws, {
      type: 'connected',
      serverTimestamp: Date.now(),
      onlineCount: store.getOnlineUserIds().length,
    });

    ws.on('message', (data) => {
      try {
        const parsed = JSON.parse(String(data)) as { type?: string; token?: string };
        if (parsed.type === 'auth') {
          const prevUserId = socketToUserId.get(ws);
          if (prevUserId) {
            store.setUserConnectionState(prevUserId, false);
            socketToUserId.delete(ws);
          }

          const verifiedUserId = parsed.token ? store.verifyToken(parsed.token) : null;
          if (!verifiedUserId) {
            sendWs(ws, { type: 'auth:error', error: 'Invalid or expired session token.' });
            return;
          }

          socketToUserId.set(ws, verifiedUserId);
          store.setUserConnectionState(verifiedUserId, true);
          sendWs(ws, {
            type: 'auth:ok',
            userId: verifiedUserId,
            onlineCount: store.getOnlineUserIds().length,
          });
          broadcastPresence();
        }
      } catch {
        // Ignore malformed WebSocket frames cleanly
      }
    });

    ws.on('close', () => {
      const uid = socketToUserId.get(ws);
      if (uid) {
        socketToUserId.delete(ws);
        store.setUserConnectionState(uid, false);
        broadcastPresence();
      }
    });
  });

  const extractBearer = (req: Request): string | null => {
    const header = req.headers.authorization;
    if (!header || typeof header !== 'string') return null;
    if (!header.startsWith('Bearer ')) return null;
    return header.slice(7).trim();
  };

  const optionalAuth = (req: AuthedRequest, _res: Response, next: NextFunction) => {
    const token = extractBearer(req);
    if (token) {
      const uid = store.verifyToken(token);
      if (uid) req.authUserId = uid;
    }
    next();
  };

  const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
    const token = extractBearer(req);
    const uid = token ? store.verifyToken(token) : null;
    if (!uid) {
      res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHORIZED' });
      return;
    }
    req.authUserId = uid;
    next();
  };

  const applyRateLimit =
    (bucket: 'auth' | 'mutation' | 'chat') =>
    (req: AuthedRequest, res: Response, next: NextFunction) => {
      const rule = bucket === 'auth' ? authRule : bucket === 'chat' ? chatRule : mutationRule;
      const actorKey = `${bucket}:${req.authUserId ?? req.ip ?? 'unknown'}`;
      if (!limiter.consume(actorKey, rule)) {
        res.status(429).json({
          error: 'Too many requests in a short window. Please wait a moment and try again.',
          code: 'RATE_LIMITED',
        });
        return;
      }
      next();
    };

  const handleRouteError = (err: unknown, res: Response) => {
    if (err instanceof StoreError) {
      res.status(err.status).json({
        error: err.message,
        code: err.code,
        ...(err.details ?? {}),
      });
      return;
    }
    res.status(500).json({ error: 'Unexpected multiplayer server error.', code: 'INTERNAL_ERROR' });
  };

  app.get('/api/mp/health', (_req, res) => {
    res.json({ ok: true, onlineUsers: store.getOnlineUserIds().length, timestamp: Date.now() });
  });

  app.get('/api/mp/workspace', optionalAuth, (req: AuthedRequest, res) => {
    try {
      res.json(store.getWorkspace(req.authUserId ?? null, Date.now()));
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  app.post('/api/mp/auth/register', applyRateLimit('auth'), (req, res) => {
    try {
      const result = store.register(
        {
          username: req.body?.username,
          password: req.body?.password,
          companyName: req.body?.companyName,
          initialSnapshot: req.body?.initialSnapshot,
        },
        Date.now()
      );
      broadcastWorkspaceRefresh('leaderboard:updated');
      res.status(201).json(result);
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  app.post('/api/mp/auth/login', applyRateLimit('auth'), (req, res) => {
    try {
      const result = store.login(
        {
          username: req.body?.username,
          password: req.body?.password,
        },
        Date.now()
      );
      res.json(result);
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  app.patch(
    '/api/mp/profile',
    requireAuth,
    applyRateLimit('mutation'),
    (req: AuthedRequest, res) => {
      try {
        const workspace = store.updateProfile(
          req.authUserId!,
          { companyName: req.body?.companyName },
          Date.now()
        );
        broadcastWorkspaceRefresh('profile:updated');
        res.json({ workspace });
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  app.post(
    '/api/mp/sync',
    requireAuth,
    applyRateLimit('mutation'),
    (req: AuthedRequest, res) => {
      try {
        const result = store.syncEmpireState(
          req.authUserId!,
          {
            expectedRevision: req.body?.expectedRevision,
            snapshot: req.body?.snapshot,
          },
          Date.now()
        );
        broadcastWorkspaceRefresh('leaderboard:updated');
        res.json(result);
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  app.post(
    '/api/mp/friends/request',
    requireAuth,
    applyRateLimit('mutation'),
    (req: AuthedRequest, res) => {
      try {
        const workspace = store.requestFriend(
          req.authUserId!,
          req.body?.username,
          Date.now()
        );
        broadcastWorkspaceRefresh('friends:updated');
        res.status(201).json({ workspace });
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  app.post(
    '/api/mp/friends/:requestId/respond',
    requireAuth,
    applyRateLimit('mutation'),
    (req: AuthedRequest, res) => {
      try {
        const accept = Boolean(req.body?.accept);
        const workspace = store.respondFriendRequest(
          req.authUserId!,
          String(req.params.requestId),
          accept,
          Date.now()
        );
        broadcastWorkspaceRefresh('friends:updated');
        res.json({ workspace });
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  app.delete(
    '/api/mp/friends/:peerUserId',
    requireAuth,
    applyRateLimit('mutation'),
    (req: AuthedRequest, res) => {
      try {
        const workspace = store.removeFriend(
          req.authUserId!,
          String(req.params.peerUserId),
          Date.now()
        );
        broadcastWorkspaceRefresh('friends:updated');
        res.json({ workspace });
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  app.post(
    '/api/mp/alliances',
    requireAuth,
    applyRateLimit('mutation'),
    (req: AuthedRequest, res) => {
      try {
        const workspace = store.createAlliance(
          req.authUserId!,
          {
            name: req.body?.name,
            tag: req.body?.tag,
            description: req.body?.description,
          },
          Date.now()
        );
        broadcastWorkspaceRefresh('alliance:updated');
        res.status(201).json({ workspace });
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  app.post(
    '/api/mp/alliances/:allianceId/join',
    requireAuth,
    applyRateLimit('mutation'),
    (req: AuthedRequest, res) => {
      try {
        const workspace = store.joinAlliance(
          req.authUserId!,
          String(req.params.allianceId),
          Date.now()
        );
        broadcastWorkspaceRefresh('alliance:updated');
        res.json({ workspace });
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  app.post(
    '/api/mp/alliances/leave',
    requireAuth,
    applyRateLimit('mutation'),
    (req: AuthedRequest, res) => {
      try {
        const workspace = store.leaveAlliance(req.authUserId!, Date.now());
        broadcastWorkspaceRefresh('alliance:updated');
        res.json({ workspace });
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  app.post(
    '/api/mp/alliances/contribute',
    requireAuth,
    applyRateLimit('mutation'),
    (req: AuthedRequest, res) => {
      try {
        const receipt = store.contributeToAlliance(
          req.authUserId!,
          req.body?.amount,
          Date.now()
        );
        broadcastWorkspaceRefresh('alliance:updated');
        res.json(receipt);
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  app.post(
    '/api/mp/alliances/contracts/:contractId/claim',
    requireAuth,
    applyRateLimit('mutation'),
    (req: AuthedRequest, res) => {
      try {
        const receipt = store.claimAllianceContract(
          req.authUserId!,
          String(req.params.contractId),
          Date.now()
        );
        broadcastWorkspaceRefresh('alliance:updated');
        res.json(receipt);
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  app.post(
    '/api/mp/alliances/chat',
    requireAuth,
    applyRateLimit('chat'),
    (req: AuthedRequest, res) => {
      try {
        const result = store.postAllianceChat(
          req.authUserId!,
          req.body?.message,
          Date.now()
        );
        broadcastAllianceChat(result.allianceId, {
          type: 'alliance:chat',
          allianceId: result.allianceId,
          entry: result.entry,
        });
        res.status(201).json({ entry: result.entry, workspace: result.workspace });
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  app.post(
    '/api/mp/events/:eventId/contribute',
    requireAuth,
    applyRateLimit('mutation'),
    (req: AuthedRequest, res) => {
      try {
        const receipt = store.contributeToEvent(
          req.authUserId!,
          String(req.params.eventId),
          req.body?.amount,
          Date.now()
        );
        broadcastWorkspaceRefresh('event:updated');
        res.json(receipt);
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  app.post(
    '/api/mp/events/:eventId/claim',
    requireAuth,
    applyRateLimit('mutation'),
    (req: AuthedRequest, res) => {
      try {
        const receipt = store.claimEventReward(
          req.authUserId!,
          String(req.params.eventId),
          Date.now()
        );
        broadcastWorkspaceRefresh('event:updated');
        res.json(receipt);
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  app.post(
    '/api/mp/trades',
    requireAuth,
    applyRateLimit('mutation'),
    (req: AuthedRequest, res) => {
      try {
        const workspace = store.createCapitalTrade(
          req.authUserId!,
          {
            targetUsername: req.body?.targetUsername,
            amount: req.body?.amount,
            note: req.body?.note,
          },
          Date.now()
        );
        broadcastWorkspaceRefresh('trade:updated');
        res.status(201).json({ workspace });
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  app.post(
    '/api/mp/trades/:tradeId/respond',
    requireAuth,
    applyRateLimit('mutation'),
    (req: AuthedRequest, res) => {
      try {
        const action = req.body?.action as 'accept' | 'decline' | 'cancel';
        if (action !== 'accept' && action !== 'decline' && action !== 'cancel') {
          res.status(400).json({ error: 'Invalid trade response action.', code: 'INVALID_ACTION' });
          return;
        }
        const { receipt } = store.respondCapitalTrade(
          req.authUserId!,
          String(req.params.tradeId),
          action,
          Date.now()
        );
        broadcastWorkspaceRefresh('trade:updated');
        res.json(receipt);
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  app.post(
    '/api/mp/wallet/claim-pending',
    requireAuth,
    applyRateLimit('mutation'),
    (req: AuthedRequest, res) => {
      try {
        const pending = store.consumePendingWalletDelta(req.authUserId!);
        res.json(pending);
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  app.get('/api/mp/account/export', requireAuth, (req: AuthedRequest, res) => {
    try {
      const exported = store.exportAccountData(req.authUserId!, Date.now());
      res.json(exported);
    } catch (err) {
      handleRouteError(err, res);
    }
  });

  app.delete(
    '/api/mp/account',
    requireAuth,
    applyRateLimit('auth'),
    (req: AuthedRequest, res) => {
      try {
        const uid = req.authUserId!;
        store.deleteAccount(uid, String(req.body?.password ?? ''), Date.now());
        for (const [client, clientUid] of socketToUserId.entries()) {
          if (clientUid === uid) {
            socketToUserId.delete(client);
            sendWs(client, { type: 'auth:error', error: 'Account deleted.' });
            client.close();
          }
        }
        broadcastWorkspaceRefresh('account:deleted');
        res.json({ ok: true });
      } catch (err) {
        handleRouteError(err, res);
      }
    }
  );

  const close = async () => {
    for (const client of wss.clients) {
      client.terminate();
    }
    await new Promise<void>((resolve) => {
      wss.close(() => resolve());
    });
    await new Promise<void>((resolve) => {
      httpServer.close(() => resolve());
    });
  };

  return { app, httpServer, wss, store, close };
}

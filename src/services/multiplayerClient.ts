import type {
  AllianceChatMessage,
  EmpireSyncSnapshot,
  MultiplayerAuthResponse,
  MultiplayerSyncResponse,
  MultiplayerWorkspacePayload,
  WalletAdjustmentReceipt,
  WsServerEvent,
} from '../types/multiplayer';

export class MultiplayerApiError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    token?: string | null;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    data = {};
  }

  if (!res.ok) {
    throw new MultiplayerApiError(
      res.status,
      typeof data.code === 'string' ? data.code : 'API_ERROR',
      typeof data.error === 'string'
        ? data.error
        : `Server returned status ${res.status}.`,
      data
    );
  }

  return data as unknown as T;
}

export const multiplayerApi = {
  fetchWorkspace(token: string | null) {
    return apiRequest<MultiplayerWorkspacePayload>('/api/mp/workspace', { token });
  },

  register(payload: {
    username: string;
    password: string;
    companyName?: string;
    initialSnapshot?: EmpireSyncSnapshot;
  }) {
    return apiRequest<MultiplayerAuthResponse>('/api/mp/auth/register', {
      method: 'POST',
      body: payload,
    });
  },

  login(payload: { username: string; password: string }) {
    return apiRequest<MultiplayerAuthResponse>('/api/mp/auth/login', {
      method: 'POST',
      body: payload,
    });
  },

  updateProfile(token: string, companyName: string) {
    return apiRequest<{ workspace: MultiplayerWorkspacePayload }>('/api/mp/profile', {
      method: 'PATCH',
      token,
      body: { companyName },
    });
  },

  syncEmpire(token: string, expectedRevision: number, snapshot: EmpireSyncSnapshot) {
    return apiRequest<MultiplayerSyncResponse>('/api/mp/sync', {
      method: 'POST',
      token,
      body: { expectedRevision, snapshot },
    });
  },

  requestFriend(token: string, username: string) {
    return apiRequest<{ workspace: MultiplayerWorkspacePayload }>('/api/mp/friends/request', {
      method: 'POST',
      token,
      body: { username },
    });
  },

  respondFriend(token: string, requestId: string, accept: boolean) {
    return apiRequest<{ workspace: MultiplayerWorkspacePayload }>(
      `/api/mp/friends/${encodeURIComponent(requestId)}/respond`,
      {
        method: 'POST',
        token,
        body: { accept },
      }
    );
  },

  removeFriend(token: string, peerUserId: string) {
    return apiRequest<{ workspace: MultiplayerWorkspacePayload }>(
      `/api/mp/friends/${encodeURIComponent(peerUserId)}`,
      {
        method: 'DELETE',
        token,
      }
    );
  },

  createAlliance(
    token: string,
    payload: { name: string; tag: string; description?: string }
  ) {
    return apiRequest<{ workspace: MultiplayerWorkspacePayload }>('/api/mp/alliances', {
      method: 'POST',
      token,
      body: payload,
    });
  },

  joinAlliance(token: string, allianceId: string) {
    return apiRequest<{ workspace: MultiplayerWorkspacePayload }>(
      `/api/mp/alliances/${encodeURIComponent(allianceId)}/join`,
      {
        method: 'POST',
        token,
      }
    );
  },

  leaveAlliance(token: string) {
    return apiRequest<{ workspace: MultiplayerWorkspacePayload }>('/api/mp/alliances/leave', {
      method: 'POST',
      token,
    });
  },

  contributeAlliance(token: string, amount: number) {
    return apiRequest<WalletAdjustmentReceipt>('/api/mp/alliances/contribute', {
      method: 'POST',
      token,
      body: { amount },
    });
  },

  claimAllianceContract(token: string, contractId: string) {
    return apiRequest<WalletAdjustmentReceipt>(
      `/api/mp/alliances/contracts/${encodeURIComponent(contractId)}/claim`,
      {
        method: 'POST',
        token,
      }
    );
  },

  postAllianceChat(token: string, message: string) {
    return apiRequest<{ entry: AllianceChatMessage; workspace: MultiplayerWorkspacePayload }>(
      '/api/mp/alliances/chat',
      {
        method: 'POST',
        token,
        body: { message },
      }
    );
  },

  contributeEvent(token: string, eventId: string, amount: number) {
    return apiRequest<WalletAdjustmentReceipt>(
      `/api/mp/events/${encodeURIComponent(eventId)}/contribute`,
      {
        method: 'POST',
        token,
        body: { amount },
      }
    );
  },

  claimEvent(token: string, eventId: string) {
    return apiRequest<WalletAdjustmentReceipt>(
      `/api/mp/events/${encodeURIComponent(eventId)}/claim`,
      {
        method: 'POST',
        token,
      }
    );
  },

  proposeTrade(
    token: string,
    payload: { targetUsername: string; amount: number; note?: string }
  ) {
    return apiRequest<{ workspace: MultiplayerWorkspacePayload }>('/api/mp/trades', {
      method: 'POST',
      token,
      body: payload,
    });
  },

  respondTrade(token: string, tradeId: string, action: 'accept' | 'decline' | 'cancel') {
    return apiRequest<WalletAdjustmentReceipt>(
      `/api/mp/trades/${encodeURIComponent(tradeId)}/respond`,
      {
        method: 'POST',
        token,
        body: { action },
      }
    );
  },

  claimPendingWallet(token: string) {
    return apiRequest<{ cashDelta: number; rpDelta: number; reasons: string[] }>(
      '/api/mp/wallet/claim-pending',
      {
        method: 'POST',
        token,
      }
    );
  },

  exportAccount(token: string) {
    return apiRequest<Record<string, unknown>>('/api/mp/account/export', { token });
  },

  deleteAccount(token: string, password: string) {
    return apiRequest<{ ok: boolean }>('/api/mp/account', {
      method: 'DELETE',
      token,
      body: { password },
    });
  },
};

export interface MultiplayerSocketHandlers {
  onStatusChange: (status: 'connecting' | 'connected' | 'disconnected') => void;
  onEvent: (event: WsServerEvent) => void;
}

export class MultiplayerSocketClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private retryDelayMs = 1000;
  private disposed = false;
  private token: string | null = null;
  private handlers: MultiplayerSocketHandlers;

  constructor(handlers: MultiplayerSocketHandlers) {
    this.handlers = handlers;
  }

  setToken(token: string | null) {
    this.token = token;
    if (this.ws && this.ws.readyState === WebSocket.OPEN && token) {
      this.ws.send(JSON.stringify({ type: 'auth', token }));
    }
  }

  connect() {
    if (this.disposed) return;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    this.handlers.onStatusChange('connecting');

    try {
      const socket = new WebSocket(wsUrl);
      this.ws = socket;

      socket.onopen = () => {
        if (this.disposed) {
          socket.close();
          return;
        }
        this.retryDelayMs = 1000;
        this.handlers.onStatusChange('connected');
        if (this.token) {
          socket.send(JSON.stringify({ type: 'auth', token: this.token }));
        }
      };

      socket.onmessage = (msg) => {
        try {
          const event = JSON.parse(String(msg.data)) as WsServerEvent;
          this.handlers.onEvent(event);
        } catch {
          // Ignore malformed message
        }
      };

      socket.onclose = () => {
        this.ws = null;
        if (this.disposed) return;
        this.handlers.onStatusChange('disconnected');
        this.scheduleReconnect();
      };

      socket.onerror = () => {
        // Socket error triggers onclose
      };
    } catch {
      this.handlers.onStatusChange('disconnected');
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.disposed || this.reconnectTimer !== null) return;
    const delay = this.retryDelayMs;
    this.retryDelayMs = Math.min(10_000, Math.round(this.retryDelayMs * 1.6));
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  dispose() {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

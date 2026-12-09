import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { createMultiplayerServer, type MultiplayerServerOptions } from './app.ts';

const RUNTIME_DIR = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT_DIR = path.resolve(RUNTIME_DIR, '..', '..');

export interface BusinessEmpireServerOptions {
  isProduction?: boolean;
  distDir?: string;
  disableHmr?: boolean;
  multiplayer?: MultiplayerServerOptions;
}

export function resolveServerPort(
  isProduction: boolean,
  argv: readonly string[] = process.argv.slice(2),
  env: NodeJS.ProcessEnv = process.env
): number {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port' && argv[i + 1]) {
      const parsed = Number(argv[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }

  const npmPort = Number(env.npm_config_port);
  if (Number.isInteger(npmPort) && npmPort > 0) return npmPort;

  const envPort = Number(env.PORT);
  const nginxPort = Number(env.NGINX_PORT);
  if (!isProduction) {
    // In local/preview dev mode, Nginx owns NGINX_PORT (typically 8080) and proxies to port 3000.
    if (Number.isInteger(envPort) && envPort > 0 && envPort !== nginxPort) {
      return envPort;
    }
    const defaultAppPort = Number(env.DEFAULT_APP_PORT);
    return Number.isInteger(defaultAppPort) && defaultAppPort > 0 ? defaultAppPort : 3000;
  }

  return Number.isInteger(envPort) && envPort > 0 ? envPort : 3000;
}

export function validateProductionBuild(distDir: string): {
  distDir: string;
  distIndex: string;
  distAssetsDir: string;
} {
  const resolvedDistDir = path.resolve(distDir);
  const distIndex = path.join(resolvedDistDir, 'index.html');
  const distAssetsDir = path.join(resolvedDistDir, 'assets');
  const missing: string[] = [];

  let distExists = false;
  try {
    distExists = fs.statSync(resolvedDistDir).isDirectory();
  } catch {
    distExists = false;
  }
  if (!distExists) {
    missing.push('dist/ directory');
  }

  let indexValid = false;
  try {
    const stat = fs.statSync(distIndex);
    indexValid = stat.isFile() && stat.size > 0;
  } catch {
    indexValid = false;
  }
  if (!indexValid) {
    missing.push('dist/index.html');
  }

  let assetsValid = false;
  try {
    if (fs.statSync(distAssetsDir).isDirectory()) {
      assetsValid = fs.readdirSync(distAssetsDir).length > 0;
    }
  } catch {
    assetsValid = false;
  }
  if (!assetsValid) {
    missing.push('dist/assets/*');
  }

  if (missing.length > 0) {
    throw new Error(
      `Production server cannot start: missing required build artifacts (${missing.join(', ')}) in "${resolvedDistDir}". Run "npm run build" before starting in production mode.`
    );
  }

  return {
    distDir: resolvedDistDir,
    distIndex,
    distAssetsDir,
  };
}

export function isNonSpaResourcePath(pathname: string): boolean {
  const cleanPath = (pathname.split('?')[0] ?? '/').replace(/\\+/g, '/');
  if (cleanPath === '/api' || cleanPath.startsWith('/api/')) return true;
  if (cleanPath === '/ws' || cleanPath.startsWith('/ws/')) return true;
  if (
    cleanPath === '/assets' ||
    cleanPath.startsWith('/assets/') ||
    cleanPath.startsWith('/src/') ||
    cleanPath.startsWith('/@')
  ) {
    return true;
  }
  return path.posix.extname(cleanPath) !== '';
}

export async function createBusinessEmpireServer(
  options: BusinessEmpireServerOptions = {}
) {
  const isProduction = options.isProduction ?? process.env.NODE_ENV === 'production';
  const resolvedDistDir = path.resolve(options.distDir ?? path.join(REPO_ROOT_DIR, 'dist'));

  let productionPaths: ReturnType<typeof validateProductionBuild> | null = null;
  if (isProduction) {
    // Fail fast before creating servers or listeners if production build is missing/incomplete.
    productionPaths = validateProductionBuild(resolvedDistDir);
  }

  const mp = createMultiplayerServer(options.multiplayer);
  const { app, httpServer } = mp;
  app.disable('x-powered-by');

  // Ensure unmatched /api/* routes return JSON 404 rather than HTML SPA fallback in all modes.
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.', code: 'NOT_FOUND' });
  });

  let viteServer: { close: () => Promise<void> } | null = null;

  if (isProduction && productionPaths) {
    app.use(express.static(productionPaths.distDir));
    app.get('*', (req, res) => {
      if (isNonSpaResourcePath(req.path)) {
        res.status(404).type('text/plain').send('Not Found');
        return;
      }
      res.sendFile(productionPaths.distIndex, (err) => {
        if (err && !res.headersSent) {
          res.status(500).type('text/plain').send('Application entry unavailable.');
        }
      });
    });
    app.use((_req, res) => {
      res.status(404).type('text/plain').send('Not Found');
    });
  } else {
    const disableHmr = options.disableHmr ?? process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: REPO_ROOT_DIR,
      plugins: disableHmr
        ? [
            {
              name: 'disable-vite-hmr-client-ws',
              transform(code: string, id: string) {
                if (id.replace(/\\/g, '/').endsWith('/vite/dist/client/client.mjs')) {
                  return {
                    code: code
                      .replace(
                        'transport.connect(createHMRHandler(handleMessage));',
                        '/* HMR WebSocket disabled via DISABLE_HMR=true */'
                      )
                      .replace(
                        'ws.send(JSON.stringify(data));',
                        'ws?.send(JSON.stringify(data));'
                      )
                      .replace(
                        'else throw new SendBeforeConnectError("send was called before connect");',
                        'else return;'
                      ),
                    map: null,
                  };
                }
                return null;
              },
            },
          ]
        : [],
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !disableHmr,
        ws: disableHmr
          ? false
          : {
              server: httpServer,
              path: '/vite-hmr',
            },
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    viteServer = vite;
    app.use(vite.middlewares);
  }

  // Never leak stack traces, file paths, or environment values to public HTTP clients.
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return;
    const isSyntaxErr =
      err instanceof SyntaxError &&
      'status' in err &&
      (err as { status?: number }).status === 400;
    if (isSyntaxErr) {
      if (req.path === '/api' || req.path.startsWith('/api/')) {
        res.status(400).json({ error: 'Malformed JSON request body.', code: 'INVALID_JSON' });
      } else {
        res.status(400).type('text/plain').send('Bad Request');
      }
      return;
    }
    if (req.path === '/api' || req.path.startsWith('/api/')) {
      res.status(500).json({ error: 'Unexpected server error.', code: 'INTERNAL_ERROR' });
    } else {
      res.status(500).type('text/plain').send('Internal Server Error');
    }
  });

  const close = async () => {
    await mp.close();
    if (viteServer) {
      await viteServer.close();
    }
  };

  return {
    ...mp,
    mode: isProduction ? ('production' as const) : ('development' as const),
    viteInitialized: viteServer !== null,
    distDir: resolvedDistDir,
    close,
  };
}

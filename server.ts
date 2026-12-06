import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createMultiplayerServer } from './src/server/app.ts';

function resolveServerPort(isProduction: boolean): number {
  const argv = process.argv.slice(2);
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

  const npmPort = Number(process.env.npm_config_port);
  if (Number.isInteger(npmPort) && npmPort > 0) return npmPort;

  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  if (!isProduction) {
    // In local/preview dev mode, Nginx owns NGINX_PORT (typically 8080) and proxies to port 3000.
    if (Number.isInteger(envPort) && envPort > 0 && envPort !== nginxPort) {
      return envPort;
    }
    const defaultAppPort = Number(process.env.DEFAULT_APP_PORT);
    return Number.isInteger(defaultAppPort) && defaultAppPort > 0 ? defaultAppPort : 3000;
  }

  return Number.isInteger(envPort) && envPort > 0 ? envPort : 3000;
}

const isProduction = process.env.NODE_ENV === 'production';
const PORT = resolveServerPort(isProduction);

async function startServer() {
  const { app, httpServer } = createMultiplayerServer();

  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distDir, 'index.html');
  let viteServer: { close: () => Promise<void> } | null = null;

  if (isProduction && fs.existsSync(distIndex)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  } else {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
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
        hmr: disableHmr
          ? false
          : {
              server: httpServer,
              path: '/vite-hmr',
            },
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

  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(PORT, '0.0.0.0', () => {
      httpServer.off('error', reject);
      console.log(`Business Empire server listening on http://0.0.0.0:${PORT}`);
      resolve();
    });
  });

  const shutdown = () => {
    httpServer.close(() => {
      void Promise.resolve(viteServer?.close()).finally(() => process.exit(0));
    });
    // Force exit cleanly if keep-alive sockets linger during a quick restart
    setTimeout(() => process.exit(0), 1500).unref();
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start Business Empire server:', err);
  process.exit(1);
});

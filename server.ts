import 'dotenv/config';
import {
  createBusinessEmpireServer,
  resolveServerPort,
} from './src/server/runtime.ts';

const isProduction = process.env.NODE_ENV === 'production';
const PORT = resolveServerPort(isProduction);

async function startServer() {
  const srv = await createBusinessEmpireServer({ isProduction });

  await new Promise<void>((resolve, reject) => {
    srv.httpServer.once('error', reject);
    srv.httpServer.listen(PORT, '0.0.0.0', () => {
      srv.httpServer.off('error', reject);
      console.log(
        `Business Empire ${srv.mode} server listening on http://0.0.0.0:${PORT}`
      );
      resolve();
    });
  });

  const shutdown = () => {
    void srv.close().finally(() => process.exit(0));
    // Force exit cleanly if keep-alive sockets linger during a quick restart
    setTimeout(() => process.exit(0), 1500).unref();
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error(
    'Failed to start Business Empire server:',
    err instanceof Error ? err.message : String(err)
  );
  process.exit(1);
});


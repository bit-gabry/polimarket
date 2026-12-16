// API gateway entry point:  npm start
// REST (app.js) and Socket.IO on the same port; the market-events published by
// the ingestion engine are forwarded to the browsers.
import 'dotenv/config';
import http from 'node:http';
import app from './app.js';
import { pool, closePool } from './repositories/index.js';
import { getRedis, closeRedis, subscribeMarketEvents, forwardToSocketIo } from './redis/index.js';
import { FRONTEND_ORIGINS } from './config/security.js';
import { createSocketServer } from './realtime/socketServer.js';

// 5001, not 5000: on macOS port 5000 is taken by the AirPlay Receiver
const PORT = Number(process.env.PORT) || 5001;

async function start() {
  // fail fast if PostgreSQL or Redis is unreachable
  await pool.query('SELECT 1');
  await getRedis().ping();

  const server = http.createServer(app);
  const io = createSocketServer(server, { origins: FRONTEND_ORIGINS });
  const unsubscribe = await subscribeMarketEvents(forwardToSocketIo(io));

  const shutdown = async () => {
    await unsubscribe().catch(() => {});
    io.close();
    server.close();
    await closeRedis().catch(() => {});
    await closePool().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  server.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

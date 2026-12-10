import 'dotenv/config';
import http from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import app from './app.js';
import { pool, closePool } from './repositories/index.js';
import {
  getRedis,
  closeRedis,
  socketRoom,
  subscribeMarketEvents,
  forwardToSocketIo,
} from './redis/index.js';
import { FRONTEND_ORIGINS } from './config/security.js';

// 5001, not 5000: on macOS port 5000 is taken by the AirPlay Receiver
const PORT = Number(process.env.PORT) || 5001;

async function start() {
  await pool.query('SELECT 1');
  await getRedis().ping();

  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: { origin: FRONTEND_ORIGINS },
  });

  io.on('connection', (socket) => {
    socket.on('join', (marketId) => {
      try {
        socket.join(socketRoom(marketId));
      } catch {
        // Ignore invalid marketId from client
      }
    });

    socket.on('leave', (marketId) => {
      try {
        socket.leave(socketRoom(marketId));
      } catch {
        // Ignore invalid marketId from client
      }
    });
  });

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
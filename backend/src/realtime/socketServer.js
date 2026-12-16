// Socket.IO gateway: browsers join the room of the market they are viewing;
// forwardToSocketIo (redis/events.js) emits the market-events messages to the
// rooms and broadcasts the platform-wide ones.
import { Server as SocketIOServer } from 'socket.io';
import { socketRoom } from '../redis/index.js';

/**
 * @param {import('node:http').Server} httpServer
 * @param {{ origins: string[] }} options browser origins allowed by CORS
 * @returns {SocketIOServer}
 */
export function createSocketServer(httpServer, { origins }) {
  const io = new SocketIOServer(httpServer, { cors: { origin: origins } });

  io.on('connection', (socket) => {
    // socketRoom throws for an invalid market id: such requests are ignored
    socket.on('join', (marketId) => {
      try {
        socket.join(socketRoom(marketId));
      } catch {
        // invalid marketId from the client
      }
    });
    socket.on('leave', (marketId) => {
      try {
        socket.leave(socketRoom(marketId));
      } catch {
        // invalid marketId from the client
      }
    });
  });

  return io;
}

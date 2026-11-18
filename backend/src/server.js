import 'dotenv/config';
import http from 'node:http';
import app from './app.js';
import { pool } from './config/db.js';
import { connectRedis } from './config/redis.js';

const PORT = Number(process.env.PORT) || 5000;

async function start() {
  await pool.query('SELECT 1');
  await connectRedis();

  const server = http.createServer(app);
  server.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
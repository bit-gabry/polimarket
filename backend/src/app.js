import express from 'express';
import cors from 'cors';
import { chainConfig } from './config/chain.js';
import { FRONTEND_ORIGINS } from './config/security.js';
import { HttpError } from './http/errors.js';
import authRoutes from './routes/auth.js';
import marketsRoutes from './routes/markets.js';
import usersRoutes from './routes/users.js';
import oracleRoutes from './routes/oracle.js';

const app = express();

// Only the PoliMarket frontend may call the API from a browser
app.use(cors({ origin: FRONTEND_ORIGINS }));
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Chain id and contract addresses the frontend needs to sign transactions
app.get('/config', (_req, res) => {
  res.json(chainConfig);
});

app.use('/auth', authRoutes);
app.use('/markets', marketsRoutes);
app.use('/users', usersRoutes);
app.use('/oracle', oracleRoutes);

// Unknown routes and errors always answer JSON, never an HTML stack trace
app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Express 5 forwards the errors thrown by async route handlers here.
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON body' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large' });
  console.error('[api]', err);
  res.status(500).json({ error: 'Internal server error' });
});

export default app;

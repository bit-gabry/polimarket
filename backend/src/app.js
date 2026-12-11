import express from 'express';
import cors from 'cors';
import authRoutes from './routes/auth.js';
import marketsRoutes from './routes/markets.js';
import usersRoutes from './routes/users.js';
import oracleRoutes from './routes/oracle.js';
import { FRONTEND_ORIGINS } from './config/security.js';

const app = express();

// Only the PoliMarket frontend may call the API from a browser
app.use(cors({ origin: FRONTEND_ORIGINS }));
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/auth', authRoutes);
app.use('/markets', marketsRoutes);
app.use('/users', usersRoutes);
app.use('/oracle', oracleRoutes);

export default app;
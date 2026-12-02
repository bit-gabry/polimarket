import express from 'express';
import cors from 'cors';
import authRoutes from './routes/auth.js';
import marketsRoutes from './routes/markets.js';
import usersRoutes from './routes/users.js';
import oracleRoutes from './routes/oracle.js';

const app = express();

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/auth', authRoutes);
app.use('/markets', marketsRoutes);
app.use('/users', usersRoutes);
app.use('/oracle', oracleRoutes);

export default app;
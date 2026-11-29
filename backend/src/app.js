import express from 'express';
import cors from 'cors';
import authRoutes from './routes/auth.js';
import marketsRoutes from './routes/markets.js';

const app = express();

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/auth', authRoutes);
app.use('/markets', marketsRoutes);

export default app;
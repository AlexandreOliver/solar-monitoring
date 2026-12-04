import express from 'express';
import cors from 'cors';
import clientsRouter from './routes/clients.routes';
import healthRouter from './routes/health.routes';
import readingsRouter from './routes/readings.routes';

const app = express();

app.use(cors());
app.use(express.json());
app.use('/api/health', healthRouter);
app.use('/api/clients', clientsRouter);
app.use('/api/readings', readingsRouter);

export default app;
